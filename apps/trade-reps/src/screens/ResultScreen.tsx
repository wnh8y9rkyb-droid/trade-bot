import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { C, F, RANKS, rankIndex } from '../theme';
import { Btn, CountUp, FadeUp, Pop, T, haptic } from '../components/ui';
import Confetti from '../components/Confetti';
import { Bolt, Flame, RankBadge, Check } from '../components/icons';
import { useStore } from '../store';

const ACircle = Animated.createAnimatedComponent(Circle);

function AccuracyRing({ value }: { value: number }) {
  const size = 168, r = 72, circ = 2 * Math.PI * r;
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: value, duration: 1100, delay: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, []);
  const col = value >= 0.8 ? C.green : value >= 0.5 ? C.gold : C.red;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#1C1F26" strokeWidth={10} fill="none" />
        <ACircle
          cx={size / 2} cy={size / 2} r={r} stroke={col} strokeWidth={10} fill="none" strokeLinecap="round"
          strokeDasharray={a.interpolate({ inputRange: [0, 1], outputRange: [`0 ${circ}`, `${circ} ${circ}`] }) as any}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <CountUp to={Math.round(value * 100)} style={{ color: C.txt, fontFamily: F.black, fontSize: 44, lineHeight: 54 }} delay={200} duration={1100} />
        <Text style={{ color: C.dim, fontFamily: F.black, fontSize: 20 }}>%</Text>
      </View>
      <Text style={[T.dim, { marginTop: -4 }]}>accuracy</Text>
    </View>
  );
}

export default function ResultScreen({ xp, correct, total, ratingDelta, streakUp, title, onContinue, marks, daily, upsell, onUpsell }: { xp: number; correct: number; total: number; ratingDelta: number; streakUp: boolean; title: string; onContinue: () => void; marks?: number[]; daily?: boolean; upsell?: boolean; onUpsell?: () => void }) {
  const ins = useSafeAreaInsets();
  const { s } = useStore();
  const acc = total ? correct / total : 1;
  const [phase, setPhase] = useState<'result' | 'streak'>('result');
  const flame = useRef(new Animated.Value(0)).current;
  const prevRank = rankIndex(s.rating - ratingDelta);
  const rk = rankIndex(s.rating);
  const rankUp = rk > prevRank;

  useEffect(() => {
    haptic(acc === 1 ? 'big' : 'good');
  }, []);
  useEffect(() => {
    if (phase === 'streak') {
      haptic('good');
      flame.setValue(0);
      Animated.spring(flame, { toValue: 1, friction: 5, tension: 70, useNativeDriver: true }).start();
    }
  }, [phase]);

  const head = acc === 1 ? 'Perfect session' : acc >= 0.7 ? 'Lesson complete' : 'Session complete';
  const sub = acc === 1 ? 'Every answer right.' : acc >= 0.7 ? 'Solid work. Review the misses in the guide.' : 'Read the unit guide, then try again for more XP.';

  if (phase === 'streak')
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top, paddingHorizontal: 24, justifyContent: 'center' }}>
        <View style={{ alignItems: 'center' }}>
          <Animated.View style={{ transform: [{ scale: flame.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }], opacity: flame }}>
            <Flame size={96} />
          </Animated.View>
          <CountUp to={s.streak} style={{ color: C.txt, fontFamily: F.black, fontSize: 72, lineHeight: 88, marginTop: 8 }} duration={700} delay={250} />
          <Text style={[T.h2, { color: C.orange }]}>day streak</Text>
          <FadeUp delay={500}>
            <Text style={[T.dim, { textAlign: 'center', marginTop: 12, fontSize: 15, lineHeight: 22 }]}>
              {s.streak === 1 ? 'Day one. Come back tomorrow to keep it going.' : `${s.streak} days in a row. Small daily reps beat big weekend sessions.`}
            </Text>
          </FadeUp>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 26 }}>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => {
              const dow = (new Date().getDay() + 6) % 7;
              const on = i <= dow && i > dow - s.streak;
              return (
                <View key={i} style={{ alignItems: 'center', gap: 6 }}>
                  <Text style={[T.label, { color: i === dow ? C.orange : C.faint }]}>{d}</Text>
                  <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.orange : C.card, borderWidth: 1, borderColor: on ? C.orange : C.line }}>
                    {on && <Check size={16} color="#0A0B0E" />}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
        <View style={{ position: 'absolute', left: 24, right: 24, bottom: ins.bottom + 20 }}>
          <Btn label="Continue" onPress={onContinue} />
        </View>
      </View>
    );

  const share = () => {
    const grid = (marks || []).map((m) => (m >= 1 ? '🟩' : m > 0 ? '🟨' : '🟥')).join('');
    const msg = `Trade Reps Daily 5 · ${correct}/${total}\n${grid}\n🔥 ${s.streak} day streak\nPractice trading with no real money.`;
    haptic('tap');
    Share.share({ message: msg }).catch(() => {});
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {acc === 1 && <Confetti count={50} />}
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 36, paddingHorizontal: 24, paddingBottom: 20 }}>
      <View style={{ alignItems: 'center' }}>
        <AccuracyRing value={acc} />
        <FadeUp delay={150}>
          <Text style={[T.h1, { textAlign: 'center', marginTop: 18 }]}>{head}</Text>
          <Text style={[T.dim, { textAlign: 'center', marginTop: 2, fontSize: 15 }]}>
            {title} · {correct}/{total} right
          </Text>
          <Text style={[T.dim, { textAlign: 'center', marginTop: 6 }]}>{sub}</Text>
        </FadeUp>
      </View>
      <FadeUp delay={400} style={{ marginTop: 28 }}>
        <View style={{ backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line }}>
          <Row label="XP earned" right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Bolt size={16} /><CountUp to={xp} prefix="+" style={rowNum} delay={500} /></View>} />
          <Row label="Rank points earned" right={<Text style={[rowNum, { color: ratingDelta > 0 ? C.green : C.faint }]}>+{Math.round(ratingDelta)} RP</Text>} />
          <Row label="Total rank points" right={<Text style={rowNum}>{Math.round(s.rating)} RP</Text>} last />
        </View>
      </FadeUp>
      {rankUp && (
        <Pop delay={900} style={{ marginTop: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.card, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: RANKS[rk].color }}>
            <RankBadge color={RANKS[rk].color} level={rk} size={48} />
            <View style={{ flex: 1 }}>
              <Text style={[T.label, { color: RANKS[rk].color }]}>New rank</Text>
              <Text style={T.h2}>{RANKS[rk].name}</Text>
            </View>
          </View>
        </Pop>
      )}
      {upsell ? (
        <Pop delay={1000} style={{ marginTop: 14 }}>
          <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: C.accent }}>
            <Text style={[T.label, { color: C.accent }]}>Unit 1 complete</Text>
            <Text style={[T.h2, { marginTop: 4 }]}>You know the basics now</Text>
            <Text style={[T.dim, { marginTop: 4 }]}>Next up in your plan: stops, targets and placing full trades on real charts.</Text>
            <Btn small label="See the rest of my plan" style={{ marginTop: 12 }} onPress={onUpsell!} />
          </View>
        </Pop>
      ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingBottom: ins.bottom + 20, paddingTop: 8, flexDirection: 'row', gap: 10 }}>
        {daily ? <Btn outline label="Share score" onPress={share} style={{ flex: 1 }} /> : null}
        <Btn label="Continue" onPress={() => (streakUp ? setPhase('streak') : onContinue())} style={{ flex: daily ? 1.4 : 1 }} />
      </View>
    </View>
  );
}

const rowNum = { color: C.txt, fontFamily: F.black, fontSize: 17, lineHeight: 22 } as const;

function Row({ label, right, last }: { label: string; right: React.ReactNode; last?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: last ? 0 : 1, borderColor: C.line }}>
      <Text style={[T.dim, { fontSize: 15 }]}>{label}</Text>
      {right}
    </View>
  );
}
