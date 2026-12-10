/* Pantalla Compras (escritorio, solo dueña): compras a proveedores con prorrateo de gastos extra,
   costo promedio y costo de reposición. Al confirmar, el stock entra y el costo se actualiza. */
(function () {
  const suppliers = [
    { name: 'Textil Norte', contact: '11 5555-0101' }, { name: 'Denim Sur', contact: '11 5555-0202' },
    { name: 'Atelier 21', contact: '@atelier21' }, { name: 'Lino & Co', contact: '11 5555-0404' },
  ];
  const purchases = [
    { n: 12, date: '02/12', sup: 'Textil Norte', extra: 6000, extraWhy: 'Flete', lines: [{ sku: 'REM-BAS-S-NEG', q: 6, unit: 9000 }, { sku: 'REM-BAS-M-NEG', q: 6, unit: 9000 }, { sku: 'REM-BAS-M-CRU', q: 6, unit: 9000 }] },
    { n: 11, date: '24/11', sup: 'Lino & Co', extra: 0, extraWhy: '', lines: [{ sku: 'CAM-LIN-M-BUT', q: 8, unit: 20500 }] },
    { n: 10, date: '18/11', sup: 'Atelier 21', extra: 4500, extraWhy: 'Envío', lines: [{ sku: 'VES-FLO-U-ROS', q: 4, unit: 31000 }] },
  ];
  const S = { sup: 'all' };
  let nextN = 13, DRAFT = null;
  const dlg = () => document.getElementById('buyDlg') || Object.assign(document.body.appendChild(document.createElement('dialog')), { id: 'buyDlg', className: 'glass-dlg' });
  const vOf = sku => variants.find(v => v.sku === sku);
  const sub = p => p.lines.reduce((a, l) => a + l.q * l.unit, 0);
  const units = p => p.lines.reduce((a, l) => a + l.q, 0);
  const tot = p => sub(p) + (+p.extra || 0);
  const unitTotal = (l, p) => { const s = sub(p); return l.unit + (s ? (+p.extra || 0) * (l.unit * l.q / s) / l.q : 0); };
  const lbl = v => `${v.name} · ${v.size} · ${v.color}`;
  const num = x => +String(x).replace(',', '.') || 0;
  window.suppliersList = suppliers;

  views.purchases = function () {
    const list = purchases.filter(p => S.sup === 'all' || p.sup === S.sup);
    const month = purchases.filter(p => p.date.endsWith('/12')), spent = month.reduce((a, p) => a + tot(p), 0);
    const noCost = variants.filter(v => v.cost == null).length;
    return `
    <div class="top rv"><div><h1>Compras</h1><p class="muted">Cada compra suma stock y actualiza el costo de las prendas.</p></div>
      <div><button class="btn" id="bsup">+ Proveedor</button> <button class="btn primary" id="bnew">+ Nueva compra</button></div></div>
    <div class="kpis4">
      <section class="tile glass rv"><div class="eyebrow">Comprado en diciembre</div><div class="mid num">${ars(spent)}</div><div class="small muted">${month.length} compra${month.length === 1 ? '' : 's'}</div></section>
      <section class="tile glass rv"><div class="eyebrow">Compras totales</div><div class="mid num">${purchases.length}</div><div class="small muted">${purchases.reduce((a, p) => a + units(p), 0)} unidades</div></section>
      <section class="tile glass rv"><div class="eyebrow">Proveedores</div><div class="mid num">${suppliers.length}</div><div class="small muted">cargados</div></section>
      <section class="tile glass rv"><div class="eyebrow">Prendas sin costo</div><div class="mid num" style="color:${noCost ? 'var(--warn)' : 'var(--ok)'}">${noCost}</div><div class="small muted">${noCost ? 'se completan al comprarlas' : 'todo con costo'}</div></section>
    </div>
    <div class="calc-grid side300">
      <section class="glass panel rv"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px"><h2 style="margin:0">Historial</h2>
        <label style="min-width:200px">Proveedor<select id="bfil"><option value="all">Todos</option>${suppliers.map(s => `<option ${S.sup === s.name ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>N°</th><th>Fecha</th><th>Proveedor</th><th class="r">Unid.</th><th class="r">Mercadería</th><th class="r">Extras</th><th class="r">Total</th><th></th></tr></thead><tbody>
        ${list.map(p => `<tr><td><strong>#${p.n}</strong></td><td>${p.date}</td><td>${p.sup}</td><td class="r">${units(p)}</td><td class="r">${ars(sub(p))}</td><td class="r muted">${p.extra ? ars(p.extra) + ' · ' + p.extraWhy : '—'}</td><td class="r"><strong>${ars(tot(p))}</strong></td><td><button class="btn sm" data-bview="${p.n}">Ver</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted" style="text-align:center;padding:24px">No hay compras para este proveedor.</td></tr>'}
        </tbody></table></div></section>
      <section class="glass panel rv"><h2>Proveedores</h2><ul class="rows" style="margin:0">${suppliers.map(s => { const ps = purchases.filter(p => p.sup === s.name); return `<li><span><strong>${s.name}</strong><span class="sub">${s.contact || 'Sin contacto'} · ${ps.length} compra${ps.length === 1 ? '' : 's'}</span></span><span class="num small">${ars(ps.reduce((a, p) => a + tot(p), 0))}</span></li>`; }).join('')}</ul></section>
    </div>`;
  };

  function openDetail(n) {
    const p = purchases.find(x => x.n === n), d = dlg();
    d.style.width = 'min(720px,96vw)';
    d.innerHTML = `<h2 style="margin-top:0">Compra #${p.n} · ${p.sup}</h2><p class="muted small" style="margin-top:-6px">${p.date}${p.extra ? ` · ${p.extraWhy}: ${ars(p.extra)} repartido según el valor de cada prenda` : ''}</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Prenda</th><th class="r">Cant.</th><th class="r">Precio unit.</th><th class="r">Costo unit. total</th><th class="r">Subtotal</th></tr></thead><tbody>
      ${p.lines.map(l => { const v = vOf(l.sku); return `<tr><td>${lbl(v)}</td><td class="r">${l.q}</td><td class="r">${ars(l.unit)}</td><td class="r"><strong>${ars(Math.round(unitTotal(l, p)))}</strong></td><td class="r">${ars(l.q * l.unit)}</td></tr>`; }).join('')}
      </tbody></table></div><p style="text-align:right;margin:12px 0 0"><strong class="num">Total ${ars(tot(p))}</strong></p>
      <div style="margin-top:14px;text-align:right"><button class="btn primary" id="bclose">Cerrar</button></div>`;
    d.querySelector('#bclose').onclick = () => d.close(); d.showModal();
  }

  function openNew() {
    DRAFT = { sup: suppliers[0].name, extra: '', extraWhy: 'Flete', lines: [{ sku: variants[0].sku, q: '', unit: '' }], err: '' };
    drawNew(); dlg().showModal();
  }
  function draftTotals() {
    const p = { extra: num(DRAFT.extra), lines: DRAFT.lines.map(l => ({ sku: l.sku, q: num(l.q), unit: num(l.unit) })) };
    return { p, sub: sub(p), tot: tot(p), units: units(p) };
  }
  function drawNew() {
    const d = dlg(), T = draftTotals();
    d.style.width = 'min(860px,96vw)';
    d.innerHTML = `<h2 style="margin-top:0">Nueva compra</h2><div style="display:grid;gap:12px">
      <div class="field-row"><label>Proveedor<select id="nsup">${suppliers.map(s => `<option ${DRAFT.sup === s.name ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
        <label>Gasto extra (opcional)<input id="nextra" type="text" inputmode="decimal" value="${DRAFT.extra}" placeholder="Flete, envío…"></label>
        <label>Motivo del extra<input id="nwhy" value="${DRAFT.extraWhy}"></label></div>
      <div class="eyebrow">Prendas</div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Prenda</th><th style="width:90px">Cantidad</th><th style="width:130px">Precio unit. ($)</th><th class="r">Costo unit. total</th><th class="r">Subtotal</th><th></th></tr></thead><tbody>
      ${DRAFT.lines.map((l, i) => { const ln = T.p.lines[i], ut = ln.q && ln.unit ? Math.round(unitTotal(ln, T.p)) : 0;
        return `<tr><td><select data-nl="${i}" data-f="sku" style="min-width:230px">${variants.map(v => `<option value="${v.sku}" ${v.sku === l.sku ? 'selected' : ''}>${lbl(v)}${v.cost == null ? ' (sin costo)' : ''}</option>`).join('')}</select></td>
          <td><input data-nl="${i}" data-f="q" type="text" inputmode="numeric" value="${l.q}" aria-label="Cantidad"></td><td><input data-nl="${i}" data-f="unit" type="text" inputmode="decimal" value="${l.unit}" aria-label="Precio unitario"></td>
          <td class="r" data-ut="${i}">${ut ? ars(ut) : '—'}</td><td class="r" data-st="${i}">${ln.q && ln.unit ? ars(ln.q * ln.unit) : '—'}</td><td>${DRAFT.lines.length > 1 ? `<button class="btn sm" data-nrm="${i}" aria-label="Quitar renglón">✕</button>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div><button class="btn sm" id="nadd">+ Agregar prenda</button></div>
      <div class="small" id="nsum" style="text-align:right">${sumHtml(T)}</div><p class="err" id="nerr" role="alert">${DRAFT.err}</p></div>
      <div style="margin-top:14px;text-align:right"><button class="btn" id="ncancel">Cancelar</button> <button class="btn primary" id="nsave">Confirmar compra</button></div>`;
  }
  const sumHtml = T => `${T.units} unidades · mercadería <strong class="num">${ars(T.sub)}</strong>${T.p.extra ? ` · extra ${ars(T.p.extra)}` : ''} · <strong class="num" style="font-size:16px">Total ${ars(T.tot)}</strong>`;
  function liveNew() {
    const T = draftTotals(), d = dlg();
    T.p.lines.forEach((ln, i) => { const ut = d.querySelector(`[data-ut="${i}"]`), st = d.querySelector(`[data-st="${i}"]`); if (ut) ut.textContent = ln.q && ln.unit ? ars(Math.round(unitTotal(ln, T.p))) : '—'; if (st) st.textContent = ln.q && ln.unit ? ars(ln.q * ln.unit) : '—'; });
    d.querySelector('#nsum').innerHTML = sumHtml(T);
  }
  function confirmNew() {
    const T = draftTotals(), seen = new Set();
    const bad = T.p.lines.find(l => l.q <= 0 || !Number.isInteger(l.q) || l.unit <= 0);
    if (bad) { DRAFT.err = 'Cada prenda necesita una cantidad entera y un precio mayor a cero.'; return drawNew(); }
    if (T.p.lines.some(l => seen.has(l.sku) || !seen.add(l.sku))) { DRAFT.err = 'Hay una prenda repetida: juntala en un solo renglón.'; return drawNew(); }
    const p = { n: nextN++, date: 'hoy', sup: DRAFT.sup, extra: T.p.extra, extraWhy: T.p.extra ? DRAFT.extraWhy.trim() || 'Extra' : '', lines: T.p.lines };
    p.lines.forEach(l => { const v = vOf(l.sku), ut = Math.round(unitTotal(l, p));
      v.cost = v.cost == null || v.stock <= 0 ? ut : Math.round((v.stock * v.cost + l.q * ut) / (v.stock + l.q)); // costo promedio ponderado
      v.repo = ut; // costo de reposición = lo último que pagaste
      v.stock += l.q; if (v.sync) v.web = v.stock;
      movements.push({ sku: v.sku, type: 'COMPRA', delta: l.q, after: v.stock, user: 'Lu', date: 'hoy ' + new Date().toTimeString().slice(0, 5), ref: 'Compra #' + p.n }); });
    purchases.unshift(p); dlg().close(); DRAFT = null; toast(`Compra #${p.n} cargada: stock y costos actualizados`); render();
  }

  function openSupplier() {
    const d = dlg(); d.style.width = 'min(460px,96vw)';
    d.innerHTML = `<h2 style="margin-top:0">Nuevo proveedor</h2><div style="display:grid;gap:12px"><label>Nombre (obligatorio)<input id="sname"></label><label>Contacto (opcional)<input id="scon" placeholder="Teléfono o Instagram"></label><p class="err" id="serr" role="alert"></p></div>
      <div style="margin-top:14px;text-align:right"><button class="btn" id="scancel">Cancelar</button> <button class="btn primary" id="ssave">Guardar</button></div>`;
    d.querySelector('#scancel').onclick = () => d.close();
    d.querySelector('#ssave').onclick = () => { const n = d.querySelector('#sname').value.trim(); if (!n) { d.querySelector('#serr').textContent = 'Poné un nombre.'; return; }
      if (suppliers.some(s => s.name.toLowerCase() === n.toLowerCase())) { d.querySelector('#serr').textContent = 'Ya existe un proveedor con ese nombre.'; return; }
      suppliers.push({ name: n, contact: d.querySelector('#scon').value.trim() }); d.close(); toast('Proveedor creado'); render(); };
    d.showModal();
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.closest('#buyDlg') && DRAFT) {
      if (t.id === 'ncancel') { dlg().close(); DRAFT = null; }
      else if (t.id === 'nadd') { DRAFT.lines.push({ sku: variants[0].sku, q: '', unit: '' }); DRAFT.err = ''; drawNew(); }
      else if (t.dataset.nrm) { DRAFT.lines.splice(+t.dataset.nrm, 1); drawNew(); }
      else if (t.id === 'nsave') confirmNew();
      return;
    }
    if (state.screen !== 'purchases') return;
    if (t.id === 'bnew') openNew(); else if (t.id === 'bsup') openSupplier(); else if (t.dataset.bview) openDetail(+t.dataset.bview);
  });
  document.addEventListener('input', e => {
    if (!DRAFT || !e.target.closest('#buyDlg')) return; const t = e.target;
    if (t.dataset.nl !== undefined && t.dataset.f !== 'sku') { DRAFT.lines[+t.dataset.nl][t.dataset.f] = t.value; liveNew(); }
    else if (t.id === 'nextra') { DRAFT.extra = t.value; liveNew(); } else if (t.id === 'nwhy') DRAFT.extraWhy = t.value;
  });
  document.addEventListener('change', e => {
    if (state.screen === 'purchases' && e.target.id === 'bfil') { S.sup = e.target.value; render(); return; }
    if (!DRAFT || !e.target.closest('#buyDlg')) return; const t = e.target;
    if (t.id === 'nsup') DRAFT.sup = t.value; else if (t.dataset.f === 'sku') { DRAFT.lines[+t.dataset.nl].sku = t.value; }
  });
})();
