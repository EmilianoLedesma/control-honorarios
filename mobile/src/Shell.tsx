import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { fmtFecha, money, todayStr } from './lib/format';
import { HomeScreen } from './screens/HomeScreen';
import { FacturasScreen } from './screens/FacturasScreen';
import { DineroScreen } from './screens/DineroScreen';
import { Finanzas } from './lib/finanzas';
import { DeclararScreen } from './screens/DeclararScreen';
import { SatScreen } from './screens/SatScreen';
import { AjustesScreen } from './screens/AjustesScreen';
import { supabase } from './lib/supabase';
import { Calc } from './lib/logic';
import { textoApartar } from './lib/apartar';
import { reprogramar } from './lib/avisos';
import { useStore } from './store';
import { FacturaForm } from './components/FacturaForm';
import type { Factura } from './types';
import { TabBar, Tab, TABS } from './components/TabBar';
import { HomeSkeleton } from './components/motion';
import { Body, Button, Card, Label } from './components/ui';
import { color, space } from './theme';

// Marco de la app con sesión: contenido + barra inferior. Las pantallas reales se agregan una a una.
function Pendiente({ tab, mes }: { tab: Tab; mes: string | null }) {
  const { email, loading, error, reload, data } = useStore();
  return (
    <Card>
      <Label>{TABS.find((t) => t[0] === tab)?.[1] ?? tab}</Label>
      <Body muted>{loading ? 'Cargando tus datos…' : error ? `No se pudieron cargar los datos: ${error}` : `Pantalla en construcción${tab === 'declarar' && mes ? ` (mes ${mes})` : ''}. ${data.facturas.length} factura(s), ${data.clientes.length} cliente(s).`}</Body>
      {error && <Button small title="Reintentar" onPress={reload} />}
      <Body muted>Sesión: {email}</Body>
      <Button title="Cerrar sesión" onPress={() => supabase.auth.signOut()} />
    </Card>
  );
}

export function Shell() {
  const [tab, setTab] = useState<Tab>('inicio');
  const [mes, setMes] = useState<string | null>(null); // mes que abre la pestaña Declarar (se usa en su pantalla)
  const [repetir, setRepetir] = useState<Factura | null>(null); // factura anterior de la que sale la de este mes
  const { data, loading, error, saveFactura, getMes } = useStore();

  // Registro rápido de cobro con fecha de hoy; la pantalla Facturas permite elegir otra fecha.
  const cobrar = (id: string) => {
    const f = data.facturas.find((x) => x.id === id);
    if (!f) return;
    Alert.alert('Registrar cobro', `${f.cliente_nombre}: ${money(f.total)} cobrado hoy (${fmtFecha(todayStr())}).\n\n${textoApartar(f, todayStr(), data, getMes)}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Registrar', onPress: () => saveFactura({ ...f, fecha_cobro: todayStr() }).catch((e) => Alert.alert('No se pudo guardar', String(e.message ?? e))) },
    ]);
  };

  // Reprograma los avisos del día 17 cuando cambian los datos (no hace nada si el recordatorio está apagado).
  useEffect(() => {
    if (loading || error) return;
    reprogramar(Calc.avisosPendientes(todayStr(), data.meses, data.facturas, Calc.config(data.settings)), money,
      data.settings.finanzas ? Finanzas.proximos(data.fin, data.facturas, data.meses, todayStr(), 31).filter((p) => p.dias >= 0) : []);
  }, [loading, error, data.meses, data.facturas, data.settings, data.fin]);

  const ok = !loading && !error;
  return (
    <View style={s.root}>
      <ScrollView contentContainerStyle={s.content}>
        {/* Sin animación de entrada: al iniciar sesión podía dejar Inicio en blanco (datos cargados, vista invisible). */}
        <View key={tab}>
        {ok && tab === 'inicio' ? <HomeScreen onTab={setTab} onOpenMes={(m) => { setMes(m); setTab('declarar'); }} onCobrar={cobrar} onRepetir={setRepetir} />
          : ok && tab === 'facturas' ? <FacturasScreen onSat={() => setTab('sat')} />
          : ok && tab === 'dinero' ? <DineroScreen onFactura={() => setTab('facturas')} onMes={(m) => { setMes(m); setTab('declarar'); }} />
          : ok && tab === 'declarar' ? <DeclararScreen mes={mes} />
          : ok && tab === 'sat' ? <SatScreen onNueva={() => setTab('facturas')} />
          : ok && tab === 'ajustes' ? <AjustesScreen />
          : loading && tab === 'inicio' ? <HomeSkeleton />
          : <Pendiente tab={tab} mes={mes} />}
        </View>
      </ScrollView>
      <FacturaForm factura={repetir ? 'nueva' : null} repetir={repetir} onClose={() => setRepetir(null)}
        onGuardada={() => Alert.alert('Factura guardada', 'Falta timbrarla en el portal del SAT. Tus datos ya están listos para copiar.', [
          { text: 'Después', style: 'cancel' }, { text: 'Ver borrador', onPress: () => setTab('sat') },
        ])} />
      <TabBar tab={tab} onChange={setTab} />
    </View>
  );
}

const s = StyleSheet.create({ root: { flex: 1, backgroundColor: color.bg }, content: { padding: space.xl, paddingBottom: 110 } });
