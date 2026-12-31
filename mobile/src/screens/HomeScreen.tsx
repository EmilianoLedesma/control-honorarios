import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Calc, Declaracion, Recurrente } from '../lib/logic';
import { estado, fmtFecha, mesesPendientes, money, plazoMes, sum, todayStr } from '../lib/format';
import { useStore } from '../store';
import { Body, Button, Card, Chip, Label, Money } from '../components/ui';
import { ProgressBar, useCountUp } from '../components/motion';
import { DineroInicio } from './DineroScreen';
import { color, font, num, radius, space } from '../theme';
import type { Factura } from '../types';

type Props = { onTab: (t: 'dinero' | 'facturas' | 'declarar' | 'ajustes') => void; onOpenMes: (mes: string) => void; onCobrar: (id: string) => void; onRepetir: (base: Factura) => void };

// Cifra grande con los centavos más pequeños.
function BigMoney({ n }: { n: number }) {
  const t = money(useCountUp(n)), i = t.lastIndexOf('.');
  return <Text style={[s.amount, num]}>{i < 0 ? t : t.slice(0, i)}{i >= 0 && <Text style={s.cents}>{t.slice(i)}</Text>}</Text>;
}

// De lo depositado en el mes, qué parte es del SAT (naranja) y cuál es tuya.
function Reparto({ d }: { d: Declaracion }) {
  const r = Calc.reparto(d);
  if (!(r.depositado > 0)) return null;
  const p = Math.min(100, Math.max(0, (r.apartar / r.depositado) * 100));
  return (
    <View style={{ gap: space.sm }}>
      <View style={s.parte} importantForAccessibility="no-hide-descendants"><View style={[s.parteSat, { width: `${p}%` }]} /></View>
      <Text style={s.heroTxt}>De {money(r.depositado)} que te depositaron, <Text style={s.fuerte}>te quedan {money(r.libre)}</Text>.</Text>
    </View>
  );
}

export function HomeScreen({ onTab, onOpenMes, onCobrar, onRepetir }: Props) {
  const { data, getMes } = useStore();
  const cfg = Calc.config(data.settings);
  const hoy = todayStr(), mes = hoy.slice(0, 7), anio = hoy.slice(0, 4);
  const fs = data.facturas;

  if (!fs.length) {
    const ok1 = !!(data.settings.rfc && data.settings.cp), ok2 = data.clientes.length > 0;
    const pasos: [boolean, string, string][] = [
      [ok1, 'Tus datos', 'RFC y código postal, en Ajustes'],
      [ok2, 'Quien te paga', 'Agrega tu primer cliente, en Ajustes'],
      [false, 'Tu primera factura', 'Con ella se calcula todo lo demás'],
    ];
    const hechos = pasos.filter((p) => p[0]).length;
    const mesDecl = Calc.limite17(Calc.prevMes(mes)).fecha >= hoy ? Calc.prevMes(mes) : mes;
    return (
      <View style={{ gap: space.lg }}>
        <View style={s.hero}>
          <View style={[s.arc, { width: 260, height: 260, top: -90, right: -90 }]} />
          <View style={[s.arc, { width: 180, height: 180, top: -50, right: -40, opacity: 0.6 }]} />
          <Label light>Bienvenida</Label>
          <Text style={s.welcome}>Sabe cuánto apartar antes del 17</Text>
          <Text style={s.heroTxt}>Registra tus facturas y cobros; Diecisiete calcula tu ISR e IVA de RESICO cada mes.</Text>
        </View>

        <Card>
          <View style={s.head}><Label>Empieza aquí</Label><Text style={s.t2}>{hechos} de 3</Text></View>
          <ProgressBar pct={(hechos / 3) * 100} />
          {pasos.map(([ok, t, d]) => (
            <View key={t} style={s.paso}>
              <Text style={[s.check, ok && { color: color.good }]}>{ok ? '✓' : '○'}</Text>
              <View style={{ flex: 1 }}><Text style={[s.t1, ok && { color: color.muted }]}>{t}</Text><Text style={s.t2}>{d}</Text></View>
            </View>
          ))}
          <Button kind="primary" title={ok1 && ok2 ? 'Registrar mi primera factura' : 'Ir a Ajustes'} onPress={() => onTab(ok1 && ok2 ? 'facturas' : 'ajustes')} />
        </Card>

        <Card>
          <Label>Tu próxima declaración</Label>
          <Text style={s.t1}>{Calc.mesLabel(mesDecl)}</Text>
          <Body muted>Se presenta a más tardar el {Calc.fechaLarga(Calc.limite17(mesDecl).fecha)}. Te avisamos con anticipación si activas el recordatorio en Ajustes.</Body>
          <Chip text={plazoMes(mesDecl, getMes(mesDecl)).txt} tone={plazoMes(mesDecl, getMes(mesDecl)).tone} />
        </Card>
      </View>
    );
  }

  const decl = (m: string) => Calc.declaracion(m, fs, cfg, { ivaAcreditable: getMes(m).iva_acreditable });
  const dec = decl(mes);
  const pend = fs.filter((f) => !f.cancelada && !f.fecha_cobro);
  const cobAnio = sum(fs.filter((f) => !f.cancelada && f.fecha_cobro && f.fecha_cobro.slice(0, 4) === anio), 'subtotal');
  const tope = Calc.topeAnual(cfg, anio);
  const pct = Math.min(100, (cobAnio / tope) * 100);
  const pendMeses = mesesPendientes(fs, getMes);
  const hm = pendMeses[0] ?? mes;
  const hd = hm === mes ? dec : decl(hm);
  const pz = plazoMes(hm, getMes(hm));
  const toca = Recurrente.pendientes(fs, hoy).slice(0, 3); // clientes de cada mes que aún no tienen la de este
  const revisar = fs.flatMap((f) => { const a = Calc.avisoCfdi(f, hoy); return a ? [{ f, a }] : []; }).slice(0, 3);
  const mesNombre = Calc.mesLabel(mes).split(' de ')[0];

  return (
    <View style={{ gap: space.lg }}>
      <View style={s.hero} accessibilityLabel={`Para apartar ${money(hd.totalPagar)}`}>
        <View style={[s.arc, { width: 260, height: 260, top: -90, right: -90 }]} />
        <View style={[s.arc, { width: 180, height: 180, top: -50, right: -40, opacity: 0.6 }]} />
        <Label light>Para apartar · {Calc.mesLabel(hm)}</Label>
        <BigMoney n={hd.totalPagar} />
        <Text style={s.heroTxt}>
          {hd.sinCobros ? 'No hay cobros en ese mes: presenta en ceros o suspende actividades.'
            : `ISR ${money(hd.isrPagar)} + IVA ${money(hd.ivaPagar)}. Se presenta a más tardar el ${Calc.fechaLarga(Calc.limite17(hm).fecha)}.`}
        </Text>
        <Reparto d={hd} />
        <Chip text={pz.txt} tone={pz.tone} />
        <Button kind="primary" title="Abrir declaración" onPress={() => onOpenMes(hm)} style={s.heroBtn} />
      </View>

      {toca.map(({ base }) => (
        <Card key={base.id} style={s.toca}>
          <Label>Toca facturar · {mesNombre}</Label>
          <Text style={s.tocaCli}>{base.cliente_nombre}</Text>
          <Body>Igual que la de {Calc.mesLabel(Calc.mesDe(base.fecha)).split(' de ')[0]}: {money(base.subtotal)} más IVA, te depositan {money(base.total)}.</Body>
          <Button kind="primary" title="Preparar factura" onPress={() => onRepetir(base)} />
        </Card>
      ))}

      {revisar.map(({ f, a }) => (
        <Card key={f.id} style={s.toca}>
          <Label>{a.tipo === 'reexpedir' ? 'Factura por sustituir' : 'Falta el complemento de pago'}</Label>
          <Text style={s.tocaCli}>{f.folio ? `#${f.folio} · ` : ''}{f.cliente_nombre}</Text>
          <Body>{a.tipo === 'reexpedir'
            ? `Es PUE y no te pagaron en ${Calc.mesLabel(Calc.mesDe(f.fecha)).split(' de ')[0]}. Cancélala en el SAT y emite otra como PPD con forma de pago 99, relacionada como sustitución. Después márcala aquí como cancelada e importa la nueva.`
            : `Es PPD y ya te pagaron. Emite el complemento de pago en el SAT a más tardar el ${Calc.fechaLarga(a.limite)}.`}</Body>
          <Button title="Ver facturas" onPress={() => onTab('facturas')} />
        </Card>
      ))}

      <View style={s.stats}>
        <Card style={s.stat}><Label>Cobrado en {mesNombre}</Label><Money>{money(dec.ingresos)}</Money><Body muted>{dec.cobradas.length} cobro(s), sin IVA</Body></Card>
        <Card style={s.stat}><Label>Por cobrar</Label><Money>{money(sum(pend, 'total'))}</Money><Body muted>{pend.length} factura(s), neto</Body></Card>
      </View>
      <Card>
        <Label>Tope anual {anio} · {pct.toFixed(1)} %</Label>
        <ProgressBar pct={pct} />
        <Body muted>{money(cobAnio)} de {money(tope)}</Body>
      </Card>

      <DineroInicio onAbrir={() => onTab('dinero')} />

      {pendMeses.slice(1).length > 0 && <Label>También pendientes</Label>}
      {pendMeses.slice(1).map((m) => {
        const d = decl(m), p = plazoMes(m, getMes(m));
        return (
          <Pressable key={m} style={s.row} onPress={() => onOpenMes(m)} accessibilityRole="button">
            <View style={{ flex: 1 }}><Text style={s.t1}>{Calc.mesLabel(m)}</Text><Text style={s.t2}>Límite {fmtFecha(Calc.limite17(m).fecha)}{d.sinCobros ? ' · sin cobros' : ''}</Text></View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={[s.t1, num]}>{money(d.totalPagar)}</Text><Chip text={p.txt} tone={p.tone} /></View>
          </Pressable>
        );
      })}

      {pend.length > 0 && <View style={s.head}><Label>Por cobrar</Label><Button small title="Ver todas" onPress={() => onTab('facturas')} /></View>}
      {pend.slice(0, 5).map((f) => {
        const e = estado(f);
        return (
          <View key={f.id} style={s.row}>
            <View style={{ flex: 1 }}><Text style={s.t1}>{f.cliente_nombre}</Text><Text style={s.t2}>{f.folio ? `#${f.folio} · ` : ''}{fmtFecha(f.fecha)}</Text></View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={[s.t1, num]}>{money(f.total)}</Text><Chip text={e.txt} tone={e.tone} /></View>
            <Button small kind="primary" title="Cobrar" onPress={() => onCobrar(f.id)} />
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: color.ink, borderRadius: radius.hero, padding: space.xxl, gap: space.md, overflow: 'hidden' },
  arc: { position: 'absolute', borderRadius: 999, borderWidth: 14, borderColor: color.orbit },
  amount: { fontFamily: font.bold, fontSize: 52, color: color.bg, lineHeight: 58 },
  cents: { fontSize: 26 },
  parte: { height: 10, borderRadius: 5, backgroundColor: color.bg, overflow: 'hidden' },
  parteSat: { height: 10, backgroundColor: color.orbit },
  fuerte: { fontFamily: font.semibold, color: color.bg },
  heroTxt: { fontFamily: font.regular, fontSize: 15, color: '#d9d4cf' },
  welcome: { fontFamily: font.bold, fontSize: 28, lineHeight: 34, color: color.bg },
  paso: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  check: { fontFamily: font.bold, fontSize: 20, color: color.muted, width: 24, textAlign: 'center' },
  heroBtn: { backgroundColor: color.bg, marginTop: space.xs },
  toca: { backgroundColor: color.warnSoft },
  tocaCli: { fontFamily: font.semibold, fontSize: 18, color: color.ink },
  stats: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, padding: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: color.surface, borderRadius: radius.card, padding: space.lg },
  t1: { fontFamily: font.semibold, fontSize: 15, color: color.ink },
  t2: { fontFamily: font.regular, fontSize: 13, color: color.muted },
});
