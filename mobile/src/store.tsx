import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabase';
import type { Settings } from './lib/logic';
import { Finanzas } from './lib/finanzas';
import { borrarTickets } from './lib/ticket';
import type { Cliente, Factura, Fin, Mes, TablaFin } from './types';

export const mesVacio = (mes: string): Mes => ({ mes, iva_acreditable: 0, declarada: false, fecha_presentacion: null, fecha_pago: null, monto_pagado: null, num_operacion: null });

// Capa de datos móvil: mismas tablas y RLS que la web (cada usuario solo ve lo suyo).
type Data = { settings: Settings; clientes: Cliente[]; facturas: Factura[]; meses: Mes[]; fin: Fin };
const EMPTY: Data = { settings: {}, clientes: [], facturas: [], meses: [], fin: Finanzas.vacio() };

// Finanzas personales. null si las tablas aún no existen; otro error se reporta, para no mostrar saldos en cero que no son.
async function cargarFin(): Promise<Fin | null> {
  const P = 1000; // Supabase entrega máximo 1,000 filas por consulta
  const todas = async (t: TablaFin) => {
    const filas: unknown[] = [];
    for (let i = 0; ; i += P) {
      const r = await supabase.from(t).select('*').order(t === 'presupuestos' ? 'categoria' : 'id').range(i, i + P - 1);
      if (r.error) { if (r.error.code === '42P01' || r.error.code === 'PGRST205') return null; throw new Error(r.error.message); }
      filas.push(...r.data); if (r.data.length < P) return filas.map((x) => Finanzas.norm(t, x));
    }
  };
  const r = await Promise.all(Finanzas.TABLAS.map(todas));
  return r.some((x) => !x) ? null : (Object.fromEntries(Finanzas.TABLAS.map((t, i) => [t, r[i]])) as unknown as Fin);
}

const normFactura = (f: Factura): Factura => ({
  ...f,
  ...(Object.fromEntries((['monto', 'subtotal', 'iva', 'ret_isr', 'ret_iva', 'total'] as const).map((k) => [k, Number(f[k]) || 0])) as Partial<Factura>),
  sat: f.sat || {},
});
const upsert = <T extends { id: string }>(list: T[], item: T) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]);
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

type Ctx = {
  data: Data; loading: boolean; error: string | null; userId: string; email: string;
  reload(): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  saveCliente(c: Partial<Cliente>): Promise<Cliente>;
  deleteCliente(id: string): Promise<void>;
  saveFactura(f: Partial<Factura>): Promise<Factura>;
  deleteFactura(id: string): Promise<void>;
  getMes(mes: string): Mes;
  saveMes(mes: string, patch: Partial<Mes>): Promise<void>;
  finOk: boolean;
  saveFin<T extends TablaFin>(tabla: T, row: Partial<Fin[T][number]>): Promise<Fin[T][number]>;
  delFin(tabla: TablaFin, id: string): Promise<void>;
  deleteAccount(): Promise<void>;
};
const StoreCtx = createContext<Ctx | null>(null);
export const useStore = () => { const c = useContext(StoreCtx); if (!c) throw new Error('useStore fuera de DataProvider'); return c; };

export function DataProvider({ userId, email, children }: { userId: string; email: string; children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [finOk, setFinOk] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const q = (t: string) => supabase.from(t).select('*');
      const [s, c, f, m, fin] = await Promise.all([q('settings'), q('clientes'), q('facturas'), q('meses'), cargarFin()]);
      for (const r of [s, c, f, m]) fail(r.error);
      setFinOk(!!fin);
      setData({
        fin: fin ?? Finanzas.vacio(),
        settings: ((s.data?.[0] as { data?: Settings } | undefined)?.data) ?? {},
        clientes: (c.data ?? []) as Cliente[],
        facturas: ((f.data ?? []) as Factura[]).map(normFactura),
        meses: ((m.data ?? []) as Mes[]).map((x) => ({ ...mesVacio(x.mes), ...x, iva_acreditable: Number(x.iva_acreditable) || 0, monto_pagado: x.monto_pagado == null ? null : Number(x.monto_pagado) })),
      });
    } catch (e) { setError(String((e as Error).message ?? e)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const api = useMemo<Ctx>(() => ({
    data, loading, error, userId, email, reload, finOk,
    async saveSettings(s) {
      fail((await supabase.from('settings').upsert({ user_id: userId, data: s, updated_at: new Date().toISOString() })).error);
      setData((d) => ({ ...d, settings: s }));
    },
    async saveCliente(c) {
      const q = supabase.from('clientes');
      const r = c.id ? await q.update(c).eq('id', c.id).select().single() : await q.insert(c).select().single();
      fail(r.error);
      const row = r.data as Cliente;
      setData((d) => ({ ...d, clientes: upsert(d.clientes, row) }));
      return row;
    },
    async deleteCliente(id) {
      fail((await supabase.from('clientes').delete().eq('id', id)).error);
      setData((d) => ({ ...d, clientes: d.clientes.filter((c) => c.id !== id), facturas: d.facturas.map((f) => (f.cliente_id === id ? { ...f, cliente_id: null } : f)) }));
    },
    async saveFactura(f) {
      const q = supabase.from('facturas');
      const r = f.id ? await q.update(f).eq('id', f.id).select().single() : await q.insert(f).select().single();
      fail(r.error);
      const row = normFactura(r.data as Factura);
      setData((d) => ({ ...d, facturas: upsert(d.facturas, row) }));
      return row;
    },
    async deleteFactura(id) {
      fail((await supabase.from('facturas').delete().eq('id', id)).error);
      setData((d) => ({ ...d, facturas: d.facturas.filter((f) => f.id !== id) }));
    },
    getMes: (mes) => data.meses.find((m) => m.mes === mes) ?? mesVacio(mes),
    async saveMes(mes, patch) {
      const row = { ...(data.meses.find((m) => m.mes === mes) ?? mesVacio(mes)), ...patch, mes };
      fail((await supabase.from('meses').upsert({ ...row, user_id: userId })).error);
      setData((d) => ({ ...d, meses: d.meses.some((m) => m.mes === mes) ? d.meses.map((m) => (m.mes === mes ? row : m)) : [...d.meses, row] }));
    },
    async saveFin(tabla, row) {
      const pres = tabla === 'presupuestos', q = supabase.from(tabla), id = (row as { id?: string }).id;
      const r = await (pres ? q.upsert({ ...row, user_id: userId } as never) : id ? q.update(row as never).eq('id', id) : q.insert(row as never)).select().single();
      if (r.error?.code === '23505') throw new Error('Ese pago ya estaba registrado.');
      fail(r.error);
      const x = Finanzas.norm(tabla, r.data) as { id: string; categoria: string };
      setData((d) => { const L = d.fin[tabla] as unknown as { id: string; categoria: string }[], es = (y: typeof x) => (pres ? y.categoria === x.categoria : y.id === x.id); return { ...d, fin: { ...d.fin, [tabla]: L.some(es) ? L.map((y) => (es(y) ? x : y)) : [...L, x] } }; });
      return x as never;
    },
    async delFin(tabla, id) {
      const k = tabla === 'presupuestos' ? 'categoria' : 'id';
      fail((await supabase.from(tabla).delete().eq(k, id)).error);
      // Lo mismo que hace la base con las filas ligadas.
      setData((d) => {
        const f = { ...d.fin, [tabla]: (d.fin[tabla] as unknown as Record<string, unknown>[]).filter((x) => x[k] !== id) } as Fin, sin = (v: string | null) => (v === id ? null : v);
        if (tabla === 'cuentas') { f.movimientos = f.movimientos.map((m) => ({ ...m, cuenta_id: sin(m.cuenta_id), destino_id: sin(m.destino_id) })); f.fijos = f.fijos.map((x) => ({ ...x, cuenta_id: sin(x.cuenta_id) })); }
        if (tabla === 'fijos') f.movimientos = f.movimientos.map((m) => ({ ...m, fijo_id: sin(m.fijo_id) }));
        if (tabla === 'metas') f.movimientos = f.movimientos.filter((m) => m.meta_id !== id);
        return { ...d, fin: f };
      });
    },
    // Borra la cuenta y todos sus datos (función SQL delete_my_account) y cierra la sesión.
    async deleteAccount() {
      await borrarTickets(userId);
      fail((await supabase.rpc('delete_my_account')).error);
      await supabase.auth.signOut({ scope: 'local' });
    },
  }), [data, loading, error, userId, email, reload, finOk]);

  return <StoreCtx.Provider value={api}>{children}</StoreCtx.Provider>;
}
