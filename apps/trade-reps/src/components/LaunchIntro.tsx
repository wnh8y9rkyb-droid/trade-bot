import React, { useEffect, useRef } from 'react';
import { Animated, Dimensions, Easing, Text, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { C, F } from '../theme';
import { LogoMark } from './LogoMark';

// A climbing chart: candles stepping up, with a glowing trend line
const CANDLES: [number, number, number, number][] = [
  [62, 66, 54, 57], [57, 60, 50, 52], [52, 58, 49, 56], [56, 57, 47, 49], [49, 52, 42, 44], [44, 50, 41, 48],
  [48, 49, 37, 39], [39, 42, 31, 33], [33, 40, 30, 38], [38, 39, 26, 28], [28, 31, 19, 21], [21, 24, 12, 14],
];

/** Launch screen: logo pops in while a chart draws itself upward, then fades into the app. */
export default function LaunchIntro({ onDone }: { onDone: () => void }) {
  const W = Math.min(Dimensions.get('window').width, 520) - 64;
  const H = 170;
  const logo = useRef(new Animated.Value(0)).current;
  const reveal = useRef(new Animated.Value(0)).current;
  const text = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.spring(logo, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(reveal, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
        Animated.timing(text, { toValue: 1, duration: 500, delay: 250, useNativeDriver: true }),
      ]),
      Animated.delay(350),
      Animated.timing(out, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start(() => onDone());
  }, []);
  const cw = W / CANDLES.length;
  const y = (v: number) => (v / 70) * H;
  const line = CANDLES.map((c, i) => `${i ? 'L' : 'M'}${i * cw + cw / 2},${y(c[3])}`).join(' ');
  return (
    <Animated.View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', opacity: out }}>
      <Animated.View style={{ opacity: logo, transform: [{ scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
        <LogoMark size={92} />
      </Animated.View>
      <Animated.Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 30, letterSpacing: -0.8, marginTop: 20, opacity: text, transform: [{ translateY: text.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
        Trade Reps
      </Animated.Text>
      <Animated.Text style={{ color: C.dim, fontFamily: F.med, fontSize: 14.5, marginTop: 4, opacity: text }}>Daily reps. Real charts. No real money.</Animated.Text>
      <View style={{ width: W, height: H, marginTop: 36 }}>
        <Animated.View style={{ width: reveal.interpolate({ inputRange: [0, 1], outputRange: [0, W] }), height: H, overflow: 'hidden' }}>
          <Svg width={W} height={H}>
            <Defs>
              <LinearGradient id="lg" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#1A36D9" />
                <Stop offset="1" stopColor="#9AA0FF" />
              </LinearGradient>
            </Defs>
            {CANDLES.map(([o, h, l, c], i) => {
              const up = c < o; // smaller y = higher price
              const x = i * cw + cw / 2;
              return (
                <React.Fragment key={i}>
                  <Line x1={x} x2={x} y1={y(h)} y2={y(l)} stroke={up ? C.green : C.red} strokeWidth={1.5} opacity={0.8} />
                  <Rect x={x - cw * 0.28} y={y(Math.min(o, c))} width={cw * 0.56} height={Math.max(2, y(Math.abs(o - c)))} rx={1.5} fill={up ? C.green : C.red} opacity={0.85} />
                </React.Fragment>
              );
            })}
            <Path d={line} stroke="url(#lg)" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Animated.View>
      </View>
    </Animated.View>
  );
}
