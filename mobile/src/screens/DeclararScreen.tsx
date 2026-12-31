import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { Calc, Declaracion } from '../lib/logic';
import { Finanzas } from '../lib/finanzas';
import { fmtFecha, money, plazoMes, todayStr } from '../lib/format';
import { useStore } from '../store';
import { Body, Button, Card, Chip, Field, Label, Seccion } from '../components/ui';
import { Cumplimiento, Historial } from '../components/Cumplimiento';
import { color, font, num, radius, space } from '../theme';

const texto = (d: Declaracion) => [
  `Declaración de ${Calc.mesLabel(d.mes)} (RESICO)`,
  `Ingresos cobrados sin IVA: ${money(d.ingresos)}`,
  `Tasa de ISR: ${d.tasa} % → ISR causado ${money(d.isrCausado)}`,
  `ISR retenido por tus clientes: ${money(d.retIsr)}`,
  d.isrFavor > 0 ? `ISR a favor: ${money(d.isrFavor)}` : `ISR a pagar: ${money(d.isrPagar)}`,
  `IVA cobrado: ${money(d.ivaCobrado)} | IVA retenido: ${money(d.retIva)} | ${d.iva7 ? `Opción del 7 %: ${money(d.ivaCausado)}` : `IVA acreditable: ${money(d.ivaAcreditable)}`}`,
  d.ivaFavor > 0 ? `IVA a favor: ${money(d.ivaFavor)}` : `IVA a pagar: ${money(d.ivaPagar)}`,
  `TOTAL A PAGAR: ${money(d.totalPagar)}`,
  `Fecha límite: ${Calc.fechaLarga(Calc.limite17(d.mes).fecha)}`,
].join('\n');

const Line = ({ t, v, total, sub }: { t: string; v: string; total?: boolean; sub?: boolean }) => (
  <View style={[s.line, total && s.lineTotal]}><Text style={[s.lt, sub && { color: color.muted }, total && { fontFamily: font.bold }]}>{t}</Text><Text style={[s.lv, num, total && { fontFamily: font.bold }]}>{v}</Text></View>
);

export function DeclararScreen({ mes: mesIn }: { mes: string | null }) {
  const { data, getMes, saveMes, saveSettings } = useStore();
  const cfg = Calc.config(data.settings);
  const hoyMes = todayStr().slice(0, 7);

  // Meses disponibles: este, el anterior, los de cobros y los ya guardados.
  const set = new Set([hoyMes, Calc.prevMes(hoyMes)]);
  data.facturas.forEach((f) => { if (f.fecha_cobro) set.add(Calc.mesDe(f.fecha_cobro)); });
  data.meses.forEach((m) => set.add(m.mes));
  const lista = [...set].sort().reverse();
  const inicial = mesIn && lista.includes(mesIn) ? mesIn : lista.find((m) => m <= hoyMes && data.facturas.some((f) => !f.cancelada && f.fecha_cobro && Calc.mesDe(f.fecha_cobro) === m)) ?? hoyMes;
  const [mes, setMes] = useState(inicial);
  useEffect(() => { if (mesIn) setMes(mesIn); }, [mesIn]);

  const md = getMes(mes);
  const [acred, setAcred] = useState(String(md.iva_acreditable || 0));
  useEffect(() => { setAcred(String(getMes(mes).iva_acreditable || 0)); }, [mes]); // eslint-disable-line react-hooks/exhaustive-deps

  const d = Calc.declaracion(mes, data.facturas, cfg, { ivaAcreditable: md.iva_acreditable });
  const ivaGastos = Finanzas.ivaGastos(mes, data.fin); // capturado en Dinero; nunca se aplica solo
  const lim = Calc.limite17(mes), pz = plazoMes(mes, md);
  const guardar = (patch: Parameters<typeof saveMes>[1]) => saveMes(mes, patch).catch((e) => Alert.alert('No se pudo guardar', String((e as Error).message ?? e)));

  return (
    <View style={{ gap: space.md }}>
      <Text style={s.h2}>Declaración mensual</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {lista.map((m) => (
          <Pressable key={m} onPress={() => setMes(m)} accessibilityRole="button" accessibilityState={{ selected: m === mes }} style={[s.fchip, m === mes && { backgroundColor: color.ink }]}>
            <Text style={[s.fchipTxt, m === mes && { color: color.bg }]}>{Calc.mesLabel(m)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Card>
        <Body>Se presenta a más tardar el <Text style={{ fontFamily: font.bold }}>{Calc.fechaLarga(lim.fecha)}</Text></Body>
        <Chip text={pz.txt} tone={pz.tone} />
        {lim.movida && <Body muted>El 17 cae en fin de semana, así que se recorre al lunes. Si además es día inhábil, pasa al siguiente día hábil.</Body>}
        {d.sinCobros && <Body style={{ color: color.warn }}>No registraste cobros en este mes. Si sigues dado de alta, presenta la declaración en ceros o suspende actividades en el SAT.</Body>}
      </Card>

      {d.cobradas.map((f) => (
        <View key={f.id} style={s.cobro}>
          <View style={{ flex: 1 }}>
            <Text style={s.lt}>{f.cliente_nombre}</Text>
            <Text style={s.t2}>Cobro {fmtFecha(f.fecha_cobro)}{f.folio ? ` · #${f.folio}` : ''} · IVA {money(f.iva)} · ret. {money(f.ret_isr + f.ret_iva)}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}><Text style={[s.lv, num]}>{money(f.subtotal)}</Text><Text style={s.t2}>sin IVA</Text></View>
        </View>
      ))}

      <Card>
        <Label>ISR (RESICO)</Label>
        <Line t="Ingresos cobrados, sin IVA" v={money(d.ingresos)} />
        <Line sub t="Tasa según tu ingreso del mes" v={`${d.tasa} %`} />
        <Line t="ISR causado" v={money(d.isrCausado)} />
        <Line t="Menos: ISR que te retuvieron" v={`− ${money(d.retIsr)}`} />
        <Line total t={d.isrFavor > 0 ? 'ISR a favor' : 'ISR a pagar'} v={money(d.isrFavor > 0 ? d.isrFavor : d.isrPagar)} />
      </Card>

      <Card>
        <Label>IVA</Label>
        <Line t="IVA de lo cobrado" v={money(d.ivaCobrado)} />
        {d.iva7 && <Line t={`Opción del 7 % sobre ${money(d.base7)}`} v={money(d.ivaCausado)} />}
        <Line t="Menos: IVA que te retuvieron" v={`− ${money(d.retIva)}`} />
        {!d.iva7 && <Field label="Menos: IVA acreditable de tus gastos ($)" value={acred} onChangeText={setAcred} keyboardType="decimal-pad"
          onEndEditing={() => guardar({ iva_acreditable: Math.max(0, parseFloat(acred) || 0) })} />}
        {!d.iva7 && ivaGastos > 0 && ivaGastos !== (md.iva_acreditable || 0) && <Button small title={`Usar ${money(ivaGastos)} de tus gastos con factura`} onPress={() => { setAcred(String(ivaGastos)); guardar({ iva_acreditable: ivaGastos }); }} />}
        <Line total t={d.ivaFavor > 0 ? 'IVA a favor' : 'IVA a pagar'} v={money(d.ivaFavor > 0 ? d.ivaFavor : d.ivaPagar)} />
      </Card>

      <View style={s.tile}>
        <Text style={s.tileL}>Total a pagar al SAT por {Calc.mesLabel(mes)}</Text>
        <Text style={[s.tileV, num]}>{money(d.totalPagar)}</Text>
      </View>

      <Cumplimiento key={mes} md={md} totalPagar={d.totalPagar} onSave={guardar} />
      <Button title="Compartir resumen" onPress={() => Share.share({ message: texto(d) })} />

      {d.isrFavor > 0 && <Body muted>Te retuvieron más ISR del que causaste. Puedes pedir la devolución al mes siguiente, o juntar todo lo del año y pedirlo desde el 17 de enero (regla 3.13.33).</Body>}
      {d.iva7 ? <Body muted>Usas la opción del 7 % de IVA en {mes.slice(0, 4)}, así que el IVA de tus gastos no se resta.</Body> : <Body muted>IVA acreditable: solo cuenta el IVA de gastos de tu actividad con factura (CFDI) y que sí pagaste. Con RESICO no hay deducciones para el ISR. Si tienes dudas, pregunta a un contador.</Body>}

      {mes.slice(0, 4) === '2027' && (
        <Card>
          <View style={s.line}>
            <Text style={[s.lt, { fontFamily: font.semibold }]}>Ya elegí el 7 % de IVA en el SAT</Text>
            <Switch value={cfg.iva7 === '2027'} accessibilityLabel="Ya elegí el 7 % de IVA en el SAT" trackColor={{ true: color.ink, false: color.field }} thumbColor={color.raise}
              onValueChange={(v) => { saveSettings({ ...data.settings, iva7: v ? '2027' : '' }).catch((e) => Alert.alert('No se pudo guardar', String((e as Error).message ?? e))); }} />
          </View>
          <Body muted>Es opcional: se elige contestando SI en tu primera declaración del año y no se puede cambiar hasta 2028. Actívalo solo cuando ya lo hayas elegido, porque cambia el cálculo de todo 2027.</Body>
        </Card>
      )}

      <Seccion titulo="Cómo presentarla en el portal del SAT">
        {['Entra con tu RFC y contraseña al portal del SAT, sección Declaraciones.',
          'Elige el pago provisional mensual de ISR de RESICO. El SAT precarga tus facturas emitidas: compara sus ingresos con los de arriba.',
          d.iva7 ? 'Contesta SI a “¿Deseas aplicar la opción de declarar el IVA al 7%?”: el IVA va en esa misma declaración.' : 'Presenta también la declaración de IVA del mismo mes.',
          'Si sale cantidad a pagar, el portal te da una línea de captura para pagar en banca en línea. Guarda el acuse.',
          'Regresa aquí, marca la declaración como presentada y registra tu pago.'].map((t, i) => <Body key={i}>{i + 1}. {t}</Body>)}
        <Body muted>Los nombres exactos del menú cambian de vez en cuando. Esta herramienta es un apoyo de control, no una asesoría fiscal.</Body>
      </Seccion>
      <Historial meses={data.meses} onPick={setMes} />
    </View>
  );
}

const s = StyleSheet.create({
  h2: { fontFamily: font.bold, fontSize: 24, color: color.ink },
  fchip: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1.5, borderColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  fchipTxt: { fontFamily: font.semibold, fontSize: 14, color: color.ink },
  cobro: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: color.surface, borderRadius: radius.card, padding: space.lg },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md, minHeight: 32 },
  lineTotal: { borderTopWidth: 1, borderTopColor: color.field, paddingTop: space.sm, marginTop: space.xs },
  lt: { fontFamily: font.medium, fontSize: 15, color: color.ink, flex: 1 },
  lv: { fontFamily: font.semibold, fontSize: 15, color: color.ink },
  t2: { fontFamily: font.regular, fontSize: 13, color: color.muted },
  tile: { backgroundColor: color.ink, borderRadius: radius.card, padding: space.xl, gap: space.xs },
  tileL: { fontFamily: font.bold, fontSize: 12, letterSpacing: 0.72, textTransform: 'uppercase', color: color.bg },
  tileV: { fontFamily: font.bold, fontSize: 36, color: color.bg },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: space.md },
  rowTxt: { fontFamily: font.medium, fontSize: 15, color: color.ink, flex: 1 },
});
