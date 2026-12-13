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
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#1F232B" strokeWidth={4} fill="none" />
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

export default function PathScreen({ onStart, onChest, onGuide, header, pro = true }: { onStart: (l: Lesson, u: Unit) => void; onChest: (u: Unit) => void; onGuide: (u: Unit) => void; header?: React.ReactNode; pro?: boolean }) {
  const { s } = useStore();
  const nextId = nextLessonId(s.done);
  const activeUnit = UNITS.find((x) => x.lessons.some((l) => l.id === nextId))?.id;
  const [open, setOpen] = useState<Record<string, boolean>>(() => (activeUnit ? { [activeUnit]: true } : {}));
  const scroll = useRef<any>(null);
  const unitY = useRef<Record<string, number>>({});

  useEffect(() => {
    const u = UNITS.find((x) => x.lessons.some((l) => l.id === nextId));
    const t = setTimeout(() => {
      if (u && unitY.current[u.id] > 300) scroll.current?.scrollTo({ y: unitY.current[u.id] - 12, animated: true });
    }, 300);
    return () => clearTimeout(t);
  }, []);

  return (
    <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 120, paddingTop: 12 }}>
      {header}
      {UNITS.map((u) => {
        const doneN = u.lessons.filter((l) => s.done[l.id] !== undefined).length;
        const unitDone = doneN === u.lessons.length;
        const active = u.lessons.some((l) => l.id === nextId);
        const claimable = unitDone && !s.chests[u.id];
        const isOpen = !!open[u.id];
        const locked = !pro && u.n > 1;
        return (
          <View key={u.id} style={{ marginHorizontal: 16, marginBottom: isOpen ? 22 : 10 }} onLayout={(e) => (unitY.current[u.id] = e.nativeEvent.layout.y)}>
            <Pressable onPress={() => { haptic('tap'); setOpen({ ...open, [u.id]: !isOpen }); }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18, backgroundColor: isOpen ? 'transparent' : C.card, borderWidth: 1, borderColor: isOpen ? 'transparent' : active ? u.color : C.line, marginBottom: isOpen ? 4 : 0, marginHorizontal: isOpen ? -14 : 0 }}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[T.label, { color: active || unitDone ? u.color : C.faint }]}>Unit {u.n} · {u.lessons.length} lessons</Text>
                    {locked ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#2A2210', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
                        <Lock size={10} color={C.gold} />
                        <Text style={{ color: C.gold, fontFamily: F.black, fontSize: 10 }}>PRO</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={{ color: active || unitDone ? C.txt : C.dim, fontFamily: F.black, fontSize: isOpen ? 22 : 18, lineHeight: isOpen ? 29 : 24, letterSpacing: -0.4, marginTop: 2 }}>{u.title}</Text>
                  <Text style={T.dim}>{u.sub}</Text>
                </View>
                <Ring value={doneN / u.lessons.length} color={u.color} label={`${doneN}/${u.lessons.length}`} />
                <Text style={{ color: C.faint, fontSize: 18, transform: [{ rotate: isOpen ? '90deg' : '0deg' }] }}>›</Text>
              </View>
            </Pressable>
            {isOpen ? (
            <View style={{ marginTop: 8 }}>
            <Pressable onPress={() => { haptic('tap'); onGuide(u); }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.bg2, borderWidth: 1, borderColor: C.line, marginBottom: 8 }}>
                <Book size={18} color={u.color} />
                <Text style={{ color: C.dim, fontFamily: F.med, fontSize: 14, flex: 1 }}>Unit guide: the key ideas in 2 minutes</Text>
                <Text style={{ color: u.color, fontFamily: F.bold, fontSize: 14 }}>Read</Text>
              </View>
            </Pressable>

            {u.lessons.map((l) => {
              const st = s.done[l.id] !== undefined ? 'done' : l.id === nextId ? 'now' : 'lock';
              return (
                <View key={l.id} style={{ flexDirection: 'row', gap: 12 }}>
                  <View style={{ width: 34, alignItems: 'center' }}>
                    <View style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', marginTop: st === 'now' ? 18 : 10 }}>
                      {st === 'now' && <Pulse color={u.color} />}
                      <View
                        style={{
                          width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
                          backgroundColor: st === 'lock' ? C.bg2 : u.color,
                          borderWidth: st === 'lock' ? 1 : 0, borderColor: C.line,
                        }}
                      >
                        {st === 'done' ? <Check size={16} color="#0A0B0E" /> : st === 'now' ? <Play size={13} color="#0A0B0E" /> : <Lock size={14} />}
                      </View>
                    </View>
                    <View style={{ flex: 1, width: 2, backgroundColor: st === 'done' ? u.color : C.line, opacity: st === 'done' ? 0.5 : 1, marginTop: 2 }} />
                  </View>
                  <Pressable disabled={st === 'lock'} onPress={() => { haptic('tap'); onStart(l, u); }} style={({ pressed }) => ({ flex: 1, paddingVertical: 4, opacity: pressed ? 0.85 : 1 })}>
                    {st === 'now' ? (
                      <View style={{ backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: u.color, padding: 14, marginVertical: 4 }}>
                        <Text style={[T.label, { color: u.color }]}>Up next</Text>
                        <Text style={{ color: C.txt, fontFamily: F.head, fontSize: 18, marginTop: 4 }}>{l.title}</Text>
                        <Text style={[T.dim, { marginTop: 2 }]}>{l.make.length} questions · up to 20 XP for right answers</Text>
                        <Btn label="Start lesson" color={u.color} textColor="#0A0B0E" small onPress={() => onStart(l, u)} style={{ marginTop: 12 }} />
                      </View>
                    ) : (
                      <View style={{ paddingVertical: 10, flexDirection: 'row', alignItems: 'center' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: st === 'lock' ? C.faint : C.txt, fontFamily: F.bold, fontSize: 16 }}>{l.title}</Text>
                          <Text style={[T.dim, { fontSize: 13, color: st === 'lock' ? '#3F444E' : C.dim }]}>
                            {st === 'lock' ? `${l.make.length} questions` : s.done[l.id] === -1 ? 'Skipped by level · tap to practice' : `Best ${Math.round(s.done[l.id] * 100)}% · tap to review`}
                          </Text>
                        </View>
                        {st === 'done' && <Text style={{ color: C.faint, fontSize: 22 }}>›</Text>}
                      </View>
                    )}
                  </Pressable>
                </View>
              );
            })}
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ width: 34, alignItems: 'center', paddingTop: 10 }}>
                <Chest size={28} open={!!s.chests[u.id]} color={unitDone ? C.gold : '#3F444E'} />
              </View>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: unitDone ? C.txt : C.faint, fontFamily: F.bold, fontSize: 15 }}>Unit reward</Text>
                  <Text style={[T.dim, { fontSize: 13 }]}>{s.chests[u.id] ? 'Claimed · 25 gems' : '25 gems when the unit is done'}</Text>
                </View>
                {claimable && <Btn label="Claim" small color={C.gold} textColor="#1A1406" onPress={() => onChest(u)} style={{ width: 96 }} />}
              </View>
            </View>
            </View>
            ) : null}
          </View>
        );
      })}
      <View style={{ alignItems: 'center', marginTop: 4, gap: 8, paddingHorizontal: 40 }}>
        <Trophy size={40} color={UNITS.every((u) => u.lessons.every((l) => s.done[l.id] !== undefined)) ? C.gold : '#3F444E'} />
        <Text style={[T.dim, { textAlign: 'center' }]}>Finish all 5 units to earn the course trophy. New units are added over time.</Text>
      </View>
    </ScrollView>
  );
}
