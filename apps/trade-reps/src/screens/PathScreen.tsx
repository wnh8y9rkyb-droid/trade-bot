import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { C, F } from '../theme';
import { UNITS, Unit, Lesson } from '../content/course';
import { nextLessonId, useStore } from '../store';
import { Btn, T, haptic, Pop } from '../components/ui';
import { Check, Chest, Lock, Star, Trophy, Book } from '../components/icons';

const OFFSETS = [0, 52, 78, 52, 0, -52, -78, -52];

export default function PathScreen({ onStart, onChest, onGuide, header }: { onStart: (l: Lesson, u: Unit) => void; onChest: (u: Unit) => void; onGuide: (u: Unit) => void; header?: React.ReactNode }) {
  const { s } = useStore();
  const nextId = nextLessonId(s.done);
  const [open, setOpen] = useState<string | null>(null);
  const scroll = useRef<any>(null);
  const nodeY = useRef<Record<string, number>>({});

  useEffect(() => {
    const t = setTimeout(() => {
      if (nextId && nodeY.current[nextId] !== undefined) scroll.current?.scrollTo({ y: Math.max(0, nodeY.current[nextId] - 220), animated: true });
    }, 300);
    return () => clearTimeout(t);
  }, []);

  let k = 0;
  return (
    <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 140, paddingTop: 8 }}>
      {header}
      {UNITS.map((u) => {
        const unitDone = u.lessons.every((l) => s.done[l.id] !== undefined);
        const unitStarted = u.lessons.some((l) => s.done[l.id] !== undefined) || u.lessons.some((l) => l.id === nextId);
        return (
          <View key={u.id} style={{ marginBottom: 18 }}>
            <Pressable onPress={() => { haptic('tap'); onGuide(u); }} style={{ marginHorizontal: 16, marginBottom: 26 }}>
              <View style={{ backgroundColor: u.dark, borderRadius: 20, paddingBottom: 5 }}>
                <LinearGradient colors={[u.color, u.dark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', opacity: unitStarted ? 1 : 0.55 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: 'rgba(255,255,255,0.8)', fontFamily: F.black, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase' }}>Unit {u.n}</Text>
                    <Text style={{ color: '#fff', fontFamily: F.black, fontSize: 21, marginTop: 2 }}>{u.title}</Text>
                    <Text style={{ color: 'rgba(255,255,255,0.85)', fontFamily: F.reg, fontSize: 14 }}>{u.sub}</Text>
                  </View>
                  <View style={{ alignItems: 'center', gap: 2 }}>
                    <View style={{ width: 46, height: 46, borderRadius: 14, borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' }}>
                      {unitDone ? <Check size={26} /> : <Book size={24} />}
                    </View>
                    <Text style={{ color: 'rgba(255,255,255,0.85)', fontFamily: F.black, fontSize: 10, letterSpacing: 0.5 }}>GUIDE</Text>
                  </View>
                </LinearGradient>
              </View>
            </Pressable>
            {u.lessons.map((l) => {
              const off = OFFSETS[k++ % OFFSETS.length];
              const st = s.done[l.id] !== undefined ? 'done' : l.id === nextId ? 'now' : 'lock';
              return (
                <View key={l.id} style={{ alignItems: 'center', marginBottom: 22, marginTop: st === 'now' ? 48 : 0, zIndex: open === l.id ? 10 : 1 }} onLayout={(e) => (nodeY.current[l.id] = e.nativeEvent.layout.y)}>
                  <View style={{ transform: [{ translateX: off }] }}>
                    <Node unit={u} state={st} tested={s.done[l.id] === -1} onPress={() => { haptic('tap'); setOpen(open === l.id ? null : l.id); }} />
                  </View>
                  {open === l.id && (
                    <Pop style={{ width: '86%', marginTop: 14 }}>
                      <View style={{ backgroundColor: st === 'lock' ? C.card : u.color, borderRadius: 18, padding: 16, borderWidth: st === 'lock' ? 2 : 0, borderColor: C.line }}>
                        <Text style={{ color: st === 'lock' ? C.dim : '#fff', fontFamily: F.black, fontSize: 18 }}>{l.title}</Text>
                        <Text style={{ color: st === 'lock' ? C.faint : 'rgba(255,255,255,0.9)', fontFamily: F.reg, fontSize: 14, marginTop: 2, marginBottom: 12 }}>
                          {st === 'lock' ? 'Finish the lessons above to unlock this.' : st === 'done' ? (s.done[l.id] === -1 ? 'You tested out of this. Practice it anyway for XP.' : `Best accuracy ${Math.round(s.done[l.id] * 100)}% · practice again`) : `${l.make.length} questions · earn up to 20 XP for right answers`}
                        </Text>
                        {st !== 'lock' && (
                          <Btn label={st === 'done' ? 'Practice again' : 'Start lesson'} color="#fff" dark="rgba(0,0,0,0.25)" textColor={u.dark} onPress={() => { setOpen(null); onStart(l, u); }} />
                        )}
                      </View>
                    </Pop>
                  )}
                </View>
              );
            })}
            <View style={{ alignItems: 'center', marginTop: 4 }}>
              <View style={{ transform: [{ translateX: OFFSETS[k++ % OFFSETS.length] }] }}>
                <Pressable disabled={!unitDone || s.chests[u.id]} onPress={() => onChest(u)}>
                  <ChestNode ready={unitDone && !s.chests[u.id]} opened={!!s.chests[u.id]} />
                </Pressable>
              </View>
            </View>
          </View>
        );
      })}
      <View style={{ alignItems: 'center', marginTop: 10, gap: 8 }}>
        <Trophy size={64} color={UNITS.every((u) => u.lessons.every((l) => s.done[l.id] !== undefined)) ? C.gold : '#2A3354'} />
        <Text style={[T.dim, { textAlign: 'center', paddingHorizontal: 40 }]}>Finish all 5 units to earn the course trophy. New units are added over time.</Text>
      </View>
    </ScrollView>
  );
}

function Node({ unit, state, tested, onPress }: { unit: Unit; state: 'done' | 'now' | 'lock'; tested: boolean; onPress: () => void }) {
  const bounce = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (state !== 'now') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(bounce, { toValue: 0, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [state]);
  const size = 74;
  const face = state === 'lock' ? '#2A3354' : state === 'done' ? (tested ? unit.color : C.gold) : unit.color;
  const side = state === 'lock' ? '#1C2442' : state === 'done' ? (tested ? unit.dark : C.goldDark) : unit.dark;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => Animated.timing(press, { toValue: 1, duration: 60, useNativeDriver: true }).start()}
      onPressOut={() => Animated.timing(press, { toValue: 0, duration: 90, useNativeDriver: true }).start()}
      style={{ alignItems: 'center' }}
    >
      {state === 'now' && (
        <Animated.View style={{ position: 'absolute', top: -50, left: (size - 120) / 2, width: 120, alignItems: 'center', zIndex: 3, transform: [{ translateY: bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }] }}>
          <View style={{ backgroundColor: C.card, borderWidth: 2, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 7 }}>
            <Text numberOfLines={1} style={{ color: unit.color, fontFamily: F.black, fontSize: 15, letterSpacing: 1 }}>START</Text>
          </View>
          <View style={{ alignSelf: 'center', width: 12, height: 12, backgroundColor: C.card, borderRightWidth: 2, borderBottomWidth: 2, borderColor: C.line, transform: [{ rotate: '45deg' }], marginTop: -7 }} />
        </Animated.View>
      )}
      {state === 'now' && <View style={{ position: 'absolute', top: -9, width: size + 18, height: size + 18, borderRadius: (size + 18) / 2, borderWidth: 5, borderColor: unit.color, opacity: 0.35 }} />}
      <View>
        <View style={{ width: size, height: size * 0.88 + 8 }}>
          <View style={{ position: 'absolute', top: 8, width: size, height: size * 0.88, borderRadius: size / 2, backgroundColor: side }} />
          <Animated.View style={{ width: size, height: size * 0.88, borderRadius: size / 2, backgroundColor: face, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: press.interpolate({ inputRange: [0, 1], outputRange: [0, 7] }) }] }}>
            <View style={{ position: 'absolute', top: 8, left: 16, width: 18, height: 8, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.3)' }} />
            {state === 'lock' ? <Lock size={30} /> : state === 'done' ? <Check size={36} /> : <Star size={34} />}
          </Animated.View>
        </View>
      </View>
    </Pressable>
  );
}

function ChestNode({ ready, opened }: { ready: boolean; opened: boolean }) {
  const wob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ready) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wob, { toValue: 1, duration: 120, useNativeDriver: true }),
        Animated.timing(wob, { toValue: -1, duration: 160, useNativeDriver: true }),
        Animated.timing(wob, { toValue: 0, duration: 120, useNativeDriver: true }),
        Animated.delay(1400),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [ready]);
  return (
    <Animated.View style={{ opacity: ready || opened ? 1 : 0.4, transform: [{ rotate: wob.interpolate({ inputRange: [-1, 1], outputRange: ['-10deg', '10deg'] }) }] }}>
      <Chest size={78} open={opened} />
    </Animated.View>
  );
}
