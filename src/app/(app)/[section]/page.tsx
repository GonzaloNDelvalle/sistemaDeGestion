import { Suspense } from "react";
import { notFound } from "next/navigation";
import { NAV } from "@/lib/nav";
import { requireRole } from "@/lib/session";

// Marcador de las pantallas que se construyen en etapas siguientes. Respeta el rol desde ya.
export default function Section({ params }: PageProps<"/[section]">) {
  return (
    <Suspense fallback={null}>
      <Body params={params} />
    </Suspense>
  );
}

async function Body({ params }: { params: PageProps<"/[section]">["params"] }) {
  const { section } = await params;
  const item = NAV.find((n) => n.href === `/${section}`);
  if (!item) notFound();
  if (item.owner) await requireRole("OWNER");
  return (
    <>
      <div className="top"><div><h1>{item.label}</h1><p className="muted">Se construye en una etapa siguiente</p></div></div>
      <div className="glass soon-card">
        <div style={{ fontSize: 42 }} aria-hidden="true">{item.icon}</div>
        <h2>{item.label}</h2>
        <p className="muted">Todavía no está hecha. El diseño ya está en el prototipo.</p>
      </div>
    </>
  );
}
