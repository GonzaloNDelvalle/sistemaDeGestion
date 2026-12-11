# Contrato del conector v1

Vínculo entre el sistema de gestión y una tienda web. Primera implementación: OL (`olecommerce`).
Ver también [plan.md](plan.md) y [modelo-datos.md](modelo-datos.md).

## 1. Principios
- El **sistema** es dueño del stock físico, su historial, el catálogo y el precio.
- La **web** guarda una copia del stock y maneja sus propias reservas de órdenes pendientes.
- El vínculo es por **SKU** (en mayúsculas, único en ambos lados).
- Los cambios de stock viajan como **diferencias** (`delta`), nunca como totales.
- Todo mensaje lleva un `eventId` único y es **idempotente**: reenviarlo no duplica efectos.
- Ninguna diferencia se corrige automáticamente: se informa y se revisa.

## 2. Seguridad
- HTTPS y JSON (`Content-Type: application/json`). Versión en la ruta (`/v1`).
- Clave compartida por instalación (`CONNECTOR_SECRET`, 32 bytes aleatorios como mínimo), guardada como variable de entorno en ambos lados.
- Headers obligatorios en cada pedido, en ambos sentidos:

| Header | Valor |
|---|---|
| `X-Connector-Timestamp` | Segundos Unix del envío |
| `X-Connector-Event-Id` | UUID v4 del evento |
| `X-Connector-Signature` | `sha256=` + hex de HMAC-SHA256(clave, `timestamp + "." + bodyCrudo`) |

- En `GET` el body crudo es la cadena vacía y se firma `timestamp + "." + ruta?query`.
- El receptor rechaza con `401` si la firma no coincide (comparación con `timingSafeEqual`) o si la hora difiere más de 5 minutos.
- Si el `eventId` ya fue procesado, se responde el **mismo resultado guardado** con el mismo código.

## 3. Respuestas y errores
| Código | Significado | Qué hace el emisor |
|---|---|---|
| `200` | Aplicado | Marca el evento como enviado |
| `400` | Datos inválidos | No reintenta; alerta |
| `401` | Firma u hora inválidas | No reintenta; alerta de configuración |
| `404` | SKU o recurso inexistente | No reintenta; marca para revisar |
| `409` | Conflicto de stock | No reintenta; marca para revisar y alerta |
| `5xx` / timeout | Falla temporal | Reintenta con espera exponencial (1, 2, 4, 8… min, tope 1 h, máximo 48 h) y después marca como fallido. Los reintentos los disparan el uso del sistema y el cron externo (ver `plan.md`, sección 4.2). |

Cuerpo de error:
```json
{ "error": { "code": "INSUFFICIENT_STOCK", "message": "Stock insuficiente", "details": [{ "sku": "OI-VES-LINO-M-NEG", "requested": 1, "available": 0 }] } }
```
Códigos: `INVALID_PAYLOAD`, `INVALID_SIGNATURE`, `STALE_TIMESTAMP`, `UNKNOWN_SKU`, `INSUFFICIENT_STOCK`, `BELOW_RESERVED`, `INTERNAL`.

## 4. Web → Sistema
Endpoint en el sistema: `POST /api/connector/v1/events`. La web escribe el evento en su outbox **en la misma transacción** que el cambio de la orden y lo despacha con reintentos.

### `order.paid`
Cuándo: la orden pasa de PENDING a PAID (pago de Mercado Pago o aprobación manual de transferencia/efectivo).
```json
{
  "type": "order.paid",
  "occurredAt": "2026-12-04T15:30:00Z",
  "order": {
    "id": "ord_123",
    "number": 1042,
    "paidAt": "2026-12-04T15:29:58Z",
    "subtotal": "85000.00",
    "discountAmount": "0.00",
    "couponCode": null,
    "couponDiscount": "0.00",
    "shippingCost": "6500.00",
    "totalAmount": "91500.00",
    "payment": { "provider": "MERCADOPAGO", "method": "credit_card", "installments": 3 },
    "deliveryType": "HOME_DELIVERY",
    "lines": [
      { "sku": "OI-VES-LINO-M-NEG", "quantity": 1, "unitPrice": "45000.00", "subtotal": "45000.00" },
      { "sku": "OI-BLU-LUNA-S-BLA", "quantity": 1, "unitPrice": "40000.00", "subtotal": "40000.00" }
    ]
  }
}
```
Efecto: crea `Sale` en el canal de tipo `WEB` con `externalOrderId` único, líneas con el costo del momento (vacío si no hay costo), comisiones según `FeeRule` y movimientos `SALE`. El medio de pago (`provider` + `method`) se traduce a un `PaymentMethod` del sistema con una tabla de equivalencias en `ExternalLink`. Si un SKU o un medio de pago no existe, la venta se guarda con `needsReview` y se alerta.

### `order.refunded`
Cuándo: reintegro total o parcial, o contracargo.
```json
{ "type": "order.refunded", "occurredAt": "...", "order": { "id": "ord_123", "number": 1042 },
  "refund": { "amount": "45000.00", "reason": "REFUND", "lines": [{ "sku": "OI-VES-LINO-M-NEG", "quantity": 1 }] } }
```
`reason`: `REFUND` o `CHARGEBACK`. `lines` es opcional. Efecto: crea un `Return` en estado `PENDING_RECEIPT`; el stock vuelve recién cuando se registra la recepción (ver flujo 5).

### `order.paid_without_stock`
Cuándo: llega un pago tardío para una orden cancelada y no hay stock. Mismos datos que `order.paid`. Efecto: alerta para revisar; no crea venta.

Las reservas de órdenes PENDING son internas de la web y no se envían.

## 5. Sistema → Web
Endpoints en la web: `/api/connector/v1/*`.

### `POST /stock/take`
Uso: venta en el local o por Instagram (canales `STORE` y `DIRECT`), antes de confirmarla. Toma todas las líneas en una sola transacción respetando las reservas (`takeAvailableStock` en OL). Todo o nada. `reference.type`: `LOCAL_SALE` o `DIRECT_SALE`.
```json
{ "reference": { "type": "LOCAL_SALE", "id": "sale_789", "number": "L-12" },
  "lines": [{ "sku": "OI-VES-LINO-M-NEG", "quantity": 1 }] }
```
Respuesta `200`:
```json
{ "lines": [{ "sku": "OI-VES-LINO-M-NEG", "stock": 3, "reservedStock": 1 }] }
```
`409 INSUFFICIENT_STOCK` con los SKU faltantes.

### `POST /stock/adjust`
Uso: compras, ajustes, mermas, devoluciones recibidas, anulación de una venta local.
```json
{ "reference": { "type": "PURCHASE", "id": "pur_456" },
  "lines": [{ "sku": "OI-VES-LINO-M-NEG", "delta": 5 }, { "sku": "OI-BLU-LUNA-S-BLA", "delta": -1 }] }
```
Todo o nada. Un `delta` negativo que deje `stock < reservedStock` devuelve `409 BELOW_RESERVED`. Respuesta `200` igual que `stock/take`.

### `PUT /products/{externalKey}`
Uso: alta y edición de productos desde el sistema. `externalKey` es el id del producto en el sistema.
```json
{
  "name": "Vestido Lino",
  "category": { "name": "Vestidos", "parent": null },
  "discountPercentage": 0,
  "isActive": true,
  "variants": [
    {
      "sku": "OI-VES-LINO-M-NEG",
      "attribute1": "M",
      "attribute2": { "name": "Negro", "hex": "#15110E" },
      "listPrice": "53763.00",
      "cashPrice": "44990.00",
      "isActive": true
    }
  ]
}
```
Precios: el sistema manda los dos ya calculados y redondeados, **sin** el descuento del producto: el `discountPercentage` viaja aparte y la web lo aplica a ambos precios (así no se descuenta dos veces). `listPrice` es el de tarjeta, cuotas y Mercado Pago; `cashPrice` el de transferencia y efectivo. OL toma el `listPrice` más común como `basePrice` del producto, guarda el resto como `priceOverride` de la variante, y guarda `cashPrice` por variante (ajuste en OL, ver sección 7).

Solo se envían productos con `syncToWeb = true`.

Reglas: producto nuevo → DRAFT. Producto existente → actualiza nombre, categoría, precios, % de descuento y variantes, sin tocar estado de publicación, fotos ni textos. **Nunca modifica stock**: el stock inicial viaja con `stock/adjust`. Categorías (con su categoría padre), talles y colores (con su hex) se crean por nombre si no existen; si el color existe, se actualiza su hex. Una variante quitada se desactiva. Respuesta `200` con `{ "productId": "...", "variants": [{ "sku": "...", "variantId": "..." }] }`, que el sistema guarda en `ExternalLink`.

### `GET /stock?skus=A,B` y `GET /stock/snapshot`
Uso: consulta puntual y control diario.
```json
{ "items": [{ "sku": "OI-VES-LINO-M-NEG", "stock": 3, "reservedStock": 1, "isActive": true }], "generatedAt": "..." }
```

### `GET /orders?paidSince=2026-12-03T00:00:00Z`
Uso: recuperación de eventos perdidos. Devuelve órdenes pagadas desde esa fecha con el mismo formato de `order` que `order.paid`.

## 6. Flujos
1. **Venta web pagada**: la web confirma el pago → evento `order.paid` → `Sale` del canal Web y movimientos en el sistema → push a la dueña.
2. **Venta en el local o por Instagram**: el sistema pide `stock/take` (solo para productos con `syncToWeb`; los del Sale se venden sin consultar la web).
   - `200`: venta confirmada, movimientos `SALE`.
   - `409`: no se confirma; se avisa que la prenda se vendió online.
   - Web caída o timeout: la venta se registra con `syncStatus = PENDING` y queda marcada; el outbox reintenta `stock/take`. Si después da `409` → alerta de sobreventa para revisar.
3. **Compra, ajuste o merma**: movimiento en el sistema + `stock/adjust` en el outbox.
4. **Alta o edición de producto**: `PUT /products/{externalKey}`; luego `stock/adjust` con el stock inicial.
5. **Devolución o cambio**: al recibir y revisar la prenda, estado `OK` → movimiento `RETURN` + `stock/adjust` positivo; estado `DAMAGED` → merma sin reponer en la web.
6. **Control diario** (cron): compara el stock del sistema con el `stock` de la web por SKU, detecta órdenes pagadas sin `Sale` (con `GET /orders`) y eventos fallidos. Guarda un `ReconciliationRun`, alerta y manda el resumen por email. Sin corrección automática.

## 7. Cambios necesarios en olecommerce (rama propia, etapa 4)
- Endpoints `/api/connector/v1/*` con verificación HMAC, idempotencia por `eventId` y transacciones con las funciones de `src/modules/orders/inventory.ts`.
- Tabla de outbox y tabla de eventos procesados. Emisión de `order.paid` en `syncMercadoPagoPayment` (`mercadopago-payment-sync.ts`) y `approveManualOrderPayment` (`admin-orders.actions.ts`); `order.refunded` donde hoy se registran reintegros y contracargos; `order.paid_without_stock` en el caso de pago tardío sin stock.
- Despacho inmediato con `after()` y reintentos mediante `/api/cron/connector-outbox`, protegido con `CRON_SECRET` (mismo patrón que `expire-orders`) y llamado por un cron externo cada 1 a 5 minutos (ver `plan.md`, sección 4.2).
- Con `CONNECTOR_ENABLED`, bloquear en el admin la edición manual de stock y precio (se muestra como "gestionado por el sistema").
- Revalidar la caché del catálogo tras cada cambio (`revalidateStockForVariants` / `expireTagsNow(CACHE_TAGS.catalog)`).
- Alta de `Size`, `Color` (con `hexCode`) y `Category` (con categoría padre) por nombre si no existen.
- **Precio de transferencia por variante**: hoy OL calcula el precio de transferencia con un % entero global (`StoreSettings.bankTransferDiscountPercentage`, 15 por defecto). La planilla usa un recargo de 19,5% sobre ef/transf (equivale a 16,32% de descuento), que no se puede representar con un entero. Se agrega un precio de transferencia/efectivo por variante (enviado por el sistema) y la tienda, el carrito, el checkout y la confirmación lo usan cuando existe; si no existe, sigue el % global. Ver [analisis-planilla.md](analisis-planilla.md).
- Medios de pago: el evento `order.paid` informa `provider`, `method` y cuotas tal como los guarda OL; la equivalencia con los medios del sistema se configura en el sistema.
- Sale: si más adelante se sube a la web, alcanza con una colección "Sale" (`Collection` ya existe) y su página; el contrato no cambia.
