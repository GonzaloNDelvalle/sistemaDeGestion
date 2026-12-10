/* Pantalla Stock (escritorio): filtros, estado, diferencias con la web, ajustes con motivo e historial de movimientos. */
(function () {
  const S = { q: '', est: 'all', cat: 'Todas' };
  const cats = ['Todas', ...new Set(variants.map(v => v.cat))];
  const ests = [['all', 'Todo'], ['low', 'Stock bajo'], ['out', 'Agotado'], ['diff', 'Con diferencia']];
  const matches = v => (S.cat === 'Todas' || v.cat === S.cat)
    && (S.est === 'all' || (S.est === 'low' && v.stock > 0 && v.stock <= v.min) || (S.est === 'out' && v.stock <= 0) || (S.est === 'diff' && v.sync && v.web !== v.stock))
    && (S.q === '' || (v.name + ' ' + v.sku + ' ' + v.color + ' ' + v.size).toLowerCase().includes(S.q.toLowerCase()));

  views.stock = function () {
    const rows = variants.filter(matches);
    const units = variants.reduce((a, v) => a + v.stock, 0);
    const low = variants.filter(v => v.stock > 0 && v.stock <= v.min).length;
    const out = variants.filter(v => v.stock <= 0).length;
    const value = variants.reduce((a, v) => a + (v.cost != null ? v.stock * v.cost : 0), 0);
    const covered = variants.filter(v => v.cost != null).length;
    const diffs = variants.filter(v => v.sync && v.web !== v.stock).length;
    return `
    <div class="top rv"><div><h1>Stock</h1><p class="muted">${variants.length} variantes · cada cambio queda en el historial y se envía a la web</p></div>
      <div><button class="btn" id="sexport">Exportar a Excel</button></div></div>
    <div class="kpis4">
      <section class="tile glass rv"><div class="eyebrow">Unidades en stock</div><div class="mid num">${units}</div></section>
      <section class="tile glass rv"><div class="eyebrow">Bajo el mínimo</div><div class="mid num" style="color:var(--warn)">${low}</div></section>
      <section class="tile glass rv"><div class="eyebrow">Agotadas</div><div class="mid num" style="color:var(--bad)">${out}</div></section>
      <section class="tile glass rv owner-only"><div class="eyebrow">Valor a costo</div><div class="mid num">${ars(value)}</div><div class="muted small">${covered} de ${variants.length} variantes con costo</div></section>
    </div>
    ${diffs ? `<div class="glass rv" style="padding:12px 16px;margin-bottom:16px;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap"><span><span class="tag warn">${diffs} diferencia${diffs > 1 ? 's' : ''}</span> &nbsp;El stock del sistema no coincide con el de la web (control diario).</span><button class="btn sm" data-sest="diff">Ver diferencias</button></div>` : ''}
    <section class="glass panel rv">
      <div class="filters">
        <label style="flex:2">Buscar<input id="sq" value="${S.q}" placeholder="Nombre, SKU, color o talle" autocomplete="off"></label>
        <label>Categoría<select id="scat">${cats.map(c => `<option ${c === S.cat ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <div class="pills" role="group" aria-label="Estado">${ests.map(([k, l]) => `<button class="pill ${S.est === k ? 'on' : ''}" data-sest="${k}">${l}</button>`).join('')}</div>
      </div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Producto</th><th>Talle</th><th>Color</th><th>SKU</th><th class="r">Stock</th><th class="r">Mín.</th><th>Web</th><th>Estado</th><th class="r owner-only">Costo</th><th></th></tr></thead><tbody>
      ${rows.map(v => { const [t, c] = stockStatus(v);
        const web = !v.sync ? '<span class="tag">No se envía</span>' : v.web !== v.stock ? `<span class="tag warn">Web: ${v.web}</span>` : '<span class="tag ok">Al día</span>';
        return `<tr><td><strong>${v.name}</strong><br><span class="muted small">${v.cat}</span></td><td>${v.size}</td><td><span class="sw" style="background:${v.hex}"></span>${v.color}</td><td class="muted small">${v.sku}</td>
          <td class="r"><strong>${v.stock}</strong></td><td class="r">${v.min}</td><td>${web}</td><td><span class="tag ${c}">${t}</span></td>
          <td class="r owner-only">${v.cost == null ? '<span class="tag warn">Sin costo</span>' : ars(v.cost)}</td>
          <td style="white-space:nowrap"><button class="btn sm owner-only" data-adj="${v.sku}">Ajustar</button> <button class="btn sm" data-hist="${v.sku}">Historial</button></td></tr>`; }).join('')
        || '<tr><td colspan="10" class="muted" style="text-align:center;padding:30px">Ninguna variante coincide con los filtros.</td></tr>'}
      </tbody></table></div>
    </section>`;
  };

  function dialog(id) { return document.getElementById(id) || Object.assign(document.body.appendChild(document.createElement('dialog')), { id, className: 'glass-dlg' }); }

  function openAdjust(sku) {
    const v = variants.find(x => x.sku === sku), d = dialog('adjDlg');
    d.innerHTML = `<h2 style="margin-top:0">Ajustar stock</h2><p class="muted small" style="margin-top:-6px">${v.name} · ${v.size} · ${v.color} · <span>${v.sku}</span></p>
      <div style="display:grid;gap:12px">
        <label>Tipo de movimiento<select id="atype"><option value="count">Ajuste por conteo (suma o resta)</option><option value="in">Ingreso manual (+)</option><option value="shrink">Merma (−)</option></select></label>
        <label>Cantidad<input id="aqty" type="text" inputmode="decimal" value="0"></label>
        <label>Motivo (obligatorio)<input id="areason" placeholder="Ej.: conteo del sábado, prenda dañada"></label>
        <label>Stock mínimo de esta variante<input id="amin" type="text" inputmode="decimal" min="0" value="${v.min}"></label>
        <p class="small" id="aprev"></p><p class="err" id="aerr" role="alert"></p>
      </div>
      <div style="margin-top:16px;display:flex;gap:10px;justify-content:flex-end"><button class="btn" id="acancel">Cancelar</button><button class="btn primary" id="asave">Guardar</button></div>`;
    const delta = () => { const q = +d.querySelector('#aqty').value || 0, t = d.querySelector('#atype').value; return t === 'count' ? q : t === 'in' ? Math.abs(q) : -Math.abs(q); };
    const prev = () => { const after = v.stock + delta(); d.querySelector('#aprev').innerHTML = `El stock pasa de <b>${v.stock}</b> a <b style="color:${after < 0 ? 'var(--bad)' : 'inherit'}">${after}</b>${v.sync ? ' y se envía a la web.' : '.'}`; };
    d.querySelectorAll('input,select').forEach(el => el.addEventListener('input', prev)); prev();
    d.querySelector('#acancel').onclick = () => d.close();
    d.querySelector('#asave').onclick = () => {
      const dl = delta(), reason = d.querySelector('#areason').value.trim(), err = d.querySelector('#aerr');
      if (!reason) { err.textContent = 'Poné un motivo.'; return; }
      if (v.stock + dl < 0) { err.textContent = 'El stock no puede quedar negativo.'; return; }
      v.min = Math.max(0, +d.querySelector('#amin').value || 0);
      if (dl !== 0) { v.stock += dl; if (v.sync) v.web = v.stock; movements.push({ sku, type: d.querySelector('#atype').value === 'shrink' ? 'MERMA' : d.querySelector('#atype').value === 'in' ? 'INGRESO' : 'AJUSTE', delta: dl, after: v.stock, user: 'Lu', date: 'hoy ' + new Date().toTimeString().slice(0, 5), ref: reason }); }
      d.close(); toast(dl !== 0 ? 'Stock actualizado' + (v.sync ? ' y enviado a la web' : '') : 'Mínimo actualizado'); render();
    };
    d.showModal();
  }

  function openHistory(sku) {
    const v = variants.find(x => x.sku === sku), d = dialog('histDlg');
    const list = movements.filter(m => m.sku === sku).slice().reverse();
    d.style.width = 'min(640px, 94vw)';
    d.innerHTML = `<h2 style="margin-top:0">Historial de movimientos</h2><p class="muted small" style="margin-top:-6px">${v.name} · ${v.size} · ${v.color} · stock actual <b>${v.stock}</b></p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Tipo</th><th class="r">Cambio</th><th class="r">Quedó</th><th>Quién</th><th>Referencia</th></tr></thead><tbody>
      ${list.map(m => `<tr><td class="small">${m.date}</td><td><span class="tag ${m.delta > 0 ? 'ok' : m.type === 'MERMA' ? 'bad' : ''}">${m.type}</span></td><td class="r"><strong style="color:${m.delta > 0 ? 'var(--ok)' : 'var(--bad)'}">${m.delta > 0 ? '+' : ''}${m.delta}</strong></td><td class="r">${m.after}</td><td>${m.user}</td><td class="muted small">${m.ref}</td></tr>`).join('')}</tbody></table></div>
      <div style="margin-top:14px;text-align:right"><button class="btn primary" id="hclose">Cerrar</button></div>`;
    d.querySelector('#hclose').onclick = () => d.close();
    d.showModal();
  }

  document.addEventListener('click', e => {
    if (state.screen !== 'stock') return;
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.sest) { S.est = t.dataset.sest; render(); }
    else if (t.dataset.adj) openAdjust(t.dataset.adj);
    else if (t.dataset.hist) openHistory(t.dataset.hist);
    else if (t.id === 'sexport') toast('Se descargaría stock.xlsx (en el sistema real)');
  });
  document.addEventListener('input', e => { if (state.screen === 'stock' && e.target.id === 'sq') { S.q = e.target.value; keep('sq'); render(); } });
  document.addEventListener('change', e => { if (state.screen === 'stock' && e.target.id === 'scat') { S.cat = e.target.value; render(); } });
})();
