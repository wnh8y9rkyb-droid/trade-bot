import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Platform, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { LogoMark } from './src/components/LogoMark';
import { C, F } from './src/theme';
import { StoreProvider, useStore, today, hasPro, trialLeft } from './src/store';
import { Lesson, Unit, GymItem, GYM_GEN, Tip, UNITS, ALL_LESSONS } from './src/content/course';
import { TipCard } from './src/components/TipCard';
import { ScrollView } from 'react-native';
import { Puzzle, setSeed, hash, genSizing, genEV, genOverfit, genBug, genReplay, genChart } from './src/content/puzzles';
import Onboarding from './src/screens/Onboarding';
import SignIn from './src/screens/SignIn';
import Paywall, { PaywallReason } from './src/screens/Paywall';
import SimScreen, { ChartLab } from './src/screens/SimScreen';
import PathScreen from './src/screens/PathScreen';
import LessonScreen, { LessonResult } from './src/screens/LessonScreen';
import ResultScreen from './src/screens/ResultScreen';
import { DailyTab, GymTab, ProfileTab, LeagueTab } from './src/screens/Tabs';
import { Book, Calendar, Dumbbell, Flame, Gem, Bolt, Shield, Chest, Trophy, Chart } from './src/components/icons';
import { Bar, Btn, Pop, T, haptic } from './src/components/ui';
import Confetti from './src/components/Confetti';

type Tab = 'learn' | 'daily' | 'trade' | 'gym' | 'league' | 'me';
type Session = { id: number; kind: 'lesson' | 'daily' | 'gym'; title: string; puzzles: Puzzle[]; accent: string; lessonId?: string; repeat?: boolean; tip?: Tip };
type Route =
  | { name: 'tabs' }
  | { name: 'session'; s: Session }
  | { name: 'result'; s: Session; r: LessonResult; xp: number; streakUp: boolean; upsell?: boolean }
  | { name: 'chest'; unit: Unit; gems: number }
  | { name: 'guide'; unit: Unit }
  | { name: 'paywall'; reason?: PaywallReason }
  | { name: 'lab' };

function Main() {
  const { s, ready, setLevel, finishLesson, finishDaily, openChest, reset, setProfile, signIn, startTrial, setPro, skipPaywall } = useStore();
  const [tab, setTab] = useState<Tab>('learn');
  const [route, setRoute] = useState<Route>({ name: 'tabs' });
  const [expiredSeen, setExpiredSeen] = useState(false);
  const ins = useSafeAreaInsets();

  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  // First open: quiz -> making your plan -> sign in -> 2-day trial paywall
  if (!s.level) return <Onboarding onDone={(p, l) => { setProfile(p, l); setTab('learn'); }} />;
  if (!s.account) return <SignIn onDone={signIn} />;
  const pro = hasPro(s);
  const name = s.account?.name || undefined;
  if (!s.paywallSeen) return <Paywall name={name} onTrial={startTrial} onBuy={setPro} onClose={skipPaywall} />;
  const expired = !!s.trialStart && !pro;
  if (expired && !expiredSeen) return <Paywall expired name={name} onTrial={startTrial} onBuy={setPro} onClose={() => setExpiredSeen(true)} />;
  if (route.name === 'lab') return <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}><ChartLab onExit={() => setRoute({ name: 'tabs' })} /></View>;
  if (route.name === 'paywall')
    return <Paywall expired={expired} reason={route.reason} name={name} onTrial={() => { startTrial(); setRoute({ name: 'tabs' }); }} onBuy={() => { setPro(); setRoute({ name: 'tabs' }); }} onClose={() => setRoute({ name: 'tabs' })} />;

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
          // Soft upsell once Unit 1 is fully done on the free plan
          const u1 = UNITS[0].lessons.map((l) => l.id);
          const upsell = !pro && ses.kind === 'lesson' && u1.includes(ses.lessonId!) && u1.every((id) => id === ses.lessonId || s.done[id] !== undefined);
          setRoute({ name: 'result', s: ses, r, xp, streakUp, upsell });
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
        marks={route.r.marks}
        daily={route.s.kind === 'daily'}
        upsell={route.upsell}
        onUpsell={() => setRoute({ name: 'paywall', reason: 'unit1' })}
        onContinue={() => setRoute({ name: 'tabs' })}
      />
    );
  if (route.name === 'guide') return <GuideScreen unit={route.unit} onClose={() => setRoute({ name: 'tabs' })} />;
  if (route.name === 'chest') return <ChestScreen unit={route.unit} gems={route.gems} onDone={() => setRoute({ name: 'tabs' })} />;

  const startLesson = (l: Lesson, u: Unit) => {
    // Free plan: Unit 1 and the Daily 5. Everything else is Pro.
    if (u.n > 1 && !pro) return setRoute({ name: 'paywall', reason: 'unit' });
    setSeed(null);
    const repeat = s.done[l.id] !== undefined;
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'lesson', title: l.title, puzzles: l.make.map((f) => f()), accent: u.color, lessonId: l.id, repeat, tip: l.tip } });
  };
  const startDaily = () => {
    setSeed(hash('daily-' + today()));
    // Spaced repeat: one hands-on chart task every day, harder by level
    const beginnerTasks = ['support', 'stop', 'target', 'resistance'] as const;
    const chartTask = s.level === 'beginner' ? genChart(beginnerTasks[hash(today()) % beginnerTasks.length])() : genChart('trade')();
    const ps = [genSizing(), genEV(), chartTask, genOverfit(), s.level === 'advanced' ? genReplay() : genBug()];
    setSeed(null);
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'daily', title: 'Daily 5', puzzles: ps, accent: C.accent } });
  };
  const startGym = (g: GymItem) => {
    if (!pro) return setRoute({ name: 'paywall', reason: 'drills' });
    setSeed(null);
    const n = g.k === 'replay' ? 2 : 5;
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'gym', title: g.name, puzzles: Array.from({ length: n }).map(() => GYM_GEN[g.k]()), accent: C.accent } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
      <TopBar />
      <View style={{ flex: 1 }}>
        {tab === 'learn' && <PathScreen pro={pro} header={<LearnHeader onPro={() => setRoute({ name: 'paywall' })} />} onGuide={(u) => setRoute({ name: 'guide', unit: u })} onStart={startLesson} onChest={(u) => setRoute({ name: 'chest', unit: u, gems: openChest(u.id) })} />}
        {tab === 'daily' && <DailyTab onStart={startDaily} />}
        {tab === 'trade' && <SimScreen pro={pro} onPaywall={(r) => setRoute({ name: 'paywall', reason: r || 'trade' })} onLab={() => setRoute({ name: 'lab' })} />}
        {tab === 'gym' && <GymTab onStart={startGym} />}
        {tab === 'league' && <LeagueTab />}
        {tab === 'me' && (
          <ProfileTab
            onChangeLevel={() => setLevel(null)}
            onReset={() => {
              if (Platform.OS === 'web') reset();
              else Alert.alert('Reset progress?', 'This clears your XP, streak, rank points and lessons on this phone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: reset }]);
            }}
          />
        )}
      </View>
      <TabBar tab={tab} setTab={setTab} bottom={ins.bottom} />
    </View>
  );
}

function TrialBanner({ onPro }: { onPro: () => void }) {
  const { s } = useStore();
  const left = trialLeft(s);
  if (s.pro || !s.trialStart || left <= 0) return null;
  const h = Math.floor(left / 3600000);
  const txt = h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h >= 1 ? `${h}h ${Math.floor((left % 3600000) / 60000)}m` : `${Math.max(1, Math.floor(left / 60000))}m`;
  const ends = new Date(s.trialStart + 2 * 24 * 3600000);
  return (
    <Pressable onPress={onPro}>
      <View style={{ marginHorizontal: 16, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accentSoft, borderRadius: 14, borderWidth: 1, borderColor: C.accent, paddingVertical: 10, paddingHorizontal: 14 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 14 }}>Pro trial · {txt} left</Text>
          <Text style={[T.dim, { fontSize: 12.5 }]}>Ends {ends.toLocaleDateString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}. Cancel any time before.</Text>
        </View>
        <Text style={{ color: C.accent, fontFamily: F.bold, fontSize: 13 }}>Plans</Text>
      </View>
    </Pressable>
  );
}

function LearnHeader({ onPro }: { onPro: () => void }) {
  const { s } = useStore();
  const done = ALL_LESSONS.filter((l) => s.done[l.id] !== undefined).length;
  const xpToday = s.xpByDay[today()] || 0;
  return (
    <View>
    <TrialBanner onPro={onPro} />
    <View style={{ marginHorizontal: 16, marginBottom: 26, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 16 }}>
      <Text style={T.label}>Your progress</Text>
      <View style={{ flexDirection: 'row', marginTop: 10 }}>
        {[
          ['Lessons', `${done}/${ALL_LESSONS.length}`],
          ['Today', `${Math.min(50, xpToday)}/50 XP`],
          ['Streak', `${s.streak} ${s.streak === 1 ? 'day' : 'days'}`],
        ].map(([k, v], i) => (
          <View key={k} style={{ flex: 1, paddingLeft: i ? 14 : 0, borderLeftWidth: i ? 1 : 0, borderColor: C.line }}>
            <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 19 }}>{v}</Text>
            <Text style={[T.dim, { fontSize: 12.5 }]}>{k}</Text>
          </View>
        ))}
      </View>
      <View style={{ marginTop: 14 }}>
        <Bar value={Math.min(1, xpToday / 50)} color={C.gold} />
      </View>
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
          <Text style={{ color: C.accent, fontFamily: F.bold, fontSize: 15 }}>Done</Text>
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

function TopBar() {
  const { s } = useStore();
  const lvl = s.level === 'beginner' ? 'Beginner' : s.level === 'intermediate' ? 'Intermediate' : 'Advanced';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <LogoMark size={32} />
        <View>
          <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 17, lineHeight: 21, letterSpacing: -0.3 }}>Trade Reps</Text>
          <Text style={{ color: C.faint, fontFamily: F.med, fontSize: 11.5, lineHeight: 15 }}>{lvl} track</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 44 }}>
        <Chip icon={<Flame size={16} dim={!s.streak} />} v={s.streak} />
        <Chip icon={<Bolt size={15} />} v={s.xp} />
      </View>
    </View>
  );
}
function Chip({ icon, v }: { icon: React.ReactNode; v: number; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
      {icon}
      <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 13 }}>{v}</Text>
    </View>
  );
}

function TabBar({ tab, setTab, bottom }: { tab: Tab; setTab: (t: Tab) => void; bottom: number }) {
  const items: { k: Tab; l: string; icon: (c: string) => React.ReactNode }[] = [
    { k: 'learn', l: 'Learn', icon: (c) => <Book size={23} color={c} /> },
    { k: 'daily', l: 'Daily', icon: (c) => <Calendar size={23} color={c} /> },
    { k: 'trade', l: 'Trade', icon: (c) => <Chart size={23} color={c} /> },
    { k: 'gym', l: 'Drills', icon: (c) => <Dumbbell size={23} color={c} /> },
    { k: 'league', l: 'League', icon: (c) => <Trophy size={23} color={c} /> },
    { k: 'me', l: 'Profile', icon: (c) => <Shield size={23} color={c} /> },
  ];
  return (
    <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: C.line, backgroundColor: C.bg2, paddingBottom: bottom + 4, paddingTop: 8 }}>
      {items.map((it) => {
        const on = tab === it.k;
        return (
          <Pressable key={it.k} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 2 }} onPress={() => { haptic('tap'); setTab(it.k); }}>
            {it.icon(on ? C.accent : C.faint)}
            <Text style={{ color: on ? C.txt : C.faint, fontFamily: on ? F.bold : F.med, fontSize: 11.5 }}>{it.l}</Text>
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
        <Chest size={140} open={opened} />
      </Animated.View>
      {opened && (
        <Pop>
          <View style={{ alignItems: 'center', marginTop: 16 }}>
            <Text style={[T.h1, { textAlign: 'center' }]}>Unit {unit.n} complete</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
              <Gem size={28} />
              <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 28, lineHeight: 36 }}>+{gems} gems</Text>
            </View>
            <Text style={[T.dim, { textAlign: 'center', marginTop: 8 }]}>{unit.title} is done. Keep the streak going with today's Daily 5.</Text>
          </View>
        </Pop>
      )}
      <View style={{ position: 'absolute', left: 24, right: 24, bottom: ins.bottom + 20 }}>
        <Btn label="Continue" onPress={onDone} disabled={!opened} />
      </View>
    </View>
  );
}

export default function App() {
  const [loaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="light" />
        <View style={{ flex: 1, backgroundColor: '#050608' }}>
          <View style={{ flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: C.bg }}>{loaded ? <Main /> : null}</View>
        </View>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
