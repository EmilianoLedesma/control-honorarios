/* Acciones: arranque, acceso, ventanas de captura, importación y exportación. */
(function (root) {
  'use strict';
  const A = root.App;
  const { ui, esc, money, todayStr, S, cfg, clis, cliById } = A;
  const { montos } = Calc;
  const $ = (s, r) => (r || document).querySelector(s);
  const TABS = [['resumen', 'Inicio'], ['dinero', 'Dinero'], ['facturas', 'Facturas'], ['declaracion', 'Declarar'], ['ajustes', 'Ajustes']];
  // Pantallas que no tienen pestaña propia y qué pestaña se marca mientras estás en ellas
  const PADRE = { borrador: 'facturas', clientes: 'facturas' };
  const ICONS = {
    resumen: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
    facturas: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    dinero: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3"/><path d="M4 7.5V17a2.5 2.5 0 0 0 2.5 2.5H20V8H6.5"/><path d="M16 13.8h.01"/>',
    declaracion: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M9 14.5l2 2 4-4"/>',
    ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  };
  const KEYS = TABS.map((t) => t[0]).concat(Object.keys(PADRE));
  let ready = false, recovering = false;

  // ---------------------------------------------------------------- utilidades
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 4200);
  }
  async function guarded(fn, msg) {
    try { const r = await fn(); return r === undefined ? true : r; } catch (e) {
      console.error(e);
      toast((msg || 'No se pudo guardar') + ': ' + ((e && e.message) || e));
      return undefined;
    }
  }
  let lastFocus = null;
  function modal(html) {
    if (!$('#modal-root .sheet')) lastFocus = document.activeElement;
    $('#modal-root').innerHTML = '<div class="scrim" data-act="scrim"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="dlg-t">' + html + '</div></div>';
    const t = $('#modal-root h2, #modal-root h3'); if (t) t.id = 'dlg-t';
    document.body.style.overflow = 'hidden';
    const first = $('#modal-root input:not([disabled]):not([type=hidden]), #modal-root select:not([disabled]), #modal-root textarea') || $('#modal-root button');
    if (first) first.focus();
  }
  const closeModal = () => {
    $('#modal-root').innerHTML = ''; document.body.style.overflow = '';
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus(); lastFocus = null;
  };
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copiado'); } catch (e) {
      modal('<h3>Copia este texto</h3><textarea id="cp-ta" rows="8" readonly>' + esc(text) + '</textarea><footer><button class="btn primary" data-act="closeModal">Cerrar</button></footer>');
      const ta = $('#cp-ta'); if (ta) ta.select();
    }
  }
  function download(nombre, texto, mime) {
    const url = URL.createObjectURL(new Blob([texto], { type: mime }));
    const a = document.createElement('a');
    a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const num = (id) => { const v = parseFloat($('#' + id).value); return isNaN(v) ? 0 : v; };

  // ---------------------------------------------------------------- pintar
  function banner() {
    const b = $('#banner');
    if (Store.mode === 'memory') {
      b.innerHTML = '<div class="banner warn" role="region" aria-label="Modo demostración"><span>Estás viendo <strong>datos de ejemplo</strong>. Nada se guarda.</span><button class="btn small" data-act="salirDemo">Salir del ejemplo</button></div>';
    } else b.innerHTML = '';
  }
  function render() {
    document.body.classList.toggle('sin-sesion', !ready);
    const tabs = $('#tabs');
    if (!ready) { tabs.hidden = true; $('#fab').hidden = true; $('#acct').hidden = true; return; }
    const ac = $('#acct'); ac.hidden = false;
    $('#acct-t').textContent = Store.mode === 'remote' ? ((Store.user && Store.user.email) || 'Cuenta') : 'Ejemplo';
    tabs.hidden = false;
    tabs.innerHTML = TABS.map(([k, t]) => '<button data-act="tab" data-tab="' + k + '"' + ((PADRE[ui.tab] || ui.tab) === k ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[k] + '</svg><span>' + t + '</span></button>').join('');
    // Botón principal: factura en Facturas, gasto en Dinero y, en Inicio, lo que la persona ya use.
    const conFac = !!(S().clientes.length || S().facturas.length), fin = Dinero.activo(), fab = $('#fab');
    const quien = ui.tab === 'facturas' && conFac ? ['nuevaFactura', 'Factura'] : ui.tab === 'dinero' && fin ? ['nuevoMov', 'Gasto'] : ui.tab === 'resumen' && conFac ? (fin ? ['registrar', 'Registrar'] : ['nuevaFactura', 'Factura']) : null;
    fab.hidden = !quien; if (quien) { fab.dataset.act = quien[0]; fab.lastChild.textContent = quien[1]; }
    document.title = 'Diecisiete · ' + (TABS.find((x) => x[0] === (PADRE[ui.tab] || ui.tab)) || [])[1];
    banner();
    const fn = { resumen: A.vResumen, facturas: A.vFacturas, declaracion: A.vDeclaracion, borrador: A.vBorrador, clientes: A.vClientes, dinero: Dinero.vDinero, ajustes: A.vAjustes }[ui.tab] || A.vResumen;
    const v = $('#view'), cambio = prevTab !== ui.tab;
    prevTab = ui.tab;
    v.dataset.tab = ui.tab;
    v.classList.toggle('enter', cambio);   // la animación de entrada solo al cambiar de pestaña
    v.innerHTML = fn();
    v.classList.toggle('centrado', !!v.querySelector('.start'));   // pantallas casi vacías: contenido al centro
    if (ui.tab === 'dinero') Dinero.alPintar();
    if (cambio) countUp();
  }
  let prevTab = null;
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // El monto del héroe sube desde cero; al terminar se restaura el HTML original
  function countUp() {
    const el = $('#view .amount[data-v]');
    if (!el || reduceMotion()) return;
    const to = Number(el.dataset.v) || 0, html = el.innerHTML;
    if (!to) return;
    const F = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
    const t0 = performance.now(), D = 900;
    const step = (t) => {
      if (!el.isConnected) return;
      const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3);
      if (k >= 1) { el.innerHTML = html; return; }
      const txt = F.format(to * e), i = txt.lastIndexOf('.');
      el.innerHTML = i < 0 ? esc(txt) : esc(txt.slice(0, i)) + '<small>' + esc(txt.slice(i)) + '</small>';
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // Transición suave entre pestañas donde el navegador la soporta
  function swap(fn) { if (document.startViewTransition && !reduceMotion()) document.startViewTransition(fn); else fn(); }
  function fromHash() { const h = location.hash.slice(1); if (KEYS.includes(h)) ui.tab = h; }
  function go(tab) { ui.tab = tab; if (location.hash !== '#' + tab) location.hash = tab; else render(); window.scrollTo(0, 0); const v = $('#view'); if (v) v.focus({ preventScroll: true }); }

  // ---------------------------------------------------------------- acceso
  function showSetup() {
    ready = false; render();
    $('#view').innerHTML = '<section class="panel login" style="max-width:640px"><h2>Falta conectar tu base de datos</h2>' +
      '<p>Abre <code>js/config.js</code> y pega la URL y la clave pública de tu proyecto de Supabase. Los pasos completos están en el README.</p>' +
      '<p class="muted">Mientras tanto puedes recorrer la app con datos de ejemplo. No se guarda nada.</p>' +
      '<div class="row"><button class="btn primary" data-act="demo">Ver con datos de ejemplo</button></div></section>';
  }
  const CAPTCHA_EN = ['f-login', 'f-signup', 'f-forgot'];
  const MSG_CAPTCHA = 'Falta completar la verificación de seguridad. Inténtalo de nuevo.';
  async function tokenCaptcha() {
    if (!Captcha.enabled()) return null;
    const t = await Captcha.wait(); if (!t) throw new Error(MSG_CAPTCHA);
    return t;
  }
  // ---- Acceso: una sola estructura para entrar, crear cuenta y recuperar contraseña
  function authView(id, titulo, sub, campos, boton, msg, ok, pie) {
    ready = false; render();
    $('#view').innerHTML = '<div class="auth">' +
      '<aside class="auth-art" aria-hidden="true"><div class="auth-brand"><i></i>Diecisiete</div>' +
      '<p class="auth-slogan">Cobra.<br><em>Aparta.</em><br>Declara.</p><p class="auth-sub">ISR e IVA de RESICO, mes a mes.</p></aside>' +
      '<section class="panel auth-card"><h2>' + esc(titulo) + '</h2>' + 
      '<form id="' + id + '" class="auth-form">' + campos +
      (msg ? '<div class="callout' + (ok ? '' : ' warn') + '" role="' + (ok ? 'status' : 'alert') + '">' + esc(msg) + '</div>' : '') +
      (CAPTCHA_EN.includes(id) ? Captcha.html() : '') +
      '<button class="btn primary big" type="submit">' + esc(boton) + '</button></form>' + (pie || '') + '</section></div>';
    const f = $('#' + id + ' input:not([type=hidden])'); if (f && !msg) f.focus();
    if (CAPTCHA_EN.includes(id)) Captcha.mount();
  }
  const mailField = (id, val) => '<div class="field"><label for="' + id + '">Correo</label><input id="' + id + '" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" required value="' + esc(val || '') + '"></div>';
  const passField = (id, lbl, ac, extra) => '<div class="field"><label for="' + id + '">' + lbl + '</label><div class="pw"><input id="' + id + '" type="password" autocomplete="' + ac + '"' + (extra || '') + ' required>' +
    '<button type="button" class="pw-t" data-act="verPass" aria-pressed="false" aria-label="Mostrar contraseña">Mostrar</button></div></div>';
  function showLogin(msg, mail, ok) {
    authView('f-login', 'Entrar', '', mailField('l-mail', mail) + passField('l-pass', 'Contraseña', 'current-password'), 'Entrar', msg, ok,
      '<div class="auth-links"><button type="button" class="lnk" data-act="verRegistro">Crear cuenta</button><button type="button" class="lnk" data-act="verOlvide">Olvidé mi contraseña</button></div>');
  }
  const pieVolver = '<div class="auth-links"><button type="button" class="lnk" data-act="verLogin">Ya tengo cuenta</button></div>';
  function showAuth(id, titulo, sub, campos, boton, msg, ok) { authView(id, titulo, sub, campos, boton, msg, ok, pieVolver); }
  const campoMail = mailField('a-mail');
  const campoPass = (lbl) => passField('a-pass', lbl, 'new-password', ' minlength="8"');
  const avisoPriv = '<div class="hint"><strong>Aviso de privacidad (resumen).</strong> Responsable: Emiliano Ledesma. Usamos tu correo y los datos fiscales y de tus finanzas que captures solo para darte el servicio y calcular tus pagos. No los vendemos ni los transferimos; los procesan Supabase y Cloudflare. Puedes exportar, corregir o borrar todo desde Ajustes. Domicilio, contacto y detalle en el <a href="../privacidad/" target="_blank" rel="noopener">aviso completo</a>.</div>' +
    '<label class="check"><input type="checkbox" id="a-priv" required><span>Leí el aviso de privacidad y acepto el tratamiento de mis datos, incluidos los financieros, para esas finalidades.</span></label>';
  const showSignup = (msg, ok) => showAuth('f-signup', 'Crea tu cuenta', 'Gratis. Tus datos son solo tuyos.', campoMail + campoPass('Contraseña (mínimo 8 caracteres)') + avisoPriv, 'Crear cuenta', msg, ok);
  const showForgot = (msg, ok) => showAuth('f-forgot', 'Recupera tu contraseña', 'Te enviamos un enlace al correo de tu cuenta.', campoMail, 'Enviar enlace', msg, ok);
  const showNewPass = (msg) => showAuth('f-newpass', 'Elige una contraseña nueva', '', campoPass('Nueva contraseña (mínimo 8 caracteres)'), 'Guardar contraseña', msg);
  const authMsg = (e) => {
    const m = String((e && e.message) || e);
    if (/already registered/i.test(m)) return 'Ese correo ya tiene cuenta. Entra o recupera tu contraseña.';
    if (/password/i.test(m) && /(least|short|weak)/i.test(m)) return 'La contraseña es muy débil o muy corta (mínimo 8 caracteres).';
    if (/not authorized/i.test(m)) return 'Por ahora no podemos enviar correos a esa dirección. Inténtalo más tarde.';
    if (/rate limit|too many/i.test(m)) return 'Demasiados intentos. Espera unos minutos.';
    if (/captcha/i.test(m) && m !== MSG_CAPTCHA) return 'No pasó la verificación de seguridad. Inténtalo de nuevo.';
    return m;
  };
  async function authSubmit(form, fn) {
    const btn = $('button[type=submit]', form); btn.disabled = true; btn.textContent = 'Un momento…';
    try { await fn(); } catch (e) { btn.disabled = false; return authMsg(e); }
  }
  async function signup(form) {
    const mail = $('#a-mail', form).value.trim(), pass = $('#a-pass', form).value;
    if (!$('#a-priv', form).checked) { showSignup('Para crear tu cuenta acepta el aviso de privacidad.'); $('#a-mail').value = mail; return; }
    let conSesion = false;
    const err = await authSubmit(form, async () => { conSesion = await Store.signUp(mail, pass, await tokenCaptcha()); });
    if (err) { showSignup(err); $('#a-mail').value = mail; return; }
    if (conSesion) await start(); else showLogin('Te enviamos un correo para confirmar tu cuenta. Ábrelo y luego entra aquí.', mail, true);
  }
  async function forgot(form) {
    const mail = $('#a-mail', form).value.trim();
    const err = await authSubmit(form, async () => Store.resetPassword(mail, await tokenCaptcha()));
    if (err) { showForgot(err); $('#a-mail').value = mail; } else showForgot('Si ese correo tiene cuenta, te enviamos un enlace para cambiar la contraseña.', true);
  }
  async function newPass(form) {
    const pass = $('#a-pass', form).value;
    const err = await authSubmit(form, () => Store.updatePassword(pass));
    if (err) { showNewPass(err); return; }
    recovering = false; toast('Contraseña actualizada'); await start();
  }
  async function deleteAccount(b) {
    b.disabled = true;
    const ok = await guarded(() => Store.deleteAccount(), 'No se pudo borrar la cuenta');
    if (ok === undefined) { b.disabled = false; return; }
    closeModal(); showLogin('Tu cuenta y todos tus datos se borraron.', '', true);
  }
  function askDeleteAccount() {
    const mail = (Store.user && Store.user.email) || '';
    modal('<h3>Borrar mi cuenta</h3><p>Se borran para siempre tu cuenta, tus clientes, tus facturas y todo lo que llevas en Dinero. No se puede deshacer. Antes descarga tu respaldo (JSON) en Ajustes.</p>' +
      '<label class="field"><span>Escribe <strong>' + esc(mail) + '</strong> para confirmar</span><input id="del-mail" autocomplete="off" autocapitalize="off"></label>' +
      '<footer><button type="button" class="btn" data-act="closeModal">Cancelar</button><button type="button" class="btn danger" id="del-go" data-act="delCuenta" disabled>Borrar todo</button></footer>');
    $('#del-mail').addEventListener('input', (e) => { $('#del-go').disabled = e.target.value.trim().toLowerCase() !== mail.toLowerCase(); });
  }
  async function login(form) {
    const mail = $('#l-mail', form).value.trim(), pass = $('#l-pass', form).value;
    const btn = $('button[type=submit]', form); btn.disabled = true; btn.textContent = 'Entrando…';
    try { await Store.signIn(mail, pass, await tokenCaptcha()); await start(); } catch (e) {
      const m = String((e && e.message) || e);
      showLogin(m === MSG_CAPTCHA ? m : /captcha/i.test(m) ? authMsg(e) : /email not confirmed/i.test(m) ? 'Falta confirmar tu correo. Abre el enlace que te enviamos (revisa también spam).' : /invalid login/i.test(m) ? 'Correo o contraseña incorrectos.' : 'No se pudo entrar: ' + m, mail);
    }
  }
  async function start() { await Store.loadAll(); ready = true; fromHash(); render(); }
  async function boot() {
    fromHash();
    const q = new URLSearchParams(location.search);
    if (q.has('demo')) { ACT.demo(); return; }  // enlace de la landing: recorrer con datos de ejemplo
    if (!Store.configured()) { showSetup(); return; }
    // El enlace del correo de recuperación abre una sesión temporal: pedir contraseña nueva antes de entrar.
    Store.onRecovery = () => { recovering = true; showNewPass(); };
    try { const u = await Store.initRemote(); if (recovering) return; if (!u) { if (q.has('registro')) showSignup(); else showLogin(); return; } await start(); } catch (e) {
      console.error(e);
      $('#view').innerHTML = '<section class="panel"><h2>No pude conectar con Supabase</h2><p class="muted">' + esc((e && e.message) || e) + '</p>' +
        '<p>Revisa la URL y la clave en <code>js/config.js</code>, y que tu proyecto no esté pausado (se reactiva desde el panel de Supabase).</p></section>';
    }
  }

  // ---------------------------------------------------------------- datos de ejemplo
  function demoData() {
    const c = Calc.config({});
    const cl = { id: 'demo-c1', nombre: 'Plantel de ejemplo (organismo público)', rfc: 'AAA010101AAA', cp: '76000', regimen: '603', uso_cfdi: 'G03', ret_isr: true, ret_iva: true, notas: '' };
    const p2 = (n) => String(n).padStart(2, '0');
    const hace = (n) => { let m = todayStr().slice(0, 7); while (n-- > 0) m = Calc.prevMes(m); return m; };
    const fac = (i, atras, monto, cobrada) => {
      const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - atras);
      const y = d.getFullYear(), m = p2(d.getMonth() + 1);
      const mo = montos(monto, { retIsrOn: true, retIvaOn: true }, c);
      return { id: 'demo-f' + i, cliente_id: cl.id, cliente_nombre: cl.nombre, cliente_rfc: cl.rfc, folio: String(i), fecha: y + '-' + m + '-05', concepto: 'Desarrollo de software (ejemplo)', monto, iva_incluido: false, ret_isr_on: true, ret_iva_on: true, subtotal: mo.subtotal, iva: mo.iva, ret_isr: mo.retIsr, ret_iva: mo.retIva, total: mo.total, fecha_cobro: cobrada ? y + '-' + m + '-25' : null, cancelada: false, uuid_cfdi: null, origen: 'manual', notas: '', sat: { formaPago: '03', metodoPago: 'PUE', claveProd: '', claveUnidad: 'E48' } };
    };
    return { settings: { nombre: 'Ejemplo', rfc: '', cp: '76900' }, clientes: [cl], facturas: [fac(1, 3, 23000, true), fac(2, 2, 23000, true), fac(3, 1, 23000, true), fac(4, 0, 23000, false)], meses: [3, 2].map((n) => { const m = hace(n); return { mes: m, iva_acreditable: 0, declarada: true, fecha_presentacion: Calc.nextMes(m) + '-12', fecha_pago: Calc.nextMes(m) + '-12', monto_pagado: 1226.66, num_operacion: '' }; }), fin: Dinero.demo() };
  }

  // ---------------------------------------------------------------- factura
  function nextFolio() {
    const n = S().facturas.map((f) => f.folio).filter((x) => /^\d+$/.test(x)).map(Number);
    return String((n.length ? Math.max.apply(null, n) : 0) + 1);
  }
  const optList = (obj, sel) => Object.keys(obj).map((k) => '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(k + ' · ' + obj[k]) + '</option>').join('');

  function openFactura(id, pre, base) {
    const f = id ? S().facturas.find((x) => x.id === id) : null;
    const cl = clis();
    if (!f && !cl.length) { toast('Primero agrega un cliente.'); go('clientes'); return; }
    const xml = !!(f && f.uuid_cfdi);
    const v = f || Object.assign({ fecha: todayStr(), folio: nextFolio(), concepto: '', monto: '', iva_incluido: false, ret_isr_on: cl[0].ret_isr, ret_iva_on: cl[0].ret_iva, fecha_cobro: null, notas: '', cliente_id: cl[0].id, sat: {} }, pre || {});
    const sat = v.sat || {};
    const dis = xml ? ' disabled' : '';
    const huerfano = f && !cliById(f.cliente_id);
    modal('<h2>' + (f ? 'Editar factura' : 'Nueva factura') + '</h2>' +
      (xml ? '<div class="callout">Viene de un XML timbrado: cliente, fecha y montos ya no se editan.</div>' : '') +
      (base ? '<div class="callout">Copiada de tu factura ' + (base.folio ? '#' + esc(base.folio) + ' ' : '') + 'de ' + esc(Calc.mesLabel(Calc.mesDe(base.fecha))) + '. Revisa el concepto y el monto, y guarda.</div>' : '') +
      '<form id="f-factura" data-id="' + (f ? esc(f.id) : '') + '" style="display:grid;gap:14px"><div class="grid2">' +
      '<label class="field"><span>Cliente</span><select id="ff-cliente"' + dis + '>' + cl.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === v.cliente_id ? ' selected' : '') + '>' + esc(c.nombre) + '</option>').join('') + (huerfano ? '<option value="" selected>' + esc(f.cliente_nombre) + ' (ya no está en Clientes)</option>' : '') + '</select></label>' +
      '<label class="field"><span>Fecha de emisión</span><input id="ff-fecha" type="date" value="' + esc(v.fecha) + '" required' + dis + '></label>' +
      '<label class="field"><span>Folio</span><input id="ff-folio" value="' + esc(v.folio) + '"><span class="hint warn" id="ff-folio-w" role="status" hidden></span></label>' +
      '<label class="field"><span>Monto ($)</span><input id="ff-monto" type="number" min="0" step="0.01" inputmode="decimal" value="' + esc(v.monto) + '" required' + dis + '></label>' +
      '<label class="field" style="grid-column:1/-1"><span>Concepto</span><textarea id="ff-concepto">' + esc(v.concepto) + '</textarea></label></div>' +
      '<div style="display:grid;gap:6px">' +
      '<label class="field"><span>El monto que escribiste es…</span><select id="ff-modo"' + dis + '>' +
        [['sin', 'El honorario, antes de IVA'], ['incl', 'El total con IVA incluido'], ['neto', 'Lo que me depositan (neto)']].map(([k, t]) => '<option value="' + k + '"' + (k === (v.iva_incluido ? 'incl' : 'sin') ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
      '<label class="check"><input type="checkbox" id="ff-risr"' + (v.ret_isr_on ? ' checked' : '') + dis + '><span>Me retienen ISR (1.25 % si paga una persona moral)</span></label>' +
      '<label class="check"><input type="checkbox" id="ff-riva"' + (v.ret_iva_on ? ' checked' : '') + dis + '><span>Me retienen parte del IVA</span></label></div>' +
      '<div class="preview" id="ff-prev"></div>' +
      '<div class="grid2"><label class="check"><input type="checkbox" id="ff-pagada"' + (v.fecha_cobro ? ' checked' : '') + '><span>Ya me pagaron</span></label>' +
      '<label class="field"><span>Fecha del cobro</span><input id="ff-fcobro" type="date" value="' + esc(v.fecha_cobro || todayStr()) + '"></label></div>' +
      '<label class="field"><span>Notas</span><input id="ff-notas" value="' + esc(v.notas) + '"></label>' + (f && !f.cancelada ? mensajeBloque(f) : '') +
      '<details><summary>Datos para el facturador del SAT (opcional)</summary><div class="grid2" style="margin-top:10px">' +
      '<label class="field"><span>Forma de pago</span><select id="ff-forma">' + optList(A.FORMAS, sat.formaPago || '03') + '</select></label>' +
      '<label class="field"><span>Método de pago</span><select id="ff-metodo">' + optList(A.METODOS, sat.metodoPago || 'PUE') + '</select></label>' +
      '<label class="field"><span>Clave de producto o servicio</span><input id="ff-prod" value="' + esc(sat.claveProd || '') + '" placeholder="Búscala en el catálogo del SAT"></label>' +
      '<label class="field"><span>Clave de unidad</span><input id="ff-unidad" value="' + esc(sat.claveUnidad || 'E48') + '"></label></div>' +
      '<p class="hint">PUE solo si te pagan completo antes de que termine el mes en que facturas. Si no, PPD con forma de pago 99 y un complemento cuando te paguen.</p></details>' +
      '<footer><div class="left">' + (f ? '<button type="button" class="btn" data-act="toggleCancel" data-id="' + esc(f.id) + '">' + (f.cancelada ? 'Reactivar' : 'Marcar cancelada') + '</button>' +
        '<button type="button" class="btn danger" data-act="delAsk">Eliminar</button><span id="del-confirm" hidden>¿Seguro? <button type="button" class="btn danger small" data-act="delDo" data-id="' + esc(f.id) + '">Sí, eliminar</button></span>' : '') + '</div>' +
      '<button type="button" class="btn" data-act="closeModal">Cancelar</button><button type="submit" class="btn primary">Guardar</button></footer></form>');
    updatePrev(f); checkFolio();
  }
  // Correo listo para mandar la factura al cliente (mailto no puede adjuntar: el XML y el PDF los adjunta la persona)
  function mensajeBloque(f) {
    const m = Recurrente.mensajeCliente(f, S().settings.nombre, money), txt = m.asunto + '\n\n' + m.cuerpo;
    return '<details><summary>Mensaje para tu cliente</summary><div style="display:grid;gap:10px;margin-top:10px"><pre class="mensaje">' + esc(txt) + '</pre>' +
      '<div class="row"><button type="button" class="btn small" data-act="copy" data-v="' + esc(txt) + '">Copiar mensaje</button>' +
      '<a class="btn small" href="mailto:?subject=' + encodeURIComponent(m.asunto) + '&amp;body=' + encodeURIComponent(m.cuerpo) + '">Abrir correo</a></div>' +
      '<p class="hint">' + (f.uuid_cfdi ? 'Adjunta el XML y el PDF que descargaste del SAT.' : 'Esta factura aún no está timbrada. Tímbrala en el SAT e importa el XML antes de mandar el correo.') + '</p></div></details>';
  }
  // Aviso (no bloquea) si el folio ya lo usa otra factura
  function checkFolio() {
    const inp = $('#ff-folio'), w = $('#ff-folio-w'); if (!inp || !w) return;
    const id = $('#f-factura').dataset.id, val = inp.value.trim();
    const dup = val && S().facturas.find((x) => x.id !== id && String(x.folio).trim() === val);
    w.hidden = !dup;
    w.textContent = dup ? 'El folio ' + val + ' ya está en una factura de ' + dup.cliente_nombre + '. Puedes guardarlo igual.' : '';
  }
  // Montos según lo que el usuario dice que escribió (honorario, total con IVA o neto)
  function montosForm() {
    const modo = $('#ff-modo').value, o = { retIsrOn: $('#ff-risr').checked, retIvaOn: $('#ff-riva').checked }, monto = num('ff-monto');
    if (modo === 'neto') return Calc.desdeNeto(monto, o, cfg());
    return montos(monto, Object.assign({ ivaIncluido: modo === 'incl' }, o), cfg());
  }
  function updatePrev(f) {
    const box = $('#ff-prev'); if (!box) return;
    let m;
    if (f && f.uuid_cfdi) m = { subtotal: f.subtotal, iva: f.iva, retIsr: f.ret_isr, retIva: f.ret_iva, total: f.total };
    else m = montosForm();
    const r = (t, x, neg) => '<div><span>' + t + '</span><span class="num">' + (neg && x ? '− ' : '') + money(x) + '</span></div>';
    box.innerHTML = r('Honorario sin IVA', m.subtotal) + r('IVA', m.iva) + r('Retención de ISR', m.retIsr, true) + r('Retención de IVA', m.retIva, true) + '<div><strong>Te depositan</strong><strong class="num">' + money(m.total) + '</strong></div>' +
      (m.exacto === false ? '<p class="hint warn">No existe un honorario que dé exactamente ese neto al centavo; este es el más cercano.</p>' : '');
  }
  async function saveFacturaForm(form) {
    const id = form.dataset.id, f = id ? S().facturas.find((x) => x.id === id) : null;
    const xml = !!(f && f.uuid_cfdi);
    const selId = $('#ff-cliente').value;
    const cliente = cliById(selId) || (f && !selId ? { id: null, nombre: f.cliente_nombre, rfc: f.cliente_rfc } : null);
    if (!cliente) { toast('Elige un cliente.'); return; }
    const monto = num('ff-monto');
    if (!xml && !(monto > 0)) { toast('Escribe el monto de la factura.'); return; }
    const pagada = $('#ff-pagada').checked;
    const row = Object.assign({}, f || {}, {
      cliente_id: cliente.id, cliente_nombre: cliente.nombre, cliente_rfc: cliente.rfc || '',
      folio: $('#ff-folio').value.trim(), concepto: $('#ff-concepto').value.trim(), notas: $('#ff-notas').value.trim(),
      fecha_cobro: pagada ? ($('#ff-fcobro').value || todayStr()) : null,
      sat: { formaPago: $('#ff-forma').value, metodoPago: $('#ff-metodo').value, claveProd: $('#ff-prod').value.trim(), claveUnidad: $('#ff-unidad').value.trim() || 'E48' },
    });
    if (!xml) {
      const modo = $('#ff-modo').value, o = { ivaIncluido: modo === 'incl', retIsrOn: $('#ff-risr').checked, retIvaOn: $('#ff-riva').checked };
      const m = montosForm();
      // En modo neto se guarda el honorario ya calculado (sin IVA): no cambia el esquema de la base
      const montoGuardado = modo === 'neto' ? m.subtotal : monto;
      Object.assign(row, { fecha: $('#ff-fecha').value, monto: montoGuardado, iva_incluido: o.ivaIncluido, ret_isr_on: o.retIsrOn, ret_iva_on: o.retIvaOn, subtotal: m.subtotal, iva: m.iva, ret_isr: m.retIsr, ret_iva: m.retIva, total: m.total, origen: row.origen || 'manual' });
    }
    if (!f) { delete row.id; row.cancelada = false; }
    const ok = await guarded(() => Store.saveFactura(row));
    if (ok) { closeModal(); render(); toast('Factura guardada'); }
  }

  /** Cuánto guardar de este depósito, según la fecha en que se cobró. */
  function apartarDe(f, fecha) { return Calc.apartarDe(f, fecha, S().facturas, cfg(), { ivaAcreditable: Store.getMes(fecha.slice(0, 7)).iva_acreditable }); }
  function textoApartar(f, fecha) {
    const a = apartarDe(f, fecha);
    return a > 0 ? 'Aparta <strong>' + esc(money(a)) + '</strong> para el SAT. Te quedan <strong>' + esc(money(Calc.r2(f.total - a))) + '</strong>.' : 'No tienes que apartar nada de este depósito.';
  }
  function openCobro(id) {
    const f = S().facturas.find((x) => x.id === id); if (!f) return;
    modal('<h3>Registrar cobro</h3><p class="muted">' + esc(f.cliente_nombre) + ' · folio ' + esc(f.folio || '—') + ' · depósito ' + money(f.total) + '</p>' +
      '<form id="f-cobro" data-id="' + esc(id) + '" style="display:grid;gap:12px"><label class="field"><span>Fecha en que te pagaron</span><input id="fc-fecha" type="date" value="' + todayStr() + '" required></label>' +
      '<p class="apartar-de" id="fc-apartar" role="status">' + textoApartar(f, todayStr()) + '</p>' +
      '<p class="hint">El ISR y el IVA se declaran en el mes en que cobras, no en el mes en que facturas.</p>' +
      '<footer><button type="button" class="btn" data-act="closeModal">Cancelar</button><button type="submit" class="btn primary">Registrar</button></footer></form>');
  }

  // ---------------------------------------------------------------- cliente
  function openCliente(id) {
    const c = id ? cliById(id) : null;
    const v = c || { nombre: '', rfc: '', cp: '', regimen: '', uso_cfdi: 'G03', ret_isr: false, ret_iva: false, notas: '' };
    modal('<h2>' + (c ? 'Editar cliente' : 'Nuevo cliente') + '</h2><form id="f-cliente" data-id="' + (c ? esc(c.id) : '') + '" style="display:grid;gap:14px"><div class="grid2">' +
      '<label class="field" style="grid-column:1/-1"><span>Nombre o razón social (como en su constancia)</span><input id="fc-nombre" value="' + esc(v.nombre) + '" required></label>' +
      '<label class="field"><span>RFC</span><input id="fc-rfc" value="' + esc(v.rfc) + '" autocapitalize="characters" maxlength="13"></label>' +
      '<label class="field"><span>C.P. fiscal</span><input id="fc-cp" value="' + esc(v.cp) + '" inputmode="numeric" maxlength="5"></label>' +
      '<label class="field"><span>Régimen fiscal (clave)</span><input id="fc-reg" value="' + esc(v.regimen) + '" list="regs" placeholder="603"><datalist id="regs"><option value="601">General de Ley Personas Morales</option><option value="603">Personas Morales con Fines no Lucrativos</option><option value="612">Personas Físicas con Actividades Empresariales y Profesionales</option><option value="626">Régimen Simplificado de Confianza</option></datalist></label>' +
      '<label class="field"><span>Uso del CFDI</span><input id="fc-uso" value="' + esc(v.uso_cfdi) + '" placeholder="G03"></label></div>' +
      '<div style="display:grid;gap:6px"><label class="check"><input type="checkbox" id="fc-risr"' + (v.ret_isr ? ' checked' : '') + '><span>Me retiene ISR</span></label>' +
      '<label class="check"><input type="checkbox" id="fc-riva"' + (v.ret_iva ? ' checked' : '') + '><span>Me retiene parte del IVA</span></label>' +
      '<p class="hint">RFC de 12 caracteres es persona moral (empresa u organismo) y normalmente retiene. Confirma con su área administrativa qué te retienen.</p></div>' +
      '<label class="field"><span>Notas</span><input id="fc-notas" value="' + esc(v.notas) + '"></label>' +
      '<footer><div class="left">' + (c ? '<button type="button" class="btn danger" data-act="delAskC">Eliminar</button><span id="delc-confirm" hidden>¿Seguro? <button type="button" class="btn danger small" data-act="delDoC" data-id="' + esc(c.id) + '">Sí, eliminar</button></span>' : '') + '</div>' +
      '<button type="button" class="btn" data-act="closeModal">Cancelar</button><button type="submit" class="btn primary">Guardar</button></footer></form>');
  }
  async function saveClienteForm(form) {
    const id = form.dataset.id;
    const row = Object.assign({}, id ? cliById(id) : {}, {
      nombre: $('#fc-nombre').value.trim(), rfc: $('#fc-rfc').value.trim().toUpperCase(), cp: $('#fc-cp').value.trim(),
      regimen: $('#fc-reg').value.trim(), uso_cfdi: $('#fc-uso').value.trim() || 'G03',
      ret_isr: $('#fc-risr').checked, ret_iva: $('#fc-riva').checked, notas: $('#fc-notas').value.trim(),
    });
    if (!row.nombre) { toast('Escribe el nombre del cliente.'); return; }
    if (!id) delete row.id;
    const ok = await guarded(() => Store.saveCliente(row));
    if (ok) { closeModal(); render(); toast('Cliente guardado'); }
  }

  // ---------------------------------------------------------------- ajustes
  async function saveAjustes() {
    const tabla = [];
    for (let i = 0; $('#t-h-' + i); i++) tabla.push([num('t-h-' + i), num('t-p-' + i)]);
    tabla.sort((a, b) => a[0] - b[0]);
    const obj = { ...S().settings, nombre: $('#s-nombre').value.trim(), rfc: $('#s-rfc').value.trim().toUpperCase(), cp: $('#s-cp').value.trim(), limite: num('s-limite'), iva: num('s-iva'), retIsr: num('s-retisr'), retIva: num('s-retiva'), tabla };
    const ok = await guarded(() => Store.saveSettings(obj));
    if (ok !== undefined) { render(); toast('Ajustes guardados'); }
  }
  async function resetTasas() {
    const st = Object.assign({}, S().settings);
    ['limite', 'iva', 'retIsr', 'retIva', 'tabla'].forEach((k) => delete st[k]);
    const ok = await guarded(() => Store.saveSettings(st));
    if (ok !== undefined) { render(); toast('Tasas restablecidas'); }
  }

  // ---------------------------------------------------------------- importar y exportar
  async function importFiles(files) {
    const out = [], c = cfg();
    for (const file of files) {
      try {
        const r = Cfdi.parse(await file.text());
        if (r.error) { out.push({ ok: false, name: file.name, msg: r.error }); continue; }
        if (S().facturas.some((f) => f.uuid_cfdi === r.uuid)) { out.push({ ok: null, name: file.name, msg: 'Ya estaba importada.' }); continue; }
        const rfcSet = (S().settings.rfc || '').toUpperCase();
        const aviso = rfcSet && r.emisorRfc && r.emisorRfc.toUpperCase() !== rfcSet ? ' El emisor no coincide con tu RFC de Ajustes.' : '';
        let cl = r.receptor && S().clientes.find((x) => x.rfc && x.rfc.toUpperCase() === r.receptor.rfc.toUpperCase());
        if (!cl && r.receptor) cl = await Store.saveCliente({ nombre: r.receptor.nombre || r.receptor.rfc, rfc: r.receptor.rfc, cp: r.receptor.cp, regimen: r.receptor.regimen, uso_cfdi: r.receptor.uso || 'G03', ret_isr: r.retIsr > 0, ret_iva: r.retIva > 0, notas: '' });
        const cand = Recurrente.borradorParaXml(S().facturas, r, cl && cl.id);
        const row = Object.assign({}, cand || {}, {
          cliente_id: cl ? cl.id : null, cliente_nombre: cl ? cl.nombre : '', cliente_rfc: cl ? cl.rfc : '',
          folio: r.folio || (cand && cand.folio) || '', fecha: r.fecha, concepto: r.concepto || (cand && cand.concepto) || '',
          monto: r.subtotal, iva_incluido: false, ret_isr_on: r.retIsr > 0, ret_iva_on: r.retIva > 0,
          subtotal: r.subtotal, iva: r.iva, ret_isr: r.retIsr, ret_iva: r.retIva, total: r.total, uuid_cfdi: r.uuid, origen: 'xml',
        });
        if (!cand) { delete row.id; row.cancelada = false; row.notas = ''; row.fecha_cobro = null; row.sat = {}; }
        // Manda lo timbrado: de aquí salen los avisos de PUE y PPD en Inicio.
        row.sat = Object.assign({}, row.sat, r.metodoPago ? { metodoPago: r.metodoPago } : {}, r.formaPago ? { formaPago: r.formaPago } : {});
        await Store.saveFactura(row);
        out.push({ ok: true, name: file.name, msg: (cand ? 'Se unió con tu borrador' : 'Factura agregada') + ' · depósito ' + money(r.total) + '.' + aviso });
      } catch (e) { out.push({ ok: false, name: file.name, msg: (e && e.message) || String(e) }); }
    }
    modal('<h3>Resultado de la importación</h3><ul class="checklist">' + out.map((o) => '<li><span class="dot ' + (o.ok ? 'done' : '') + '">' + (o.ok ? '✓' : o.ok === null ? '=' : '!') + '</span><span><strong>' + esc(o.name) + '</strong><br><span class="muted">' + esc(o.msg) + '</span></span></li>').join('') + '</ul><footer><button class="btn primary" data-act="closeModal">Listo</button></footer>');
    render();
  }
  function estadoTxt(f) { return f.cancelada ? 'cancelada' : f.fecha_cobro ? 'cobrada' : 'pendiente'; }
  function exportCsv() {
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const cols = ['folio', 'fecha', 'cliente_nombre', 'cliente_rfc', 'concepto', 'subtotal', 'iva', 'ret_isr', 'ret_iva', 'total', 'fecha_cobro', 'estado', 'uuid_cfdi'];
    const lines = [cols.join(',')].concat(A.facs().map((f) => cols.map((k) => q(k === 'estado' ? estadoTxt(f) : f[k])).join(',')));
    download('facturas-' + todayStr() + '.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  }
  function exportJson() {
    download('respaldo-honorarios-' + todayStr() + '.json', JSON.stringify({ version: 1, exportado: new Date().toISOString(), datos: S() }, null, 2), 'application/json');
  }

  // ---------------------------------------------------------------- restaurar respaldo
  let pendRestore = null;
  async function leerRespaldo(file) {
    const r = Respaldo.leer(await file.text());
    if (!r.ok) { toast(r.error); return; }
    const plan = Respaldo.planear(r.datos, S());
    pendRestore = { datos: r.datos, plan };
    const om = plan.omitidos, omN = om.clientes + om.facturas + om.meses + om.fin;
    if (!Store.finOk) plan.fin = null;
    const nada = !plan.facturas.length && !plan.clientes.length && !plan.meses.length && !plan.ajustes && !Respaldo.cuantosFin(plan.fin);
    modal('<h3>Restaurar respaldo</h3>' +
      (r.exportado ? '<p class="muted">Respaldo del ' + esc(String(r.exportado).slice(0, 10)) + '.</p>' : '') +
      (nada ? '<p>No hay nada nuevo que agregar: todo lo del archivo ya está en tu cuenta.</p>'
        : '<p>Se agregarán <strong>' + esc(Respaldo.resumen(plan)) + '</strong>' + (plan.ajustes ? ' y tus ajustes' : '') + '.</p>') +
      (omN ? '<p class="hint">Se omiten ' + omN + ' registros repetidos o sin fecha. No se borra ni se cambia nada de lo que ya existe.</p>' : '') +
      '<footer><button type="button" class="btn" data-act="closeModal">' + (nada ? 'Cerrar' : 'Cancelar') + '</button>' +
      (nada ? '' : '<button type="button" class="btn primary" data-act="restaurarOk">Restaurar</button>') + '</footer>');
  }
  async function aplicarRespaldo(b) {
    if (!pendRestore) return;
    b.disabled = true; b.textContent = 'Restaurando…';
    const { datos, plan } = pendRestore; pendRestore = null;
    const ok = await guarded(async () => {
      for (const c of plan.clientes) await Store.saveCliente(Respaldo.tomar('cliente', c));
      const porLlave = new Map(S().clientes.map((c) => [Respaldo.llaveCliente(c), c.id]));
      const idNuevo = {};
      datos.clientes.forEach((c) => { if (c.id != null && porLlave.has(Respaldo.llaveCliente(c))) idNuevo[c.id] = porLlave.get(Respaldo.llaveCliente(c)); });
      for (const f of plan.facturas) { const row = Respaldo.tomar('factura', f); row.cliente_id = idNuevo[f.cliente_id] || null; await Store.saveFactura(row); }
      for (const m of plan.meses) await Store.saveMes(m.mes, Respaldo.tomar('mes', m));
      if (Respaldo.cuantosFin(plan.fin)) {
        // Primero lo que otros usan (cuentas, metas, fijos); los ids viejos se cambian por los nuevos.
        const mapa = {}, liga = (id) => (id != null && mapa[id]) || null;
        for (const t of ['cuentas', 'metas', 'fijos']) {
          Object.assign(mapa, plan.fin.mapa[t]);
          for (const x of plan.fin[t]) { const row = Respaldo.tomar(t, x); if (t === 'fijos') row.cuenta_id = liga(x.cuenta_id); const n = await Store.saveFin(t, row); if (x.id != null) mapa[x.id] = n.id; }
        }
        for (const x of plan.fin.presupuestos) await Store.saveFin('presupuestos', Respaldo.tomar('presupuestos', x));
        const movs = plan.fin.movimientos.map((x) => { const r = Object.assign(Respaldo.tomar('movimientos', x), { cuenta_id: liga(x.cuenta_id), destino_id: liga(x.destino_id), fijo_id: liga(x.fijo_id), meta_id: liga(x.meta_id) }); if (!r.fijo_id) r.periodo = null; return r; }).filter((r) => r.tipo !== 'ahorro' || r.meta_id);
        for (let i = 0; i < movs.length; i += 500) await Store.saveFinVarios('movimientos', movs.slice(i, i + 500));
        if (!S().settings.finanzas && !plan.ajustes) await Store.saveSettings(Object.assign({}, S().settings, { finanzas: todayStr() }));
      }
      if (plan.ajustes) await Store.saveSettings(Respaldo.tomar('ajustes', datos.settings));
    }, 'No se pudo restaurar');
    closeModal(); render(); // aunque falle a la mitad, se ve lo que sí entró; repetirlo no duplica
    if (ok !== undefined) { toast('Respaldo restaurado: ' + Respaldo.resumen(plan)); }
  }

  // ---------------------------------------------------------------- eventos
  const ACT = {
    tab: (b) => go(b.dataset.tab),
    fEstado: (b) => { ui.fEstado = b.dataset.v; render(); },
    scrim: (b, e) => { if (e.target === b) closeModal(); },
    closeModal,
    demo: () => { Store.mode = 'memory'; Store.finOk = true; Store.data = demoData(); ready = true; ui.tab = 'resumen'; render(); },
    salirDemo: () => { location.href = location.pathname; },
    nuevaFactura: () => openFactura(),
    repetir: (b) => {
      const base = S().facturas.find((x) => x.id === b.dataset.id); if (!base) return;
      openFactura(null, Recurrente.borradorDe(base, todayStr(), nextFolio()), base);
    },
    editFactura: (b) => openFactura(b.dataset.id),
    cobrar: (b) => openCobro(b.dataset.id),
    borrador: (b) => { ui.borr = b.dataset.id; go('borrador'); },
    abrirMes: (b) => { ui.mes = b.dataset.mes; go('declaracion'); },
    importXml: () => $('#xmlfile').click(),
    csv: exportCsv,
    anualCsv: () => download('resumen-' + ui.anio + '.csv', '\uFEFF' + Anual.csv(Anual.resumen(ui.anio, S().facturas, S().meses, cfg())), 'text/csv;charset=utf-8'),
    anualPrint: () => { document.body.classList.add('imprime-anual'); const fin = () => { document.body.classList.remove('imprime-anual'); window.removeEventListener('afterprint', fin); }; window.addEventListener('afterprint', fin); window.print(); },
    json: exportJson,
    restaurar: () => $('#jsonfile').click(),
    restaurarOk: aplicarRespaldo,
    copy: (b) => copy(b.dataset.v),
    irMes: (b) => { ui.mes = b.dataset.mes; render(); },
    ics: () => download('diecisiete-17.ics', Calc.icsDeclaracion(), 'text/calendar;charset=utf-8'),
    guardarPago: async () => {
      const f = $('#pg-fecha').value, n = parseFloat($('#pg-monto').value);
      if (!f) { toast('Revisa la fecha de pago.'); return; }
      await guarded(() => Store.saveMes(ui.mes, { fecha_pago: f, monto_pagado: isFinite(n) && n >= 0 ? Calc.r2(n) : null, num_operacion: $('#pg-op').value.trim() || null }));
      render();
    },
    quitarPago: async () => {
      if (!confirm('Se borrarán la fecha, el monto y el número de operación del pago.')) return;
      await guarded(() => Store.saveMes(ui.mes, { fecha_pago: null, monto_pagado: null, num_operacion: null }));
      render();
    },
    copiarDecl: (b) => copy(A.textoDeclaracion(Calc.declaracion(b.dataset.mes, S().facturas, cfg(), { ivaAcreditable: Store.getMes(b.dataset.mes).iva_acreditable }))),
    nuevoCliente: () => openCliente(),
    editCliente: (b) => openCliente(b.dataset.id),
    saveAjustes,
    resetTasas,
    delAsk: () => { $('#del-confirm').hidden = false; },
    delAskC: () => { $('#delc-confirm').hidden = false; },
    delDo: async (b) => { const ok = await guarded(() => Store.deleteFactura(b.dataset.id), 'No se pudo eliminar'); if (ok !== undefined) { closeModal(); render(); toast('Factura eliminada'); } },
    delDoC: async (b) => { const ok = await guarded(() => Store.deleteCliente(b.dataset.id), 'No se pudo eliminar'); if (ok !== undefined) { closeModal(); render(); toast('Cliente eliminado'); } },
    toggleCancel: async (b) => {
      const f = S().facturas.find((x) => x.id === b.dataset.id);
      const ok = await guarded(() => Store.saveFactura(Object.assign({}, f, { cancelada: !f.cancelada })));
      if (ok) { closeModal(); render(); }
    },
    irAjustes: () => go('ajustes'),
    tema: (b) => { Tema.set(b.dataset.v); render(); },
    verLogin: () => showLogin(),
    verPass: (b) => { const i = b.closest('.pw').querySelector('input'), ver = i.type === 'password'; i.type = ver ? 'text' : 'password'; b.textContent = ver ? 'Ocultar' : 'Mostrar'; b.setAttribute('aria-pressed', ver ? 'true' : 'false'); b.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Mostrar contraseña'); },
    verRegistro: () => showSignup(),
    verOlvide: () => showForgot(),
    borrarCuenta: askDeleteAccount,
    delCuenta: deleteAccount,
    logout: async () => { closeModal(); await guarded(() => Store.signOut(), 'No se pudo cerrar sesión'); showLogin(); },
  };
  Object.assign(ACT, Dinero.ACT);
  Dinero.init({ modal, closeModal, toast, guarded, render, go, download, abrirFactura: openFactura });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const fn = ACT[b.dataset.act]; if (fn) fn(b, e);
  });
  document.addEventListener('change', async (e) => {
    const el = e.target;
    if (Dinero.onChange(el)) return;
    if (el.id === 'jsonfile') { const f = el.files[0]; el.value = ''; if (f) leerRespaldo(f); return; }
    if (el.id === 'xmlfile') { const fs = Array.from(el.files); el.value = ''; if (fs.length) importFiles(fs); return; }
    if (el.id === 'ff-cliente') {
      const c = cliById(el.value);
      if (c && !el.disabled) { $('#ff-risr').checked = !!c.ret_isr; $('#ff-riva').checked = !!c.ret_iva; updatePrev(null); }
      return;
    }
    if (el.id === 'fc-rfc') {
      const n = el.value.trim().length;
      if (n === 12) { $('#fc-risr').checked = true; $('#fc-riva').checked = true; }
      if (n === 13) { $('#fc-risr').checked = false; $('#fc-riva').checked = false; }
      return;
    }
    const k = el.dataset && el.dataset.chg; if (!k) return;
    if (k === 'fMes') { ui.fMes = el.value; render(); }
    else if (k === 'mes') { ui.mes = el.value; render(); }
    else if (k === 'anio') { ui.anio = el.value; render(); }
    else if (k === 'borr') { ui.borr = el.value; render(); }
    else if (k === 'iva7') { await guarded(() => Store.saveSettings({ ...S().settings, iva7: el.checked ? '2027' : '' })); render(); }
    else if (k === 'ivaAcred') { await guarded(() => Store.saveMes(ui.mes, { iva_acreditable: Math.max(0, parseFloat(el.value) || 0) })); render(); }
    else if (k === 'declarada') {
      if (el.checked) await guarded(() => Store.saveMes(ui.mes, { declarada: true, fecha_presentacion: todayStr() }));
      else if (confirm('Se borrarán también la fecha de presentación y los datos del pago.')) await guarded(() => Store.saveMes(ui.mes, { declarada: false, fecha_presentacion: null, fecha_pago: null, monto_pagado: null, num_operacion: null }));
      render();
    }
    else if (k === 'fpres') { if (el.value) await guarded(() => Store.saveMes(ui.mes, { fecha_presentacion: el.value })); render(); }
    if (el.closest('#f-factura')) updatePrev(null);
    if (el.id === 'ff-folio') checkFolio();
  });
  document.addEventListener('input', (e) => {
    Dinero.onInput(e.target);
    if (e.target.id === 'fc-fecha') {
      const f = S().facturas.find((x) => x.id === e.target.form.dataset.id);
      if (f && e.target.value) $('#fc-apartar').innerHTML = textoApartar(f, e.target.value);
    }
    if (e.target.closest && e.target.closest('#f-factura')) {
      const id = $('#f-factura').dataset.id;
      updatePrev(id ? S().facturas.find((x) => x.id === id) : null);
      if (e.target.id === 'ff-folio') checkFolio();
    }
  });
  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    if (Dinero.SUBMIT[f.id]) { Dinero.SUBMIT[f.id](f, e); return; }
    if (f.id === 'f-factura') saveFacturaForm(f);
    else if (f.id === 'f-cliente') saveClienteForm(f);
    else if (f.id === 'f-login') login(f);
    else if (f.id === 'f-signup') signup(f);
    else if (f.id === 'f-forgot') forgot(f);
    else if (f.id === 'f-newpass') newPass(f);
    else if (f.id === 'f-cobro') {
      const fac = S().facturas.find((x) => x.id === f.dataset.id);
      const fecha = $('#fc-fecha').value || todayStr(), a = apartarDe(fac, fecha);
      const ok = await guarded(() => Store.saveFactura(Object.assign({}, fac, { fecha_cobro: fecha })));
      if (ok) { closeModal(); render(); toast(a > 0 ? 'Cobro registrado. Aparta ' + money(a) + ' para el SAT.' : 'Cobro registrado. No tienes que apartar nada.'); }
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal(); return; }
    if (e.key !== 'Tab') return;
    const sh = $('#modal-root .sheet'); if (!sh) return;
    const f = Array.from(sh.querySelectorAll('button, input, select, textarea, summary, a[href]')).filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  window.addEventListener('hashchange', () => { fromHash(); if (ready) swap(render); });

  root.addEventListener('DOMContentLoaded', boot);
  root.AppTest = { render, demoData };
})(typeof self !== 'undefined' ? self : this);
