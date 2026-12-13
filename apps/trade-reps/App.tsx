import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Platform, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts, Nunito_600SemiBold, Nunito_800ExtraBold, Nunito_900Black } from '@expo-google-fonts/nunito';
import { C, F } from './src/theme';
import { StoreProvider, useStore, today } from './src/store';
import { Lesson, Unit, GymItem, GYM_GEN } from './src/content/course';
import { Puzzle, setSeed, hash, genSizing, genEV, genOverfit, genBug, genReplay } from './src/content/puzzles';
import WelcomeScreen from './src/screens/WelcomeScreen';
import PathScreen from './src/screens/PathScreen';
import LessonScreen, { LessonResult } from './src/screens/LessonScreen';
import ResultScreen from './src/screens/ResultScreen';
import { DailyTab, GymTab, ProfileTab } from './src/screens/Tabs';
import { Book, Calendar, Dumbbell, Flame, Gem, Bolt, Shield, Chest } from './src/components/icons';
import { Btn, Pop, T, haptic } from './src/components/ui';
import Confetti from './src/components/Confetti';

type Tab = 'learn' | 'daily' | 'gym' | 'me';
type Session = { id: number; kind: 'lesson' | 'daily' | 'gym'; title: string; puzzles: Puzzle[]; accent: string; lessonId?: string; repeat?: boolean };
type Route =
  | { name: 'tabs' }
  | { name: 'session'; s: Session }
  | { name: 'result'; s: Session; r: LessonResult; xp: number; streakUp: boolean }
  | { name: 'chest'; unit: Unit; gems: number };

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
        onExit={() => setRoute({ name: 'tabs' })}
        onDone={(r) => {
          let xp: number;
          let streakUp = false;
          if (ses.kind === 'daily') {
            xp = 20 + r.correct * 3;
            streakUp = finishDaily(r.correct, r.total, xp).streakUp;
          } else if (ses.kind === 'lesson') {
            xp = ses.repeat ? 5 : 10 + r.correct * 2 + (r.correct === r.total ? 5 : 0);
            streakUp = finishLesson(ses.lessonId!, r.correct / r.total, xp).streakUp;
          } else {
            xp = 5 + r.correct * 2;
            streakUp = finishLesson('gym', 0, xp).streakUp;
          }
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
  if (route.name === 'chest') return <ChestScreen unit={route.unit} gems={route.gems} onDone={() => setRoute({ name: 'tabs' })} />;

  const startLesson = (l: Lesson, u: Unit) => {
    setSeed(null);
    const repeat = s.done[l.id] !== undefined;
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'lesson', title: l.title, puzzles: l.make.map((f) => f()), accent: u.color, lessonId: l.id, repeat } });
  };
  const startDaily = () => {
    setSeed(hash('daily-' + today()));
    const ps = [genSizing(), genEV(), genOverfit(), genBug(), genReplay()];
    setSeed(null);
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'daily', title: 'Daily 5', puzzles: ps, accent: C.purple } });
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
        {tab === 'learn' && <PathScreen onStart={startLesson} onChest={(u) => setRoute({ name: 'chest', unit: u, gems: openChest(u.id) })} />}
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

function TopBar() {
  const { s } = useStore();
  const lvl = s.level === 'beginner' ? 'Beginner' : s.level === 'intermediate' ? 'Intermediate' : 'Advanced';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 10, borderBottomWidth: 2, borderColor: C.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.card, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 }}>
        <Shield size={16} color={C.green} />
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 13 }}>{lvl}</Text>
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
