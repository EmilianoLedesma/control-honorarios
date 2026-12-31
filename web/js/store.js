/* Capa de datos. Dos modos:
 *  - "remote": Supabase (Postgres + sesión). Es el modo real.
 *  - "memory": datos de ejemplo en memoria, sin cuenta; no se guarda nada.
 * La interfaz usa solo Store.*: no sabe cuál modo está activo. */
(function (root) {
  'use strict';

  const Store = {
    mode: null,            // 'remote' | 'memory'
    sb: null,
    user: null,
    finOk: true,           // false si aún no existen las tablas de supabase/finanzas.sql
    data: { settings: {}, clientes: [], facturas: [], meses: [], fin: Finanzas.vacio() },

    configured() {
      const c = root.CONFIG || {};
      return !!(c.SUPABASE_URL && c.SUPABASE_ANON_KEY && !/TU-PROYECTO|PEGA_AQUI/.test(c.SUPABASE_URL + c.SUPABASE_ANON_KEY));
    },

    /** Prepara el cliente remoto y recupera la sesión guardada, si existe. */
    async initRemote() {
      this.mode = 'remote';
      this.sb = root.supabase.createClient(root.CONFIG.SUPABASE_URL, root.CONFIG.SUPABASE_ANON_KEY, {
        // detectSessionInUrl: el enlace de "recuperar contraseña" regresa con el token en la URL.
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
      // Lo emite supabase-js al abrir el enlace del correo de recuperación.
      this.sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY' && this.onRecovery) this.onRecovery(); });
      const { data, error } = await this.sb.auth.getSession();
      if (error) throw error;
      this.user = data.session ? data.session.user : null;
      return this.user;
    },

    async signIn(email, password, captchaToken) {
      const { data, error } = await this.sb.auth.signInWithPassword({ email, password, options: opcCaptcha(captchaToken) });
      if (error) throw error;
      this.user = data.user;
      return this.user;
    },

    /** Crea la cuenta. Devuelve true si ya hay sesión; false si falta confirmar el correo. */
    async signUp(email, password, captchaToken) {
      const { data, error } = await this.sb.auth.signUp({ email, password, options: Object.assign({ emailRedirectTo: appUrl() }, opcCaptcha(captchaToken)) });
      if (error) throw error;
      // Correo ya registrado: Supabase responde sin error y con identities vacío.
      if (data.user && data.user.identities && !data.user.identities.length) throw new Error('User already registered');
      this.user = data.session ? data.user : null;
      return !!data.session;
    },

    async resetPassword(email, captchaToken) {
      const { error } = await this.sb.auth.resetPasswordForEmail(email, Object.assign({ redirectTo: appUrl() }, opcCaptcha(captchaToken)));
      if (error) throw error;
    },

    async updatePassword(password) {
      const { error } = await this.sb.auth.updateUser({ password });
      if (error) throw error;
    },

    /** Borra la cuenta y todos sus datos (función SQL delete_my_account) y cierra la sesión. */
    async deleteAccount() {
      await this.borrarTickets(); // antes de la cuenta: después ya no habría permiso y las fotos quedarían huérfanas
      const { error } = await this.sb.rpc('delete_my_account');
      if (error) throw error;
      await this.sb.auth.signOut({ scope: 'local' });
      this.user = null;
      this.data = { settings: {}, clientes: [], facturas: [], meses: [], fin: Finanzas.vacio() };
    },

    async signOut() {
      if (this.mode === 'remote' && this.sb) await this.sb.auth.signOut();
      this.user = null;
      this.data = { settings: {}, clientes: [], facturas: [], meses: [], fin: Finanzas.vacio() };
    },

    async loadAll() {
      if (this.mode === 'memory') return;
      const q = (t) => this.sb.from(t).select('*');
      const [s, c, f, m, fin] = await Promise.all([q('settings'), q('clientes'), q('facturas'), q('meses'), this.loadFin()]);
      for (const r of [s, c, f, m]) if (r.error) throw r.error;
      this.data.settings = (s.data[0] && s.data[0].data) || {};
      this.data.clientes = c.data;
      this.data.facturas = f.data.map(normFactura);
      this.data.meses = m.data;
      this.data.fin = fin || Finanzas.vacio(); this.finOk = !!fin;
    },
    /** Finanzas personales. null si las tablas no existen; otro error se reporta, para no mostrar saldos en cero que no son. */
    async loadFin() {
      const out = Finanzas.vacio();
      const r = await Promise.all(Finanzas.TABLAS.map((t) => this.todasLasFilas(t)));
      if (r.some((x) => x.error && /^(42P01|PGRST205)$/.test(x.error.code))) return null;
      r.forEach((x, i) => { if (x.error) throw x.error; const t = Finanzas.TABLAS[i]; out[t] = x.data.map((y) => Finanzas.norm(t, y)); });
      return out;
    },
    /** Supabase entrega máximo 1,000 filas por consulta: se pide por páginas hasta terminar. */
    async todasLasFilas(t) {
      const data = [], P = 1000, orden = t === 'presupuestos' ? 'categoria' : 'id';
      for (let i = 0; ; i += P) {
        const r = await this.sb.from(t).select('*').order(orden).range(i, i + P - 1);
        if (r.error) return r;
        data.push(...r.data); if (r.data.length < P) return { data };
      }
    },

    // ---------- ajustes ----------
    async saveSettings(obj) {
      if (this.mode === 'remote') {
        const { error } = await this.sb.from('settings').upsert({ user_id: this.user.id, data: obj, updated_at: new Date().toISOString() });
        if (error) throw error;
      }
      this.data.settings = obj;
    },

    // ---------- finanzas personales ----------
    async saveFin(tabla, row) {
      const L = this.data.fin[tabla], pres = tabla === 'presupuestos'; let r = { ...row };
      if (this.mode === 'remote') {
        const q = this.sb.from(tabla);
        const { data, error } = await (pres ? q.upsert({ ...r, user_id: this.user.id }) : r.id ? q.update(r).eq('id', r.id) : q.insert(r)).select().single();
        if (error) throw error.code === '23505' ? new Error('ese pago ya estaba registrado. Vuelve a cargar la página para verlo') : error;
        r = data;
      } else if (!pres && !r.id) r = { ...r, id: 'mem-' + Math.random().toString(36).slice(2), created_at: new Date().toISOString() };
      r = Finanzas.norm(tabla, r);
      const i = L.findIndex((x) => (pres ? x.categoria === r.categoria : x.id === r.id));
      if (i >= 0) L[i] = r; else L.push(r);
      return r;
    },
    /** Alta de varios de una vez (importación): entran todos o ninguno. */
    async saveFinVarios(tabla, rows) {
      if (this.mode !== 'remote') { for (const r of rows) await this.saveFin(tabla, r); return rows.length; }
      const { data, error } = await this.sb.from(tabla).insert(rows).select().limit(rows.length);
      if (error) throw error;
      if (data.length < rows.length) { this.data.fin = (await this.loadFin()) || this.data.fin; return rows.length; } // respuesta recortada: se vuelve a leer
      this.data.fin[tabla].push(...data.map((x) => Finanzas.norm(tabla, x))); return rows.length;
    },
    async delFin(tabla, id) {
      const k = tabla === 'presupuestos' ? 'categoria' : 'id', D = this.data.fin;
      if (this.mode === 'remote') { const { error } = await this.sb.from(tabla).delete().eq(k, id); if (error) throw error; }
      D[tabla] = D[tabla].filter((x) => x[k] !== id);
      // Lo mismo que hace la base con las filas ligadas.
      const suelta = (t, c) => D[t].forEach((x) => { if (x[c] === id) x[c] = null; });
      if (tabla === 'cuentas') { suelta('movimientos', 'cuenta_id'); suelta('movimientos', 'destino_id'); suelta('fijos', 'cuenta_id'); }
      if (tabla === 'fijos') suelta('movimientos', 'fijo_id');
      if (tabla === 'metas') D.movimientos = D.movimientos.filter((x) => x.meta_id !== id);
    },

    // ---------- foto del ticket (Storage privado, carpeta = id de la persona) ----------
    async subirTicket(movId, blob) {
      if (this.mode !== 'remote') return aDataUrl(blob);
      const ruta = this.user.id + '/' + movId + '-' + Date.now() + '.jpg';
      const { error } = await this.sb.storage.from('tickets').upload(ruta, blob, { contentType: 'image/jpeg' });
      if (error) throw error;
      return ruta;
    },
    /** La foto como data: (la política de seguridad del sitio no deja cargar imágenes de otro dominio). */
    async verTicket(ruta) {
      if (this.mode !== 'remote') return ruta;
      const { data, error } = await this.sb.storage.from('tickets').download(ruta);
      if (error) throw error;
      return aDataUrl(data);
    },
    async borrarTicket(ruta) {
      if (this.mode !== 'remote' || !ruta) return;
      const { error } = await this.sb.storage.from('tickets').remove([ruta]);
      if (error) throw error;
    },
    async borrarTickets() {
      const b = this.sb.storage.from('tickets');
      for (let i = 0; i < 100; i++) {
        const { data, error } = await b.list(this.user.id, { limit: 1000 });
        if (error) { if (/not.?found/i.test(error.message)) return; throw error; }
        if (!data.length) return;
        const r = await b.remove(data.map((x) => this.user.id + '/' + x.name)); if (r.error) throw r.error;
        if (!r.data.length) throw new Error('no se pudieron borrar las fotos de tus tickets');
      }
    },

    // ---------- clientes ----------
    async saveCliente(c) {
      const row = { ...c };
      if (this.mode === 'remote') {
        const q = this.sb.from('clientes');
        const { data, error } = row.id ? await q.update(row).eq('id', row.id).select().single() : await q.insert(row).select().single();
        if (error) throw error;
        return upsertLocal(this.data.clientes, data);
      }
      if (!row.id) row.id = 'mem-' + Math.random().toString(36).slice(2);
      return upsertLocal(this.data.clientes, row);
    },
    async deleteCliente(id) {
      if (this.mode === 'remote') {
        const { error } = await this.sb.from('clientes').delete().eq('id', id);
        if (error) throw error;
      }
      this.data.clientes = this.data.clientes.filter((c) => c.id !== id);
      this.data.facturas.forEach((f) => { if (f.cliente_id === id) f.cliente_id = null; });
    },

    // ---------- facturas ----------
    async saveFactura(f) {
      const row = { ...f };
      if (this.mode === 'remote') {
        const q = this.sb.from('facturas');
        const { data, error } = row.id ? await q.update(row).eq('id', row.id).select().single() : await q.insert(row).select().single();
        if (error) throw error;
        return upsertLocal(this.data.facturas, normFactura(data));
      }
      if (!row.id) row.id = 'mem-' + Math.random().toString(36).slice(2);
      return upsertLocal(this.data.facturas, normFactura(row));
    },
    async deleteFactura(id) {
      if (this.mode === 'remote') {
        const { error } = await this.sb.from('facturas').delete().eq('id', id);
        if (error) throw error;
      }
      this.data.facturas = this.data.facturas.filter((f) => f.id !== id);
    },

    // ---------- meses ----------
    getMes(mes) { return this.data.meses.find((m) => m.mes === mes) || { mes, iva_acreditable: 0, declarada: false, fecha_presentacion: null, fecha_pago: null, monto_pagado: null, num_operacion: null }; },
    async saveMes(mes, patch) {
      const row = { ...this.getMes(mes), ...patch, mes };
      if (this.mode === 'remote') {
        row.user_id = this.user.id;
        const { error } = await this.sb.from('meses').upsert(row);
        if (error) throw error;
      }
      const i = this.data.meses.findIndex((m) => m.mes === mes);
      if (i >= 0) this.data.meses[i] = row; else this.data.meses.push(row);
      return row;
    },
  };

  /** Supabase pide el token solo si el captcha está activo en su panel; sin token no se manda nada. */
  const opcCaptcha = (t) => (t ? { captchaToken: t } : {});
  const aDataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  const appUrl = () => root.location.origin + root.location.pathname;
  function normFactura(f) {
    const n = { ...f };
    ['monto', 'subtotal', 'iva', 'ret_isr', 'ret_iva', 'total'].forEach((k) => { n[k] = Number(n[k]) || 0; });
    n.sat = n.sat || {};
    return n;
  }
  function upsertLocal(list, item) {
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = item; else list.push(item);
    return item;
  }

  root.Store = Store;
})(typeof self !== 'undefined' ? self : this);
