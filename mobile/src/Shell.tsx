import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { supabase } from './lib/supabase';
import { useStore } from './store';
import { TabBar, Tab, TABS } from './components/TabBar';
import { Body, Button, Card, Label } from './components/ui';
import { color, space } from './theme';

// Marco de la app con sesión: contenido + barra inferior. Las pantallas reales se agregan una a una.
function Pendiente({ tab }: { tab: Tab }) {
  const { email, loading, error, reload, data } = useStore();
  return (
    <Card>
      <Label>{TABS.find((t) => t[0] === tab)?.[1] ?? tab}</Label>
      <Body muted>{loading ? 'Cargando tus datos…' : error ? `No se pudieron cargar los datos: ${error}` : `Pantalla en construcción. ${data.facturas.length} factura(s), ${data.clientes.length} cliente(s).`}</Body>
      {error && <Button small title="Reintentar" onPress={reload} />}
      <Body muted>Sesión: {email}</Body>
      <Button title="Cerrar sesión" onPress={() => supabase.auth.signOut()} />
    </Card>
  );
}

export function Shell() {
  const [tab, setTab] = useState<Tab>('inicio');
  return (
    <View style={s.root}>
      <ScrollView contentContainerStyle={s.content}><Pendiente tab={tab} /></ScrollView>
      <TabBar tab={tab} onChange={setTab} />
    </View>
  );
}

const s = StyleSheet.create({ root: { flex: 1, backgroundColor: color.bg }, content: { padding: space.xl, paddingBottom: 110 } });
