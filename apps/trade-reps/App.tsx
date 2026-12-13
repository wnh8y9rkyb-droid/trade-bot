import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Platform, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts, Nunito_600SemiBold, Nunito_800ExtraBold, Nunito_900Black } from '@expo-google-fonts/nunito';
import { C, F } from './src/theme';
import { StoreProvider, useStore, today } from './src/store';
import { Lesson, Unit, GymItem, GYM_GEN, Tip, UNITS, ALL_LESSONS } from './src/content/course';
import { TipCard } from './src/components/TipCard';
import { ScrollView } from 'react-native';
import { Puzzle, setSeed, hash, genSizing, genEV, genOverfit, genBug, genReplay } from './src/content/puzzles';
import WelcomeScreen from './src/screens/WelcomeScreen';
import PathScreen from './src/screens/PathScreen';
import LessonScreen, { LessonResult } from './src/screens/LessonScreen';
import ResultScreen from './src/screens/ResultScreen';
import { DailyTab, GymTab, ProfileTab } from './src/screens/Tabs';
import { Book, Calendar, Dumbbell, Flame, Gem, Bolt, Shield, Chest } from './src/components/icons';
import { Bar, Btn, Pop, T, haptic } from './src/components/ui';
import Confetti from './src/components/Confetti';

type Tab = 'learn' | 'daily' | 'gym' | 'me';
type Session = { id: number; kind: 'lesson' | 'daily' | 'gym'; title: string; puzzles: Puzzle[]; accent: string; lessonId?: string; repeat?: boolean; tip?: Tip };
type Route =
  | { name: 'tabs' }
  | { name: 'session'; s: Session }
  | { name: 'result'; s: Session; r: LessonResult; xp: number; streakUp: boolean }
  | { name: 'chest'; unit: Unit; gems: number }
  | { name: 'guide'; unit: Unit };

function Main() {
  const { s, ready, setLevel, finishLesson, finishDaily, openChest, reset } = useStore();
  const [tab, setTab] = useState<Tab>('learn');
  const [route, setRoute] = useState<Route>({ name: 'tabs' });
  const ins = useSafeAreaInsets();

  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  if (!s.level) return <WelcomeScreen onPick={(l) => { setLevel(l); setTab('learn'); }} />;

  if (route.name === 'session') {
    const ses = route.s;
    return (
      <LessonScreen
        key={ses.id}
        title={ses.title}
        puzzles={ses.puzzles}
        accent={ses.accent}
        tip={ses.tip}
        onExit={() => setRoute({ name: 'tabs' })}
        onDone={(r) => {
          // XP is earned only for right answers: max XP x share correct
          const acc = r.total ? r.correct / r.total : 0;
          const max = ses.kind === 'daily' ? 30 : ses.kind === 'gym' ? 15 : ses.repeat ? 10 : 20;
          const xp = Math.round(max * acc);
          let streakUp = false;
          if (ses.kind === 'daily') streakUp = finishDaily(r.correct, r.total, xp).streakUp;
          else streakUp = finishLesson(ses.kind === 'lesson' ? ses.lessonId! : 'gym', acc, xp).streakUp;
          setRoute({ name: 'result', s: ses, r, xp, streakUp });
        }}
      />
    );
  }
  if (route.name === 'result')
    return (
      <ResultScreen
        xp={route.xp}
        correct={route.r.correct}
        total={route.r.total}
        ratingDelta={route.r.ratingDelta}
        streakUp={route.streakUp}
        title={route.s.title}
        onContinue={() => setRoute({ name: 'tabs' })}
      />
    );
  if (route.name === 'guide') return <GuideScreen unit={route.unit} onClose={() => setRoute({ name: 'tabs' })} />;
  if (route.name === 'chest') return <ChestScreen unit={route.unit} gems={route.gems} onDone={() => setRoute({ name: 'tabs' })} />;

  const startLesson = (l: Lesson, u: Unit) => {
    setSeed(null);
    const repeat = s.done[l.id] !== undefined;
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'lesson', title: l.title, puzzles: l.make.map((f) => f()), accent: u.color, lessonId: l.id, repeat, tip: l.tip } });
  };
  const startDaily = () => {
    setSeed(hash('daily-' + today()));
    const ps = [genSizing(), genEV(), genOverfit(), genBug(), genReplay()];
    setSeed(null);
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'daily', title: 'Daily 5', puzzles: ps, accent: '#7C5CFF' } });
  };
  const startGym = (g: GymItem) => {
    setSeed(null);
    const n = g.k === 'replay' ? 2 : 5;
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'gym', title: g.name, puzzles: Array.from({ length: n }).map(() => GYM_GEN[g.k]()), accent: C.blue } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
      <TopBar />
      <View style={{ flex: 1 }}>
        {tab === 'learn' && <PathScreen header={<LearnHeader />} onGuide={(u) => setRoute({ name: 'guide', unit: u })} onStart={startLesson} onChest={(u) => setRoute({ name: 'chest', unit: u, gems: openChest(u.id) })} />}
        {tab === 'daily' && <DailyTab onStart={startDaily} />}
        {tab === 'gym' && <GymTab onStart={startGym} />}
        {tab === 'me' && (
          <ProfileTab
            onChangeLevel={() => setLevel(null)}
            onReset={() => {
              if (Platform.OS === 'web') reset();
              else Alert.alert('Reset progress?', 'This clears your XP, streak, rating and lessons on this phone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: reset }]);
            }}
          />
        )}
      </View>
      <TabBar tab={tab} setTab={setTab} bottom={ins.bottom} />
    </View>
  );
}

function LearnHeader() {
  const { s } = useStore();
  const done = ALL_LESSONS.filter((l) => s.done[l.id] !== undefined).length;
  const xpToday = s.xpByDay[today()] || 0;
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 16, marginBottom: 16 }}>
      <View style={{ flex: 1, backgroundColor: C.card, borderRadius: 16, borderWidth: 2, borderColor: C.line, padding: 12 }}>
        <Text style={T.label}>Course</Text>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 17, marginVertical: 4 }}>{done}/{ALL_LESSONS.length} lessons</Text>
        <Bar value={done / ALL_LESSONS.length} height={10} />
      </View>
      <View style={{ flex: 1, backgroundColor: C.card, borderRadius: 16, borderWidth: 2, borderColor: C.line, padding: 12 }}>
        <Text style={T.label}>Daily goal</Text>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 17, marginVertical: 4 }}>{Math.min(50, xpToday)}/50 XP</Text>
        <Bar value={Math.min(1, xpToday / 50)} height={10} color={C.gold} />
      </View>
    </View>
  );
}

function GuideScreen({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 2, borderColor: C.line }}>
        <Text style={[T.label, { color: unit.color }]}>Unit {unit.n} guidebook</Text>
        <Pressable onPress={onClose} hitSlop={12}>
          <Text style={{ color: C.blue, fontFamily: F.black, fontSize: 15 }}>DONE</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: ins.bottom + 40, gap: 14 }}>
        <Text style={T.h1}>{unit.title}</Text>
        <Text style={[T.dim, { fontSize: 15, marginTop: -8 }]}>{unit.sub}. Read this any time, before or after the lessons.</Text>
        {unit.lessons.map((l, i) => l.tip && (
          <View key={l.id} style={{ gap: 6 }}>
            <Text style={[T.label, { color: C.faint }]}>Lesson {i + 1} · {l.title}</Text>
            <TipCard tip={l.tip} accent={unit.color} animate={false} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: C.green, alignItems: 'center', justifyContent: 'flex-end', flexDirection: 'row', gap: size * 0.07, paddingHorizontal: size * 0.2, paddingBottom: size * 0.22, borderBottomWidth: 3, borderColor: C.greenDark }}>
      {[0.3, 0.45, 0.38, 0.6].map((h, i) => (
        <View key={i} style={{ width: size * 0.1, height: size * h, borderRadius: 2, backgroundColor: '#fff', opacity: i === 2 ? 0.6 : 1 }} />
      ))}
    </View>
  );
}

function TopBar() {
  const { s } = useStore();
  const lvl = s.level === 'beginner' ? 'Beginner' : s.level === 'intermediate' ? 'Intermediate' : 'Advanced';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 10, borderBottomWidth: 2, borderColor: C.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <LogoMark size={30} />
        <View>
          <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 16, lineHeight: 20 }}>Trade Reps</Text>
          <Text style={{ color: C.faint, fontFamily: F.bold, fontSize: 11, lineHeight: 14 }}>{lvl}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Chip icon={<Flame size={22} dim={!s.streak} />} v={s.streak} color={s.streak ? C.orange : C.faint} />
        <Chip icon={<Gem size={20} />} v={s.gems} color={C.blue} />
        <Chip icon={<Bolt size={20} />} v={s.xp} color={C.gold} />
      </View>
    </View>
  );
}
function Chip({ icon, v, color }: { icon: React.ReactNode; v: number; color: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {icon}
      <Text style={{ color, fontFamily: F.black, fontSize: 16 }}>{v}</Text>
    </View>
  );
}

function TabBar({ tab, setTab, bottom }: { tab: Tab; setTab: (t: Tab) => void; bottom: number }) {
  const items: { k: Tab; l: string; icon: (c: string) => React.ReactNode }[] = [
    { k: 'learn', l: 'Learn', icon: (c) => <Book size={26} color={c} /> },
    { k: 'daily', l: 'Daily', icon: (c) => <Calendar size={26} color={c} /> },
    { k: 'gym', l: 'Gym', icon: (c) => <Dumbbell size={26} color={c} /> },
    { k: 'me', l: 'Rank', icon: (c) => <Shield size={26} color={c} /> },
  ];
  return (
    <View style={{ flexDirection: 'row', borderTopWidth: 2, borderColor: C.line, backgroundColor: C.bg, paddingBottom: bottom + 6, paddingTop: 8, paddingHorizontal: 10 }}>
      {items.map((it) => {
        const on = tab === it.k;
        return (
          <Pressable key={it.k} style={{ flex: 1, alignItems: 'center' }} onPress={() => { haptic('tap'); setTab(it.k); }}>
            <View style={{ alignItems: 'center', paddingVertical: 6, paddingHorizontal: 16, borderRadius: 14, borderWidth: 2, borderColor: on ? C.blue : 'transparent', backgroundColor: on ? C.blueSoft : 'transparent' }}>
              {it.icon(on ? C.blue : C.faint)}
            </View>
            <Text style={{ color: on ? C.blue : C.faint, fontFamily: F.black, fontSize: 11, marginTop: 3, letterSpacing: 0.5 }}>{it.l.toUpperCase()}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ChestScreen({ unit, gems, onDone }: { unit: Unit; gems: number; onDone: () => void }) {
  const ins = useSafeAreaInsets();
  const [opened, setOpened] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    haptic('tap');
    Animated.sequence([
      ...[1, -1, 1, -1, 1, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 90, useNativeDriver: true })),
    ]).start(() => {
      setOpened(true);
      haptic('big');
    });
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 }}>
      {opened && <Confetti />}
      <Animated.View style={{ transform: [{ rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['-12deg', '12deg'] }) }] }}>
        <Chest size={170} open={opened} />
      </Animated.View>
      {opened && (
        <Pop>
          <View style={{ alignItems: 'center', marginTop: 16 }}>
            <Text style={[T.h1, { color: C.gold, textAlign: 'center' }]}>Unit {unit.n} complete!</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
              <Gem size={30} />
              <Text style={{ color: C.blue, fontFamily: F.black, fontSize: 28 }}>+{gems}</Text>
            </View>
            <Text style={[T.dim, { textAlign: 'center', marginTop: 8 }]}>{unit.title} is done. Keep the streak going with today's Daily 5.</Text>
          </View>
        </Pop>
      )}
      <View style={{ position: 'absolute', left: 24, right: 24, bottom: ins.bottom + 20 }}>
        <Btn label="Continue" color={C.gold} dark={C.goldDark} textColor="#3A2A00" onPress={onDone} disabled={!opened} />
      </View>
    </View>
  );
}

export default function App() {
  const [loaded] = useFonts({ Nunito_600SemiBold, Nunito_800ExtraBold, Nunito_900Black });
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="light" />
        <View style={{ flex: 1, backgroundColor: '#05080F' }}>
          <View style={{ flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: C.bg }}>{loaded ? <Main /> : null}</View>
        </View>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
