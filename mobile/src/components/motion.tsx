import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { color, radius, space } from '../theme';

// Cuenta de 0 al valor (ease-out). Sin animación si el teléfono pide reducir movimiento.
export function useCountUp(target: number, ms = 700): number {
  const [v, setV] = useState(target);
  const from = useRef(0);
  useEffect(() => {
    let raf = 0, alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      if (reduce) { setV(target); from.current = target; return; }
      const a = from.current, t0 = Date.now();
      const tick = () => {
        const p = Math.min(1, (Date.now() - t0) / ms);
        const e = 1 - Math.pow(1 - p, 3);
        setV(a + (target - a) * e);
        if (p < 1) raf = requestAnimationFrame(tick); else from.current = target;
      };
      raf = requestAnimationFrame(tick);
    });
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [target, ms]);
  return v;
}

// Bloque que parpadea suave mientras cargan los datos.
export function Skeleton({ h = 20, w = '100%', r = 12 }: { h?: number; w?: number | `${number}%`; r?: number }) {
  const o = useSharedValue(0.45);
  useEffect(() => { o.value = withRepeat(withTiming(1, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true); return () => cancelAnimation(o); }, [o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ height: h, width: w, borderRadius: r, backgroundColor: '#e1ddda' }, st]} />;
}

export const HomeSkeleton = () => (
  <View style={{ gap: space.lg }}>
    <View style={s.hero}><Skeleton h={14} w="55%" /><Skeleton h={48} w="75%" r={16} /><Skeleton h={14} /><Skeleton h={48} r={radius.pill} /></View>
    <View style={{ flexDirection: 'row', gap: space.md }}><View style={{ flex: 1 }}><Skeleton h={96} r={radius.card} /></View><View style={{ flex: 1 }}><Skeleton h={96} r={radius.card} /></View></View>
    <Skeleton h={88} r={radius.card} />
  </View>
);

// Barra de avance que se llena al cargar; ámbar desde 80 % y roja desde 95 % del tope.
export function ProgressBar({ pct }: { pct: number }) {
  const w = useSharedValue(0);
  useEffect(() => { w.value = withTiming(pct, { duration: 800, easing: Easing.out(Easing.cubic) }); }, [pct, w]);
  const st = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  const c = pct >= 95 ? color.bad : pct >= 80 ? color.warn : color.signal;
  return (
    <View style={s.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <Animated.View style={[s.fill, { backgroundColor: c }, st]} />
    </View>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: color.ink, borderRadius: radius.hero, padding: space.xl, gap: space.md },
  track: { height: 10, borderRadius: 5, backgroundColor: '#e1ddda', overflow: 'hidden' },
  fill: { height: 10 },
});
