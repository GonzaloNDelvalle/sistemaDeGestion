/* Pantalla Ajustes (escritorio, solo dueña): lo que hoy está fijo en una planilla pasa a ser configurable.
   Los cambios de recargo, comisiones y margen bajo se reflejan de verdad en Venta, Calculadora y Ganancias. */
(function () {
  const cfg = { prefix: '', minStock: 1, daily: '03:00', summary: '20:00', conn: 'Conectado' };
  const cats = ['Remeras', 'Jeans', 'Camisas', 'Vestidos', 'Accesorios', 'Sale'];
  const users = [{ name: 'Lu', email: 'lu@ejemplo.com', role: 'Dueña', on: true }, { name: 'Vendedora', email: 'vendedora@ejemplo.com', role: 'Vendedora', on: true }];
  const alerts = [
    { k: 'Stock bajo o agotado', push: true, panel: true, email: false }, { k: 'Venta web pagada', push: true, panel: false, email: false },
    { k: 'Venta local pendiente de confirmar con la web', push: true, panel: true, email: false }, { k: 'Diferencias del control diario', push: false, panel: true, email: true },
    { k: 'Resumen diario', push: false, panel: false, email: true }, { k: 'Margen bajo', push: false, panel: true, email: false }, { k: 'Productos sin costo', push: false, panel: true, email: false },
  ];
  const perms = [['Vender, ver stock, clientas, cambios y devoluciones', 1, 1], ['Ajustar stock', 1, 0], ['Ver costos y ganancias', 1, 0], ['Productos, compras y gastos', 1, 0], ['Importar, exportar y ajustes', 1, 0]];
  const tabs = [['general', 'General'], ['fees', 'Comisiones'], ['catalog', 'Catálogo'], ['users', 'Usuarios'], ['alerts', 'Alertas'], ['web', 'Conexión web']];
  const S = { tab: 'general' };
  const num = x => +String(x).replace(',', '.') || 0;
  const dlg = () => document.getElementById('setDlg') || Object.assign(document.body.appendChild(document.createElement('dialog')), { id: 'setDlg', className: 'glass-dlg' });
  const used = { cat: n => variants.some(v => v.cat === n), size: n => variants.some(v => v.size === n), color: n => variants.some(v => v.color === n) };
  const example = () => `Ejemplo: un producto de ${ars(20000)} en efectivo vale <strong>${ars(listPrice(20000, false))}</strong> con tarjeta o Mercado Pago.`;

  const panels = {
    general: () => `<h2>General</h2><div class="set-grid">
      <label>Recargo de lista (%) <span class="muted small">Se suma al precio efectivo / transferencia para crédito, cuotas y Mercado Pago.</span><input id="sSur" type="text" inputmode="decimal" value="${SURCHARGE}"></label>
      <p class="small" id="sEx" style="margin:0">${example()}</p>
      <label>Margen bajo (%) <span class="muted small">Por debajo de este margen aparece la alerta.</span><input id="sLow" type="text" inputmode="decimal" value="${LOW_MARGIN}"></label>
      <label>Stock mínimo general <span class="muted small">Se usa en productos nuevos; cada variante puede tener el suyo.</span><input id="sMin" type="text" inputmode="numeric" value="${cfg.minStock}"></label>
      <label>Prefijo de SKU (opcional) <span class="muted small">Ej.: OL. Solo afecta a SKU nuevos; los existentes no cambian.</span><input id="sPre" value="${cfg.prefix}" placeholder="Sin prefijo"></label>
      <div><div class="small" style="margin-bottom:6px">Marca del negocio</div><button class="btn" id="sbrand">Cambiar nombre y colores</button></div></div>`,
    fees: () => `<h2>Comisiones y cuotas</h2><p class="muted small" style="margin-top:-4px">Lo que te cobra cada medio de pago. Se usa en la Calculadora, en Venta y en Ganancias.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Medio</th><th>Precio que paga</th><th style="width:140px">Comisión (%)</th></tr></thead><tbody>
      ${feePlans.map((p, i) => `<tr><td>${p.label}</td><td>${p.lista ? 'Precio de lista (+' + SURCHARGE + '%)' : 'Precio efectivo / transferencia'}</td><td><input data-fee="${i}" type="text" inputmode="decimal" value="${p.fee}" aria-label="Comisión de ${p.label}"></td></tr>`).join('')}</tbody></table></div>
      <p class="muted small" style="margin:10px 0 0">El débito en el local paga el precio efectivo / transferencia: la comisión la absorbe el local.</p>`,
    catalog: () => `<h2>Catálogo</h2><div class="set-cols">
      <div><h3>Categorías</h3><div class="chips">${cats.map(c => chip(c, 'cat', used.cat(c))).join('')}</div>${adder('cat', 'Nueva categoría')}</div>
      <div><h3>Talles</h3><div class="chips">${sizesList.map(c => chip(c, 'size', used.size(c))).join('')}</div>${adder('size', 'Nuevo talle')}</div>
      <div style="grid-column:1/-1"><h3>Colores y su muestra</h3><div class="chips">${colorsList.map(c => `<span class="chip"><i class="sw2" style="background:${c.hex}"></i>${c.n}${used.color(c.n) ? '' : `<button data-sdel="color:${c.n}" aria-label="Quitar ${c.n}">✕</button>`}</span>`).join('')}</div>
        <div class="field-row" style="margin-top:10px;align-items:end"><label>Nuevo color<input id="aColorN" placeholder="Nombre"></label><label style="max-width:110px">Muestra<input id="aColorH" type="color" value="#cccccc"></label><button class="btn" data-sadd="color" style="flex:none">Agregar</button></div></div></div>
      <p class="muted small" style="margin:12px 0 0">No se puede quitar lo que ya usa algún producto.</p><p class="err" id="sErr" role="alert"></p>`,
    users: () => `<div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Usuarios y roles</h2><button class="btn primary" id="sinv">+ Invitar usuario</button></div>
      <div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>Nombre</th><th>Email</th><th>Rol</th><th>Estado</th></tr></thead><tbody>
      ${users.map((u, i) => `<tr><td><strong>${u.name}</strong></td><td>${u.email}</td><td><select data-urole="${i}" ${i === 0 ? 'disabled' : ''}><option ${u.role === 'Dueña' ? 'selected' : ''}>Dueña</option><option ${u.role === 'Vendedora' ? 'selected' : ''}>Vendedora</option></select></td><td>${i === 0 ? '<span class="tag ok">Activa</span>' : `<button class="btn sm" data-uon="${i}">${u.on ? 'Desactivar' : 'Activar'}</button> <span class="tag ${u.on ? 'ok' : 'warn'}">${u.pending ? 'Invitación enviada' : u.on ? 'Activa' : 'Inactiva'}</span>`}</td></tr>`).join('')}</tbody></table></div>
      <h3 style="margin:18px 0 6px">Qué puede hacer cada rol</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Permiso</th><th class="r">Dueña</th><th class="r">Vendedora</th></tr></thead><tbody>${perms.map(p => `<tr><td style="white-space:normal">${p[0]}</td><td class="r">${p[1] ? '✓' : '—'}</td><td class="r">${p[2] ? '✓' : '—'}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted small" style="margin:10px 0 0">La Vendedora ve el stock solo para consultar y no ve costos ni ganancias.</p>`,
    alerts: () => `<h2>Alertas</h2><p class="muted small" style="margin-top:-4px">Elegí por dónde te avisa cada una. Las notificaciones al celular necesitan la app instalada.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Alerta</th><th class="r">Celular</th><th class="r">Panel</th><th class="r">Email</th></tr></thead><tbody>
      ${alerts.map((a, i) => `<tr><td style="white-space:normal">${a.k}</td>${['push', 'panel', 'email'].map(c => `<td class="r"><input type="checkbox" data-al="${i}:${c}" ${a[c] ? 'checked' : ''} aria-label="${a.k} por ${c}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="set-grid" style="margin-top:14px"><label>Hora del resumen diario por email<input id="sSum" type="time" value="${cfg.summary}"></label></div>`,
    web: () => `<h2>Conexión con la web</h2><div class="kpis3"><div class="glass strong" style="padding:14px"><div class="eyebrow">Estado</div><div class="mid"><span class="tag ok">${cfg.conn}</span></div></div>
      <div class="glass strong" style="padding:14px"><div class="eyebrow">Último control diario</div><div class="mid num" style="font-size:20px">${cfg.last || 'hoy 03:00'}</div><div class="small muted">Sin diferencias</div></div>
      <div class="glass strong" style="padding:14px"><div class="eyebrow">Ventas web sin confirmar</div><div class="mid num">0</div></div></div>
      <div class="set-grid" style="margin-top:14px"><label>Hora del control diario<input id="sDaily" type="time" value="${cfg.daily}"></label>
        <div><button class="btn" id="sctl">Ejecutar control ahora</button> <button class="btn" id="stest">Probar conexión</button></div></div>
      <p class="muted small" style="margin:10px 0 0">El control compara el stock del sistema con el de la web y avisa si no coinciden. Las claves de conexión se guardan en el servidor, nunca en pantalla.</p>`,
  };
  const chip = (n, kind, isUsed) => `<span class="chip">${n}${isUsed ? '' : `<button data-sdel="${kind}:${n}" aria-label="Quitar ${n}">✕</button>`}</span>`;
  const adder = (k, ph) => `<div class="field-row" style="margin-top:10px;align-items:end"><label>${ph}<input id="a${k}" placeholder="${ph}"></label><button class="btn" data-sadd="${k}" style="flex:none">Agregar</button></div>`;

  views.settings = function () {
    return `<div class="top rv"><div><h1>Ajustes</h1><p class="muted">Lo que antes estaba fijo en la planilla, ahora lo cambiás acá.</p></div></div>
    <div class="pills rv" role="tablist" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button class="pill ${S.tab === k ? 'on' : ''}" role="tab" aria-selected="${S.tab === k}" data-stab="${k}">${l}</button>`).join('')}</div>
    <section class="glass panel rv">${panels[S.tab]()}</section>`;
  };

  function invite() {
    const d = dlg(); d.style.width = 'min(460px,96vw)';
    d.innerHTML = `<h2 style="margin-top:0">Invitar usuario</h2><div style="display:grid;gap:12px"><label>Nombre<input id="inm"></label><label>Email<input id="iem" type="email"></label><label>Rol<select id="iro"><option>Vendedora</option><option>Dueña</option></select></label><p class="err" id="ier" role="alert"></p></div>
      <div style="margin-top:14px;text-align:right"><button class="btn" id="icx2">Cancelar</button> <button class="btn primary" id="iok2">Enviar invitación</button></div>`;
    d.querySelector('#icx2').onclick = () => d.close();
    d.querySelector('#iok2').onclick = () => { const n = d.querySelector('#inm').value.trim(), e = d.querySelector('#iem').value.trim();
      if (!n || !/^\S+@\S+\.\S+$/.test(e)) { d.querySelector('#ier').textContent = 'Poné un nombre y un email válido.'; return; }
      users.push({ name: n, email: e, role: d.querySelector('#iro').value, on: true, pending: true }); d.close(); toast('Invitación enviada a ' + e); render(); };
    d.showModal();
  }
  const syncPay = () => { const m = { debit: 'debit', credit: 'cr1', mp: 'mp' }; payMethods.forEach(p => { const f = feePlans.find(x => x.id === m[p.id]); if (f) p.fee = f.fee; }); };

  document.addEventListener('click', e => {
    if (state.screen !== 'settings') return; const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.stab) { S.tab = d.stab; render(); }
    else if (t.id === 'sbrand') document.getElementById('openBrand').click();
    else if (t.id === 'sinv') invite();
    else if (d.uon) { const u = users[+d.uon]; u.on = !u.on; u.pending = false; render(); }
    else if (t.id === 'sctl') { cfg.last = 'hoy ' + new Date().toTimeString().slice(0, 5); toast('Control hecho: sin diferencias'); render(); }
    else if (t.id === 'stest') toast('Conexión con la web: OK');
    else if (d.sdel) { const [k, n] = d.sdel.split(':'); const arr = k === 'cat' ? cats : k === 'size' ? sizesList : colorsList; const i = arr.findIndex(x => (x.n || x) === n); if (i >= 0) arr.splice(i, 1); render(); }
    else if (d.sadd) {
      const k = d.sadd, err = document.getElementById('sErr'), inp = document.getElementById(k === 'color' ? 'aColorN' : 'a' + k), v = inp.value.trim();
      const arr = k === 'cat' ? cats : k === 'size' ? sizesList : colorsList;
      if (!v) { err.textContent = 'Escribí un nombre.'; return; } if (arr.some(x => (x.n || x).toLowerCase() === v.toLowerCase())) { err.textContent = 'Ya existe.'; return; }
      arr.push(k === 'color' ? { n: v, hex: document.getElementById('aColorH').value } : v); toast('Agregado: ' + v); render();
    }
  });
  document.addEventListener('input', e => {
    if (state.screen !== 'settings') return; const t = e.target, id = t.id;
    if (id === 'sSur') { SURCHARGE = Math.min(100, Math.max(0, num(t.value))); document.getElementById('sEx').innerHTML = example(); }
    else if (id === 'sLow') LOW_MARGIN = Math.min(100, Math.max(0, num(t.value))); else if (id === 'sMin') cfg.minStock = Math.max(0, Math.round(num(t.value)));
    else if (id === 'sPre') cfg.prefix = t.value.trim().toUpperCase(); else if (id === 'sSum') cfg.summary = t.value; else if (id === 'sDaily') cfg.daily = t.value;
    else if (t.dataset.fee !== undefined) { feePlans[+t.dataset.fee].fee = Math.min(50, Math.max(0, num(t.value))); syncPay(); }
  });
  document.addEventListener('change', e => {
    if (state.screen !== 'settings') return; const t = e.target;
    if (t.dataset.urole !== undefined) { users[+t.dataset.urole].role = t.value; toast('Rol actualizado'); }
    else if (t.dataset.al) { const [i, c] = t.dataset.al.split(':'); alerts[+i][c] = t.checked; }
  });
})();
