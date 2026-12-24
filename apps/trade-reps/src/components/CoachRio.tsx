import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { C, F } from '../theme';

export type Mood = 'idle' | 'happy' | 'sad';

/** Coach Rio: the app's teaching coach. An indigo tile (same as the logo) with two eyes that blink and react. */
export function CoachRio({ size = 44, mood = 'idle' }: { size?: number; mood?: Mood }) {
  const blink = useRef(new Animated.Value(1)).current;
  const bounce = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let alive = true;
    const loop = () => {
      if (!alive) return;
      Animated.sequence([
        Animated.delay(2600 + Math.random() * 2200),
        Animated.timing(blink, { toValue: 0.1, duration: 70, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 90, useNativeDriver: true }),
      ]).start(loop);
    };
    loop();
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (mood === 'idle') return;
    bounce.setValue(0);
    Animated.sequence([
      Animated.timing(bounce, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(bounce, { toValue: 0, friction: 4, useNativeDriver: true }),
    ]).start();
  }, [mood]);
  const ew = size * 0.16;
  const eh = mood === 'happy' ? size * 0.14 : size * 0.25;
  const top = size * 0.36;
  const shift = mood === 'sad' ? size * 0.06 : 0;
  return (
    <Animated.View
      style={{
        width: size, height: size,
        transform: [{ translateY: bounce.interpolate({ inputRange: [0, 1], outputRange: [0, mood === 'sad' ? 3 : -6] }) }],
        borderRadius: size * 0.31, shadowColor: '#4F55D9', shadowOpacity: 0.35, shadowRadius: size * 0.22, shadowOffset: { width: 0, height: size * 0.1 },
      }}
    >
      <LinearGradient colors={['#9AA0FF', '#4F55D9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size * 0.31 }}>
        <LinearGradient colors={['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']} style={{ position: 'absolute', left: size * 0.08, right: size * 0.08, top: size * 0.05, height: size * 0.42, borderRadius: size * 0.25 }} />
        {[0, 1].map((k) => (
          <Animated.View
            key={k}
            style={{
              position: 'absolute', top: top + shift, [k ? 'right' : 'left']: size * 0.27, width: ew, height: eh,
              borderRadius: ew / 2, backgroundColor: '#fff',
              borderTopLeftRadius: mood === 'happy' ? ew : ew / 2, borderTopRightRadius: mood === 'happy' ? ew : ew / 2,
              transform: [{ scaleY: blink }],
            }}
          />
        ))}
      </LinearGradient>
    </Animated.View>
  );
}

/** Rio with a name line, used at the top of lesson cards. */
export function CoachLine({ line }: { line: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
      <CoachRio size={44} />
      <View>
        <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 14.5 }}>Coach Rio</Text>
        <Text style={{ color: C.faint, fontFamily: F.med, fontSize: 12.5, marginTop: 1 }}>{line}</Text>
      </View>
    </View>
  );
}
