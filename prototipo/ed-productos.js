/* Pantalla Productos (escritorio): catálogo con variantes, precio ef/transf y de lista, estado en la web, alta y edición. */
(function () {
  const S = { q: '', cat: 'Todas', web: 'all', noCost: false, archived: false, open: new Set() };
  const webLabel = { published: ['Publicado', 'ok'], draft: ['Borrador en la web', 'warn'], none: ['No se envía', ''] };
  const names = () => [...new Set(variants.map(v => v.name))];
  const vs = n => variants.filter(v => v.name === n);
  const cats = () => ['Todas', ...new Set(variants.map(v => v.cat))];

  views.products = function () {
    const list = names().filter(n => {
      const m = meta[n], a = vs(n), v0 = a[0];
      return (m.archived ? S.archived : !S.archived)
        && (S.cat === 'Todas' || v0.cat === S.cat) && (S.web === 'all' || m.web === S.web)
        && (!S.noCost || a.some(v => v.cost == null))
        && (S.q === '' || (n + ' ' + a.map(v => v.sku + ' ' + v.color).join(' ')).toLowerCase().includes(S.q.toLowerCase()));
    });
    return `
    <div class="top rv"><div><h1>Productos</h1><p class="muted">El sistema manda en catálogo, precio y stock. Cargás el precio efectivo / transferencia; el de lista se calcula (+${SURCHARGE}%).</p></div>
      <div><button class="btn" id="pimport" data-go="import">Importar de Excel</button> <button class="btn primary" id="pnew">+ Nuevo producto</button></div></div>
    <section class="glass panel rv">
      <div class="filters">
        <label style="flex:2">Buscar<input id="pq" value="${S.q}" placeholder="Nombre, SKU o color" autocomplete="off"></label>
        <label>Categoría<select id="pcat">${cats().map(c => `<option ${c === S.cat ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label>En la web<select id="pweb"><option value="all">Todos</option><option value="published" ${S.web === 'published' ? 'selected' : ''}>Publicado</option><option value="draft" ${S.web === 'draft' ? 'selected' : ''}>Borrador</option><option value="none" ${S.web === 'none' ? 'selected' : ''}>No se envía</option></select></label>
        <div class="pills"><button class="pill ${S.noCost ? 'on' : ''}" id="pnocost">Sin costo</button><button class="pill ${S.archived ? 'on' : ''}" id="parch">Archivados</button></div>
      </div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Producto</th><th class="r">Variantes</th><th class="r">Efec. / transf.</th><th class="r">Lista</th><th class="r">Stock</th><th>En la web</th><th></th></tr></thead><tbody>
      ${list.map(n => { const a = vs(n), v0 = a[0], m = meta[n], open = S.open.has(n), ef = effCash(v0), [wl, wc] = webLabel[m.web];
        const stock = a.reduce((x, v) => x + v.stock, 0), prices = a.map(effCash), range = Math.min(...prices) === Math.max(...prices) ? ars(prices[0]) : ars(Math.min(...prices)) + '+';
        return `<tr><td><button class="x" data-ptoggle="${n}" aria-expanded="${open}" aria-label="Ver variantes de ${n}">${open ? '▾' : '▸'}</button></td>
          <td><strong>${n}</strong><br><span class="muted small">${v0.cat}${m.supplier ? ' · ' + m.supplier : ''}</span></td>
          <td class="r">${a.length}</td>
          <td class="r">${range}${m.disc ? `<br><span class="muted small"><s>${ars(v0.cash)}</s> −${m.disc}%</span>` : ''}</td>
          <td class="r">${v0.noSur ? '<span class="tag">Sin recargo</span>' : ars(listPrice(ef))}</td>
          <td class="r"><strong>${stock}</strong></td><td><span class="tag ${wc}">${wl}</span></td>
          <td style="white-space:nowrap" class="r"><button class="btn sm owner-only" data-pedit="${n}">Editar</button></td></tr>
          ${open ? `<tr><td></td><td colspan="7" style="background:rgba(255,255,255,.3)"><table class="tbl" style="margin:4px 0"><thead><tr><th>Talle</th><th>Color</th><th>SKU</th><th class="r">Efec. / transf.</th><th class="r">Stock</th><th class="r">Mín.</th><th class="r owner-only">Costo</th></tr></thead><tbody>
            ${a.map(v => `<tr><td>${v.size}</td><td><span class="sw" style="background:${v.hex}"></span>${v.color}</td><td class="muted small">${v.sku}</td><td class="r">${ars(effCash(v))}</td><td class="r">${v.stock}</td><td class="r">${v.min}</td><td class="r owner-only">${v.cost == null ? '<span class="tag warn">Sin costo</span>' : ars(v.cost)}</td></tr>`).join('')}</tbody></table></td></tr>` : ''}`; }).join('')
        || '<tr><td colspan="8" class="muted" style="text-align:center;padding:30px">Ningún producto coincide con los filtros.</td></tr>'}
      </tbody></table></div>
    </section>`;
  };

  /* ===== Alta / edición ===== */
  let D = null;
  const dlg = () => document.getElementById('prodDlg') || Object.assign(document.body.appendChild(document.createElement('dialog')), { id: 'prodDlg', className: 'glass-dlg' });
  function draft(n) {
    if (!n) return { orig: null, name: '', cat: '', supplier: '', cash: '', disc: 0, noSur: false, sync: true, notes: '', archived: false, vars: [{ size: 'M', color: 'Negro', price: '', stock: 0, min: 1, isNew: true }] };
    const a = vs(n), m = meta[n];
    return { orig: n, name: n, cat: a[0].cat, supplier: m.supplier, cash: a[0].cash, disc: m.disc, noSur: !!a[0].noSur, sync: m.web !== 'none', notes: m.notes, archived: !!m.archived,
      vars: a.map(v => ({ sku: v.sku, size: v.size, color: v.color, price: v.cash !== a[0].cash ? v.cash : '', stock: v.stock, min: v.min, hex: v.hex, isNew: false })) };
  }
  const skuOf = (r, i) => r.isNew ? makeSkuDraft(r, i) : r.sku;
  function makeSkuDraft(r, i) { // evita repetir SKU entre filas nuevas del mismo borrador
    let s = makeSku(D.name || 'Producto', r.size, r.color), k = 2;
    const taken = D.vars.slice(0, i).filter(x => x.isNew).map((x, j) => skuOf(x, j));
    while (taken.includes(s)) s = makeSku(D.name || 'Producto', r.size, r.color) + '-' + k++;
    return s;
  }
  /* Regla del plan: Sale = prendas únicas, precio único (sin recargo) y sin enviarse a la web por ahora */
  const isSale = () => D.cat.trim().toLowerCase() === 'sale';
  function applySaleRule() {
    const d = dlg(), sale = isSale();
    if (sale && !D._ruled) { D._prev = { noSur: D.noSur, sync: D.sync }; D.noSur = true; D.sync = false; D._ruled = true; }
    else if (!sale && D._ruled) { D.noSur = D._prev.noSur; D.sync = D._prev.sync; D._ruled = false; }
    d.querySelector('#fnosur').checked = D.noSur; d.querySelector('#fsync').checked = D.sync; d.querySelector('#salehint').hidden = !sale; refreshLive();
  }
  function prices() { const ef = round((+D.cash || 0) * (1 - (+D.disc || 0) / 100)); return { ef, lista: D.noSur ? ef : listPrice(ef) }; }
  function drawDlg() {
    const d = dlg(), p = prices(); d.style.width = 'min(940px, 96vw)'; d.style.maxHeight = '92vh'; d.style.overflow = 'auto';
    d.innerHTML = `<h2 style="margin-top:0">${D.orig ? 'Editar producto' : 'Nuevo producto'}</h2>
      <datalist id="dcats">${[...new Set(variants.map(v => v.cat))].map(c => `<option value="${c}">`).join('')}</datalist>
      <div class="field-row"><label style="flex:2">Nombre (como lo escribe la clienta)<input id="fname" value="${D.name}" placeholder="Ej.: Remera básica"></label>
        <label>Categoría<input id="fcat" list="dcats" value="${D.cat}" placeholder="Ej.: Remeras"></label>
        <label>Proveedor habitual<input id="fsup" value="${D.supplier}" placeholder="Opcional"></label></div>
      <div class="field-row" style="margin-top:12px">
        <label>Precio efectivo / transferencia ($)<input id="fcash" type="text" inputmode="decimal" min="0" value="${D.cash}"></label>
        <label>Descuento %<input id="fdisc" type="text" inputmode="decimal" min="0" max="100" value="${D.disc}"></label>
        <div class="glass" style="padding:10px 14px;font-size:14px;flex:1.4"><div class="muted small">Así queda</div>Efec. / transf.: <strong class="num" id="pvEf">${ars(p.ef)}</strong><br>Lista: <strong class="num" id="pvLi">${ars(p.lista)}</strong></div></div>
      <div style="display:flex;gap:22px;flex-wrap:wrap;margin:12px 0">
        <label style="display:flex;gap:8px;align-items:center;grid-auto-flow:column"><input type="checkbox" id="fnosur" style="width:auto" ${D.noSur ? 'checked' : ''}> Precio único, sin recargo (Sale)</label>
        <label style="display:flex;gap:8px;align-items:center;grid-auto-flow:column"><input type="checkbox" id="fsync" style="width:auto" ${D.sync ? 'checked' : ''}> Enviar a la web ${D.orig ? '' : '(queda como borrador)'}</label></div>
      <p class="small" id="salehint" ${isSale() ? '' : 'hidden'} style="margin:-4px 0 12px"><span class="tag warn">Categoría Sale</span> Son prendas únicas: precio único, sin recargo de lista y sin enviar a la web (por ahora). Se marcó solo, pero podés cambiarlo con las casillas.</p>
      <div class="eyebrow" style="margin:8px 0">Variantes</div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Talle</th><th>Color</th><th>SKU</th><th class="r">Precio propio</th><th class="r">Stock</th><th class="r">Mín.</th><th></th></tr></thead><tbody>
      ${D.vars.map((r, i) => `<tr>
        <td>${r.isNew ? `<select data-vf="size:${i}">${sizesList.map(s => `<option ${s === r.size ? 'selected' : ''}>${s}</option>`).join('')}</select>` : r.size}</td>
        <td>${r.isNew ? `<select data-vf="color:${i}">${colorsList.map(c => `<option ${c.n === r.color ? 'selected' : ''}>${c.n}</option>`).join('')}</select>` : `<span class="sw" style="background:${r.hex}"></span>${r.color}`}</td>
        <td class="small" data-sku="${i}">${skuOf(r, i)}${r.isNew ? '' : ' <span class="muted">(fijo)</span>'}</td>
        <td><input data-vf="price:${i}" type="text" inputmode="decimal" min="0" value="${r.price}" placeholder="Igual" style="min-width:90px"></td>
        <td>${r.isNew ? `<input data-vf="stock:${i}" type="text" inputmode="decimal" min="0" value="${r.stock}" style="min-width:70px">` : `<span class="r">${r.stock}</span>`}</td>
        <td><input data-vf="min:${i}" type="text" inputmode="decimal" min="0" value="${r.min}" style="min-width:60px"></td>
        <td>${r.isNew && D.vars.length > 1 ? `<button class="x" data-vdel="${i}" aria-label="Quitar variante">×</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
      <button class="btn sm" id="vadd" style="margin-top:8px">+ Agregar variante</button>
      <p class="muted small">El SKU se genera con la regla de la instalación (3 letras de las dos primeras palabras, talle y 3 letras del color) y queda fijo una vez guardado.</p>
      <label style="margin-top:6px">Notas internas<input id="fnotes" value="${D.notes}" placeholder="No se ven en la web"></label>
      <p class="err" id="ferr" role="alert"></p>
      <div style="margin-top:14px;display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap">
        <span>${D.orig ? `<button class="btn" id="farch">${D.archived ? 'Desarchivar' : 'Archivar producto'}</button>` : ''}</span>
        <span><button class="btn" id="fcancel">Cancelar</button> <button class="btn primary" id="fsave">Guardar</button></span></div>`;
    if (!d.open) d.showModal();
    d.querySelector('#fcancel').onclick = () => d.close();
    d.querySelector('#fsave').onclick = save;
    if (D.orig) d.querySelector('#farch').onclick = () => { meta[D.orig].archived = !D.archived; d.close(); toast(D.archived ? 'Producto desarchivado' : 'Producto archivado'); render(); };
    d.querySelector('#vadd').onclick = () => { D.vars.push({ size: 'M', color: 'Negro', price: '', stock: 0, min: 1, isNew: true }); drawDlg(); };
  }
  function refreshLive() {
    const d = dlg(), p = prices(); d.querySelector('#pvEf').textContent = ars(p.ef); d.querySelector('#pvLi').textContent = ars(p.lista);
    D.vars.forEach((r, i) => { const c = d.querySelector(`[data-sku="${i}"]`); if (c && r.isNew) c.textContent = skuOf(r, i); });
  }
  function save() {
    const d = dlg(), err = d.querySelector('#ferr'), name = D.name.trim();
    const fail = m => { err.textContent = m; };
    if (!name) return fail('Poné el nombre del producto.');
    if (!D.cat.trim()) return fail('Poné una categoría.');
    if (!(+D.cash > 0)) return fail('Cargá el precio efectivo / transferencia.');
    if (!D.vars.length) return fail('Agregá al menos una variante.');
    const key = D.vars.map(r => r.size + '|' + r.color); if (new Set(key).size !== key.length) return fail('Hay dos variantes con el mismo talle y color.');
    if (name !== D.orig && names().includes(name)) return fail('Ya existe un producto con ese nombre: agregale la variante en vez de crear otro.');
    const hexOf = c => (colorsList.find(x => x.n === c) || {}).hex || '#cccccc';
    if (D.orig) {
      const a = vs(D.orig); const m = meta[D.orig]; delete meta[D.orig];
      a.forEach(v => { v.name = name; v.cat = D.cat.trim(); v.cash = +D.cash; v.noSur = D.noSur || undefined; v.sync = D.sync; });
      D.vars.forEach((r, i) => { if (r.isNew) variants.push({ sku: r.sku = skuOf(r, i), name, size: r.size, color: r.color, hex: hexOf(r.color), cash: +D.cash, stock: +r.stock || 0, min: +r.min || 0, cost: null, cat: D.cat.trim(), sync: D.sync, web: +r.stock || 0, noSur: D.noSur || undefined }); });
      D.vars.forEach(r => { const v = variants.find(x => x.sku === r.sku); if (v) { v.min = +r.min || 0; v.cash = r.price !== '' ? +r.price : +D.cash; } });
      meta[name] = Object.assign(m, { disc: +D.disc || 0, supplier: D.supplier.trim(), notes: D.notes, web: D.sync ? (m.web === 'none' ? 'draft' : m.web) : 'none' });
      toast('Producto actualizado' + (D.sync ? ' y enviado a la web' : ''));
    } else {
      D.vars.forEach((r, i) => variants.push({ sku: skuOf(r, i), name, size: r.size, color: r.color, hex: hexOf(r.color), cash: r.price !== '' ? +r.price : +D.cash, stock: +r.stock || 0, min: +r.min || 0, cost: null, cat: D.cat.trim(), sync: D.sync, web: +r.stock || 0, noSur: D.noSur || undefined }));
      D.vars.forEach(r => { if (+r.stock > 0) movements.push({ sku: variants[variants.length - D.vars.length + D.vars.indexOf(r)].sku, type: 'INGRESO', delta: +r.stock, after: +r.stock, user: 'Lu', date: 'hoy', ref: 'Alta de producto' }); });
      meta[name] = { disc: +D.disc || 0, supplier: D.supplier.trim(), web: D.sync ? 'draft' : 'none', notes: D.notes };
      toast(D.sync ? 'Producto creado. En la web queda como borrador' : 'Producto creado');
    }
    d.close(); render();
  }

  document.addEventListener('click', e => {
    if (state.screen !== 'products') return;
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'pnew') { D = draft(null); drawDlg(); }
    else if (t.dataset.pedit) { D = draft(t.dataset.pedit); drawDlg(); }
    else if (t.dataset.ptoggle) { const n = t.dataset.ptoggle; S.open.has(n) ? S.open.delete(n) : S.open.add(n); render(); }
    else if (t.id === 'pnocost') { S.noCost = !S.noCost; render(); }
    else if (t.id === 'parch') { S.archived = !S.archived; render(); }
  });
  document.addEventListener('input', e => {
    const id = e.target.id, dv = e.target.dataset.vf;
    if (state.screen === 'products' && id === 'pq') { S.q = e.target.value; keep('pq'); render(); return; }
    if (!D || !e.target.closest('#prodDlg')) return;
    if (id === 'fname') D.name = e.target.value; else if (id === 'fcat') { D.cat = e.target.value; applySaleRule(); return; } else if (id === 'fsup') D.supplier = e.target.value;
    else if (id === 'fcash') D.cash = e.target.value; else if (id === 'fdisc') D.disc = e.target.value; else if (id === 'fnotes') D.notes = e.target.value;
    else if (dv) { const [f, i] = dv.split(':'); D.vars[+i][f] = e.target.value; }
    refreshLive();
  });
  document.addEventListener('change', e => {
    const id = e.target.id, dv = e.target.dataset.vf;
    if (state.screen === 'products' && !e.target.closest('#prodDlg')) { if (id === 'pcat') { S.cat = e.target.value; render(); } if (id === 'pweb') { S.web = e.target.value; render(); } return; }
    if (!D || !e.target.closest('#prodDlg')) return;
    if (id === 'fnosur') { D.noSur = e.target.checked; refreshLive(); }
    else if (id === 'fsync') D.sync = e.target.checked;
    else if (dv && (dv.startsWith('size') || dv.startsWith('color'))) { const [f, i] = dv.split(':'); D.vars[+i][f] = e.target.value; refreshLive(); }
  });
})();
