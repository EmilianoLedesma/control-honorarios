import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Body, Button, Card, Label } from '../components/ui';
import { autenticar } from '../lib/biometric';
import { supabase } from '../lib/supabase';
import { color, font, space } from '../theme';

// Pantalla de bloqueo: pide huella o rostro al abrir; "Cerrar sesión" es la salida si el sensor falla.
export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const intentar = async () => { if (await autenticar()) onUnlock(); };
  useEffect(() => { intentar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={s.wrap}>
      <Text style={s.title}>Diecisiete</Text>
      <Text style={s.lema}>Sabe cuánto apartar antes del 17</Text>
      <Card>
        <Label>Bloqueada</Label>
        <Body muted>Usa tu huella o rostro para ver tus facturas.</Body>
        <Button kind="primary" title="Desbloquear" onPress={intentar} />
        <Button small title="Cerrar sesión" onPress={() => supabase.auth.signOut()} />
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: space.xl, gap: space.lg, justifyContent: 'center', backgroundColor: color.bg },
  title: { fontFamily: font.bold, fontSize: 32, color: color.ink },
  lema: { fontFamily: font.regular, fontSize: 15, color: color.muted },
});
