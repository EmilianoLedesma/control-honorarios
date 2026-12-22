// Pruebas de los encabezados de seguridad.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { headers, huellas } = require('../scripts/headers.js');
const t = (n, fn) => { fn(); console.log('ok -', n); };
const web = path.join(__dirname, '..', 'web');
const paginas = ['index.html', 'app/index.html', 'privacidad/index.html', 'borrar-cuenta/index.html'].map((f) => fs.readFileSync(path.join(web, f), 'utf8'));

t('huella conocida', () => assert.deepStrictEqual(huellas("<script>alert('Hello, world.');</script>"), ["'sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng='"]));
t('sin captcha no se permite ningún sitio de scripts ajeno', () => {
  const h = headers(paginas, 'https://x.supabase.co', false);
  assert(/connect-src 'self' https:\/\/x\.supabase\.co;/.test(h)); assert(!/cloudflare/.test(h)); assert(/frame-src 'none'/.test(h));
  assert(!/script-src[^;]*unsafe/.test(h));
});
t('con captcha se permite Turnstile en scripts y marcos', () => assert.strictEqual((headers(paginas, 'https://x.supabase.co', true).match(/challenges\.cloudflare\.com/g) || []).length, 2));
t('ninguna línea pasa del límite de 2,000 caracteres de Cloudflare', () => headers(paginas, 'https://x.supabase.co', true).split('\n').forEach((l) => assert(l.length < 2000)));
t('ninguna página usa eventos en línea ni scripts de otro sitio', () => paginas.forEach((h) => { assert(!/\son(click|load|error|submit)=/i.test(h)); assert(!/<script[^>]+src="https?:/i.test(h)); }));
