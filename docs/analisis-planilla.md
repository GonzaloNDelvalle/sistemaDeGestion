# Análisis de la planilla de la clienta

Fecha: 4/12/2026. Archivo analizado: Google Sheets "OL Indumenti · Stock y Ventas", exportado a `.xlsx` y guardado fuera del repositorio.
Este documento solo tiene estructura, cantidades y reglas. No copia datos de clientas ni la planilla.
Ver [plan.md](plan.md), [modelo-datos.md](modelo-datos.md) y [conector.md](conector.md).

## 1. Pestañas
| Pestaña | Qué tiene | Filas con datos |
|---|---|---|
| Config | Parámetros, listas (categorías con código SKU, talles, medios de pago, canales) y regla del SKU | — |
| Productos | Una fila por variante (prenda + talle + color) | 134 |
| Accesorios | Igual que Productos, para cintos | 12 |
| Sale | Prendas sueltas de liquidación, numeradas | 86 |
| Ventas | Una fila por prenda vendida | 29 líneas, 11 ventas (28/11 al 4/12/2026) |
| Resumen | Totales por categoría, medio de pago, mes y canal; valor del stock | — |

## 2. Productos y Accesorios
Columnas: SKU (automático), Nombre, Categoría (en Accesorios: Tipo), Talle, Color, Costo, Precio de lista (calculado), Precio ef/transf, Stock, Vendidas (calculado desde Ventas), Stock actual (calculado), Estado (calculado), Margen (calculado), Detalles.

Hallazgos:
- **Variantes**: cada fila es una variante. Agrupando por nombre (sin espacios sobrantes ni mayúsculas) salen **106 modelos** y 134 variantes en Productos (82 con 1 variante, 20 con 2, 4 con 3) y **10 modelos** y 12 variantes en Accesorios. Total para el sistema: **116 productos, 146 variantes**.
- **Costo vacío en las 146 filas**. Sin costo no hay ganancia, margen ni calculadora: es el dato más importante que falta.
- **Dos precios**: la clienta carga el precio **efectivo/transferencia**. El **precio de lista** (tarjeta, Mercado Pago) se calcula como ef/transf × 1,195, redondeado al peso (Config: recargo 19,5%). En el local el débito cobra precio ef/transf.
- **Precio por modelo**: todas las variantes de un modelo tienen el mismo precio, salvo 1 modelo con dos precios según talle (va como precio propio de variante).
- **Stock**: la columna Stock es lo ingresado y Stock actual = Stock − Vendidas. Hoy hay 126 unidades en Productos y 10 en Accesorios. Casi todo es 1 unidad por variante (máximo 3). Stock mínimo en Config: 0.
- **Categorías**: 20 en Config, cada una con código de 3 letras (VES, TOP, BLU, DEN…), más "Accesorios" (ACC) con el tipo "Cintos" y "Sale" (SAL). Se usan 16 en Productos.
- **Talles**: XS a XXL, 34 a 44 y "Único". En Accesorios el talle está vacío (se toma como Único).
- **Colores**: texto libre, 27 valores distintos en Productos. Hay diferencias de mayúsculas (`Butter`/`butter`), variantes del mismo color (`Butter` / `Butter yellow`) y colores compuestos (`Negro con arena`, `Blanco y negro`).
- **Nombres**: 2 con espacios sobrantes y abreviaturas mezcladas (`Musc`, `Pant`).
- **Detalles**: descripción corta interna (tela, corte); 145 de 146 cargadas.

### Regla del SKU
`OI-[código de categoría]-[primera palabra del modelo hasta 5 letras + iniciales del resto]-[talle, Único = U]-[3 letras del color + iniciales del resto]`. Ejemplo de la planilla: Top Milan, Único, Chocolate → `OI-TOP-MILAN-U-CHO`.
- Los 146 SKU son únicos y ya se usan en Ventas.
- El SKU sale de una fórmula: si se corrige el nombre o el color cambia el SKU, y la venta vieja queda apuntando a un SKU que ya no existe.

## 3. Sale
Columnas: N°, Prenda, Talle, Color, Detalles, Precio, Estado (Disponible/Vendida, calculado desde Ventas).
- 86 prendas: 75 disponibles y 11 vendidas. Cada fila es **una pieza única**.
- **Sin SKU** (en Ventas se usa `SALE-[N°]`), sin categoría real, sin costo y sin stock (se asume 1).
- 21 sin talle y 5 sin color. Hay nombres repetidos que son prendas distintas.
- **Un solo precio**: no tiene recargo por medio de pago.
- Todavía no se decide si se suben a la web; haría falta una sección aparte.

## 4. Ventas
Columnas: Fecha, N° de orden, SKU, Prenda/Categoría/Talle/Color (calculados), Cantidad, Medio de pago, Precio unitario (calculado según el medio de pago), Descuento (%), Motivo, Total, Canal, Cliente, Notas, Mes (calculado).
- **Canales**: Local, Web e **Instagram** (ventas por mensaje). Numeración por canal: `L-n`, `IG-n`.
- **Medios de pago**: Efectivo, Transferencia, Débito, Crédito, Mercado Pago. Cada uno define qué precio se cobra (ef/transf o lista).
- **Descuentos** en % con motivo (promoción `BlackOL` 15%, "Diferencia por cambio").
- **Cambios** registrados con notas. La columna Mes manda las ventas de un cambio al mes anterior.
- Notas de débito: "menos el costo x débito", o sea, la comisión del débito la absorbe el local.
- Campo Cliente vacío en todas las ventas.

## 5. Impacto en el plan
### Modelo de datos
- **Precio base = precio efectivo/transferencia.** Se agrega `Settings.listSurchargePercent` (19,5%) y el precio de lista se calcula y redondea al peso, igual que la planilla.
- **PaymentMethod** como tabla configurable: nombre, qué precio cobra (`CASH` o `LIST`) por canal (débito en el local → `CASH`), y su comisión (reemplaza el `method` libre de `FeeRule`).
- **SalesChannel** configurable en vez de `LOCAL | WEB` fijo: Local, Web, Instagram. Tipo `STORE` (local), `WEB` (llega por el conector) o `DIRECT` (Instagram, WhatsApp). Los `DIRECT` se comportan como el local: piden la unidad a la web antes de confirmar. Numeración propia por canal (`L-`, `IG-`, `W-`).
- **Descuentos con motivo** en la venta y en la línea; promociones guardadas (`Promotion`: nombre, %, vigencia) para elegirlas rápido.
- **Product.syncToWeb** (sí/no): permite tener productos solo en el sistema, como el Sale.
- **Product.noSurcharge**: precio único sin recargo por medio de pago (Sale).
- **SKU fijo**: se genera con la regla de la planilla al crear la variante y después no cambia aunque se edite el nombre. El prefijo `OI` y los códigos de categoría se configuran.
- **Color** como lista (nombre, código para el SKU y color de muestra en hex), elegida de una lista al cargar.
- **Detalles** → `Product.notes` (interno; no se envía a la web).

### Importador (etapa 2)
- Importa Productos + Accesorios agrupando variantes por **nombre exacto** (solo se quitan espacios al principio y al final). Los nombres se guardan como los escribe ella, sin completar abreviaturas. Muestra la agrupación para confirmarla antes de guardar.
- Conserva los SKU existentes tal cual.
- Colores: unifica solo mayúsculas y minúsculas (`butter` → `Butter`). Un color con más palabras es otro color (`Butter yellow` ≠ `Butter`).
- Accesorios → categoría Accesorios con subcategoría Cintos.
- Stock inicial = Stock actual a la fecha del corte (movimiento `INITIAL`).
- Sale → productos en la categoría Sale, SKU `OI-SAL-[N°]`, `syncToWeb = false`, `noSurcharge = true`. Disponibles con 1 unidad; vendidas con 0 (existen para poder importar sus ventas).
- Costo vacío: el producto queda "sin costo" y aparece en una lista para completar.
- Ventas: se importan las de la pestaña Ventas como **históricas** (ver decisión 2).

### Ajustes en OL
- **Descuento por transferencia**: OL lo guarda como entero (`bankTransferDiscountPercentage`, 15 por defecto) y la planilla usa un recargo de 19,5% sobre ef/transf, que equivale a 16,32% de descuento sobre lista. Con un entero, la web nunca daría el mismo precio que el local. Propuesta: el conector envía los dos precios (lista y ef/transf) y OL guarda el precio de transferencia por variante (o el % pasa a decimal y se redondea igual).
- **Colores**: en OL `Color.hexCode` es obligatorio. Los colores compuestos ("Negro con arena") necesitan un hex representativo; se carga en la lista de colores del sistema y viaja con el producto.
- **Sale en la web**: OL ya tiene `Collection`. Si se decide subirlo, alcanza con una colección "Sale" y su página. Mientras tanto, `syncToWeb = false`.
- **Instagram**: las ventas por Instagram usan `stock/take` con `reference.type = "DIRECT_SALE"`.

## 6. Decisiones de la clienta (4/12/2026)
1. **Costos**: los productos actuales se compraron hace tiempo y no tienen costo. Se importan sin costo. Hasta que se cargue, los reportes muestran el **total vendido** y la ganancia solo cuenta las ventas con costo (con el % de ventas cubiertas a la vista). Los costos se pueden cargar a mano más adelante; las compras nuevas ya traen costo.
2. **Historial de ventas**: se importan las ventas de la planilla, marcadas como históricas, con su canal, número, medio de pago, descuento y motivo. No generan movimientos de stock (el stock inicial ya las descuenta) ni se envían a la web.
3. **Colores**: se unifican mayúsculas y minúsculas. Cada nombre distinto es otro color, aunque empiece igual (`Butter yellow` es un color compuesto, distinto de `Butter`). Hay que **elegir el color de muestra** (hex) de cada uno, incluidos los compuestos.
4. **Nombres**: mismo nombre exacto = mismo producto, con otra variante de talle o color. Los nombres quedan como los escribe ella (`Musc`, `Pant`).
5. **Medios de pago**: en el local se aceptan todos.
   - Efectivo y transferencia: precio ef/transf.
   - **Débito en el local**: precio ef/transf; la comisión la absorbe el local (se registra como gasto de la venta).
   - Crédito, cuotas y Mercado Pago: precio de lista.
6. **Comisiones**: configurables por ella desde Ajustes (por medio de pago, canal y cuotas).

### Pendiente
- Elegir el color de muestra de cada color (lista con hex en el importador).
- Sale: cargar talle y color donde faltan (21 sin talle, 5 sin color), si se van a buscar por talle.
- Cargar las comisiones de cada medio de pago en Ajustes.
