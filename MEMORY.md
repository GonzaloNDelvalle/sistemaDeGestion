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
**Etapa actual: 0. Preparación.**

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
