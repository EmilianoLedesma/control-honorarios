import { ComponentRef, ReactNode, Ref, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { color, font, label, num, radius, space } from '../theme';

const APressable = Animated.createAnimatedComponent(Pressable);

// Píldora: botones, campos y chips. Objetivo táctil ≥ 44 px.
type BtnProps = { title: string; onPress: () => void; kind?: 'primary' | 'plain' | 'danger'; small?: boolean; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> };
export function Button({ title, onPress, kind = 'plain', small, busy, disabled, style }: BtnProps) {
  const dark = kind === 'primary';
  const sc = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: sc.value }] }));
  return (
    <APressable
      accessibilityRole="button" accessibilityState={{ disabled: !!(disabled || busy) }}
      onPressIn={() => { sc.value = withSpring(0.96, { damping: 15, stiffness: 300 }); }}
      onPressOut={() => { sc.value = withSpring(1, { damping: 12, stiffness: 260 }); }}
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); onPress(); }}
      disabled={disabled || busy}
      style={[s.btn, small && s.btnSmall,
        dark ? { backgroundColor: color.ink } : { borderWidth: 1.5, borderColor: kind === 'danger' ? color.link : color.ink },
        (disabled || busy) && { opacity: 0.5 }, style, anim]}>
      {busy ? <ActivityIndicator color={dark ? color.bg : color.ink} /> :
        <Text style={[s.btnTxt, small && { fontSize: 14 }, { color: dark ? color.bg : kind === 'danger' ? color.link : color.ink }]}>{title}</Text>}
    </APressable>
  );
}

export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.card, style]}>{children}</View>;

// Etiqueta en mayúsculas con punto naranja.
export const Label = ({ children, light }: { children: ReactNode; light?: boolean }) => (
  <View style={s.labelRow}><View style={s.dot} /><Text style={[label, light && { color: color.bg }]}>{children}</Text></View>
);

export const Body = ({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: object }) =>
  <Text style={[{ fontFamily: font.regular, fontSize: 15, color: muted ? color.muted : color.ink }, style]}>{children}</Text>;

export const Money = ({ children, style }: { children: ReactNode; style?: object }) =>
  <Text style={[{ fontFamily: font.bold, fontSize: 20, color: color.ink }, num, style]}>{children}</Text>;

export function Field({ label: l, inputRef, ...p }: TextInputProps & { label: string; inputRef?: Ref<ComponentRef<typeof TextInput>> }) {
  return (
    <View style={{ gap: space.xs }}>
      <Text style={[label, { color: color.muted }]}>{l}</Text>
      <TextInput ref={inputRef} placeholderTextColor={color.muted} {...p} style={[s.input, p.style]} />
    </View>
  );
}

// Contraseña con botón para mostrarla u ocultarla (área táctil ≥ 44 px).
export function PasswordField({ label: l, inputRef, ...p }: Omit<TextInputProps, 'secureTextEntry'> & { label: string; inputRef?: Ref<ComponentRef<typeof TextInput>> }) {
  const [show, setShow] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <Text style={[label, { color: color.muted }]}>{l}</Text>
      <View>
        <TextInput ref={inputRef} placeholderTextColor={color.muted} autoCapitalize="none" autoCorrect={false} {...p} secureTextEntry={!show} style={[s.input, p.style, { paddingRight: 84 }]} />
        <Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          style={{ position: 'absolute', right: 0, top: 0, bottom: 0, minWidth: 76, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.semibold, fontSize: 13, color: color.link }}>{show ? 'Ocultar' : 'Mostrar'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Sección que se abre y se cierra: baja la cantidad de contenido visible a la vez.
export function Seccion({ titulo, children, abierta = false }: { titulo: string; children: ReactNode; abierta?: boolean }) {
  const [open, setOpen] = useState(abierta);
  return (
    <Card>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <Label>{titulo}</Label>
        <Text style={{ fontFamily: font.semibold, fontSize: 20, color: color.muted }}>{open ? '−' : '+'}</Text>
      </Pressable>
      {open && children}
    </Card>
  );
}

// Hoja que sube desde abajo (formularios y confirmaciones).
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel="Cerrar" />
      <View style={s.sheet}>
        <View style={s.handle} />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.md, paddingBottom: space.lg }}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

export type Tone = 'good' | 'warn' | 'bad' | 'off';
const tones: Record<Tone, [string, string]> = { good: [color.goodSoft, color.good], warn: [color.warnSoft, color.warn], bad: [color.badSoft, color.bad], off: ['#e7e3e0', color.muted] };
export const Chip = ({ text, tone = 'off' }: { text: string; tone?: Tone }) => (
  <View style={[s.chip, { backgroundColor: tones[tone][0] }]}><Text style={[s.chipTxt, { color: tones[tone][1] }]}>{text}</Text></View>
);

const s = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(20,20,19,0.45)' },
  sheet: { backgroundColor: color.bg, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, padding: space.xl, maxHeight: '88%' },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: color.field, marginBottom: space.md },
  btn: { minHeight: 48, borderRadius: radius.pill, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { minHeight: 44, paddingHorizontal: space.lg },
  btnTxt: { fontFamily: font.semibold, fontSize: 16 },
  card: { backgroundColor: color.surface, borderRadius: radius.card, padding: space.xl, gap: space.md },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.signal },
  input: { minHeight: 48, borderRadius: radius.pill, borderWidth: 1.5, borderColor: color.field, backgroundColor: color.raise, paddingHorizontal: space.xl, fontFamily: font.regular, fontSize: 16, color: color.ink },
  chip: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 4 },
  chipTxt: { fontFamily: font.semibold, fontSize: 12 },
});
