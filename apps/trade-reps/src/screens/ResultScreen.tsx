import React, { useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, RANKS, rankIndex } from '../theme';
import { Btn, CountUp, FadeUp, Pop, T, haptic } from '../components/ui';
import Confetti from '../components/Confetti';
import { Bolt, Flame, Star, RankBadge } from '../components/icons';
import { useStore } from '../store';

export default function ResultScreen({ xp, correct, total, ratingDelta, streakUp, title, onContinue }: { xp: number; correct: number; total: number; ratingDelta: number; streakUp: boolean; title: string; onContinue: () => void }) {
  const ins = useSafeAreaInsets();
  const { s } = useStore();
  const acc = total ? correct / total : 1;
  const [phase, setPhase] = useState<'result' | 'streak'>('result');
  const flame = useRef(new Animated.Value(0)).current;
  const prevRank = rankIndex(s.rating - ratingDelta);
  const rk = rankIndex(s.rating);
  const rankUp = rk > prevRank;

  useEffect(() => {
    haptic('big');
  }, []);
  useEffect(() => {
    if (phase === 'streak') {
      haptic('good');
      flame.setValue(0);
      Animated.spring(flame, { toValue: 1, friction: 3.5, tension: 70, useNativeDriver: true }).start();
    }
  }, [phase]);

  const head = acc === 1 ? 'Perfect lesson!' : acc >= 0.7 ? 'Lesson complete!' : 'Good practice!';
  const stars = acc === 1 ? 3 : acc >= 0.6 ? 2 : 1;

  if (phase === 'streak')
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top, paddingBottom: ins.bottom + 16, paddingHorizontal: 24, justifyContent: 'center' }}>
        <View style={{ alignItems: 'center' }}>
          <Animated.View style={{ transform: [{ scale: flame.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }, { rotate: flame.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-12deg', '8deg', '0deg'] }) }] }}>
            <Flame size={150} />
          </Animated.View>
          <CountUp to={s.streak} style={{ color: C.orange, fontFamily: F.black, fontSize: 84, lineHeight: 104, marginTop: 4 }} duration={700} delay={250} />
          <Text style={[T.h1, { color: C.orange, marginTop: -6 }]}>day streak!</Text>
          <FadeUp delay={500}>
            <Text style={[T.dim, { textAlign: 'center', marginTop: 12, fontSize: 16 }]}>
              {s.streak === 1 ? 'Day one. Come back tomorrow to keep it going.' : `You've practiced ${s.streak} days in a row. Small daily reps beat big weekend sessions.`}
            </Text>
          </FadeUp>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 24 }}>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => {
              const dow = (new Date().getDay() + 6) % 7;
              const on = i <= dow && i > dow - s.streak;
              return (
                <View key={i} style={{ alignItems: 'center', gap: 6 }}>
                  <Text style={[T.label, { color: i === dow ? C.orange : C.faint }]}>{d}</Text>
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: on ? C.orange : C.card, borderWidth: 2, borderColor: on ? '#FFB547' : C.line }} />
                </View>
              );
            })}
          </View>
        </View>
        <View style={{ position: 'absolute', left: 24, right: 24, bottom: ins.bottom + 20 }}>
          <Btn label="Continue" color={C.orange} dark="#C46F00" onPress={onContinue} />
        </View>
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top + 40, paddingHorizontal: 24 }}>
      <Confetti />
      <View style={{ alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-end' }}>
          {[0, 1, 2].map((k) => (
            <Pop key={k} delay={200 + k * 220} style={{ marginBottom: k === 1 ? 14 : 0 }}>
              <Star size={k === 1 ? 72 : 56} color={k < stars ? C.gold : '#2A3354'} />
            </Pop>
          ))}
        </View>
        <FadeUp delay={150}>
          <Text style={[T.h1, { color: C.gold, textAlign: 'center', marginTop: 18, fontSize: 32, lineHeight: 42 }]}>{head}</Text>
          <Text style={[T.dim, { textAlign: 'center', marginTop: 4, fontSize: 16 }]}>{title}</Text>
        </FadeUp>
      </View>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 34 }}>
        <Tile color={C.gold} label="Total XP" delay={400}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Bolt size={22} />
            <CountUp to={xp} style={tileNum} delay={500} />
          </View>
        </Tile>
        <Tile color={C.green} label="Accuracy" delay={550}>
          <CountUp to={Math.round(acc * 100)} style={tileNum} delay={650} />
          <Text style={[tileNum, { fontSize: 18 }]}>%</Text>
        </Tile>
        <Tile color={ratingDelta >= 0 ? C.blue : C.red} label="Rating" delay={700}>
          <Text style={tileNum}>
            {ratingDelta >= 0 ? '+' : ''}
            {ratingDelta.toFixed(0)}
          </Text>
        </Tile>
      </View>
      {rankUp && (
        <Pop delay={1000} style={{ marginTop: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.card, borderRadius: 20, padding: 14, borderWidth: 2, borderColor: RANKS[rk].color }}>
            <RankBadge color={RANKS[rk].color} level={rk} size={52} />
            <View style={{ flex: 1 }}>
              <Text style={[T.label, { color: RANKS[rk].color }]}>New rank</Text>
              <Text style={T.h2}>{RANKS[rk].name}</Text>
            </View>
          </View>
        </Pop>
      )}
      <View style={{ position: 'absolute', left: 24, right: 24, bottom: ins.bottom + 20 }}>
        <Btn label="Continue" onPress={() => (streakUp ? setPhase('streak') : onContinue())} />
      </View>
    </View>
  );
}

const tileNum = { color: C.txt, fontFamily: F.black, fontSize: 24 } as const;

function Tile({ color, label, children, delay }: { color: string; label: string; children: React.ReactNode; delay: number }) {
  return (
    <FadeUp delay={delay} style={{ flex: 1 }}>
      <View style={{ borderRadius: 18, borderWidth: 2, borderColor: color, backgroundColor: color, overflow: 'hidden' }}>
        <Text style={{ color: '#0B1020', fontFamily: F.black, fontSize: 12, textAlign: 'center', paddingVertical: 4, letterSpacing: 0.8, textTransform: 'uppercase' }}>{label}</Text>
        <View style={{ backgroundColor: C.bg, borderRadius: 16, paddingVertical: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline' }}>{children}</View>
      </View>
    </FadeUp>
  );
}
