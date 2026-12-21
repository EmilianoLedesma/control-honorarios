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
t('no repite registros dentro del mismo archivo', () => {
  const d = R.leer(archivo({ facturas: [fac(), fac({ id: 'f2' })] })).datos;
  assert.strictEqual(R.planear(d, vacio).facturas.length, 1);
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
t('limpiar quita id, user_id y fechas del servidor', () => {
  const r = R.limpiar({ id: 1, user_id: 'u', created_at: 'x', updated_at: 'y', folio: '7' });
  assert.deepStrictEqual(r, { folio: '7' });
});
t('resumen en singular y plural', () => {
  assert.strictEqual(R.resumen({ facturas: [1], clientes: [1, 2], meses: [] }), '1 factura, 2 clientes, 0 meses');
});
console.log(n + ' pruebas pasaron');
