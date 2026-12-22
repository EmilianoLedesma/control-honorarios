// Arma el archivo _headers que Cloudflare aplica a todo el sitio (encabezados de seguridad).
const crypto = require('crypto');

/** Huellas SHA-256 de los <script> escritos dentro del HTML: solo esos pueden ejecutarse en línea. */
function huellas(html) {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => "'sha256-" + crypto.createHash('sha256').update(m[1].replace(/\r\n?/g, '\n')).digest('base64') + "'");
}

/** htmls: contenido de cada página; supabase: URL del proyecto; turnstile: true si el captcha está activo. */
function headers(htmls, supabase, turnstile) {
  const ts = turnstile ? ' https://challenges.cloudflare.com' : '';
  const csp = [
    "default-src 'none'",
    "script-src 'self' " + [...new Set(htmls.flatMap(huellas))].join(' ') + ts,
    "style-src 'self' 'unsafe-inline'", // hay atributos style="" en las vistas
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self' " + new URL(supabase).origin,
    "manifest-src 'self'",
    "worker-src 'self'",
    'frame-src ' + (ts ? ts.trim() : "'none'"),
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
  return ['/*',
    'Content-Security-Policy: ' + csp,
    'X-Content-Type-Options: nosniff',
    'X-Frame-Options: DENY',
    'Referrer-Policy: strict-origin-when-cross-origin',
    'Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()',
    'Strict-Transport-Security: max-age=31536000',
  ].join('\n  ') + '\n';
}
module.exports = { headers, huellas };
