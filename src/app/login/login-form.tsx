"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Logo } from "@/components/logo";
import { authClient } from "@/lib/auth-client";

export function LoginForm({ logoUrl, name }: { logoUrl: string; name: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    const { error } = await authClient.signIn.email({
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    });
    if (error) {
      // Mismo mensaje para email inexistente y clave incorrecta: no revela qué usuarios existen.
      setError(error.code === "INVALID_ORIGIN" || error.code === "MISSING_OR_NULL_ORIGIN" ? "Entrá desde la dirección oficial del sistema (la de siempre) para ingresar." : error.status === 403 ? "Este usuario está desactivado." : error.status === 429 ? "Demasiados intentos. Esperá un momento." : "Email o clave incorrectos.");
      setBusy(false);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <form onSubmit={onSubmit} className="glass strong grid w-full max-w-sm gap-4 p-6" aria-labelledby="login-title">
        <div style={{ display: "grid", gap: 6, justifyItems: "start" }}>
          <Logo src={logoUrl} name={name} height={40} className="brand-ink" />
          <h1 id="login-title" className="text-xl font-bold">Ingresar</h1>
        </div>
        <label className="field">Email<input name="email" type="email" autoComplete="username" required /></label>
        <label className="field">Clave<input name="password" type="password" autoComplete="current-password" required /></label>
        <p className="err" role="alert">{error}</p>
        <button className="btn primary" disabled={busy}>{busy ? "Ingresando…" : "Ingresar"}</button>
      </form>
    </main>
  );
}
