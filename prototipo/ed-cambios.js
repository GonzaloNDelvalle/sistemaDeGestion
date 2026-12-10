/* Pantalla Cambios y devoluciones (escritorio).
   Reglas del plan: la devolución puede ser reintegro de dinero o saldo a favor (requiere clienta).
   Un cambio es una devolución + una venta nueva vinculada, con la diferencia cobrada o devuelta.
   El stock de la prenda devuelta vuelve cuando se RECIBE y revisa (OK → stock; dañada → merma). */
(function () {
  const S = { f: 'all' };
  const statusTag = r => r.status === 'pending' ? ['Falta recibir la prenda', 'warn'] : (r.check || []).includes('damaged') ? ['Recibida (con daño)', 'bad'] : ['Recibida', 'ok'];
  const kindLabel = k => k === 'return' ? 'Devolución' : 'Cambio';
  const custName = id => (customers.find(c => c.id === id) || {}).name || '—';
  const linesTxt = a => a.map(l => `${l.q}× ${l.name} ${l.size}`).join(', ');
  const refundType = r => /Reintegro|devuelta/.test(r.resol);
  const dlg = id => document.getElementById(id) || Object.assign(document.body.appendChild(document.createElement('dialog')), { id, className: 'glass-dlg' });
  const allSales = () => [...sales.map(s => ({ ...s, date: s.date || 'hoy ' + s.t })), ...salesPast].filter(s => s.lines);

  views.returns = function () {
    const pend = returnsLog.filter(r => r.status === 'pending').length;
    const rows = returnsLog.filter(r => S.f === 'all' || (S.f === 'pending' && r.status === 'pending') || (S.f === 'done' && r.status !== 'pending'));
    const refunded = returnsLog.filter(refundType).reduce((a, r) => a + r.amount, 0);
    return `
    <div class="top rv"><div><h1>Cambios y devoluciones</h1><p class="muted">El stock de la prenda vuelve cuando la recibís y la revisás, no al reintegrar.</p></div>
      <div><button class="btn primary" id="rnew">+ Nuevo cambio o devolución</button></div></div>
    <div class="kpis4">
      <section class="tile glass rv"><div class="eyebrow">Para recibir y revisar</div><div class="mid num" style="color:${pend ? 'var(--warn)' : 'inherit'}">${pend}</div></section>
      <section class="tile glass rv"><div class="eyebrow">Devoluciones</div><div class="mid num">${returnsLog.filter(r => r.kind === 'return').length}</div></section>
      <section class="tile glass rv"><div class="eyebrow">Cambios</div><div class="mid num">${returnsLog.filter(r => r.kind === 'exchange').length}</div></section>
      <section class="tile glass rv owner-only"><div class="eyebrow">Devuelto en dinero</div><div class="mid num">${ars(refunded)}</div></section>
    </div>
    <section class="glass panel rv">
      <div class="pills" style="margin-bottom:14px" role="group" aria-label="Filtro">${[['all', 'Todos'], ['pending', 'Para recibir (' + pend + ')'], ['done', 'Recibidos']].map(([k, l]) => `<button class="pill ${S.f === k ? 'on' : ''}" data-rf="${k}">${l}</button>`).join('')}</div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nº</th><th>Fecha</th><th>Tipo</th><th>Clienta</th><th>Venta</th><th>Prendas devueltas</th><th>Resolución</th><th class="r">Monto</th><th>Estado</th><th></th></tr></thead><tbody>
      ${rows.map(r => { const [t, c] = statusTag(r); return `<tr><td><strong>${r.id}</strong></td><td>${r.date}</td><td><span class="tag">${kindLabel(r.kind)}</span></td><td>${custName(r.cust)}</td><td class="muted small">${r.sale}</td>
        <td>${linesTxt(r.lines)}</td><td class="small">${r.resol}</td><td class="r">${r.amount ? ars(r.amount) : '—'}</td><td><span class="tag ${c}">${t}</span></td>
        <td style="white-space:nowrap">${r.status === 'pending' ? `<button class="btn sm primary" data-rrecv="${r.id}">Recibir y revisar</button> ` : ''}<button class="btn sm" data-rdet="${r.id}">Detalle</button></td></tr>`; }).join('')
        || '<tr><td colspan="10" class="muted" style="text-align:center;padding:30px">No hay registros en este filtro.</td></tr>'}
      </tbody></table></div>
    </section>`;
  };

  /* ===== Recibir y revisar ===== */
  function openReceive(id) {
    const r = returnsLog.find(x => x.id === id), d = dlg('recvDlg');
    d.innerHTML = `<h2 style="margin-top:0">Recibir y revisar · ${r.id}</h2><p class="muted small" style="margin-top:-6px">${kindLabel(r.kind)} de ${custName(r.cust)}. Revisá cada prenda antes de devolverla al stock.</p>
      <div style="display:grid;gap:12px">${r.lines.map((l, i) => `<div class="glass strong" style="padding:12px 14px"><strong>${l.q}× ${l.name}</strong> · ${l.size} · ${l.color}
        <label style="margin-top:8px">Estado de la prenda<select data-rchk="${i}"><option value="ok">En buen estado: vuelve al stock</option><option value="damaged">Dañada: se registra como merma y no vuelve</option></select></label></div>`).join('')}</div>
      <div style="margin-top:16px;text-align:right"><button class="btn" id="rcancel">Cancelar</button> <button class="btn primary" id="rconfirm">Confirmar recepción</button></div>`;
    d.querySelector('#rcancel').onclick = () => d.close();
    d.querySelector('#rconfirm').onclick = () => {
      const check = r.lines.map((l, i) => d.querySelector(`[data-rchk="${i}"]`).value);
      const who = isSeller() ? 'Vendedora' : 'Lu', when = 'hoy ' + new Date().toTimeString().slice(0, 5);
      r.lines.forEach((l, i) => { const v = variants.find(x => x.sku === l.sku); if (!v) return;
        if (check[i] === 'ok') { v.stock += l.q; if (v.sync) v.web = v.stock; movements.push({ sku: v.sku, type: 'DEVOLUCIÓN', delta: l.q, after: v.stock, user: who, date: when, ref: r.id }); }
        else movements.push({ sku: v.sku, type: 'MERMA', delta: 0, after: v.stock, user: who, date: when, ref: r.id + ' (dañada, no vuelve al stock)' }); });
      r.status = 'received'; r.check = check; d.close();
      toast(check.includes('ok') ? 'Recepción confirmada: el stock volvió' + (check.some(c => c === 'ok') ? ' y se envió a la web' : '') : 'Recepción confirmada: prenda dañada, sin cambio de stock'); render();
    };
    d.showModal();
  }

  function openDetail(id) {
    const r = returnsLog.find(x => x.id === id), d = dlg('rdetDlg'), [t, c] = statusTag(r);
    d.innerHTML = `<h2 style="margin-top:0">${kindLabel(r.kind)} ${r.id} <span class="tag ${c}" style="font-size:12px;vertical-align:middle">${t}</span></h2>
      <div class="small" style="display:grid;gap:6px;margin-bottom:12px"><span>Clienta: <strong>${custName(r.cust)}</strong></span><span>Venta original: <strong>${r.sale}</strong> · ${r.date}</span><span>Motivo: ${r.reason}</span><span>Resolución: <strong>${r.resol}${r.amount ? ' · ' + ars(r.amount) : ''}</strong></span>${r.newSale ? `<span>Venta nueva vinculada: <strong>${r.newSale}</strong></span>` : ''}</div>
      <div class="eyebrow">Prendas devueltas</div><ul class="rows">${r.lines.map((l, i) => `<li><span>${l.q}× ${l.name}<span class="sub">${l.size} · ${l.color}</span></span><span>${r.check ? `<span class="tag ${r.check[i] === 'ok' ? 'ok' : 'bad'}">${r.check[i] === 'ok' ? 'Volvió al stock' : 'Dañada'}</span>` : '<span class="tag warn">Por recibir</span>'} <strong class="num">${ars(l.paid)}</strong></span></li>`).join('')}</ul>
      ${r.newLines && r.newLines.length ? `<div class="eyebrow" style="margin-top:12px">Se lleva</div><ul class="rows">${r.newLines.map(l => `<li><span>${l.q}× ${l.name}<span class="sub">${l.size} · ${l.color}</span></span><strong class="num">${ars(l.paid)}</strong></li>`).join('')}</ul>` : ''}
      <div style="margin-top:14px;text-align:right"><button class="btn primary" id="rdclose">Cerrar</button></div>`;
    d.querySelector('#rdclose').onclick = () => d.close(); d.showModal();
  }

  /* ===== Asistente de alta ===== */
  let W = null, wfocus = null;
  const newW = () => ({ step: 1, sale: null, sel: {}, kind: 'return', reason: 'No le calzó', resol: 'refund', via: 'same', cust: '', nl: [], q: '', pay: 'cash', err: '', sq: '' });
  const retTotal = () => W.sale ? W.sale.lines.reduce((a, l, i) => a + (W.sel[i] ? l.paid * W.sel[i] / l.q : 0), 0) : 0;
  const payM = () => payMethods.find(m => m.id === W.pay);
  const newTotal = () => W.nl.reduce((a, x) => { const v = variants.find(y => y.sku === x.sku); return a + (payM().lista && !v.noSur ? listPrice(effCash(v)) : effCash(v)) * x.q; }, 0);
  const diff = () => W.kind === 'exchange' ? round(newTotal() - retTotal()) : 0;
  const needCust = () => (W.kind === 'return' && W.resol === 'credit') || (W.kind === 'exchange' && diff() < 0 && W.resol === 'credit');
  const resolText = () => {
    const via = W.via === 'same' ? 'mismo medio (' + W.sale.pay + ')' : W.via === 'cash' ? 'efectivo' : 'transferencia', viaS = W.via === 'same' ? 'por el mismo medio' : W.via === 'cash' ? 'en efectivo' : 'por transferencia';
    if (W.kind === 'return') return W.resol === 'credit' ? 'Saldo a favor' : 'Reintegro ' + viaS;
    const d = diff(); if (d > 0) return `Diferencia cobrada (${payM().label})`; if (d === 0) return 'Cambio parejo, sin diferencia';
    return W.resol === 'credit' ? 'Diferencia a saldo a favor' : 'Diferencia devuelta ' + viaS;
  };
  const amountOf = () => W.kind === 'return' ? round(retTotal()) : Math.abs(diff());

  function drawW() {
    const d = dlg('wizDlg'); d.style.width = 'min(780px, 96vw)'; d.style.maxHeight = '92vh'; d.style.overflow = 'auto';
    const steps = ['Venta original', 'Qué pasa', 'Confirmar'];
    let body = '';
    if (W.step === 1) {
      const q = W.sq.toLowerCase(), list = allSales().filter(s => !q || (s.n + ' ' + custName(s.cust)).toLowerCase().includes(q)).slice(0, 7);
      body = `<label>Buscar venta por número o clienta<input id="wsq" value="${W.sq}" placeholder="Ej.: L-0141 o Sofía" autocomplete="off"></label>
        <div style="margin:10px 0">${list.map(s => `<button class="hit ${W.sale && W.sale.n === s.n ? 'sel' : ''}" data-wsale="${s.n}"><span><strong>${s.n}</strong> · ${s.ch} · ${s.date}<br><span class="muted small">${custName(s.cust)} · ${s.pay} · ${linesTxt(s.lines)}</span></span><strong class="num">${ars(s.total)}</strong></button>`).join('') || '<p class="muted">Sin resultados.</p>'}</div>
        ${W.sale ? `<div class="eyebrow" style="margin-bottom:6px">¿Qué prendas devuelve?</div>${W.sale.lines.map((l, i) => `<div class="cartline" style="grid-template-columns:1fr auto 100px"><div>${l.name} · ${l.size} · ${l.color}<br><span class="muted small">Pagó ${ars(l.paid)}</span></div>
          <div class="qty"><button class="btn sm" data-wq="${i}:-1" aria-label="Menos">−</button>${W.sel[i] || 0}<button class="btn sm" data-wq="${i}:1" aria-label="Más">+</button></div><div class="num" style="text-align:right">${W.sel[i] ? ars(l.paid * W.sel[i] / l.q) : ''}</div></div>`).join('')}` : ''}`;
    } else if (W.step === 2) {
      const ex = W.kind === 'exchange', dif = diff();
      const hits = variants.filter(v => v.stock > 0 && (W.q === '' || (v.name + ' ' + v.color + ' ' + v.size + ' ' + v.sku).toLowerCase().includes(W.q.toLowerCase()))).slice(0, 5);
      body = `<div class="pills" role="group" aria-label="Tipo">${[['return', 'Devolución'], ['exchange', 'Cambio por otra prenda']].map(([k, l]) => `<button class="pill ${W.kind === k ? 'on' : ''}" data-wk="${k}">${l}</button>`).join('')}</div>
        <label style="margin-top:12px">Motivo<select id="wreason">${['No le calzó', 'Arrepentimiento', 'Falla o defecto', 'Se equivocó de talle o color', 'Prefirió otro modelo', 'Otro'].map(m => `<option ${m === W.reason ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
        ${ex ? `<div class="eyebrow" style="margin:14px 0 6px">Se lleva</div>
          <input id="wq2" value="${W.q}" placeholder="Buscar la prenda nueva (nombre, color o talle)" autocomplete="off">
          <div style="margin:6px 0">${hits.map(v => `<button class="hit" data-wadd="${v.sku}"><span><span class="sw" style="background:${v.hex}"></span>${v.name} · ${v.size} · ${v.color}<br><span class="muted small">quedan ${v.stock}</span></span><strong class="num">${ars(effCash(v))}</strong></button>`).join('')}</div>
          ${W.nl.map((x, i) => { const v = variants.find(y => y.sku === x.sku); return `<div class="cartline" style="grid-template-columns:1fr auto 100px 28px"><div>${v.name} · ${v.size} · ${v.color}</div><div class="qty"><button class="btn sm" data-wnq="${i}:-1">−</button>${x.q}<button class="btn sm" data-wnq="${i}:1">+</button></div><div class="num" style="text-align:right">${ars((payM().lista && !v.noSur ? listPrice(effCash(v)) : effCash(v)) * x.q)}</div><button class="x" data-wnq="${i}:-99" aria-label="Quitar">×</button></div>`; }).join('')}
          <label style="margin-top:10px">Medio para la diferencia<select id="wpay">${payMethods.filter(m => !m.needsCustomer && !(m.localOnly && W.sale.ch !== 'Local')).map(m => `<option value="${m.id}" ${m.id === W.pay ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>` : ''}
        <div class="glass strong" style="padding:12px 16px;margin:14px 0;display:grid;gap:4px">
          <div class="totline"><span class="muted">Devuelve</span><span class="num">${ars(retTotal())}</span></div>
          ${ex ? `<div class="totline"><span class="muted">Se lleva</span><span class="num">${ars(newTotal())}</span></div><div class="totline"><strong>${dif > 0 ? 'Diferencia a cobrar' : dif < 0 ? 'Diferencia a devolver' : 'Diferencia'}</strong><strong class="num">${ars(Math.abs(dif))}</strong></div>` : ''}</div>
        ${(!ex || dif < 0) ? `<div class="eyebrow" style="margin-bottom:6px">${ex ? 'Cómo se devuelve la diferencia' : 'Cómo se resuelve'}</div>
          <div class="pills">${[['refund', 'Reintegro de dinero'], ['credit', 'Saldo a favor']].map(([k, l]) => `<button class="pill ${W.resol === k ? 'on' : ''}" data-wres="${k}">${l}</button>`).join('')}</div>
          ${W.resol === 'refund' ? `<label style="margin-top:10px">Reintegro<select id="wvia"><option value="same" ${W.via === 'same' ? 'selected' : ''}>Por el mismo medio de la venta (${W.sale.pay})</option><option value="cash" ${W.via === 'cash' ? 'selected' : ''}>En efectivo</option><option value="transf" ${W.via === 'transf' ? 'selected' : ''}>Por transferencia</option></select></label>` : ''}` : ''}
        <div class="field-row" style="margin-top:14px;align-items:end"><label style="flex:2">Clienta ${needCust() ? '(obligatoria para el saldo a favor)' : '(opcional)'}
          <select id="wcust"><option value="">${W.sale.cust ? 'Sin asignar' : 'Sin clienta registrada'}</option>${customers.map(c => `<option value="${c.id}" ${String(c.id) === W.cust ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
          <button class="btn" data-wnewc="1" style="flex:none">+ Crear clienta nueva</button></div>
        ${!W.cust ? '<p class="small muted" style="margin:6px 0 0">Si la clienta no está registrada, podés crearla acá y queda asociada a esta devolución.</p>' : ''}`;
    } else {
      const ex = W.kind === 'exchange';
      body = `<div class="glass strong" style="padding:16px 18px;display:grid;gap:8px"><div><strong>${kindLabel(W.kind)}</strong> · venta ${W.sale.n} · motivo: ${W.reason}</div>
        <div class="small">Devuelve: ${W.sale.lines.map((l, i) => W.sel[i] ? `${W.sel[i]}× ${l.name} ${l.size}` : '').filter(Boolean).join(', ')} (${ars(retTotal())})</div>
        ${ex ? `<div class="small">Se lleva: ${W.nl.map(x => { const v = variants.find(y => y.sku === x.sku); return `${x.q}× ${v.name} ${v.size}`; }).join(', ')} (${ars(newTotal())})</div>` : ''}
        <div style="font-size:18px"><strong>${resolText()}${amountOf() ? ' · ' + ars(amountOf()) : ''}</strong></div>${needCust() ? `<div class="small">Clienta: ${custName(+W.cust)}</div>` : ''}</div>
        <ul class="small muted" style="margin:12px 0 0;padding-left:18px"><li>La prenda devuelta queda <strong>pendiente de recibir</strong>: el stock vuelve cuando la recibas y la revises.</li>${ex ? '<li>La prenda nueva se descuenta del stock ahora y queda como venta vinculada.</li>' : ''}${W.resol === 'credit' && needCust() ? '<li>El saldo a favor se acredita ahora en la ficha de la clienta.</li>' : ''}</ul>`;
    }
    d.innerHTML = `<h2 style="margin-top:0">Nuevo cambio o devolución</h2>
      <div class="pills" style="margin-bottom:14px" aria-label="Pasos">${steps.map((s, i) => `<span class="pill ${W.step === i + 1 ? 'on' : ''}" style="cursor:default">${i + 1}. ${s}</span>`).join('')}</div>
      ${body}<p class="err" role="alert">${W.err}</p>
      <div style="margin-top:12px;display:flex;justify-content:space-between"><button class="btn" id="wback">${W.step === 1 ? 'Cancelar' : 'Atrás'}</button><button class="btn primary" id="wnext">${W.step === 3 ? 'Confirmar' : 'Siguiente'}</button></div>`;
    if (!d.open) d.showModal();
    if (wfocus) { const el = d.querySelector('#' + wfocus); if (el) { el.focus(); const l = el.value.length; el.setSelectionRange(l, l); } wfocus = null; }
  }

  function next() {
    W.err = '';
    if (W.step === 1) { if (!W.sale) return fail('Elegí la venta original.'); if (!Object.values(W.sel).some(x => x > 0)) return fail('Elegí al menos una prenda a devolver.'); W.step = 2; }
    else if (W.step === 2) {
      if (W.kind === 'exchange' && !W.nl.length) return fail('Elegí la prenda que se lleva.');
      if (needCust() && !W.cust) return fail('Elegí la clienta para acreditar el saldo a favor.');
      W.step = 3;
    } else return confirm();
    drawW();
  }
  function fail(m) { W.err = m; drawW(); }

  function confirm() {
    const kindKey = W.kind === 'return' ? 'R' : 'C', id = kindKey + '-' + String(nextRet[kindKey]++).padStart(4, '0');
    const lines = W.sale.lines.map((l, i) => W.sel[i] ? { ...l, q: W.sel[i], paid: round(l.paid * W.sel[i] / l.q) } : null).filter(Boolean);
    const custId = W.cust ? +W.cust : (W.sale.cust || null), amount = amountOf(), when = 'hoy ' + new Date().toTimeString().slice(0, 5), who = isSeller() ? 'Vendedora' : 'Lu';
    const rec = { id, kind: W.kind, date: 'hoy', sale: W.sale.n, cust: custId, reason: W.reason, lines, newLines: [], resol: resolText(), amount, status: 'pending' };
    if (W.kind === 'exchange') {
      const key = W.sale.ch === 'Local' ? 'L' : W.sale.ch === 'Instagram' ? 'IG' : 'L', num = key + '-' + String(nextNum[key]++).padStart(4, '0'), dif = diff();
      rec.newLines = W.nl.map(x => { const v = variants.find(y => y.sku === x.sku); v.stock -= x.q; if (v.sync) v.web = v.stock;
        movements.push({ sku: v.sku, type: 'VENTA', delta: -x.q, after: v.stock, user: who, date: when, ref: num + ' (cambio ' + id + ')' });
        return { sku: v.sku, name: v.name, size: v.size, color: v.color, q: x.q, paid: round((payM().lista && !v.noSur ? listPrice(effCash(v)) : effCash(v)) * x.q) }; });
      rec.newSale = num;
      sales.unshift({ n: num, ch: W.sale.ch === 'Web' ? 'Local' : W.sale.ch, t: new Date().toTimeString().slice(0, 5), total: Math.max(dif, 0), pay: 'Cambio ' + id, cust: custId, lines: rec.newLines });
    }
    const cu = customers.find(c => c.id === custId);
    if (cu && needCust() && W.resol === 'credit') { cu.balance += amount; cu.balanceLog.unshift({ date: 'hoy', text: `${kindLabel(W.kind)} ${id} (saldo a favor)`, delta: amount }); }
    returnsLog.unshift(rec);
    const d = dlg('wizDlg');
    d.innerHTML = `<div class="ok-box"><div class="tick">✓</div><h2 style="margin:0 0 4px">${kindLabel(W.kind)} ${id} registrada</h2><p class="muted">${rec.resol}${amount ? ' · ' + ars(amount) : ''}</p>
      <p class="small muted">La prenda devuelta quedó <strong>pendiente de recibir</strong>. Cuando llegue, tocá "Recibir y revisar" para devolverla al stock.</p>
      <div style="margin-top:14px"><button class="btn primary" id="wdone" style="width:100%">Listo</button></div></div>`;
    d.querySelector('#wdone').onclick = () => d.close(); W = null; render();
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.closest('#wizDlg') && W) {
      if (t.id === 'wback') { if (W.step === 1) { dlg('wizDlg').close(); W = null; } else { W.step--; W.err = ''; drawW(); } }
      else if (t.id === 'wnext') next();
      else if (t.dataset.wsale) { W.sale = allSales().find(s => s.n === t.dataset.wsale); W.sel = {}; W.cust = W.sale.cust ? String(W.sale.cust) : ''; W.err = ''; drawW(); }
      else if (t.dataset.wq) { const [i, dl] = t.dataset.wq.split(':'), l = W.sale.lines[+i]; W.sel[i] = Math.max(0, Math.min(l.q, (W.sel[i] || 0) + +dl)); drawW(); }
      else if (t.dataset.wk) { W.kind = t.dataset.wk; W.err = ''; drawW(); }
      else if (t.dataset.wres) { W.resol = t.dataset.wres; drawW(); }
      else if (t.dataset.wnewc) { window.openCustomerDialog(null, n => { if (W) { W.cust = String(n.id); W.err = ''; drawW(); } }); }
      else if (t.dataset.wadd) { const x = W.nl.find(n => n.sku === t.dataset.wadd); const v = variants.find(y => y.sku === t.dataset.wadd); if (x) { if (x.q < v.stock) x.q++; } else W.nl.push({ sku: t.dataset.wadd, q: 1 }); W.err = ''; drawW(); }
      else if (t.dataset.wnq) { const [i, dl] = t.dataset.wnq.split(':'), x = W.nl[+i], v = variants.find(y => y.sku === x.sku); x.q = Math.min(v.stock, x.q + +dl); if (x.q <= 0) W.nl.splice(+i, 1); drawW(); }
      return;
    }
    if (state.screen !== 'returns') return;
    if (t.id === 'rnew') { W = newW(); drawW(); }
    else if (t.dataset.rf) { S.f = t.dataset.rf; render(); }
    else if (t.dataset.rrecv) openReceive(t.dataset.rrecv);
    else if (t.dataset.rdet) openDetail(t.dataset.rdet);
  });
  document.addEventListener('input', e => { if (!W || !e.target.closest('#wizDlg')) return; if (e.target.id === 'wsq') { W.sq = e.target.value; wfocus = 'wsq'; drawW(); } else if (e.target.id === 'wq2') { W.q = e.target.value; wfocus = 'wq2'; drawW(); } });
  document.addEventListener('change', e => {
    if (!W || !e.target.closest('#wizDlg')) return;
    if (e.target.id === 'wreason') W.reason = e.target.value;
    else if (e.target.id === 'wpay') { W.pay = e.target.value; drawW(); }
    else if (e.target.id === 'wvia') W.via = e.target.value;
    else if (e.target.id === 'wcust') W.cust = e.target.value;
  });
})();
