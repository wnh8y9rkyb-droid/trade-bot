import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { C, F } from '../theme';

export function haptic(kind: 'tap' | 'good' | 'bad' | 'big') {
  try {
    if (kind === 'tap') Haptics.selectionAsync();
    else if (kind === 'good') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (kind === 'bad') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  } catch {}
}

/** Text that understands **bold** markers and newlines. */
export function RichText({ children, style, boldColor }: { children: string; style?: TextStyle | TextStyle[]; boldColor?: string }) {
  const parts = children.split('**');
  return (
    <Text style={style}>
      {parts.map((p, i) =>
        i % 2 ? (
          <Text key={i} style={{ fontFamily: F.bold, color: boldColor }}>
            {p}
          </Text>
        ) : (
          <Text key={i}>{p}</Text>
        ),
      )}
    </Text>
  );
}

/** Flat, premium button. */
export function Btn({
  label, onPress, color = C.accentDark, dark: _dark, textColor = '#fff', disabled, style, small, outline, icon,
}: {
  label: string; onPress?: () => void; color?: string; dark?: string; textColor?: string; disabled?: boolean; style?: ViewStyle; small?: boolean; outline?: boolean; icon?: React.ReactNode;
}) {
  const press = useRef(new Animated.Value(0)).current;
  const grad = !disabled && !outline && (color === C.accentDark || color === '#5B61E6');
  const bg = disabled ? '#E3E6EE' : outline ? C.card : color;
  return (
    <Pressable
      disabled={disabled}
      onPressIn={() => Animated.timing(press, { toValue: 1, duration: 80, useNativeDriver: true }).start()}
      onPressOut={() => Animated.timing(press, { toValue: 0, duration: 120, useNativeDriver: true }).start()}
      onPress={() => {
        haptic('tap');
        onPress?.();
      }}
      style={style}
    >
      <Animated.View
        style={{
          backgroundColor: bg,
          borderRadius: 16,
          height: small ? 46 : 56,
          paddingHorizontal: 18,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          shadowColor: '#4F55D9', shadowOpacity: grad ? 0.35 : 0, shadowRadius: 14, shadowOffset: { width: 0, height: 6 },
          borderWidth: outline ? 1.5 : 0,
          borderColor: C.line,
          opacity: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.85] }),
          transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.98] }) }],
        }}
      >
        {grad ? <LinearGradient colors={['#7C83FF', '#4F55D9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 16 }} /> : null}
        {grad ? <LinearGradient colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']} style={{ position: 'absolute', left: 1, right: 1, top: 1, height: '50%', borderTopLeftRadius: 15, borderTopRightRadius: 15 }} /> : null}
        {icon}
        <Text style={{ color: disabled ? '#9AA0AC' : outline ? C.txt : textColor, fontFamily: F.bold, fontSize: small ? 14 : 16 }}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function Bar({ value, color = C.accent, height = 6, track = '#E3E6EE' }: { value: number; color?: string; height?: number; track?: string }) {
  const w = useRef(new Animated.Value(value)).current;
  useEffect(() => {
    Animated.timing(w, { toValue: value, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [value]);
  const h = Math.min(height, 8);
  return (
    <View style={{ height: h, borderRadius: h, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={{ height: '100%', borderRadius: h, backgroundColor: color, width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'], extrapolate: 'clamp' }) }} />
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[{ backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 16 }, style as any]}>{children}</View>;
}

export function Pop({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: ViewStyle }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(a, { toValue: 1, delay, friction: 5, tension: 90, useNativeDriver: true }).start();
  }, []);
  return (
    <Animated.View style={[style, { opacity: a.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
}

export function FadeUp({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: ViewStyle }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, delay, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  return (
    <Animated.View style={[style, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>{children}</Animated.View>
  );
}

export function CountUp({ to, style, prefix = '', suffix = '', duration = 900, delay = 0 }: { to: number; style?: TextStyle; prefix?: string; suffix?: string; duration?: number; delay?: number }) {
  const [v, setV] = React.useState(0);
  useEffect(() => {
    let raf: any;
    const t0 = Date.now() + delay;
    const tick = () => {
      const p = Math.min(1, Math.max(0, (Date.now() - t0) / duration));
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return (
    <Text style={style}>
      {prefix}
      {v}
      {suffix}
    </Text>
  );
}

export const T = StyleSheet.create({
  h1: { color: C.txt, fontFamily: F.serif, fontSize: 28, lineHeight: 36, letterSpacing: -0.9 },
  h2: { color: C.txt, fontFamily: F.head, fontSize: 20, lineHeight: 27, letterSpacing: -0.2 },
  body: { color: C.txt, fontFamily: F.reg, fontSize: 16, lineHeight: 24 },
  dim: { color: C.dim, fontFamily: F.reg, fontSize: 14, lineHeight: 20 },
  label: { color: C.faint, fontFamily: F.bold, fontSize: 11.5, letterSpacing: 1, textTransform: 'uppercase' },
});

/** Quick fade + slight rise when a screen or tab opens. Key it by the screen name. */
export function ScreenFade({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  return <Animated.View style={[{ flex: 1 }, style, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>{children}</Animated.View>;
}

/** Price text that flashes green or red for a moment when the value changes, like a real ticker. */
export function TickerText({ value, text, style }: { value: number; text: string; style?: TextStyle }) {
  const prev = useRef(value);
  const a = useRef(new Animated.Value(0)).current;
  const dir = useRef(0);
  useEffect(() => {
    if (value === prev.current) return;
    dir.current = value > prev.current ? 1 : -1;
    prev.current = value;
    a.setValue(1);
    Animated.timing(a, { toValue: 0, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [value]);
  const base = (style && (style as TextStyle).color) || C.txt;
  const flash = dir.current >= 0 ? C.green : C.red;
  return <Animated.Text style={[style, { color: a.interpolate({ inputRange: [0, 1], outputRange: [base as string, flash] }) }]}>{text}</Animated.Text>;
}
