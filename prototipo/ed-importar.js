/* Pantalla Importar y exportar (escritorio, solo dueña).
   Importar: asistente con la planilla de la clienta (hojas Productos, Accesorios, Sale y Ventas históricas):
   vista previa de cómo se agrupa, errores por fila que se resuelven u omiten, y colores nuevos con su muestra.
   Exportar: CSV reales de stock, ventas, clientas y movimientos. */
(function () {
  const sheets = [
    { name: 'Productos', rows: 46, products: 14 }, { name: 'Accesorios', rows: 12, products: 6 },
    { name: 'Sale', rows: 9, products: 9 }, { name: 'Ventas históricas', rows: 230, products: null },
  ];
  const groups = [
    { name: 'Remera básica', cat: 'Remeras', vars: ['S · Negro', 'M · Negro', 'L · Negro', 'S · Crudo', 'M · Crudo'] },
    { name: 'Jean mom', cat: 'Jeans', vars: ['38 · Azul', '40 · Azul', '42 · Azul'] },
    { name: 'Camisa de lino', cat: 'Camisas', vars: ['M · Butter', 'L · Butter', 'M · Blanco'] },
    { name: 'Vestido floral', cat: 'Vestidos', vars: ['U · Rosa', 'U · Terracota rosada'] },
    { name: 'Cinturón de cuero', cat: 'Accesorios', vars: ['U · Negro', 'U · Marrón'] },
  ];
  const mkErrors = () => [
    { id: 1, sheet: 'Productos', row: 14, kind: 'omit', text: 'Falta el talle de “Remera básica” (color Verde).', st: 'open' },
    { id: 2, sheet: 'Productos', row: 22, kind: 'color', text: 'Color nuevo: “Terracota rosada”. Todavía no existe en el sistema.', st: 'open', hex: '#c98574' },
    { id: 3, sheet: 'Productos', row: 31, kind: 'omit', text: 'El precio está vacío en “Jean mom 44”.', st: 'open' },
    { id: 4, sheet: 'Sale', row: 5, kind: 'sale', text: '“Campera” no tiene talle ni color (prenda única).', st: 'open' },
    { id: 5, sheet: 'Accesorios', row: 8, kind: 'omit', text: 'Repite el SKU de la fila 3 (“Cinturón de cuero U Negro”).', st: 'open' },
  ];
  const S = { step: 1, file: '', errs: [], history: [], done: null };
  const dlg = () => document.getElementById('impDlg') || Object.assign(document.body.appendChild(document.createElement('dialog')), { id: 'impDlg', className: 'glass-dlg' });
  const open = () => S.errs.filter(e => e.st === 'open').length;
  const totals = () => { const omitted = S.errs.filter(e => e.st === 'omitted').length, rows = sheets.reduce((a, s) => a + (s.name === 'Ventas históricas' ? 0 : s.rows), 0);
    return { rows: rows - omitted, products: sheets.reduce((a, s) => a + (s.products || 0), 0), sales: 230, omitted }; };

  function csv(name, head, rows) {
    const esc = v => { v = v == null ? '' : String(v); return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const txt = '﻿' + [head, ...rows].map(r => r.map(esc).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const exporters = {
    stock: ['Stock y costos', 'Una fila por variante: SKU, precio, stock, mínimo y costo.', () => csv('stock.csv', ['SKU', 'Producto', 'Talle', 'Color', 'Categoría', 'Precio ef./transf.', 'Stock', 'Mínimo', 'Costo'], variants.map(v => [v.sku, v.name, v.size, v.color, v.cat, v.cash, v.stock, v.min, v.cost == null ? '' : v.cost]))],
    sales: ['Ventas', 'Una fila por venta: número, canal, medio de pago y total.', () => csv('ventas.csv', ['Número', 'Canal', 'Fecha u hora', 'Medio de pago', 'Total'], [...sales, ...salesPast].map(s => [s.n, s.ch, s.date || 'hoy ' + s.t, s.pay, s.total]))],
    customers: ['Clientas', 'Contacto, saldo a favor y total comprado.', () => csv('clientas.csv', ['Nombre', 'Instagram', 'Teléfono', 'Email', 'Saldo a favor', 'Compras'], customers.map(c => [c.name, c.ig, c.phone, c.email || '', c.balance, (c.purchases || []).length]))],
    moves: ['Movimientos de stock', 'Historial completo de ingresos, ventas, ajustes y mermas.', () => csv('movimientos.csv', ['SKU', 'Tipo', 'Cambio', 'Queda', 'Usuario', 'Fecha', 'Referencia'], movements.map(m => [m.sku, m.type, m.delta, m.after, m.user, m.date, m.ref]))],
  };

  views.import = function () {
    const step = S.step, T = totals();
    const stepper = ['Elegir archivo', 'Revisar', 'Listo'].map((l, i) => `<span class="tag ${step === i + 1 ? 'ok' : ''}" style="${step === i + 1 ? '' : 'opacity:.6'}">${i + 1}. ${l}</span>`).join(' ');
    let body = '';
    if (step === 1) body = `
      <div style="border:2px dashed var(--glass-line);border-radius:18px;padding:34px;text-align:center">
        <div style="font-size:34px" aria-hidden="true">▤</div><p style="margin:8px 0"><strong>Elegí la planilla de Excel (.xlsx)</strong></p>
        <p class="muted small" style="margin:0 0 14px">Se leen las hojas Productos, Accesorios, Sale y Ventas históricas. No se modifica nada hasta que confirmes.</p>
        <label class="btn primary" style="cursor:pointer;display:inline-block">Elegir archivo<input id="ifile" type="file" accept=".xlsx,.xls" hidden></label>
        <button class="btn" id="isample">Usar planilla de ejemplo</button>
        ${S.file ? `<p class="small" style="margin:12px 0 0">${S.file}</p>` : ''}</div>
      <p class="muted small" style="margin:10px 0 0">En este prototipo no se lee el archivo: siempre se muestra la misma planilla de ejemplo.</p>`;
    if (step === 2) body = `
      <div class="small muted" style="margin-bottom:10px">Archivo: <strong>${S.file}</strong></div>
      <div class="kpis4" style="margin-bottom:14px">${sheets.map(s => `<div class="glass strong" style="padding:12px"><div class="eyebrow">Hoja ${s.name}</div><div class="mid num">${s.rows}</div><div class="small muted">filas${s.products ? ' · ' + s.products + ' productos' : ''}</div></div>`).join('')}</div>
      <h3 style="margin:0 0 6px">Cómo se agrupó</h3><p class="muted small" style="margin:0 0 8px">Las filas del mismo producto se juntan en un producto con sus variantes (talle y color). Los SKU se generan solos.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Producto</th><th>Categoría</th><th>Variantes</th></tr></thead><tbody>
      ${groups.map(g => `<tr><td><strong>${g.name}</strong></td><td>${g.cat}</td><td>${g.vars.map(v => `<span class="tag">${v}</span>`).join(' ')}</td></tr>`).join('')}
      <tr><td colspan="3" class="muted small">… y ${totals().products - groups.length} productos más</td></tr></tbody></table></div>
      <h3 style="margin:18px 0 6px">Filas con problemas <span class="tag ${open() ? 'bad' : 'ok'}">${open() ? open() + ' sin resolver' : 'todo resuelto'}</span></h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Hoja · fila</th><th>Problema</th><th>Qué hacer</th></tr></thead><tbody>
      ${S.errs.map(e => `<tr><td>${e.sheet} · fila ${e.row}</td><td style="white-space:normal">${e.text}</td><td>${e.st === 'open' ? actions(e) : `<span class="tag ${e.st === 'omitted' ? 'warn' : 'ok'}">${e.st === 'omitted' ? 'Se omite la fila' : e.res}</span> <button class="btn sm" data-ireopen="${e.id}">Deshacer</button>`}</td></tr>`).join('')}</tbody></table></div>`;
    if (step === 3) body = S.done ? `<div style="text-align:center;padding:20px 0"><div style="font-size:40px" aria-hidden="true">✓</div><h2 style="margin:6px 0">Importación lista</h2>
        <p class="muted" style="max-width:520px;margin:0 auto">${S.done.products} productos con sus variantes y ${S.done.sales} ventas históricas. Los productos entran como borrador para la web y sin costo: completalos desde Compras o la Calculadora.</p>
        <div style="margin-top:16px"><button class="btn" data-go="products">Ver productos</button> <button class="btn primary" id="inew">Importar otra planilla</button></div></div>` : '';
    const foot = step === 2 ? `<div style="margin-top:16px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><button class="btn" id="iback">Cambiar archivo</button>
      <span><span class="small muted" style="margin-right:10px">${T.rows} filas de productos · ${T.sales} ventas${T.omitted ? ` · ${T.omitted} omitida${T.omitted > 1 ? 's' : ''}` : ''}</span><button class="btn primary" id="iconfirm" ${open() ? 'disabled' : ''}>Importar</button></span></div>${open() ? '<p class="small muted" style="text-align:right;margin:6px 0 0">Resolvé u omití cada fila con problemas para poder importar.</p>' : ''}` : '';
    return `
    <div class="top rv"><div><h1>Importar y exportar</h1><p class="muted">Traé la planilla actual y sacá tus datos cuando quieras: son tuyos.</p></div></div>
    <div class="calc-grid side320">
      <section class="glass panel rv" aria-label="Importar"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px"><h2 style="margin:0">Importar planilla</h2><div>${stepper}</div></div>${body}${foot}</section>
      <div style="display:grid;gap:16px;align-content:start">
        <section class="glass panel rv" aria-label="Exportar"><h2>Exportar (CSV)</h2><ul class="rows" style="margin:0">${Object.entries(exporters).map(([k, e]) => `<li><span><strong>${e[0]}</strong><span class="sub">${e[1]}</span></span><button class="btn sm" data-iexp="${k}">Descargar</button></li>`).join('')}</ul>
          <p class="muted small" style="margin:10px 0 0">Se abren en Excel. La copia completa en .xlsx llega con la versión real.</p></section>
        <section class="glass panel rv" aria-label="Importaciones anteriores"><h2>Importaciones anteriores</h2>${S.history.length ? `<ul class="rows" style="margin:0">${S.history.map(h => `<li><span><strong>${h.file}</strong><span class="sub">${h.when} · ${h.products} productos · ${h.sales} ventas</span></span><span class="tag ok">Hecha</span></li>`).join('')}</ul>` : '<p class="muted small" style="margin:0">Todavía no importaste nada.</p>'}</section>
      </div>
    </div>`;
  };
  function actions(e) {
    if (e.kind === 'color') return `<button class="btn sm" data-icolor="${e.id}">Elegir muestra y crear</button> <button class="btn sm" data-iomit="${e.id}">Omitir</button>`;
    if (e.kind === 'sale') return `<button class="btn sm" data-isale="${e.id}">Usar talle U sin color</button> <button class="btn sm" data-iomit="${e.id}">Omitir</button>`;
    return `<button class="btn sm" data-iomit="${e.id}">Omitir fila</button> <span class="muted small">o corregila en Excel y volvé a subir</span>`;
  }
  function pickColor(id) {
    const e = S.errs.find(x => x.id === id), d = dlg(); d.style.width = 'min(460px,96vw)';
    d.innerHTML = `<h2 style="margin-top:0">Nuevo color</h2><p class="muted small" style="margin-top:-6px">Elegí la muestra que se va a ver en el sistema y en la web.</p>
      <div class="field-row"><label>Nombre<input id="icn" value="Terracota rosada"></label><label>Muestra<input id="ich" type="color" value="${e.hex}"></label></div>
      <div style="margin-top:14px;text-align:right"><button class="btn" id="icx">Cancelar</button> <button class="btn primary" id="icok">Crear color</button></div>`;
    d.querySelector('#icx').onclick = () => d.close();
    d.querySelector('#icok').onclick = () => { const n = d.querySelector('#icn').value.trim(); if (!n) return;
      if (!colorsList.some(c => c.n.toLowerCase() === n.toLowerCase())) colorsList.push({ n, hex: d.querySelector('#ich').value });
      e.st = 'fixed'; e.res = 'Color “' + n + '” creado'; d.close(); toast('Color creado'); render(); };
    d.showModal();
  }
  document.addEventListener('click', ev => {
    if (state.screen !== 'import') return; const t = ev.target.closest('button'); if (!t) return; const d = t.dataset;
    if (t.id === 'isample') { S.file = 'planilla-OL-ejemplo.xlsx'; S.errs = mkErrors(); S.step = 2; render(); }
    else if (t.id === 'iback') { S.step = 1; render(); }
    else if (d.iomit) { S.errs.find(e => e.id === +d.iomit).st = 'omitted'; render(); }
    else if (d.isale) { const e = S.errs.find(x => x.id === +d.isale); e.st = 'fixed'; e.res = 'Talle U, sin color'; render(); }
    else if (d.ireopen) { S.errs.find(e => e.id === +d.ireopen).st = 'open'; render(); }
    else if (d.icolor) pickColor(+d.icolor);
    else if (t.id === 'iconfirm' && !open()) { const T = totals(); S.done = { products: T.products - 0, sales: T.sales }; S.history.unshift({ file: S.file, when: 'hoy', products: S.done.products, sales: S.done.sales }); S.step = 3; toast('Importación lista'); render(); }
    else if (t.id === 'inew') { S.step = 1; S.file = ''; S.done = null; render(); }
    else if (d.iexp) { exporters[d.iexp][2](); toast('Descarga lista: ' + exporters[d.iexp][0]); }
  });
  document.addEventListener('change', ev => { if (state.screen === 'import' && ev.target.id === 'ifile' && ev.target.files[0]) { S.file = ev.target.files[0].name + ' (se muestra la planilla de ejemplo)'; S.errs = mkErrors(); S.step = 2; render(); } });
})();
