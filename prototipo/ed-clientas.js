/* Pantalla Clientas (escritorio): lista y ficha con compras, saldo a favor y notas. */
(function () {
  const S = { q: '', sel: 1 };
  const total = c => c.purchases.reduce((a, p) => a + p.total, 0);
  const initials = n => n.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();
  const dlg = () => document.getElementById('custDlg') || Object.assign(document.body.appendChild(document.createElement('dialog')), { id: 'custDlg', className: 'glass-dlg' });

  views.customers = function () {
    const list = customers.filter(c => S.q === '' || (c.name + ' ' + c.ig + ' ' + c.phone).toLowerCase().includes(S.q.toLowerCase()));
    const c = customers.find(x => x.id === S.sel) || list[0];
    const withBal = customers.filter(x => x.balance > 0);
    return `
    <div class="top rv"><div><h1>Clientas</h1><p class="muted">${customers.length} clientas · ${withBal.length} con saldo a favor (${ars(withBal.reduce((a, x) => a + x.balance, 0))})</p></div>
      <div><button class="btn primary" id="cnew">+ Nueva clienta</button></div></div>
    <div class="cust-grid">
      <section class="glass panel rv" aria-label="Lista de clientas">
        <label>Buscar<input id="cq" value="${S.q}" placeholder="Nombre, Instagram o teléfono" autocomplete="off"></label>
        <div style="margin-top:10px">${list.map(x => `<button class="hit ${c && x.id === c.id ? 'sel' : ''}" data-csel="${x.id}">
          <span style="display:flex;gap:12px;align-items:center"><span class="avatar" style="width:38px;height:38px;font-size:13px">${initials(x.name)}</span><span><strong>${x.name}</strong><br><span class="muted small">${x.ig || x.phone}</span></span></span>
          <span style="text-align:right"><span class="num small">${ars(total(x))}</span>${x.balance > 0 ? `<br><span class="tag ok">Saldo ${ars(x.balance)}</span>` : ''}</span></button>`).join('') || '<p class="muted">Sin resultados.</p>'}</div>
      </section>
      ${c ? detail(c) : ''}
    </div>`;
  };

  function detail(c) {
    return `<section class="glass panel rv" aria-label="Ficha de ${c.name}">
      <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center">
        <div style="display:flex;gap:14px;align-items:center"><span class="avatar" style="width:56px;height:56px;font-size:19px">${initials(c.name)}</span>
          <div><h2 style="margin:0">${c.name}</h2><span class="muted small">Clienta desde ${c.since}</span></div></div>
        <div style="display:flex;gap:8px"><button class="btn" data-cedit="${c.id}">Editar</button><button class="btn primary" data-csale="${c.id}">Nueva venta</button></div></div>
      <div class="kpis3">
        <div class="glass strong" style="padding:14px"><div class="eyebrow">Compras</div><div class="mid num">${c.purchases.length}</div></div>
        <div class="glass strong" style="padding:14px"><div class="eyebrow">Total comprado</div><div class="mid num">${ars(total(c))}</div></div>
        <div class="glass strong" style="padding:14px"><div class="eyebrow">Saldo a favor</div><div class="mid num" style="color:${c.balance > 0 ? 'var(--ok)' : 'inherit'}">${ars(c.balance)}</div></div>
      </div>
      <div class="two-col">
        <div><div class="eyebrow" style="margin-bottom:6px">Contacto</div>
          <div class="small" style="display:grid;gap:4px"><span>Instagram: ${c.ig || '—'}</span><span>Teléfono: ${c.phone || '—'}</span><span>Email: ${c.email || '—'}</span></div>
          <div class="eyebrow" style="margin:16px 0 6px">Notas</div><p class="small" style="margin:0">${c.notes || '<span class="muted">Sin notas.</span>'}</p></div>
        <div><div style="display:flex;justify-content:space-between;align-items:center"><div class="eyebrow">Saldo a favor</div><button class="btn sm owner-only" data-cbal="${c.id}">Ajustar saldo</button></div>
          <ul class="rows">${c.balanceLog.map(m => `<li><span>${m.text}<span class="sub">${m.date}</span></span><strong class="num" style="color:${m.delta > 0 ? 'var(--ok)' : 'var(--bad)'}">${m.delta > 0 ? '+' : '−'} ${ars(Math.abs(m.delta))}</strong></li>`).join('') || '<li class="muted">Sin movimientos de saldo.</li>'}</ul>
          <p class="muted small" style="margin:8px 0 0">El saldo nace de devoluciones y cambios, y se usa como medio de pago en Venta.</p></div>
      </div>
      <div class="eyebrow" style="margin:18px 0 4px">Historial de compras</div>
      <ul class="rows">${c.purchases.map(p => `<li><span><strong>${p.n}</strong><span class="sub">${p.date} · ${p.items}</span></span><strong class="num">${ars(p.total)}</strong></li>`).join('') || '<li class="muted">Todavía no compró.</li>'}</ul>
    </section>`;
  }

  function openEdit(id, onSaved) {
    const c = id ? customers.find(x => x.id === id) : { name: '', ig: '', phone: '', email: '', notes: '' }, d = dlg();
    d.innerHTML = `<h2 style="margin-top:0">${id ? 'Editar clienta' : 'Nueva clienta'}</h2><div style="display:grid;gap:12px">
      <label>Nombre (obligatorio)<input id="cname" value="${c.name}" placeholder="Nombre y apellido (o inicial)"></label>
      <div class="field-row"><label>Instagram (opcional)<input id="cig" value="${c.ig}" placeholder="@usuario"></label><label>Teléfono (opcional)<input id="cph" value="${c.phone}"></label></div>
      <label>Email (opcional)<input id="cem" value="${c.email || ''}"></label>
      <label>Notas (opcional)<input id="cno" value="${c.notes || ''}" placeholder="Talle, gustos, avisos…"></label><p class="err" id="cerr" role="alert"></p></div>
    <div style="margin-top:14px;text-align:right"><button class="btn" id="ccancel">Cancelar</button> <button class="btn primary" id="csave">Guardar</button></div>`;
    d.querySelector('#ccancel').onclick = () => d.close();
    let saved = null;
    d.querySelector('#csave').onclick = () => {
      const name = d.querySelector('#cname').value.trim(); if (!name) { d.querySelector('#cerr').textContent = 'Poné un nombre.'; return; }
      const data = { name, ig: d.querySelector('#cig').value.trim(), phone: d.querySelector('#cph').value.trim(), email: d.querySelector('#cem').value.trim(), notes: d.querySelector('#cno').value.trim() };
      if (id) Object.assign(c, data);
      else { const n = Object.assign({ id: Math.max(...customers.map(x => x.id)) + 1, balance: 0, since: 'dic 2026', purchases: [], balanceLog: [] }, data); customers.push(n); S.sel = n.id; saved = n; }
      d.close(); toast(id ? 'Ficha actualizada' : 'Clienta creada'); render(); if (onSaved && saved) onSaved(saved);
    };
    d.showModal();
  }
  function openBalance(id) {
    const c = customers.find(x => x.id === id), d = dlg();
    d.innerHTML = `<h2 style="margin-top:0">Ajustar saldo</h2><p class="muted small" style="margin-top:-6px">${c.name} · saldo actual ${ars(c.balance)}</p><div style="display:grid;gap:12px">
      <label>Monto (+ suma, − resta)<input id="bamt" type="text" inputmode="decimal" value="0"></label><label>Motivo (obligatorio)<input id="bwhy" placeholder="Ej.: corrección, regalo"></label><p class="err" id="berr" role="alert"></p></div>
    <div style="margin-top:14px;text-align:right"><button class="btn" id="bcancel">Cancelar</button> <button class="btn primary" id="bsave">Guardar</button></div>`;
    d.querySelector('#bcancel').onclick = () => d.close();
    d.querySelector('#bsave').onclick = () => {
      const amt = +d.querySelector('#bamt').value || 0, why = d.querySelector('#bwhy').value.trim(), er = d.querySelector('#berr');
      if (!amt) { er.textContent = 'Poné un monto distinto de cero.'; return; } if (!why) { er.textContent = 'Poné un motivo.'; return; }
      if (c.balance + amt < 0) { er.textContent = 'El saldo no puede quedar negativo.'; return; }
      c.balance += amt; c.balanceLog.unshift({ date: 'hoy', text: 'Ajuste manual: ' + why, delta: amt }); d.close(); toast('Saldo actualizado'); render();
    };
    d.showModal();
  }

  window.openCustomerDialog = openEdit; // lo usa el asistente de devoluciones para crear una clienta al vuelo
  document.addEventListener('click', e => {
    if (state.screen !== 'customers') return;
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.csel) { S.sel = +t.dataset.csel; render(); }
    else if (t.id === 'cnew') openEdit(null);
    else if (t.dataset.cedit) openEdit(+t.dataset.cedit);
    else if (t.dataset.cbal) openBalance(+t.dataset.cbal);
    else if (t.dataset.csale) { window.saleSetCustomer(+t.dataset.csale); go('sale'); }
  });
  document.addEventListener('input', e => { if (state.screen === 'customers' && e.target.id === 'cq') { S.q = e.target.value; keep('cq'); render(); } });
})();
