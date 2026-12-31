import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Calc } from '../lib/logic';
import { textoApartar } from '../lib/apartar';
import { estado, fmtFecha, money, sum, todayStr } from '../lib/format';
import * as Haptics from 'expo-haptics';
import { pickAndImport, Resultado } from '../lib/importXml';
import { FacturaForm } from '../components/FacturaForm';
import { useStore } from '../store';
import { Body, Button, Chip, Field, Label, Money, Sheet } from '../components/ui';
import { color, font, num, radius, space } from '../theme';
import type { Factura } from '../types';

const ESTADOS = [['', 'Todas'], ['pendiente', 'Pendientes'], ['cobrada', 'Cobradas'], ['cancelada', 'Canceladas']] as const;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Chip de filtro: contorno tinta; activo = relleno tinta.
const FChip = ({ t, on, onPress }: { t: string; on: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.fchip, on && { backgroundColor: color.ink }]}>
    <Text style={[s.fchipTxt, on && { color: color.bg }]}>{t}</Text>
  </Pressable>
);

export function FacturasScreen({ onSat }: { onSat: () => void }) {
  const { data, getMes, saveFactura, saveCliente } = useStore();
  const [editing, setEditing] = useState<Factura | 'nueva' | null>(null);
  const [resultados, setResultados] = useState<Resultado[] | null>(null);
  const [importando, setImportando] = useState(false);

  async function importar() {
    setImportando(true);
    try {
      const r = await pickAndImport({ facturas: data.facturas, clientes: data.clientes, settingsRfc: data.settings.rfc, saveFactura, saveCliente });
      if (r) { setResultados(r); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }
    } catch (e) { Alert.alert('No se pudo importar', String((e as Error).message ?? e)); } finally { setImportando(false); }
  }
  const [fEstado, setFEstado] = useState<string>('');
  const [fMes, setFMes] = useState<string>('');
  const [cobro, setCobro] = useState<Factura | null>(null);
  const [fecha, setFecha] = useState(todayStr());
  const [busy, setBusy] = useState(false);

  const fs = data.facturas.slice().sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : String(b.folio).localeCompare(String(a.folio), 'es', { numeric: true })));
  const meses = [...new Set(fs.map((f) => Calc.mesDe(f.fecha)))].sort().reverse();
  const vis = fs.filter((f) => (!fMes || Calc.mesDe(f.fecha) === fMes) && (!fEstado || estado(f).k === fEstado));
  const vivas = vis.filter((f) => !f.cancelada);

  async function guardarCobro() {
    if (!cobro) return;
    if (!FECHA.test(fecha)) { Alert.alert('Fecha no válida', 'Usa el formato AAAA-MM-DD (por ejemplo 2026-12-18).'); return; }
    setBusy(true);
    try { await saveFactura({ ...cobro, fecha_cobro: fecha }); setCobro(null); }
    catch (e) { Alert.alert('No se pudo guardar', String((e as Error).message ?? e)); }
    finally { setBusy(false); }
  }

  return (
    <View style={{ gap: space.md }}>
      <View style={s.head}><Text style={s.h2}>Facturas</Text><View style={{ flexDirection: 'row', gap: space.sm }}><Button small title="Importar XML" onPress={importar} busy={importando} /><Button small kind="primary" title="+ Factura" onPress={() => setEditing('nueva')} /></View></View>
      {fs.some((f) => !f.uuid_cfdi && !f.cancelada) && <Button title="Borrador para el SAT" onPress={onSat} />}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {ESTADOS.map(([v, t]) => <FChip key={v} t={t} on={fEstado === v} onPress={() => setFEstado(v)} />)}
      </ScrollView>
      {meses.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          <FChip t="Todos los meses" on={fMes === ''} onPress={() => setFMes('')} />
          {meses.map((m) => <FChip key={m} t={Calc.mesLabel(m)} on={fMes === m} onPress={() => setFMes(m)} />)}
        </ScrollView>
      )}

      {!vis.length ? <Body muted>{fs.length ? 'No hay facturas con ese filtro.' : 'Aún no registras facturas.'}</Body> : vis.map((f) => {
        const e = estado(f);
        return (
          <Animated.View key={f.id} layout={LinearTransition.duration(180)} entering={FadeIn.duration(140)} exiting={FadeOut.duration(100)} style={[s.item, f.cancelada && { opacity: 0.6 }]}>
            <Pressable style={s.main} onPress={() => setEditing(f)} accessibilityRole="button" accessibilityLabel={`Editar factura de ${f.cliente_nombre}`}>
              <View style={{ flex: 1 }}>
                <Text style={s.t1}>{f.cliente_nombre}</Text>
                <Text style={s.t2}>{f.folio ? `#${f.folio} · ` : ''}{fmtFecha(f.fecha)}{f.concepto ? ` · ${f.concepto}` : ''}{f.uuid_cfdi ? ' · CFDI' : ''}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={[s.t1, num]}>{money(f.total)}</Text><Chip text={e.txt} tone={e.tone} /></View>
            </Pressable>
            {e.k === 'pendiente' && <View style={s.actions}><Button small kind="primary" title="Registrar cobro" onPress={() => { setCobro(f); setFecha(todayStr()); }} /></View>}
          </Animated.View>
        );
      })}

      {vis.length > 0 && (
        <View style={{ gap: space.xs, marginTop: space.sm }}>
          <View style={s.tot}><Body muted>Honorarios (sin canceladas)</Body><Money>{money(sum(vivas, 'subtotal'))}</Money></View>
          <View style={s.tot}><Body muted>Depósito neto</Body><Money>{money(sum(vivas, 'total'))}</Money></View>
        </View>
      )}

      <FacturaForm factura={editing} onClose={() => setEditing(null)} />

      <Sheet visible={!!resultados} onClose={() => setResultados(null)}>
        <Label>Resultado de la importación</Label>
        {resultados?.map((r, i) => (
          <View key={i} style={{ gap: 2 }}>
            <Text style={s.t1}>{r.ok ? '✓' : r.ok === null ? '=' : '!'} {r.name}</Text>
            <Text style={s.t2}>{r.msg}</Text>
          </View>
        ))}
        <Button kind="primary" title="Listo" onPress={() => setResultados(null)} />
      </Sheet>

      <Sheet visible={!!cobro} onClose={() => setCobro(null)}>
        <Label>Registrar cobro</Label>
        {cobro && <Body>{cobro.cliente_nombre} · {money(cobro.total)}</Body>}
        {cobro && /^\d{4}-\d{2}-\d{2}$/.test(fecha) && <Body style={{ fontFamily: font.semibold }}>{textoApartar(cobro, fecha, data, getMes)}</Body>}
        <Field label="Fecha del depósito (AAAA-MM-DD)" value={fecha} onChangeText={setFecha} keyboardType="numbers-and-punctuation" maxLength={10} />
        <Body muted>El ISR y el IVA se cuentan en el mes de esta fecha.</Body>
        <View style={{ flexDirection: 'row', gap: space.sm, justifyContent: 'flex-end' }}>
          <Button title="Cancelar" onPress={() => setCobro(null)} />
          <Button kind="primary" title="Registrar" onPress={guardarCobro} busy={busy} />
        </View>
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h2: { fontFamily: font.bold, fontSize: 24, color: color.ink },
  fchip: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1.5, borderColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  fchipTxt: { fontFamily: font.semibold, fontSize: 14, color: color.ink },
  item: { backgroundColor: color.surface, borderRadius: radius.card, overflow: 'hidden' },
  main: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  actions: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.lg },
  t1: { fontFamily: font.semibold, fontSize: 15, color: color.ink },
  t2: { fontFamily: font.regular, fontSize: 13, color: color.muted },
  tot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space.sm },
});
