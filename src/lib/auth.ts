import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";

/**
 * Login con email y clave. Nadie se registra solo (disableSignUp): la dueña crea a cada persona.
 * Roles: OWNER (todo) y SELLER (sin costos, ganancias, compras, gastos ni ajustes).
 */
// Direcciones propias de este despliegue (Vercel las inyecta): así se puede ingresar también desde el alias del
// proyecto o de la rama, no solo desde BETTER_AUTH_URL. Es lo mismo que ya sirve esta app, no un dominio ajeno.
const trustedOrigins = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
  .filter((h): h is string => Boolean(h))
  .map((h) => `https://${h}`);

export const auth = betterAuth({
  trustedOrigins,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10, maxPasswordLength: 128 },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "SELLER", input: false },
      isActive: { type: "boolean", defaultValue: true, input: false },
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
  databaseHooks: {
    session: {
      create: {
        // Un usuario desactivado no puede abrir sesión nueva.
        before: async (session) => {
          const user = await db.user.findUnique({ where: { id: session.userId }, select: { isActive: true } });
          if (!user?.isActive) throw new APIError("FORBIDDEN", { message: "Usuario desactivado" });
        },
      },
    },
  },
  plugins: [nextCookies()],
});
