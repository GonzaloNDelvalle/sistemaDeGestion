/* Pantalla Calculadora de precios (escritorio, solo dueña porque usa costos).
   Fórmula del plan: precio que paga la clienta = costo / (1 − % cargos − % margen).
   El sistema carga el precio efectivo / transferencia; el de lista (+recargo) lo pagan crédito, cuotas y Mercado Pago. */
(function () {
  const S = { mode: 'price', sku: '', cost: '', margin: 40, ref: 'cr1', disc: 0, evalPrice: '', round: 100 };
  const sur = () => SURCHARGE / 100;
  const prod = () => variants.find(v => v.sku === S.sku);
  const noSur = () => !!(prod() && prod().noSur);
  const factor = p => p.lista && !noSur() ? 1 + sur() : 1;
  const roundUp = n => S.round === 1 ? Math.round(n) : Math.ceil(n / S.round) * S.round;

  function model() {
    const cost = +S.cost || 0, ref = feePlans.find(p => p.id === S.ref);
    let ef = 0, ok = true, why = '';
    if (S.mode === 'price') {
      const f = ref.fee / 100, m = S.margin / 100, den = 1 - f - m;
      if (cost <= 0) { ok = false; why = 'Cargá el costo de reposición para calcular.'; }
      else if (den <= 0) { ok = false; why = 'Cargos + margen suman 100% o más: bajá el margen.'; }
      else ef = roundUp(cost / den / factor(ref));
    } else { ef = +S.evalPrice || 0; if (!(ef > 0)) { ok = false; why = 'Poné el precio efectivo / transferencia a evaluar.'; } if (cost <= 0) { ok = false; why = 'Cargá el costo de reposición para calcular.'; } }
    const rows = feePlans.map(p => { const paid = round(ef * factor(p)), fee = paid * p.fee / 100, net = paid - fee - cost, margin = paid ? net / paid * 100 : 0;
      const dpaid = paid * (1 - S.disc / 100), dnet = dpaid - dpaid * p.fee / 100 - cost, dmargin = dpaid ? dnet / dpaid * 100 : 0;
      return { p, paid, fee, net, margin, dmargin, dnet }; });
    const minEf = cost > 0 ? Math.max(...feePlans.map(p => cost / ((1 - p.fee / 100) * factor(p)))) : 0;
    const refRow = rows.find(r => r.p.id === S.ref);
    const dmax = refRow && refRow.paid ? Math.max(0, (1 - cost / (refRow.paid * (1 - refRow.p.fee / 100))) * 100) : 0;
    return { cost, ref, ef, ok, why, rows, minEf, dmax, refRow };
  }

  views.calc = function () {
    const M = model(), v = prod(), cur = v ? effCash(v) : 0;
    const opts = variants.map(x => `<option value="${x.sku}" ${x.sku === S.sku ? 'selected' : ''}>${x.name} · ${x.size} · ${x.color}${x.cost == null ? ' (sin costo)' : ''}</option>`).join('');
    return `
    <div class="top rv"><div><h1>Calculadora de precios</h1><p class="muted">Usa el costo de reposición. Precio = costo / (1 − cargos − margen), sobre lo que paga la clienta.</p></div>
      <div class="pills" role="group" aria-label="Modo">${[['price', 'Calcular el precio'], ['eval', 'Evaluar un precio']].map(([k, l]) => `<button class="pill ${S.mode === k ? 'on' : ''}" data-cmode="${k}">${l}</button>`).join('')}</div></div>
    <div class="calc-grid">
      <section class="glass panel rv" aria-label="Datos"><h2>Datos</h2>
        <div style="display:grid;gap:12px">
          <label>Producto del catálogo (opcional)<select id="ksku"><option value="">Cargar a mano</option>${opts}</select></label>
          <label>Costo de reposición ($)<input id="kcost" type="text" inputmode="decimal" min="0" value="${S.cost}" placeholder="Lo que costaría reponer una unidad"></label>
          ${v && v.cost == null ? `<p class="small" style="margin:0"><span class="tag warn">Sin costo cargado</span> Podés ingresarlo acá y guardarlo en el producto.</p>` : ''}
          ${S.mode === 'price' ? `
            <label>Margen que querés (%) <b class="num" style="color:var(--ink)">${S.margin}%</b><input id="kmargin" type="range" min="5" max="80" step="1" value="${S.margin}"></label>
            <label>Cuando la clienta paga con<select id="kref">${feePlans.map(p => `<option value="${p.id}" ${p.id === S.ref ? 'selected' : ''}>${p.label} (cargo ${p.fee}%)</option>`).join('')}</select></label>
            <label>Redondear el precio hacia arriba<select id="kround"><option value="1" ${S.round === 1 ? 'selected' : ''}>Al peso</option><option value="100" ${S.round === 100 ? 'selected' : ''}>A $100</option><option value="500" ${S.round === 500 ? 'selected' : ''}>A $500</option></select></label>`
          : `<label>Precio efectivo / transferencia a evaluar ($)<input id="keval" type="text" inputmode="decimal" min="0" value="${S.evalPrice}" placeholder="${cur || 'Ej.: 35000'}"></label>
             ${cur ? `<button class="btn sm" id="kcur">Usar el precio actual (${ars(cur)})</button>` : ''}`}
          <label>Descuento que pensás ofrecer (%)<input id="kdisc" type="text" inputmode="decimal" min="0" max="90" value="${S.disc}"></label>
        </div>
      </section>

      <div style="display:grid;gap:16px">
        <section class="glass brand panel rv" aria-label="Resultado">
          ${M.ok ? `<div class="eyebrow">${S.mode === 'price' ? 'Precio efectivo / transferencia a cargar' : 'Precio evaluado'}</div>
            <div class="big num" style="margin:6px 0">${ars(M.ef)}</div>
            <div class="small" style="opacity:.9">Lista (+${SURCHARGE}%): <strong class="num">${ars(round(M.ef * (noSur() ? 1 : 1 + sur())))}</strong>${noSur() ? ' · producto sin recargo' : ''} &nbsp;·&nbsp; Mínimo sin pérdida (peor medio): <strong class="num">${ars(roundUp(M.minEf))}</strong></div>
            ${S.disc > 0 ? `<div class="small" style="opacity:.9;margin-top:6px">Con ${S.disc}% de descuento en ${M.ref.label.toLowerCase()}: te queda ${M.refRow.dmargin.toFixed(1)}% de margen. Descuento máximo sin perder: <strong>${M.dmax.toFixed(1)}%</strong>.</div>` : `<div class="small" style="opacity:.9;margin-top:6px">Descuento máximo en ${M.ref.label.toLowerCase()} sin perder plata: <strong>${M.dmax.toFixed(1)}%</strong>.</div>`}
            ${v ? `<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">${v.cost == null || +S.cost !== v.cost ? '<button class="btn light sm" id="ksavecost">Guardar como costo del producto</button>' : ''}${S.mode === 'price' && M.ef !== effCash(v) ? `<button class="btn light sm" id="kuse">Usar como precio del producto (hoy ${ars(effCash(v))})</button>` : ''}</div>` : ''}`
          : `<div class="eyebrow">Resultado</div><p style="margin:10px 0 0">${M.why}</p>`}
        </section>
        <section class="glass panel rv" aria-label="Cómo paga la clienta"><h2>Qué te queda según cómo pague</h2>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Medio</th><th class="r">Paga</th><th class="r">Cargo</th><th class="r">Te queda</th><th class="r">Margen</th>${S.disc > 0 ? `<th class="r">Con ${S.disc}% desc.</th>` : ''}<th></th></tr></thead><tbody>
          ${M.ok ? M.rows.map(r => { const m = S.disc > 0 ? r.dmargin : r.margin, t = m < 0 ? ['Pierde', 'bad'] : m < LOW_MARGIN ? ['Margen bajo', 'warn'] : ['OK', 'ok'];
            return `<tr><td>${r.p.label}${r.p.id === S.ref && S.mode === 'price' ? ' <span class="tag">referencia</span>' : ''}</td><td class="r">${ars(r.paid)}</td><td class="r muted">${r.p.fee}% · ${ars(r.fee)}</td><td class="r">${ars(r.net)}</td><td class="r"><strong>${r.margin.toFixed(1)}%</strong></td>${S.disc > 0 ? `<td class="r"><strong>${r.dmargin.toFixed(1)}%</strong></td>` : ''}<td><span class="tag ${t[1]}">${t[0]}</span></td></tr>`; }).join('')
            : '<tr><td colspan="7" class="muted" style="text-align:center;padding:24px">Completá los datos para ver la comparación.</td></tr>'}
          </tbody></table></div>
          <p class="muted small" style="margin:10px 0 0">Débito: paga el precio efectivo / transferencia y el local absorbe la comisión. Crédito, cuotas y Mercado Pago pagan lista. Margen bajo: menos de ${LOW_MARGIN}% (se configura en Ajustes).</p>
        </section>
      </div>
    </div>`;
  };

  document.addEventListener('click', e => {
    if (state.screen !== 'calc') return;
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.cmode) { S.mode = t.dataset.cmode; render(); }
    else if (t.id === 'kcur') { S.evalPrice = String(effCash(prod())); render(); }
    else if (t.id === 'ksavecost') { const v = prod(); variants.filter(x => x.name === v.name).forEach(x => { x.cost = +S.cost; }); toast('Costo guardado en ' + v.name); render(); }
    else if (t.id === 'kuse') { const v = prod(), m = M2(); variants.filter(x => x.name === v.name).forEach(x => { x.cash = m.ef; meta[v.name].disc = 0; }); toast('Precio actualizado' + (meta[v.name].web === 'published' ? ' y enviado a la web' : '')); render(); }
  });
  const M2 = () => model();
  document.addEventListener('input', e => {
    if (state.screen !== 'calc') return; const id = e.target.id;
    if (id === 'kcost') S.cost = e.target.value; else if (id === 'kmargin') S.margin = +e.target.value; else if (id === 'keval') S.evalPrice = e.target.value; else if (id === 'kdisc') S.disc = Math.min(90, Math.max(0, +e.target.value || 0)); else return;
    keep(id); render();
  });
  document.addEventListener('change', e => {
    if (state.screen !== 'calc') return; const id = e.target.id;
    if (id === 'ksku') { S.sku = e.target.value; const v = prod(); S.cost = v && (v.repo ?? v.cost) != null ? String(v.repo ?? v.cost) : ''; if (v && S.mode === 'eval') S.evalPrice = String(effCash(v)); render(); }
    else if (id === 'kref') { S.ref = e.target.value; render(); } else if (id === 'kround') { S.round = +e.target.value; render(); }
  });
})();
