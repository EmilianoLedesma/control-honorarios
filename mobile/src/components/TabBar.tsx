import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, font, radius, space } from '../theme';

// Barra inferior flotante: píldora blanca; pestaña activa = píldora tinta.
export const TABS = [['inicio', 'Inicio'], ['facturas', 'Facturas'], ['declarar', 'Declarar'], ['sat', 'SAT'], ['ajustes', 'Ajustes']] as const;
export type Tab = (typeof TABS)[number][0];

export function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <View style={s.bar} accessibilityRole="tablist">
      {TABS.map(([k, t]) => {
        const on = k === tab;
        return (
          <Pressable key={k} onPress={() => onChange(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[s.tab, on && s.tabOn]}>
            <Text style={[s.txt, on && { color: color.bg }]} numberOfLines={1}>{t}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { position: 'absolute', left: space.lg, right: space.lg, bottom: space.lg, flexDirection: 'row', backgroundColor: color.raise, borderRadius: radius.pill, padding: space.xs, elevation: 6, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  tab: { flex: 1, minHeight: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  tabOn: { backgroundColor: color.ink },
  txt: { fontFamily: font.semibold, fontSize: 12.5, color: color.ink },
});
