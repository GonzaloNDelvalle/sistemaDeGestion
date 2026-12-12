import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Chequeo optimista: si no hay cookie de sesión, al login. La validación real (sesión vigente, rol)
// se hace en el servidor con requireUser / requireRole.
const MOBILE = /Android.+Mobile|iPhone|iPod|Windows Phone/i;

export function proxy(request: NextRequest) {
  const hasCookie = !!getSessionCookie(request);
  const { pathname } = request.nextUrl;
  if (!hasCookie && pathname !== "/login") return NextResponse.redirect(new URL("/login", request.url));

  // En el celular, la entrada es la app móvil (/m). "Versión completa" deja una cookie para quedarse en la de escritorio;
  // al volver a /m se borra. Solo se redirige la raíz: los enlaces directos a otras pantallas siguen funcionando.
  if (pathname === "/") {
    if (request.nextUrl.searchParams.get("full") === "1") {
      const res = NextResponse.redirect(new URL("/", request.url));
      res.cookies.set("full", "1", { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax" });
      return res;
    }
    if (!request.cookies.get("full") && MOBILE.test(request.headers.get("user-agent") ?? "")) return NextResponse.redirect(new URL("/m", request.url));
  }
  if ((pathname === "/m" || pathname.startsWith("/m/")) && request.cookies.get("full")) {
    const res = NextResponse.next();
    res.cookies.delete("full");
    return res;
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!api/auth|api/connector|api/cron|manifest.webmanifest|sw.js|icons/|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico|webp)$).*)"] };
