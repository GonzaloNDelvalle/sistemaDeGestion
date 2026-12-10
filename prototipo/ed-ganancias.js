/* Pantalla Ganancias (escritorio, solo dueña).
   Regla del plan: siempre se muestra el TOTAL VENDIDO; la ganancia solo cuenta las ventas con costo cargado
   y se muestra qué % de lo vendido está cubierto. Ganancia de una venta = precio − costo − comisión. */
(function () {
  const S = { p: 'month', dim: 'ch' };
  const periods = { day: [1, 'Hoy', 'ayer'], week: [7, '7 días', '7 días anteriores'], month: [30, '30 días', '30 días anteriores'], q: [90, '90 días', '90 días anteriores'] };
  const dims = { ch: ['Canal', r => r.ch], medio: ['Medio de pago', r => r.medio], product: ['Producto', r => r.product], cat: ['Categoría', r => r.cat] };
  const inRange = (rows, from, to) => rows.filter(r => r.d >= addDays(TODAY, -to) && r.d <= addDays(TODAY, -from));
  const agg = rows => rows.reduce((a, r) => { a.rev += r.rev; a.fee += r.fee; a.units += r.units; if (r.cost != null) { a.cov += r.rev; a.profit += r.rev - r.cost - r.fee; } return a; }, { rev: 0, fee: 0, units: 0, cov: 0, profit: 0 });
  const pct = (a, b) => b ? Math.round((a / b - 1) * 100) : 0;
  const dlt = v => `<span class="tag ${v >= 0 ? 'ok' : 'bad'}">${v >= 0 ? '▲' : '▼'} ${Math.abs(v)}%</span>`;
  const group = (rows, key) => { const m = {}; rows.forEach(r => { (m[key(r)] = m[key(r)] || []).push(r); }); return Object.entries(m).map(([name, rs]) => ({ name, ...agg(rs) })).sort((a, b) => b.rev - a.rev); };

  function buckets(n) {
    const all = allRows(), out = [];
    if (n === 90) { for (let i = 12; i >= 0; i--) { const rs = inRange(all, i * 7, i * 7 + 6), d0 = addDays(TODAY, -(i * 7 + 6)); out.push({ l: d0.getDate() + '/' + (d0.getMonth() + 1), ...agg(rs), cur: i === 0 }); } }
    else { const days = n === 30 ? 30 : 7; for (let i = days - 1; i >= 0; i--) { const d = addDays(TODAY, -i); out.push({ l: d.getDate() + '/' + (d.getMonth() + 1), ...agg(inRange(all, i, i)), cur: i === 0 }); } }
    return out;
  }

  views.profit = function () {
    const [n, label, prevLabel] = periods[S.p], all = allRows();
    const cur = inRange(all, 0, n - 1), prev = inRange(all, n, 2 * n - 1), A = agg(cur), P = agg(prev);
    const cover = A.rev ? Math.round(A.cov / A.rev * 100) : 0, margin = A.cov ? A.profit / A.cov * 100 : 0;
    const bk = buckets(n === 1 ? 7 : n), mx = Math.max(...bk.map(b => b.rev), 1);
    const noCost = group(cur.filter(r => r.cost == null), r => r.product), noCostRev = noCost.reduce((a, x) => a + x.rev, 0);
    const lowM = group(cur.filter(r => r.cost != null), r => r.product).filter(x => x.cov && x.profit / x.cov * 100 < LOW_MARGIN);
    const rows = group(cur, dims[S.dim][1]);
    return `
    <div class="top rv"><div><h1>Ganancias</h1><p class="muted">Siempre ves el total vendido. La ganancia solo cuenta las ventas con costo cargado.</p></div>
      <div class="pills" role="group" aria-label="Período">${Object.entries(periods).map(([k, v]) => `<button class="pill ${S.p === k ? 'on' : ''}" data-gp="${k}">${v[1]}</button>`).join('')}</div></div>
    <div class="kpis4">
      <section class="tile glass rv"><div class="eyebrow">Total vendido</div><div class="mid num">${ars(A.rev)}</div><div class="small muted">${dlt(pct(A.rev, P.rev))} vs. ${prevLabel}</div></section>
      <section class="tile glass rv"><div class="eyebrow">Ganancia (con costo)</div><div class="mid num">${ars(A.profit)}</div><div class="small muted">${P.profit ? dlt(pct(A.profit, P.profit)) + ' vs. ' + prevLabel : 'Cubre el ' + cover + '% de lo vendido'}</div></section>
      <section class="tile glass rv"><div class="eyebrow">Margen sobre lo que tiene costo</div><div class="mid num" style="color:${margin < LOW_MARGIN ? 'var(--warn)' : 'var(--ok)'}">${margin.toFixed(1)}%</div><div class="small muted">Cobertura de costos: <strong>${cover}%</strong></div></section>
      <section class="tile glass rv"><div class="eyebrow">Comisiones pagadas</div><div class="mid num">${ars(A.fee)}</div><div class="small muted">${A.rev ? (A.fee / A.rev * 100).toFixed(1) : 0}% de lo vendido</div></section>
    </div>
    <div class="gan-top">
      <section class="glass panel rv" aria-label="Ventas y ganancia"><h2>${n === 1 ? 'Últimos 7 días (hoy resaltado)' : n === 90 ? 'Por semana' : 'Por día'}</h2>
        <div class="gbars" role="img" aria-label="Ventas y ganancia por período">${bk.map((b, i) => `<div class="gb ${b.cur ? 'cur' : ''}" title="${b.l}: vendido ${ars(b.rev)} · ganancia ${ars(b.profit)}"><i style="height:${b.rev / mx * 100}%;--i:${i}"><b style="height:${b.rev ? Math.max(0, b.profit) / b.rev * 100 : 0}%"></b></i></div>`).join('')}</div>
        <div class="glab"><span>${bk[0].l}</span><span>${bk[Math.floor(bk.length / 2)].l}</span><span>${bk[bk.length - 1].l}</span></div>
        <div class="small muted" style="margin-top:10px"><span class="sw" style="background:rgba(61,33,5,.25)"></span>Vendido &nbsp; <span class="sw" style="background:var(--brand-2)"></span>Ganancia (de lo que tiene costo)</div>
      </section>
      <div style="display:grid;gap:16px;align-content:start">
        <section class="glass panel rv" aria-label="Sin costo"><h2>Sin costo cargado</h2>
          ${noCost.length ? `<p class="small" style="margin:0 0 6px"><strong>${ars(noCostRev)}</strong> (${A.rev ? Math.round(noCostRev / A.rev * 100) : 0}% de lo vendido) no suma a la ganancia.</p>
            <ul class="rows" style="margin:0">${noCost.slice(0, 3).map(x => `<li><span>${x.name}</span><span class="num small">${ars(x.rev)}</span></li>`).join('')}</ul>
            <div style="margin-top:10px;display:flex;gap:8px"><button class="btn sm" data-go="calc">Cargar costos</button><button class="btn sm" data-go="stock">Ver stock</button></div>`
          : '<p class="muted small" style="margin:0">Todo lo vendido tiene costo cargado.</p>'}</section>
        <section class="glass panel rv" aria-label="Margen bajo"><h2>Margen bajo (&lt; ${LOW_MARGIN}%)</h2>
          ${lowM.length ? `<ul class="rows" style="margin:0">${lowM.map(x => `<li><span>${x.name}</span><span class="tag warn">${(x.profit / x.cov * 100).toFixed(1)}%</span></li>`).join('')}</ul>` : '<p class="muted small" style="margin:0">Ningún producto con costo está por debajo del mínimo.</p>'}</section>
      </div>
    </div>
    <section class="glass panel rv"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px"><h2 style="margin:0">Detalle por</h2>
      <div class="pills" role="group" aria-label="Agrupar por">${Object.entries(dims).map(([k, v]) => `<button class="pill ${S.dim === k ? 'on' : ''}" data-gd="${k}">${v[0]}</button>`).join('')}</div></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>${dims[S.dim][0]}</th><th class="r">Vendido</th><th style="width:22%">% del total</th><th class="r">Ganancia</th><th class="r">Margen</th><th class="r">Con costo</th></tr></thead><tbody>
      ${rows.map(x => { const m = x.cov ? x.profit / x.cov * 100 : null, c = x.rev ? Math.round(x.cov / x.rev * 100) : 0;
        return `<tr><td><strong>${x.name}</strong><br><span class="muted small">${x.units} u.</span></td><td class="r">${ars(x.rev)}</td><td><div class="bar-p" style="margin:0"><i style="width:${A.rev ? x.rev / A.rev * 100 : 0}%"></i></div><span class="muted small">${A.rev ? (x.rev / A.rev * 100).toFixed(0) : 0}%</span></td>
          <td class="r">${x.cov ? ars(x.profit) : '<span class="tag">Sin costo</span>'}</td><td class="r">${m == null ? '—' : `<span class="tag ${m < 0 ? 'bad' : m < LOW_MARGIN ? 'warn' : 'ok'}">${m.toFixed(1)}%</span>`}</td><td class="r">${c}%</td></tr>`; }).join('')
        || '<tr><td colspan="6" class="muted" style="text-align:center;padding:24px">No hay ventas en este período.</td></tr>'}
      </tbody></table></div>
      <p class="muted small" style="margin:10px 0 0">Ganancia = precio − costo − comisión, solo de las ventas con costo. Los costos se cargan en la Calculadora o al comprar mercadería.</p>
    </section>`;
  };

  document.addEventListener('click', e => {
    if (state.screen !== 'profit') return;
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.gp) { S.p = t.dataset.gp; render(); } else if (t.dataset.gd) { S.dim = t.dataset.gd; render(); }
  });
})();
