import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Calc } from '../lib/logic';
import { money } from '../lib/format';
import { useStore } from '../store';
import { Body, Button, Card, Label } from '../components/ui';
import { color, font, radius, space } from '../theme';

const FORMAS: Record<string, string> = { '01': 'Efectivo', '03': 'Transferencia electrónica de fondos', '04': 'Tarjeta de crédito', '28': 'Tarjeta de débito', '99': 'Por definir' };
const METODOS: Record<string, string> = { PUE: 'Pago en una sola exhibición', PPD: 'Pago en parcialidades o diferido' };
const tasa = (p: number) => (p / 100).toFixed(6);

// Borrador para copiar al facturador gratuito del SAT (no timbra: eso se hace en el portal).
export function SatScreen({ onNueva }: { onNueva: () => void }) {
  const { data } = useStore();
  const cfg = Calc.config(data.settings), st = data.settings;
  const cands = data.facturas.filter((f) => !f.uuid_cfdi && !f.cancelada).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  const [sel, setSel] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);

  const nota = <Body muted>El facturador gratuito del SAT no tiene conexión para apps. Copia estos datos al facturador, timbra, descarga el XML y súbelo en Facturas con “Importar XML”. Así tus montos quedan exactos y la factura queda ligada a su folio fiscal.</Body>;
  if (!cands.length) {
    return <Card><Label>Borrador para el facturador del SAT</Label><Body muted>No tienes facturas por timbrar. Registra una en Facturas y vuelve aquí.</Body><Button kind="primary" title="Nueva factura" onPress={onNueva} />{nota}</Card>;
  }
  const f = cands.find((x) => x.id === sel) ?? cands[0];
  const cl = data.clientes.find((c) => c.id === f.cliente_id);
  const sat = f.sat || {};
  const forma = sat.formaPago || '03', metodo = sat.metodoPago || 'PUE';

  const copiar = async (k: string, v: string) => { await Clipboard.setStringAsync(v); Haptics.selectionAsync().catch(() => {}); setCopiado(k); setTimeout(() => setCopiado((c) => (c === k ? null : c)), 1500); };
  // Lo mismo que se ve, en texto, para “Copiar todo”.
  const lineas: string[] = [];
  const grupo = (t: string) => { lineas.push('', t.toUpperCase()); return <Label>{t}</Label>; };
  const row = (k: string, v: string | undefined | null, copy = true) => { lineas.push(`${k}: ${v || ''}`); return (
    <View key={k} style={s.row}>
      <View style={{ flex: 1 }}><Text style={s.k}>{k}</Text><Text style={[s.v, !v && { color: color.muted }]}>{v || '(falta)'}</Text></View>
      {copy && v ? <Button small title={copiado === k ? 'Copiado' : 'Copiar'} onPress={() => copiar(k, v)} /> : null}
    </View>
  ); };
  const falta = !cl?.cp || !cl?.regimen || !cl?.rfc;

  return (
    <View style={{ gap: space.md }}>
      <Text style={s.h2}>Borrador SAT</Text>
      {nota}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {cands.map((x) => (
          <Pressable key={x.id} onPress={() => setSel(x.id)} accessibilityRole="button" accessibilityState={{ selected: x.id === f.id }} style={[s.fchip, x.id === f.id && { backgroundColor: color.ink }]}>
            <Text style={[s.fchipTxt, x.id === f.id && { color: color.bg }]} numberOfLines={1}>{(x.folio || 's/f')} · {x.cliente_nombre} · {money(x.subtotal)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {falta && <Body style={{ color: color.warn }}>Al cliente le faltan datos fiscales (RFC, C.P. o régimen). Pídelos a quien te paga (salen de su constancia) y complétalos en Ajustes.</Body>}

      <Button kind="primary" title={copiado === '*' ? 'Copiado' : 'Copiar todo'} onPress={() => copiar('*', lineas.join('\n').trim())} />
      <Card>
        {grupo('Receptor (tu cliente)')}
        {row('RFC', cl?.rfc || f.cliente_rfc)}{row('Nombre o razón social', cl?.nombre || f.cliente_nombre)}{row('Código postal fiscal', cl?.cp)}{row('Régimen fiscal del receptor', cl?.regimen)}{row('Uso del CFDI', cl?.uso_cfdi)}
        {grupo('Comprobante')}
        {row('Tipo de comprobante', 'Ingreso (I)', false)}{row('Moneda', 'MXN', false)}{row('Forma de pago', `${forma} ${FORMAS[forma] ?? ''}`, false)}{row('Método de pago', `${metodo} ${METODOS[metodo] ?? ''}`, false)}
        {row('Lugar de expedición (tu C.P.)', st.cp)}{row('Folio interno', f.folio)}
        {grupo('Concepto')}
        {row('Descripción', f.concepto)}{row('Clave de producto o servicio', sat.claveProd)}{row('Clave de unidad', sat.claveUnidad || 'E48')}{row('Cantidad', '1', false)}{row('Valor unitario', f.subtotal.toFixed(2))}{row('Objeto de impuesto', '02 Sí objeto de impuesto', false)}
        {grupo('Impuestos del concepto')}
        {row(`IVA trasladado, tasa ${tasa(cfg.iva)}`, f.iva.toFixed(2))}
        {f.ret_isr_on ? row(`Retención de ISR, tasa ${tasa(cfg.retIsr)}`, f.ret_isr.toFixed(2)) : null}
        {f.ret_iva_on ? row(`Retención de IVA, tasa ${tasa(cfg.retIva)}`, f.ret_iva.toFixed(2)) : null}
        {grupo('Totales que debe mostrar')}
        {row('Subtotal', f.subtotal.toFixed(2))}{row('Total (lo que te depositan)', f.total.toFixed(2))}
      </Card>
      <Body muted>{metodo === 'PPD' ? 'Con PPD usa forma de pago 99. Cuando te paguen, emite el complemento de pago a más tardar el día 5 del mes siguiente.' : 'PUE es solo si te pagan completo antes de que termine el mes en que facturas. Si tu cliente suele tardar más, usa PPD.'}</Body>
    </View>
  );
}

const s = StyleSheet.create({
  h2: { fontFamily: font.bold, fontSize: 24, color: color.ink },
  fchip: { minHeight: 44, maxWidth: 280, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1.5, borderColor: color.ink, justifyContent: 'center' },
  fchipTxt: { fontFamily: font.semibold, fontSize: 14, color: color.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  k: { fontFamily: font.regular, fontSize: 12, color: color.muted },
  v: { fontFamily: font.semibold, fontSize: 15, color: color.ink },
});
