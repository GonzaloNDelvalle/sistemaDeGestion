/* Datos INVENTADOS para el prototipo (no son datos reales de ninguna clienta). */
let SURCHARGE = 19.5; // recargo de lista sobre ef/transf, configurable en Ajustes
const round = n => Math.round(n);
const ars = n => '$ ' + round(n).toLocaleString('es-AR');
const listPrice = (cash, noSur) => noSur ? cash : round(cash * (1 + SURCHARGE / 100));

const variants = [
  { sku: 'REM-BAS-S-NEG', name: 'Remera básica', size: 'S', color: 'Negro', hex: '#1a1a1a', cash: 18000, stock: 6, min: 2, cost: 9000 },
  { sku: 'REM-BAS-M-NEG', name: 'Remera básica', size: 'M', color: 'Negro', hex: '#1a1a1a', cash: 18000, stock: 1, min: 2, cost: 9000 },
  { sku: 'REM-BAS-M-CRU', name: 'Remera básica', size: 'M', color: 'Crudo', hex: '#eadfc8', cash: 18000, stock: 4, min: 2, cost: 9000 },
  { sku: 'JEA-MOM-38-AZU', name: 'Jean mom', size: '38', color: 'Azul', hex: '#4a6fa5', cash: 52000, stock: 3, min: 1, cost: null },
  { sku: 'JEA-MOM-40-AZU', name: 'Jean mom', size: '40', color: 'Azul', hex: '#4a6fa5', cash: 52000, stock: 0, min: 1, cost: null },
  { sku: 'CAM-LIN-M-BUT', name: 'Camisa de lino', size: 'M', color: 'Butter', hex: '#f2dc8a', cash: 41000, stock: 5, min: 2, cost: 20500 },
  { sku: 'VES-FLO-U-ROS', name: 'Vestido floral', size: 'U', color: 'Rosa', hex: '#e8a3b5', cash: 65000, stock: 2, min: 1, cost: 31000 },
  { sku: 'SAL-CAM-U-VER', name: 'Campera (Sale)', size: 'U', color: 'Verde', hex: '#5f6342', cash: 30000, stock: 1, min: 0, cost: null, noSur: true },
];
const sales = [
  { n: 'L-0148', ch: 'Local', t: '16:20', total: 70000, pay: 'Efectivo' },
  { n: 'IG-0031', ch: 'Instagram', t: '14:05', total: 52000, pay: 'Transferencia' },
  { n: 'L-0147', ch: 'Local', t: '12:40', total: 21510, pay: 'Crédito' },
  { n: 'W-0092', ch: 'Web', t: '10:15', total: 49000, pay: 'Mercado Pago' },
];
// Ventas acumuladas por franja (para el gráfico del Inicio)
const hourly = [0, 0, 0, 49000, 49000, 70510, 70510, 122510, 192510, 192510];
const hourlyLabels = ['9', '10', '11', '12', '13', '14', '15', '16', '17', '18'];
const channels = [
  { name: 'Local', value: 91510, color: 'var(--brand)' },
  { name: 'Instagram', value: 52000, color: 'var(--brand-2)' },
  { name: 'Web', value: 49000, color: 'var(--olive)' },
];
const topProducts = [
  { name: 'Remera básica', units: 9, total: 162000 },
  { name: 'Jean mom', units: 3, total: 156000 },
  { name: 'Vestido floral', units: 2, total: 130000 },
];
const stockStatus = v => v.stock <= 0 ? ['Agotado', 'bad'] : v.stock <= v.min ? ['Stock bajo', 'warn'] : ['OK', 'ok'];
const toast = m => { const t = document.querySelector('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2200); };

/* ===== Ampliación (paso 2): clientas, categorías, movimientos de stock ===== */
const catOf = { 'Remera básica': 'Remeras', 'Jean mom': 'Jeans', 'Camisa de lino': 'Camisas', 'Vestido floral': 'Vestidos', 'Campera (Sale)': 'Sale' };
variants.forEach(v => { v.cat = catOf[v.name]; v.sync = v.cat !== 'Sale'; v.web = v.stock; });
variants.find(v => v.sku === 'REM-BAS-M-NEG').web = 2; // diferencia de ejemplo con la web

const customers = [
  { id: 1, name: 'Sofía M.', ig: '@sofi.m', phone: '11 5555-0101', balance: 18000 },
  { id: 2, name: 'Camila R.', ig: '@cami.r', phone: '11 5555-0102', balance: 0 },
  { id: 3, name: 'Valentina G.', ig: '@valen.g', phone: '11 5555-0103', balance: 0 },
  { id: 4, name: 'Julieta P.', ig: '@juli.p', phone: '11 5555-0104', balance: 5000 },
];
const payMethods = [
  { id: 'cash', label: 'Efectivo', lista: false, fee: 0 },
  { id: 'transf', label: 'Transferencia', lista: false, fee: 0, },
  { id: 'debit', label: 'Débito (solo local)', lista: false, fee: 1.5, localOnly: true },
  { id: 'credit', label: 'Crédito', lista: true, fee: 6 },
  { id: 'mp', label: 'Mercado Pago', lista: true, fee: 5 },
  { id: 'balance', label: 'Saldo a favor', lista: false, fee: 0, needsCustomer: true },
];
const movements = [];
variants.forEach(v => {
  movements.push({ sku: v.sku, type: 'COMPRA', delta: v.stock + 3, after: v.stock + 3, user: 'Lu', date: '02/12 10:15', ref: 'Compra #12' });
  movements.push({ sku: v.sku, type: 'VENTA', delta: -3, after: v.stock, user: 'Vendedora', date: '07/12 16:40', ref: 'L-0140' });
});
movements.push({ sku: 'REM-BAS-M-NEG', type: 'AJUSTE', delta: -1, after: 1, user: 'Lu', date: '08/12 09:05', ref: 'Conteo: faltaba una' });
const nextNum = { L: 149, IG: 32 };

/* Animación de aparición al hacer scroll (compartida con el móvil) */
function revealInit(root) {
  const els = (root || document).querySelectorAll('.rv');
  if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
  const io = new IntersectionObserver(entries => {
    let i = 0;
    entries.filter(e => e.isIntersecting).forEach(e => { e.target.style.setProperty('--d', (i++ * 70) + 'ms'); e.target.classList.add('in'); io.unobserve(e.target); });
  }, { threshold: .12, rootMargin: '0px 0px -30px 0px' });
  els.forEach(e => io.observe(e));
}

/* ===== Gráfico del Inicio: hoy / semanas / meses (datos inventados) ===== */
const charts = {
  day: { title: 'Vendido hoy', total: 192510, delta: 12, cmp: 'vs. ayer a esta hora', labels: hourlyLabels, today: hourly,
    prev: [0, 0, 15000, 15000, 48000, 48000, 90000, 120000, 171880, 171880] },
  week: { title: 'Esta semana', total: 842000, delta: 14, cmp: 'vs. semana anterior (mismo tramo)',
    labels: ['27/10', '3/11', '10/11', '17/11', '24/11', '1/12'], values: [610000, 702000, 655000, 788000, 735000, 842000] },
  month: { title: 'Este mes', total: 1980000, delta: 8, cmp: 'vs. mismo tramo de noviembre',
    labels: ['Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'], values: [2410000, 2690000, 2550000, 3120000, 3380000, 1980000] },
};
const compact = v => v >= 1e6 ? (v / 1e6).toFixed(2).replace('.', ',') + ' M' : Math.round(v / 1000) + ' mil';

/* ===== Catálogo: datos por producto, colores, talles y regla de SKU ===== */
const meta = {};
variants.forEach(v => { if (!meta[v.name]) meta[v.name] = { disc: 0, supplier: '', web: v.sync ? 'published' : 'none', notes: '' }; });
Object.assign(meta['Remera básica'], { supplier: 'Textil Norte' });
Object.assign(meta['Jean mom'], { supplier: 'Denim Sur', disc: 10, notes: 'Calce amplio; sugerir un talle menos.' });
Object.assign(meta['Vestido floral'], { supplier: 'Atelier 21', web: 'draft' });
const effCash = v => round(v.cash * (1 - ((meta[v.name] || {}).disc || 0) / 100));
const colorsList = [
  { n: 'Negro', hex: '#1a1a1a' }, { n: 'Crudo', hex: '#eadfc8' }, { n: 'Azul', hex: '#4a6fa5' }, { n: 'Butter', hex: '#f2dc8a' },
  { n: 'Rosa', hex: '#e8a3b5' }, { n: 'Verde', hex: '#5f6342' }, { n: 'Blanco', hex: '#ffffff' }, { n: 'Terracota', hex: '#b5654a' },
];
const sizesList = ['S', 'M', 'L', 'XL', '36', '38', '40', '42', '44', 'U'];
function makeSku(name, size, color) {
  const up = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, '').toUpperCase();
  const w = up(name).split(/\s+/).filter(x => x && !['DE', 'DEL', 'LA', 'EL', 'Y'].includes(x));
  const base = [w[0], w[1]].filter(Boolean).map(x => x.slice(0, 3)).join('-');
  let sku = `${base}-${size}-${up(color).slice(0, 3)}`, i = 2;
  while (variants.some(v => v.sku === sku)) sku = `${base}-${size}-${up(color).slice(0, 3)}-${i++}`;
  return sku;
}

/* ===== Clientas: ficha, compras y movimientos de saldo ===== */
Object.assign(customers[0], { email: 'sofia@ejemplo.com', since: 'mar 2026', notes: 'Prefiere talle M. Avisarle cuando entren camisas.',
  purchases: [{ n: 'L-0141', date: '05/12', total: 52000, items: 'Jean mom 38' }, { n: 'IG-0027', date: '20/11', total: 36000, items: '2× Remera básica' }],
  balanceLog: [{ date: '03/12', text: 'Devolución R-0007 (saldo a favor)', delta: 18000 }] });
Object.assign(customers[1], { email: '', since: 'jun 2026', notes: '',
  purchases: [{ n: 'L-0139', date: '28/11', total: 65000, items: 'Vestido floral U' }], balanceLog: [] });
Object.assign(customers[2], { email: 'valen@ejemplo.com', since: 'sep 2026', notes: 'Compra siempre por Instagram.',
  purchases: [{ n: 'IG-0030', date: '07/12', total: 41000, items: 'Camisa de lino M' }, { n: 'IG-0022', date: '02/11', total: 49000, items: 'Remera + Remera' }, { n: 'IG-0015', date: '10/10', total: 30000, items: 'Campera (Sale)' }], balanceLog: [] });
Object.assign(customers[3], { email: '', since: 'nov 2026', notes: '',
  purchases: [{ n: 'L-0143', date: '30/11', total: 18000, items: 'Remera básica S' }],
  balanceLog: [{ date: '30/11', text: 'Cambio C-0003: diferencia a favor', delta: 5000 }] });

/* ===== Cambios y devoluciones: renglones de las ventas, ventas anteriores y registro ===== */
const L = (sku, q, paid) => { const v = variants.find(x => x.sku === sku); return { sku, name: v.name, size: v.size, color: v.color, q, paid }; };
Object.assign(sales[0], { cust: null, lines: [L('JEA-MOM-38-AZU', 1, 52000), L('REM-BAS-S-NEG', 1, 18000)] });
Object.assign(sales[1], { cust: 3, lines: [L('JEA-MOM-38-AZU', 1, 52000)] });
Object.assign(sales[2], { cust: null, lines: [L('REM-BAS-M-NEG', 1, 21510)] });
Object.assign(sales[3], { cust: null, lines: [L('CAM-LIN-M-BUT', 1, 49000)] });
const salesPast = [
  { n: 'L-0141', ch: 'Local', date: '05/12', total: 52000, pay: 'Transferencia', cust: 1, lines: [L('JEA-MOM-38-AZU', 1, 52000)] },
  { n: 'IG-0030', ch: 'Instagram', date: '07/12', total: 41000, pay: 'Transferencia', cust: 3, lines: [L('CAM-LIN-M-BUT', 1, 41000)] },
  { n: 'L-0139', ch: 'Local', date: '28/11', total: 65000, pay: 'Efectivo', cust: 2, lines: [L('VES-FLO-U-ROS', 1, 65000)] },
  { n: 'L-0136', ch: 'Local', date: '25/11', total: 18000, pay: 'Efectivo', cust: 1, lines: [L('REM-BAS-M-CRU', 1, 18000)] },
];
// status: pending (falta recibir la prenda) | received | damaged
const returnsLog = [
  { id: 'C-0004', kind: 'exchange', date: '08/12', sale: 'L-0139', cust: 2, reason: 'No le calzó', lines: [L('VES-FLO-U-ROS', 1, 65000)], newLines: [L('JEA-MOM-38-AZU', 1, 52000)], resol: 'Diferencia devuelta en efectivo', amount: 13000, status: 'pending', newSale: 'L-0146' },
  { id: 'R-0009', kind: 'return', date: '09/12', sale: 'IG-0030', cust: 3, reason: 'Arrepentimiento', lines: [L('CAM-LIN-M-BUT', 1, 41000)], newLines: [], resol: 'Reintegro por transferencia', amount: 41000, status: 'pending' },
  { id: 'R-0007', kind: 'return', date: '03/12', sale: 'L-0136', cust: 1, reason: 'Talle equivocado', lines: [L('REM-BAS-M-CRU', 1, 18000)], newLines: [], resol: 'Saldo a favor', amount: 18000, status: 'received', check: ['ok'] },
  { id: 'C-0003', kind: 'exchange', date: '30/11', sale: 'L-0133', cust: 4, reason: 'Prefirió otro modelo', lines: [L('CAM-LIN-M-BUT', 1, 41000)], newLines: [L('REM-BAS-M-CRU', 2, 36000)], resol: 'Diferencia a saldo a favor', amount: 5000, status: 'received', check: ['ok'], newSale: 'L-0134' },
];
const nextRet = { R: 10, C: 5 };

/* ===== Comisiones y cuotas (en el sistema real las edita la dueña en Ajustes) ===== */
const feePlans = [
  { id: 'cash', label: 'Efectivo', lista: false, fee: 0 },
  { id: 'transf', label: 'Transferencia', lista: false, fee: 0 },
  { id: 'debit', label: 'Débito (local)', lista: false, fee: 1.5 },
  { id: 'cr1', label: 'Crédito en 1 pago', lista: true, fee: 6 },
  { id: 'cr3', label: 'Crédito en 3 cuotas', lista: true, fee: 11 },
  { id: 'cr6', label: 'Crédito en 6 cuotas', lista: true, fee: 17 },
  { id: 'mp', label: 'Mercado Pago', lista: true, fee: 5 },
];
let LOW_MARGIN = 25; // % de margen bajo (configurable)

/* ===== Historia de ventas de ejemplo (para Ganancias y el gráfico del Inicio) =====
   Generada con una semilla fija: siempre da lo mismo. El día de hoy sale de las ventas reales del prototipo. */
const TODAY = new Date(2026, 11, 9);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const FEE = { 'Efectivo': 0, 'Transferencia': 0, 'Débito': 1.5, 'Crédito': 6, 'Mercado Pago': 5, 'Cambio': 0, 'Saldo a favor': 0 };
const medioKey = s => { const m = s.replace(/\s*\(.*?\)/, '').split(' + ')[0].trim(); return m.startsWith('Cambio') ? 'Cambio' : m; };
const histRows = (() => {
  const rnd = mulberry(5), rows = [], pool = variants.filter(v => v.cat !== 'Sale'), sale = variants.filter(v => v.cat === 'Sale');
  const pick = a => a[Math.floor(rnd() * a.length)];
  for (let off = 1; off <= 215; off++) {
    const d = addDays(TODAY, -off), dow = d.getDay(), base = dow === 0 ? 1.1 : dow === 6 ? 3.0 : 2.1, n = Math.round(base * (0.4 + rnd() * 1.1) * (1 + (215 - off) / 600));
    for (let i = 0; i < n; i++) {
      const r = rnd(), ch = r < .5 ? 'Local' : r < .77 ? 'Instagram' : 'Web';
      const medio = ch === 'Web' ? pick(['Mercado Pago', 'Mercado Pago', 'Crédito', 'Transferencia']) : pick(['Efectivo', 'Efectivo', 'Transferencia', 'Débito', 'Crédito']);
      const lista = medio === 'Crédito' || medio === 'Mercado Pago';
      for (let k = 0, m = rnd() < .3 ? 2 : 1; k < m; k++) {
        const v = rnd() < .08 ? pick(sale) : pick(pool), price = lista ? listPrice(v.cash, v.noSur) : v.cash;
        rows.push({ d, ch, medio, product: v.name, cat: v.cat, units: 1, rev: price, cost: v.cost == null ? null : v.cost, fee: price * FEE[medio] / 100 });
      }
    }
  }
  return rows;
})();
function todayRows() {
  const rows = [];
  sales.forEach(s => { if (!s.lines || s.date) return;
    const medio = medioKey(s.pay);
    s.lines.forEach(l => { const v = variants.find(x => x.sku === l.sku) || {};
      rows.push({ d: TODAY, ch: s.ch, medio, product: l.name, cat: v.cat || '—', units: l.q, rev: l.paid, cost: v.cost == null ? null : v.cost * l.q, fee: l.paid * (FEE[medio] || 0) / 100 }); }); });
  return rows;
}
const allRows = () => [...todayRows(), ...histRows];
const sumRev = (d0, d1) => allRows().filter(r => r.d >= d0 && r.d <= d1).reduce((a, r) => a + r.rev, 0);

/* Gráfico del Inicio (semanas y meses) calculado con las mismas ventas que Ganancias */
(function () {
  const monday = d => addDays(d, -((d.getDay() + 6) % 7)), mon0 = monday(TODAY), k = Math.round((TODAY - mon0) / 864e5);
  const wk = [], wl = [];
  for (let i = 5; i >= 0; i--) { const s = addDays(mon0, -7 * i), e = i === 0 ? TODAY : addDays(s, 6); wk.push(sumRev(s, e)); wl.push(s.getDate() + '/' + (s.getMonth() + 1)); }
  const prevW = sumRev(addDays(mon0, -7), addDays(mon0, -7 + k));
  Object.assign(charts.week, { total: wk[5], delta: Math.round((wk[5] / prevW - 1) * 100), values: wk, labels: wl });
  const mn = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'], mv = [], ml = [];
  for (let i = 5; i >= 0; i--) { const f = new Date(TODAY.getFullYear(), TODAY.getMonth() - i, 1), l = i === 0 ? TODAY : new Date(TODAY.getFullYear(), TODAY.getMonth() - i + 1, 0); mv.push(sumRev(f, l)); ml.push(mn[f.getMonth()]); }
  const prevM = sumRev(new Date(TODAY.getFullYear(), TODAY.getMonth() - 1, 1), new Date(TODAY.getFullYear(), TODAY.getMonth() - 1, TODAY.getDate()));
  Object.assign(charts.month, { total: mv[5], delta: Math.round((mv[5] / prevM - 1) * 100), values: mv, labels: ml });
})();
