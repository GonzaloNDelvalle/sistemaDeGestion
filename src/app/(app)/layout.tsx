import { Suspense } from "react";
import { requireUser, type CurrentUser } from "@/lib/session";
import { LogoutButton } from "@/components/logout-button";

const ROLE_LABEL = { OWNER: "Dueña", SELLER: "Vendedora" } as const;

// Leer la sesión necesita la cookie del pedido, así que va detrás de <Suspense> (Cache Components).
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<p className="p-8 muted">Cargando…</p>}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return <Shell user={user}>{children}</Shell>;
}

function Shell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  return (
    <>
      <header className="glass strong m-3 flex items-center gap-3 px-4 py-2">
        <b className="text-brand text-lg">OL. Indumenti</b>
        <span className="flex-1" />
        <span className="text-sm text-muted">
          {user.name} · {ROLE_LABEL[user.role]}
        </span>
        <LogoutButton />
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4">{children}</main>
    </>
  );
}
