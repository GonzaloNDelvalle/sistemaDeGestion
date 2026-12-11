// Restablece la clave de un usuario desde la terminal (para cuando la dueña la olvida y no hay otra dueña que se la cambie):
//   pnpm db:reset-password email@ejemplo.com "nueva clave de 10+ caracteres"
// Cierra todas las sesiones abiertas de esa persona.
import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  const [emailArg, password] = process.argv.slice(2);
  const email = emailArg?.trim().toLowerCase();
  if (!email || !password) throw new Error('Uso: pnpm db:reset-password email@ejemplo.com "nueva clave"');
  if (password.length < 10) throw new Error("La clave debe tener al menos 10 caracteres.");
  const user = await db.user.findUnique({ where: { email }, select: { id: true, name: true } });
  if (!user) throw new Error(`No existe un usuario con el email ${email}.`);
  const acc = await db.account.findFirst({ where: { userId: user.id, providerId: "credential" }, select: { id: true } });
  if (!acc) throw new Error("Ese usuario no tiene cuenta con clave.");
  await db.account.update({ where: { id: acc.id }, data: { password: await hashPassword(password) } });
  await db.session.deleteMany({ where: { userId: user.id } });
  console.log(`Clave de ${user.name} (${email}) restablecida. Se cerraron sus sesiones.`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); }).finally(() => db.$disconnect());
