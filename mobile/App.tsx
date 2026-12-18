import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import type { Session } from '@supabase/supabase-js';
import { InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans';
import { supabase } from './src/lib/supabase';
import { AuthScreen } from './src/screens/AuthScreen';
import { Body, Button, Card, Label } from './src/components/ui';
import { color, space } from './src/theme';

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
        <View style={s.pad}>
          <Card>
            <Label>Honorarios</Label>
            <Body muted>Sesión: {session.user.email}. Pantallas en construcción.</Body>
            <Button title="Cerrar sesión" onPress={() => supabase.auth.signOut()} />
          </Card>
        </View>
      ) : <AuthScreen />}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({ root: { flex: 1, backgroundColor: color.bg }, pad: { padding: space.xl } });
