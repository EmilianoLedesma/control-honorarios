// Ejecutar con: node tests/recurrente.test.js
const assert = require('assert');
const R = require('../web/js/recurrente.js');
const C = require('../web/js/calc.js');

let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log('ok -', nombre); };
const money = (x) => '$' + Number(x).toFixed(2);

// Factura de septiembre con la forma de una real: monto fijo mensual, concepto en mayúsculas y una referencia de contrato con un número raro ("20226")
const sep = {
  id: 'a', cliente_id: 'c1', fecha: '2026-09-22', folio: '9', cancelada: false, subtotal: 17429.19, iva: 2788.67, ret_isr: 217.86, ret_iva: 0, total: 20000,
  ret_isr_on: true, ret_iva_on: false, uuid_cfdi: '00000000-0000-4000-8000-000000000001', sat: { formaPago: '03', metodoPago: 'PUE', claveProd: '80101500', claveUnidad: 'E48' },
  concepto: 'PRESTACION DE SERVICIOS PROFESIONALES DE ACUERDO AL CONTRATO # REF.AB.CD/026/20226 DEL MES DE SEPTIEMBRE DEL 2026',
};

t('moverMes cambia el mes y el año y respeta las MAYÚSCULAS', () => {
  const x = R.moverMes(sep.concepto, '2026-10');
  assert(x.endsWith('DEL MES DE OCTUBRE DEL 2026'), x);
  assert(x.includes('REF.AB.CD/026/20226'), 'no toca la referencia del contrato');
  assert.strictEqual(R.moverMes('DEL MES DE DICIEMBRE DEL 2026', '2027-01'), 'DEL MES DE ENERO DEL 2027');
});
t('moverMes en minúsculas, capitalizado y sin año', () => {
  assert.strictEqual(R.moverMes('Servicios de septiembre', '2026-11'), 'Servicios de noviembre');
  assert.strictEqual(R.moverMes('Honorarios Septiembre de 2026', '2026-12'), 'Honorarios Diciembre de 2026');
});
t('moverMes no cambia texto sin mes ni palabras parecidas', () => {
  assert.strictEqual(R.moverMes('Desarrollo de software', '2026-10'), 'Desarrollo de software');
  assert.strictEqual(R.moverMes('mayor esfuerzo', '2026-10'), 'mayor esfuerzo');
  assert.strictEqual(R.moverMes('', '2026-10'), '');
});

t('ultimaDelCliente ignora canceladas y elige la más reciente', () => {
  const fs = [sep, { ...sep, id: 'b', fecha: '2026-10-20', cancelada: true }, { ...sep, id: 'c', fecha: '2026-08-20' }, { ...sep, id: 'd', cliente_id: 'otro', fecha: '2026-10-01' }];
  assert.strictEqual(R.ultimaDelCliente(fs, 'c1').id, 'a');
  assert.strictEqual(R.ultimaDelCliente(fs, 'nadie'), null);
});

t('pendientes: toca facturar si no hay factura del mes en curso', () => {
  assert.deepStrictEqual(R.pendientes([sep], '2026-10-05').map((p) => p.cliente_id), ['c1']);
  assert.deepStrictEqual(R.pendientes([sep], '2026-09-30'), [], 'ya facturó en septiembre');
  assert.deepStrictEqual(R.pendientes([{ ...sep, fecha: '2026-10-02' }, sep], '2026-10-20'), [], 'ya facturó en octubre');
});
t('pendientes: no insiste con clientes inactivos ni canceladas', () => {
  assert.deepStrictEqual(R.pendientes([sep], '2027-03-01'), [], 'más de 3 meses sin facturarle');
  assert.strictEqual(R.pendientes([sep], '2026-12-01').length, 1, 'exactamente 3 meses sí');
  assert.deepStrictEqual(R.pendientes([{ ...sep, cancelada: true }], '2026-10-05'), []);
  assert.deepStrictEqual(R.pendientes([], '2026-10-05'), []);
});
t('pendientes cruza el año', () => {
  assert.strictEqual(R.pendientes([{ ...sep, fecha: '2026-12-22' }], '2027-01-05').length, 1);
});

t('borradorDe da el mismo depósito que la factura anterior', () => {
  const b = R.borradorDe(sep, '2026-10-22', 10);
  assert.strictEqual(b.cliente_id, 'c1');
  assert.strictEqual(b.fecha, '2026-10-22');
  assert.strictEqual(b.folio, '10');
  assert(b.concepto.includes('OCTUBRE DEL 2026'));
  assert.strictEqual(b.fecha_cobro, null);
  assert.strictEqual(b.sat.claveProd, '80101500');
  const m = C.montos(b.monto, { ivaIncluido: b.iva_incluido, retIsrOn: b.ret_isr_on, retIvaOn: b.ret_iva_on }, C.config({}));
  assert.strictEqual(m.total, 20000);
  assert.strictEqual(m.retIva, 0, 'este cliente solo retiene ISR: no se asume retención de IVA');
});
t('borradorDe no comparte el objeto sat con la base', () => {
  const b = R.borradorDe(sep, '2026-10-22', 10); b.sat.claveProd = 'x';
  assert.strictEqual(sep.sat.claveProd, '80101500');
});
t('la cuenta inversa del neto reproduce la factura real', () => {
  const r = C.desdeNeto(20000, { retIsrOn: true, retIvaOn: false }, C.config({}));
  assert.deepStrictEqual([r.subtotal, r.iva, r.retIsr, r.total, r.exacto], [17429.19, 2788.67, 217.86, 20000, true]);
});

t('mensajeCliente con XML timbrado incluye el folio fiscal y el total', () => {
  const m = R.mensajeCliente(sep, 'Emisor de Prueba', money);
  assert.strictEqual(m.asunto, 'Factura 9 · Emisor de Prueba · septiembre de 2026');
  assert(m.cuerpo.includes('Total: $20000.00') && m.cuerpo.includes('Folio fiscal: 00000000-0000-4000'));
  assert(!m.cuerpo.includes('pendiente de timbrar'));
});
t('mensajeCliente sin timbrar no le habla al cliente del timbrado y sin nombre no se rompe', () => {
  const m = R.mensajeCliente({ ...sep, uuid_cfdi: null, folio: '' }, '', money);
  assert(!m.cuerpo.includes('timbrar'));
  assert.strictEqual(m.asunto, 'Factura Honorarios · septiembre de 2026');
});

t('moverMes no toca un concepto con varios meses', () => assert.strictEqual(R.moverMes('Servicios de enero a marzo de 2026', '2026-04'), 'Servicios de enero a marzo de 2026'));
t('mensajeCliente usa el mes del concepto, también al cruzar el año', () => {
  const f = { ...sep, folio: '9', fecha: '2027-01-04', concepto: 'Servicios de DICIEMBRE' };
  assert(R.mensajeCliente(f, 'X', money).asunto.endsWith('diciembre de 2026'));
  assert(R.mensajeCliente({ ...f, concepto: 'Servicios' }, 'X', money).asunto.endsWith('enero de 2027'));
});
const bor = (id, fecha, o) => Object.assign({ id, fecha, folio: '', cliente_id: 'c1', subtotal: 1000, uuid_cfdi: null, cancelada: false }, o);
const xml = { folio: '', fecha: '2026-12-05', subtotal: 1000 };
t('borradorParaXml elige el más cercano y nunca uno de otro mes', () => {
  assert.strictEqual(R.borradorParaXml([bor('a', '2026-11-20'), bor('b', '2026-12-03')], xml, 'c1').id, 'b');
  assert.strictEqual(R.borradorParaXml([bor('a', '2026-02-05')], xml, 'c1'), null);
});
t('borradorParaXml por folio exige el mismo cliente y que no esté timbrada', () => {
  const x = { ...xml, folio: '7' };
  assert.strictEqual(R.borradorParaXml([bor('a', '2026-12-01', { folio: '7', cliente_id: 'c2' })], x, 'c1'), null);
  assert.strictEqual(R.borradorParaXml([bor('a', '2026-12-01', { folio: '7', uuid_cfdi: 'u' })], x, 'c1'), null);
  assert.strictEqual(R.borradorParaXml([bor('a', '2026-01-01', { folio: '7' })], x, 'c1').id, 'a');
});
console.log('\n' + n + ' pruebas pasaron');
