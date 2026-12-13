import React, { useState } from 'react';
import { Dimensions, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import { C, F } from '../theme';
import { Btn, FadeUp, T, haptic } from '../components/ui';
import { Level } from '../store';
import { SEGS } from '../content/puzzles';
import { LogoMark } from '../components/LogoMark';
import { Book, Calendar, Shield } from '../components/icons';

function HeroChart() {
  const W = Math.min(Dimensions.get('window').width, 520);
  const H = 150;
  const c = SEGS[7].c.map((x) => x[3]);
  const mx = Math.max(...c), mn = Math.min(...c);
  const pts = c.map((v, i) => [(i / (c.length - 1)) * W, 10 + ((mx - v) / (mx - mn)) * (H - 20)]);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <Svg width={W} height={H}>
      <Defs>
        <LinearGradient id="hc" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={C.accent} stopOpacity={0.28} />
          <Stop offset="1" stopColor={C.accent} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={`${d} L${W},${H} L0,${H} Z`} fill="url(#hc)" />
      <Path d={d} stroke={C.accent} strokeWidth={2} fill="none" />
    </Svg>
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
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top, paddingBottom: ins.bottom + 20 }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 20 }} showsVerticalScrollIndicator={false}>
          <View style={{ paddingHorizontal: 24 }}>
            <FadeUp>
              <LogoMark size={56} />
              <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 40, lineHeight: 50, letterSpacing: -1, marginTop: 22 }}>Trade Reps</Text>
              <Text style={[T.dim, { fontSize: 17, lineHeight: 25, marginTop: 6, maxWidth: 340 }]}>
                Daily training for crypto traders. Build the skills you control: sizing, stops, fees and honest testing.
              </Text>
            </FadeUp>
          </View>
          <FadeUp delay={150} style={{ marginVertical: 22 }}>
            <HeroChart />
          </FadeUp>
          <View style={{ paddingHorizontal: 24, gap: 14 }}>
            {[
              [<Book size={20} color={C.accent} />, '15 lessons in 5 units', 'From your first candle to judging backtests'],
              [<Calendar size={20} color={C.accent} />, 'Daily 5', 'New puzzles every day, built from real BTC price data'],
              [<Shield size={20} color={C.accent} />, '7 ranks', 'Climb from Paper Hands to Market Wizard'],
            ].map(([icon, t, d], i) => (
              <FadeUp key={i} delay={300 + i * 100}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>{icon as any}</View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15.5 }}>{t as string}</Text>
                    <Text style={[T.dim, { fontSize: 13.5 }]}>{d as string}</Text>
                  </View>
                </View>
              </FadeUp>
            ))}
          </View>
        </ScrollView>
        <FadeUp delay={600} style={{ paddingTop: 12, paddingHorizontal: 24 }}>
          <Btn label="Get started" onPress={() => setStep(1)} />
          <Text style={[T.dim, { textAlign: 'center', marginTop: 12, fontSize: 12 }]}>Practice only. No real money, not financial advice.</Text>
        </FadeUp>
      </View>
    );
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top + 24, paddingBottom: ins.bottom + 20, paddingHorizontal: 22 }}>
      <FadeUp>
        <Text style={[T.label, { color: C.accent }]}>Step 1 of 1</Text>
        <Text style={[T.h1, { marginTop: 6 }]}>How much do you know about trading?</Text>
        <Text style={[T.dim, { marginTop: 6, fontSize: 15 }]}>We'll start you in the right place. You can change it any time.</Text>
      </FadeUp>
      <View style={{ gap: 10, marginTop: 24 }}>
        {LEVELS.map((L, i) => {
          const on = lvl === L.k;
          return (
            <FadeUp key={L.k} delay={100 + i * 90}>
              <Pressable onPress={() => { haptic('tap'); setLvl(L.k); }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: on ? C.accent : C.line, backgroundColor: on ? C.accentSoft : C.card }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 24 }}>
                    {[1, 2, 3].map((b) => (
                      <View key={b} style={{ width: 6, height: 8 * b, borderRadius: 2, backgroundColor: b <= L.bars ? C.accent : '#2A2E37' }} />
                    ))}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 16 }}>{L.t}</Text>
                    <Text style={[T.dim, { marginTop: 2 }]}>{L.d}</Text>
                  </View>
                  <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 1.5, borderColor: on ? C.accent : C.faint }} />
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
