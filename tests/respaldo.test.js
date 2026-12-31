// Pruebas de la lógica de restauración de respaldo (datos ficticios).
const assert = require('assert');
const R = require('../web/js/respaldo.js');
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log('ok -', nombre); };

const cli = (o) => Object.assign({ id: 'c1', user_id: 'u', nombre: 'Cliente Uno', rfc: 'AAA010101AAA' }, o);
const fac = (o) => Object.assign({ id: 'f1', user_id: 'u', folio: '1', fecha: '2026-10-05', cliente_id: 'c1', cliente_rfc: 'AAA010101AAA', total: 20000, uuid_cfdi: null }, o);
const archivo = (datos, v) => JSON.stringify({ version: v == null ? 1 : v, exportado: '2026-12-01T10:00:00Z', datos });
const vacio = { settings: {}, clientes: [], facturas: [], meses: [] };

t('rechaza texto que no es JSON', () => assert.strictEqual(R.leer('hola').ok, false));
t('rechaza JSON de otra cosa', () => assert.strictEqual(R.leer('{"a":1}').ok, false));
t('rechaza otra versión', () => assert.strictEqual(R.leer(archivo({}, 2)).ok, false));
t('acepta un respaldo y limpia listas inválidas', () => {
  const r = R.leer(archivo({ clientes: [cli(), 5, null], facturas: 'x' }));
  assert.ok(r.ok); assert.strictEqual(r.datos.clientes.length, 1); assert.deepStrictEqual(r.datos.facturas, []);
});
t('en cuenta vacía todo es nuevo', () => {
  const d = R.leer(archivo({ settings: { iva: 16 }, clientes: [cli()], facturas: [fac()], meses: [{ mes: '2026-10' }] })).datos;
  const p = R.planear(d, vacio);
  assert.strictEqual(p.clientes.length, 1); assert.strictEqual(p.facturas.length, 1); assert.strictEqual(p.meses.length, 1); assert.ok(p.ajustes);
});
t('no duplica clientes por RFC ni facturas por folio, fecha, cliente y total', () => {
  const d = R.leer(archivo({ clientes: [cli()], facturas: [fac()] })).datos;
  const p = R.planear(d, { settings: { iva: 16 }, clientes: [cli({ id: 'otro' })], facturas: [fac({ id: 'otra' })], meses: [] });
  assert.strictEqual(p.clientes.length, 0); assert.strictEqual(p.facturas.length, 0);
  assert.strictEqual(p.omitidos.clientes, 1); assert.strictEqual(p.omitidos.facturas, 1); assert.strictEqual(p.ajustes, false);
});
t('con folio fiscal, el UUID manda aunque cambie el folio', () => {
  const u = '00000000-0000-4000-8000-000000000001';
  const d = R.leer(archivo({ facturas: [fac({ uuid_cfdi: u, folio: '9' })] })).datos;
  assert.strictEqual(R.planear(d, { ...vacio, facturas: [fac({ uuid_cfdi: u.toLowerCase(), folio: '1' })] }).facturas.length, 0);
});
t('mismo folio con distinto monto sí es otra factura', () => {
  const d = R.leer(archivo({ facturas: [fac({ total: 100 })] })).datos;
  assert.strictEqual(R.planear(d, { ...vacio, facturas: [fac()] }).facturas.length, 1);
});
t('dos facturas gemelas sin folio fiscal son dos; con el mismo UUID es una', () => {
  const dos = R.leer(archivo({ facturas: [fac({ folio: '' }), fac({ id: 'f2', folio: '' })] })).datos;
  assert.strictEqual(R.planear(dos, vacio).facturas.length, 2);
  assert.strictEqual(R.planear(dos, { ...vacio, facturas: [fac({ folio: '' })] }).facturas.length, 1);
  assert.strictEqual(R.planear(dos, { ...vacio, facturas: dos.facturas }).facturas.length, 0);
  const u = { uuid_cfdi: '00000000-0000-4000-8000-000000000001' };
  assert.strictEqual(R.planear(R.leer(archivo({ facturas: [fac(u), fac({ ...u, id: 'f2' })] })).datos, vacio).facturas.length, 1);
});
t('omite facturas sin fecha y meses mal formados', () => {
  const d = R.leer(archivo({ facturas: [fac({ fecha: '' })], meses: [{ mes: 'octubre' }] })).datos;
  const p = R.planear(d, vacio); assert.strictEqual(p.facturas.length, 0); assert.strictEqual(p.meses.length, 0);
});
t('los ajustes solo se restauran si la cuenta no tiene', () => {
  const d = R.leer(archivo({ settings: { iva: 16 } })).datos;
  assert.strictEqual(R.planear(d, vacio).ajustes, true);
  assert.strictEqual(R.planear(d, { ...vacio, settings: { nombre: 'X' } }).ajustes, false);
});
t('tomar deja solo columnas conocidas, sin id ni user_id', () => {
  assert.deepStrictEqual(R.tomar('factura', { id: 1, user_id: 'u', created_at: 'x', folio: '7', intruso: 1, __proto__: null }), { folio: '7' });
});
t('tomar convierte cada valor a su tipo: nada de HTML donde va un número o una fecha', () => {
  const mal = '"><img src=x onerror=alert(1)>';
  const m = R.tomar('mes', { mes: '2026-01', iva_acreditable: mal, declarada: 'si', fecha_pago: mal, monto_pagado: mal });
  assert.deepStrictEqual(m, { mes: '2026-01', iva_acreditable: 0, declarada: false, fecha_pago: null, monto_pagado: 0 });
  assert.deepStrictEqual(R.tomar('ajustes', { iva: mal, tabla: [[mal, 1], 'x'] }), { iva: 0, tabla: [[0, 1]] });
  assert.deepStrictEqual(R.tomar('factura', { sat: { formaPago: '03', otro: mal } }), { sat: { formaPago: '03' } });
});
t('resumen en singular y plural', () => {
  assert.strictEqual(R.resumen({ facturas: [1], clientes: [1, 2], meses: [] }), '1 factura, 2 clientes, 0 meses');
});
console.log(n + ' pruebas pasaron');

// ---- Finanzas personales
{
  const assert = require('assert'), R = require('../web/js/respaldo.js');
  const fin = { cuentas: [{ id: 'a', nombre: 'Banco', tipo: 'debito', saldo_inicial: 5 }, { id: 'b', nombre: 'Efectivo', tipo: 'efectivo' }, { id: 'z', nombre: 'X', tipo: 'otro' }], metas: [], fijos: [{ id: 'f', nombre: 'Renta', monto: 1, dia: 40, inicio: '2027-01' }, { nombre: 'Mal', monto: 1, inicio: 'x' }], presupuestos: [{ categoria: 'Casa', monto: 5 }],
    movimientos: [{ fecha: '2027-01-01', tipo: 'gasto', monto: 10, nota: 'x', user_id: 'otro' }, { fecha: '2027-01-01', tipo: 'gasto', monto: 10, nota: 'x' }, { fecha: '2027-01-01', tipo: 'robo', monto: 10 }] };
  const l = R.leer(JSON.stringify({ version: 1, datos: { fin } })); assert.ok(l.ok);
  const p = R.planear(l.datos, { fin: { cuentas: [{ id: 'nuevo', nombre: 'banco ', tipo: 'debito' }], movimientos: [{ fecha: '2027-01-01', tipo: 'gasto', monto: 10, nota: 'x' }] } });
  assert.deepStrictEqual([p.fin.cuentas.map((c) => c.id), p.fin.mapa.cuentas, p.fin.fijos.length, p.fin.movimientos.length, p.omitidos.fin, R.cuantosFin(p.fin)], [['b'], { a: 'nuevo' }, 1, 1, 5, 4]);
  assert.strictEqual(R.tomar('fijos', fin.fijos[0]).dia, 1); assert.ok(!('user_id' in R.tomar('movimientos', fin.movimientos[0]))); assert.ok(/4 registros de Dinero/.test(R.resumen(p)));
  assert.strictEqual(R.planear(R.leer('{"version":1,"datos":{}}').datos, {}).fin, null); // respaldos de antes siguen sirviendo
  console.log('ok - respaldo de Dinero: omite repetidos e inválidos y liga las cuentas existentes');
}
