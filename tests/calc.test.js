// Ejecutar con: node tests/calc.test.js
const assert = require('assert');
const C = require('../web/js/calc.js');

const cfg = C.config({});
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log('ok -', nombre); };

t('23,000 más IVA, empresa retiene ISR e IVA', () => {
  const m = C.montos(23000, { retIsrOn: true, retIvaOn: true }, cfg);
  assert.strictEqual(m.subtotal, 23000);
  assert.strictEqual(m.iva, 3680);
  assert.strictEqual(m.retIsr, 287.5);
  assert.strictEqual(m.retIva, 2453.34); // 23,000 × 10.6667 %
  assert.strictEqual(m.total, 23939.16);
});

t('23,000 con IVA incluido', () => {
  const m = C.montos(23000, { ivaIncluido: true, retIsrOn: true, retIvaOn: true }, cfg);
  assert.strictEqual(m.subtotal, 19827.59);
  assert.strictEqual(m.iva, 3172.41);
  assert.strictEqual(m.retIsr, 247.84);
});

t('sin retenciones', () => {
  const m = C.montos(10000, {}, cfg);
  assert.deepStrictEqual(m, { subtotal: 10000, iva: 1600, retIsr: 0, retIva: 0, total: 11600 });
});

t('tabla ISR RESICO', () => {
  assert.strictEqual(C.tasaIsr(25000, cfg.tabla), 1);
  assert.strictEqual(C.tasaIsr(25000.01, cfg.tabla), 1.1);
  assert.strictEqual(C.tasaIsr(83333.33, cfg.tabla), 1.5);
  assert.strictEqual(C.tasaIsr(208333.34, cfg.tabla), 2.5);
  assert.strictEqual(C.tasaIsr(900000, cfg.tabla), 2.5);
});

t('declaración mensual con una factura de 23,000', () => {
  const m = C.montos(23000, { retIsrOn: true, retIvaOn: true }, cfg);
  const f = { subtotal: m.subtotal, iva: m.iva, ret_isr: m.retIsr, ret_iva: m.retIva, fecha_cobro: '2027-02-10', cancelada: false };
  const d = C.declaracion('2027-02', [f], cfg, {});
  assert.strictEqual(d.ingresos, 23000);
  assert.strictEqual(d.tasa, 1);
  assert.strictEqual(d.isrCausado, 230);
  assert.strictEqual(d.isrPagar, 0);
  assert.strictEqual(d.isrFavor, 57.5);
  assert.strictEqual(d.ivaPagar, 1226.66);
  assert.strictEqual(d.totalPagar, 1226.66);
});

t('IVA acreditable reduce el IVA a pagar y puede dejar saldo a favor', () => {
  const f = { subtotal: 1000, iva: 160, ret_isr: 0, ret_iva: 0, fecha_cobro: '2027-03-01' };
  assert.strictEqual(C.declaracion('2027-03', [f], cfg, { ivaAcreditable: 100 }).ivaPagar, 60);
  const d = C.declaracion('2027-03', [f], cfg, { ivaAcreditable: 200 });
  assert.strictEqual(d.ivaPagar, 0);
  assert.strictEqual(d.ivaFavor, 40);
});

t('las facturas canceladas o de otro mes no cuentan', () => {
  const base = { subtotal: 1000, iva: 160, ret_isr: 0, ret_iva: 0 };
  const fs = [
    { ...base, fecha_cobro: '2027-03-05', cancelada: true },
    { ...base, fecha_cobro: '2027-04-01' },
    { ...base, fecha_cobro: null },
    { ...base, fecha_cobro: '2027-03-31' },
  ];
  const d = C.declaracion('2027-03', fs, cfg, {});
  assert.strictEqual(d.cobradas.length, 1);
  assert.strictEqual(d.ingresos, 1000);
});

t('mes sin cobros', () => {
  const d = C.declaracion('2027-01', [], cfg, {});
  assert.strictEqual(d.sinCobros, true);
  assert.strictEqual(d.totalPagar, 0);
});

t('fechas: mes siguiente, anterior y etiqueta', () => {
  assert.strictEqual(C.nextMes('2026-12'), '2027-01');
  assert.strictEqual(C.prevMes('2027-01'), '2026-12');
  assert.strictEqual(C.mesLabel('2027-01'), 'enero de 2027');
  assert.strictEqual(C.diasEntre('2027-01-10', '2027-01-17'), 7);
});

t('límite día 17 y fin de semana', () => {
  // 17 de enero de 2027 es domingo -> lunes 18
  assert.deepStrictEqual(C.limite17('2026-12'), { fecha: '2027-01-18', movida: true });
  // 17 de febrero de 2027 es miércoles
  assert.deepStrictEqual(C.limite17('2027-01'), { fecha: '2027-02-17', movida: false });
});

t('desde neto: 23,000 sin retención de IVA', () => {
  const m = C.desdeNeto(23000, { retIsrOn: true }, cfg);
  assert.strictEqual(m.subtotal, 20043.57);
  assert.strictEqual(m.total, 23000);
  assert.strictEqual(m.exacto, true);
});

t('desde neto: 23,000 con retención de ISR e IVA', () => {
  const m = C.desdeNeto(23000, { retIsrOn: true, retIvaOn: true }, cfg);
  assert.strictEqual(m.total, 23000);
  assert.strictEqual(m.subtotal, 22097.68); // con .69 el total sería 23000.01
});

t('desde neto es el inverso de montos (barrido de importes)', () => {
  for (const o of [{}, { retIsrOn: true }, { retIsrOn: true, retIvaOn: true }]) {
    for (let neto = 1000; neto <= 90000; neto += 1234.57) {
      const m = C.desdeNeto(neto, o, cfg);
      const v = C.montos(m.subtotal, o, cfg);
      assert.strictEqual(v.total, m.total);
      assert(Math.abs(m.total - C.r2(neto)) <= 0.02, 'neto ' + neto + ' dio ' + m.total);
    }
  }
});

console.log('\n' + n + ' pruebas pasaron');
