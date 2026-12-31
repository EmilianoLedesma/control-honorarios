import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import * as Updates from 'expo-updates';
import app from '../../app.json';
import { apkNuevo, URL_RELEASE } from '../lib/version';
import { Button } from './ui';
import { color, font, space } from '../theme';

const CADA = 60 * 60 * 1000; // al volver a la app, revisa como mucho una vez por hora

// Avisa si hay versión nueva. Dos casos:
//  - Solo cambió el código: EAS Update ya la descargó y basta reiniciar la app.
//  - Cambió algo nativo: hay un APK más nuevo en GitHub Releases y hay que instalarlo.
// Nunca se reinicia sola: podría haber una factura a medio capturar. Si no hay red, no dice nada.
export function Actualizacion() {
  const { isUpdatePending } = Updates.useUpdates();
  const [apk, setApk] = useState<{ version: string; url: string } | null>(null);
  const [despues, setDespues] = useState(false);
  const [busy, setBusy] = useState(false);
  const ultima = useRef(0);

  const revisar = useCallback(async () => {
    if (__DEV__ || Date.now() - ultima.current < CADA) return;
    ultima.current = Date.now();
    if (Updates.isEnabled) {
      try { if ((await Updates.checkForUpdateAsync()).isAvailable) await Updates.fetchUpdateAsync(); } catch { /* sin red: se intenta después */ }
    }
    if (Platform.OS === 'android') {
      try {
        const r = await fetch(URL_RELEASE, { headers: { Accept: 'application/vnd.github+json' } });
        if (r.ok) setApk(apkNuevo(await r.json(), app.expo.version));
      } catch { /* sin red: se intenta después */ }
    }
  }, []);

  useEffect(() => {
    revisar();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') revisar(); });
    return () => sub.remove();
  }, [revisar]);

  if (despues || (!apk && !isUpdatePending)) return null;
  async function actualizar() {
    if (apk) { Linking.openURL(apk.url).catch(() => Alert.alert('No se pudo abrir la descarga', apk.url)); return; }
    setBusy(true);
    try { await Updates.reloadAsync(); } catch { setBusy(false); Alert.alert('No se pudo actualizar', 'Cierra la app y vuelve a abrirla.'); }
  }
  return (
    <View style={s.caja} accessibilityRole="alert">
      <Text style={s.txt}>{apk ? `Hay una versión nueva (${apk.version}). Descárgala e instálala; tus datos se conservan.` : 'Hay una versión nueva lista. Guarda lo que estés capturando y actualiza.'}</Text>
      <View style={s.fila}>
        <Button small kind="primary" title={apk ? 'Descargar' : 'Actualizar ahora'} onPress={actualizar} busy={busy} />
        <Button small title="Después" onPress={() => setDespues(true)} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  caja: { margin: space.md, marginBottom: 0, padding: space.md, gap: space.sm, borderRadius: 24, backgroundColor: color.goodSoft },
  txt: { fontFamily: font.medium, fontSize: 15, color: color.ink },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
