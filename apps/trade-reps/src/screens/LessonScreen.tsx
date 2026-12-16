import ChartTaskView, { ChartTaskResult } from '../components/ChartTask';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from '../theme';
import { Puzzle } from '../content/puzzles';
import { Bar, Btn, RichText, T, haptic } from '../components/ui';
import { BugView, MCView, ReplayResult, ReplayView } from '../components/PuzzleViews';
import { Check, Cross } from '../components/icons';
import { useStore } from '../store';
import { sig } from '../content/fresh';
import { Tip } from '../content/course';
import { CoachLine, CoachRio } from '../components/CoachRio';
import { LCard } from '../content/course';

export type LessonResult = { correct: number; total: number; ratingDelta: number; bestCombo: number; marks?: number[]; misses?: Miss[] };
export type Miss = { n: number; type: string; q: string; why: string };

const PRAISE = ['Nice!', 'Great job!', 'Correct!', 'Sharp!', 'You got it!', 'Clean!'];

export default function LessonScreen({ title, puzzles, onExit, onDone, accent = C.green, tip }: { title: string; puzzles: Puzzle[]; onExit: () => void; onDone: (r: LessonResult) => void; accent?: string; tip?: Tip }) {
  const [intro, setIntro] = useState(!!tip);
  const ins = useSafeAreaInsets();
  const width = Math.min(Dimensions.get('window').width, 520) - 40;
  const { answer, markSeen } = useStore();
  const [i, setI] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [fb, setFb] = useState<{ ok: boolean; partial?: boolean; head: string; body: string; delta: number | null } | null>(null);
  const [replayDone, setReplayDone] = useState(false);
  const stats = useRef({ correct: 0, delta: 0, combo: 0, best: 0, marks: [] as number[], misses: [] as Miss[] });
  const [combo, setCombo] = useState(0);
  const sheet = useRef(new Animated.Value(0)).current;
  const comboAnim = useRef(new Animated.Value(0)).current;
  const scroll = useRef<any>(null);
  const p = puzzles[i];

  useEffect(() => {
    Animated.timing(sheet, { toValue: fb ? 1 : 0, duration: fb ? 260 : 160, easing: Easing.out(Easing.back(1.1)), useNativeDriver: true }).start();
  }, [fb]);

  const showCombo = (n: number) => {
    setCombo(n);
    comboAnim.setValue(0);
    Animated.sequence([
      Animated.spring(comboAnim, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
      Animated.delay(900),
      Animated.timing(comboAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start();
  };

  const grade = (score: number, why: string, rating: number, type: string, ratingCounts = true) => {
    const ok = score >= 1;
    stats.current.marks.push(score);
    if (score < 1) {
      const cur: any = puzzles[i];
      const q = String(cur.q || cur.title || (cur.kind === 'chart' ? 'Chart task' : type)).replace(/\*\*/g, '').split('\n')[0];
      stats.current.misses.push({ n: i + 1, type, q: q.length > 90 ? q.slice(0, 88) + '…' : q, why });
    }
    markSeen(sig(puzzles[i]), ok);
    const delta = ratingCounts ? answer(type, rating, score) : null;
    if (delta !== null) stats.current.delta += delta;
    if (ok) {
      stats.current.correct++;
      stats.current.combo++;
      stats.current.best = Math.max(stats.current.best, stats.current.combo);
      if (stats.current.combo >= 3) showCombo(stats.current.combo);
      haptic('good');
    } else {
      stats.current.combo = 0;
      haptic(score > 0 ? 'tap' : 'bad');
    }
    setLocked(true);
    setFb({
      ok,
      partial: !ok && score > 0,
      head: ok ? PRAISE[Math.floor(Math.random() * PRAISE.length)] : score > 0 ? 'Close, partial credit' : 'Not quite',
      body: why,
      delta,
    });
  };

  const check = () => {
    if (sel === null || p.kind === 'replay' || p.kind === 'chart') return;
    if (p.kind === 'mc') {
      const score = p.partial ? p.partial(sel) : sel === p.ans ? 1 : 0;
      grade(score, p.why, p.rating, p.type);
    } else {
      grade(sel === p.bug ? 1 : 0, p.why, p.rating, p.type);
    }
  };

  const onChart = (r: ChartTaskResult) => {
    grade(r.score, r.why, p.rating, p.type);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  };

  const onReplay = (r: ReplayResult) => {
    setReplayDone(true);
    const why = r.checks.map(([t, ok]) => `${ok ? '✓' : '✗'} ${t}`).join('\n') + `\n\nOutcome (mostly luck, not graded): **${r.outcome}**`;
    if (r.score === null) grade(1, why, p.rating, p.type, false);
    else {
      grade(r.score >= 0.8 ? 1 : r.score, `Plan grade: **${Math.round(r.score * 100)}%**\n` + why, p.rating, p.type);
    }
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  };

  const next = () => {
    haptic('tap');
    if (i + 1 >= puzzles.length) {
      onDone({ correct: stats.current.correct, total: puzzles.length, ratingDelta: stats.current.delta, bestCombo: stats.current.best, marks: stats.current.marks, misses: stats.current.misses });
      return;
    }
    setFb(null);
    setSel(null);
    setLocked(false);
    setReplayDone(false);
    setI(i + 1);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const progress = (i + (locked ? 1 : 0)) / puzzles.length;
  const fbColor = fb?.ok ? C.green : fb?.partial ? C.orange : C.red;

  if (intro && tip) return <Lecture tip={tip} title={title} accent={accent} steps={puzzles.length} onExit={onExit} onDone={() => setIntro(false)} />;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12 }}>
        <Pressable onPress={onExit} hitSlop={12}>
          <Cross size={24} color={C.faint} />
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
          {puzzles.map((_, k) => {
            const m = stats.current.marks[k];
            const col = m === undefined ? (k === i ? '#C9CCFF' : C.line) : m >= 1 ? C.accent : m > 0 ? C.orange : C.red;
            return <View key={k} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: col }} />;
          })}
        </View>
        <Text style={{ color: C.dim, fontFamily: F.bold, fontSize: 13 }}>{Math.min(puzzles.length, i + 1)}/{puzzles.length}</Text>
        <Animated.View style={{ opacity: comboAnim, transform: [{ scale: comboAnim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
          <Text style={{ color: C.gold, fontFamily: F.bold, fontSize: 13 }}>{combo} in a row</Text>
        </Animated.View>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 20, paddingBottom: 260 }} key={i}>
        <Text style={{ color: C.accent, fontFamily: F.bold, fontSize: 11, letterSpacing: 0.7, marginBottom: 10 }}>{((p as any).rv ? 'Review · ' : '') + (p.type === 'Lesson' ? title : p.type).toUpperCase()}</Text>
        {p.kind === 'mc' && <MCView p={p} width={width} selected={sel} setSelected={setSel} locked={locked} />}
        {p.kind === 'bug' && <BugView p={p} selected={sel} setSelected={setSel} locked={locked} />}
        {p.kind === 'replay' && <ReplayView p={p} width={width} onGraded={onReplay} />}
        {p.kind === 'chart' && <ChartTaskView p={p} width={width} onGraded={onChart} />}
      </ScrollView>

      {p.kind !== 'replay' && p.kind !== 'chart' && !fb && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: ins.bottom + 16, borderTopWidth: 1, borderColor: C.line, backgroundColor: C.bg }}>
          <Btn label="Check" disabled={sel === null} onPress={check} />
        </View>
      )}

      <Animated.View
        pointerEvents={fb ? 'auto' : 'none'}
        style={{
          position: 'absolute', left: 0, right: 0, bottom: 0,
          backgroundColor: fb?.ok ? '#E6F7EF' : fb?.partial ? '#FFF6E0' : '#FDECEC', borderTopWidth: 1, borderColor: fbColor + '59',
          borderTopLeftRadius: 24, borderTopRightRadius: 24,
          paddingHorizontal: 24, paddingTop: 20, paddingBottom: ins.bottom + 16, maxHeight: '62%',
          transform: [{ translateY: sheet.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }) }],
        }}
      >
        {fb && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <CoachRio size={34} mood={fb.ok ? 'happy' : 'sad'} />
              <Text style={{ color: fbColor, fontFamily: F.bold, fontSize: 17, lineHeight: 23, letterSpacing: -0.2, flex: 1 }}>{fb.head}</Text>
              {fb.delta !== null && (
                <Text style={{ color: fb.delta > 0 ? C.green : C.faint, fontFamily: F.bold, fontSize: 13 }}>
                  {fb.delta > 0 ? `+${fb.delta} RP` : '+0 RP'}
                </Text>
              )}
            </View>
            <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ paddingBottom: 6 }}>
              <RichText style={[T.body, { fontSize: 14.5, lineHeight: 21, color: C.dim }]} boldColor={C.txt}>
                {fb.body}
              </RichText>
            </ScrollView>
            <Btn label={i + 1 >= puzzles.length ? 'Finish' : fb.ok ? 'Continue' : 'Got it'} color={fbColor} textColor={fb.ok || fb.partial ? '#fff' : '#fff'} onPress={next} style={{ marginTop: 14 }} />
          </>
        )}
      </Animated.View>
    </View>
  );
}

/* ---------------- lecture: Coach Rio teaches before the quiz ---------------- */

function cardsFor(tip: Tip): LCard[] {
  if (tip.cards && tip.cards.length) return tip.cards;
  return [{ kicker: 'Key idea', title: tip.title, body: tip.points.map((p) => '• ' + p).join('\n\n') }];
}

function Lecture({ tip, title, accent, steps, onExit, onDone }: { tip: Tip; title: string; accent: string; steps: number; onExit: () => void; onDone: () => void }) {
  const ins = useSafeAreaInsets();
  const cards = cardsFor(tip);
  const [k, setK] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const c = cards[k];
  const last = k + 1 >= cards.length;
  const go = (d: number) => {
    haptic('tap');
    if (d > 0 && last) return onDone();
    const n = Math.max(0, k + d);
    Animated.timing(fade, { toValue: 0, duration: 110, useNativeDriver: true }).start(() => {
      setK(n);
      Animated.timing(fade, { toValue: 1, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    });
  };
  const lines = ['Let me show you something', 'Here\'s the idea', 'Look at this', 'Let\'s do the math', 'Watch out for this'];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12 }}>
        <Pressable onPress={onExit} hitSlop={12}>
          <Cross size={24} color={C.faint} />
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
          {cards.map((_, j) => (
            <View key={j} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: j <= k ? accent : C.line }} />
          ))}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 150 }}>
        <Animated.View style={{ opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
          <CoachLine line={cards.length > 1 ? lines[Math.min(k, lines.length - 1)] : 'Your trading coach'} />
          <View style={{ backgroundColor: C.card, borderRadius: 22, borderTopLeftRadius: 6, padding: 20 }}>
            <Text style={{ color: accent, fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.8 }}>{c.kicker.toUpperCase()}</Text>
            <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 25, lineHeight: 31, letterSpacing: -0.6, marginTop: 8 }}>{c.title}</Text>
            {c.body ? (
              <RichText style={{ color: '#2B2F36', fontFamily: F.reg, fontSize: 16.5, lineHeight: 25, marginTop: 12 }} boldColor={C.txt}>
                {c.body}
              </RichText>
            ) : null}
            {c.vs ? (
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                {([['bad', C.redSoft, C.red], ['good', C.greenSoft, C.green]] as const).map(([key, bg, fg]) => {
                  const v = c.vs![key];
                  return (
                    <View key={key} style={{ flex: 1, backgroundColor: bg, borderRadius: 16, padding: 14 }}>
                      <Text style={{ color: fg, fontFamily: F.bold, fontSize: 13 }}>{v[0]}</Text>
                      <Text style={{ color: fg, fontFamily: F.black, fontSize: 34, letterSpacing: -1, marginTop: 6 }}>{v[1]}</Text>
                      <Text style={{ color: C.dim, fontFamily: F.med, fontSize: 12.5, marginTop: 2 }}>{v[2]}</Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
            {c.math ? (
              <View style={{ backgroundColor: C.bg, borderRadius: 14, padding: 14, marginTop: 14, gap: 10 }}>
                {c.math.map(([l, v], j) => (
                  <View key={j} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                    <Text style={{ color: C.dim, fontFamily: F.med, fontSize: 14 }}>{l}</Text>
                    <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 14, flexShrink: 1, textAlign: 'right' }}>{v}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {c.after ? (
              <RichText style={{ color: '#2B2F36', fontFamily: F.reg, fontSize: 16, lineHeight: 24, marginTop: 14 }} boldColor={C.txt}>
                {c.after}
              </RichText>
            ) : null}
          </View>
          {last ? <Text style={[T.dim, { marginTop: 16, textAlign: 'center' }]}>Next: {steps} questions on {title.toLowerCase()}. Rio explains every answer.</Text> : null}
        </Animated.View>
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: ins.bottom + 16, backgroundColor: C.bg, flexDirection: 'row', gap: 10 }}>
        {k > 0 ? <Btn outline label="Back" onPress={() => go(-1)} style={{ width: 96 }} /> : null}
        <Btn label={last ? 'Start the questions' : 'Continue'} onPress={() => go(1)} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
