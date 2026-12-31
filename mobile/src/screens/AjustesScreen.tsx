import { useEffect, useState } from 'react';
import { activado, autenticar, disponible, guardarActivado } from '../lib/biometric';
import { recordatorioActivo, setRecordatorio } from '../lib/avisos';
import { Alert, Share, StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { supabase } from '../lib/supabase';
import { Calc, Settings } from '../lib/logic';
import { todayStr } from '../lib/format';
import { useStore } from '../store';
import { Body, Button, Card, Field, Label, Seccion, Sheet } from '../components/ui';
import { color, font, radius, space } from '../theme';
import type { Cliente } from '../types';

const NUEVO: Omit<Cliente, 'id'> = { nombre: '', rfc: '', cp: '', regimen: '', uso_cfdi: 'G03', ret_isr: false, ret_iva: false, notas: '' };
const Row = ({ t, v, on }: { t: string; v: boolean; on: (b: boolean) => void }) => (
  <View style={s.row}><Text style={s.rowTxt}>{t}</Text><Switch value={v} onValueChange={on} trackColor={{ true: color.ink, false: color.field }} thumbColor={color.raise} /></View>
);
const err = (e: unknown) => Alert.alert('No se pudo guardar', String((e as Error).message ?? e));

export function AjustesScreen() {
  const { data, email, saveSettings, saveCliente, deleteCliente, deleteAccount } = useStore();
  const cfg = Calc.config(data.settings), st = data.settings;

  // ---- Tus datos y tasas
  const [nombre, setNombre] = useState(st.nombre ?? '');
  const [rfc, setRfc] = useState(st.rfc ?? '');
  const [cp, setCp] = useState(st.cp ?? '');
  const [limite, setLimite] = useState(String(Calc.topeAnual(cfg, todayStr().slice(0, 4))));
  const [iva, setIva] = useState(String(cfg.iva));
  const [retIsr, setRetIsr] = useState(String(cfg.retIsr));
  const [retIva, setRetIva] = useState(String(cfg.retIva));
  const [tabla, setTabla] = useState(cfg.tabla.map(([h, p]) => [String(h), String(p)]));
  const [busy, setBusy] = useState(false);

  async function guardar() {
    const n = (v: string) => Number(v);
    const t = tabla.map(([h, p]) => [n(h), n(p)] as [number, number]);
    if ([limite, iva, retIsr, retIva].some((v) => !isFinite(n(v))) || t.some(([h, p]) => !isFinite(h) || !isFinite(p))) { Alert.alert('Revisa los números', 'Hay valores que no son números.'); return; }
    setBusy(true);
    try {
      const obj: Settings = { ...st, nombre: nombre.trim(), rfc: rfc.trim().toUpperCase(), cp: cp.trim(), limite: n(limite), iva: n(iva), retIsr: n(retIsr), retIva: n(retIva), tabla: t };
      await saveSettings(obj);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert('Listo', 'Ajustes guardados.');
    } catch (e) { err(e); } finally { setBusy(false); }
  }
  const restablecer = () => { const d = Calc.config({}); setLimite(String(Calc.topeAnual(d, todayStr().slice(0, 4)))); setIva(String(d.iva)); setRetIsr(String(d.retIsr)); setRetIva(String(d.retIva)); setTabla(d.tabla.map(([h, p]) => [String(h), String(p)])); };

  // ---- Clientes
  const [cli, setCli] = useState<(Partial<Cliente> & typeof NUEVO) | null>(null);
  const abrir = (c?: Cliente) => setCli(c ? { ...c } : { ...NUEVO });
  async function guardarCliente() {
    if (!cli || !cli.nombre.trim()) { Alert.alert('Falta el nombre', 'Escribe el nombre o razón social.'); return; }
    try { await saveCliente({ ...cli, nombre: cli.nombre.trim(), rfc: cli.rfc.trim().toUpperCase() }); setCli(null); } catch (e) { err(e); }
  }
  const borrarCliente = () => cli?.id && Alert.alert('Eliminar cliente', 'Sus facturas se conservan, sin cliente ligado.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: () => deleteCliente(cli.id!).then(() => setCli(null)).catch(err) },
  ]);
  // RFC de 12 caracteres = persona moral: normalmente retiene (se sugiere, el usuario confirma).
  const cambiaRfc = (v: string) => setCli((c) => c && ({ ...c, rfc: v, ...(v.trim().length === 12 ? { ret_isr: true, ret_iva: true } : v.trim().length === 13 ? { ret_isr: false, ret_iva: false } : {}) }));

  // ---- Bloqueo biométrico: activarlo exige identificarse una vez (así se sabe que el sensor funciona)
  const [bio, setBio] = useState(false);
  const [bioOk, setBioOk] = useState(false);
  useEffect(() => { Promise.all([disponible(), activado()]).then(([d, a]) => { setBioOk(d); setBio(a); }); }, []);
  async function cambiarBio(on: boolean) {
    if (on && !(await autenticar('Confirma para activar el bloqueo'))) return;
    await guardarActivado(on); setBio(on);
    Haptics.selectionAsync().catch(() => {});
  }

  // ---- Recordatorio del día 17 (notificación local; pide permiso la primera vez)
  const [rec, setRec] = useState(false);
  useEffect(() => { recordatorioActivo().then(setRec); }, []);
  async function cambiarRec(on: boolean) {
    const ok = await setRecordatorio(on);
    if (on && !ok) { Alert.alert('Activa las notificaciones', 'Permite las notificaciones de Diecisiete en los ajustes del teléfono para recibir el aviso antes del día 17.'); setRec(false); return; }
    setRec(on);
    Haptics.selectionAsync().catch(() => {});
  }

  // ---- Respaldo y cuenta
  const respaldo = () => Share.share({ title: 'Respaldo de Diecisiete', message: JSON.stringify({ version: 1, exportado: new Date().toISOString(), datos: data }, null, 2) });
  const [delOpen, setDelOpen] = useState(false);
  const [delMail, setDelMail] = useState('');
  async function borrarCuenta() { setBusy(true); try { await deleteAccount(); } catch (e) { setBusy(false); Alert.alert('No se pudo borrar la cuenta', String((e as Error).message ?? e)); } }

  return (
    <View style={{ gap: space.md }}>
      <Text style={s.h2}>Ajustes</Text>

      <Card>
        <Label>Seguridad y avisos</Label>
        {bioOk ? <Row t="Bloquear con huella o rostro" v={bio} on={cambiarBio} />
          : <Body muted>Para bloquear la app con huella o rostro, primero configúralos en los ajustes del teléfono.</Body>}
        <Row t="Recordarme el día 17 y mis pagos fijos (a las 9:00)" v={rec} on={cambiarRec} />
      </Card>

      <Seccion titulo="Tus datos y tasas">
        <Field label="Nombre" value={nombre} onChangeText={setNombre} autoComplete="name" />
        <Field label="Tu RFC" value={rfc} onChangeText={setRfc} autoCapitalize="characters" maxLength={13} />
        <Field label="Tu C.P. fiscal (lugar de expedición)" value={cp} onChangeText={setCp} keyboardType="number-pad" maxLength={5} />
        <Field label="Tope anual de RESICO ($)" value={limite} onChangeText={setLimite} keyboardType="decimal-pad" />
        <Field label="IVA (%)" value={iva} onChangeText={setIva} keyboardType="decimal-pad" />
        <Field label="Retención de ISR de personas morales (%)" value={retIsr} onChangeText={setRetIsr} keyboardType="decimal-pad" />
        <Field label="Retención de IVA, % sobre el honorario" value={retIva} onChangeText={setRetIva} keyboardType="decimal-pad" />
        <Body muted>Estas tasas son los valores de partida al capturar una factura a mano. Cada cliente decide si retiene; un XML timbrado siempre manda.</Body>
        <Label>Tabla mensual de ISR RESICO</Label>
        <Body muted>Ingreso mensual cobrado hasta… y tasa. Cámbiala si el SAT la actualiza.</Body>
        {tabla.map(([h, p], i) => (
          <View key={i} style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 2 }}><Field label="Hasta ($)" value={h} keyboardType="decimal-pad" onChangeText={(v) => setTabla((t) => t.map((r, j) => (j === i ? [v, r[1]] : r)))} /></View>
            <View style={{ flex: 1 }}><Field label="Tasa (%)" value={p} keyboardType="decimal-pad" onChangeText={(v) => setTabla((t) => t.map((r, j) => (j === i ? [r[0], v] : r)))} /></View>
          </View>
        ))}
        <View style={s.actions}><Button kind="primary" title="Guardar ajustes" onPress={guardar} busy={busy} /><Button title="Restablecer tasas" onPress={restablecer} /></View>
      </Seccion>

      <Seccion titulo="Clientes">
        <Button small kind="primary" title="Nuevo cliente" onPress={() => abrir()} />
        {!data.clientes.length ? <Body muted>Agrega a quien te paga: empresa, escuela u organismo. Sus datos fiscales salen de su constancia de situación fiscal.</Body> :
          data.clientes.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((c) => (
            <View key={c.id} style={s.cli}>
              <View style={{ flex: 1 }}>
                <Text style={s.t1}>{c.nombre}</Text>
                <Text style={s.t2}>{[c.rfc, c.cp, [c.ret_isr ? 'retiene ISR' : '', c.ret_iva ? 'retiene IVA' : ''].filter(Boolean).join(' + ')].filter(Boolean).join(' · ')}</Text>
              </View>
              <Button small title="Editar" onPress={() => abrir(c)} />
            </View>
          ))}
      </Seccion>

      <Seccion titulo="Respaldo y sesión">
        <Body muted>El plan gratis de Supabase no hace respaldos por ti. Exporta tus datos después de cada declaración. Las fotos de tus tickets no van en el respaldo.</Body>
        <Button title="Respaldo completo (JSON)" onPress={respaldo} />
        <Button title="Cerrar sesión" onPress={() => supabase.auth.signOut()} />
        <Body muted>Sesión: {email}</Body>
      </Seccion>

      <Seccion titulo="Borrar mi cuenta">
        <Body muted>Elimina tu cuenta y todos tus datos de forma permanente.</Body>
        <Button kind="danger" title="Borrar mi cuenta" onPress={() => { setDelMail(''); setDelOpen(true); }} />
      </Seccion>

      <Sheet visible={!!cli} onClose={() => setCli(null)}>
        <Label>{cli?.id ? 'Editar cliente' : 'Nuevo cliente'}</Label>
        {cli && <>
          <Field label="Nombre o razón social (como en su constancia)" value={cli.nombre} onChangeText={(v) => setCli({ ...cli, nombre: v })} />
          <Field label="RFC" value={cli.rfc} onChangeText={cambiaRfc} autoCapitalize="characters" maxLength={13} />
          <Field label="C.P. fiscal" value={cli.cp} onChangeText={(v) => setCli({ ...cli, cp: v })} keyboardType="number-pad" maxLength={5} />
          <Field label="Régimen fiscal (clave, p. ej. 603)" value={cli.regimen} onChangeText={(v) => setCli({ ...cli, regimen: v })} keyboardType="number-pad" />
          <Field label="Uso del CFDI" value={cli.uso_cfdi} onChangeText={(v) => setCli({ ...cli, uso_cfdi: v })} autoCapitalize="characters" />
          <Row t="Me retiene ISR" v={cli.ret_isr} on={(b) => setCli({ ...cli, ret_isr: b })} />
          <Row t="Me retiene parte del IVA" v={cli.ret_iva} on={(b) => setCli({ ...cli, ret_iva: b })} />
          <Body muted>RFC de 12 caracteres es persona moral y normalmente retiene. Confirma con su área administrativa qué te retienen: unos retienen solo ISR y otros ISR + IVA.</Body>
          <Field label="Notas" value={cli.notas} onChangeText={(v) => setCli({ ...cli, notas: v })} />
          <View style={s.actions}>
            {cli.id && <Button small kind="danger" title="Eliminar" onPress={borrarCliente} />}
            <View style={{ flex: 1 }} /><Button title="Cancelar" onPress={() => setCli(null)} /><Button kind="primary" title="Guardar" onPress={guardarCliente} />
          </View>
        </>}
      </Sheet>

      <Sheet visible={delOpen} onClose={() => setDelOpen(false)}>
        <Label>Borrar mi cuenta</Label>
        <Body>Se borran para siempre tu cuenta, tus clientes, tus facturas y todo lo que llevas en Dinero. No se puede deshacer. Antes descarga tu respaldo (JSON).</Body>
        <Field label={`Escribe ${email} para confirmar`} value={delMail} onChangeText={setDelMail} autoCapitalize="none" autoCorrect={false} />
        <View style={s.actions}><View style={{ flex: 1 }} /><Button title="Cancelar" onPress={() => setDelOpen(false)} />
          <Button kind="danger" title="Borrar todo" onPress={borrarCuenta} busy={busy} disabled={delMail.trim().toLowerCase() !== email.toLowerCase()} /></View>
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  h2: { fontFamily: font.bold, fontSize: 24, color: color.ink },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  rowTxt: { fontFamily: font.medium, fontSize: 15, color: color.ink, flex: 1 },
  cli: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: color.bg, borderRadius: radius.card, padding: space.md },
  t1: { fontFamily: font.semibold, fontSize: 15, color: color.ink },
  t2: { fontFamily: font.regular, fontSize: 13, color: color.muted },
});
