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

export type LessonResult = { correct: number; total: number; ratingDelta: number; bestCombo: number };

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
  const stats = useRef({ correct: 0, delta: 0, combo: 0, best: 0 });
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
    if (sel === null || p.kind === 'replay') return;
    if (p.kind === 'mc') {
      const score = p.partial ? p.partial(sel) : sel === p.ans ? 1 : 0;
      grade(score, p.why, p.rating, p.type);
    } else {
      grade(sel === p.bug ? 1 : 0, p.why, p.rating, p.type);
    }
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
      onDone({ correct: stats.current.correct, total: puzzles.length, ratingDelta: stats.current.delta, bestCombo: stats.current.best });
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
            <Cross size={26} color={C.faint} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Bar value={0} color={accent} />
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 140 }}>
          <Text style={[T.label, { color: accent, marginBottom: 10 }]}>Key idea · {title}</Text>
          <TipCard tip={tip} accent={accent} />
          <Text style={[T.dim, { marginTop: 16, textAlign: 'center' }]}>{puzzles.length} questions next. XP is based on how many you get right.</Text>
        </ScrollView>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: ins.bottom + 16, borderTopWidth: 2, borderColor: C.line, backgroundColor: C.bg }}>
          <Btn label="Got it, start" color={accent} dark="rgba(0,0,0,0.35)" onPress={() => setIntro(false)} />
        </View>
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12 }}>
        <Pressable onPress={onExit} hitSlop={12}>
          <Cross size={26} color={C.faint} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Bar value={progress} color={accent} />
        </View>
        <Animated.View style={{ opacity: comboAnim, transform: [{ scale: comboAnim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
          <Text style={{ color: C.gold, fontFamily: F.black, fontSize: 14 }}>{combo} IN A ROW</Text>
        </Animated.View>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 20, paddingBottom: 260 }} key={i}>
        <Text style={[T.label, { color: accent, marginBottom: 8 }]}>{p.type === 'Lesson' ? title : p.type}</Text>
        {p.kind === 'mc' && <MCView p={p} width={width} selected={sel} setSelected={setSel} locked={locked} />}
        {p.kind === 'bug' && <BugView p={p} selected={sel} setSelected={setSel} locked={locked} />}
        {p.kind === 'replay' && <ReplayView p={p} width={width} onGraded={onReplay} />}
      </ScrollView>

      {p.kind !== 'replay' && !fb && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: ins.bottom + 16, borderTopWidth: 2, borderColor: C.line, backgroundColor: C.bg }}>
          <Btn label="Check" disabled={sel === null} onPress={check} />
        </View>
      )}

      <Animated.View
        pointerEvents={fb ? 'auto' : 'none'}
        style={{
          position: 'absolute', left: 0, right: 0, bottom: 0,
          backgroundColor: fb?.ok ? '#132A10' : fb?.partial ? '#2E2010' : '#2C1018',
          borderTopLeftRadius: 24, borderTopRightRadius: 24,
          padding: 20, paddingBottom: ins.bottom + 16, maxHeight: '62%',
          transform: [{ translateY: sheet.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }) }],
        }}
      >
        {fb && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: fbColor, alignItems: 'center', justifyContent: 'center' }}>
                {fb.ok ? <Check size={22} /> : <Cross size={20} />}
              </View>
              <Text style={{ color: fbColor, fontFamily: F.black, fontSize: 22, flex: 1 }}>{fb.head}</Text>
              {fb.delta !== null && (
                <Text style={{ color: fb.delta >= 0 ? C.green : C.red, fontFamily: F.black, fontSize: 14 }}>
                  {fb.delta >= 0 ? '+' : ''}
                  {fb.delta.toFixed(0)} rating
                </Text>
              )}
            </View>
            <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ paddingBottom: 6 }}>
              <RichText style={[T.body, { fontSize: 15, color: '#E4E9FB' }]} boldColor="#fff">
                {fb.body}
              </RichText>
            </ScrollView>
            <Btn label={i + 1 >= puzzles.length ? 'Finish' : 'Continue'} color={fbColor} dark={fb.ok ? C.greenDark : fb.partial ? '#B86A00' : C.redDark} onPress={next} style={{ marginTop: 14 }} />
          </>
        )}
      </Animated.View>
    </View>
  );
}
