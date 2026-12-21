/* Datos de tu proyecto de Supabase.
 * Los encuentras en Supabase > Project Settings > API (o "Connect").
 * La clave "anon" / "publishable" es pública por diseño: tus datos los protege
 * la seguridad por fila de schema.sql, no el secreto de esta clave.
 * NUNCA pegues aquí la clave "service_role" ni la "secret". */
window.CONFIG = {
  SUPABASE_URL: 'https://TU-PROYECTO.supabase.co',
  SUPABASE_ANON_KEY: 'PEGA_AQUI_TU_CLAVE_ANON_O_PUBLISHABLE',
  // Opcional: clave de sitio (pública) de Cloudflare Turnstile. Vacía = sin verificación anti-bots.
  TURNSTILE_SITE_KEY: '',
};
