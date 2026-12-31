import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Calc } from '../lib/logic';
import { Finanzas, MovVista, Proximo } from '../lib/finanzas';
import { fmtFecha, money, todayStr } from '../lib/format';
import { useStore } from '../store';
import { Body, Button, Card, Field, Label } from '../components/ui';
import { Abrir, DineroSheet, FChip } from '../components/DineroForms';
import { color, font, num, radius, space } from '../theme';
import type { Fijo, Movimiento } from '../types';

const SECS = [['resumen', 'Resumen'], ['movs', 'Movimientos'], ['fijos', 'Pagos fijos'], ['plan', 'Planes'], ['cuentas', 'Cuentas']] as const;
type Sec = (typeof SECS)[number][0];
const mesCorto = (m: string) => Calc.mesLabel(m).split(' de ')[0];
const corto = (f: string) => `${Number(f.slice(8))} ${mesCorto(f.slice(0, 7)).slice(0, 3)}`;
const cuando = (d: number) => (d < -1 ? `Venció hace ${-d} días` : d === -1 ? 'Venció ayer' : d === 0 ? 'Es hoy' : d === 1 ? 'Mañana' : `En ${d} días`);
const Barra = ({ pct, mal, l }: { pct: number; mal?: boolean; l: string }) => (
  <View style={s.track} accessibilityRole="progressbar" accessibilityLabel={l} accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.min(100, pct)) }}><View style={[s.fill, { width: `${Math.min(100, Math.max(0, pct))}%`, backgroundColor: mal ? color.bad : color.signal }]} /></View>
);

/** Lista de próximos pagos con su botón. La usan Dinero e Inicio. */
export function Proximos({ px, onAbrir }: { px: Proximo[]; onAbrir: (a: Abrir) => void }) {
  const { data } = useStore();
  return <>{px.map((p, i) => (
    <View key={p.tipo + p.id + p.fecha} style={[s.fila, i === px.length - 1 && { borderBottomWidth: 0 }]}>
      <View style={{ flex: 1 }}><Text style={s.t1}>{p.nombre}</Text><Text style={[s.t2, p.dias < 0 && { color: color.bad }]}>{cuando(p.dias)} · {corto(p.fecha)}</Text></View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}><Text style={[s.t1, num]}>{money(p.monto)}</Text>
        {p.tipo === 'fijo' ? <Button small title="Ya lo pagué" onPress={() => onAbrir({ k: 'pago', fijo: data.fin.fijos.find((f) => f.id === p.id)!, mes: p.mes })} />
          : <Button small title="Pagar" onPress={() => (data.fin.cuentas.some((c) => c.tipo !== 'credito') ? onAbrir({ k: 'mov', tipo: 'traspaso', destino: p.id, monto: p.monto }) : Alert.alert('Falta una cuenta', 'Agrega la cuenta con la que pagas la tarjeta.'))} />}</View>
    </View>
  ))}</>;
}

export function DineroScreen({ onFactura, onMes }: { onFactura: () => void; onMes: (m: string) => void }) {
  const { data, finOk, saveSettings } = useStore(), fin = data.fin, hoy = todayStr(), mes = hoy.slice(0, 7), cfg = Calc.config(data.settings);
  const [sec, setSec] = useState<Sec>('resumen'), [abrir, setAbrir] = useState<Abrir | null>(null), [cat, setCat] = useState(''), [q, setQ] = useState(''), [mas, setMas] = useState(40), [busy, setBusy] = useState(false);
  const args = [fin, data.facturas, data.meses] as const;

  if (!finOk) return <Card><Label>Dinero</Label><Body>Aquí vas a llevar tus cuentas, gastos, pagos fijos y metas. Falta activar esta sección en el servidor; el resto de la app funciona normal.</Body></Card>;
  if (!data.settings.finanzas) return (
    <View style={{ gap: space.lg }}>
      <View style={s.hero}><Label light>Dinero</Label><Text style={s.titulo}>Sabe cuánto puedes gastar de verdad</Text><Text style={s.heroTxt}>Junta lo que cobras con lo que gastas: cuentas, pagos fijos, presupuestos y metas. Diecisiete ya sabe qué parte es del SAT.</Text>
        <Button title="Empezar" busy={busy} style={s.claro} onPress={() => { setBusy(true); saveSettings({ ...data.settings, finanzas: hoy }).catch((e) => Alert.alert('No se pudo guardar', String(e.message ?? e))).finally(() => setBusy(false)); }} /></View>
      <Body muted>Al empezar aceptas que guardemos tus cuentas (solo nombre y saldo), gastos, pagos y metas para mostrarte estas cuentas. No captures números de cuenta ni de tarjeta. Puedes borrarlo todo cuando quieras.</Body>
      <Button title="Leer el aviso de privacidad" onPress={() => Linking.openURL(`${process.env.EXPO_PUBLIC_WEB_URL}privacidad/`)} />
    </View>
  );

  const verCat = (c: string) => { setCat(c); setQ(''); setSec('movs'); };
  const verMov = (m: MovVista) => {
    if (m.auto === 'cobro') return onFactura(); if (m.auto === 'sat') return onMes(m.ref!);
    if (m.tipo === 'ahorro') { const g = fin.metas.find((x) => x.id === m.meta_id); if (g) setAbrir({ k: 'abono', meta: g }); return; }
    setAbrir({ k: 'mov', mov: m as Movimiento });
  };

  const resumen = () => {
    const d = Finanzas.disponible(...args, cfg, hoy), px = Finanzas.proximos(...args, hoy, 15), r = Finanzas.resumenMes(mes, ...args, cfg), pr = Object.fromEntries(Finanzas.presupuestos(mes, fin).map((p) => [p.categoria, p])), av = Finanzas.avisos(...args, cfg, hoy);
    const t = Finanzas.tendencia(...args, cfg, hoy, 6), mx = Math.max(1, ...t.map((m) => Math.max(m.ingresos - m.sat, m.gastos))), col = Finanzas.colchon(...args, cfg, hoy), nuevo = !fin.cuentas.length && !fin.movimientos.length;
    return <>
      <View style={s.hero}>
        <Label light>Puedes gastar</Label><Text style={[s.grande, num]}>{money(Math.max(0, d.total))}</Text>
        <Text style={s.heroTxt}>{d.total < 0 ? `Te faltan ${money(-d.total)} para cubrir lo que ya tienes comprometido.` : d.total === 0 ? 'Registra tus cuentas o lo que te entró para hacer la cuenta.' : `Son ${money(d.porDia)} al día hasta que termine ${mesCorto(mes)}.`}</Text>
        {d.partes.map((p) => <View key={p.t} style={s.parte}><Text style={s.heroTxt}>{p.t}</Text><Text style={[s.parteV, num]}>{p.v < 0 ? '− ' : ''}{money(Math.abs(p.v))}</Text></View>)}
        <Button title="¿Me alcanza?" style={s.claro} onPress={() => setAbrir({ k: 'alcanza' })} />
      </View>
      {nuevo && <Card><Label>Empieza aquí</Label><Body>Agrega dónde tienes tu dinero: efectivo, tu cuenta y tu tarjeta, con el saldo de hoy.</Body><Button kind="primary" title="Agregar cuenta" onPress={() => setAbrir({ k: 'cuenta' })} /></Card>}
      <Card><Label>Lo que viene</Label>{px.length ? <Proximos px={px.slice(0, 5)} onAbrir={setAbrir} /> : <><Body muted>Nada por pagar en los próximos 15 días.</Body><Button small title="Agregar pago fijo" onPress={() => setAbrir({ k: 'fijo' })} /></>}</Card>
      {av.map((a) => <Card key={a.categoria} style={{ backgroundColor: color.warnSoft }}><Label>{a.categoria}</Label><Text style={s.aviso}>{a.k === 'pasado' ? `Te pasaste por ${money(a.monto)}` : a.k === 'casi' ? `Te quedan ${money(a.monto)} de tu presupuesto` : `Llevas ${money(a.monto)} más de lo normal`}</Text><Button small title="Ver gastos" onPress={() => verCat(a.categoria)} /></Card>)}
      {!nuevo && <Card><View style={s.cab}><Label>En qué se va · {mesCorto(mes)}</Label><Text style={[s.t1, num]}>{money(r.gastos)}</Text></View>{r.porCategoria.length ? r.porCategoria.slice(0, 6).map((c) => { const p = pr[c.categoria]; return (
        <Pressable key={c.categoria} onPress={() => verCat(c.categoria)} accessibilityRole="button" style={{ gap: 6, minHeight: 48 }}><View style={s.cab}><Text style={s.t1}>{c.categoria}</Text><Text style={[s.t1, num]}>{money(c.monto)}</Text></View><Barra l={c.categoria} pct={p ? p.pct : (c.monto / r.porCategoria[0].monto) * 100} mal={!!p && p.pct > 100} /><Text style={s.t2}>{p ? `${p.resta >= 0 ? `Quedan ${money(p.resta)}` : `Te pasaste ${money(-p.resta)}`} de ${money(p.monto)}` : `${Math.round(c.pct)} % de tus gastos`}</Text></Pressable>); }) : <Body muted>Aún no registras gastos este mes.</Body>}</Card>}
      {!nuevo && <Card><Label>Últimos 6 meses</Label><View style={s.ley}><View style={[s.pt, { backgroundColor: color.ink }]} /><Text style={s.t2}>Entró, ya sin lo del SAT</Text><View style={[s.pt, { backgroundColor: color.signal }]} /><Text style={s.t2}>Gastaste</Text></View>
        <View style={s.meses}>{t.map((m) => { const e = Math.max(0, Calc.r2(m.ingresos - m.sat)); return <View key={m.mes} style={{ flex: 1, alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`${Calc.mesLabel(m.mes)}: entró ${money(e)}, gastaste ${money(m.gastos)}`}><View style={s.cols}><View style={[s.col, { height: Math.max(2, (e / mx) * 120), backgroundColor: color.ink }]} /><View style={[s.col, { height: Math.max(2, (m.gastos / mx) * 120), backgroundColor: color.signal }]} /></View><Text style={s.t2}>{mesCorto(m.mes).slice(0, 3)}</Text></View>; })}</View>
        {col && <Body>Con lo que tienes cubres <Text style={{ fontFamily: font.bold }}>{col.meses < 1 ? 'menos de un mes' : `${col.meses} ${col.meses === 1 ? 'mes' : 'meses'}`}</Text> si dejaran de pagarte.</Body>}</Card>}
    </>;
  };

  const movs = () => {
    const all = Finanzas.todos(...args), t = q.trim().toLowerCase(), v = all.filter((m) => (!cat || m.categoria === cat) && (!t || `${m.nota} ${m.categoria}`.toLowerCase().includes(t))), nom = (id?: string | null) => fin.cuentas.find((c) => c.id === id)?.nombre ?? '';
    return <>
      <Field label="Buscar" value={q} onChangeText={setQ} placeholder="Nota o categoría" />
      {!!cat && <View style={s.cab}><Text style={s.t1}>Solo {cat}</Text><Button small title="Quitar filtro" onPress={() => setCat('')} /></View>}
      {!v.length ? <Card><Body muted>{all.length ? 'No hay movimientos con ese filtro.' : 'Aquí verás cada gasto e ingreso. Los cobros de tus facturas aparecen solos.'}</Body></Card> : <View style={s.grupo}>{v.slice(0, mas).map((m, i) => { const dia = i === 0 || v[i - 1].fecha !== m.fecha; return (
        <View key={m.id}>{dia && <Text style={s.dia}>{m.fecha === hoy ? 'Hoy' : m.fecha.slice(0, 4) === hoy.slice(0, 4) ? corto(m.fecha) : fmtFecha(m.fecha)}</Text>}
          <Pressable style={s.mov} onPress={() => verMov(m)} accessibilityRole="button"><View style={{ flex: 1 }}><Text style={s.t1}>{m.nota || (m.tipo === 'ahorro' ? fin.metas.find((g) => g.id === m.meta_id)?.nombre : m.categoria) || 'Movimiento'}</Text><Text style={s.t2}>{m.tipo === 'traspaso' ? `${nom(m.cuenta_id)} → ${nom(m.destino_id)}` : [m.tipo === 'ahorro' ? (m.monto < 0 ? 'Retiro de meta' : 'Ahorro') : m.categoria, nom(m.cuenta_id), m.ticket && 'Con ticket', m.auto && 'Automático'].filter(Boolean).join(' · ')}</Text></View>
            <Text style={[s.t1, num, m.tipo === 'ingreso' && { color: color.good }]}>{m.tipo === 'ingreso' ? '+ ' : m.tipo === 'gasto' ? '− ' : ''}{money(Math.abs(m.monto))}</Text></Pressable></View>); })}</View>}
      {v.length > mas && <Button title="Ver más" onPress={() => setMas(mas + 40)} />}
      <Body muted>Para importar el estado de cuenta de tu banco usa la versión web.</Body>
    </>;
  };

  const fijos = () => {
    const vig = fin.fijos.filter((f) => !f.fin || f.fin >= mes).sort((a, b) => a.dia - b.dia), px = Finanzas.proximos(...args, hoy, 31);
    const txt = (f: Fijo) => { const n = Finanzas.pagosDe(f); return `${f.cada === 1 ? 'Cada mes' : f.cada === 12 ? 'Cada año' : `Cada ${f.cada} meses`}, día ${f.dia}${n ? ` · pagados ${fin.movimientos.filter((m) => m.fijo_id === f.id).length} de ${n}` : ''}`; };
    return <>
      <Card><Label>Al mes, en promedio</Label><Text style={[s.cifra, num]}>{money(Finanzas.fijoMensual(fin, mes))}</Text><Button kind="primary" title="Nuevo pago fijo" onPress={() => setAbrir({ k: 'fijo' })} /></Card>
      {!vig.length && <Card><Body>Agrega lo que pagas siempre: renta, luz, internet, suscripciones o una compra a meses. Te decimos cuándo toca y lo apartamos de lo que puedes gastar.</Body></Card>}
      {px.length > 0 && <Card><Label>Próximos 31 días</Label><Proximos px={px} onAbrir={setAbrir} /></Card>}
      {vig.length > 0 && <Card><Label>Todos tus pagos</Label>{vig.map((f, i) => <Pressable key={f.id} style={[s.fila, i === vig.length - 1 && { borderBottomWidth: 0 }]} accessibilityRole="button" onPress={() => setAbrir({ k: 'fijo', fijo: f })}><View style={{ flex: 1 }}><Text style={s.t1}>{f.nombre}</Text><Text style={s.t2}>{txt(f)}</Text></View><Text style={[s.t1, num]}>{money(f.monto)}</Text></Pressable>)}</Card>}
    </>;
  };

  const plan = () => {
    const ps = Finanzas.presupuestos(mes, fin), ms = Finanzas.metas(fin, hoy);
    return <>
      <Card><View style={s.cab}><Label>Presupuesto de {mesCorto(mes)}</Label><Button small title="Agregar" onPress={() => setAbrir({ k: 'pres' })} /></View>{!ps.length && <Body muted>Ponle un límite a lo que más se te va. Te avisamos al llegar al 80 %.</Body>}
        {ps.map((p) => <Pressable key={p.categoria} onPress={() => setAbrir({ k: 'pres', categoria: p.categoria })} accessibilityRole="button" style={{ gap: 6, minHeight: 48 }}><View style={s.cab}><Text style={s.t1}>{p.categoria}</Text><Text style={[s.t1, num]}>{money(p.gastado)}</Text></View><Barra l={p.categoria} pct={p.pct} mal={p.pct > 100} /><Text style={s.t2}>{p.resta >= 0 ? `Quedan ${money(p.resta)}` : `Te pasaste ${money(-p.resta)}`} de {money(p.monto)}</Text></Pressable>)}</Card>
      <Card><View style={s.cab}><Label>Metas de ahorro</Label><Button small title="Agregar" onPress={() => setAbrir({ k: 'meta' })} /></View>{!ms.length && <Body muted>Un viaje, una compu o tu fondo de emergencia. Lo que apartes deja de contar en "Puedes gastar".</Body>}
        {ms.map((g) => <View key={g.meta.id} style={{ gap: 8 }}><View style={s.cab}><Text style={s.t1}>{g.meta.nombre}</Text><Text style={[s.t1, num]}>{Math.round(g.pct)} %</Text></View><Barra l={g.meta.nombre} pct={g.pct} /><Text style={s.t2}>{money(g.ahorrado)} de {money(g.meta.objetivo)}{g.falta === 0 ? '. ¡Lo lograste!' : g.vencida ? '. La fecha ya pasó.' : g.porMes ? `. Aparta ${money(g.porMes)} al mes.` : '.'}</Text><View style={{ flexDirection: 'row', gap: space.sm }}><Button small title="Apartar o retirar" onPress={() => setAbrir({ k: 'abono', meta: g.meta })} /><Button small title="Editar" onPress={() => setAbrir({ k: 'meta', meta: g.meta })} /></View></View>)}</Card>
    </>;
  };

  const cuentas = () => {
    const sa = Finanzas.saldos(...args), tengo = Calc.r2(fin.cuentas.filter((c) => c.tipo !== 'credito').reduce((a, c) => a + sa[c.id], 0)), debo = Calc.r2(fin.cuentas.filter((c) => c.tipo === 'credito').reduce((a, c) => a - Math.min(0, sa[c.id]), 0)), sat = Finanzas.satPendiente(data.facturas, data.meses, cfg, hoy);
    return <>
      {fin.cuentas.length > 0 && <View style={s.hero}><Label light>Lo que de verdad es tuyo</Label><Text style={[s.grande, num]}>{money(tengo - debo - sat)}</Text><Text style={s.heroTxt}>Tienes {money(tengo)}{debo ? `, debes ${money(debo)} en tarjetas` : ''}{sat ? ` y ${money(sat)} son del SAT` : ''}.</Text></View>}
      <Card>{!fin.cuentas.length && <Body>Agrega tu efectivo, tu cuenta de débito y tus tarjetas con el saldo de hoy. Solo el nombre que tú elijas, nunca el número.</Body>}
        {fin.cuentas.map((c) => <Pressable key={c.id} style={s.fila} accessibilityRole="button" onPress={() => setAbrir({ k: 'cuenta', cuenta: c })}><View style={{ flex: 1 }}><Text style={s.t1}>{c.nombre}</Text><Text style={s.t2}>{Finanzas.TIPOS[c.tipo]}{c.recibe_cobros ? ' · aquí caen tus honorarios' : ''}{c.dia_pago ? ` · se paga el ${c.dia_pago}` : ''}</Text></View><Text style={[s.t1, num]}>{c.tipo === 'credito' && sa[c.id] < 0 ? `Debes ${money(-sa[c.id])}` : money(sa[c.id])}</Text></Pressable>)}
        <Button kind="primary" title="Agregar cuenta" onPress={() => setAbrir({ k: 'cuenta' })} />{fin.cuentas.length > 1 && <Button title="Traspaso entre cuentas" onPress={() => setAbrir({ k: 'mov', tipo: 'traspaso' })} />}</Card>
    </>;
  };

  return (
    <View style={{ gap: space.md }}>
      <View style={s.cab}><Text style={s.h2}>Dinero</Text><Button small kind="primary" title="+ Gasto" onPress={() => setAbrir({ k: 'mov' })} /></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>{SECS.map(([k, t]) => <FChip key={k} t={t} on={k === sec} onPress={() => { setSec(k); setMas(40); }} />)}</ScrollView>
      {sec === 'resumen' ? resumen() : sec === 'movs' ? movs() : sec === 'fijos' ? fijos() : sec === 'plan' ? plan() : cuentas()}
      <DineroSheet abrir={abrir} onClose={() => setAbrir(null)} />
    </View>
  );
}

/** Bloque de Inicio: lo que se puede gastar y lo próximo, o la invitación a empezar. */
export function DineroInicio({ onAbrir }: { onAbrir: () => void }) {
  const { data, finOk } = useStore(), [abrir, setAbrir] = useState<Abrir | null>(null), fin = data.fin, hoy = todayStr();
  if (!finOk) return null;
  if (!data.settings.finanzas) return <Card style={{ backgroundColor: color.warnSoft }}><Label>Nuevo · Dinero</Label><Text style={s.aviso}>Lleva también tus gastos</Text><Body>Cuentas, pagos fijos y metas, con lo del SAT ya descontado.</Body><Button title="Conocer" onPress={onAbrir} /></Card>;
  if (!fin.cuentas.length && !fin.movimientos.length && !fin.fijos.length) return null;
  const d = Finanzas.disponible(fin, data.facturas, data.meses, Calc.config(data.settings), hoy), px = Finanzas.proximos(fin, data.facturas, data.meses, hoy, 15).slice(0, 3);
  return <Card><Label>Puedes gastar</Label><Text style={[s.cifra, num]}>{money(Math.max(0, d.total))}</Text><Body muted>{d.total < 0 ? `Te faltan ${money(-d.total)} para lo comprometido.` : `${money(d.porDia)} al día hasta fin de mes.`}</Body>
    <View style={{ flexDirection: 'row', gap: space.sm }}><Button small kind="primary" title="+ Gasto" onPress={() => setAbrir({ k: 'mov' })} /><Button small title="Abrir Dinero" onPress={onAbrir} /></View>
    {px.length > 0 && <Proximos px={px} onAbrir={setAbrir} />}<DineroSheet abrir={abrir} onClose={() => setAbrir(null)} /></Card>;
}

const s = StyleSheet.create({
  h2: { fontFamily: font.bold, fontSize: 24, color: color.ink },
  hero: { backgroundColor: color.ink, borderRadius: radius.hero, padding: space.xl, gap: space.md },
  heroTxt: { fontFamily: font.regular, fontSize: 15, color: '#d9d4cf', flexShrink: 1 }, titulo: { fontFamily: font.bold, fontSize: 28, lineHeight: 34, color: color.bg }, grande: { fontFamily: font.bold, fontSize: 42, lineHeight: 48, color: color.bg },
  parte: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, borderTopWidth: 1, borderTopColor: '#4a4640', paddingTop: space.sm }, parteV: { fontFamily: font.semibold, fontSize: 15, color: color.bg },
  claro: { backgroundColor: color.bg },
  cab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  fila: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: '#d1cdc7' },
  t1: { fontFamily: font.semibold, fontSize: 15, color: color.ink, flexShrink: 1 }, t2: { fontFamily: font.regular, fontSize: 13, color: color.muted },
  aviso: { fontFamily: font.semibold, fontSize: 18, color: color.ink }, cifra: { fontFamily: font.bold, fontSize: 32, color: color.ink },
  track: { height: 10, borderRadius: 5, backgroundColor: '#e1ddda', overflow: 'hidden' }, fill: { height: 10, borderRadius: 5 },
  ley: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm }, pt: { width: 12, height: 12, borderRadius: 4 },
  meses: { flexDirection: 'row' }, cols: { height: 120, flexDirection: 'row', alignItems: 'flex-end', gap: 3 }, col: { width: 14, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  grupo: { backgroundColor: color.surface, borderRadius: radius.card, paddingHorizontal: space.xl, paddingVertical: space.md }, dia: { fontFamily: font.semibold, fontSize: 13, color: color.muted, paddingTop: space.md }, mov: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
});
