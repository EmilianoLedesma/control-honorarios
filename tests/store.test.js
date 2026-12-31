// Capa de datos con un Supabase falso: páginas de 1,000 filas, tablas que aún no existen y altas múltiples.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const lee = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', 'js', f), 'utf8');
function monta(db, falta) {
  const w = { Date, console, Promise }; w.self = w; vm.createContext(w); ['calc.js', 'finanzas.js', 'store.js'].forEach((f) => vm.runInContext(lee(f), w));
  const S = w.Store; S.mode = 'remote'; S.user = { id: 'u' }; let n = 0;
  S.sb = { from: (t) => {
    const mal = falta && falta[t], q = { a: 0, b: 999 };
    q.select = () => q; q.order = () => q; q.limit = () => q; q.range = (a, b) => { q.a = a; q.b = b; return q; };
    q.insert = (r) => { q.r = (Array.isArray(r) ? r : [r]).map((x) => ({ ...x, id: 'n' + (++n) })); db[t].push(...q.r); return q; };
    q.single = () => Promise.resolve({ data: q.r[0] });
    q.then = (ok, no) => Promise.resolve(mal ? { error: mal } : { data: (q.r || db[t] || []).slice(q.r ? 0 : q.a, q.r ? 1000 : Math.min(q.b, q.a + 999) + 1) }).then(ok, no);
    return q; } };
  return S;
}
(async () => {
  const mov = (i) => ({ id: 'm' + i, tipo: 'gasto', fecha: '2027-01-01', monto: '1.00', iva: 0 }), db = () => ({ cuentas: [], fijos: [], metas: [], presupuestos: [], movimientos: Array.from({ length: 2500 }, (_, i) => mov(i)) });
  let S = monta(db()); await S.loadAll(); assert.strictEqual(S.finOk, true); assert.strictEqual(S.data.fin.movimientos.length, 2500); assert.strictEqual(S.data.fin.movimientos[0].monto, 1);
  await S.saveFinVarios('movimientos', Array.from({ length: 1200 }, (_, i) => mov(i))); assert.strictEqual(S.data.fin.movimientos.length, 3700);
  console.log('ok - más de 1,000 movimientos: se leen y guardan todos');
  S = monta(db(), { metas: { code: 'PGRST205', message: 'no existe' } }); await S.loadAll(); assert.strictEqual(S.finOk, false); assert.strictEqual(S.data.fin.movimientos.length, 0);
  console.log('ok - sin las tablas nuevas la app abre igual');
  S = monta(db(), { metas: { code: '57014', message: 'tiempo agotado' } }); await assert.rejects(S.loadAll());
  console.log('ok - otro error se avisa, no se muestran saldos en cero');
  // Fotos de tickets: cada quien en su carpeta, y al borrar la cuenta se van antes que ella
  const pasos = []; let archivos = Array.from({ length: 1500 }, (_, i) => ({ name: i + '.jpg' })), negar = false;
  S = monta(db()); S.sb.storage = { from: (b) => ({ upload: async (r, x, o) => { pasos.push([b, r.replace(/\d+\.jpg$/, 'N.jpg'), o.contentType]); return {}; },
    list: async (c, o) => { assert.strictEqual(c, 'u'); return { data: archivos.slice(0, o.limit) }; },
    remove: async (rs) => { assert(rs.every((r) => r.startsWith('u/'))); if (negar) return { data: [] }; archivos = archivos.slice(rs.length); pasos.push('fotos'); return { data: rs }; } }) };
  S.sb.rpc = async () => { pasos.push('cuenta'); return {}; }; S.sb.auth = { signOut: async () => ({}) };
  assert(/^u\/m1-\d+\.jpg$/.test(await S.subirTicket('m1', {})));
  negar = true; await assert.rejects(S.deleteAccount(), /fotos/); assert(!pasos.includes('cuenta'), 'si las fotos no se borran, la cuenta sigue'); negar = false; S.user = { id: 'u' };
  await S.deleteAccount(); assert.deepStrictEqual(pasos, [['tickets', 'u/m1-N.jpg', 'image/jpeg'], 'fotos', 'fotos', 'cuenta']); assert.strictEqual(archivos.length, 0);
  console.log('ok - tickets: carpeta propia y se borran antes que la cuenta');
})().catch((e) => { console.error(e); process.exit(1); });
