import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Calc } from '../lib/logic';
import { money, todayStr } from '../lib/format';
import { useStore } from '../store';
import { Body, Button, Field, Label, Sheet } from '../components/ui';
import { color, font, num, radius, space } from '../theme';
import type { Factura } from '../types';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const Row = ({ t, v, on }: { t: string; v: boolean; on: (b: boolean) => void }) => (
  <View style={s.row}><Text style={s.rowTxt}>{t}</Text><Switch value={v} onValueChange={on} trackColor={{ true: color.ink, false: color.field }} thumbColor={color.raise} /></View>
);

// Alta y edición de factura. Si viene de un XML timbrado, cliente, fecha y montos no se editan.
export function FacturaForm({ factura, onClose }: { factura: Factura | 'nueva' | null; onClose: () => void }) {
  const { data, saveFactura, deleteFactura } = useStore();
  const f = factura && factura !== 'nueva' ? factura : null;
  const xml = !!f?.uuid_cfdi;
  const cfg = Calc.config(data.settings);
  const [clienteId, setClienteId] = useState<string | null>(null);
  const [fecha, setFecha] = useState(todayStr());
  const [folio, setFolio] = useState('');
  const [monto, setMonto] = useState('');
  const [concepto, setConcepto] = useState('');
  // Qué es el monto que escribes: honorario (sin IVA), total con IVA, o lo que te depositan (neto).
  const [modo, setModo] = useState<'hon' | 'incl' | 'neto'>('hon');
  const [rIsr, setRIsr] = useState(false);
  const [rIva, setRIva] = useState(false);
  const [busy, setBusy] = useState(false);

  // Al abrir: valores de la factura, o folio siguiente y retenciones del primer cliente.
  useEffect(() => {
    if (!factura) return;
    if (f) { setClienteId(f.cliente_id); setFecha(f.fecha); setFolio(f.folio); setMonto(String(f.monto)); setConcepto(f.concepto); setModo(f.iva_incluido ? 'incl' : 'hon'); setRIsr(f.ret_isr_on); setRIva(f.ret_iva_on); return; }
    const c0 = data.clientes[0];
    const n = data.facturas.map((x) => x.folio).filter((x) => /^\d+$/.test(x)).map(Number);
    setClienteId(c0?.id ?? null); setFecha(todayStr()); setFolio(String((n.length ? Math.max(...n) : 0) + 1)); setMonto(''); setConcepto('');
    setModo('hon'); setRIsr(!!c0?.ret_isr); setRIva(!!c0?.ret_iva); // por cliente: nunca se asume
  }, [factura]); // eslint-disable-line react-hooks/exhaustive-deps

  const elegir = (id: string) => { const c = data.clientes.find((x) => x.id === id); setClienteId(id); if (c && !xml) { setRIsr(c.ret_isr); setRIva(c.ret_iva); } };
  const entrada = parseFloat(monto) || 0;
  const m = modo === 'neto' ? Calc.desdeNeto(entrada, { retIsrOn: rIsr, retIvaOn: rIva }, cfg)
    : { ...Calc.montos(entrada, { ivaIncluido: modo === 'incl', retIsrOn: rIsr, retIvaOn: rIva }, cfg), exacto: true };
  const cli = data.clientes.find((x) => x.id === clienteId);

  async function guardar() {
    const v = parseFloat(monto);
    if (!xml) {
      if (!cli) { Alert.alert('Falta el cliente', 'Agrega un cliente en Ajustes primero.'); return; }
      if (!FECHA.test(fecha)) { Alert.alert('Fecha no válida', 'Usa AAAA-MM-DD (por ejemplo 2026-12-18).'); return; }
      if (!(v > 0)) { Alert.alert('Monto no válido', 'Escribe el monto de la factura.'); return; }
    }
    setBusy(true);
    try {
      const base: Partial<Factura> = f ? { ...f } : { cancelada: false, fecha_cobro: null, notas: '', sat: {}, origen: 'manual' };
      const row: Partial<Factura> = { ...base, folio: folio.trim(), concepto: concepto.trim() };
      if (!xml && cli) Object.assign(row, { cliente_id: cli.id, cliente_nombre: cli.nombre, cliente_rfc: cli.rfc, fecha, monto: modo === 'neto' ? m.subtotal : v, iva_incluido: modo === 'incl', ret_isr_on: rIsr, ret_iva_on: rIva, subtotal: m.subtotal, iva: m.iva, ret_isr: m.retIsr, ret_iva: m.retIva, total: m.total });
      await saveFactura(row);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onClose();
    } catch (e) { Alert.alert('No se pudo guardar', String((e as Error).message ?? e)); } finally { setBusy(false); }
  }

  const cancelar = async () => { if (f) { setBusy(true); try { await saveFactura({ ...f, cancelada: !f.cancelada }); onClose(); } catch (e) { Alert.alert('No se pudo guardar', String((e as Error).message ?? e)); } finally { setBusy(false); } } };
  const borrar = () => f && Alert.alert('Eliminar factura', 'No se puede deshacer.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: () => deleteFactura(f.id).then(onClose).catch((e) => Alert.alert('No se pudo eliminar', String(e.message ?? e))) },
  ]);

  return (
    <Sheet visible={!!factura} onClose={onClose}>
      <Label>{f ? 'Editar factura' : 'Nueva factura'}</Label>
      {xml && <Body muted>Viene de un XML timbrado: cliente, fecha y montos ya no se editan.</Body>}
      {!data.clientes.length ? <Body muted>Primero agrega un cliente en Ajustes.</Body> : (
        <View style={{ gap: space.xs }}>
          <Text style={s.lbl}>Cliente</Text>
          <View style={s.chips}>
            {data.clientes.map((c) => (
              <Pressable key={c.id} disabled={xml} onPress={() => elegir(c.id)} accessibilityRole="button" accessibilityState={{ selected: c.id === clienteId }}
                style={[s.chip, c.id === clienteId && { backgroundColor: color.ink }]}><Text style={[s.chipTxt, c.id === clienteId && { color: color.bg }]}>{c.nombre}</Text></Pressable>
            ))}
          </View>
        </View>
      )}
      <Field label="Fecha de emisión (AAAA-MM-DD)" value={fecha} onChangeText={setFecha} editable={!xml} maxLength={10} keyboardType="numbers-and-punctuation" />
      <Field label="Folio" value={folio} onChangeText={setFolio} />
      <View style={{ gap: space.xs }}>
        <Text style={s.lbl}>El monto que escribes es…</Text>
        <View style={s.chips}>
          {([['hon', 'Honorario (sin IVA)'], ['incl', 'Total con IVA'], ['neto', 'Lo que me depositan']] as const).map(([k, t]) => (
            <Pressable key={k} disabled={xml} onPress={() => setModo(k)} accessibilityRole="button" accessibilityState={{ selected: modo === k }} style={[s.chip, modo === k && { backgroundColor: color.ink }]}>
              <Text style={[s.chipTxt, modo === k && { color: color.bg }]}>{t}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Field label="Monto ($)" value={monto} onChangeText={setMonto} editable={!xml} keyboardType="decimal-pad" />
      <Field label="Concepto" value={concepto} onChangeText={setConcepto} multiline />
      <Row t="Me retiene ISR" v={rIsr} on={(b) => !xml && setRIsr(b)} />
      <Row t="Me retiene parte del IVA" v={rIva} on={(b) => !xml && setRIva(b)} />
      {xml ? <Body muted>Montos del XML: IVA {money(f!.iva)} · ret. ISR {money(f!.ret_isr)} · ret. IVA {money(f!.ret_iva)} · depósito {money(f!.total)}</Body> : (
        <View style={s.prev}>
          <Text style={s.pv}>Honorario {money(m.subtotal)} · IVA {money(m.iva)}</Text>
          <Text style={s.pv}>Ret. ISR {money(m.retIsr)} · Ret. IVA {money(m.retIva)}</Text>
          <Text style={[s.pvTot, num]}>Te depositan {money(m.total)}</Text>
          {modo === 'neto' && !m.exacto && <Text style={s.pv}>Ningún honorario da exactamente ese neto al centavo; se usa el más cercano.</Text>}
        </View>
      )}
      <View style={s.actions}>
        {f && <Button small kind="danger" title="Eliminar" onPress={borrar} />}
        {f && <Button small title={f.cancelada ? 'Reactivar' : 'Marcar cancelada'} onPress={cancelar} />}
        <View style={{ flex: 1 }} />
        <Button title="Cancelar" onPress={onClose} />
        <Button kind="primary" title="Guardar" onPress={guardar} busy={busy} />
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  lbl: { fontFamily: font.bold, fontSize: 12, letterSpacing: 0.72, textTransform: 'uppercase', color: color.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1.5, borderColor: color.ink, justifyContent: 'center' },
  chipTxt: { fontFamily: font.semibold, fontSize: 14, color: color.ink },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  rowTxt: { fontFamily: font.medium, fontSize: 15, color: color.ink, flex: 1 },
  prev: { backgroundColor: color.surface, borderRadius: radius.card, padding: space.lg, gap: 2 },
  pv: { fontFamily: font.regular, fontSize: 14, color: color.muted },
  pvTot: { fontFamily: font.bold, fontSize: 18, color: color.ink, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
});
