# Modelo de datos v1

Borrador para Prisma sobre Postgres (Neon). Ver [plan.md](plan.md), [conector.md](conector.md) y [analisis-planilla.md](analisis-planilla.md).

Convenciones: ids `cuid`; `createdAt` y `updatedAt` en todas las tablas; dinero `Decimal(12,2)` en ARS; porcentajes `Decimal(5,2)`; cantidades `Int`; fechas en UTC. Nada se borra si tiene historial: se desactiva (`isActive`).

## 1. Usuarios y configuración
**User** (Better Auth): nombre, email, `role` (`OWNER` | `SELLER`), `isActive`. Más las tablas propias de Better Auth (sesiones, cuentas, verificación).

**Settings** (una sola fila):
- Marca: nombre, logo, color principal y secundario.
- Atributos: `attribute1Name` ("Talle"), `attribute2Name` ("Color", opcional).
- Precios: `listSurchargePercent` (recargo del precio de lista sobre ef/transf, 5 decimales; en Ajustes se carga como descuento en efectivo: OL 15 % = 17,64706 %), `priceRounding` (redondeo al peso).
- SKU: `skuPrefix` ("OI").
- Stock mínimo por defecto (OL: 0), hora y email del resumen diario, % de margen bajo.

## 2. Catálogo
**Category**: nombre, `skuCode` (3 letras: VES, TOP…), `parentId` (árbol, ej. Accesorios > Cintos), `isActive`.

**Size** (valores del atributo 1): nombre, `skuCode` ("Único" → "U"), `sortOrder`.

**Color** (valores del atributo 2): nombre (único sin distinguir mayúsculas), `skuCode`, `hexCode` (color de muestra, obligatorio para la web), `isActive`. Un color compuesto ("Negro con arena", "Butter yellow") es un color propio.

**Product**: nombre (tal como lo escribe la clienta), `categoryId`, `supplierId` habitual (opcional), `cashPrice` (precio ef/transf, el que carga ella), `discountPercentage`, `noSurcharge` (precio único sin recargo; Sale), `syncToWeb` (se envía a la web o no), `status` (`ACTIVE` | `ARCHIVED`), `notes` (detalles internos). El id es la `externalKey` que se envía a la web.

**Variant**: `productId`, `sku` (único, mayúsculas, **fijo** desde que se crea), `sizeId`, `colorId` (opcional), `cashPriceOverride` (opcional), `stock`, `minStock` (opcional; si falta, el de Settings), `avgCost` (opcional), `replacementCost` (opcional), `isActive`. Único: `productId + sizeId + colorId`.

Precios de una variante:
- `precioEf = (cashPriceOverride ?? cashPrice) × (1 − discountPercentage/100)`, redondeado.
- `precioLista = noSurcharge ? precioEf : redondeo(precioEf × (1 + listSurchargePercent/100))`.

SKU al crear: `[skuPrefix]-[Category.skuCode]-[modelo: primera palabra hasta 5 letras + iniciales del resto]-[Size.skuCode]-[Color.skuCode]`. Si ya existe, se pide cambiarlo. Los SKU importados se conservan.

## 3. Stock
**StockMovement**: `variantId`, `delta` (+/−), `type`, `stockAfter`, `unitCost` (cuando aplica), referencia (`refType` + `refId`), `userId`, nota, fecha.

Tipos: `INITIAL`, `PURCHASE`, `SALE`, `RETURN`, `ADJUSTMENT`, `SHRINKAGE`, `SALE_VOID`. El canal sale de la venta referenciada.

Regla: cada cambio de `Variant.stock` crea su movimiento en la misma transacción. El stock no puede quedar negativo salvo en una venta web ya pagada (se registra y se marca para revisar).

## 4. Compras y costos
**Supplier**: nombre, contacto, teléfono, email, notas, `isActive`.

**Purchase**: `supplierId`, fecha, `status` (`DRAFT` | `RECEIVED` | `CANCELLED`), gastos adicionales (envío, otros), total, notas.

**PurchaseLine**: `purchaseId`, `variantId`, `quantity`, `unitCost`, `landedUnitCost` (costo unitario + parte prorrateada de los gastos, proporcional al valor de la línea).

Al recibir la compra, por línea y en una transacción:
- Si `avgCost` está vacío o el stock previo es 0 o negativo: `avgCost = landedUnitCost`. Si no: `avgCost = (stock × avgCost + qty × landedUnitCost) / (stock + qty)`.
- `replacementCost = landedUnitCost`.
- `stock += qty` + movimiento `PURCHASE` + evento `stock/adjust` en el outbox.

**CostEntry** (carga manual de costo para stock existente, como el inicial sin costo): `variantId` (o todas las de un producto), `unitCost`, fecha, usuario. Fija `avgCost` y `replacementCost`; no cambia ventas anteriores.

## 5. Clientas
**Customer**: nombre, teléfono, email y DNI opcionales, notas.

**CustomerCredit**: `customerId`, `amount` (+ alta, − uso), `type` (`RETURN` | `SALE_PAYMENT` | `MANUAL`), referencia, usuario, fecha. Saldo = suma de movimientos; nunca negativo.

## 6. Canales, medios de pago y comisiones
**SalesChannel**: nombre (Local, Web, Instagram), `kind` (`STORE` | `WEB` | `DIRECT`), `numberPrefix` (`L`, `W`, `IG`), `nextNumber`, `isActive`.
- `STORE` y `DIRECT`: la venta se carga en el sistema y pide la unidad a la web antes de confirmar.
- `WEB`: la venta llega por el conector.

**PaymentMethod**: nombre (Efectivo, Transferencia, Débito, Crédito, Mercado Pago, Saldo a favor), `defaultPriceType` (`CASH` | `LIST`), `allowsInstallments`, `isActive`.

**PaymentMethodChannel**: `paymentMethodId`, `channelId`, `priceType` (pisa el de por defecto; ej. Débito en Local → `CASH`), `isActive`.

**FeeRule** (las edita la dueña en Ajustes): `paymentMethodId`, `channelId` (opcional = todos), `installments` (opcional = todas), `percent`, `fixedAmount`, `validFrom`, `validTo`. Se usa la regla vigente a la fecha de la venta, también en ventas web.

Regla de precio: la venta se arma a precio ef/transf. La parte pagada con un medio de tipo `LIST` lleva el recargo de lista (salvo productos `noSurcharge`). Con un solo medio de pago, esto da exactamente el precio ef/transf o el de lista; con medios mezclados, cada parte paga su precio.

## 7. Ventas
**Promotion**: nombre (ej. "BlackOL"), `percent`, `validFrom`, `validTo`, `isActive`.

**Sale**: `channelId`, `number` (correlativo por canal, ej. `L-12`), fecha, `customerId` opcional, `sellerId`, `priceType` aplicado (`CASH` | `LIST` | `MIXED`), `subtotal`, `discountPercent`, `discountAmount`, `discountReason` / `promotionId`, `shippingCharged` (web), `total`, `feesTotal`, `status` (`CONFIRMED` | `VOIDED`), `syncStatus` (`NOT_REQUIRED` | `PENDING` | `SYNCED` | `CONFLICT`), `externalOrderId` (único, ventas web), `isHistorical` (importada de la planilla), `needsReview`, `reviewNote`, `notes`, `exchangeReturnId` (si nace de un cambio).

**SaleLine**: `saleId`, `variantId`, `quantity`, `unitPrice`, `discountPercent`, `discountReason`, `unitCost` (= `avgCost` al momento; **vacío si no había costo**), `lineTotal`.

**SalePayment**: `saleId`, `paymentMethodId`, `installments`, `amount`, `feeAmount` (con la `FeeRule` vigente; en débito del local es el costo que absorbe el local).

Ventas históricas: se importan con su canal, número, fecha, medio de pago, descuento, motivo y notas. Sin costo, sin movimientos de stock y sin envío a la web.

## 8. Cambios y devoluciones
**Return**: `saleId` de origen, fecha, `kind` (`REFUND` | `CREDIT` | `EXCHANGE`), `amount`, `status` (`PENDING_RECEIPT` | `RECEIVED` | `CANCELLED`), `customerId` (obligatorio si es `CREDIT`), `source` (`LOCAL` | `WEB_REFUND`), notas.

**ReturnLine**: `returnId`, `saleLineId`, `variantId`, `quantity`, `condition` (`OK` | `DAMAGED`, al recibir).

Reglas:
- Reintegro (`REFUND`): el dinero sale en el momento; la venta original se revierte en reportes.
- Saldo a favor (`CREDIT`): crea `CustomerCredit` positivo.
- Cambio (`EXCHANGE`): `Return` + `Sale` nueva vinculada; la diferencia se cobra con `SalePayment` o se devuelve/queda como saldo. En reportes, el cambio cuenta en el mes de la venta original (como hace la planilla).
- Recepción: `OK` → `stock += qty`, movimiento `RETURN`, `stock/adjust` a la web. `DAMAGED` → movimiento `SHRINKAGE` sin reponer stock vendible.

## 9. Gastos
**ExpenseCategory**: nombre.
**Expense**: `categoryId`, fecha, `amount`, `isFixed`, `recurrence` (`NONE` | `MONTHLY`), notas.

## 10. Alertas
**Alert**: `type` (`LOW_STOCK`, `OUT_OF_STOCK`, `WEB_SALE`, `SYNC_PENDING`, `OVERSELL`, `RECONCILIATION`, `LOW_MARGIN`, `MISSING_COST`, `CONNECTOR_ERROR`), `severity`, `entityType` + `entityId`, mensaje, `readAt`, `dedupeKey` (evita repetir la misma alerta abierta).
**PushSubscription**: `userId`, `endpoint` (único), claves `p256dh` y `auth`, dispositivo.

## 11. Integración
**Connection**: `type` (`OL` | `NONE`), `baseUrl`, `isEnabled`, `lastCheckAt`, `status`. La clave va en variable de entorno, no en la base.
**ExternalLink**: `connectionId`, `entityType` (`PRODUCT` | `VARIANT` | `COLOR` | `SIZE` | `CATEGORY` | `PAYMENT_METHOD`), `localId`, `externalId`. Único por conexión + entidad + id local.
**IntegrationEvent** (outbox y entrantes): `direction` (`OUT` | `IN`), `type`, `eventId` (único), `payload` (JSON), `status` (`PENDING` | `SENT` | `PROCESSED` | `FAILED` | `NEEDS_REVIEW`), `attempts`, `nextAttemptAt`, `lastError`, `response` (JSON, para devolver el mismo resultado ante reenvíos).
**ReconciliationRun**: fecha, `status`, cantidad de diferencias, detalle (JSON: SKU, stock sistema, stock web; órdenes sin venta; eventos fallidos).

Solo se sincronizan los productos con `syncToWeb = true`.

## 12. Reglas de cálculo
- **Total vendido** = Σ total cobrado sin envío − devoluciones. Siempre disponible.
- **Ganancia de una venta** = Σ por línea con costo (`lineTotal` − `unitCost` × qty) − comisiones prorrateadas de esas líneas.
- Los reportes muestran **ganancia** y **% de ventas con costo**. Las líneas sin costo suman al total vendido pero no a la ganancia, y se listan aparte.
- **Ganancia del período** = Σ ganancia de ventas − gastos del período.
- **Precio sugerido** (calculadora) = `replacementCost / (1 − %cargos − %margen)`. Modo inverso: margen = 1 − %cargos − costo/precio. Precio mínimo sin pérdida: margen 0. Sin costo cargado, la calculadora lo pide.
- **Margen bajo**: margen real de la variante menor al % de Settings (solo con costo).

## 13. Relación con OL
| Sistema | OL |
|---|---|
| `Variant.sku` | `ProductVariant.sku` |
| `Size` / `Color` (con `hexCode`) | `Size.name` / `Color.name` + `hexCode` |
| `Category` | `Category` |
| Precio de lista del producto | `Product.basePrice` |
| Precio de lista propio de la variante | `ProductVariant.priceOverride` |
| Precio ef/transf | Ajuste en OL: precio de transferencia guardado por variante (ver [conector.md](conector.md)) |
| `discountPercentage` | `Product.discountPercentage` |
| `Variant.stock` | `ProductVariant.stock` (copia; `reservedStock` solo en OL) |
| `Sale` del canal Web | `Order` pagada (`externalOrderId` = id de la orden) |
