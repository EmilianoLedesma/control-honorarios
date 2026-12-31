import { ReactNode, useRef, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Calc } from '../lib/logic';
import { Finanzas } from '../lib/finanzas';
import { aMonto, money, todayStr } from '../lib/format';
import { borrarTicket, subirTicket, tomarFoto, verTicket, type FotoNueva } from '../lib/ticket';
import { sabeLeer, Ticket as Lector } from '../lib/leerTicket';
import { useStore } from '../store';
import { Body, Button, Field, Label, Seccion, Sheet } from './ui';
import { color, font, radius, space } from '../theme';
import type { Cuenta, Fijo, Meta, Movimiento, TablaFin } from '../types';

export type Abrir =
  | { k: 'mov'; mov?: Movimiento; tipo?: Movimiento['tipo']; destino?: string; monto?: number }
  | { k: 'cuenta'; cuenta?: Cuenta } | { k: 'fijo'; fijo?: Fijo } | { k: 'pago'; fijo: Fijo; mes: string }
  | { k: 'pres'; categoria?: string } | { k: 'meta'; meta?: Meta } | { k: 'abono'; meta: Meta } | { k: 'alcanza' };

const FECHA = /^\d{4}-\d{2}-\d{2}$/, MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const avisa = (t: string) => Alert.alert('Revisa los datos', t);
const fechaOk = (f: string) => FECHA.test(f) && !isNaN(Date.parse(f)) && new Date(f + 'T00:00:00Z').toISOString().slice(0, 10) === f;

export const FChip = ({ t, on, onPress }: { t: string; on: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.chip, on && { backgroundColor: color.ink }]}><Text style={[s.chipTxt, on && { color: color.bg }]}>{t}</Text></Pressable>
);
function Opciones<T extends string>({ l, ops, v, on, fila }: { l: string; ops: [T, string][]; v: T; on: (x: T) => void; fila?: boolean }) {
  const chips = ops.map(([k, t]) => <FChip key={k} t={t} on={k === v} onPress={() => on(k)} />);
  return <View style={{ gap: space.xs }}><Text style={s.lbl}>{l}</Text>{fila ? <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.sm }}>{chips}</ScrollView> : <View style={s.chips}>{chips}</View>}</View>;
}
const Monto = ({ l = 'Monto', v, on, auto }: { l?: string; v: string; on: (t: string) => void; auto?: boolean }) => <Field label={l} value={v} onChangeText={on} keyboardType="decimal-pad" autoFocus={auto} placeholder="0.00" style={s.monto} />;
function Fecha({ v, on, l = 'Fecha' }: { l?: string; v: string; on: (t: string) => void }) {
  const hoy = todayStr(), ayer = Calc.sumaDias(hoy, -1);
  return <View style={{ gap: space.sm }}><View style={s.chips}><FChip t="Hoy" on={v === hoy} onPress={() => on(hoy)} /><FChip t="Ayer" on={v === ayer} onPress={() => on(ayer)} /></View><Field label={`${l} (AAAA-MM-DD)`} value={v} onChangeText={on} keyboardType="numbers-and-punctuation" maxLength={10} /></View>;
}
function Categoria({ tipo, v, on }: { tipo: 'gasto' | 'ingreso'; v: string; on: (t: string) => void }) {
  const { data } = useStore(), [otra, setOtra] = useState(false), cs = Finanzas.categorias(data.fin, tipo);
  if (v && !otra && !cs.includes(v)) cs.push(v);
  // La elegida va primero para que se vea sin deslizar.
  const orden = v && !otra ? [v, ...cs.filter((c) => c !== v)] : cs;
  return <View style={{ gap: space.sm }}><Opciones fila l="Categoría" ops={[...orden.map((c) => [c, c] as [string, string]), ['__otra', 'Otra…']]} v={otra ? '__otra' : v} on={(k) => { setOtra(k === '__otra'); on(k === '__otra' ? '' : k); }} />{otra && <Field label="Nombre de la categoría" value={v} onChangeText={on} maxLength={40} />}</View>;
}
function SelCuenta({ l, v, on, sin }: { l: string; v: string | null; on: (id: string | null) => void; sin?: boolean }) {
  const { data } = useStore(); if (!data.fin.cuentas.length) return null;
  return <Opciones fila l={l} ops={[...data.fin.cuentas.map((c) => [c.id, c.nombre] as [string, string]), ...(sin ? [['', 'Sin cuenta'] as [string, string]] : [])]} v={v ?? ''} on={(k) => on(k || null)} />;
}
const Pie = ({ onClose, onOk, busy, ok = 'Guardar', onDel }: { onClose: () => void; onOk: () => void; busy: boolean; ok?: string; onDel?: () => void }) => (
  <View style={s.pie}>{onDel && <Button small kind="danger" title="Eliminar" onPress={onDel} />}<View style={{ flex: 1 }} /><Button title="Cancelar" onPress={onClose} /><Button kind="primary" title={ok} onPress={onOk} busy={busy} /></View>
);

/** Cuenta más probable: la del último movimiento capturado; si no hay, la primera que no sea de ahorro. */
function useCuentaUsual() {
  const { cuentas, movimientos } = useStore().data.fin;
  const m = movimientos.filter((x) => x.tipo !== 'traspaso' && cuentas.some((c) => c.id === x.cuenta_id)).sort((a, b) => String(b.created_at ?? b.fecha).localeCompare(String(a.created_at ?? a.fecha)))[0];
  return m?.cuenta_id ?? cuentas.find((c) => c.tipo !== 'ahorro')?.id ?? null;
}
function useGuardar(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, cerrar = true) => {
    setBusy(true);
    try { await fn(); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); if (cerrar) onClose(); return true; }
    catch (e) { Alert.alert('No se pudo guardar', String((e as Error).message ?? e)); return false; } finally { setBusy(false); }
  };
  return { busy, run };
}
function useBorrar(onClose: () => void) {
  const { delFin } = useStore();
  return (tabla: TablaFin, id: string, msg: string) => Alert.alert('¿Eliminar?', msg, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Eliminar', style: 'destructive', onPress: () => { delFin(tabla, id).then(onClose).catch((e) => Alert.alert('No se pudo eliminar', String(e.message ?? e))); } }]);
}

type P<K extends Abrir['k']> = { a: Extract<Abrir, { k: K }>; onClose: () => void };

type Foto = { ruta?: string | null; uri?: string; quitar?: boolean }; // ruta: la guardada; uri: la nueva, sin subir
function Ticket({ v, on, onNueva, aviso }: { v: Foto; on: (f: Foto) => void; onNueva?: (f: FotoNueva) => void; aviso?: string | null }) {
  const [vista, setVista] = useState<string | null>(null), [busy, setBusy] = useState(false), hay = v.uri || (v.ruta && !v.quitar), src = v.uri ?? (v.quitar ? null : vista);
  const con = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } catch (e) { Alert.alert('Foto del ticket', String((e as Error).message ?? e)); } finally { setBusy(false); } };
  const toma = (de: 'camara' | 'galeria') => con(async () => { const f = await tomarFoto(de); if (f) { on({ ruta: v.ruta, uri: f.uri }); onNueva?.(f); } });
  return <View style={{ gap: space.sm }}><Text style={s.lbl}>{onNueva ? 'Llénalo con la foto del ticket' : 'Foto del ticket (opcional)'}</Text>
    {src && <Image source={{ uri: src }} style={[s.foto, onNueva && { height: 180 }]} resizeMode="contain" accessibilityLabel="Foto del ticket" />}
    <View style={s.chips}>
      {hay && !src && <Button small title="Ver foto" busy={busy} onPress={() => con(async () => setVista(await verTicket(v.ruta!)))} />}
      <Button small title={hay ? 'Tomar otra' : 'Tomar foto'} disabled={busy} onPress={() => toma('camara')} /><Button small title="De mi galería" disabled={busy} onPress={() => toma('galeria')} />
      {hay && <Button small title="Quitar" disabled={busy} onPress={() => { setVista(null); on({ ruta: v.ruta, quitar: true }); }} />}
    </View>
    {aviso && <View accessibilityLiveRegion="polite"><Body muted>{aviso}</Body></View>}</View>;
}

function Mov({ a, onClose }: P<'mov'>) {
  const { data, userId, saveFin, delFin } = useStore(), fin = data.fin, m = a.mov, usual = useCuentaUsual(), { busy, run } = useGuardar(onClose);
  const pagaT = a.destino ? (fin.cuentas.find((c) => c.recibe_cobros) ?? fin.cuentas.find((c) => c.tipo !== 'credito'))?.id : null;
  const [tipo, setTipo] = useState<Movimiento['tipo']>(m?.tipo ?? a.tipo ?? 'gasto');
  const [monto, setMonto] = useState(m ? String(m.monto) : a.monto ? String(a.monto) : ''), [nota, setNota] = useState(m?.nota ?? '');
  const [cat, setCat] = useState(m && m.tipo !== 'traspaso' ? m.categoria : 'Otros'), [tocada, setTocada] = useState(!!m);
  const [cuenta, setCuenta] = useState<string | null>(m ? m.cuenta_id : pagaT ?? usual), [dest, setDest] = useState<string | null>(m?.destino_id ?? a.destino ?? fin.cuentas.find((c) => c.id !== usual)?.id ?? null);
  const [fecha, setFecha] = useState(m?.fecha ?? todayStr()), [iva, setIva] = useState(m?.iva ? String(m.iva) : '');
  const [foto, setFoto] = useState<Foto>({ ruta: m?.ticket });
  const tipos: [Movimiento['tipo'], string][] = [['gasto', 'Gasto'], ['ingreso', 'Ingreso']]; if (fin.cuentas.length > 1) tipos.push(['traspaso', 'Traspaso']);
  const cambiaTipo = (t: Movimiento['tipo']) => { setTipo(t); setTocada(false); setCat(Finanzas.sugiere(nota, fin, t) ?? (t === 'ingreso' ? Finanzas.CAT_INGRESO[0] : 'Otros')); };
  // Lo que se llenó con el ticket: se marca en su etiqueta hasta que la persona lo corrige. Lo que ella ya escribió no se toca.
  type Campo = 'monto' | 'nota' | 'fecha' | 'cuenta';
  const [del, setDel] = useState<Campo[]>([]), [aviso, setAviso] = useState<string | null>(null), tocados = useRef(new Set<Campo>()), turno = useRef(0), escrito = useRef({ monto, nota, tocada });
  escrito.current = { monto, nota, tocada };
  const toca = (c: Campo) => { tocados.current.add(c); setDel((d) => d.filter((x) => x !== c)); }, marca = (c: Campo, t: string) => (del.includes(c) ? `${t} · del ticket` : t);
  const limpiaTicket = () => { turno.current++; setAviso(null); if (del.includes('monto')) setMonto(''); if (del.includes('nota')) setNota(''); if (del.includes('fecha')) setFecha(todayStr()); if (del.includes('cuenta')) setCuenta(usual); setDel([]); };
  async function lee(f: FotoNueva) {
    limpiaTicket(); const yo = turno.current; setAviso('Leyendo el ticket…');
    const r = await f.leer().catch(() => null); if (yo !== turno.current) return; // ya hay otra foto o se guardó
    const e = escrito.current, libre = (c: Campo) => !tocados.current.has(c), puestos: Campo[] = [], cta = r && Lector.cuenta(r.pago, fin.cuentas);
    if (r?.total && (libre('monto') || !e.monto.trim())) { setMonto(r.total.toFixed(2)); puestos.push('monto'); }
    if (r?.tienda && (libre('nota') || !e.nota.trim())) { setNota(r.tienda); puestos.push('nota'); const c = Finanzas.sugiere(r.tienda, fin, 'gasto'); if (c && !e.tocada) setCat(c); }
    if (r?.fecha && libre('fecha')) { setFecha(r.fecha); puestos.push('fecha'); }
    if (cta && libre('cuenta')) { setCuenta(cta); puestos.push('cuenta'); }
    setDel(puestos);
    const suyo = aMonto(e.monto);
    setAviso(!r || (!r.total && !puestos.length) ? 'No pude leer este ticket. Escribe los datos; la foto sí se guarda.'
      : !r.total ? 'Llené lo que pude leer, pero el total no se ve claro: escríbelo tú.'
      : puestos.includes('monto') ? puestos.includes('fecha') ? `Leí un total de ${money(r.total)} y la fecha ${r.fecha!.split('-').reverse().join('/')}. Compáralos con tu ticket antes de guardar.` : `Leí un total de ${money(r.total)}, pero no la fecha. Revisa los dos antes de guardar.`
      : suyo !== r.total ? `En el ticket leí ${money(r.total)}, distinto a lo que escribiste. Revisa cuál es.` : 'El total del ticket coincide con lo que escribiste.');
  }
  const cambiaNota = (t: string) => { toca('nota'); setNota(t); if (!tocada && tipo !== 'traspaso') { const c = Finanzas.sugiere(t, fin, tipo); if (c) setCat(c); } };
  // Cambia la foto de un gasto ya guardado. Si falla, el gasto se conserva y se avisa.
  async function guardarFoto(mov: Movimiento) {
    const vieja = mov.ticket ?? null; let nueva = tipo !== 'gasto' || foto.quitar ? null : vieja;
    try {
      if (tipo === 'gasto' && foto.uri) nueva = await subirTicket(userId, mov.id, foto.uri);
      if (nueva === vieja) return;
      try { await saveFin('movimientos', { ...mov, ticket: nueva }); } catch (e) { if (nueva) borrarTicket(nueva).catch(() => {}); throw e; }
      if (vieja) borrarTicket(vieja).catch(() => {}); // ya no se usa; si no se pudo borrar no afecta al gasto
    } catch (e) { Alert.alert('El gasto se guardó, pero la foto no', `${(e as Error).message ?? e}. Abre el gasto para intentarlo otra vez.`); }
  }
  const alInicio = !m && tipo === 'gasto' && sabeLeer; // al registrar va primero: la foto llena lo demás
  const eliminar = () => m && Alert.alert('¿Eliminar?', m.ticket ? 'Se borran este movimiento y la foto del ticket.' : 'Se borra este movimiento.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Eliminar', style: 'destructive', onPress: () => { delFin('movimientos', m.id).then(() => { if (m.ticket) borrarTicket(m.ticket).catch(() => {}); onClose(); }).catch((e) => Alert.alert('No se pudo eliminar', String(e.message ?? e))); } }]);
  function guardar(otro: boolean) {
    const n = aMonto(monto), v = tipo === 'gasto' ? aMonto(iva || '0') : 0;
    if (!n) return avisa('Escribe el monto.');
    if (!fechaOk(fecha)) return avisa('La fecha va así: 2027-01-31.');
    if (tipo === 'traspaso' && (!cuenta || !dest || cuenta === dest)) return avisa('Elige dos cuentas distintas.');
    if (v == null || v > Finanzas.ivaDe(n) + 0.01) return avisa(`El IVA no puede ser mayor a ${money(Finanzas.ivaDe(n))}, que es el 16 % incluido en ese monto.`);
    const row: Partial<Movimiento> = { ...m, tipo, monto: n, nota: nota.trim().slice(0, 200), fecha, categoria: tipo === 'traspaso' ? 'Traspaso' : cat.trim() || 'Otros', cuenta_id: cuenta, destino_id: tipo === 'traspaso' ? dest : null, iva: v, ...(tipo !== 'gasto' ? { fijo_id: null, periodo: null } : {}) };
    run(async () => guardarFoto(await saveFin('movimientos', row)), !otro).then((ok) => { if (ok && otro) { setMonto(''); setNota(''); setIva(''); setTocada(false); setFoto({}); setAviso(null); if (del.includes('fecha')) setFecha(todayStr()); setDel([]); tocados.current.clear(); turno.current++; } });
  }
  return <>
    <Label>{m ? 'Editar movimiento' : a.destino ? 'Pagar tarjeta' : 'Registrar'}</Label>
    <Opciones l="Tipo" ops={tipos} v={tipo} on={cambiaTipo} />
    {alInicio && <Ticket v={foto} on={(f) => { setFoto(f); if (f.quitar) { turno.current++; setAviso(null); } }} onNueva={lee} aviso={aviso} />}
    <Monto l={marca('monto', 'Monto')} v={monto} on={(t) => { toca('monto'); setMonto(t); }} auto={!m} />
    {tipo === 'traspaso' ? <><SelCuenta l="De" v={cuenta} on={setCuenta} /><SelCuenta l="A" v={dest} on={setDest} /><Field label="Nota (opcional)" value={nota} onChangeText={setNota} maxLength={200} /></> : <>
      <Field label={marca('nota', tipo === 'gasto' ? '¿En qué?' : '¿De qué?')} value={nota} onChangeText={cambiaNota} maxLength={200} placeholder={tipo === 'gasto' ? 'Súper, gasolina, tacos…' : 'Venta, reembolso…'} />
      <Categoria key={tipo} tipo={tipo as 'gasto'} v={cat} on={(c) => { setTocada(true); setCat(c); }} />
      <SelCuenta l={marca('cuenta', tipo === 'gasto' ? 'Pagaste con' : 'Entró a')} v={cuenta} on={(c) => { toca('cuenta'); setCuenta(c); }} sin /></>}
    <Fecha l={marca('fecha', 'Fecha')} v={fecha} on={(t) => { toca('fecha'); setFecha(t); }} />
    {tipo === 'ingreso' && data.facturas.length > 0 && <Body muted>Los cobros de tus facturas entran solos: regístralos en Facturas, no aquí.</Body>}
    {tipo === 'gasto' && <Seccion titulo="Es de mi trabajo y pedí factura" abierta={!!m?.iva}><Body muted>Su IVA se puede restar en tu declaración mensual si no usas la opción del 7 %.</Body><Field label="IVA que viene en la factura" value={iva} onChangeText={setIva} keyboardType="decimal-pad" /><Button small title="Calcular el 16 %" onPress={() => setIva(String(Finanzas.ivaDe(aMonto(monto) ?? 0) || ''))} /></Seccion>}
    {tipo === 'gasto' && !alInicio && <Ticket v={foto} on={setFoto} />}
    {!m && !a.destino && <Button title="Guardar y agregar otro" onPress={() => guardar(true)} busy={busy} />}
    <Pie onClose={onClose} onOk={() => guardar(false)} busy={busy} onDel={m ? eliminar : undefined} />
  </>;
}

function FCuenta({ a, onClose }: P<'cuenta'>) {
  const { data, saveFin } = useStore(), c = a.cuenta, { busy, run } = useGuardar(onClose), borrar = useBorrar(onClose), saldo0 = c ? Finanzas.saldos(data.fin, data.facturas, data.meses)[c.id] : null;
  const [nombre, setNombre] = useState(c?.nombre ?? ''), [tipo, setTipo] = useState<Cuenta['tipo']>(c?.tipo ?? (data.fin.cuentas.length ? 'debito' : 'efectivo'));
  const [saldo, setSaldo] = useState(saldo0 == null ? '' : String(c!.tipo === 'credito' ? Calc.r2(-saldo0) : saldo0)), [dia, setDia] = useState(c?.dia_pago ? String(c.dia_pago) : ''), [rec, setRec] = useState(!!c?.recibe_cobros);
  const cr = tipo === 'credito', puedeCobrar = tipo === 'debito' || tipo === 'ahorro';
  function guardar() {
    const x = Number(saldo.replace(',', '.') || 0), d = parseInt(dia, 10), v = Calc.r2(cr ? -x : x);
    if (!nombre.trim()) return avisa('Ponle un nombre.'); if (!isFinite(x)) return avisa('El saldo no es un número.'); if (cr && dia && !(d >= 1 && d <= 31)) return avisa('El día de pago va del 1 al 31.');
    const recibe = puedeCobrar && rec, otra = recibe ? data.fin.cuentas.find((q) => q.recibe_cobros && q.id !== c?.id) : undefined;
    const row: Partial<Cuenta> = { ...(c ?? { desde: todayStr() }), nombre: nombre.trim(), tipo, dia_pago: cr && d ? d : null, recibe_cobros: recibe };
    // Al corregir el saldo se mueve el punto de partida para que el de hoy sea el que la persona escribió.
    const sim = { ...data.fin, cuentas: data.fin.cuentas.map((q) => (q.id === c?.id ? { ...q, recibe_cobros: recibe } : q.id === otra?.id ? { ...q, recibe_cobros: false } : q)) };
    row.saldo_inicial = c ? Calc.r2(c.saldo_inicial + v - Finanzas.saldos(sim, data.facturas, data.meses)[c.id]) : v;
    run(async () => { if (otra) await saveFin('cuentas', { ...otra, recibe_cobros: false }); await saveFin('cuentas', row); });
  }
  return <>
    <Label>{c ? 'Editar cuenta' : 'Nueva cuenta'}</Label>
    <Field label="Nombre" value={nombre} onChangeText={setNombre} maxLength={60} placeholder="Efectivo, BBVA, Nu…" /><Body muted>No escribas el número de la cuenta ni de la tarjeta.</Body>
    <Opciones l="Tipo" ops={Object.entries(Finanzas.TIPOS) as [Cuenta['tipo'], string][]} v={tipo} on={setTipo} />
    <Field label={cr ? '¿Cuánto debes hoy?' : '¿Cuánto hay hoy?'} value={saldo} onChangeText={setSaldo} keyboardType="numbers-and-punctuation" placeholder="0.00" style={s.monto} />
    {cr && <Field label="Día límite de pago" value={dia} onChangeText={setDia} keyboardType="number-pad" maxLength={2} placeholder="Por ejemplo, 15" />}
    {puedeCobrar && <View style={s.row}><Text style={s.rowTxt}>Aquí me depositan mis honorarios y de aquí pago al SAT</Text><Switch accessibilityLabel="Aquí me depositan mis honorarios" value={rec} onValueChange={setRec} trackColor={{ true: color.ink, false: color.field }} thumbColor={color.raise} /></View>}
    <Pie onClose={onClose} onOk={guardar} busy={busy} onDel={c ? () => borrar('cuentas', c.id, 'Sus movimientos se conservan sin cuenta.') : undefined} />
  </>;
}

function FFijo({ a, onClose }: P<'fijo'>) {
  const { saveFin } = useStore(), f = a.fijo, usual = useCuentaUsual(), { busy, run } = useGuardar(onClose), borrar = useBorrar(onClose), n0 = f ? Finanzas.pagosDe(f) : null;
  const [nombre, setNombre] = useState(f?.nombre ?? ''), [monto, setMonto] = useState(f ? String(f.monto) : ''), [dia, setDia] = useState(String(f?.dia ?? Number(todayStr().slice(8)))), [cada, setCada] = useState(String(f?.cada ?? 1));
  const [inicio, setInicio] = useState(f?.inicio ?? todayStr().slice(0, 7)), [pagos, setPagos] = useState(n0 ? String(n0) : ''), [cat, setCat] = useState(f?.categoria ?? 'Casa'), [cuenta, setCuenta] = useState<string | null>(f ? f.cuenta_id : usual);
  function guardar() {
    const n = aMonto(monto), d = parseInt(dia, 10), p = pagos ? parseInt(pagos, 10) : 0;
    if (!nombre.trim() || !n) return avisa('Falta el nombre o el monto.'); if (!(d >= 1 && d <= 31)) return avisa('El día va del 1 al 31.'); if (!MES.test(inicio)) return avisa('El primer mes va así: 2027-01.'); if (pagos && !(p >= 1 && p <= 120)) return avisa('Los pagos van de 1 a 120.');
    run(() => saveFin('fijos', { ...f, nombre: nombre.trim(), monto: n, dia: d, cada: Number(cada), inicio, fin: p ? Finanzas.finDe(inicio, p, Number(cada)) : null, categoria: cat.trim() || 'Otros', cuenta_id: cuenta }));
  }
  return <>
    <Label>{f ? 'Editar pago fijo' : 'Nuevo pago fijo'}</Label>
    <Field label="Nombre" value={nombre} onChangeText={setNombre} maxLength={80} placeholder="Renta, luz, laptop a meses…" /><Monto l="Cuánto pagas cada vez" v={monto} on={setMonto} />
    <Opciones fila l="Se repite" ops={[['1', 'Cada mes'], ['2', 'Cada 2 meses'], ['3', 'Cada 3 meses'], ['6', 'Cada 6 meses'], ['12', 'Cada año']]} v={cada} on={setCada} />
    <View style={{ flexDirection: 'row', gap: space.sm }}><View style={{ flex: 1 }}><Field label="Día" value={dia} onChangeText={setDia} keyboardType="number-pad" maxLength={2} /></View><View style={{ flex: 2 }}><Field label="Primer mes (AAAA-MM)" value={inicio} onChangeText={setInicio} keyboardType="numbers-and-punctuation" maxLength={7} /></View></View>
    <Field label="¿Cuántos pagos son?" value={pagos} onChangeText={setPagos} keyboardType="number-pad" maxLength={3} placeholder="Vacío si no termina" /><Body muted>Para una compra a meses sin intereses escribe cuántos son: al terminar desaparece solo.</Body>
    <Categoria tipo="gasto" v={cat} on={setCat} /><SelCuenta l="Se paga con" v={cuenta} on={setCuenta} sin />
    <Pie onClose={onClose} onOk={guardar} busy={busy} onDel={f ? () => borrar('fijos', f.id, 'Deja de aparecer en tus próximos pagos. Lo que ya pagaste se conserva.') : undefined} />
  </>;
}

function Pago({ a, onClose }: P<'pago'>) {
  const { saveFin } = useStore(), f = a.fijo, usual = useCuentaUsual(), { busy, run } = useGuardar(onClose);
  const [monto, setMonto] = useState(String(f.monto)), [fecha, setFecha] = useState(todayStr()), [cuenta, setCuenta] = useState<string | null>(f.cuenta_id ?? usual);
  function guardar() { const n = aMonto(monto); if (!n) return avisa('Escribe cuánto pagaste.'); if (!fechaOk(fecha)) return avisa('La fecha va así: 2027-01-31.');
    run(() => saveFin('movimientos', { tipo: 'gasto', fecha, monto: n, categoria: f.categoria, nota: f.nombre, cuenta_id: cuenta, fijo_id: f.id, periodo: a.mes, iva: 0 })); }
  return <><Label>Pagar {f.nombre}</Label><Body muted>Corresponde a {Calc.mesLabel(a.mes)}.</Body><Monto l="Cuánto pagaste" v={monto} on={setMonto} /><Fecha v={fecha} on={setFecha} /><SelCuenta l="Pagaste con" v={cuenta} on={setCuenta} sin /><Pie onClose={onClose} onOk={guardar} busy={busy} ok="Registrar pago" /></>;
}

function Pres({ a, onClose }: P<'pres'>) {
  const { data, saveFin } = useStore(), { busy, run } = useGuardar(onClose), borrar = useBorrar(onClose), p = data.fin.presupuestos.find((x) => x.categoria === a.categoria);
  const libres = Finanzas.categorias(data.fin, 'gasto').filter((c) => !data.fin.presupuestos.some((x) => x.categoria === c));
  const [cat, setCat] = useState(p?.categoria ?? libres[0] ?? ''), [monto, setMonto] = useState(p ? String(p.monto) : '');
  return <><Label>{p ? `Presupuesto de ${p.categoria}` : 'Nuevo presupuesto'}</Label>{!p && <Opciones l="Categoría" ops={libres.map((c) => [c, c])} v={cat} on={setCat} />}<Monto l="Límite al mes" v={monto} on={setMonto} />
    <Pie onClose={onClose} busy={busy} onOk={() => { const n = aMonto(monto); if (!n || !cat) return avisa('Escribe el límite.'); run(() => saveFin('presupuestos', { categoria: cat, monto: n })); }} onDel={p ? () => borrar('presupuestos', p.categoria, 'Se quita el límite de esta categoría.') : undefined} /></>;
}
function FMeta({ a, onClose }: P<'meta'>) {
  const { saveFin } = useStore(), g = a.meta, { busy, run } = useGuardar(onClose), borrar = useBorrar(onClose), [nombre, setNombre] = useState(g?.nombre ?? ''), [obj, setObj] = useState(g ? String(g.objetivo) : ''), [fecha, setFecha] = useState(g?.fecha ?? '');
  return <><Label>{g ? 'Editar meta' : 'Nueva meta'}</Label><Field label="¿Para qué?" value={nombre} onChangeText={setNombre} maxLength={80} placeholder="Fondo de emergencia, viaje…" /><Monto l="¿Cuánto necesitas?" v={obj} on={setObj} /><Field label="¿Para cuándo? (opcional, AAAA-MM-DD)" value={fecha} onChangeText={setFecha} keyboardType="numbers-and-punctuation" maxLength={10} />
    <Pie onClose={onClose} busy={busy} onOk={() => { const n = aMonto(obj); if (!nombre.trim() || !n) return avisa('Falta el nombre o el monto.'); if (fecha && !fechaOk(fecha)) return avisa('La fecha va así: 2027-12-31.'); run(() => saveFin('metas', { ...g, nombre: nombre.trim(), objetivo: n, fecha: fecha || null })); }} onDel={g ? () => borrar('metas', g.id, 'Lo que apartaste vuelve a contar en "Puedes gastar".') : undefined} /></>;
}
function Abono({ a, onClose }: P<'abono'>) {
  const { data, saveFin } = useStore(), { busy, run } = useGuardar(onClose), g = Finanzas.metas(data.fin, todayStr()).find((x) => x.meta.id === a.meta.id)!, [t, setT] = useState<'1' | '-1'>('1'), [monto, setMonto] = useState(g.porMes ? String(g.porMes) : '');
  return <><Label>{a.meta.nombre}</Label><Body muted>Llevas {money(g.ahorrado)} de {money(a.meta.objetivo)}.</Body><Opciones l="¿Qué quieres hacer?" ops={[['1', 'Apartar'], ['-1', 'Retirar']]} v={t} on={setT} /><Monto v={monto} on={setMonto} /><Body muted>Tu dinero no se mueve de cuenta: solo deja de contar en "Puedes gastar".</Body>
    <Pie onClose={onClose} busy={busy} onOk={() => { const n = aMonto(monto); if (!n) return avisa('Escribe el monto.'); if (t === '-1' && n > g.ahorrado) return avisa(`Solo llevas ${money(g.ahorrado)}.`); run(() => saveFin('movimientos', { tipo: 'ahorro', fecha: todayStr(), monto: Calc.r2(Number(t) * n), categoria: 'Ahorro', nota: '', meta_id: a.meta.id, iva: 0 })); }} /></>;
}
function Alcanza({ onClose }: { onClose: () => void }) {
  const { data } = useStore(), [monto, setMonto] = useState(''), [n, setN] = useState('1'), v = aMonto(monto);
  let t: [string, string] | null = null;
  if (v) { const r = Finanzas.alcanza(data.fin, data.facturas, data.meses, Calc.config(data.settings), todayStr(), v, Number(n));
    t = r.pagos === 1 ? (r.ok ? ['Sí te alcanza', `Te quedarían ${money(r.queda!)} para el resto del mes: ${money(r.porDia!)} al día.`] : ['Hoy no te alcanza', `Te faltarían ${money(-r.queda!)} sin tocar lo del SAT ni tus pagos.`])
      : r.ok == null ? [`Serían ${money(r.mensual)} al mes`, 'Todavía no tengo un mes completo tuyo para decirte si te conviene.'] : r.ok ? ['Sí cabe en tu mes', `Pagarías ${money(r.mensual)} al mes y te seguirían sobrando ${money(r.queda!)}, según tus últimos meses.`] : ['Te apretaría', `Pagarías ${money(r.mensual)} al mes y en promedio te ${r.sobra! >= 0 ? `sobran ${money(r.sobra!)}` : `faltan ${money(-r.sobra!)}`}.`]; }
  return <><Label>¿Me alcanza?</Label><Monto l="¿Cuánto cuesta?" v={monto} on={setMonto} auto /><Opciones fila l="¿Cómo lo pagarías?" ops={[['1', 'De contado'], ['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses'], ['18', '18 meses'], ['24', '24 meses']]} v={n} on={setN} />
    {t ? <View style={s.ver} accessibilityLiveRegion="polite"><Text style={s.verT}>{t[0]}</Text><Text style={s.verD}>{t[1]}</Text></View> : <Body muted>Escribe el precio y te digo cómo quedarías.</Body>}
    {t && n !== '1' && <Body muted>Es la división exacta. Si te cobran intereses o comisión, pagarías más.</Body>}<Button kind="primary" title="Cerrar" onPress={onClose} /></>;
}

/** Hoja con el formulario que toque. Se monta de nuevo cada vez que se abre, así siempre empieza limpio. */
export function DineroSheet({ abrir, onClose }: { abrir: Abrir | null; onClose: () => void }) {
  let c: ReactNode = null;
  if (abrir) switch (abrir.k) {
    case 'mov': c = <Mov a={abrir} onClose={onClose} />; break; case 'cuenta': c = <FCuenta a={abrir} onClose={onClose} />; break; case 'fijo': c = <FFijo a={abrir} onClose={onClose} />; break;
    case 'pago': c = <Pago a={abrir} onClose={onClose} />; break; case 'pres': c = <Pres a={abrir} onClose={onClose} />; break; case 'meta': c = <FMeta a={abrir} onClose={onClose} />; break;
    case 'abono': c = <Abono a={abrir} onClose={onClose} />; break; case 'alcanza': c = <Alcanza onClose={onClose} />; break;
  }
  return <Sheet visible={!!abrir} onClose={onClose}>{c}</Sheet>;
}

const s = StyleSheet.create({
  lbl: { fontFamily: font.bold, fontSize: 12, letterSpacing: 0.72, textTransform: 'uppercase', color: color.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1.5, borderColor: color.ink, justifyContent: 'center' },
  chipTxt: { fontFamily: font.semibold, fontSize: 14, color: color.ink },
  foto: { width: '100%', height: 300, borderRadius: radius.card, backgroundColor: color.surface },
  monto: { fontFamily: font.semibold, fontSize: 24, minHeight: 60 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 }, rowTxt: { fontFamily: font.medium, fontSize: 15, color: color.ink, flex: 1 },
  pie: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  ver: { backgroundColor: color.ink, borderRadius: radius.card, padding: space.xl, gap: space.sm }, verT: { fontFamily: font.bold, fontSize: 24, color: color.bg }, verD: { fontFamily: font.regular, fontSize: 15, color: '#d9d4cf' },
});
