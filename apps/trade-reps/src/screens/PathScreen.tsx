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

export default function PathScreen({ onStart, onChest, onGuide, header, footer, pro = true }: { onStart: (l: Lesson, u: Unit) => void; onChest: (u: Unit) => void; onGuide: (u: Unit) => void; header?: React.ReactNode; footer?: React.ReactNode; pro?: boolean }) {
  const { s } = useStore();
  const nextId = nextLessonId(s.done);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 40 }}>
      {header}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 24, marginBottom: 10 }}>
        <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 17 }}>Your path</Text>
        <Text style={{ color: C.faint, fontFamily: F.med, fontSize: 13 }}>{UNITS.length} units</Text>
      </View>
      <View style={{ marginHorizontal: 24, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, overflow: 'hidden' }}>
        {UNITS.map((u, ui) => {
          const doneN = u.lessons.filter((l) => s.done[l.id] !== undefined).length;
          const unitDone = doneN === u.lessons.length;
          const active = u.lessons.some((l) => l.id === nextId);
          const st = unitDone ? 'done' : active ? 'now' : 'lock';
          const claimable = unitDone && !s.chests[u.id];
          const isOpen = open === u.id;
          return (
            <View key={u.id} style={{ borderTopWidth: ui ? 1 : 0, borderColor: C.line }}>
              <Pressable onPress={() => { haptic('tap'); setOpen(isOpen ? null : u.id); }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
                  <View
                    style={{
                      width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: st === 'done' ? C.green : st === 'now' ? C.accentSoft : C.bg,
                      borderWidth: st === 'done' ? 0 : st === 'now' ? 1.5 : 1, borderColor: st === 'now' ? C.accent : C.line,
                    }}
                  >
                    {st === 'done' ? <Check size={15} color="#fff" /> : st === 'now' ? <Text style={{ color: C.accent, fontFamily: F.bold, fontSize: 13 }}>{u.n}</Text> : <Lock size={13} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: st === 'lock' ? C.dim : C.txt, fontFamily: F.bold, fontSize: 15 }}>{u.title}</Text>
                    <Text style={{ color: st === 'lock' ? C.faint : C.dim, fontFamily: F.reg, fontSize: 12.5 }}>{u.sub}</Text>
                  </View>
                  <Text style={{ color: st === 'now' ? C.accent : C.faint, fontFamily: F.med, fontSize: 12 }}>{doneN}/{u.lessons.length}</Text>
                </View>
              </Pressable>
              {isOpen ? (
                <View style={{ paddingLeft: 56, paddingRight: 14, paddingBottom: 10 }}>
                  {u.lessons.map((l) => {
                    const ls = s.done[l.id] !== undefined ? 'done' : l.id === nextId ? 'now' : 'lock';
                    return (
                      <Pressable key={l.id} disabled={ls === 'lock'} onPress={() => { haptic('tap'); onStart(l, u); }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9, gap: 10 }}>
                          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: ls === 'done' ? C.green : ls === 'now' ? C.accent : C.line }} />
                          <Text style={{ flex: 1, color: ls === 'lock' ? C.faint : C.txt, fontFamily: ls === 'now' ? F.bold : F.med, fontSize: 14 }}>{l.title}</Text>
                          <Text style={{ color: ls === 'now' ? C.accent : C.faint, fontFamily: F.med, fontSize: 12 }}>
                            {ls === 'done' ? (s.done[l.id] === -1 ? 'Skipped' : `${Math.round(s.done[l.id] * 100)}%`) : ls === 'now' ? 'Start ›' : ''}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                  <Pressable onPress={() => { haptic('tap'); onGuide(u); }}>
                    <Text style={{ color: C.dim, fontFamily: F.med, fontSize: 13, paddingVertical: 8 }}>Read the 2-minute unit guide ›</Text>
                  </Pressable>
                  {claimable ? <Btn label="Claim unit reward · 25 gems" small color={C.gold} textColor="#fff" onPress={() => onChest(u)} style={{ marginTop: 4 }} /> : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      {footer}
    </ScrollView>
  );
}
