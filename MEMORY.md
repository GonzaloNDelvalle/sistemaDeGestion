# Memoria del proyecto

Resumen corto para retomar sin releer todo. Actualizar al terminar cada sesión de trabajo.
Última actualización: 9/12/2026.

## Qué es
Sistema de gestión propio (stock, ventas, costos, ganancias, calculadora de precios) que funciona solo o conectado a una web. Una instalación por cliente, mismo código, todo configurable (nada de OL fijo en el código).
Primera clienta: **OL. Indumenti** (negocio de la novia del autor; hoy sin cobro). Vende en local, Instagram y su web `C:\Proyectos\olecommerce` (solo referencia: no se modifica desde acá; sus cambios van en una rama propia de ese repo).
Idea a futuro: vender el sistema y webs a otros clientes.

## Documentos (leer solo el que haga falta)
| Archivo | Para qué |
|---|---|
| `docs/plan.md` | Decisiones, arquitectura, alojamiento y crons, pantallas, etapas, pendientes |
| `docs/modelo-datos.md` | Tablas, campos, reglas de precio, costo y ganancia, relación con OL |
| `docs/conector.md` | Contrato con la web: HMAC, eventos, endpoints, flujos, cambios en OL |
| `docs/analisis-planilla.md` | Estructura de la planilla de la clienta, reglas del importador, decisiones de ella |
| `plan-inicial.md` | Punto de partida original (histórico) |

## Decisiones clave (detalle en docs/plan.md)
- Stack: Next.js 16 + React 19 + TS, Prisma 6 + Neon, Better Auth, Tailwind 4, RHF + Zod, Resend, Vitest, Playwright, Sentry, PWA + web-push, TanStack Table, Recharts, ExcelJS. pnpm.
- Alojamiento: Vercel gratis + Neon gratis, sin depender de Vercel (`standalone`, crons HTTP con `CRON_SECRET`). Reintentos del outbox: envío inmediato con `after()` + reintento al usar el sistema + cron externo (cron-job.org). Un cron diario de Vercel para tareas diarias.
- El sistema manda en catálogo, precio y stock; la web recibe productos como borrador. Vínculo por SKU. Stock por diferencias, outbox con reintentos, HMAC.
- Precio base = efectivo/transferencia; lista = +19,5% configurable. Débito en el local paga precio ef/transf y el local absorbe la comisión. Crédito, cuotas y Mercado Pago pagan lista.
- Canales configurables: Local (`L-`), Web (`W-`), Instagram (`IG-`). Instagram funciona como el local.
- Roles: dueña (todo) y vendedora (sin costos ni ganancias).
- Cambios y devoluciones en v1 (reintegro o saldo a favor); stock vuelve al recibir la prenda. Sin señas ni fiado.
- Costos actuales vacíos: la ganancia solo cuenta ventas con costo; siempre se muestra el total vendido.
- Ventas de la planilla se importan como históricas. Sale: prendas únicas, sin recargo, no se suben a la web por ahora.
- Comisiones configurables por la dueña.

## Estado
**Etapa actual: 1. Diseño** (la 0 solo deja el cron-job.org, que se crea cuando haya URL de la app).

Etapa 1 (rediseño, decidido el 9/12/2026): dos prototipos HTML en `prototipo/` (escritorio y móvil) con las funciones completas de la app, estilo **glassmorphism** sobre fondo con manchas de color, marca configurable (por defecto paleta de OL: café/caramelo/crema), Inicio en **bento grid**. Se avanza paso a paso, aprobando cada paso antes del siguiente. Compartido: `estilos.css` y `datos.js` (datos inventados). Para verlo: `preview_start` "prototipo" y abrir `http://127.0.0.1:4173/escritorio.html` (con `localhost` falló).
- Hecho (aprobado el Inicio con 2 cambios ya aplicados): menú hamburguesa (todas las opciones en un panel lateral, sin barra fija) y aparición animada al hacer scroll (clase `.rv` + `revealInit` en `datos.js`).
- Hecho en `escritorio.html` + `ed-venta.js` + `ed-stock.js`: Inicio bento, **Venta** (Local/Instagram, clienta y saldo a favor, varios medios de pago con recargo de lista solo en la parte pagada con medio de lista, descuento con motivo obligatorio, comisión estimada solo dueña) y **Stock** (filtros, diferencias con la web, ajuste con motivo, historial, vendedora solo consulta). Falta que ella los revise.
- Criterio decidido: **escritorio primero**; el celular es app complementaria con un subconjunto (inicio, venta, stock, calculadora, ajustes, resumen de ganancias). Detalle en `docs/plan.md` sección 5.
- Ajustes del 9/12 aplicados: "Ver como" pasó a un selector flotante marcado "solo prototipo" (en el real el rol sale del login); botón hamburguesa color chocolate; los botones ya no repiten la animación de entrada; gráfico del Inicio con Hoy (contra ayer) / Semanas / Meses.
- Hecho además: **Productos** (`ed-productos.js`: alta y edición con variantes, SKU automático y fijo, precio ef/transf + lista, descuento, estado en la web con borrador, archivar; solo dueña) y **Clientas** (`ed-clientas.js`: lista y ficha, compras, saldo a favor con ajuste, nueva venta para la clienta).
- Ajustes del 9/12 (2): talle/color de variantes ya no se cortan; las alertas pasaron a una **campanita con badge** al lado del avatar que abre un panel (el mosaico de alertas se sacó del bento y se reacomodó).
- Hecho: **Cambios y devoluciones** (`ed-cambios.js`): asistente de 3 pasos (venta original y prendas → devolución o cambio, motivo, reintegro o saldo a favor, diferencia cobrada/devuelta → confirmar), lista con estados, y "Recibir y revisar" (prenda OK vuelve al stock; dañada = merma). Cambio descuenta la prenda nueva ya y crea venta vinculada; saldo a favor se acredita al confirmar.
- Ajustes del 9/12 (3): clienta nueva = solo el nombre obligatorio; en devoluciones botón "+ Crear clienta nueva" (abre la ficha y vuelve con la clienta elegida); categoría **Sale** en un producto nuevo marca solo "sin recargo" y "no enviar a la web" (editable).
- Hecho: **Calculadora** (`ed-calculadora.js`, solo dueña: calcular precio / evaluar precio, comparación por medio de pago, descuento máximo) y **Ganancias** (`ed-ganancias.js`: total vendido siempre, ganancia solo con costo + % de cobertura, sin costo, margen bajo, detalle por canal/medio/producto/categoría). Historia de ventas inventada en `datos.js` (semilla fija); el gráfico del Inicio (semanas/meses) sale de la misma. `prototipo/index.html` ya se puede borrar.
- Arreglo 9/12: números "al revés" al tipear (inputs `type=number` se re-renderizaban y perdían el cursor) → ahora `type=text inputmode=decimal` en todo el prototipo. Regla: en pantallas que re-renderizan al tipear, no usar `type=number`.
- Hecho: **Compras** (`ed-compras.js`: proveedores, nueva compra con extras prorrateados por valor, costo promedio ponderado + costo de reposición `v.repo`, suma stock y movimiento COMPRA) y **Gastos** (`ed-gastos.js`: fijos/variables, categorías, período, ganancia − gastos estimada). La Calculadora usa `repo` si existe.
- Hecho: **Importar y exportar** (`ed-importar.js`: asistente con planilla de ejemplo, agrupación en productos, errores por fila a resolver/omitir, color nuevo con muestra; exportación CSV real de stock, ventas, clientas, movimientos) y **Ajustes** (`ed-ajustes.js`: recargo de lista, margen bajo, stock mínimo, prefijo SKU, comisiones, categorías/talles/colores, usuarios y roles, alertas, conexión web). Recargo, margen bajo y comisiones sí impactan en Venta/Calculadora/Ganancias.
- **Escritorio completo** (12 pantallas); Ajustes ahora ocupa todo el ancho como las demás.
- Hecho: **`movil.html`** (marco de celular; barra inferior con Inicio, Venta, Stock, Calcular, Ganancia, Ajustes; la Vendedora solo ve las 3 primeras; botones ≥44 px; hoja inferior para carrito y detalle de stock). Venta móvil: un solo medio de pago, sin descuento ni clienta (eso queda en escritorio). Comparte `datos.js` y `estilos.css`.
- Revisión del móvil (9/12): barra inferior flotante con vidrio, aparición al scrollear, escala compacta (texto 14 px), Venta con productos agrupados en grilla + categorías (talle y color se eligen en una hoja), Ajustes en filas compactas con interruptores.
- Móvil: interruptores estilo iOS (perilla animada, color de acento al encender) y splash de inicio (logo con iniciales del nombre sobre el color de marca, entra con escala, se va a los 1,5 s).
- Siguiente: la clienta revisa los dos prototipos; después borrar `prototipo/index.html`, etapa 2 (base y carga). Después: aprobación de la clienta y recién ahí etapa 2.
- `prototipo/index.html` es el primer prototipo simple (Inicio/Venta/Stock/Calculadora funcionales); se borra cuando esas pantallas estén portadas al nuevo estilo.

Hecho:
- [x] Plan cerrado y guardado en `docs/` (arquitectura, conector, modelo de datos, etapas).
- [x] Planilla analizada y decisiones de la clienta registradas.
- [x] Repositorio Git con `.gitignore` y primer commit.

Pendiente de la etapa 0:
- [x] Proyecto Vercel `sistema-gestion` (equipo Hobby `gonza-team2`, repo GitHub conectado, funciones en São Paulo gru1) y proyecto Neon `sistema-gestion` (São Paulo, solo Postgres) creados el 9/12/2026.
- [x] Integración Neon conectada solo a `sistema-gestion` (no a olecommerce): Vercel tiene `DATABASE_URL` (pooled) y `DATABASE_URL_UNPOOLED` (directa, para migraciones) en Production y Development, sin Preview. Ojo: el plan decía `DIRECT_URL`; usar `DATABASE_URL_UNPOOLED`. `DATABASE_URL` de Production muestra "Needs Attention" (sin diagnosticar).
- [ ] Al crear la app (etapa 2): generar `CRON_SECRET` y `BETTER_AUTH_SECRET`; decidir si hace falta Preview.
- [ ] Cuenta en el cron externo (cron-job.org).
- [x] Versiones confirmadas (9/12/2026, detalle en `docs/plan.md`): usar Prisma 7.10.x estable (el `latest` 8 es RC); TanStack Table ahora es 9 (API nueva).
- [x] Remoto en GitHub: `GonzaloNDelvalle/sistemaDeGestion` (rama `main` subida).

Siguientes etapas: 1 Diseño (prototipo de Inicio, Venta, Stock y Calculadora) → 2 Base y carga → 3 Stock y ventas → 4 Conector OL → 5 Costos y calculadora → 6 Ganancias → 7 Alertas y celular → 8 Puesta en marcha.

Pendiente de la clienta: color de muestra de cada color; talle y color faltantes en el Sale; comisiones de cada medio de pago; costos actuales cuando los tenga; gastos fijos; stock mínimo; tipo de celular; acuerdo escrito sobre código y datos.

## Reglas
- No subir a Git la planilla, `.env` ni datos reales. La planilla vive fuera del repo (`C:\Proyectos\productosOL\`).
- No modificar `olecommerce` desde este proyecto.
- Documentación y textos de la interfaz en español.
