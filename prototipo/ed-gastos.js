/* Pantalla Gastos (escritorio, solo dueña): gastos fijos y variables del negocio, y qué queda después de pagarlos. */
(function () {
  const cats = ['Alquiler', 'Servicios', 'Sueldos', 'Publicidad', 'Packaging', 'Impuestos', 'Otros'];
  const D = (m, d) => new Date(2026, m, d);
  const expenses = [
    { id: 1, date: D(11, 1), cat: 'Alquiler', desc: 'Alquiler del local', amount: 220000, kind: 'fijo', rep: true },
    { id: 2, date: D(11, 3), cat: 'Servicios', desc: 'Luz', amount: 46000, kind: 'fijo', rep: true },
    { id: 3, date: D(11, 3), cat: 'Servicios', desc: 'Internet', amount: 28000, kind: 'fijo', rep: true },
    { id: 4, date: D(11, 5), cat: 'Sueldos', desc: 'Sueldo vendedora', amount: 260000, kind: 'fijo', rep: true },
    { id: 5, date: D(11, 6), cat: 'Publicidad', desc: 'Anuncios de Instagram', amount: 60000, kind: 'variable', rep: false },
    { id: 6, date: D(11, 8), cat: 'Packaging', desc: 'Bolsas y papel de seda', amount: 35000, kind: 'variable', rep: false },
    { id: 7, date: D(10, 1), cat: 'Alquiler', desc: 'Alquiler del local', amount: 220000, kind: 'fijo', rep: true },
    { id: 8, date: D(10, 3), cat: 'Servicios', desc: 'Luz', amount: 41000, kind: 'fijo', rep: true },
    { id: 9, date: D(10, 3), cat: 'Servicios', desc: 'Internet', amount: 28000, kind: 'fijo', rep: true },
    { id: 10, date: D(10, 5), cat: 'Sueldos', desc: 'Sueldo vendedora', amount: 260000, kind: 'fijo', rep: true },
    { id: 11, date: D(10, 12), cat: 'Publicidad', desc: 'Anuncios de Instagram', amount: 90000, kind: 'variable', rep: false },
    { id: 12, date: D(10, 20), cat: 'Impuestos', desc: 'Monotributo', amount: 62000, kind: 'fijo', rep: true },
  ];
  const S = { p: 'cur', cat: 'all' };
  let nextId = 13, E = null;
  const dlg = () => document.getElementById('expDlg') || Object.assign(document.body.appendChild(document.createElement('dialog')), { id: 'expDlg', className: 'glass-dlg' });
  const MN = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const range = () => S.p === 'cur' ? [new Date(2026, 11, 1), TODAY] : S.p === 'prev' ? [new Date(2026, 10, 1), new Date(2026, 10, 30)] : [new Date(2026, 9, 1), TODAY];
  const fd = d => d.getDate() + '/' + (d.getMonth() + 1);
  const inR = x => { const [a, b] = range(); return x.date >= a && x.date <= b; };
  const profitOf = () => { const [a, b] = range(); return allRows().filter(r => r.d >= a && r.d <= b).reduce((s, r) => r.cost != null ? s + r.rev - r.cost - r.fee : s, 0); };
  const sum = a => a.reduce((s, x) => s + x.amount, 0);
  const num = x => +String(x).replace(',', '.') || 0;

  views.expenses = function () {
    const inP = expenses.filter(inR), list = inP.filter(x => S.cat === 'all' || x.cat === S.cat).sort((a, b) => b.date - a.date || b.id - a.id);
    const total = sum(inP), fix = sum(inP.filter(x => x.kind === 'fijo')), vr = total - fix, gain = profitOf(), left = gain - total;
    const byCat = cats.map(c => ({ c, v: sum(inP.filter(x => x.cat === c)) })).filter(x => x.v).sort((a, b) => b.v - a.v);
    const lab = { cur: 'diciembre (hasta hoy)', prev: 'noviembre', q: 'octubre a hoy' }[S.p];
    return `
    <div class="top rv"><div><h1>Gastos</h1><p class="muted">Lo que cuesta mantener el negocio, aparte de la mercadería.</p></div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div class="pills" role="group" aria-label="Período">${[['cur', 'Este mes'], ['prev', 'Mes anterior'], ['q', '3 meses']].map(([k, l]) => `<button class="pill ${S.p === k ? 'on' : ''}" data-xp="${k}">${l}</button>`).join('')}</div><button class="btn primary" id="xnew">+ Nuevo gasto</button></div></div>
    <div class="kpis4">
      <section class="tile glass rv"><div class="eyebrow">Gastos (${lab})</div><div class="mid num">${ars(total)}</div><div class="small muted">${inP.length} registros</div></section>
      <section class="tile glass rv"><div class="eyebrow">Fijos</div><div class="mid num">${ars(fix)}</div><div class="small muted">${total ? Math.round(fix / total * 100) : 0}% del total</div></section>
      <section class="tile glass rv"><div class="eyebrow">Variables</div><div class="mid num">${ars(vr)}</div><div class="small muted">${total ? Math.round(vr / total * 100) : 0}% del total</div></section>
      <section class="tile glass rv"><div class="eyebrow">Ganancia − gastos</div><div class="mid num" style="color:${left < 0 ? 'var(--bad)' : 'var(--ok)'}">${ars(left)}</div><div class="small muted">Ganancia con costo: ${ars(gain)}</div></section>
    </div>
    <div class="calc-grid side320">
      <section class="glass panel rv"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px"><h2 style="margin:0">Detalle</h2>
        <label style="min-width:180px">Categoría<select id="xcat"><option value="all">Todas</option>${cats.map(c => `<option ${S.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Descripción</th><th>Categoría</th><th>Tipo</th><th class="r">Monto</th><th></th></tr></thead><tbody>
        ${list.map(x => `<tr><td>${fd(x.date)}</td><td><strong>${x.desc}</strong>${x.rep ? '<br><span class="muted small">Se repite todos los meses</span>' : ''}</td><td>${x.cat}</td><td><span class="tag ${x.kind === 'fijo' ? '' : 'warn'}">${x.kind === 'fijo' ? 'Fijo' : 'Variable'}</span></td><td class="r"><strong>${ars(x.amount)}</strong></td><td><button class="btn sm" data-xedit="${x.id}">Editar</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted" style="text-align:center;padding:24px">No hay gastos en este período.</td></tr>'}
        </tbody></table></div></section>
      <section class="glass panel rv"><h2>Por categoría</h2>${byCat.map(x => `<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between" class="small"><span>${x.c}</span><strong class="num">${ars(x.v)}</strong></div><div class="bar-p" style="margin:4px 0 0"><i style="width:${x.v / total * 100}%"></i></div></div>`).join('') || '<p class="muted small">Sin gastos.</p>'}
        <p class="muted small" style="margin:12px 0 0">La ganancia cuenta solo lo vendido con costo cargado, así que "ganancia − gastos" es una estimación.</p></section>
    </div>`;
  };

  function draw() {
    const d = dlg(); d.style.width = 'min(520px,96vw)';
    d.innerHTML = `<h2 style="margin-top:0">${E.id ? 'Editar gasto' : 'Nuevo gasto'}</h2><div style="display:grid;gap:12px">
      <label>Descripción (obligatoria)<input id="xdesc" value="${E.desc}" placeholder="Ej.: Alquiler, bolsas, anuncios"></label>
      <div class="field-row"><label>Monto ($)<input id="xamt" type="text" inputmode="decimal" value="${E.amount}"></label><label>Categoría<select id="xc">${cats.map(c => `<option ${E.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div>
      <div class="field-row"><label>Tipo<select id="xk"><option value="fijo" ${E.kind === 'fijo' ? 'selected' : ''}>Fijo (todos los meses)</option><option value="variable" ${E.kind === 'variable' ? 'selected' : ''}>Variable (según el mes)</option></select></label>
        <label>Fecha<input id="xdate" type="date" value="${E.date}"></label></div>
      <label class="check"><input type="checkbox" id="xrep" ${E.rep ? 'checked' : ''}> Se repite todos los meses (recordatorio)</label><p class="err" id="xerr" role="alert">${E.err || ''}</p></div>
      <div style="margin-top:14px;display:flex;justify-content:space-between;gap:8px"><span>${E.id ? `<button class="btn" id="xdel" style="color:var(--bad)">${E.del ? '¿Seguro? Eliminar' : 'Eliminar'}</button>` : ''}</span><span><button class="btn" id="xcancel">Cancelar</button> <button class="btn primary" id="xsave">Guardar</button></span></div>`;
  }
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function open(id) {
    const x = id ? expenses.find(e => e.id === id) : null;
    E = x ? { id: x.id, desc: x.desc, amount: x.amount, cat: x.cat, kind: x.kind, date: iso(x.date), rep: x.rep } : { id: 0, desc: '', amount: '', cat: 'Servicios', kind: 'variable', date: iso(TODAY), rep: false };
    draw(); dlg().showModal();
  }
  function save() {
    const amount = num(E.amount), err = !E.desc.trim() ? 'Poné una descripción.' : amount <= 0 ? 'El monto tiene que ser mayor a cero.' : !E.date ? 'Elegí una fecha.' : '';
    if (err) { E.err = err; return draw(); }
    const [y, m, dd] = E.date.split('-').map(Number), rec = { desc: E.desc.trim(), amount, cat: E.cat, kind: E.kind, date: new Date(y, m - 1, dd), rep: E.rep };
    if (E.id) Object.assign(expenses.find(e => e.id === E.id), rec); else expenses.push({ id: nextId++, ...rec });
    dlg().close(); toast(E.id ? 'Gasto actualizado' : 'Gasto cargado'); E = null; render();
  }
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (E && t.closest('#expDlg')) {
      if (t.id === 'xcancel') { dlg().close(); E = null; } else if (t.id === 'xsave') save();
      else if (t.id === 'xdel') { if (!E.del) { E.del = true; draw(); } else { expenses.splice(expenses.findIndex(x => x.id === E.id), 1); dlg().close(); E = null; toast('Gasto eliminado'); render(); } }
      return;
    }
    if (state.screen !== 'expenses') return;
    if (t.dataset.xp) { S.p = t.dataset.xp; render(); } else if (t.id === 'xnew') open(0); else if (t.dataset.xedit) open(+t.dataset.xedit);
  });
  document.addEventListener('input', e => { if (!E || !e.target.closest('#expDlg')) return; const m = { xdesc: 'desc', xamt: 'amount', xdate: 'date' }[e.target.id]; if (m) E[m] = e.target.value; });
  document.addEventListener('change', e => {
    if (state.screen === 'expenses' && e.target.id === 'xcat') { S.cat = e.target.value; render(); return; }
    if (!E || !e.target.closest('#expDlg')) return; const id = e.target.id;
    if (id === 'xc') E.cat = e.target.value; else if (id === 'xk') E.kind = e.target.value; else if (id === 'xrep') E.rep = e.target.checked;
  });
})();
