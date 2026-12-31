// Pruebas del aviso de versión nueva. Transpila version.ts con el TypeScript del proyecto.
const assert = require('assert'), fs = require('fs'), path = require('path'), ts = require('typescript');
const src = fs.readFileSync(path.join(__dirname, '../src/lib/version.ts'), 'utf8');
const m = { exports: {} };
new Function('module', 'exports', ts.transpileModule(src, { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText)(m, m.exports);
const { masNueva, apkNuevo } = m.exports;

assert(masNueva('1.10.0', '1.9.2')); assert(masNueva('v2.0.0', '1.9.9')); assert(masNueva('1.1.1', '1.1.0'));
assert(!masNueva('1.1.0', '1.1.0')); assert(!masNueva('1.0.9', '1.1.0')); assert(!masNueva('beta', '1.0.0')); assert(!masNueva('1.2', '1.0.0'));
const base = 'https://github.com/EmilianoLedesma/control-honorarios/releases/download/';
const rel = (tag, url) => ({ tag_name: tag, assets: [{ name: 'notas.txt', browser_download_url: base + 'x' }, { name: 'a.apk', browser_download_url: url }] });
assert.deepStrictEqual(apkNuevo(rel('v1.2.0', base + 'v1.2.0/a.apk'), '1.1.0'), { version: '1.2.0', url: base + 'v1.2.0/a.apk' });
assert.strictEqual(apkNuevo(rel('v1.1.0', base + 'v1.1.0/a.apk'), '1.1.0'), null);
assert.strictEqual(apkNuevo(rel('v1.2.0', 'https://malo.example/a.apk'), '1.1.0'), null, 'no acepta otro sitio');
assert.strictEqual(apkNuevo({ tag_name: 'v1.2.0', assets: [] }, '1.1.0'), null, 'release sin APK');
assert.strictEqual(apkNuevo({ message: 'rate limit' }, '1.1.0'), null); assert.strictEqual(apkNuevo(null, '1.1.0'), null);
console.log('ok - version.test.js');
