import React, { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Rect, Line } from 'react-native-svg';
import { C, F } from '../theme';
import { Btn, FadeUp, T, haptic } from '../components/ui';
import { Level } from '../store';
import { SEGS } from '../content/puzzles';

function Logo() {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(a, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    ).start();
  }, []);
  const bars = [
    [30, 70, 40, 60, 1],
    [55, 85, 50, 80, 1],
    [78, 92, 60, 66, 0],
    [66, 110, 62, 104, 1],
  ];
  return (
    <Animated.View style={{ transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }}>
      <View style={{ width: 112, height: 112, borderRadius: 32, backgroundColor: C.greenDark, paddingBottom: 8 }}>
        <View style={{ flex: 1, borderRadius: 32, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={76} height={76} viewBox="0 0 100 120">
            {bars.map(([o, h, l, c, up], i) => {
              const x = 12 + i * 22;
              const Y = (v: number) => 120 - v;
              return (
                <React.Fragment key={i}>
                  <Line x1={x + 7} x2={x + 7} y1={Y(h)} y2={Y(l - 14)} stroke="#fff" strokeWidth={4} strokeLinecap="round" opacity={up ? 1 : 0.6} />
                  <Rect x={x} y={Y(Math.max(o, c))} width={14} height={Math.abs(c - o) + 6} rx={4} fill="#fff" opacity={up ? 1 : 0.6} />
                </React.Fragment>
              );
            })}
          </Svg>
        </View>
      </View>
    </Animated.View>
  );
}

const LEVELS: { k: Level; t: string; d: string; bars: number }[] = [
  { k: 'beginner', t: "I'm new to trading", d: 'Start from candles and stop-losses.', bars: 1 },
  { k: 'intermediate', t: 'I know the basics', d: 'Skip to fees, the math, and strategy drills.', bars: 2 },
  { k: 'advanced', t: 'I trade already', d: 'Jump to backtest judging and plan replays.', bars: 3 },
];

export default function WelcomeScreen({ onPick }: { onPick: (l: Level) => void }) {
  const ins = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [lvl, setLvl] = useState<Level | null>(null);
  if (step === 0)
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top, paddingBottom: ins.bottom + 20, paddingHorizontal: 24 }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 20 }} showsVerticalScrollIndicator={false}>
          <Logo />
          <FadeUp delay={150}>
            <Text style={[T.h1, { fontSize: 36, lineHeight: 48, textAlign: 'center', marginTop: 20 }]}>Trade Reps</Text>
          </FadeUp>
          <FadeUp delay={300}>
            <Text style={[T.dim, { fontSize: 17, lineHeight: 24, textAlign: 'center', marginTop: 8, maxWidth: 320 }]}>
              Daily practice for crypto traders. Train the skills you control: sizing, stops, fees and testing.
            </Text>
          </FadeUp>
          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 22 }}>
            {[
              ['15', 'lessons in 5 units, from first candle to judging backtests'],
              ['5', 'new puzzles every day, built from real BTC price data'],
              ['7', 'ranks to climb, from Paper Hands to Market Wizard'],
            ].map(([n, t], i) => (
              <FadeUp key={n + t} delay={420 + i * 120}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.card, borderRadius: 16, borderWidth: 2, borderColor: C.line, paddingVertical: 12, paddingHorizontal: 14 }}>
                  <Text style={{ color: C.green, fontFamily: F.black, fontSize: 24, lineHeight: 32, width: 34, textAlign: 'center' }}>{n}</Text>
                  <Text style={[T.body, { flex: 1, fontSize: 15 }]}>{t}</Text>
                </View>
              </FadeUp>
            ))}
          </View>
        </ScrollView>
        <FadeUp delay={800} style={{ paddingTop: 12 }}>
          <Btn label="Get started" onPress={() => setStep(1)} />
          <Text style={[T.dim, { textAlign: 'center', marginTop: 14, fontSize: 12 }]}>Practice only. No real money, not financial advice.</Text>
        </FadeUp>
      </View>
    );
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top + 24, paddingBottom: ins.bottom + 20, paddingHorizontal: 22 }}>
      <FadeUp>
        <Text style={T.h1}>How much do you know about trading?</Text>
        <Text style={[T.dim, { marginTop: 6, fontSize: 15 }]}>We'll start you in the right place. You can change it any time.</Text>
      </FadeUp>
      <View style={{ gap: 12, marginTop: 24 }}>
        {LEVELS.map((L, i) => {
          const on = lvl === L.k;
          return (
            <FadeUp key={L.k} delay={100 + i * 90}>
              <Pressable onPress={() => { haptic('tap'); setLvl(L.k); }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18, borderRadius: 20, borderWidth: 2, borderBottomWidth: 5, borderColor: on ? C.blue : C.line, backgroundColor: on ? C.blueSoft : C.card }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 30 }}>
                    {[1, 2, 3].map((b) => (
                      <View key={b} style={{ width: 8, height: 10 * b, borderRadius: 3, backgroundColor: b <= L.bars ? (on ? C.blue : C.green) : '#2A3354' }} />
                    ))}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: on ? '#BDE7FF' : C.txt, fontFamily: F.black, fontSize: 17 }}>{L.t}</Text>
                    <Text style={[T.dim, { marginTop: 2 }]}>{L.d}</Text>
                  </View>
                </View>
              </Pressable>
            </FadeUp>
          );
        })}
      </View>
      <View style={{ flex: 1 }} />
      <Btn label="Continue" disabled={!lvl} onPress={() => lvl && onPick(lvl)} />
    </View>
  );
}
