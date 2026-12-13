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
          <Text key={i} style={{ fontFamily: F.black, color: boldColor }}>
            {p}
          </Text>
        ) : (
          <Text key={i}>{p}</Text>
        ),
      )}
    </Text>
  );
}

/** Chunky, Duolingo-style 3D button. */
export function Btn({
  label, onPress, color = C.green, dark = C.greenDark, textColor = '#fff', disabled, style, small, outline, icon,
}: {
  label: string; onPress?: () => void; color?: string; dark?: string; textColor?: string; disabled?: boolean; style?: ViewStyle; small?: boolean; outline?: boolean; icon?: React.ReactNode;
}) {
  const press = useRef(new Animated.Value(0)).current;
  const depth = small ? 4 : 5;
  const bg = disabled ? '#2A3354' : outline ? C.card : color;
  const sh = disabled ? '#1E2642' : outline ? C.line : dark;
  return (
    <Pressable
      disabled={disabled}
      onPressIn={() => Animated.timing(press, { toValue: 1, duration: 60, useNativeDriver: true }).start()}
      onPressOut={() => Animated.timing(press, { toValue: 0, duration: 90, useNativeDriver: true }).start()}
      onPress={() => {
        haptic('tap');
        onPress?.();
      }}
      style={[{ paddingBottom: depth }, style]}
    >
      <View style={[StyleSheet.absoluteFill, { top: depth, backgroundColor: sh, borderRadius: 16 }]} />
      <Animated.View
        style={{
          backgroundColor: bg,
          borderRadius: 16,
          paddingVertical: small ? 11 : 15,
          paddingHorizontal: 18,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          borderWidth: outline ? 2 : 0,
          borderColor: C.line,
          transform: [{ translateY: press.interpolate({ inputRange: [0, 1], outputRange: [0, depth] }) }],
        }}
      >
        {icon}
        <Text style={{ color: disabled ? '#6C789E' : outline ? C.txt : textColor, fontFamily: F.black, fontSize: small ? 14 : 16, letterSpacing: 0.8, textTransform: 'uppercase' }}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export function Bar({ value, color = C.green, height = 16, track = '#26304F' }: { value: number; color?: string; height?: number; track?: string }) {
  const w = useRef(new Animated.Value(value)).current;
  useEffect(() => {
    Animated.spring(w, { toValue: value, useNativeDriver: false, friction: 7, tension: 60 }).start();
  }, [value]);
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View
        style={{
          height: '100%',
          borderRadius: height,
          backgroundColor: color,
          width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'], extrapolate: 'clamp' }),
        }}
      >
        <View style={{ position: 'absolute', top: height * 0.22, left: 8, right: 8, height: Math.max(3, height * 0.22), borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.28)' }} />
      </Animated.View>
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[{ backgroundColor: C.card, borderRadius: 20, borderWidth: 2, borderColor: C.line, padding: 16 }, style as any]}>{children}</View>;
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

export function CountUp({ to, style, prefix = '', duration = 900, delay = 0 }: { to: number; style?: TextStyle; prefix?: string; duration?: number; delay?: number }) {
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
    </Text>
  );
}

export const T = StyleSheet.create({
  h1: { color: C.txt, fontFamily: F.black, fontSize: 28, lineHeight: 38 },
  h2: { color: C.txt, fontFamily: F.black, fontSize: 21, lineHeight: 29 },
  body: { color: C.txt, fontFamily: F.reg, fontSize: 16, lineHeight: 23 },
  dim: { color: C.dim, fontFamily: F.reg, fontSize: 14, lineHeight: 20 },
  label: { color: C.dim, fontFamily: F.black, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
});
