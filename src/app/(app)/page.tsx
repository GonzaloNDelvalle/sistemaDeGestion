import { Suspense } from "react";
import { requireUser } from "@/lib/session";

export default function Home() {
  return (
    <Suspense fallback={null}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  const user = await requireUser();
  return (
    <section className="glass p-6">
      <h1 className="text-2xl font-bold">Hola, {user.name}</h1>
      <p className="muted mt-1">
        {user.role === "OWNER"
          ? "Entraste como dueña: ves todo."
          : "Entraste como vendedora: venta, stock en consulta, clientas, cambios y devoluciones."}
      </p>
    </section>
  );
}
