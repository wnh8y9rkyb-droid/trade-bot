import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { C, F } from '../theme';
import { Bar, Btn, Card, FadeUp, Pop, T, haptic } from '../components/ui';
import { Level, Profile } from '../store';
import { UNITS, LEVEL_START } from '../content/course';
import { Check } from '../components/icons';
import WelcomeHero from './WelcomeScreen';

type Q = { k: keyof Answers; title: string; sub?: string; multi?: boolean; opts: { v: string; t: string; d?: string }[] };
type Answers = { level: string[]; goal: string[]; regret: string[]; struggles: string[]; future: string[]; minutes: string[] };

const QS: Q[] = [
  {
    k: 'level', title: 'How much trading experience do you have?', sub: "We'll start you in the right place.",
    opts: [
      { v: 'beginner', t: "I'm brand new", d: "Never placed a trade, or just a few" },
      { v: 'intermediate', t: 'I know the basics', d: "I've traded, but not with a real plan" },
      { v: 'advanced', t: 'I trade already', d: 'I want to sharpen and test my edge' },
    ],
  },
  {
    k: 'goal', title: 'What do you want trading to do for you?', sub: 'Pick the one that matters most.',
    opts: [
      { v: 'income', t: 'Build a side income someday', d: 'Grow slowly, the right way' },
      { v: 'stop', t: 'Stop losing money on bad trades' },
      { v: 'understand', t: 'Finally understand the charts' },
      { v: 'prove', t: 'Prove a strategy before I risk money' },
      { v: 'fulltime', t: 'Become a full-time trader one day' },
    ],
  },
  {
    k: 'regret', title: 'Have you ever lost money on a trade you regret?', sub: "No judgment. Almost every trader has.",
    opts: [
      { v: 'often', t: 'Yes, more than once' },
      { v: 'once', t: 'Once or twice' },
      { v: 'not_yet', t: "Not yet, and I'd like to keep it that way" },
    ],
  },
  {
    k: 'struggles', multi: true, title: 'What usually gets in your way?', sub: 'Pick all that apply. Your plan works on these first.',
    opts: [
      { v: 'emotion', t: 'FOMO and emotional trades', d: 'Chasing pumps, revenge trades, panic sells' },
      { v: 'risk', t: 'Putting too much into one trade' },
      { v: 'plan', t: 'Trading without a plan' },
      { v: 'fees', t: 'Fees eating my profits' },
      { v: 'start', t: "I don't know where to start" },
    ],
  },
  {
    k: 'future', title: 'Who do you want to be in 6 months?', sub: 'This is the trader your plan is built to grow.',
    opts: [
      { v: 'calm', t: 'Calm and disciplined', d: 'I follow my plan, even when it is hard' },
      { v: 'numbers', t: 'Someone who knows their numbers', d: 'Risk, fees and odds on every trade' },
      { v: 'tested', t: 'Someone with a tested strategy', d: 'Proven on data before real money' },
      { v: 'confident', t: 'Confident enough to start small', d: 'Ready for a first careful real trade' },
    ],
  },
  {
    k: 'minutes', title: 'How much time will you give your future self each day?',
    opts: [
      { v: '5', t: '5 minutes', d: 'Casual' }, { v: '10', t: '10 minutes', d: 'Regular' },
      { v: '20', t: '20 minutes', d: 'Serious' }, { v: '30', t: '30 minutes', d: 'All in' },
    ],
  },
];

const FOCUS_NAME: Record<string, string> = { risk: 'Position sizing', fees: 'Fees and break-even math', emotion: 'Plan-first replays', plan: 'Writing a trade plan', start: 'Chart basics' };
const GOAL_NAME: Record<string, string> = { income: 'Build a side income', stop: 'Stop losing on bad trades', understand: 'Understand the charts', prove: 'Prove a strategy first', fulltime: 'Go full-time one day' };
const FUTURE_NAME: Record<string, string> = { calm: 'Calm and disciplined', numbers: 'Knows their numbers', tested: 'Has a tested strategy', confident: 'Ready to start small' };

function Option({ on, multi, t, d, onPress }: { on: boolean; multi?: boolean; t: string; d?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: d ? 14 : 16, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: on ? C.accent : C.line, backgroundColor: on ? C.accentSoft : C.card }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 16 }}>{t}</Text>
          {d ? <Text style={[T.dim, { marginTop: 2 }]}>{d}</Text> : null}
        </View>
        {multi ? (
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: on ? 0 : 1.5, borderColor: C.faint, backgroundColor: on ? C.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {on ? <Check size={14} /> : null}
          </View>
        ) : (
          <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 7 : 1.5, borderColor: on ? C.accent : C.faint }} />
        )}
      </View>
    </Pressable>
  );
}

function Building({ onDone }: { onDone: () => void }) {
  const STEPS = ['Reading your answers', 'Finding what holds you back', 'Picking your starting point', 'Building your daily habit'];
  const [pct, setPct] = useState(0);
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true })).start();
    const t0 = Date.now();
    const id = setInterval(() => {
      const p = Math.min(100, Math.round(((Date.now() - t0) / 5200) * 100));
      setPct(p);
      if (p >= 100) {
        clearInterval(id);
        haptic('good');
        setTimeout(onDone, 450);
      }
    }, 50);
    return () => clearInterval(id);
  }, []);
  const R = 70, L = 2 * Math.PI * R;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 }}>
      <View style={{ width: 170, height: 170, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={170} height={170} style={{ position: 'absolute' }}>
          <Circle cx={85} cy={85} r={R} stroke="#E8EAEE" strokeWidth={10} fill="none" />
          <Circle cx={85} cy={85} r={R} stroke={C.accent} strokeWidth={10} fill="none" strokeLinecap="round" strokeDasharray={`${L}`} strokeDashoffset={L * (1 - pct / 100)} transform="rotate(-90 85 85)" />
        </Svg>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 40, lineHeight: 48 }}>{pct}%</Text>
      </View>
      <Text style={[T.h1, { textAlign: 'center', marginTop: 28 }]}>Making your plan</Text>
      <View style={{ gap: 14, marginTop: 26, alignSelf: 'stretch' }}>
        {STEPS.map((st, i) => {
          const done = pct >= (i + 1) * 25;
          const active = !done && pct >= i * 25;
          return (
            <View key={st} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: done || active ? 1 : 0.35 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: done ? C.green : 'transparent', borderWidth: done ? 0 : 1.5, borderColor: active ? C.accent : C.faint, alignItems: 'center', justifyContent: 'center' }}>
                {done ? <Check size={14} /> : active ? <Animated.View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.accent, transform: [{ scale: spin.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 1, 0.6] }) }] }} /> : null}
              </View>
              <Text style={{ color: C.txt, fontFamily: F.med, fontSize: 15.5 }}>{st}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function PlanReveal({ a, onNext }: { a: Answers; onNext: () => void }) {
  const ins = useSafeAreaInsets();
  const lvl = (a.level[0] || 'beginner') as Level;
  const start = UNITS[LEVEL_START[lvl]] || UNITS[0];
  const focus = a.struggles.map((x) => FOCUS_NAME[x]).filter(Boolean);
  const rows: [string, string][] = [
    ['Your goal', GOAL_NAME[a.goal[0]] || 'Trade with a plan'],
    ['In 6 months', FUTURE_NAME[a.future[0]] || 'Calm and disciplined'],
    ['Start at', `Unit ${start.n}: ${start.title}`],
    ['Focus first', focus.length ? focus.slice(0, 2).join(', ') : 'Chart basics'],
    ['Daily habit', `${a.minutes[0] || 10} min a day + Daily 5`],
  ];
  return (
    <View style={{ flex: 1, paddingBottom: ins.bottom + 20 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 30, paddingBottom: 20 }}>
        <Pop>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Check size={30} color={C.green} />
          </View>
        </Pop>
        <FadeUp delay={100}>
          <Text style={[T.h1, { marginTop: 18 }]}>Your plan is ready</Text>
          <Text style={[T.dim, { fontSize: 15, marginTop: 6 }]}>Built around the trader you want to become. You can change it any time.</Text>
        </FadeUp>
        <FadeUp delay={250}>
          <Card style={{ marginTop: 22, padding: 0 }}>
            {rows.map(([k, v], i) => (
              <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                <Text style={[T.dim, { fontSize: 14 }]}>{k}</Text>
                <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 14, flexShrink: 1, textAlign: 'right' }}>{v}</Text>
              </View>
            ))}
          </Card>
        </FadeUp>
        <FadeUp delay={400}>
          <Text style={[T.dim, { fontSize: 12.5, marginTop: 14 }]}>Practice only. No real money, not financial advice.</Text>
        </FadeUp>
      </ScrollView>
      <View style={{ paddingHorizontal: 22 }}>
        <Btn label="Save my plan" onPress={onNext} />
      </View>
    </View>
  );
}

export default function Onboarding({ onDone }: { onDone: (p: Profile, l: Level) => void }) {
  const ins = useSafeAreaInsets();
  const [step, setStep] = useState(-1); // -1 hero, 0..QS-1 questions, QS = building, QS+1 = reveal
  const [a, setA] = useState<Answers>({ level: [], goal: [], regret: [], struggles: [], future: [], minutes: [] });
  if (step === -1) return <WelcomeHero onStart={() => setStep(0)} />;
  if (step === QS.length) return <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}><Building onDone={() => setStep(QS.length + 1)} /></View>;
  if (step === QS.length + 1)
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
        <PlanReveal
          a={a}
          onNext={() =>
            onDone(
              { coins: [], style: 'unsure', strategies: [], struggles: a.struggles, minutes: +(a.minutes[0] || 10), goal: a.goal[0], future: a.future[0], regret: a.regret[0] },
              (a.level[0] || 'beginner') as Level,
            )
          }
        />
      </View>
    );
  const q = QS[step];
  const sel = a[q.k];
  const toggle = (v: string) => {
    haptic('tap');
    if (!q.multi) {
      setA({ ...a, [q.k]: [v] });
      setTimeout(() => setStep((s) => s + 1), 220);
      return;
    }
    setA({ ...a, [q.k]: sel.includes(v) ? sel.filter((x) => x !== v) : [...sel, v] });
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top + 12, paddingBottom: ins.bottom + 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 22 }}>
        <Pressable hitSlop={12} onPress={() => setStep(step - 1)}>
          <Text style={{ color: C.dim, fontFamily: F.bold, fontSize: 22, lineHeight: 26 }}>‹</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Bar value={(step + 1) / (QS.length + 1)} />
        </View>
      </View>
      <ScrollView key={step} contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 22, paddingBottom: 20 }}>
        <FadeUp>
          <Text style={T.h1}>{q.title}</Text>
          {q.sub ? <Text style={[T.dim, { marginTop: 6, fontSize: 15 }]}>{q.sub}</Text> : null}
        </FadeUp>
        <View style={{ gap: 10, marginTop: 22 }}>
          {q.opts.map((o, i) => (
            <FadeUp key={o.v} delay={60 + i * 50}>
              <Option on={sel.includes(o.v)} multi={q.multi} t={o.t} d={o.d} onPress={() => toggle(o.v)} />
            </FadeUp>
          ))}
        </View>
      </ScrollView>
      {q.multi ? (
        <View style={{ paddingHorizontal: 22 }}>
          <Btn label="Continue" disabled={!sel.length} onPress={() => setStep(step + 1)} />
        </View>
      ) : null}
    </View>
  );
}
