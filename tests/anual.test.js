// Pruebas del resumen anual (datos ficticios).
const assert = require('assert');
const A = require('../web/js/anual.js');
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log('ok -', nombre); };

const fac = (o) => Object.assign({ cancelada: false, fecha: '2026-01-05', fecha_cobro: null, subtotal: 17429.19, iva: 2788.67, ret_isr: 217.86, ret_iva: 0, total: 20000 }, o);
const fs = [
  fac({ fecha_cobro: '2026-02-10' }),
  fac({ fecha_cobro: '2026-03-10' }),
  fac({ fecha_cobro: '2026-03-20', subtotal: 1000, iva: 160, ret_isr: 12.5, total: 1147.5 }),
  fac({ fecha_cobro: '2026-04-10', cancelada: true }),
  fac({ fecha_cobro: null, fecha: '2026-11-01' }),
  fac({ fecha_cobro: '2027-01-15' }),
];
const cfg = { iva: 16, retIsr: 1.25, retIva: 0, limite: 3500000, tabla: [[25000, 1], [50000, 1.1], [83333.33, 1.5], [208333.33, 2], [291666.67, 2.5]] };

t('años: incluye el actual y los de cobros, el más reciente primero', () => assert.deepStrictEqual(A.anios(fs, '2026-12-21'), ['2027', '2026']));
t('años: sin cobros devuelve solo el actual', () => assert.deepStrictEqual(A.anios([], '2026-12-21'), ['2026']));
t('siempre 12 filas, de enero a diciembre', () => {
  const r = A.resumen('2026', fs, [], cfg);
  assert.strictEqual(r.filas.length, 12); assert.strictEqual(r.filas[0].mes, '2026-01'); assert.strictEqual(r.filas[11].mes, '2026-12');
});
t('un mes suma solo lo cobrado en ese mes y excluye canceladas', () => {
  const r = A.resumen('2026', fs, [], cfg);
  assert.strictEqual(r.filas[2].cobros, 2); assert.strictEqual(r.filas[2].ingresos, 18429.19);
  assert.strictEqual(r.filas[3].cobros, 0);
});
t('no mezcla años: el cobro de enero 2027 no cuenta en 2026', () => {
  assert.strictEqual(A.resumen('2026', fs, [], cfg).tot.cobros, 3);
  assert.strictEqual(A.resumen('2027', fs, [], cfg).tot.cobros, 1);
});
t('la retención mayor al ISR causado deja ISR a pagar en cero', () => {
  const m = A.resumen('2026', fs, [], cfg).filas[1];
  assert.strictEqual(m.isrPagar, 0); assert.strictEqual(m.retIsr, 217.86);
});
t('los totales son la suma de las filas', () => {
  const r = A.resumen('2026', fs, [], cfg);
  assert.strictEqual(r.tot.ingresos, Math.round(r.filas.reduce((a, f) => a + f.ingresos, 0) * 100) / 100);
  assert.strictEqual(r.tot.ivaCobrado, 2788.67 * 2 + 160);
});
t('IVA acreditable y estado salen del registro del mes', () => {
  const r = A.resumen('2026', fs, [{ mes: '2026-02', iva_acreditable: 100, declarada: true, fecha_pago: '2026-03-17', monto_pagado: 2688.67 }, { mes: '2026-03', declarada: true }], cfg);
  assert.strictEqual(r.filas[1].ivaAcreditable, 100); assert.strictEqual(r.filas[1].ivaPagar, 2688.67);
  assert.strictEqual(r.filas[1].estado, 'pagada'); assert.strictEqual(r.filas[2].estado, 'presentada'); assert.strictEqual(r.filas[0].estado, 'pendiente');
  assert.strictEqual(r.tot.pagado, 2688.67);
});
t('lo facturado y no cobrado del año va aparte', () => assert.strictEqual(A.resumen('2026', fs, [], cfg).tot.porCobrar, 20000));
t('año sin cobros avisa hayCobros false', () => assert.strictEqual(A.resumen('2025', fs, [], cfg).hayCobros, false));
t('csv: encabezado, 12 meses y total', () => {
  const lines = A.csv(A.resumen('2026', fs, [], cfg)).split('\r\n');
  assert.strictEqual(lines.length, 14); assert.ok(lines[0].startsWith('"Mes"')); assert.ok(lines[13].startsWith('"Total 2026"'));
});
const de27 = (o) => fac(Object.assign({ fecha: '2027-01-05', fecha_cobro: '2027-01-20' }, o));
t('IVA 7 %: sin retención de IVA ni gastos conviene la opción', () => {
  assert.deepStrictEqual(A.comparaIva7([de27()], [], cfg), { ejemplo: false, meses: 1, normal: 2788.67, opcion: 1220.04, excedente: 0, diferencia: 1568.63 });
});
t('IVA 7 %: con dos tercios retenidos no se paga y se informa el excedente', () => {
  const r = A.comparaIva7([de27({ subtotal: 23000, iva: 3680, ret_iva: 2453.34 })], [], cfg);
  assert.deepStrictEqual([r.normal, r.opcion, r.excedente], [1226.66, 0, 843.34]);
});
t('IVA 7 %: con muchos gastos conviene lo normal', () => {
  const r = A.comparaIva7([de27({ subtotal: 30000, iva: 4800 })], [{ mes: '2027-01', iva_acreditable: 3200 }], cfg);
  assert.deepStrictEqual([r.normal, r.opcion, r.diferencia], [1600, 2100, -500]);
});
t('IVA 7 %: la retención de un mes no compensa a otro, y lo no gravado no entra en la base', () => {
  const r = A.comparaIva7([de27({ subtotal: 1000, iva: 160, ret_iva: 106.67 }), de27({ fecha_cobro: '2027-02-10', subtotal: 1000, iva: 160 }), de27({ fecha_cobro: '2027-02-11', subtotal: 9000, iva: 0 })], [], cfg);
  assert.deepStrictEqual([r.meses, r.opcion, r.excedente], [2, 70, 36.67]);
});
t('IVA 7 %: sin cobros en 2027 usa la última factura como ejemplo; sin facturas, nada', () => {
  const r = A.comparaIva7([fac({ fecha: '2026-12-01' })], [], cfg); assert(r.ejemplo && r.diferencia === 1568.63);
  assert.strictEqual(A.comparaIva7([], [], cfg), null);
});

console.log(n + ' pruebas pasaron');
