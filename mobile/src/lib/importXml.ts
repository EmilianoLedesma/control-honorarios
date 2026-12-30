import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { parseCfdi } from './logic';
import { money } from './format';
import type { Cliente, Factura } from '../types';

// Importa CFDI timbrados (XML). El XML manda: sus impuestos se guardan tal cual (no se asume retención de IVA).
// Misma lógica que importFiles de la web: no duplica por UUID, une con un borrador si coincide, crea el cliente si falta.
export type Resultado = { name: string; ok: boolean | null; msg: string };
type Api = {
  facturas: Factura[]; clientes: Cliente[]; settingsRfc?: string;
  saveFactura(f: Partial<Factura>): Promise<Factura>; saveCliente(c: Partial<Cliente>): Promise<Cliente>;
};

export async function pickAndImport(api: Api): Promise<Resultado[] | null> {
  const pick = await DocumentPicker.getDocumentAsync({ type: ['text/xml', 'application/xml', '*/*'], multiple: true, copyToCacheDirectory: true });
  if (pick.canceled) return null;
  const out: Resultado[] = [];
  const facturas = api.facturas.slice(), clientes = api.clientes.slice(); // se actualizan al vuelo para varios archivos
  const rfcSet = (api.settingsRfc || '').toUpperCase();

  for (const a of pick.assets) {
    try {
      const r = parseCfdi(await new File(a.uri).text());
      if (r.error) { out.push({ name: a.name, ok: false, msg: r.error }); continue; }
      if (facturas.some((f) => f.uuid_cfdi === r.uuid)) { out.push({ name: a.name, ok: null, msg: 'Ya estaba importada.' }); continue; }
      const aviso = rfcSet && r.emisorRfc && r.emisorRfc.toUpperCase() !== rfcSet ? ' El emisor no coincide con tu RFC de Ajustes.' : '';

      let cl = r.receptor ? clientes.find((x) => x.rfc && x.rfc.toUpperCase() === r.receptor!.rfc.toUpperCase()) : undefined;
      if (!cl && r.receptor) {
        // La retención del cliente nace de lo que dice el XML (ISR y/o IVA), no de una tasa fija.
        cl = await api.saveCliente({ nombre: r.receptor.nombre || r.receptor.rfc, rfc: r.receptor.rfc, cp: r.receptor.cp, regimen: r.receptor.regimen, uso_cfdi: r.receptor.uso || 'G03', ret_isr: r.retIsr > 0, ret_iva: r.retIva > 0, notas: '' });
        clientes.push(cl);
      }
      const cand = facturas.find((f) => !f.uuid_cfdi && !f.cancelada && ((r.folio && f.folio === r.folio) || (cl && f.cliente_id === cl.id && Math.abs(f.subtotal - r.subtotal) < 0.01)));
      const base: Partial<Factura> = cand ? { ...cand } : { cancelada: false, notas: '', fecha_cobro: null, sat: {} };
      const saved = await api.saveFactura({
        ...base,
        cliente_id: cl ? cl.id : null, cliente_nombre: cl ? cl.nombre : '', cliente_rfc: cl ? cl.rfc : '',
        folio: r.folio || cand?.folio || '', fecha: r.fecha, concepto: r.concepto || cand?.concepto || '',
        monto: r.subtotal, iva_incluido: false, ret_isr_on: r.retIsr > 0, ret_iva_on: r.retIva > 0,
        subtotal: r.subtotal, iva: r.iva, ret_isr: r.retIsr, ret_iva: r.retIva, total: r.total, uuid_cfdi: r.uuid, origen: 'xml',
        sat: { ...(base.sat ?? {}), ...(r.metodoPago ? { metodoPago: r.metodoPago } : {}), ...(r.formaPago ? { formaPago: r.formaPago } : {}) },
      });
      if (cand) { const i = facturas.findIndex((f) => f.id === cand.id); facturas[i] = saved; } else facturas.push(saved);
      out.push({ name: a.name, ok: true, msg: `${cand ? 'Se unió con tu borrador' : 'Factura agregada'} · depósito ${money(r.total)}.${aviso}` });
    } catch (e) { out.push({ name: a.name, ok: false, msg: String((e as Error).message ?? e) }); }
  }
  return out;
}
