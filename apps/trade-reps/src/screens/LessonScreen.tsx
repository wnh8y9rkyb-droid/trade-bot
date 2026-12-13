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
import { Tip } from '../content/course';
import { TipCard } from '../components/TipCard';

export type LessonResult = { correct: number; total: number; ratingDelta: number; bestCombo: number; marks?: number[] };

const PRAISE = ['Nice!', 'Great job!', 'Correct!', 'Sharp!', 'You got it!', 'Clean!'];

export default function LessonScreen({ title, puzzles, onExit, onDone, accent = C.green, tip }: { title: string; puzzles: Puzzle[]; onExit: () => void; onDone: (r: LessonResult) => void; accent?: string; tip?: Tip }) {
  const [intro, setIntro] = useState(!!tip);
  const ins = useSafeAreaInsets();
  const width = Math.min(Dimensions.get('window').width, 520) - 40;
  const { answer } = useStore();
  const [i, setI] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [fb, setFb] = useState<{ ok: boolean; partial?: boolean; head: string; body: string; delta: number | null } | null>(null);
  const [replayDone, setReplayDone] = useState(false);
  const stats = useRef({ correct: 0, delta: 0, combo: 0, best: 0, marks: [] as number[] });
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
      onDone({ correct: stats.current.correct, total: puzzles.length, ratingDelta: stats.current.delta, bestCombo: stats.current.best, marks: stats.current.marks });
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

  if (intro && tip)
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12 }}>
          <Pressable onPress={onExit} hitSlop={12}>
            <Cross size={24} color={C.faint} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Bar value={0} color={accent} />
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 140 }}>
          <Text style={[T.label, { color: accent, marginBottom: 10 }]}>Key idea · {title}</Text>
          <TipCard tip={tip} accent={accent} />
          <Text style={[T.dim, { marginTop: 16, textAlign: 'center' }]}>{puzzles.length} steps next, including hands-on chart practice. XP is based on how many you get right.</Text>
        </ScrollView>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: ins.bottom + 16, borderTopWidth: 1, borderColor: C.line, backgroundColor: C.bg }}>
          <Btn label="Got it, start" onPress={() => setIntro(false)} />
        </View>
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12 }}>
        <Pressable onPress={onExit} hitSlop={12}>
          <Cross size={24} color={C.faint} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Bar value={progress} color={accent} />
        </View>
        <Animated.View style={{ opacity: comboAnim, transform: [{ scale: comboAnim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
          <Text style={{ color: C.gold, fontFamily: F.bold, fontSize: 13 }}>{combo} in a row</Text>
        </Animated.View>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 20, paddingBottom: 260 }} key={i}>
        <Text style={[T.label, { color: accent, marginBottom: 8 }]}>{p.type === 'Lesson' ? title : p.type}</Text>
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
          backgroundColor: C.card, borderTopWidth: 2, borderColor: fbColor,
          borderTopLeftRadius: 22, borderTopRightRadius: 22,
          padding: 20, paddingBottom: ins.bottom + 16, maxHeight: '62%',
          transform: [{ translateY: sheet.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }) }],
        }}
      >
        {fb && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: fbColor, alignItems: 'center', justifyContent: 'center' }}>
                {fb.ok ? <Check size={19} color="#0A0B0E" /> : <Cross size={17} color="#0A0B0E" />}
              </View>
              <Text style={{ color: fbColor, fontFamily: F.black, fontSize: 21, lineHeight: 28, flex: 1 }}>{fb.head}</Text>
              {fb.delta !== null && (
                <Text style={{ color: fb.delta > 0 ? C.green : C.faint, fontFamily: F.bold, fontSize: 13 }}>
                  {fb.delta > 0 ? `+${fb.delta} RP` : '+0 RP'}
                </Text>
              )}
            </View>
            <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ paddingBottom: 6 }}>
              <RichText style={[T.body, { fontSize: 15, lineHeight: 22, color: '#D5D8DF' }]} boldColor="#fff">
                {fb.body}
              </RichText>
            </ScrollView>
            <Btn label={i + 1 >= puzzles.length ? 'Finish' : 'Continue'} color={fbColor} textColor="#0A0B0E" onPress={next} style={{ marginTop: 14 }} />
          </>
        )}
      </Animated.View>
    </View>
  );
}
