import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Stop } from 'react-native-svg';
import { C, F, RANKS, rankIndex } from '../theme';
import { Btn, CountUp, FadeUp, Pop, T, haptic } from '../components/ui';
import Confetti from '../components/Confetti';
import { Bolt, Flame, RankBadge, Check, Cross } from '../components/icons';
import { useStore } from '../store';
import type { Miss } from './LessonScreen';
import { RichText } from '../components/ui';

const ACircle = Animated.createAnimatedComponent(Circle);

function AccuracyRing({ value }: { value: number }) {
  const size = 128, r = 58, circ = 2 * Math.PI * r;
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: value, duration: 1100, delay: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, []);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <SvgGrad id="rg" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#9BC53D" />
            <Stop offset="1" stopColor="#111111" />
          </SvgGrad>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#E2DDD2" strokeWidth={8} fill="none" />
        <ACircle
          cx={size / 2} cy={size / 2} r={r} stroke="url(#rg)" strokeWidth={8} fill="none" strokeLinecap="round"
          strokeDasharray={a.interpolate({ inputRange: [0, 1], outputRange: [`0 ${circ}`, `${circ} ${circ}`] }) as any}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <CountUp to={Math.round(value * 100)} suffix="%" style={{ color: C.txt, fontFamily: F.serif, fontSize: 32, lineHeight: 38, letterSpacing: -0.2 }} delay={200} duration={1100} />
      <Text style={[T.dim, { fontSize: 12, marginTop: -2 }]}>accuracy</Text>
    </View>
  );
}

export default function ResultScreen({ xp, correct, total, ratingDelta, streakUp, title, onContinue, marks, daily, upsell, onUpsell, misses = [] }: { xp: number; correct: number; total: number; ratingDelta: number; streakUp: boolean; title: string; onContinue: () => void; marks?: number[]; daily?: boolean; upsell?: boolean; onUpsell?: () => void; misses?: Miss[] }) {
  const [review, setReview] = useState(false);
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
          <CountUp to={s.streak} style={{ color: C.txt, fontFamily: F.serif, fontSize: 72, lineHeight: 88, marginTop: 8 }} duration={700} delay={250} />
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
                    {on && <Check size={16} color="#fff" />}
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
    const msg = `Trade Reps ${daily ? 'Daily 5' : title} · ${correct}/${total}\n${grid}\n🔥 ${s.streak} day streak\nPractice trading with no real money.`;
    haptic('tap');
    Share.share({ message: msg }).catch(() => {});
  };
  const cur = RANKS[rk];
  const nxt = RANKS[rk + 1];
  const prog = nxt ? (s.rating - cur.min) / (nxt.min - cur.min) : 1;
  const iconBox = (child: React.ReactNode, bg = C.cardHi) => (
    <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>{child}</View>
  );
  if (review)
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
        <Pressable onPress={() => setReview(false)} hitSlop={10} style={{ paddingHorizontal: 24, paddingVertical: 12 }}>
          <Text style={{ color: C.dim, fontFamily: F.bold, fontSize: 15 }}>‹ Back</Text>
        </Pressable>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40, gap: 14 }}>
          <Text style={[T.h1, { fontSize: 26 }]}>Review your {misses.length === 1 ? 'miss' : 'misses'}</Text>
          {misses.map((m) => (
            <View key={m.n} style={{ backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 16 }}>
              <Text style={{ color: C.red, fontFamily: F.bold, fontSize: 11, letterSpacing: 0.6 }}>Q{m.n} · {m.type.toUpperCase()}</Text>
              <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15.5, lineHeight: 21, marginTop: 6 }}>{m.q}</Text>
              <RichText style={{ color: C.dim, fontFamily: F.reg, fontSize: 14.5, lineHeight: 21, marginTop: 8 }} boldColor={C.txt}>{m.why}</RichText>
            </View>
          ))}
        </ScrollView>
      </View>
    );
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {acc === 1 && <Confetti count={50} />}
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 20, paddingHorizontal: 24, paddingBottom: 20, gap: 16 }}>
        <View style={{ alignItems: 'center' }}>
          <AccuracyRing value={acc} />
          <FadeUp delay={150}>
            <Text style={[T.h1, { textAlign: 'center', marginTop: 16 }]}>{head}</Text>
            <Text style={[T.dim, { textAlign: 'center', marginTop: 4, fontSize: 14 }]}>
              {title} · {correct} of {total} right
            </Text>
          </FadeUp>
        </View>
        <FadeUp delay={300}>
          <View style={{ backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line }}>
            {[
              [iconBox(<Bolt size={16} />), 'XP earned', <CountUp key="x" to={xp} prefix="+" suffix=" XP" style={rowNum} delay={500} />],
              [iconBox(<Text style={{ color: C.accent, fontSize: 14 }}>⬢</Text>), 'Rank points', <Text key="r" style={[rowNum, { color: ratingDelta > 0 ? C.accent : C.faint }]}>+{Math.round(ratingDelta)} RP</Text>],
              [iconBox(<Flame size={17} dim={!s.streak} />), 'Day streak', <Text key="s" style={rowNum}>{s.streak} {s.streak === 1 ? 'day' : 'days'}</Text>],
            ].map(([ic, l, v], k) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: k ? 1 : 0, borderColor: C.line }}>
                {ic as any}
                <Text style={{ flex: 1, color: C.dim, fontFamily: F.med, fontSize: 15 }}>{l as string}</Text>
                {v as any}
              </View>
            ))}
          </View>
        </FadeUp>
        {misses.length ? (
          <FadeUp delay={450}>
            <Pressable onPress={() => { haptic('tap'); setReview(true); }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, paddingHorizontal: 16, borderRadius: 18, backgroundColor: C.redSoft, borderWidth: 1, borderColor: '#FF5C6159' }}>
                {iconBox(<Cross size={12} color={C.red} />, '#FF5C612E')}
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15 }}>Review your {misses.length === 1 ? 'miss' : `${misses.length} misses`}</Text>
                  <Text numberOfLines={1} style={{ color: C.dim, fontFamily: F.reg, fontSize: 12.5 }}>Q{misses[0].n} · {misses[0].type}. See why in 20 sec.</Text>
                </View>
                <Text style={{ color: C.dim, fontSize: 20 }}>›</Text>
              </View>
            </Pressable>
          </FadeUp>
        ) : null}
        <FadeUp delay={550}>
          <View style={{ backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: rankUp ? cur.color : C.line, padding: 16, gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: cur.color, fontFamily: F.bold, fontSize: 14 }}>{rankUp ? `New rank · ${cur.name}` : cur.name}</Text>
              <Text style={{ color: C.faint, fontFamily: F.bold, fontSize: 14 }}>{nxt ? nxt.name : 'Top rank'}</Text>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line }}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: cur.color, width: `${Math.max(3, prog * 100)}%` }} />
            </View>
            <Text style={[T.dim, { fontSize: 12 }]}>{Math.round(s.rating)} RP{nxt ? ` · ${Math.max(0, Math.ceil(nxt.min - s.rating))} to the next rank` : ''}</Text>
          </View>
        </FadeUp>
        {upsell ? (
          <Pop delay={800}>
            <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: C.accent }}>
              <Text style={[T.label, { color: C.accent }]}>Unit 1 complete</Text>
              <Text style={[T.h2, { marginTop: 4 }]}>You know the basics now</Text>
              <Text style={[T.dim, { marginTop: 4 }]}>Next up in your plan: stops, targets and placing full trades on real charts.</Text>
              <Btn small label="See the rest of my plan" style={{ marginTop: 12 }} onPress={onUpsell!} />
            </View>
          </Pop>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingBottom: ins.bottom + 16, paddingTop: 8, gap: 10 }}>
        <Btn label="Continue" onPress={() => (streakUp ? setPhase('streak') : onContinue())} />
        <Btn outline label="Share score" onPress={share} />
      </View>
    </View>
  );
}

const rowNum = { color: C.txt, fontFamily: F.bold, fontSize: 16, lineHeight: 22 } as const;

function Row({ label, right, last }: { label: string; right: React.ReactNode; last?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: last ? 0 : 1, borderColor: C.line }}>
      <Text style={[T.dim, { fontSize: 15 }]}>{label}</Text>
      {right}
    </View>
  );
}
