// Service worker mínimo: hace instalable la app. No guarda páginas ni datos (hay datos de clientas y de ventas):
// todo va siempre a la red. Sin conexión, el navegador muestra su aviso normal.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
