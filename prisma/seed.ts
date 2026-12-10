// Datos mínimos de arranque (no son datos reales de la clienta): la fila de Ajustes con la marca de OL.
import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  await db.settings.upsert({
    where: { id: "main" },
    update: {},
    create: { id: "main", brandName: "OL. Indumenti", skuPrefix: "OI", primaryColor: "#3d2105", accentColor: "#8e5a35" },
  });
  console.log("Ajustes listos. Filas:", await db.settings.count());
}
main().finally(() => db.$disconnect());
