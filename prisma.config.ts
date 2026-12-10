import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migraciones: conexión directa (sin pooler). La app usa DATABASE_URL (pooled) con el adaptador de Neon.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "" },
});
