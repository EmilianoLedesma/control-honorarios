/* Verificación anti-bots opcional con Cloudflare Turnstile (gratis, sin rastreo publicitario).
 * Solo se activa si CONFIG.TURNSTILE_SITE_KEY tiene valor; si no, no carga nada de terceros. */
(function (root) {
  'use strict';
  let token = null, widget = null, cargando = null;
  const key = () => (root.CONFIG && root.CONFIG.TURNSTILE_SITE_KEY) || '';

  function cargar() {
    if (root.turnstile) return Promise.resolve();
    if (cargando) return cargando;
    cargando = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true; s.onload = () => ok(); s.onerror = () => { cargando = null; mal(new Error('No se pudo cargar la verificación')); };
      document.head.appendChild(s);
    });
    return cargando;
  }

  const Captcha = {
    enabled: () => !!key(),
    /** Contenedor que se inserta antes del botón del formulario. */
    html: () => (key() ? '<div class="captcha" id="captcha-box" aria-label="Verificación de seguridad"></div>' : ''),
    /** Dibuja el widget en #captcha-box (llamar después de insertar el HTML). */
    async mount() {
      token = null; widget = null;
      const box = document.getElementById('captcha-box'); if (!box) return;
      try { await cargar(); } catch (e) { box.textContent = 'No se pudo cargar la verificación de seguridad. Revisa tu conexión y recarga la página.'; return; }
      if (!document.getElementById('captcha-box')) return;
      widget = root.turnstile.render('#captcha-box', {
        sitekey: key(), theme: 'auto', language: 'es-mx',
        callback: (t) => { token = t; }, 'expired-callback': () => { token = null; }, 'error-callback': () => { token = null; },
      });
    },
    /** Token vigente (un solo uso) o null. */
    token: () => token,
    reset() { token = null; if (widget != null && root.turnstile) { try { root.turnstile.reset(widget); } catch (e) { /* ya no existe */ } } },
  };
  root.Captcha = Captcha;
})(typeof self !== 'undefined' ? self : this);
