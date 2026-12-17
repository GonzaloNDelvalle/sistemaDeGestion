# Sistema de gestión: plan v1

Fecha: 4/12/2026. Reemplaza las partes abiertas de `plan-inicial.md`.
Documentos relacionados: [conector.md](conector.md), [modelo-datos.md](modelo-datos.md) y [analisis-planilla.md](analisis-planilla.md).

## 1. Contexto
Producto propio de gestión (stock, ventas, costos, ganancias, calculadora de precios) que funciona solo o conectado a una web mediante un conector. Se vende a otros clientes, tengan o no web.

Primer cliente: OL. Indumenti. Reventa de indumentaria femenina en pesos, local físico y web propia (`C:\Proyectos\olecommerce`, solo referencia; no se modifica desde este proyecto). Hoy: 116 productos con 1 a 3 variantes (146 variantes, talle y color) más 86 prendas sueltas de Sale. Vende en el local, por Instagram y (pronto) en la web. Lo usa la dueña, sobre todo en notebook; consulta y alertas en el celular.

Dolores que resuelve: carga inicial, cálculo de costos y enterarse tarde de la falta de stock.

## 2. Alcance v1
Incluye: login y roles; productos y variantes; importar y exportar Excel (incluidas las ventas ya registradas en la planilla); stock con historial y mínimos; canales de venta configurables (Local, Web, Instagram); venta en el local y por Instagram; precio ef/transf y de lista según medio de pago; promociones con motivo; clientas y saldo a favor; cambios y devoluciones; proveedores y compras; gastos; comisiones editables; calculadora de precios; ganancias y panel; alertas (push, email, panel); conector con OL.

Fuera: facturación ARCA, Mercado Libre, otros conectores, modo sin conexión, señas y ventas fiadas.

## 3. Decisiones
### Previas (de `plan-inicial.md`)
- Repositorio, base y despliegue propios. Una instalación por cliente con el mismo código. Nada de OL fijo en el código.
- Hasta dos atributos por variante, con nombre configurable.
- Dinero en Decimal. Cada cambio de stock y su movimiento van en la misma transacción.
- Toda venta (local o web) termina en `Sale`, con precio, costo y cargos del momento.
- Ganancia con costo promedio ponderado; precio sugerido con costo de reposición.

### Cerradas en la planificación
| Tema | Decisión |
|---|---|
| Catálogo | Manda el sistema. Producto, variantes, SKU, precio y % de descuento se crean y editan en el sistema y se envían a la web. En OL el producto nuevo queda en **borrador**; allí solo se cargan fotos y textos y se publica. |
| Carga inicial | OL todavía no tiene productos reales. Se carga desde la **planilla Excel de la clienta** → sistema → borradores en OL. Mapeo y reglas en [analisis-planilla.md](analisis-planilla.md). |
| Variantes y nombres | Mismo nombre exacto = mismo producto con otra variante. Los nombres quedan como los escribe ella (con abreviaturas). Los SKU existentes se conservan; los nuevos se generan con la misma regla y quedan fijos. |
| Colores | Lista propia con color de muestra (hex). Se unifican mayúsculas; cada nombre distinto es otro color (`Butter yellow` ≠ `Butter`). |
| Precios | Ella carga el precio **ef/transf**. El de **lista** = ef/transf ÷ (1 − descuento en efectivo), redondeado al peso; desde el 17/12/2026 el descuento es 15 % (lista = ef/transf ÷ 0,85; antes era +19,5 %). Efectivo, transferencia y **débito en el local** pagan ef/transf (en débito el local absorbe la comisión). Crédito, cuotas y Mercado Pago pagan lista. |
| Canales | Configurables: Local, Web e Instagram, cada uno con su numeración (`L-`, `W-`, `IG-`). Instagram se comporta como el local: pide la unidad a la web antes de confirmar. |
| Costos actuales | Los productos actuales no tienen costo. Se importan sin costo; los reportes muestran el total vendido y la ganancia solo de las ventas con costo, con el % cubierto. Los costos se cargan a mano cuando estén. |
| Ventas anteriores | Se importan las ventas de la planilla como históricas (sin costo, sin mover stock, sin enviarse a la web). |
| Sale | Prendas únicas que se cargan en el sistema con precio único y **sin enviarse a la web** hasta que se decida una sección aparte (en OL alcanzaría con una colección). |
| Cambios y devoluciones | Entran en v1. La devolución puede ser **reintegro** de dinero o **saldo a favor** (requiere ficha de clienta). Un cambio es una devolución más una venta nueva vinculada, con la diferencia cobrada o devuelta. |
| Stock en devoluciones | La prenda vuelve al stock cuando se **recibe y revisa**, no al reintegrar. Si está dañada se registra como merma. |
| Señas y fiado | Fuera de v1. |
| Roles | **Dueña**: todo. **Vendedora**: venta en el local, cambios y devoluciones, clientas, consulta de stock. No ve costos, ganancias, compras, gastos ni ajustes. |
| Comisiones | **Configurables por la dueña** en Ajustes (% y fijo por medio de pago, canal y cuotas). En la web también se usan estas reglas, no el neto real de Mercado Pago. |
| Alojamiento | Por ahora **Vercel (plan gratis)** y una base **Neon gratis**, una instalación por cliente. El sistema no depende de Vercel (ver 4.1), así que más adelante se puede pasar a Vercel Pro o a un servidor propio sin cambiar código. Se revisa antes de la puesta en marcha (etapa 8) y al sumar el primer cliente pago. |
| Precio en la web | Lo envía el sistema. En OL se bloquea la edición manual de precio y stock cuando el conector está activo. |

## 4. Arquitectura
- **Monolito Next.js (App Router)** con la misma base técnica que OL. Gestor de paquetes: pnpm.
- Módulos por dominio en `src/modules/<dominio>/` con `actions`, `services`, `schemas` y `queries` (mismo criterio que OL). Dominios: `catalog`, `stock`, `sales`, `customers`, `returns`, `purchases`, `expenses`, `pricing`, `reports`, `alerts`, `connector`, `settings`, `auth`.
- UI con server actions. **Route handlers** solo para el conector (`/api/connector/*`), crons (`/api/cron/*`) y suscripción push.
- **Puerto del conector**: interfaz `StoreConnector` con `takeStock`, `adjustStock`, `upsertProduct`, `getStockSnapshot` y `listOrdersSince`. Implementaciones: `OlConnector` y `NullConnector` (cliente sin web). El núcleo no conoce OL; el mapeo atributo 1 → `Size` y atributo 2 → `Color` vive en el adaptador.
- **Outbox** (`IntegrationEvent`): todo envío a la web se escribe en la misma transacción que el cambio que lo origina. Se despacha al instante con `after()`; los reintentos se describen en 4.2. Los eventos entrantes se deduplican por `eventId`.
- **Stock**: el sistema es dueño del stock físico y de su historial. Toda modificación actualiza `Variant.stock` y crea un `StockMovement` en la misma transacción.
- **Configuración por instalación**: tabla `Settings` (marca, colores, logo, nombres de atributos, stock mínimo por defecto, hora del resumen) y variables de entorno (base, claves, conector).
- Dinero en `Decimal(12,2)`, ARS. Fechas guardadas en UTC y mostradas en `America/Argentina/Buenos_Aires`.
- Seguridad: Better Auth con roles; cada server action valida rol y datos con Zod; HMAC en el conector; `CRON_SECRET` comparado con `timingSafeEqual` en los crons.

### 4.1 Independencia del alojamiento
- Aplicación Node.js común: `output: "standalone"` en Next, que corre igual en Vercel, Netlify, Cloud Run o un servidor con Docker.
- Nada exclusivo de Vercel (ni Blob, ni KV, ni Edge Config). Archivos e imágenes, si hicieran falta, en un almacenamiento compatible con S3.
- Los crons son direcciones HTTP (`/api/cron/*`) protegidas con `CRON_SECRET`; cualquier programador de tareas puede llamarlas.
- Configuración solo por variables de entorno, documentadas en `.env.example`.

### 4.2 Tareas programadas
El plan gratis de Vercel solo ejecuta cada cron una vez por día (y sin hora exacta), así que no sirve para reintentar envíos cada minuto. Se resuelve en tres capas:
1. **Envío inmediato**: cada cambio despacha su evento al momento con `after()`. Cubre casi todos los casos.
2. **Reintento oportunista**: cada vez que alguien usa el sistema (abrir el inicio, registrar una venta) se procesan en segundo plano los eventos pendientes cuyo `nextAttemptAt` ya pasó.
3. **Cron externo gratis** (cron-job.org o similar) que llama `/api/cron/outbox` cada 1 a 5 minutos, para cuando nadie usa el sistema (por ejemplo, de noche con la web caída).

Tareas diarias (control de diferencias, resumen por email, alertas de stock): **un solo cron diario de Vercel** (`/api/cron/daily`), que entra en el plan gratis.

En OL aplica lo mismo para su outbox (envío inmediato + cron externo).
Con Vercel Pro o un servidor propio, el cron externo se reemplaza por el del alojamiento sin tocar código.

### Stack
Next.js, React, TypeScript, Neon + Prisma (adapter Neon), Better Auth, Tailwind, React Hook Form + Zod, Resend + React Email, Vitest, Playwright, Sentry. Nuevo respecto de OL: PWA + `web-push`, TanStack Table, Recharts, ExcelJS.

Versiones de referencia en OL: Next 16.4, React 19.3, Prisma 6.19, Better Auth 1.7, Tailwind 4, Zod 4, React Hook Form 7, Resend 6, Vitest 5, Playwright 1.65, Sentry 11. 
Versiones confirmadas en npm el 9/12/2026 (Node 22.20, pnpm 12.15 en esta máquina): Next 16.5.1, React/React DOM 19.3.1, TypeScript 7.0.2, Prisma CLI 8.0.0-rc.42 (`latest` es un release candidate; la serie estable previa es 7.10.1 con `@prisma/client` 7.10.1), Better Auth 1.7.30, Tailwind 4.3.5, React Hook Form 7.93.0, Zod 4.6.7, Resend 6.43.0, Vitest 5.1.2, Playwright 1.65.2, Sentry 11.25.0, web-push 4.0.0, TanStack Table 9.3.1, Recharts 3.11.3, ExcelJS 4.4.0.
Decisiones al instalar (etapa 2): fijar Prisma en 7.10.x estable, no el RC 8 (la 6.19 de OL queda atrás; revisar que el adapter de Neon funcione en 7). TanStack Table pasó a la 9 (cambia la API respecto de la 8): leer su guía antes de usarla. Confirmar compatibilidad entre las demás al hacer el primer `pnpm install`. Leer la documentación de Next en `node_modules/next/dist/docs/` (esta versión tiene cambios).

### Pruebas
- Vitest: servicios de dinero y stock (costo promedio, prorrateo, comisiones, calculadora, devoluciones, saldo a favor, firma HMAC, outbox).
- Playwright: venta en el local, cambio, devolución, compra, importación.
- Prueba del conector con ventas web y locales simultáneas sobre el último stock, y con la web caída.

## 5. Pantallas
Inicio, Venta (local e Instagram), Stock, Productos, Clientas, Cambios y devoluciones, Compras, Gastos, Calculadora, Ganancias, Importar, Ajustes.
Prioridad notebook. En celular: inicio, venta, stock, calculadora, ajustes y resumen de ganancias.

Criterio de diseño (9/12/2026): **escritorio primero**, porque la dueña trabaja sobre todo en notebook (carga, productos, importar, compras, reportes). El celular es una **app complementaria** con un subconjunto de pantallas pensado para el pulgar (consultar y vender rápido, alertas, calculadora), no la web de escritorio achicada. Mismos datos, reglas y componentes; distinta disposición. Botones táctiles de al menos 44 px en las dos versiones.

## 6. Calculadora
`precio = costo unitario total / (1 − % cargos sobre la venta − % margen deseado)`.
Incluye modo inverso (margen a partir de un precio), precio mínimo sin pérdida, cuotas, descuentos y comisiones por canal y medio de pago. Usa el costo de reposición.

## 7. Alertas
| Alerta | Canal |
|---|---|
| Stock bajo o agotado | Push y panel |
| Venta web pagada | Push |
| Venta local pendiente de confirmar con la web / sobreventa | Push y panel |
| Diferencias del control diario | Panel y email |
| Resumen diario | Email |
| Margen bajo | Panel |
| Productos sin costo | Panel |

En iPhone, push requiere iOS 16.4 o superior y la app agregada a la pantalla de inicio.

## 8. Etapas
0. **Preparación**: análisis de la planilla y mapeo (hecho, ver [analisis-planilla.md](analisis-planilla.md)); repositorio Git con `.gitignore` (sin planilla, `.env` ni datos reales); proyecto Vercel y base Neon gratis; cuenta en el cron externo; versiones confirmadas; plan en `docs/`.
1. **Diseño**: prototipo de Inicio, Venta, Stock y Calculadora con marca configurable, aprobado por la clienta.
2. **Base y carga**: login y roles, Settings (recargo de lista, prefijo SKU), categorías, talles, colores con muestra, canales, medios de pago, productos, variantes; importador Excel de la planilla (Productos, Accesorios, Sale y Ventas históricas) con vista previa de la agrupación y errores por fila; exportación.
3. **Stock y ventas**: movimientos, mínimos, ajustes; venta en el local y por Instagram con precio según medio de pago, varios medios, promociones y descuentos con motivo; clientas y saldo a favor; cambios y devoluciones con recepción.
4. **Conector OL**: rama propia en olecommerce con endpoints, outbox y bloqueos; outbox y adaptador en el sistema; alta de productos como borrador; control diario. Prueba con ventas simultáneas y con la web caída.
5. **Costos y calculadora**: proveedores, compras con prorrateo, costo promedio y de reposición, carga manual de costos para el stock existente, reglas de comisión editables, gastos.
6. **Ganancias y reportes**: total vendido y ganancia (con % de ventas con costo) por período, canal, medio de pago, producto y categoría; margen bajo; lo que hoy hace la pestaña Resumen.
7. **Alertas y celular**: PWA, push, email diario, vistas móviles.
8. **Puesta en marcha**: conteo inicial, carga definitiva, capacitación, dos semanas sin planilla paralela.

Nota: como la carga inicial de OL depende del sistema, el conector (etapa 4) debe estar listo antes de publicar productos reales en la web.

## 9. Pendiente de la clienta
- Elegir el color de muestra de cada color (se hace en el importador).
- Sale: talle y color donde faltan, si se van a buscar por talle.
- Cargar las comisiones de cada medio de pago (las configura ella en Ajustes).
- Costos de los productos actuales, cuando los tenga (opcional).
- Gastos fijos.
- Stock mínimo (general o por producto).
- Tipo de celular.
- Acuerdo escrito sobre propiedad del código, licencia de uso y que los datos son de ella.

## 10. Cuidado
- No subir a Git la planilla de la clienta, archivos `.env` ni datos reales.
- No modificar `C:\Proyectos\olecommerce` desde este proyecto: los cambios del conector van en una rama propia de ese repositorio.

## 11. Requisitos para las pantallas pendientes (revisión del 11/12/2026)
Salieron de revisar lo construido desde tres miradas (desarrollo, diseño, usuaria). Cada punto es obligatorio ("incluir") o un error a no repetir ("evitar") al construir la pantalla.

### Reglas para todo el sistema
- **Incluir**: todo número escrito a mano pasa por `parseNum` (`src/lib/number.ts`, formato argentino: "15.000" = 15000). Nada de `Number(texto.replace(...))`.
- **Incluir**: tests de Vitest para toda regla de dinero o stock nueva (costo promedio, prorrateo de compras, comisiones, ganancia, calculadora). CI corre lint, tipos y tests en cada push.
- **Incluir**: toda acción de servidor valida rol con `requireRole`/`requireUser`; lo que la vendedora no debe ver (costos, ganancias, comisiones) no se envía desde el servidor.
- **Incluir**: ningún error se resuelve "tocando la base": lo que se puede equivocar (venta, devolución, compra, gasto, ajuste) tiene forma de corregirse o anularse desde la pantalla, con motivo y huella en el historial.
- **Evitar**: pantallas en el menú sin contenido. Mientras no estén hechas se marcan "Pronto" o se ocultan (hoy `[section]/page.tsx` muestra un cartel).
- **Evitar**: campos libres donde alcanza una lista; selectores con todas las clientas o productos (usar buscador).
- **Evitar**: un monto que cambia entre lo que ve la usuaria y lo que se confirma sin avisarle (confirmar con el total esperado).
- **Reportes** (etapa 6): excluir ventas `VOIDED`; el medio interno "Crédito por cambio" no es dinero cobrado; restar devoluciones y reintegros del período en que ocurren (y mostrar a qué venta pertenecen); un cambio no cuenta dos veces la prenda.

### Inicio (hecho 11/12/2026)
- Hecho: ventas y cobrado del día por medio de pago, devuelto hoy (dueña), prendas para recibir, stock agotado y bajo; la campanita avisa lo mismo. Atajos a Nueva venta, Ventas y Stock.
- Pendiente: alertas de venta web y margen bajo (etapas 4 y 6); la vendedora hoy entra a este Inicio (si molesta, mandarla directo a Venta).

### Clientas (hecho 11/12/2026)
- Hecho: buscador por palabras, ficha con compras y movimientos del saldo a favor, alta y edición, desactivar (dueña), detección de duplicados por nombre o teléfono; Venta y Cambios usan el buscador de clientas (`CustomerPicker`).
- Hecho: descargar los datos de una clienta, borrar sus datos personales (anonimizar) y unir fichas duplicadas (solo dueña); listado paginado.

### Compras y proveedores (etapa 5)
- **Incluir**: costo promedio ponderado + costo de reposición, prorrateo de gastos de la compra, y una forma de **anular o corregir** una compra (recalcula el costo promedio y el stock).
- **Incluir**: carga masiva de costos para el stock existente (hoy todo está sin costo), con vista previa.

### Gastos
- **Incluir**: categorías, fijos y variables, editar y anular; que se vean en Ganancias.

### Calculadora
- **Incluir**: modo directo e inverso, usa el costo de reposición, muestra precio efectivo y de lista a la vez, comisiones según medio y cuotas, precio mínimo sin pérdida.
- **Evitar**: que modifique precios sola; "Aplicar a producto" siempre pide confirmar.

### Ganancias
- **Incluir**: total vendido siempre; ganancia solo de ventas con costo y el % de ventas cubiertas; por período, canal, medio de pago, producto y categoría; margen bajo.
- **Evitar**: mostrar una ganancia "total" que mezcle ventas con y sin costo sin avisarlo.

### Ventas (hecha: mejoras que quedan)
- Hecho (11/12/2026): búsqueda por palabras sueltas, precio de lista junto al efectivo, aviso si los precios cambiaron antes de confirmar (se manda el total esperado), bloqueo del saldo a favor ante dos ventas a la vez, resumen para compartir por WhatsApp, listado y anulación.
- **Pendiente**: reservar o descontar en la web cuando exista el conector; ticket imprimible si lo piden.
- Hecho (11/12/2026): la búsqueda de productos y clientas se hace en el servidor (de a 40), no se carga el catálogo entero.

### Cambios y devoluciones (hecha: mejoras que quedan)
- Hecho (11/12/2026): "recibir ahora" cuando la prenda está en el local, cancelar una devolución pendiente (dueña; descuenta el saldo a favor si no se usó), los cancelados no cuentan en los números.
- **Pendiente: decidir con la clienta** si el recargo de lista de un cambio se aplica a todo el artículo nuevo (hoy) o solo a la diferencia.

### Ajustes (pestañas que faltan)
- **Incluir**: Comisiones (% y fijo por medio, cuotas y fechas), Alertas (stock, margen, resumen diario), Conexión web. Subir logo.
- **Incluir**: recuperación de clave de la dueña por email (con Resend, junto con las alertas de la etapa 7). Hasta entonces: `pnpm db:reset-password`.

### Móvil / PWA (etapa 7)
- **Incluir**: manifest e iconos; barra de total y botón "Confirmar" fijos en Venta; búsqueda con teclado numérico para SKU; botones de 44 px; vendedora solo con Inicio, Venta y Stock.
- **Evitar**: reducir la versión de escritorio; el móvil es una app aparte con menos pantallas.

### Conector con la web (etapa 4)
**Lado del sistema hecho el 11/12/2026** (código en `src/modules/conector/`, pantalla en Ajustes > Conexión web, rutas `/api/connector/v1/events`, `/api/cron/outbox` y `/api/cron/daily`). Probado de punta a punta contra una web simulada (`pnpm connector:mock`, `scripts/mock-web.ts`, cumple el contrato): subida de catálogo y stock inicial, venta local con 200 / 409 / web caída (queda en cola y se reenvía en orden), anulación, `order.paid` (con duplicados, SKU desconocidos y medio de pago sin equivalencia), `order.refunded`, `order.paid_without_stock`, firma mala u hora vieja, control diario y crons con `CRON_SECRET`.
- **Falta**: el lado de la web (`olecommerce`): endpoints `/api/connector/v1/*` con HMAC e idempotencia, outbox y tabla de eventos procesados, emisión de `order.paid` / `order.refunded` / `order.paid_without_stock`, bloquear la edición manual de stock y precio con `CONNECTOR_ENABLED`, y precio de transferencia por variante. Va en una rama propia de ese repo (`git worktree`). La web simulada sirve de guía de lo que debe responder.
- **Falta**: crear el cron externo (cron-job.org) que llame cada 1 a 5 minutos a `/api/cron/outbox` con `Authorization: Bearer <CRON_SECRET>`; cargar `CONNECTOR_SECRET` y `CRON_SECRET` en Vercel (y la misma clave en la web).
- **Incluir** (ya hecho): outbox escrito en la misma transacción que la venta, el ajuste, la devolución o la anulación; la anulación devuelve stock también en la web.
- **Evitar**: publicar productos reales en la web antes de que el conector funcione de ambos lados: sin él una venta en el local no descuenta stock en la web y habría sobreventa.
- **Detalle de diseño**: el proxy (`src/proxy.ts`) deja pasar `/api/connector` y `/api/cron` (se autentican con firma / clave). Con Cache Components no se puede usar `export const dynamic` en las rutas.

### Puesta en marcha (etapa 8)
- **Incluir**: decidir el alojamiento (el plan Hobby de Vercel es de uso no comercial: revisar sus términos), un plan de Neon con restauración de más días o respaldo propio automático, Sentry, y el acuerdo escrito sobre código y datos.
