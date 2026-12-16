import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { C, F } from '../theme';
import { UNITS, Unit, Lesson } from '../content/course';
import { nextLessonId, useStore } from '../store';
import { Btn, T, haptic } from '../components/ui';
import { Check, Chest, Lock, Play, Trophy, Book } from '../components/icons';

function Ring({ value, color, size = 46, label }: { value: number; color: string; size?: number; label: string }) {
  const r = (size - 6) / 2;
  const circ = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#E8EAEE" strokeWidth={4} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={`${circ * value} ${circ}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

function Pulse({ color }: { color: string }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: 'absolute', width: 30, height: 30, borderRadius: 15, backgroundColor: color, opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 2] }) }] }}
    />
  );
}

const UNIT_TONES = [['#5B61E6', '#4A50D4'], ['#5B61E6', '#4A50D4'], ['#14163A', '#262A5C'], ['#7C83FF', '#5B61E6'], ['#9AA0FF', '#5B61E6'], ['#4A50D4', '#2E338F'], ['#262A5C', '#14163A'], ['#5B61E6', '#3A40B8']];

export default function PathScreen({ onStart, onChest, onGuide, header, footer, pro = true }: { onStart: (l: Lesson, u: Unit) => void; onChest: (u: Unit) => void; onGuide: (u: Unit) => void; header?: React.ReactNode; footer?: React.ReactNode; pro?: boolean }) {
  const { s } = useStore();
  const nextId = nextLessonId(s.done);
  const cur = UNITS.find((u) => u.lessons.some((l) => l.id === nextId)) || UNITS[0];
  const [sel, setSel] = useState<string>(cur.id);
  const u = UNITS.find((x) => x.id === sel) || cur;
  const claimable = u.lessons.every((l) => s.done[l.id] !== undefined) && !s.chests[u.id];
  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 40 }}>
      {header}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginHorizontal: 20, marginBottom: 12 }}>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 22, letterSpacing: -0.6 }}>Your course</Text>
        <Text style={{ color: C.faint, fontFamily: F.med, fontSize: 13 }}>Swipe · {UNITS.length} units</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }} snapToInterval={162} decelerationRate="fast">
        {UNITS.map((x, i) => {
          const doneN = x.lessons.filter((l) => s.done[l.id] !== undefined).length;
          const on = x.id === sel;
          const locked = UNITS.indexOf(x) > UNITS.indexOf(cur) && doneN === 0;
          const tone = UNIT_TONES[i % UNIT_TONES.length];
          return (
            <Pressable key={x.id} onPress={() => { haptic('tap'); setSel(x.id); }} accessibilityLabel={`Unit ${x.n}: ${x.title}`}>
              <LinearGradient colors={tone as [string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={{ width: 150, height: 196, borderRadius: 24, padding: 14, justifyContent: 'space-between', opacity: locked && !on ? 0.55 : 1, borderWidth: on ? 3 : 0, borderColor: '#C9CCFF' }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Text style={{ color: 'rgba(255,255,255,0.95)', fontFamily: F.black, fontSize: 46, letterSpacing: -2, lineHeight: 50 }}>{String(x.n).padStart(2, '0')}</Text>
                  {doneN === x.lessons.length ? <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Check size={13} color={C.green} /></View> : locked ? <Lock size={14} color="#fff" /> : null}
                </View>
                <View style={{ gap: 8 }}>
                  <Text style={{ color: '#fff', fontFamily: F.bold, fontSize: 16, lineHeight: 20 }}>{x.title}</Text>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)' }}>
                    <View style={{ height: 4, borderRadius: 2, backgroundColor: '#fff', width: `${(doneN / x.lessons.length) * 100}%` }} />
                  </View>
                  <Text style={{ color: 'rgba(255,255,255,0.75)', fontFamily: F.med, fontSize: 11.5 }}>{doneN} of {x.lessons.length} lessons</Text>
                </View>
              </LinearGradient>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ marginHorizontal: 20, marginTop: 18, backgroundColor: C.card, borderRadius: 24, padding: 18 }}>
        <Text style={{ color: C.orange2, fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.8 }}>UNIT {u.n}</Text>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 20, letterSpacing: -0.5, marginTop: 2 }}>{u.title}</Text>
        <Text style={{ color: C.dim, fontFamily: F.reg, fontSize: 13.5, marginTop: 2, marginBottom: 12 }}>{u.sub}</Text>
        {u.lessons.map((l, i) => {
          const ls = s.done[l.id] !== undefined ? 'done' : l.id === nextId ? 'now' : 'lock';
          const lastRow = i === u.lessons.length - 1;
          return (
            <Pressable key={l.id} disabled={ls === 'lock'} onPress={() => { haptic('tap'); onStart(l, u); }}>
              <View style={{ flexDirection: 'row', gap: 14 }}>
                <View style={{ alignItems: 'center', width: 34 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: ls === 'done' ? C.cobalt : ls === 'now' ? C.orange2 : C.cardHi }}>
                    {ls === 'done' ? <Check size={15} color="#fff" /> : ls === 'now' ? <Text style={{ color: '#fff', fontFamily: F.black, fontSize: 13 }}>▶</Text> : <Lock size={13} />}
                  </View>
                  {!lastRow ? <View style={{ width: 2, flex: 1, minHeight: 18, backgroundColor: ls === 'done' ? C.cobalt : C.line }} /> : null}
                </View>
                <View style={{ flex: 1, paddingTop: 6, paddingBottom: lastRow ? 0 : 18 }}>
                  <Text style={{ color: ls === 'lock' ? C.faint : C.txt, fontFamily: F.bold, fontSize: 15.5 }}>{l.title}</Text>
                  <Text style={{ color: ls === 'now' ? C.orange2 : C.faint, fontFamily: F.med, fontSize: 12.5, marginTop: 2 }}>
                    {ls === 'done' ? (s.done[l.id] === -1 ? 'Skipped' : `Done · ${Math.round(s.done[l.id] * 100)}%`) : ls === 'now' ? 'Up next · tap to start' : `Lesson ${i + 1}`}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        })}
        <Pressable onPress={() => { haptic('tap'); onGuide(u); }}>
          <Text style={{ color: C.cobalt, fontFamily: F.bold, fontSize: 13.5, paddingTop: 14 }}>Read the 2-minute unit guide →</Text>
        </Pressable>
        {claimable ? <Btn label="Claim unit reward · 25 gems" small color={C.orange2} textColor="#fff" onPress={() => onChest(u)} style={{ marginTop: 10 }} /> : null}
      </View>
      {footer}
    </ScrollView>
  );
}
