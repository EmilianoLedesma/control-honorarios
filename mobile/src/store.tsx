import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabase';
import type { Settings } from './lib/logic';
import type { Cliente, Factura, Mes } from './types';

export const mesVacio = (mes: string): Mes => ({ mes, iva_acreditable: 0, declarada: false, fecha_presentacion: null, fecha_pago: null, monto_pagado: null, num_operacion: null });

// Capa de datos móvil: mismas tablas y RLS que la web (cada usuario solo ve lo suyo).
type Data = { settings: Settings; clientes: Cliente[]; facturas: Factura[]; meses: Mes[] };
const EMPTY: Data = { settings: {}, clientes: [], facturas: [], meses: [] };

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
  deleteAccount(): Promise<void>;
};
const StoreCtx = createContext<Ctx | null>(null);
export const useStore = () => { const c = useContext(StoreCtx); if (!c) throw new Error('useStore fuera de DataProvider'); return c; };

export function DataProvider({ userId, email, children }: { userId: string; email: string; children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const q = (t: string) => supabase.from(t).select('*');
      const [s, c, f, m] = await Promise.all([q('settings'), q('clientes'), q('facturas'), q('meses')]);
      for (const r of [s, c, f, m]) fail(r.error);
      setData({
        settings: ((s.data?.[0] as { data?: Settings } | undefined)?.data) ?? {},
        clientes: (c.data ?? []) as Cliente[],
        facturas: ((f.data ?? []) as Factura[]).map(normFactura),
        meses: ((m.data ?? []) as Mes[]).map((x) => ({ ...mesVacio(x.mes), ...x, iva_acreditable: Number(x.iva_acreditable) || 0, monto_pagado: x.monto_pagado == null ? null : Number(x.monto_pagado) })),
      });
    } catch (e) { setError(String((e as Error).message ?? e)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const api = useMemo<Ctx>(() => ({
    data, loading, error, userId, email, reload,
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
    // Borra la cuenta y todos sus datos (función SQL delete_my_account) y cierra la sesión.
    async deleteAccount() {
      fail((await supabase.rpc('delete_my_account')).error);
      await supabase.auth.signOut({ scope: 'local' });
    },
  }), [data, loading, error, userId, email, reload]);

  return <StoreCtx.Provider value={api}>{children}</StoreCtx.Provider>;
}
