import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import type { Session } from '@supabase/supabase-js';
import { InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans';
import { supabase } from './src/lib/supabase';
import { AuthScreen } from './src/screens/AuthScreen';
import { LockScreen } from './src/screens/LockScreen';
import { activado } from './src/lib/biometric';
import { camara } from './src/lib/ticket';
import { DataProvider } from './src/store';
import { Shell } from './src/Shell';
import { Actualizacion } from './src/components/Actualizacion';
import { color } from './src/theme';

SplashScreen.preventAutoHideAsync();

export default function App() {
  const [loaded, error] = useFonts({ InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold });
  const [session, setSession] = useState<Session | null | undefined>(undefined); // undefined = leyendo

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Bloqueo biométrico (si está activado): al abrir y al volver tras 30 s en segundo plano.
  const [locked, setLocked] = useState<boolean | undefined>(undefined);
  const hiddenAt = useRef<number | null>(null);
  useEffect(() => { activado().then(setLocked); }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (st) => {
      if (st === 'background') hiddenAt.current = Date.now();
      else if (st === 'active' && hiddenAt.current && Date.now() - hiddenAt.current > (camara.abierta ? 300_000 : 30_000) && (await activado())) setLocked(true);
      if (st === 'active') hiddenAt.current = null;
    });
    return () => sub.remove();
  }, []);

  const ready = (loaded || error) && session !== undefined && locked !== undefined;
  useEffect(() => { if (ready) SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaProvider>
    <SafeAreaView style={s.root}>
      <StatusBar style="dark" />
      {!(session && locked) && <Actualizacion />}
      {session && locked ? <LockScreen onUnlock={() => setLocked(false)} /> : session ? (
        // key: al cambiar de usuario se descartan los datos del anterior.
        <DataProvider key={session.user.id} userId={session.user.id} email={session.user.email ?? ''}><Shell /></DataProvider>
      ) : <AuthScreen onSignedIn={() => setLocked(false)} />}
    </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({ root: { flex: 1, backgroundColor: color.bg } });
