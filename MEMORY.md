# Memoria del proyecto

Resumen corto para retomar sin releer todo. Actualizar al terminar cada sesión de trabajo.
Última actualización: 11/12/2026.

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
- Stack: Next.js 16 + React 19 + TS, Prisma 7.10 + Neon, Better Auth, Tailwind 4, RHF + Zod, Resend, Vitest, Playwright, Sentry, PWA + web-push, TanStack Table, Recharts, ExcelJS. pnpm.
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
**Etapa actual: 3. Stock y ventas** (Etapa 2 casi cerrada; faltan exportar a Excel, subir logo y pestañas de Ajustes). La etapa 0 solo deja pendiente el cron-job.org (se crea cuando haya URL de la app).

Etapa 1 (Diseño) **terminada** el 9/12/2026, pendiente de que la clienta la revise: dos prototipos HTML en `prototipo/` con datos inventados (commit `ecd370e`). Para verlos: `preview_start` "prototipo" y abrir `http://127.0.0.1:4173/escritorio.html` o `movil.html` (con `localhost` falla, usar 127.0.0.1).
- **Escritorio** (12 pantallas): Inicio bento, Venta, Stock, Productos, Clientas, Cambios y devoluciones, Compras, Gastos, Calculadora, Ganancias, Importar y exportar, Ajustes. Glassmorphism, marca configurable, hamburguesa, campanita de alertas, aparición al scrollear. Un archivo `ed-*.js` por pantalla; datos en `datos.js`.
- **Móvil** (`movil.html`): Inicio, Venta, Stock, Calcular, Ganancia, Ajustes; barra flotante con vidrio, splash de 1,5 s, interruptores iOS. La vendedora solo ve Inicio, Venta y Stock.
- Decisiones de diseño: **escritorio primero**, móvil complementario (plan.md sección 5). Sale al crear producto = sin recargo y sin web (editable). Cambios y devoluciones: el stock vuelve al recibir y revisar. Compras: costo promedio ponderado + costo de reposición. Ganancia solo con costo cargado. El logo real de OL se pasa más adelante (imagen) y reemplaza las iniciales del splash/cabecera.
- Reglas del prototipo (útiles al portar a React): en pantallas que se redibujan al tipear no usar `type=number`; la lógica de precios (recargo, débito, comisiones) está en `ed-venta.js`, `ed-calculadora.js`, `ed-ganancias.js`.

Etapa 2: ver "Etapa 2" abajo.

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

Siguientes etapas: 2 Base y carga → 3 Stock y ventas → 4 Conector OL → 5 Costos y calculadora → 6 Ganancias → 7 Alertas y celular → 8 Puesta en marcha.

Pendiente de la clienta: color de muestra de cada color; talle y color faltantes en el Sale; comisiones de cada medio de pago; costos actuales cuando los tenga; gastos fijos; stock mínimo; tipo de celular; acuerdo escrito sobre código y datos.

## Etapa 2 (Base y carga): en curso
Hecho el 9/12/2026 (sin commitear todavía):
- App Next.js 16.5.1 + React 19.3 + TS 5.9 + Tailwind 4 en la **raíz del repo** (`src/`), pnpm, `output: "standalone"`. Compila (`pnpm build`). Ojo: el scaffold activa `cacheComponents` y `partialPrefetching` en `next.config.ts`; leer `node_modules/next/dist/docs/` antes de escribir código de Next (`AGENTS.md`). TypeScript quedó en 5 (el plan decía 7: revisar compatibilidad antes de subir).
- Prisma 7.10.1 + adaptador Neon: `prisma/schema.prisma` con Settings, Category, Size, Color, Supplier, Product, Variant, StockMovement; `prisma.config.ts` migra con `DATABASE_URL_UNPOOLED`; cliente en `src/lib/db.ts` (usa `DATABASE_URL`); generado en `src/generated/` (ignorado en Git). Faltan tablas de Better Auth (se agregan al configurar el login).
- `.env` local con las URLs de Neon verificado (10/12/2026). Primera migración `inicial` aplicada en Neon (tablas de catálogo y stock) y `pnpm db:seed` carga la fila de Ajustes de OL. Comandos: `pnpm db:migrate`, `pnpm db:deploy`, `pnpm db:seed`.
- **Logo y splash hechos (10/12/2026, sin commitear)**: `public/logo.png` (OL., transparente, sacado del JPG blanco que pasó la dueña) se pinta como máscara CSS (`src/components/logo.tsx`), así toma el color de marca (café en barra, menú y login; claro sobre café en el splash). `src/components/splash.tsx`: 1,5 s, escala suave, una vez por sesión, oculto con movimiento reducido. `Settings.logoUrl` vacío = `/logo.png`. **Falta** poder subir otro logo desde Ajustes (necesita almacenamiento de archivos, p. ej. Vercel Blob) cuando se venda a otro cliente.
- **Stock y Productos hechos (10/12/2026, sin commitear)**: `/stock` (dueña y vendedora; la vendedora solo consulta y no recibe costos desde el servidor) con KPIs, filtros, **Ajustar** (conteo, ingreso, merma; motivo obligatorio; transacción con movimiento en el historial; nunca negativo) e **Historial**; `/productos` (solo dueña) con listado y variantes desplegables, alta/edición con SKU automático fijo `[OI-]CAT-MODELO-TALLE-COLOR` (modelo = nombre sin la primera palabra, hasta 5 letras + iniciales; color 3 letras + iniciales; si existe se agrega -2), precio propio por variante, descuento, Sale, web, archivar. Código en `src/modules/{stock,productos}`. Probado con datos de prueba ya borrados. Falta: cargar costos (Compras), exportar a Excel, quitar variantes, diferencias con la web.
- **Importador hecho (10/12/2026, sin commitear)**: `/importar` (solo dueña, ExcelJS) en `src/modules/importar/` (`parse.ts` puro, `actions.ts` con vista previa y confirmación que relee el archivo en el servidor, `colors.ts` sugiere el hex). Lee Config, Productos, Accesorios (→ Accesorios › Cintos) y Sale (SKU `OI-SAL-N°`, sin recargo, sin web); agrupa por nombre exacto; colores unifican mayúsculas; stock inicial = Stock actual con movimiento INITIAL; costos vacíos; SKU existentes se saltean (reimportar no duplica). 4 piezas de Sale idénticas se unen sumando stock (aviso). Probado con la planilla real: 186 productos, 228 variantes, 211 unidades, cuadra con docs/analisis-planilla.md. **La base quedó vacía a propósito: la dueña debe correr la importación real desde la pantalla** (elige los hex de los 36 colores). Falta: exportar, e importar el historial de Ventas (cuando existan las tablas de ventas).
- **Ajustes hecho (10/12/2026, sin commitear)**: `/ajustes` (solo dueña) con pestañas General (nombre, colores, recargo, margen bajo, stock mínimo, prefijo SKU), Catálogo (categorías, talles, colores: alta y baja si no están en uso; el código SKU sale del nombre) y Usuarios (crear con clave inicial, rol, desactivar; desactivar cierra sus sesiones). Código en `src/modules/ajustes/` (schemas Zod, actions con `requireRole`, queries, UI cliente). Probado de punta a punta con usuarios de prueba (ya borrados). Faltan pestañas Comisiones, Alertas y Conexión web (necesitan tablas nuevas). Arreglado bucle de redirección login↔inicio con cookie inválida (el login valida la sesión en el servidor).
- **Layout hecho (10/12/2026, sin commitear)**: `src/components/app-shell.tsx` (barra de vidrio, menú hamburguesa, campana, avatar), menú por rol desde `src/lib/nav.ts` (vendedora no ve las pantallas `owner`), marca (nombre y colores) leída de Settings con `getBrand()` en `src/lib/settings.ts` (cache con tag `settings`: al guardar Ajustes llamar `revalidateTag`), `[section]/page.tsx` como marcador de pantallas aún no hechas (ya exige rol). Falta splash y logo.
- **Login hecho y desplegado (10/12/2026)** en https://sistema-gestion-swart.vercel.app (commits 7f753c5, 64476a5, 700f2ce; cuenta de la dueña creada con `db:seed`). Vercel: `BETTER_AUTH_URL` y `BETTER_AUTH_SECRET` cargadas en Production; `vercel.json` fija framework nextjs (el proyecto venía como sitio estático) y `pnpm-workspace.yaml` aprueba scripts de prisma/esbuild (pnpm 12 los bloquea). La base de Neon es la misma en local y producción: Better Auth 1.7.30 (`src/lib/auth.ts`), sin registro público (la dueña crea usuarios), roles OWNER/SELLER en `User.role`, `isActive` bloquea el ingreso, sesión 14 días. `src/proxy.ts` (chequeo optimista por cookie), `src/lib/session.ts` (`requireUser`, `requireRole`; usar también en cada server action), `/login`, grupo `src/app/(app)/` con sesión detrás de `<Suspense>` (obligatorio con Cache Components). Migración `auth` aplicada. Probado: sin sesión → /login; dueña y vendedora entran; clave mala 401; desactivado 403; registro cerrado. `.env` tiene `BETTER_AUTH_SECRET`/`BETTER_AUTH_URL`;
**Todo lo de la Etapa 2 está commiteado y subido a GitHub y desplegado en Vercel** (commit b08611f). La dueña ya importó su planilla real en la base (191 productos, 235 variantes). Pendiente aparte: exportar a Excel, subir logo desde Ajustes, pestañas Comisiones/Alertas/Conexión web.

## Etapa 3 (Ventas): en curso
Hecho el 10/12/2026 (sin commitear): pantalla **Venta** (`/venta`, dueña y vendedora) para Local e Instagram. Migración `ventas` (SalesChannel, PaymentMethod, Customer, CustomerCredit, Sale, SaleLine, SalePayment; `db:seed` carga los canales Local/Web/Instagram y los medios Efectivo, Transferencia, Débito, Crédito, Mercado Pago, Saldo a favor). Código en `src/modules/ventas/`: `pricing.ts` (cálculo puro compartido pantalla/servidor), `queries.ts` (sin costos; comisiones solo para la dueña), `actions.ts` (`confirmSale` recalcula todo en el servidor, transacción: venta, stock con WHERE anti-sobreventa, movimiento SALE, saldo a favor, número L-0001; `requestId` evita duplicar; `createCustomer`), `venta-client.tsx`. Probado con datos de prueba (ya borrados, contadores en 1): descuento con motivo, mezcla efectivo + crédito con recargo solo sobre lo que admite (Sale sin recargo), saldo a favor, Instagram sin Débito. `.claude/launch.json` ahora tiene el servidor "app" (pnpm dev, puerto 3000).
- **Comisiones en 0** hasta que la clienta las pase (`PaymentMethod.feePercent`; falta pestaña en Ajustes y las FeeRule por cuotas/fechas).
- Instagram hoy NO pide la unidad a la web (eso es la Etapa 4, conector); `Sale.syncStatus` queda NOT_REQUIRED.
- **Cambios y devoluciones hechos (10/12/2026, sin commitear)**: `/cambios` (dueña y vendedora; el dinero devuelto solo lo ve la dueña). Migración `devoluciones` (Return, ReturnLine, Counter, `PaymentMethod.isSystem` con el medio interno "Crédito por cambio", oculto en Venta). Código en `src/modules/devoluciones/`: `searchSales` (venta por número o clienta, con lo que queda por devolver de cada línea), `registerReturn` (devolución con reintegro o saldo a favor; cambio = devolución + venta nueva vinculada con la diferencia cobrada o devuelta; no deja devolver más de lo vendido; números R-0001 / C-0001; `requestId` anti-duplicado), `receiveReturn` (recibir y revisar: OK vuelve al stock con movimiento RETURN; dañada = movimiento SHRINKAGE sin reponer). Probado de punta a punta con datos de prueba (ya borrados). Falta: cancelar una devolución pendiente (`CANCELLED` existe en el modelo, sin pantalla), aviso a la web al volver el stock (Etapa 4), reportes (el cambio cuenta en el mes de la venta original).
- Pendiente de Etapa 3: **Clientas** (pantalla completa; hoy solo alta rápida desde Venta), historial/listado de ventas, anular venta (hay `SALE_VOID` y `status` en el modelo), importar el historial de Ventas de la planilla, Inicio con ventas del día.
- Detalle a revisar: un SKU importado trae "&" (`OI-BIK-B&W-M-NEGYB`); `skuCodeFrom` debería limpiar símbolos.

## Revisión del 11/12/2026 (UX, desarrollo, usuaria)
**Graves: arreglados el 11/12/2026 (sin commitear)**: (1) parser es-AR único `src/lib/number.ts` (`parseNum`, "15.000" = 15000) usado en venta, productos y ajustes; (2) **Ventas realizadas** (`/ventas`, ambas roles) con filtros y detalle, y **anular venta** solo dueña (`voidSale` en `ventas/historial-actions.ts`: devuelve stock con movimiento `SALE_VOID` y el saldo a favor usado; no anula ventas con devoluciones, de un cambio, históricas ni de la web); (3) Vitest (36 tests: `parseNum`, `calcSale`) + CI en `.github/workflows/ci.yml` (lint, tipos, tests); `pnpm test`; (4) **exportar respaldo** a Excel en `/api/export` (botón en Importar y exportar, solo dueña: productos, ventas, detalle, devoluciones, clientas, movimientos); (5) tope de descuento de la vendedora (`Settings.sellerMaxDiscount`, 10 % por defecto, la dueña sin tope) y reintegro de dinero solo dueña salvo `Settings.sellerCanRefund` (ambos en Ajustes > General); (6) **Mi cuenta** (`/cuenta`, cambiar clave y cerrar otras sesiones), restablecer clave de otro en Ajustes > Usuarios y `pnpm db:reset-password email "clave"` para la dueña. Migración `anular_y_controles` aplicada en Neon. Probado de punta a punta con usuarios y producto de prueba (ya borrados; los contadores de venta quedaron en 1). Fechas: usar `fmtAR` (`src/lib/dates.ts`), no `toLocaleString` (rompe la hidratación). Lint: las reglas nuevas del compilador de React (`set-state-in-effect`, `refs`) quedaron como aviso, refactorizar de a poco.
**Medios y leves hechos el 11/12/2026** (commit aparte del de los graves): búsqueda por palabras (`matchWords`), precio de lista en Venta, aviso si el precio cambió (`expectedTotal`), bloqueo del saldo a favor (`FOR UPDATE`), compartir por WhatsApp, **Inicio** con ventas del día y stock (y campanita con alertas reales, `src/modules/inicio`), menú con "Pronto" en lo no construido, **Clientas** completa (`src/modules/clientas`, `CustomerPicker` en Venta y Cambios, duplicados por nombre/teléfono), "recibir ahora" y **cancelar devolución** (dueña), `aria-pressed` en filtros. Probado de punta a punta con datos de prueba (ya borrados).
**Paginación y pendientes cerrados el 11/12/2026**: Stock, Productos y Clientas se buscan y paginan en el servidor (filtros en la URL: `src/components/url-filters.tsx`, `src/lib/paging.ts`; 50/30/40 por página); Venta y Cambios buscan productos y clientas con acciones del servidor (`searchVariants`, `searchCustomers`, hook `use-variant-search.ts`): el catálogo ya no viaja entero al navegador. Búsqueda sin acentos con la extensión `unaccent` de Postgres (migración `unaccent`; `src/lib/search.ts`). Clientas: descargar los datos de una clienta, borrar sus datos personales (queda "Clienta eliminada", no se puede con saldo o devolución pendiente) y unir fichas repetidas (solo dueña). Importador limpia el SKU (`cleanSku`, sin "&"); el SKU `OI-BIK-B&W…` ya se corrigió en la base. Decisión: Vercel Hobby y Neon gratis se quedan así.
**Todavía pendiente**: definir con la clienta el recargo de lista en los cambios (hoy se aplica a toda la prenda nueva; alternativa: solo a la diferencia); Sentry antes de la puesta en marcha; mostrar el aviso "Pronto" en lo no construido hasta que existan. Siguiente: **Etapa 4 (conector con la web)**.
**Lo que corresponde a pantallas no construidas quedó anotado en `docs/plan.md` sección 11** (qué incluir y qué evitar en Inicio, Clientas, Compras, Gastos, Calculadora, Ganancias, Ajustes, móvil, conector y puesta en marcha).

## Reglas
- No subir a Git la planilla, `.env` ni datos reales. La planilla vive fuera del repo (`C:\Proyectos\productosOL\`).
- No modificar `olecommerce` desde este proyecto.
- Documentación y textos de la interfaz en español.
