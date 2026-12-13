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
type Answers = { coins: string[]; style: string[]; strategies: string[]; level: string[]; struggles: string[]; minutes: string[] };

const QS: Q[] = [
  {
    k: 'coins', multi: true, title: 'What do you want to trade?', sub: 'Pick all that apply.',
    opts: [
      { v: 'btc', t: 'Bitcoin' }, { v: 'eth', t: 'Ethereum' }, { v: 'sol', t: 'Solana' },
      { v: 'alts', t: 'Altcoins and meme coins' }, { v: 'all', t: 'A bit of everything' },
    ],
  },
  {
    k: 'style', title: 'How do you want to trade?', sub: 'This sets which timeframes you practice on.',
    opts: [
      { v: 'scalp', t: 'Scalping', d: 'In and out within minutes' },
      { v: 'day', t: 'Day trading', d: 'Trades that close the same day' },
      { v: 'swing', t: 'Swing trading', d: 'Hold for days to weeks' },
      { v: 'long', t: 'Long-term investing', d: 'Buy and hold for months' },
      { v: 'unsure', t: "I'm not sure yet", d: "We'll help you find your style" },
    ],
  },
  {
    k: 'strategies', multi: true, title: 'Which strategies interest you?', sub: 'Pick all that apply.',
    opts: [
      { v: 'trend', t: 'Trend following', d: 'Moving averages, riding the trend' },
      { v: 'breakout', t: 'Breakouts', d: 'Buying when price breaks a level' },
      { v: 'dip', t: 'Buying the dip', d: 'Crash bounces and pullbacks' },
      { v: 'sr', t: 'Support and resistance', d: 'Trading key price levels' },
      { v: 'candles', t: 'Candlestick patterns', d: 'Reading what each candle says' },
      { v: 'unsure', t: 'Not sure yet' },
    ],
  },
  {
    k: 'level', title: 'How much do you know about trading?',
    opts: [
      { v: 'beginner', t: "I'm new to trading", d: 'Start from candles and stop-losses' },
      { v: 'intermediate', t: 'I know the basics', d: 'Skip to fees, the math and strategy drills' },
      { v: 'advanced', t: 'I trade already', d: 'Jump to backtest judging and plan replays' },
    ],
  },
  {
    k: 'struggles', multi: true, title: "What's holding you back?", sub: 'Be honest. Your plan focuses here first.',
    opts: [
      { v: 'risk', t: 'Sizing and risk', d: 'How much to put in each trade' },
      { v: 'fees', t: 'Fees eat my profits' },
      { v: 'emotion', t: 'Emotional trades', d: 'FOMO, revenge trades, panic sells' },
      { v: 'testing', t: "I don't know if my strategy works" },
      { v: 'start', t: "I don't know where to start" },
    ],
  },
  {
    k: 'minutes', title: 'How much time can you train each day?',
    opts: [
      { v: '5', t: '5 minutes', d: 'Casual' }, { v: '10', t: '10 minutes', d: 'Regular' },
      { v: '20', t: '20 minutes', d: 'Serious' }, { v: '30', t: '30 minutes', d: 'All in' },
    ],
  },
];

const STRAT_NAME: Record<string, string> = { trend: 'Trend filter drills', breakout: 'Breakout plan replays', dip: 'Crash-bounce sizing', sr: 'Level-based plan replays', candles: 'Candle reading', unsure: 'Strategy sampler' };
const FOCUS_NAME: Record<string, string> = { risk: 'Position sizing', fees: 'Fees and break-even math', emotion: 'Plan-first replays', testing: 'Judging backtests', start: 'Chart basics' };
const STYLE_NAME: Record<string, string> = { scalp: 'Scalper', day: 'Day trader', swing: 'Swing trader', long: 'Long-term investor', unsure: 'Explorer' };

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
  const STEPS = ['Reading your answers', 'Matching drills to your strategies', 'Picking your starting point', 'Setting your daily goal'];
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
          <Circle cx={85} cy={85} r={R} stroke="#1C1F26" strokeWidth={10} fill="none" />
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
  const drills = (a.strategies.length ? a.strategies : ['unsure']).map((x) => STRAT_NAME[x]);
  const rows: [string, string][] = [
    ['Your style', STYLE_NAME[a.style[0]] || 'Explorer'],
    ['Start at', `Unit ${start.n}: ${start.title}`],
    ['Focus first', focus.length ? focus.slice(0, 2).join(', ') : 'Chart basics'],
    ['Strategy drills', drills.slice(0, 2).join(', ')],
    ['Daily goal', `${a.minutes[0] || 10} min a day + Daily 5`],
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
          <Text style={[T.dim, { fontSize: 15, marginTop: 6 }]}>Built from your answers. You can change it any time.</Text>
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
  const [a, setA] = useState<Answers>({ coins: [], style: [], strategies: [], level: [], struggles: [], minutes: [] });
  if (step === -1) return <WelcomeHero onStart={() => setStep(0)} />;
  if (step === QS.length) return <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}><Building onDone={() => setStep(QS.length + 1)} /></View>;
  if (step === QS.length + 1)
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
        <PlanReveal
          a={a}
          onNext={() =>
            onDone(
              { coins: a.coins, style: a.style[0] || 'unsure', strategies: a.strategies, struggles: a.struggles, minutes: +(a.minutes[0] || 10) },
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
