import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Calc } from '../lib/logic';
import { aMonto, fmtFecha, money, todayStr } from '../lib/format';
import { Body, Button, Card, Chip, Field, Label } from './ui';
import { color, font, num, space } from '../theme';
import type { Mes } from '../types';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const SIN_CUMPLIR = { declarada: false, fecha_presentacion: null, fecha_pago: null, monto_pagado: null, num_operacion: null } as const;
const SIN_PAGO = { fecha_pago: null, monto_pagado: null, num_operacion: null } as const;

// Dos pasos: presentada (fecha) y pagada (fecha, monto, número de operación). Montos y fechas inválidos no se guardan.
export function Cumplimiento({ md, totalPagar, onSave }: { md: Mes; totalPagar: number; onSave: (patch: Partial<Mes>) => Promise<unknown> }) {
  const [fPres, setFPres] = useState(md.fecha_presentacion ?? todayStr());
  const [fPago, setFPago] = useState(md.fecha_pago ?? todayStr());
  const [monto, setMonto] = useState(String(md.monto_pagado ?? totalPagar.toFixed(2)));
  const [oper, setOper] = useState(md.num_operacion ?? '');
  const ok = (f: string) => FECHA.test(f.trim());

  function presentada(b: boolean) {
    Haptics.selectionAsync().catch(() => {});
    if (b) { onSave({ declarada: true, fecha_presentacion: ok(fPres) ? fPres.trim() : todayStr() }); return; }
    Alert.alert('Quitar presentación', 'Se borrarán también la fecha, el monto y el número de operación del pago.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: () => onSave({ ...SIN_CUMPLIR }) },
    ]);
  }

  function guardarPago() {
    if (!ok(fPago)) { Alert.alert('Revisa la fecha', 'Usa el formato AAAA-MM-DD.'); return; }
    onSave({ fecha_pago: fPago.trim(), monto_pagado: aMonto(monto), num_operacion: oper.trim() || null });
  }

  const quitarPago = () => Alert.alert('Quitar pago', 'Se borrarán la fecha, el monto y el número de operación.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Quitar', style: 'destructive', onPress: () => onSave({ ...SIN_PAGO }) },
  ]);

  return (
    <Card>
      <Label>Cumplimiento</Label>
      <View style={s.row}>
        <Text style={s.rowTxt}>Ya presenté esta declaración</Text>
        <Switch value={md.declarada} onValueChange={presentada} trackColor={{ true: color.ink, false: color.field }} thumbColor={color.raise} />
      </View>
      {md.declarada && (
        <>
          <Field label="Fecha de presentación (AAAA-MM-DD)" value={fPres} onChangeText={setFPres} autoCapitalize="none"
            onEndEditing={() => { if (ok(fPres) && fPres.trim() !== md.fecha_presentacion) onSave({ fecha_presentacion: fPres.trim() }); }} />
          <Label>Pago</Label>
          <Field label="Fecha de pago (AAAA-MM-DD)" value={fPago} onChangeText={setFPago} autoCapitalize="none" />
          <Field label="Monto pagado ($)" value={monto} onChangeText={setMonto} keyboardType="decimal-pad" />
          <Field label="Número de operación (opcional)" value={oper} onChangeText={setOper} autoCapitalize="characters" />
          <Button kind="primary" title={md.fecha_pago ? 'Actualizar pago' : 'Guardar pago'} onPress={guardarPago} />
          {md.fecha_pago && <Button small title="Quitar pago" onPress={quitarPago} />}
        </>
      )}
    </Card>
  );
}

// Últimos 12 meses presentados, del más reciente al más antiguo.
export function Historial({ meses, onPick }: { meses: Mes[]; onPick: (mes: string) => void }) {
  const lista = meses.filter((m) => m.declarada).sort((a, b) => (a.mes < b.mes ? 1 : -1)).slice(0, 12);
  return (
    <Card>
      <Label>Historial</Label>
      {lista.length === 0 && <Body muted>Aquí verás las declaraciones que marques como presentadas.</Body>}
      {lista.map((m) => {
        const pagada = Calc.estadoMes(m) === 'pagada';
        return (
          <Pressable key={m.mes} style={s.hrow} onPress={() => onPick(m.mes)} accessibilityRole="button" accessibilityLabel={`Abrir ${Calc.mesLabel(m.mes)}`}>
            <View style={{ flex: 1 }}>
              <Text style={s.ht}>{Calc.mesLabel(m.mes)}</Text>
              <Text style={s.hs}>{pagada ? `Pagada ${fmtFecha(m.fecha_pago)}` : `Presentada ${fmtFecha(m.fecha_presentacion)}`}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              {m.monto_pagado != null && <Text style={[s.ht, num]}>{money(m.monto_pagado)}</Text>}
              <Chip text={pagada ? 'Pagada' : 'Falta pagar'} tone={pagada ? 'good' : 'warn'} />
            </View>
          </Pressable>
        );
      })}
    </Card>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: space.md },
  rowTxt: { fontFamily: font.medium, fontSize: 15, color: color.ink, flex: 1 },
  hrow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44, paddingVertical: space.xs },
  ht: { fontFamily: font.semibold, fontSize: 15, color: color.ink },
  hs: { fontFamily: font.regular, fontSize: 13, color: color.muted },
});
