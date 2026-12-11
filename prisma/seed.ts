// Datos mínimos de arranque (no son datos reales de la clienta):
// - la fila de Ajustes con la marca de OL;
// - la cuenta de la dueña, si OWNER_EMAIL y OWNER_PASSWORD están en .env.
import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  await db.settings.upsert({
    where: { id: "main" },
    update: {},
    create: { id: "main", brandName: "OL. Indumenti", skuPrefix: "OI", primaryColor: "#3d2105", accentColor: "#8e5a35" },
  });
  console.log("Ajustes listos.");

  // Canales y medios de pago de base (la dueña ajusta comisiones en Ajustes; hasta que las pase quedan en 0).
  for (const c of [
    { name: "Local", kind: "STORE", numberPrefix: "L" },
    { name: "Web", kind: "WEB", numberPrefix: "W" },
    { name: "Instagram", kind: "DIRECT", numberPrefix: "IG" },
  ] as const) await db.salesChannel.upsert({ where: { name: c.name }, update: {}, create: c });
  for (const [i, m] of ([
    { name: "Efectivo", priceType: "CASH" },
    { name: "Transferencia", priceType: "CASH" },
    { name: "Débito", priceType: "CASH", onlyStore: true },
    { name: "Crédito", priceType: "LIST" },
    { name: "Mercado Pago", priceType: "LIST" },
    { name: "Saldo a favor", priceType: "CASH", isStoreCredit: true },
  ] as const).entries()) await db.paymentMethod.upsert({ where: { name: m.name }, update: {}, create: { ...m, sortOrder: i } });
  await db.paymentMethod.upsert({ where: { name: "Crédito por cambio" }, update: {}, create: { name: "Crédito por cambio", priceType: "CASH", isSystem: true, sortOrder: 99 } });
  console.log("Canales y medios de pago listos.");

  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD;
  if (!email || !password) {
    console.log("Sin OWNER_EMAIL / OWNER_PASSWORD en .env: no se crea la dueña.");
    return;
  }
  if (password.length < 10) throw new Error("OWNER_PASSWORD debe tener al menos 10 caracteres.");
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    console.log("La dueña ya existe (no se cambia su clave).");
    return;
  }
  const id = randomUUID();
  await db.user.create({
    data: {
      id, email, name: process.env.OWNER_NAME?.trim() || "Dueña", emailVerified: true, role: "OWNER",
      accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(password) } },
    },
  });
  console.log("Dueña creada:", email);
}
main().finally(() => db.$disconnect());
