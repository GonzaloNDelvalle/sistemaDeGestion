"use client";
import { useRef, useState } from "react";
import { WEB_LIMITS, type CategoryNode } from "@/lib/categories";
import * as A from "./actions";

type RunFn = (fn: () => Promise<A.Result>, okText: string, after?: () => void) => void;
type Props = { tree: CategoryNode[]; run: RunFn; pending: boolean };
type Draft = { id: string | null; name: string; parentId: string | null };

const NEW: Draft = { id: null, name: "", parentId: null };
const OPTION_MAX = 36;
// Un <select> toma el ancho de su opción más larga: un nombre muy largo ensancharía la pantalla en el celular.
const short = (s: string) => (s.length > OPTION_MAX ? `${s.slice(0, OPTION_MAX - 1)}…` : s);

/** Categorías con un nivel de subcategorías, igual que la web. Las categorías se manejan desde acá: la web las toma por nombre. */
export function CategoriasCard({ tree, run, pending }: Props) {
  const [draft, setDraft] = useState<Draft>(NEW);
  const nameRef = useRef<HTMLInputElement>(null);
  const editing = draft.id !== null;
  const editingHasChildren = editing && tree.some((c) => c.id === draft.id && c.children.length > 0);
  // Una principal con subcategorías no puede pasar a ser sub; tampoco se ofrece colgarse de sí misma.
  const parents = tree.filter((c) => c.id !== draft.id);
  const total = tree.reduce((n, c) => n + 1 + c.children.length, 0);

  const save = () => run(() => A.saveCategory(draft), editing ? "Categoría actualizada" : "Categoría agregada", () => setDraft(NEW));
  const edit = (c: CategoryNode, parentId: string | null) => {
    setDraft({ id: c.id, name: c.name, parentId });
    nameRef.current?.focus(); // el formulario queda abajo de la lista: se lleva el foco (y la vista) hasta él
  };
  const remove = (c: CategoryNode) => run(() => A.deleteCategory(c.id), "Categoría quitada");

  return (
    <section className="ajx-card">
      <header className="ajx-card-h">
        <h3>Categorías · {total}</h3>
        <p>Cada categoría puede tener subcategorías (por ejemplo Denim › Shorts). Crealas y renombralas desde acá: la web las toma de los productos que se le envían.</p>
      </header>
      <div className="ajx-card-b">
        <ul className="cat-tree">
          {tree.map((c) => (
            <li key={c.id} className={draft.id === c.id ? "on" : undefined}>
              <CatLine node={c} onEdit={() => edit(c, null)} onDelete={() => remove(c)} pending={pending} />
              {c.children.length > 0 && (
                <ul>
                  {c.children.map((s) => (
                    <li key={s.id} className={draft.id === s.id ? "on" : undefined}>
                      <CatLine node={s} onEdit={() => edit(s, c.id)} onDelete={() => remove(s)} pending={pending} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>

        <form className="ajx-add cat-add" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <input ref={nameRef} aria-label="Nombre de la categoría" placeholder={editing ? "Nombre" : "Nueva categoría"} value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={WEB_LIMITS.category} />
          <select aria-label="Dónde va" value={draft.parentId ?? ""} disabled={editingHasChildren}
            title={editingHasChildren ? "Tiene subcategorías: queda como principal" : undefined}
            onChange={(e) => setDraft({ ...draft, parentId: e.target.value || null })}>
            <option value="">Categoría principal</option>
            {parents.map((p) => <option key={p.id} value={p.id} title={p.name}>Dentro de {short(p.name)}</option>)}
          </select>
          <button className="btn primary sm" disabled={pending || !draft.name.trim()}>{editing ? "Guardar" : "Agregar"}</button>
          {editing && <button type="button" className="btn sm" onClick={() => setDraft(NEW)}>Cancelar</button>}
        </form>
        {editing && <p className="ajx-hint">Los SKU no cambian. Si la categoría ya está en la web, sus productos se vuelven a enviar para que queden en la categoría nueva.</p>}
      </div>
    </section>
  );
}

function CatLine({ node, onEdit, onDelete, pending }: { node: CategoryNode; onEdit: () => void; onDelete: () => void; pending: boolean }) {
  const count = node.products === 1 ? "1 producto" : `${node.products} productos`;
  return (
    <div className="cat-line">
      <span className="cat-name">{node.name}</span>
      <span className="muted small">{count}</span>
      <span className="cat-actions">
        <button type="button" className="btn sm" disabled={pending} onClick={onEdit} aria-label={`Editar ${node.name}`}>Editar</button>
        {!node.used && <button type="button" className="btn sm" disabled={pending} onClick={onDelete} aria-label={`Quitar ${node.name}`}>Quitar</button>}
      </span>
    </div>
  );
}
