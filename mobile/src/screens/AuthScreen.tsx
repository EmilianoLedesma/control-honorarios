import { ComponentRef, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase, WEB_URL } from '../lib/supabase';
import { Button, Card, Field, Label, PasswordField } from '../components/ui';
import { color, font, space } from '../theme';

type Mode = 'login' | 'signup';

// La web puede estar configurada con o sin /app/ al final.
const SITIO = WEB_URL.replace(/\/(app\/?)?$/, '');

const traducir = (m: string) => {
  if (/invalid login/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/already registered/i.test(m)) return 'Ese correo ya tiene cuenta. Entra o recupera tu contraseña.';
  if (/password/i.test(m) && /(least|short|weak)/i.test(m)) return 'La contraseña es muy débil o muy corta (mínimo 8 caracteres).';
  if (/email not confirmed/i.test(m)) return 'Falta confirmar tu correo. Abre el enlace que te enviamos (revisa también spam).';
  if (/not authorized/i.test(m)) return 'Por ahora no podemos enviar correos a esa dirección. Inténtalo más tarde.';
  if (/rate limit|too many/i.test(m)) return 'Demasiados intentos. Espera unos minutos.';
  if (/network|fetch/i.test(m)) return 'Sin conexión con el servidor. Revisa tu internet o prueba con datos móviles.';
  return m;
};

// onSignedIn: quien acaba de escribir su contraseña no necesita pasar por el bloqueo biométrico.
export function AuthScreen({ onSignedIn }: { onSignedIn?: () => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const passRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [acepta, setAcepta] = useState(false);

  async function submit() {
    setMsg(null); setInfo(null); setBusy(true);
    try {
      const mail = email.trim();
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: mail, password: pass });
        if (error) throw error;
        onSignedIn?.();
      } else {
        const { data, error } = await supabase.auth.signUp({ email: mail, password: pass, options: { emailRedirectTo: WEB_URL || undefined } });
        if (error) throw error;
        // Correo ya registrado: Supabase responde sin error y con identities vacío.
        if (data.user?.identities && !data.user.identities.length) throw new Error('User already registered');
        if (data.session) onSignedIn?.();
        else { setMode('login'); setPass(''); setInfo('Te enviamos un correo para confirmar tu cuenta. Ábrelo y luego entra aquí.'); }
      }
    } catch (e) {
      setMsg(traducir(String((e as Error)?.message ?? e)));
    } finally { setBusy(false); }
  }

  // Recuperar contraseña: por ahora se hace en la web (sin deep links).
  function recuperar() {
    if (!WEB_URL) { Alert.alert('Falta configurar', 'Define EXPO_PUBLIC_WEB_URL para abrir la web de recuperación.'); return; }
    Linking.openURL(SITIO + '/app/').catch(() => Alert.alert('No se pudo abrir el enlace', SITIO + '/app/'));
  }

  const abrirAviso = () => {
    const url = SITIO + '/privacidad/';
    if (!WEB_URL) { Alert.alert('Falta configurar', 'Define EXPO_PUBLIC_WEB_URL para abrir el aviso de privacidad.'); return; }
    Linking.openURL(url).catch(() => Alert.alert('No se pudo abrir el enlace', url));
  };

  const login = mode === 'login';
  const listo = !!email.trim() && pass.length >= (login ? 1 : 8) && (login || acepta);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>Diecisiete</Text>
        <Text style={s.lema}>Sabe cuánto apartar antes del 17</Text>
        <Card>
          <Label>{login ? 'Entrar' : 'Crear cuenta'}</Label>
          <Field label="Correo" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username"
            returnKeyType="next" blurOnSubmit={false} onSubmitEditing={() => passRef.current?.focus()} />
          <PasswordField inputRef={passRef} label={login ? 'Contraseña' : 'Contraseña (mínimo 8 caracteres)'} value={pass} onChangeText={setPass}
            autoComplete={login ? 'current-password' : 'new-password'} textContentType={login ? 'password' : 'newPassword'}
            returnKeyType="go" onSubmitEditing={() => { if (listo && !busy) submit(); }} />
          {!login && <>
            <Text style={s.aviso}>Usamos tu correo y los datos fiscales que captures solo para darte el servicio y calcular tus pagos. No los vendemos. Puedes borrar tu cuenta cuando quieras desde Ajustes.</Text>
            <Button small title="Leer el aviso de privacidad" onPress={abrirAviso} />
            <Pressable style={s.check} onPress={() => setAcepta((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: acepta }}>
              <View style={[s.box, acepta && s.boxOn]}>{acepta && <Text style={s.palomita}>✓</Text>}</View>
              <Text style={s.checkTxt}>Leí el aviso de privacidad y acepto el tratamiento de mis datos, incluidos los financieros, para esas finalidades.</Text>
            </Pressable>
          </>}
          {msg && <View style={[s.note, { backgroundColor: color.badSoft }]} accessibilityRole="alert"><Text style={[s.noteTxt, { color: color.bad }]}>{msg}</Text></View>}
          {info && <View style={[s.note, { backgroundColor: color.goodSoft }]}><Text style={[s.noteTxt, { color: color.good }]}>{info}</Text></View>}
          <Button kind="primary" title={login ? 'Entrar' : 'Crear cuenta'} onPress={submit} busy={busy} disabled={!listo} />
        </Card>
        <View style={s.links}>
          <Button small title={login ? 'Crear cuenta' : 'Ya tengo cuenta'} onPress={() => { setMode(login ? 'signup' : 'login'); setAcepta(false); setMsg(null); setInfo(null); }} />
          {login && <Button small title="Olvidé mi contraseña (web)" onPress={recuperar} />}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: space.xl, gap: space.lg, justifyContent: 'center', flexGrow: 1 },
  title: { fontFamily: font.bold, fontSize: 32, color: color.ink },
  lema: { fontFamily: font.regular, fontSize: 15, color: color.muted, marginBottom: space.sm },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' },
  note: { borderRadius: 20, padding: space.md },
  aviso: { fontFamily: font.regular, fontSize: 14, color: color.muted },
  check: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: color.field, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: color.ink, borderColor: color.ink },
  palomita: { fontFamily: font.bold, fontSize: 16, lineHeight: 20, color: color.raise },
  checkTxt: { flex: 1, fontFamily: font.regular, fontSize: 14, color: color.ink },
  noteTxt: { fontFamily: font.medium, fontSize: 14 },
});
