import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getBrand } from "@/lib/settings";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <Guard />
    </Suspense>
  );
}

// Si ya hay una sesión válida, no se muestra el login. Se valida en el servidor, no solo la cookie.
async function Guard() {
  if (await getCurrentUser()) redirect("/");
  const brand = await getBrand();
  return <LoginForm logoUrl={brand.logoUrl} name={brand.name} />;
}
