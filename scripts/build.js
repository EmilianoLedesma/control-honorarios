#!/usr/bin/env node
// Copia la app a dist/ e inyecta SUPABASE_URL y SUPABASE_ANON_KEY desde variables de entorno o .env
// Uso: node scripts/build.js   (Cloudflare: Build Command = node scripts/build.js, salida en dist/)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), src = path.join(root, 'web'), out = path.join(root, 'dist');

// .env local (opcional). Las variables ya definidas en el entorno (Cloudflare) tienen prioridad.
try {
  for (const l of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch (e) { /* sin .env */ }

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
if (!url || !key) { console.error('Faltan SUPABASE_URL y/o SUPABASE_ANON_KEY (variables de entorno o archivo .env).'); process.exit(1); }
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)) { console.error('SUPABASE_URL no parece una URL de Supabase (https://xxxx.supabase.co).'); process.exit(1); }
try {
  const p = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64').toString());
  if (p.role === 'service_role') { console.error('Esa es la clave service_role. Usa la clave anon/publishable.'); process.exit(1); }
} catch (e) { /* las claves "sb_publishable_..." no son JWT: está bien */ }
if (/^sb_secret_/.test(key)) { console.error('Esa es una clave secret. Usa la anon/publishable.'); process.exit(1); }

// Clave PÚBLICA de Cloudflare Turnstile (opcional). Sin ella, la verificación anti-bots queda apagada.
const ts = (process.env.TURNSTILE_SITE_KEY || '').trim();
// La clave secreta empieza igual pero es más larga (35 caracteres contra 24 o menos): se rechaza por longitud.
if (ts && !/^[0-3]x[0-9A-Za-z_-]{18,26}$/.test(ts)) { console.error('TURNSTILE_SITE_KEY no parece una clave de sitio de Turnstile. Usa la clave de sitio (pública), no la secreta.'); process.exit(1); }

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'app', 'manifest.webmanifest', 'css', 'js', 'vendor', 'fonts', 'icons', 'img', 'privacidad', 'borrar-cuenta', 'robots.txt', 'sw.js']) fs.cpSync(path.join(src, f), path.join(out, f), { recursive: true });
fs.writeFileSync(path.join(out, 'js', 'config.js'),
  'window.CONFIG = ' + JSON.stringify(Object.assign({ SUPABASE_URL: url.replace(/\/$/, ''), SUPABASE_ANON_KEY: key }, ts ? { TURNSTILE_SITE_KEY: ts } : {}), null, 2) + ';\n');
const { headers } = require('./headers.js');
const paginas = ['index.html', 'app/index.html', 'privacidad/index.html', 'borrar-cuenta/index.html'].map((f) => fs.readFileSync(path.join(out, f), 'utf8'));
fs.writeFileSync(path.join(out, '_headers'), headers(paginas, url, !!ts));
console.log('Listo: dist/ generado con tu configuración de Supabase.');
