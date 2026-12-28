import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Platform, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif';
import { LogoMark } from './src/components/LogoMark';
import { C, F, VARIANT } from './src/theme';
import { StoreProvider, useStore, today, hasPro, trialLeft, nextLessonId, TRIAL_MS } from './src/store';
import AsyncStorage from '@react-native-async-storage/async-storage';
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
import { Book, Calendar, Check, Dumbbell, Flame, Gem, Bolt, Shield, Chest, Trophy, Chart, User } from './src/components/icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { CandleChart } from './src/components/charts';
import { SEGS } from './src/content/puzzles';
import { Bar, Btn, Pop, ScreenFade, T, haptic } from './src/components/ui';
import Confetti from './src/components/Confetti';
import { freshSet } from './src/content/fresh';
import WeekPlan from './src/screens/WeekPlan';
import LiveMarkets from './src/components/LiveMarkets';
import { Aura } from './src/components/Aura';
import { CoachRio } from './src/components/CoachRio';
import LaunchIntro from './src/components/LaunchIntro';
import { PAYMENTS_LIVE, isProActive } from './src/payments';
import { dueKeys, makerFor } from './src/content/review';
import { BANK } from './src/content/bank';
// One or two extra reps from the unit's question bank, so every run of a lesson is a bit different
const bonusReps = (u: Unit) => { const b = BANK[u.id] || []; return b.length ? [b[Math.floor(Math.random() * b.length)]] : []; };
import Legal, { LegalDoc } from './src/screens/Legal';
import { DEFAULT_CFG, RemindCfg, askPermission, loadCfg, saveCfg, syncReminders, hourLabel } from './src/reminders';

const W = Math.min(require('react-native').Dimensions.get('window').width, 520);
type Tab = 'learn' | 'trade' | 'me';
type Session = { id: number; kind: 'lesson' | 'daily' | 'gym' | 'review'; unitId?: string; title: string; puzzles: Puzzle[]; accent: string; lessonId?: string; repeat?: boolean; tip?: Tip };
type Route =
  | { name: 'tabs' }
  | { name: 'session'; s: Session }
  | { name: 'result'; s: Session; r: LessonResult; xp: number; streakUp: boolean; upsell?: boolean }
  | { name: 'chest'; unit: Unit; gems: number }
  | { name: 'guide'; unit: Unit }
  | { name: 'paywall'; reason?: PaywallReason }
  | { name: 'lab' }
  | { name: 'signin' }
  | { name: 'sub'; which: 'daily' | 'drills' | 'league' };

function Main() {
  const { s, ready, setLevel, applyReview, deleteAccount, syncPro, finishLesson, finishDaily, openChest, reset, setProfile, signIn, startTrial, setPro, skipPaywall } = useStore();
  const [tab, setTab] = useState<Tab>('learn');
  const [route, setRoute] = useState<Route>({ name: 'tabs' });
  const [expiredSeen, setExpiredSeen] = useState(false);
  const [legal, setLegal] = useState<LegalDoc | null>(null);
  const [intro, setIntro] = useState(true);
  const [rcfg, setRcfg] = useState<RemindCfg>(DEFAULT_CFG);
  const [permTick, setPermTick] = useState(0);
  const ins = useSafeAreaInsets();
  useEffect(() => { loadCfg().then(setRcfg); }, []);
  // Real payments: keep Pro in step with the App Store subscription
  useEffect(() => { if (ready && PAYMENTS_LIVE) isProActive().then((v) => { if (v !== null) syncPro(v); }); }, [ready]);
  // Rebuild local reminders whenever practice, streak or trial state changes
  useEffect(() => {
    if (ready) syncReminders(s, rcfg);
  }, [ready, s.lastDay, s.streak, s.trialStart, s.pro, rcfg.on, rcfg.hour, permTick]);
  const updateRemind = async (c: RemindCfg) => {
    let next = c;
    if (c.on && !rcfg.on) {
      const ok = await askPermission();
      next = { ...c, on: ok, asked: true };
      if (!ok && Platform.OS !== 'web') Alert.alert('Notifications are off', 'Turn on notifications for Trade Reps in your phone Settings, then try again.');
    }
    setRcfg(next);
    saveCfg(next);
    haptic('tap');
  };

  if (intro) return <LaunchIntro onDone={() => setIntro(false)} />;
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  // First open: quiz -> making your plan -> sign in -> 3-day trial paywall
  if (!s.level) return <Onboarding onDone={(p, l) => { setProfile(p, l); setTab('learn'); }} />;
  if (!s.account) return <SignIn onDone={signIn} />;
  if (legal) return <Legal doc={legal} onClose={() => setLegal(null)} />;
  const pro = hasPro(s);
  const name = s.account?.name || undefined;
  if (!s.paywallSeen) return <Paywall onLegal={setLegal} name={name} onTrial={() => { startTrial(); askPermission().then(() => setPermTick((t) => t + 1)); }} onBuy={setPro} onClose={skipPaywall} />;
  const expired = !!s.trialStart && !pro;
  if (expired && !expiredSeen) return <Paywall onLegal={setLegal} expired name={name} onTrial={() => { startTrial(); askPermission().then(() => setPermTick((t) => t + 1)); }} onBuy={setPro} onClose={() => setExpiredSeen(true)} />;
  if (route.name === 'signin') return <SignIn backup onClose={() => setRoute({ name: 'tabs' })} onDone={async (a) => { await signIn(a); setRoute({ name: 'tabs' }); }} />;
  if (route.name === 'lab') return <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}><ChartLab onExit={() => setRoute({ name: 'tabs' })} /></View>;
  if (route.name === 'paywall')
    return <Paywall onLegal={setLegal} expired={expired} reason={route.reason} name={name} onTrial={() => { startTrial(); askPermission().then(() => setPermTick((t) => t + 1)); setRoute({ name: 'tabs' }); }} onBuy={() => { setPro(); setRoute({ name: 'tabs' }); }} onClose={() => setRoute({ name: 'tabs' })} />;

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
          const max = ses.kind === 'daily' ? 30 : ses.kind === 'gym' || ses.kind === 'review' ? 15 : ses.repeat ? 10 : 20;
          // Review your misses: missed skills come back in 2 days as new questions; a right answer clears them
          applyReview(ses.puzzles.map((p, i) => ({ p, ok: (r.marks?.[i] ?? 0) >= 1, unitId: ses.unitId })), ses.kind === 'review');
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
        misses={route.r.misses}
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
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'lesson', title: l.title, puzzles: freshSet([...l.make, ...dueReviews(2), ...bonusReps(u)], s.seen || {}, u), unitId: u.id, accent: u.color, lessonId: l.id, repeat, tip: l.tip } });
  };
  const startDaily = () => {
    setSeed(hash('daily-' + today()));
    // Spaced repeat: one hands-on chart task every day, harder by level
    const beginnerTasks = ['support', 'stop', 'target', 'resistance'] as const;
    const chartGen = s.level === 'beginner' ? genChart(beginnerTasks[hash(today()) % beginnerTasks.length]) : genChart('trade');
    const ps = freshSet([genSizing, genEV, chartGen, genOverfit, s.level === 'advanced' ? genReplay : genBug], s.seen || {});
    setSeed(null);
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'daily', title: 'Daily 5', puzzles: ps, accent: C.accent } });
  };
  // Up to n fresh questions on skills you missed a couple of days ago
  const dueReviews = (n: number) => dueKeys(s.review, today()).slice(0, n).map((k) => { const m = makerFor(k)!; return () => Object.assign(m(), { rv: true }); });
  const startReview = () => {
    const keys = dueKeys(s.review, today(), true);
    if (!keys.length) return;
    setSeed(null);
    const makers = Array.from({ length: Math.min(8, Math.max(5, keys.length)) }).map((_, i) => makerFor(keys[i % keys.length])!);
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'review', title: 'Review your misses', puzzles: freshSet(makers, s.seen || {}), accent: C.accent } });
  };
  const startNext = () => {
    const nid = nextLessonId(s.done);
    const u = UNITS.find((x) => x.lessons.some((l) => l.id === nid));
    const l = u?.lessons.find((x) => x.id === nid);
    if (u && l) startLesson(l, u);
  };
  const startGym = (g: GymItem) => {
    if (!pro) return setRoute({ name: 'paywall', reason: 'drills' });
    setSeed(null);
    const n = g.k === 'replay' ? 2 : g.k === 'mixed' ? 8 : 5;
    setRoute({ name: 'session', s: { id: Date.now(), kind: 'gym', title: g.name, puzzles: freshSet(Array.from({ length: n }).map(() => GYM_GEN[g.k]), s.seen || {}), accent: C.accent } });
  };

  if (route.name === 'sub') {
    const back = () => setRoute({ name: 'tabs' });
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
        <Pressable onPress={back} hitSlop={10} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
          <Text style={{ color: C.dim, fontFamily: F.bold, fontSize: 15 }}>‹ Back</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          {route.which === 'daily' && <DailyTab onStart={startDaily} />}
          {route.which === 'drills' && <GymTab onStart={startGym} />}
          {route.which === 'league' && <LeagueTab />}
        </View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: tab === 'learn' ? C.hero : C.bg, paddingTop: ins.top }}>
      {tab === 'learn' ? <TopBar /> : <View style={{ height: 8 }} />}
      <ScreenFade key={tab}>
        {tab === 'learn' && (
          <PathScreen
            pro={pro}
            header={
              <View>
                <NextStep onLesson={startLesson} onDaily={startDaily} onTrade={() => setTab('trade')} onDrills={() => setRoute({ name: 'sub', which: 'drills' })} />
                <LiveMarkets onOpen={() => setTab('trade')} />
                <WeekPlan onLesson={startNext} onDaily={startDaily} onTrade={() => setTab('trade')} />
                {!rcfg.asked && !rcfg.on && Platform.OS !== 'web' && Object.keys(s.done).length >= 1 ? (
                  <RemindNudge onYes={() => updateRemind({ ...rcfg, on: true, asked: true })} onNo={() => { const c = { ...rcfg, asked: true }; setRcfg(c); saveCfg(c); }} />
                ) : null}
              </View>
            }
            footer={<MorePractice onReview={startReview} onOpen={(w) => setRoute({ name: 'sub', which: w })} />}
            onGuide={(u) => setRoute({ name: 'guide', unit: u })}
            onStart={startLesson}
            onChest={(u) => setRoute({ name: 'chest', unit: u, gems: openChest(u.id) })}
          />
        )}
        {tab === 'trade' && <SimScreen pro={pro} onPaywall={(r) => setRoute({ name: 'paywall', reason: r || 'trade' })} onLab={() => setRoute({ name: 'lab' })} />}
        {tab === 'me' && <TrialBanner onPro={() => setRoute({ name: 'paywall' })} />}
        {tab === 'me' && (
          <ProfileTab
            onChangeLevel={() => setLevel(null)}
            onBackup={() => setRoute({ name: 'signin' })}
            onDelete={() => {
              const go = async () => {
                try { await deleteAccount(); } catch { Alert.alert('Could not delete', 'We could not reach the server, so nothing was deleted. Check your connection and try again.'); return; }
                setRcfg(DEFAULT_CFG); saveCfg(DEFAULT_CFG); setTab('learn'); setRoute({ name: 'tabs' });
              };
              if (Platform.OS === 'web') go();
              else Alert.alert('Delete your account?', 'This permanently erases your account, plan, streak, rank, trades and settings, from this phone and from our server if you signed in online. It cannot be undone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
            }}
            remind={rcfg}
            onRemind={updateRemind}
            onLegal={setLegal}
            onReset={() => {
              if (Platform.OS === 'web') reset();
              else Alert.alert('Reset progress?', 'This clears your XP, streak, rank points and lessons on this phone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: reset }]);
            }}
          />
        )}
      </ScreenFade>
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
  const ends = new Date(s.trialStart + TRIAL_MS);
  return (
    <Pressable onPress={onPro}>
      <View style={{ marginHorizontal: 16, marginTop: 8, marginBottom: 4, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accentSoft, borderRadius: 14, borderWidth: 1, borderColor: C.accent, paddingVertical: 10, paddingHorizontal: 14 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 14 }}>Pro trial · {txt} left</Text>
          <Text style={[T.dim, { fontSize: 12.5 }]}>Ends {ends.toLocaleDateString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}. Cancel any time before.</Text>
        </View>
        <Text style={{ color: C.accent, fontFamily: F.bold, fontSize: 13 }}>Plans</Text>
      </View>
    </Pressable>
  );
}

/** The one main action on Learn. It also introduces features as you level up. */
function NextStep({ onLesson, onDaily, onTrade, onDrills }: { onLesson: (l: Lesson, u: Unit) => void; onDaily: () => void; onTrade: () => void; onDrills: () => void }) {
  const { s } = useStore();
  const [trades, setTrades] = useState<number | null>(null);
  useEffect(() => {
    AsyncStorage.getItem('tradereps_sim_v1').then((v) => setTrades(v ? (JSON.parse(v).trades || []).length : 0)).catch(() => setTrades(0));
  }, []);
  const doneN = ALL_LESSONS.filter((l) => s.done[l.id] !== undefined).length;
  const nid = nextLessonId(s.done);
  const unit = UNITS.find((u) => u.lessons.some((l) => l.id === nid));
  const lesson = unit?.lessons.find((l) => l.id === nid);
  const dailyDone = !!s.daily[today()];
  let tag = 'Up next', title = '', sub = '', cta = '', go: () => void = () => {};
  let meta = '', chart = false;
  if (lesson && unit && doneN === 0) {
    tag = 'Start here'; title = lesson.title; meta = 'Unit 1 · Lesson 1'; chart = true; cta = 'Start lesson'; go = () => onLesson(lesson, unit);
  } else if (doneN >= 2 && trades === 0) {
    tag = 'New for you'; title = 'Place your first practice trade'; sub = 'Real chart, fake money. Buy or sell and watch what happens.'; chart = true; cta = 'Open Trade'; go = onTrade;
  } else if (doneN >= 1 && !dailyDone) {
    tag = doneN < 3 ? 'New for you' : 'Today'; title = 'Daily 5'; sub = '5 quick puzzles, about 3 minutes. Keeps your streak alive.'; cta = "Start today's 5"; go = onDaily;
  } else if (lesson && unit) {
    tag = 'Up next'; meta = `Unit ${unit.n} · Lesson ${unit.lessons.indexOf(lesson) + 1}`; title = lesson.title; chart = true; cta = 'Start lesson'; go = () => onLesson(lesson, unit);
  } else {
    tag = 'Course complete'; title = 'Keep your edge sharp'; sub = 'Drills train one skill at a time.'; cta = 'Open Drills'; go = onDrills;
  }
  const uDone = unit ? unit.lessons.filter((l) => s.done[l.id] !== undefined).length : 0;
  const mini = SEGS[(doneN * 7 + 3) % SEGS.length].c.slice(28, 44);
  const day = s.account ? Math.floor((Date.now() - s.account.at) / 86400000) + 1 : 1;
  const wd = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  return (
    <View style={{ marginBottom: 22 }}>
      <View style={{ backgroundColor: C.hero, paddingHorizontal: 24, paddingBottom: 84, overflow: 'hidden' }}>
        <Aura size={360} color="#7C83FF" strength={0.28} style={{ right: -140, top: -150 }} />
        <Text style={{ color: C.onHeroDim, fontFamily: F.med, fontSize: 14, marginTop: 6 }}>{wd} · Day {day} of your plan</Text>
        <Text style={{ color: C.onHero, fontFamily: F.black, fontSize: 34, lineHeight: 40, letterSpacing: -1.1, marginTop: 4 }}>{dailyDone && doneN > 0 ? 'Nice rep today.' : 'Ready for today\u2019s rep?'}</Text>
        <StatRing pct={doneN / ALL_LESSONS.length} lessons={doneN} total={ALL_LESSONS.length} streak={s.streak} rp={s.rating} />
      </View>
      <View style={{ marginHorizontal: 16, marginTop: -72, backgroundColor: C.card, borderRadius: 24, padding: 18, gap: 12, shadowColor: '#14163A', shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ backgroundColor: '#EEF0FF', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
            <Text style={{ color: C.orange2, fontFamily: F.bold, fontSize: 11, letterSpacing: 0.4 }}>{tag.toUpperCase()}</Text>
          </View>
          {meta ? <Text style={{ color: C.dim, fontFamily: F.med, fontSize: 13 }}>{meta}</Text> : null}
          <View style={{ flex: 1 }} />
          <CoachRio size={34} />
        </View>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 24, lineHeight: 30, letterSpacing: -0.7 }}>{title}</Text>
        {sub ? <Text style={{ color: C.dim, fontFamily: F.reg, fontSize: 15, lineHeight: 21, marginTop: -4 }}>{sub}</Text> : null}
        {chart ? (
          <View style={{ backgroundColor: C.bg, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 10 }}>
            <CandleChart c={mini} width={W - 32 - 36 - 20} height={70} marks={[{ price: mini[mini.length - 1][3], color: C.cobalt, label: 'Entry' }]} />
          </View>
        ) : null}
        {unit && lesson && chart && meta ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: C.faint, fontFamily: F.med, fontSize: 12 }}>{unit.title}</Text>
              <Text style={{ color: C.faint, fontFamily: F.med, fontSize: 12 }}>{uDone} of {unit.lessons.length} lessons</Text>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: C.cardHi }}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: C.orange2, width: `${Math.max(4, (uDone / unit.lessons.length) * 100)}%` }} />
            </View>
          </View>
        ) : null}
        <Btn label={cta} onPress={go} style={{ marginTop: 2 }} />
      </View>
      <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 22, letterSpacing: -0.6, marginHorizontal: 20, marginTop: 24, marginBottom: 12 }}>Today's reps</Text>
      <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 20 }}>
        {[
          { t: 'Lesson', d: lesson ? lesson.title : 'All done', ok: false, icon: <Book size={22} color={C.accent} />, on: () => lesson && unit && onLesson(lesson, unit) },
          { t: 'Daily 5', d: dailyDone ? 'Done today' : '3 minutes', ok: dailyDone, icon: <Calendar size={22} color={C.accent} />, on: onDaily },
          { t: 'Trade', d: trades ? `${trades} trades so far` : 'First practice trade', ok: !!trades, icon: <Chart size={22} color={C.accent} />, on: onTrade },
        ].map((m) => (
          <Pressable key={m.t} onPress={() => { haptic('tap'); m.on(); }} style={{ flex: 1 }} accessibilityLabel={m.t}>
            <View style={{ backgroundColor: C.card, borderRadius: 22, padding: 14, minHeight: 128, justifyContent: 'space-between', shadowColor: '#14163A', shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>{m.icon}</View>
                {m.ok ? <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}><Check size={12} color="#fff" /></View> : null}
              </View>
              <View>
                <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15 }}>{m.t}</Text>
                <Text numberOfLines={2} style={{ color: C.dim, fontFamily: F.reg, fontSize: 12, lineHeight: 16, marginTop: 2 }}>{m.d}</Text>
              </View>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function StatRing({ pct, lessons, total, streak, rp }: { pct: number; lessons: number; total: number; streak: number; rp: number }) {
  const R = 30, L = 2 * Math.PI * R;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 18 }}>
      <View style={{ width: 76, height: 76, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={76} height={76} style={{ position: 'absolute' }}>
          <SvgCircle cx={38} cy={38} r={R} stroke={C.onHeroSoft} strokeWidth={7} fill="none" />
          <SvgCircle cx={38} cy={38} r={R} stroke={C.onHero} strokeWidth={7} fill="none" strokeLinecap="round" strokeDasharray={`${L}`} strokeDashoffset={L * (1 - Math.max(0.03, pct))} transform="rotate(-90 38 38)" />
        </Svg>
        <Text style={{ color: C.onHero, fontFamily: F.black, fontSize: 17 }}>{Math.round(pct * 100)}%</Text>
      </View>
      {[[`${lessons}/${total}`, 'lessons'], [`${streak}`, 'day streak'], [`${rp}`, 'rank pts']].map(([v, l]) => (
        <View key={l}>
          <Text style={{ color: C.onHero, fontFamily: F.black, fontSize: 20, letterSpacing: -0.5 }}>{v}</Text>
          <Text style={{ color: C.onHeroDim, fontFamily: F.med, fontSize: 12 }}>{l}</Text>
        </View>
      ))}
    </View>
  );
}

function MorePractice({ onOpen, onReview }: { onOpen: (w: 'daily' | 'drills' | 'league') => void; onReview: () => void }) {
  const { s } = useStore();
  const dd = s.daily[today()];
  const nMiss = dueKeys(s.review, today(), true).length;
  const nDue = dueKeys(s.review, today()).length;
  const rows: { k: 'daily' | 'drills' | 'league' | 'review'; t: string; d: string }[] = [
    ...(nMiss ? [{ k: 'review' as const, t: 'Review your misses', d: `${nMiss} skill${nMiss > 1 ? 's' : ''} to fix${nDue ? ` · ${nDue} due today` : ''} · new questions` }] : []),
    { k: 'daily', t: 'Daily 5', d: dd ? `Done today · ${dd.score}/${dd.total}` : '5 puzzles a day' },
    { k: 'drills', t: 'Drills', d: 'Practice one skill at a time' },
    { k: 'league', t: 'Weekly league', d: 'See where you rank this week' },
  ];
  return (
    <View style={{ marginHorizontal: 24, marginTop: 22 }}>
      <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 17, marginBottom: 10 }}>More practice</Text>
      <View style={{ borderRadius: 18, borderWidth: 1, borderColor: C.line, overflow: 'hidden', backgroundColor: C.card }}>
        {rows.map((r, i) => (
          <Pressable key={r.k} onPress={() => { haptic('tap'); r.k === 'review' ? onReview() : onOpen(r.k); }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15.5 }}>{r.t}</Text>
                <Text style={[T.dim, { fontSize: 13 }]}>{r.d}</Text>
              </View>
              <Text style={{ color: C.faint, fontSize: 20 }}>›</Text>
            </View>
          </Pressable>
        ))}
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
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingVertical: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ borderRadius: 10, borderWidth: 1.5, borderColor: C.onHeroSoft }}><LogoMark size={30} /></View>
        <View>
          <Text style={{ color: C.onHero, fontFamily: F.bold, fontSize: 17, lineHeight: 21, letterSpacing: -0.3 }}>Trade Reps</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 44 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 20, backgroundColor: C.onHeroSoft }}>
          <Flame size={15} dim={!s.streak} />
          <Text style={{ color: C.onHero, fontFamily: F.bold, fontSize: 14 }}>{s.streak}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 20, backgroundColor: C.onHeroSoft }}>
          <Text style={{ color: '#C9CCFF', fontSize: 12 }}>◆</Text>
          <Text style={{ color: C.onHero, fontFamily: F.bold, fontSize: 14 }}>{s.xp}</Text>
        </View>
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
    { k: 'trade', l: 'Trade', icon: (c) => <Chart size={23} color={c} /> },
    { k: 'me', l: 'Profile', icon: (c) => <User size={24} color={c} /> },
  ];
  return (
    <View style={{ flexDirection: 'row', borderTopWidth: 0.5, borderColor: C.line, backgroundColor: C.bg, paddingBottom: bottom + 2, paddingTop: 8 }}>
      {items.map((it) => {
        const on = tab === it.k;
        return (
          <Pressable key={it.k} accessibilityRole="tab" accessibilityLabel={it.l} style={{ flex: 1, alignItems: 'center', gap: 3, minHeight: 44 }} onPress={() => { if (!on) haptic('tap'); setTab(it.k); }}>
            {on ? <Pop>{it.icon(C.cobalt)}</Pop> : it.icon('#9AA0AC')}
            <Text style={{ color: on ? C.cobalt : '#9AA0AC', fontFamily: F.bold, fontSize: 10.5 }}>{it.l}</Text>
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
              <Text style={{ color: C.txt, fontFamily: F.serif, fontSize: 28, lineHeight: 36 }}>+{gems} gems</Text>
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
  const [loaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, InstrumentSerif_400Regular });
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style={VARIANT === 'dark' ? 'light' : 'dark'} />
        <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
          <View style={{ flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: C.bg }}>{loaded ? <Main /> : null}</View>
        </View>
      </StoreProvider>
    </SafeAreaProvider>
  );
}

function RemindNudge({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  return (
    <Pop>
      <View style={{ marginTop: 12, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#FFF1E3', alignItems: 'center', justifyContent: 'center' }}>
            <Flame size={22} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15 }}>Want a daily nudge?</Text>
            <Text style={{ color: C.dim, fontFamily: F.reg, fontSize: 13, marginTop: 2 }}>One reminder at {hourLabel(19)}, only on days you haven't practiced yet.</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Btn small outline label="No thanks" style={{ flex: 1 }} onPress={onNo} />
          <Btn small label="Remind me" style={{ flex: 1 }} onPress={onYes} />
        </View>
      </View>
    </Pop>
  );
}
