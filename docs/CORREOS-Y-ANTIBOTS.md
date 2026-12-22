# Correos y protección anti-bots (gratis)

Dos cosas que importan cuando la app la usa más gente: que **lleguen los correos** de confirmación y recuperar contraseña, y que **no se llene de cuentas falsas**. Ambas se resuelven sin costo y sin tocar el código de la app más allá de lo que ya está.

## 1. Correos de acceso (SMTP propio)

**Es indispensable antes de abrir la app a otras personas.** El envío de correos de Supabase por defecto es solo para pruebas: únicamente entrega a correos que son miembros de tu organización en Supabase, y máximo 2 por hora para todo el proyecto. Sin SMTP propio, alguien más que se registre no recibe el correo de confirmación ni el de recuperar contraseña, y desde junio de 2026 los proyectos gratis nuevos que lo usan ya no pueden editar las plantillas. Con un SMTP propio el límite sube (30 por hora al activarlo, ajustable) y puedes personalizar el texto.

Opciones gratuitas permanentes:

| Servicio | Gratis | Nota |
|---|---|---|
| Brevo | 300 correos al día | La más holgada. Host `smtp-relay.brevo.com`, puerto 587. |
| Resend | 3,000 al mes, 100 al día | La configuración más simple; conviene verificar un dominio propio. |

Pasos (cualquiera de las dos):
1. Crea la cuenta en el servicio y verifica el remitente (idealmente un dominio propio; mejora que no caiga en spam).
2. En Supabase: Authentication → Emails → SMTP Settings → activar *Custom SMTP* y pegar host, puerto, usuario y contraseña SMTP del servicio.
3. En Supabase: Authentication → Rate Limits, ajusta correos por hora a un valor acorde.
4. Edita las plantillas en español (Authentication → Emails → Templates).

Las credenciales SMTP viven **solo en Supabase**, nunca en este repositorio.

## 2. Verificación anti-bots (Cloudflare Turnstile)

La app ya la soporta, pero está **apagada** hasta que configures la clave. Cuando está activa aparece en *Entrar*, *Crear cuenta* y *Recuperar contraseña*.

1. Cloudflare → Turnstile → crear un widget. Agrega como dominio el de la app (`control-honorarios…workers.dev` o tu dominio propio). Ojo: Turnstile solo acepta la clave en los dominios que listes, así que las vistas previas con otro dominio no la pasarán.
2. Copia la **clave secreta** en Supabase: Authentication → Attack Protection (CAPTCHA) → proveedor Turnstile.
3. Copia la **clave de sitio** (pública) en la variable de entorno `TURNSTILE_SITE_KEY` del proyecto en Cloudflare (la misma pantalla donde están `SUPABASE_URL` y `SUPABASE_ANON_KEY`) y vuelve a desplegar.

**Orden importante:** activa primero la clave de sitio en la app y después el captcha en Supabase. Si lo activas en Supabase antes, nadie podrá entrar hasta que la app envíe el token.

**Advertencia sobre la app móvil:** el captcha de Supabase aplica a todos los accesos, también a los de la app Android, que hoy no envía token. Si lo activas en Supabase, la app móvil dejará de poder entrar y crear cuenta hasta que se le agregue la verificación (Turnstile en una WebView). No lo actives en Supabase mientras la app móvil siga en uso, o primero hay que resolverlo allá.

Para probar en local: `TURNSTILE_SITE_KEY` en tu `.env` y `npm run dev`. Cloudflare publica claves de prueba que siempre pasan.

## Recordatorios por correo (no incluido)

Un aviso automático "te toca declarar" por correo requiere un proceso en el servidor (función programada + una clave con permisos amplios + consentimiento de cada usuario). Por ahora la app ya ofrece el recordatorio en el calendario del propio teléfono (botón *Agregar recordatorio al calendario* en Declarar), que no necesita servidor ni compartir el correo. Si más adelante se quiere, la ruta gratuita es una Edge Function de Supabase programada con pg_cron enviando por Brevo o Resend, con opción de activarlo en Ajustes.
