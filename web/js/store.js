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
    data: { settings: {}, clientes: [], facturas: [], meses: [] },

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
      const { error } = await this.sb.rpc('delete_my_account');
      if (error) throw error;
      await this.sb.auth.signOut({ scope: 'local' });
      this.user = null;
      this.data = { settings: {}, clientes: [], facturas: [], meses: [] };
    },

    async signOut() {
      if (this.mode === 'remote' && this.sb) await this.sb.auth.signOut();
      this.user = null;
      this.data = { settings: {}, clientes: [], facturas: [], meses: [] };
    },

    async loadAll() {
      if (this.mode === 'memory') return;
      const q = (t) => this.sb.from(t).select('*');
      const [s, c, f, m] = await Promise.all([q('settings'), q('clientes'), q('facturas'), q('meses')]);
      for (const r of [s, c, f, m]) if (r.error) throw r.error;
      this.data.settings = (s.data[0] && s.data[0].data) || {};
      this.data.clientes = c.data;
      this.data.facturas = f.data.map(normFactura);
      this.data.meses = m.data;
    },

    // ---------- ajustes ----------
    async saveSettings(obj) {
      if (this.mode === 'remote') {
        const { error } = await this.sb.from('settings').upsert({ user_id: this.user.id, data: obj, updated_at: new Date().toISOString() });
        if (error) throw error;
      }
      this.data.settings = obj;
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
