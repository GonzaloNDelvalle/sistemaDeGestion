import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";

/**
 * Login con email y clave. Nadie se registra solo (disableSignUp): la dueña crea a cada persona.
 * Roles: OWNER (todo) y SELLER (sin costos, ganancias, compras, gastos ni ajustes).
 */
export const auth = betterAuth({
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
