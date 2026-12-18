import { ComponentRef, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase, WEB_URL } from '../lib/supabase';
import { Button, Card, Field, Label, PasswordField } from '../components/ui';
import { color, font, space } from '../theme';

type Mode = 'login' | 'signup';

const traducir = (m: string) => {
  if (/invalid login/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/already registered/i.test(m)) return 'Ese correo ya tiene cuenta. Entra o recupera tu contraseña.';
  if (/password/i.test(m) && /(least|short|weak)/i.test(m)) return 'La contraseña es muy débil o muy corta (mínimo 8 caracteres).';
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
    Linking.openURL(WEB_URL).catch(() => Alert.alert('No se pudo abrir el enlace', WEB_URL));
  }

  const login = mode === 'login';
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
            returnKeyType="go" onSubmitEditing={() => { if (email.trim() && pass.length >= (login ? 1 : 8) && !busy) submit(); }} />
          {msg && <View style={[s.note, { backgroundColor: color.badSoft }]} accessibilityRole="alert"><Text style={[s.noteTxt, { color: color.bad }]}>{msg}</Text></View>}
          {info && <View style={[s.note, { backgroundColor: color.goodSoft }]}><Text style={[s.noteTxt, { color: color.good }]}>{info}</Text></View>}
          <Button kind="primary" title={login ? 'Entrar' : 'Crear cuenta'} onPress={submit} busy={busy} disabled={!email.trim() || pass.length < (login ? 1 : 8)} />
        </Card>
        <View style={s.links}>
          <Button small title={login ? 'Crear cuenta' : 'Ya tengo cuenta'} onPress={() => { setMode(login ? 'signup' : 'login'); setMsg(null); setInfo(null); }} />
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
  noteTxt: { fontFamily: font.medium, fontSize: 14 },
});
