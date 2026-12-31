import { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { color, font, radius, space } from '../theme';

// Barra inferior flotante: píldora blanca; la píldora tinta de la pestaña activa se desliza rápido y sin rebote.
export const TABS = [['inicio', 'Inicio'], ['dinero', 'Dinero'], ['facturas', 'Facturas'], ['declarar', 'Declarar'], ['ajustes', 'Ajustes']] as const;
export type Tab = (typeof TABS)[number][0] | 'sat'; // el borrador del SAT se abre desde Facturas
const PAD = space.xs;

export function TabBar({ tab: actual, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const tab = actual === 'sat' ? 'facturas' : actual;
  const [w, setW] = useState(0);
  const idx = TABS.findIndex((t) => t[0] === tab);
  const tabW = w ? (w - PAD * 2) / TABS.length : 0;
  const x = useSharedValue(0);
  useEffect(() => { x.value = withTiming(idx * tabW, { duration: 160, easing: Easing.out(Easing.cubic) }); }, [idx, tabW, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={s.bar} accessibilityRole="tablist" onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
      {tabW > 0 && <Animated.View style={[s.pill, { width: tabW }, pill]} />}
      {TABS.map(([k, t]) => {
        const on = k === tab;
        return (
          <Pressable key={k} onPress={() => { if (!on || actual === 'sat') Haptics.selectionAsync().catch(() => {}); onChange(k); }} accessibilityRole="tab" accessibilityState={{ selected: on }} style={s.tab}>
            <Text style={[s.txt, on && { color: color.bg }]} numberOfLines={1}>{t}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { position: 'absolute', left: space.lg, right: space.lg, bottom: space.lg, flexDirection: 'row', backgroundColor: color.raise, borderRadius: radius.pill, padding: PAD, elevation: 6, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  pill: { position: 'absolute', top: PAD, bottom: PAD, left: PAD, borderRadius: radius.pill, backgroundColor: color.ink },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  txt: { fontFamily: font.semibold, fontSize: 12.5, color: color.ink },
});
