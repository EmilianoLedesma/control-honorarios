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

t('sumaDias suma y resta días cruzando mes y año', () => {
  assert.strictEqual(C.sumaDias('2026-12-17', -5), '2026-12-12');
  assert.strictEqual(C.sumaDias('2026-12-30', 3), '2027-01-02');
});

t('estadoMes distingue pendiente, presentada y pagada', () => {
  assert.strictEqual(C.estadoMes({ declarada: false }), 'pendiente');
  assert.strictEqual(C.estadoMes({ declarada: true }), 'presentada');
  assert.strictEqual(C.estadoMes({ declarada: true, fecha_pago: '2026-12-16' }), 'pagada');
});

t('avisos: mes sin cobros también avisa, con total 0', () => {
  const a = C.avisosPendientes('2026-12-01', [], [], cfg);
  assert.deepStrictEqual(a.find((x) => x.mes === '2026-11' && x.tipo === 'dia'),
    { id: '2026-11-dia', mes: '2026-11', tipo: 'dia', cuando: '2026-12-17', total: 0 });
});

t('avisos: un mes presentado no genera avisos y al desmarcar vuelven', () => {
  const pres = [{ mes: '2026-11', declarada: true }];
  assert.strictEqual(C.avisosPendientes('2026-12-01', pres, [], cfg).some((x) => x.mes === '2026-11'), false);
  assert.strictEqual(C.avisosPendientes('2026-12-01', [{ mes: '2026-11', declarada: false }], [], cfg).some((x) => x.mes === '2026-11'), true);
});

t('avisos: si el 17 cae en fin de semana usan el lunes de limite17', () => {
  const a = C.avisosPendientes('2027-04-01', [], [], cfg).filter((x) => x.mes === '2027-03');
  assert.strictEqual(C.limite17('2027-03').fecha, '2027-04-19');
  assert.deepStrictEqual(a.map((x) => [x.tipo, x.cuando]), [['antes', '2027-04-14'], ['dia', '2027-04-19']]);
});

t('avisos: pasada la fecha "antes" solo queda el aviso del día', () => {
  const a = C.avisosPendientes('2026-12-15', [], [], cfg).filter((x) => x.mes === '2026-11');
  assert.deepStrictEqual(a.map((x) => x.tipo), ['dia']);
});

t('icsDeclaracion: evento mensual el 17 con alarma 5 días antes', () => {
  const ics = C.icsDeclaracion();
  for (const l of ['BEGIN:VCALENDAR', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=17', 'TRIGGER:-P5D', 'END:VCALENDAR']) assert(ics.includes(l), l);
  assert(ics.includes('\r\n') && !/[^\r]\n/.test(ics), 'líneas con CRLF');
});

t('topeAnual: 3.5 millones hasta 2026, 5 desde 2027, y respeta el que cambió la persona', () => {
  const c = C.config({});
  assert.strictEqual(C.topeAnual(c, '2026'), 3500000); assert.strictEqual(C.topeAnual(c, 2027), 5000000);
  assert.strictEqual(C.topeAnual(C.config({ limite: 3500000 }), 2027), 5000000); // guardado antes de la reforma
  assert.strictEqual(C.topeAnual(C.config({ limite: 2000000 }), 2027), 2000000);
});

// ---- RMF 2027
const f27 = (o) => Object.assign({ id: 'x', fecha: '2027-01-05', fecha_cobro: '2027-01-20', subtotal: 20000, iva: 3200, ret_isr: 250, ret_iva: 2133.33, cancelada: false, uuid_cfdi: 'U', sat: { metodoPago: 'PUE' } }, o);
t('IVA 7 %: solo en el año elegido, sin acreditar gastos y sin saldo a favor', () => {
  const c7 = C.config({ iva7: '2027' }), ex = { ivaAcreditable: 500 };
  const a = C.declaracion('2027-01', [f27({ ret_iva: 0 })], c7, ex);
  assert.deepStrictEqual([a.iva7, a.ivaCausado, a.ivaAcreditable, a.ivaPagar], [true, 1400, 0, 1400]);
  const b = C.declaracion('2027-01', [f27()], c7, ex);
  assert.deepStrictEqual([b.ivaPagar, b.ivaFavor, b.ivaExcedente], [0, 0, 733.33]);
  const n26 = C.declaracion('2026-12', [f27({ fecha_cobro: '2026-12-20' })], c7, ex);
  assert.deepStrictEqual([n26.iva7, n26.ivaPagar], [false, 566.67]);
  const normal = C.declaracion('2027-01', [f27()], C.config({}), ex);
  assert.deepStrictEqual([normal.iva7, normal.ivaPagar], [false, 566.67]);
});
t('IVA 7 %: lo cobrado sin IVA no entra a la base', () => {
  const d = C.declaracion('2027-01', [f27({ ret_iva: 0 }), f27({ iva: 0, ret_iva: 0, subtotal: 5000 })], C.config({ iva7: '2027' }), {});
  assert.deepStrictEqual([d.ingresos, d.base7, d.ivaPagar], [25000, 20000, 1400]);
});
t('avisoCfdi: PUE sin cobrar en su mes se sustituye; PPD cobrada lleva complemento', () => {
  assert.strictEqual(C.avisoCfdi(f27({ fecha_cobro: null }), '2027-01-31'), null);
  assert.deepStrictEqual(C.avisoCfdi(f27({ fecha_cobro: null }), '2027-02-01'), { tipo: 'reexpedir' });
  assert.strictEqual(C.avisoCfdi(f27(), '2027-02-01'), null);
  assert.deepStrictEqual(C.avisoCfdi(f27({ fecha_cobro: '2027-02-03' }), '2027-02-04'), { tipo: 'reexpedir' });
  const ppd = { sat: { metodoPago: 'PPD' } };
  assert.deepStrictEqual(C.avisoCfdi(f27(ppd), '2027-01-21'), { tipo: 'complemento', limite: '2027-02-05' });
  assert.strictEqual(C.avisoCfdi(f27({ ...ppd, fecha_cobro: null }), '2027-03-01'), null);
  assert.strictEqual(C.avisoCfdi(f27({ fecha_cobro: null, uuid_cfdi: null }), '2027-02-01'), null);
  assert.strictEqual(C.avisoCfdi(f27({ fecha_cobro: null, cancelada: true }), '2027-02-01'), null);
  assert.strictEqual(C.avisoCfdi(f27(ppd), '2027-06-01'), null);
});
t('limite17: las doce fechas de 2027', () => {
  const v = []; for (let i = 0; i < 12; i++) v.push(C.limite17(i ? '2027-' + String(i).padStart(2, '0') : '2026-12').fecha.slice(5));
  assert.deepStrictEqual(v, ['01-18', '02-17', '03-17', '04-19', '05-17', '06-17', '07-19', '08-17', '09-17', '10-18', '11-17', '12-17']);
});

t('reparto: lo depositado menos lo del SAT es lo que te queda', () => {
  const d = C.declaracion('2027-01', [f27(), f27({ id: 'y', fecha_cobro: '2027-02-02' })].map((f) => ({ ...f, total: 20816.67 })), C.config({}), {});
  assert.deepStrictEqual(C.reparto(d), { depositado: 20816.67, apartar: 1066.67, libre: 19750 });
});
t('apartarDe: cuenta los demás cobros del mes, el salto de tasa y no duplica la misma factura', () => {
  const a = f27({ id: 'a', ret_isr: 0, ret_iva: 0 }), b = f27({ id: 'b', ret_isr: 0, ret_iva: 0, fecha_cobro: null });
  assert.strictEqual(C.apartarDe(b, '2027-01-20', [b], C.config({})), 3400); // 200 de ISR + 3,200 de IVA
  assert.strictEqual(C.apartarDe(b, '2027-01-25', [a, b], C.config({})), 3440); // 40,000 al 1.1 %: 440 - 200 + 3,200
  assert.strictEqual(C.apartarDe(a, '2027-01-25', [a], C.config({})), 3400);
});
t('simula: los casos que muestra la landing', () => {
  const r = C.simula(20000, { retIsr: true, retIva: false }), q = C.simula(20000, { retIsr: true, retIva: true }), p = C.simula(20000, { retIva: true });
  assert.deepStrictEqual([r.normal.depositado, r.normal.isr, r.normal.isrFavor, r.normal.iva, r.normal.libre, r.siete.iva, r.siete.libre], [22950, 0, 50, 3200, 19750, 1400, 21550]);
  assert.deepStrictEqual([q.normal.depositado, q.normal.iva, q.siete.iva, q.siete.libre], [20816.66, 1066.66, 0, 20816.66]);
  assert.deepStrictEqual([p.normal.depositado, p.normal.isr, p.normal.libre], [23200, 200, 19800]); // una persona no retiene
});

console.log('\n' + n + ' pruebas pasaron');
