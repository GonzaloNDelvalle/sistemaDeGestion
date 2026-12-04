# Sistema de gestión: contexto y plan inicial

Fecha: 4/12/2026. Punto de partida para planificar. Todo es revisable.

## Qué es
Producto independiente de gestión (stock, ventas, costos, ganancias, calculadora de precios).
Funciona solo o conectado a una web mediante un conector. Primer cliente: OL. Indumenti.
Debe poder venderse a otros clientes, tengan o no web.

## Primer cliente
- Reventa de indumentaria femenina, en pesos. Vende en su web propia y en un local físico.
- Unos 200 productos con 1 a 3 variantes (talle y color).
- Lo usa ella, sobre todo en notebook; consulta y alertas en el celular.
- Dolores: carga inicial, calcular costos, enterarse tarde de la falta de stock.
- Sin facturación en la versión 1. Presupuesto y plazo no son un problema.

## Referencia: la web actual (C:\Proyectos\olecommerce)
Solo consulta. No modificar desde este proyecto: los cambios del conector van después, en una rama propia.
- Next.js 16, React 19, TypeScript, Postgres en Neon + Prisma 6, Better Auth, Tailwind 4, Resend, Sentry, Vitest, Playwright, Vercel.
- `prisma/schema.prisma`: ProductVariant tiene `sku` único, `stock` y `reservedStock`; no guarda costos.
- `src/modules/orders/inventory.ts`: operaciones atómicas de stock (reservar, liberar, confirmar, tomar disponible).
- `DESIGN.md`: paleta y reglas de diseño de OL.
- Leer su AGENTS.md: esta versión de Next tiene cambios; consultar la documentación en node_modules.

## Alcance de la versión 1
Login y roles; productos y variantes; importar y exportar Excel; stock con historial y mínimos;
venta en el local; proveedores y compras; gastos; comisiones editables; calculadora de precios;
ganancias y panel; alertas (push, email, panel); conector con OL.
Fuera: facturación ARCA, Mercado Libre, otros conectores, modo sin conexión.

## Decisiones
- Repositorio, base de datos y despliegue propios.
- Una instalación por cliente (mismo código). Nada de OL fijo en el código: marca, colores y nombres de atributos se configuran.
- Hasta dos atributos por variante, con nombre configurable.
- Dinero en Decimal. Cada cambio de stock y su movimiento van en la misma transacción.
- Toda venta (local o web) termina en `Sale`, con precio, costo y cargos del momento.
- Ganancia con costo promedio ponderado; precio sugerido con costo de reposición.

## Conexión con la web
El sistema lleva el historial del stock físico; la web guarda una copia y sus reservas. Vínculo por SKU.
1. Venta web pagada, cancelada o reintegrada: la web avisa.
2. Compra o ajuste: el sistema envía diferencias (+5, -1), nunca totales.
3. Venta en el local: antes de confirmar, pide la unidad a la web (respeta reservas).
4. Web caída: la venta se registra, queda pendiente y marcada para revisar.
5. Control diario de diferencias, sin corrección automática.
Técnica: cola de eventos con reintentos e identificador único; pedidos firmados con HMAC y clave por instalación.
En OL, bloquear la edición manual de stock cuando esté conectada, o hacer que también avise.

## Stack
Next.js, React, TypeScript, Neon + Prisma, Better Auth, Tailwind, React Hook Form + Zod, Resend + React Email,
Vitest, Playwright, Sentry. Nuevo: PWA + `web-push`, TanStack Table, Recharts, ExcelJS.
Confirmar versiones y compatibilidad antes de instalar.

## Modelo de datos (borrador)
User, Settings, Product, Variant, Category, Supplier, Purchase, PurchaseLine, StockMovement,
Sale, SaleLine, Expense, FeeRule, PushSubscription, Alert, Connection, ExternalLink, IntegrationEvent.

## Pantallas
Inicio, Venta en el local, Stock, Compras, Gastos, Calculadora, Ganancias, Importar, Ajustes.
Prioridad notebook; en celular: inicio, venta, stock, calculadora, ajustes y resumen de ganancias.

## Calculadora
precio = costo unitario total / (1 - % cargos sobre la venta - % margen deseado)
Incluye modo inverso, precio mínimo sin pérdida, cuotas, descuentos y comisiones por canal y medio de pago.

## Alertas
Stock bajo o agotado (push y panel), venta web pagada (push), resumen diario (email), margen bajo (panel).
En iPhone: iOS 16.4 o superior y la app agregada a la pantalla de inicio.

## Etapas
0. Preparación: planilla, repositorio y base nuevos, plan cerrado.
1. Diseño: prototipo de Inicio, Venta, Stock y Calculadora, aprobado por ella.
2. Base y carga: login, productos, variantes, importador.
3. Stock y ventas del local.
4. Conector OL, probado con ventas web y locales a la vez.
5. Costos y calculadora.
6. Ganancias y reportes.
7. Alertas y celular.
8. Puesta en marcha: conteo inicial, capacitación, dos semanas sin planilla paralela.

## Para definir en la planificación
- Contrato exacto de la API del conector y qué cambia en olecommerce.
- Dónde se crean los productos nuevos y quién manda sobre el precio.
- Cambios de prenda, devoluciones, señas y ventas fiadas.
- Roles, si alguien más vende en el local.
- Planes de Vercel y Neon (el uso comercial en Vercel requiere Pro).

## Pendiente de la clienta
Planilla de productos; medios de pago y comisiones del local; gastos fijos; stock mínimo; tipo de celular.
Acordar por escrito la propiedad del código, su licencia de uso y que los datos son de ella.

## Cuidado
No subir a Git la planilla de la clienta, archivos .env ni datos reales.
