import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet } from 'react-native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import type { Session } from '@supabase/supabase-js';
import { InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans';
import { supabase } from './src/lib/supabase';
import { AuthScreen } from './src/screens/AuthScreen';
import { DataProvider } from './src/store';
import { Shell } from './src/Shell';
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

  const ready = (loaded || error) && session !== undefined;
  useEffect(() => { if (ready) SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="dark" />
      {session ? (
        // key: al cambiar de usuario se descartan los datos del anterior.
        <DataProvider key={session.user.id} userId={session.user.id} email={session.user.email ?? ''}><Shell /></DataProvider>
      ) : <AuthScreen />}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({ root: { flex: 1, backgroundColor: color.bg } });
