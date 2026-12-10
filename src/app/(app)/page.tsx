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
    <>
      <div className="top"><div><h1>Hola, {user.name}</h1>
        <p className="muted">{user.role === "OWNER" ? "Entraste como dueña: ves todo." : "Entraste como vendedora: venta, stock en consulta, clientas, cambios y devoluciones."}</p></div></div>
      <div className="glass soon-card">
        <h2>Tu panel de inicio</h2>
        <p className="muted">Acá van a ir las ventas del día, el stock bajo y las alertas. Se arma cuando estén las ventas y el stock.</p>
      </div>
    </>
  );
}
