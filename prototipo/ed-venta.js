/* Pantalla Venta (escritorio): local e Instagram, varios medios de pago, descuento con motivo, clienta y saldo a favor. */
(function () {
  const S = { ch: 'Local', cust: '', q: '', cat: 'Todas', cart: [], disc: 0, reason: '', note: '', pays: [{ m: 'cash', part: '' }], busy: false, err: '' };
  const reasons = ['Promoción', 'Clienta frecuente', 'Prenda con detalle', 'Precio acordado', 'Otro'];
  const cats = ['Todas', ...new Set(variants.map(v => v.cat))];
  const meth = id => payMethods.find(m => m.id === id);
  const custOf = () => customers.find(c => String(c.id) === S.cust);
  const availMethods = () => payMethods.filter(m => !(m.localOnly && S.ch !== 'Local') && !(m.needsCustomer && !(custOf() && custOf().balance > 0)));

  function calc() {
    const base = S.cart.reduce((a, l) => a + effCash(l.v) * l.q, 0);
    const surBase = S.cart.reduce((a, l) => a + (l.v.noSur ? 0 : effCash(l.v) * l.q), 0);
    const ratio = base > 0 ? surBase / base : 0;
    const T = round(base - base * S.disc / 100);
    const explicit = S.pays.reduce((a, p, i) => a + (p.part !== '' ? +p.part : 0), 0);
    const rows = S.pays.map((p, i) => {
      const m = meth(p.m), last = i === S.pays.length - 1;
      const part = p.part !== '' ? +p.part : (last ? Math.max(0, T - explicit) : 0);
      const charged = m.lista ? part * (1 + SURCHARGE / 100 * ratio) : part;
      return { p, m, part, charged, resto: p.part === '' && last };
    });
    const sumParts = rows.reduce((a, r) => a + r.part, 0);
    const charge = round(rows.reduce((a, r) => a + r.charged, 0));
    const fee = rows.reduce((a, r) => a + r.charged * r.m.fee / 100, 0);
    const balUsed = rows.filter(r => r.m.id === 'balance').reduce((a, r) => a + r.part, 0);
    return { base, T, rows, sumParts, charge, fee, balUsed, disc: base * S.disc / 100, ratio };
  }
  function problem(c) {
    if (!S.cart.length) return 'Agregá al menos un producto.';
    if (S.disc > 0 && !S.reason) return 'El descuento necesita un motivo.';
    if (Math.abs(c.sumParts - c.T) > 0.5) return c.sumParts > c.T ? 'Los medios de pago superan el total.' : 'Falta cubrir parte del total.';
    if (custOf() && c.balUsed > custOf().balance) return 'El saldo a favor no alcanza.';
    return '';
  }

  views.sale = function () {
    const c = calc(), cu = custOf(), pr = problem(c);
    const hits = variants.filter(v => (S.cat === 'Todas' || v.cat === S.cat) && (S.q === '' || (v.name + ' ' + v.sku + ' ' + v.color + ' ' + v.size).toLowerCase().includes(S.q.toLowerCase())));
    const inCart = sku => (S.cart.find(l => l.v.sku === sku) || { q: 0 }).q;
    return `
    <div class="top rv"><div><h1>Venta</h1><p class="muted">Se arma a precio efectivo / transferencia; el recargo de lista (+${SURCHARGE}%) se aplica según el medio de pago</p></div>
      <div class="pills" role="group" aria-label="Canal">${['Local', 'Instagram'].map(x => `<button class="pill ${S.ch === x ? 'on' : ''}" data-sch="${x}">${x}</button>`).join('')}</div></div>
    ${S.ch === 'Instagram' ? '<div class="glass rv" style="padding:12px 16px;margin-bottom:16px;font-size:14px">Instagram funciona como el local: al confirmar se pide la unidad a la web y recién ahí se cierra la venta.</div>' : ''}
    <div class="sale-grid">
      <section class="glass panel rv" aria-label="Productos">
        <h2>Productos</h2>
        <input id="vq" placeholder="Buscar por nombre, SKU, color o talle" value="${S.q}" autocomplete="off" aria-label="Buscar producto">
        <div class="pills" style="margin:12px 0">${cats.map(x => `<button class="pill ${S.cat === x ? 'on' : ''}" data-scat="${x}">${x}</button>`).join('')}</div>
        <div>${hits.map(v => { const free = v.stock - inCart(v.sku); const [t, cl] = stockStatus(v);
          return `<button class="hit" data-add="${v.sku}" ${free <= 0 ? 'disabled' : ''}><span><span class="sw" style="background:${v.hex}"></span><strong>${v.name}</strong> · ${v.size} · ${v.color}<br><span class="muted small">${v.sku} · ${free <= 0 ? 'sin stock disponible' : 'quedan ' + free}</span></span><span style="text-align:right"><strong class="num">${ars(effCash(v))}</strong>${v.noSur ? '<br><span class="tag">Sin recargo</span>' : ''}${v.stock > 0 && v.stock <= v.min ? '<br><span class="tag warn">Poco stock</span>' : ''}</span></button>`; }).join('') || '<p class="muted">Sin resultados.</p>'}</div>
      </section>

      <section class="glass panel rv" aria-label="Venta actual">
        <h2>Venta actual</h2>
        <div class="field-row" style="margin-bottom:12px">
          <label>Clienta (opcional)<select id="vcust"><option value="">Sin clienta</option>${customers.map(x => `<option value="${x.id}" ${String(x.id) === S.cust ? 'selected' : ''}>${x.name}${x.balance ? ' · saldo ' + ars(x.balance) : ''}</option>`).join('')}</select></label>
        </div>
        ${S.cart.length ? S.cart.map(l => `<div class="cartline"><div>${l.v.name}<br><span class="muted small"><span class="sw" style="background:${l.v.hex}"></span>${l.v.size} · ${l.v.color}</span></div>
          <div class="qty"><button class="btn sm" data-q="${l.v.sku}:-1" aria-label="Menos">−</button>${l.q}<button class="btn sm" data-q="${l.v.sku}:1" aria-label="Más">+</button></div>
          <div class="num" style="text-align:right">${ars(effCash(l.v) * l.q)}</div><button class="x" data-q="${l.v.sku}:-99" aria-label="Quitar">×</button></div>`).join('')
          : '<p class="muted">Tocá un producto de la lista para agregarlo.</p>'}

        <div class="field-row" style="margin:14px 0">
          <label>Descuento %<input id="vdisc" type="text" inputmode="decimal" min="0" max="100" value="${S.disc}"></label>
          <label>Motivo ${S.disc > 0 ? '(obligatorio)' : ''}<select id="vreason"><option value="">—</option>${reasons.map(r => `<option ${r === S.reason ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        </div>

        <div class="eyebrow" style="margin:6px 0 8px">Cobro</div>
        ${c.rows.map((r, i) => `<div class="paybox">
          <label>Medio<select data-pm="${i}">${availMethods().map(m => `<option value="${m.id}" ${m.id === r.p.m ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
          <label>Parte (a precio efectivo)<input data-pp="${i}" id="pp${i}" type="text" inputmode="decimal" min="0" placeholder="${r.resto ? 'El resto: ' + round(r.part) : '0'}" value="${r.p.part}"></label>
          ${S.pays.length > 1 ? `<button class="x" data-prm="${i}" aria-label="Quitar medio">×</button>` : '<span></span>'}
          <div class="cobra">Cobra <strong class="num">${ars(r.charged)}</strong>${r.m.lista && r.charged > r.part ? ` · incluye recargo de lista` : ''}${r.m.id === 'debit' ? ' · el local absorbe la comisión' : ''}</div></div>`).join('')}
        <button class="btn sm" id="addpay">+ Agregar otro medio</button>

        <div style="margin-top:16px">
          <div class="totline"><span class="muted">Subtotal a precio efectivo</span><span class="num">${ars(c.base)}</span></div>
          ${S.disc > 0 ? `<div class="totline"><span class="muted">Descuento ${S.disc}%</span><span class="num">− ${ars(c.disc)}</span></div>` : ''}
          <div class="totline owner-only"><span class="muted small">Comisión estimada de los medios</span><span class="num small">${ars(c.fee)}</span></div>
          <div class="totline big2"><span>Total a cobrar</span><span class="num">${ars(c.charge)}</span></div>
        </div>
        <label style="margin-top:12px">Nota (opcional)<input id="vnote" value="${S.note}" placeholder="Ej.: retira mañana"></label>
        ${S.err || pr ? `<p class="err" role="alert" style="margin:10px 0 0">${S.err || pr}</p>` : ''}
        <button class="btn primary" id="vconfirm" style="width:100%;margin-top:14px;padding:14px;font-size:16px" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Confirmando con la web…' : 'Confirmar venta'}</button>
      </section>
    </div>`;
  };

  function finish() {
    const c = calc(), cu = custOf();
    c.rows.forEach(r => { }); S.cart.forEach(l => { l.v.stock -= l.q; if (l.v.sync) l.v.web = l.v.stock; });
    const key = S.ch === 'Local' ? 'L' : 'IG', num = key + '-' + String(nextNum[key]++).padStart(4, '0');
    S.cart.forEach(l => movements.push({ sku: l.v.sku, type: 'VENTA', delta: -l.q, after: l.v.stock, user: document.body.classList.contains('seller') ? 'Vendedora' : 'Lu', date: 'hoy ' + new Date().toTimeString().slice(0, 5), ref: num }));
    if (cu) {
      cu.purchases.unshift({ n: num, date: 'hoy', total: c.charge, items: S.cart.map(l => l.q + '× ' + l.v.name + ' ' + l.v.size).join(', ') });
      if (c.balUsed > 0) { cu.balance -= c.balUsed; cu.balanceLog.unshift({ date: 'hoy', text: 'Usado en la venta ' + num, delta: -c.balUsed }); }
    }
    sales.unshift({ n: num, ch: S.ch, t: new Date().toTimeString().slice(0, 5), total: c.charge, pay: c.rows.map(r => r.m.label).join(' + '), cust: cu ? cu.id : null,
      lines: S.cart.map(l => ({ sku: l.v.sku, name: l.v.name, size: l.v.size, color: l.v.color, q: l.q, paid: round(c.charge * (effCash(l.v) * l.q) / c.base) })) });
    const dlg = document.getElementById('saleDlg') || Object.assign(document.body.appendChild(document.createElement('dialog')), { id: 'saleDlg', className: 'glass-dlg' });
    dlg.innerHTML = `<div class="ok-box"><div class="tick">✓</div><h2 style="margin:0 0 4px">Venta ${num} registrada</h2>
      <p class="muted" style="margin:0 0 14px">${S.ch}${cu ? ' · ' + cu.name : ''} · ${c.rows.map(r => r.m.label).join(' + ')}</p>
      <div class="mid num" style="margin-bottom:6px">${ars(c.charge)}</div>
      <p class="muted small">${S.cart.length ? S.cart.map(l => l.q + '× ' + l.v.name + ' ' + l.v.size).join(', ') : ''}</p>
      ${S.ch === 'Instagram' ? '<p class="small"><span class="tag ok">Confirmada con la web</span></p>' : ''}
      <p class="small muted">El stock se descontó y se registró el movimiento.</p>
      <div style="display:flex;gap:10px;margin-top:16px"><button class="btn" style="flex:1" data-go="home" id="saleHome">Ir al Inicio</button><button class="btn primary" style="flex:1" id="saleNew">Nueva venta</button></div></div>`;
    S.cart = []; S.disc = 0; S.reason = ''; S.note = ''; S.pays = [{ m: 'cash', part: '' }]; S.busy = false; S.err = '';
    render(); dlg.showModal();
    dlg.querySelector('#saleNew').onclick = () => dlg.close();
    dlg.querySelector('#saleHome').onclick = () => { dlg.close(); };
  }

  function sync() { // ajusta medios si ya no están disponibles (cambio de canal o clienta)
    const ok = availMethods().map(m => m.id);
    S.pays.forEach(p => { if (!ok.includes(p.m)) p.m = 'cash'; });
  }

  document.addEventListener('click', e => {
    if (state.screen !== 'sale') return;
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.sch) { S.ch = t.dataset.sch; sync(); S.err = ''; render(); }
    else if (t.dataset.scat) { S.cat = t.dataset.scat; render(); }
    else if (t.dataset.add) { const v = variants.find(x => x.sku === t.dataset.add), l = S.cart.find(x => x.v === v); if (l) l.q++; else S.cart.push({ v, q: 1 }); S.err = ''; render(); }
    else if (t.dataset.q) { const [sku, d] = t.dataset.q.split(':'), l = S.cart.find(x => x.v.sku === sku); l.q += +d; if (l.q > l.v.stock) { l.q = l.v.stock; toast('No hay más stock de esa variante'); } if (l.q <= 0) S.cart = S.cart.filter(x => x !== l); render(); }
    else if (t.id === 'addpay') { S.pays.forEach((p, i) => { if (p.part === '' && i === S.pays.length - 1) p.part = String(round(calc().rows[i].part)); }); S.pays.push({ m: 'transf', part: '' }); render(); }
    else if (t.dataset.prm) { S.pays.splice(+t.dataset.prm, 1); S.pays[S.pays.length - 1].part = ''; render(); }
    else if (t.id === 'vconfirm') {
      const pr = problem(calc()); if (pr) { S.err = pr; render(); return; }
      S.err = ''; S.busy = true; render(); setTimeout(finish, S.ch === 'Instagram' ? 1200 : 150);
    }
  });
  document.addEventListener('input', e => {
    if (state.screen !== 'sale') return;
    const id = e.target.id;
    if (id === 'vq') { S.q = e.target.value; keep(id); render(); }
    else if (id === 'vdisc') { S.disc = Math.min(100, Math.max(0, +e.target.value || 0)); S.err = ''; keep(id); render(); }
    else if (id === 'vnote') { S.note = e.target.value; }
    else if (e.target.dataset.pp !== undefined) { S.pays[+e.target.dataset.pp].part = e.target.value; S.err = ''; keep(id); render(); }
  });
  document.addEventListener('change', e => {
    if (state.screen !== 'sale') return;
    if (e.target.id === 'vcust') { S.cust = e.target.value; sync(); render(); }
    else if (e.target.id === 'vreason') { S.reason = e.target.value; S.err = ''; render(); }
    else if (e.target.dataset.pm !== undefined) { S.pays[+e.target.dataset.pm].m = e.target.value; render(); }
  });
  window.saleSetCustomer = id => { S.cust = String(id); sync(); };
})();
