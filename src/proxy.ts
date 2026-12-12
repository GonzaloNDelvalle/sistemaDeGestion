import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Chequeo optimista: si no hay cookie de sesión, al login. La validación real (sesión vigente, rol)
// se hace en el servidor con requireUser / requireRole.
export function proxy(request: NextRequest) {
  const hasCookie = !!getSessionCookie(request);
  const { pathname } = request.nextUrl;
  if (!hasCookie && pathname !== "/login") return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}

export const config = { matcher: ["/((?!api/auth|api/connector|api/cron|manifest.webmanifest|sw.js|icons/|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico|webp)$).*)"] };
