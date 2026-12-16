import { Check, Cross } from './icons';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View, ScrollView } from 'react-native';
import { C, F } from '../theme';
import { Bug, MC, Replay, Visual, atr, pct, usd } from '../content/puzzles';
import { BigCandle, CandleChart, EquityChart } from './charts';
import { RichText, T, haptic, Btn } from './ui';

export function Visuals({ visuals, width }: { visuals?: Visual[]; width: number }) {
  if (!visuals) return null;
  return (
    <View style={{ gap: 12, marginTop: 14 }}>
      {visuals.map((v, i) => {
        if (v.kind === 'candle')
          return (
            <View key={i} style={{ alignItems: 'center', backgroundColor: C.bg2, borderRadius: 16, borderWidth: 1, borderColor: C.line, paddingVertical: 10 }}>
              <BigCandle o={v.o} h={v.h} l={v.l} c={v.c} />
            </View>
          );
        if (v.kind === 'candles')
          return (
            <View key={i} style={{ backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 12 }}>
              <CandleChart c={v.c} width={width - 24} height={150} ema={v.ema} marks={v.marks} />
              {v.caption && <Text style={[T.dim, { fontSize: 12, marginTop: 6 }]}>{v.caption}</Text>}
            </View>
          );
        if (v.kind === 'equity')
          return (
            <View key={i} style={{ backgroundColor: C.bg2, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 12 }}>
              <EquityChart is={v.is} oos={v.oos} width={width - 24} height={120} />
            </View>
          );
        return (
          <View key={i} style={{ backgroundColor: C.bg2, borderRadius: 16, borderWidth: 1, borderColor: C.line, overflow: 'hidden' }}>
            {v.rows.map(([k, val], j) => (
              <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: j ? 1 : 0, borderColor: C.line }}>
                <Text style={[T.dim, { flex: 1 }]}>{k}</Text>
                <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 14, flex: 1.2, textAlign: 'right' }}>{val}</Text>
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

export function Option({ label, state, onPress, index, tile }: { label: string; state: 'idle' | 'sel' | 'right' | 'wrong' | 'off'; onPress: () => void; index: number; tile?: boolean }) {
  const col = state === 'sel' ? C.accent : state === 'right' ? C.green : state === 'wrong' ? C.red : C.line;
  const bg = state === 'sel' ? C.accentSoft : state === 'wrong' ? C.redSoft : C.card;
  const strong = state === 'right' || state === 'wrong' || state === 'sel';
  const letter = 'ABCDEF'[index];
  const badgeBg = state === 'wrong' ? C.red : state === 'right' ? C.greenSoft : state === 'sel' ? C.accent : C.cardHi;
  if (tile)
    return (
      <Pressable onPress={onPress} disabled={state === 'off' || state === 'right' || state === 'wrong'} style={({ pressed }) => ({ width: '48.5%', opacity: pressed ? 0.85 : 1 })}>
        <View style={{ borderWidth: strong ? 2 : 1, borderColor: strong ? col : C.line, backgroundColor: state === 'idle' || state === 'off' ? '#fff' : bg, borderRadius: 20, padding: 14, minHeight: 104, justifyContent: 'space-between', shadowColor: '#14163A', shadowOpacity: state === 'idle' ? 0.05 : 0, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: badgeBg, alignItems: 'center', justifyContent: 'center' }}>
            {state === 'wrong' ? <Cross size={12} color="#fff" /> : state === 'right' ? <Check size={13} color={C.green} /> : (
              <Text style={{ color: state === 'sel' ? '#fff' : C.dim, fontFamily: F.bold, fontSize: 12.5 }}>{letter}</Text>
            )}
          </View>
          <Text style={{ color: state === 'off' ? C.faint : C.txt, fontFamily: F.bold, fontSize: 15.5, lineHeight: 20, marginTop: 10 }}>{label}</Text>
        </View>
      </Pressable>
    );
  return (
    <Pressable onPress={onPress} disabled={state === 'off' || state === 'right' || state === 'wrong'} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <View style={{ borderWidth: strong ? 2 : 1, borderColor: strong ? col : C.line, backgroundColor: state === 'idle' || state === 'off' ? '#fff' : bg, borderRadius: 18, paddingVertical: 15, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: badgeBg, alignItems: 'center', justifyContent: 'center' }}>
          {state === 'wrong' ? <Cross size={12} color="#fff" /> : state === 'right' ? <Check size={13} color={C.green} /> : (
            <Text style={{ color: state === 'sel' ? '#fff' : C.dim, fontFamily: F.bold, fontSize: 12 }}>{letter}</Text>
          )}
        </View>
        <Text style={{ color: state === 'off' ? C.dim : C.txt, fontFamily: strong ? F.bold : F.med, fontSize: 15, lineHeight: 21, flex: 1 }}>{label}</Text>
        {state === 'right' ? <Text style={{ color: C.green, fontFamily: F.bold, fontSize: 12 }}>Answer</Text> : null}
      </View>
    </Pressable>
  );
}

export function MCView({ p, width, selected, setSelected, locked }: { p: MC; width: number; selected: number | null; setSelected: (i: number) => void; locked: boolean }) {
  return (
    <View>
      <View style={{ backgroundColor: '#fff', borderRadius: 24, padding: 18, shadowColor: '#14163A', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }}>
        <RichText style={[T.body, { fontSize: 21, lineHeight: 28, fontFamily: F.bold, color: C.txt, letterSpacing: -0.4 }]} boldColor={C.accentDark}>{p.q}</RichText>
        <Visuals visuals={p.visuals} width={width - 36} />
      </View>
      {(() => {
        const tile = p.opts.length === 4 && p.opts.every((o) => o.length <= 24);
        return (
          <View style={{ gap: tile ? 10 : 10, marginTop: 16, flexDirection: tile ? 'row' : 'column', flexWrap: tile ? 'wrap' : 'nowrap', justifyContent: 'space-between' }}>
            {p.opts.map((o, i) => {
              let st: any = selected === i ? 'sel' : 'idle';
              if (locked) st = i === p.ans ? 'right' : i === selected ? 'wrong' : 'off';
              return <Option key={i} index={i} label={o} tile={tile} state={st} onPress={() => { haptic('tap'); setSelected(i); }} />;
            })}
          </View>
        );
      })()}
    </View>
  );
}

export function BugView({ p, selected, setSelected, locked }: { p: Bug; selected: number | null; setSelected: (i: number) => void; locked: boolean }) {
  return (
    <View>
      <Text style={[T.h2, { fontSize: 19 }]}>{p.title}</Text>
      <Text style={[T.body, { marginTop: 6 }]}>This code looks fine but makes the results look better than reality. Tap the line with the bug.</Text>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 8, marginTop: 14, borderWidth: 1, borderColor: C.line }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            {p.code.map((l, i) => {
              const isSel = selected === i;
              const right = locked && i === p.bug;
              const wrong = locked && isSel && i !== p.bug;
              return (
                <Pressable key={i} disabled={locked} onPress={() => { haptic('tap'); setSelected(i); }}>
                  <View style={{ flexDirection: 'row', paddingVertical: 8, paddingRight: 16, backgroundColor: right ? C.greenSoft : wrong ? C.redSoft : isSel ? C.accentSoft : 'transparent', borderLeftWidth: 3, borderColor: right ? C.green : wrong ? C.red : isSel ? C.accent : 'transparent' }}>
                    <Text style={{ color: C.faint, fontFamily: 'monospace', width: 30, textAlign: 'right', marginRight: 10, fontSize: 12 }}>{i + 1}</Text>
                    <Text style={{ color: '#D7E0FF', fontFamily: 'monospace', fontSize: 12.5 }}>{l}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

export function Stepper({ label, value, onChange, min, max, step, fmt, hint }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; fmt: (v: number) => string; hint?: string }) {
  const set = (v: number) => {
    haptic('tap');
    onChange(Math.min(max, Math.max(min, +v.toFixed(2))));
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
      <View style={{ flex: 1 }}>
        <Text style={T.label}>{label}</Text>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 20, lineHeight: 26 }}>{fmt(value)}</Text>
        {hint ? <Text style={[T.dim, { fontSize: 12 }]}>{hint}</Text> : null}
      </View>
      <Btn label="−" small outline onPress={() => set(value - step)} style={{ width: 52 }} />
      <Btn label="+" small outline onPress={() => set(value + step)} style={{ width: 52 }} />
    </View>
  );
}

export type ReplayResult = { score: number | null; checks: [string, boolean][]; outcome: string };

export function ReplayView({ p, width, onGraded }: { p: Replay; width: number; onGraded: (r: ReplayResult) => void }) {
  const c = p.seg.c;
  const hist = c.slice(0, 60);
  const A = atr(hist, 14);
  const last = hist[59][3];
  const atrPct = (A / last) * 100;
  const [dir, setDir] = useState<number | null>(null);
  const [risk, setRisk] = useState(3);
  const [stop, setStop] = useState(+Math.max(0.1, Math.min(4, atrPct * 0.6)).toFixed(1));
  const [tgt, setTgt] = useState(1);
  const [shown, setShown] = useState(60);
  const [playing, setPlaying] = useState(false);
  const [plan, setPlan] = useState<{ entry: number; stop: number; target: number } | null>(null);
  const [warn, setWarn] = useState('');
  const timer = useRef<any>(null);
  useEffect(() => () => clearInterval(timer.current), []);
  const pos = (1000 * risk) / 100 / (stop / 100);

  const go = () => {
    if (dir === null) {
      setWarn('Pick Long, Short or No trade first.');
      haptic('bad');
      return;
    }
    setWarn('');
    const pl = dir !== 0 ? { entry: last, stop: last * (1 - (dir * stop) / 100), target: last * (1 + (dir * stop * tgt) / 100) } : null;
    setPlan(pl);
    const checks: [string, boolean][] = [];
    if (dir === 0) checks.push(['You chose not to trade. Skipping is a valid decision, so it passes, but only planned trades change your rating.', true]);
    else {
      checks.push([`Risk ${risk}% ${risk <= 2 ? 'is within' : 'is above'} the 1 to 2% ceiling`, risk <= 2]);
      checks.push([`Stop is ${(stop / atrPct).toFixed(1)}× the typical candle range ${stop / atrPct >= 1 ? '(outside normal noise)' : '(inside normal noise, random wiggles will hit it)'}`, stop / atrPct >= 1]);
      checks.push([`Stop ${stop / atrPct <= 6 ? 'is not absurdly wide' : 'is over 6× the range, so the target is unrealistic in 5 hours'}`, stop / atrPct <= 6]);
      checks.push([`Target is ${tgt}R ${tgt >= 1.5 ? '(a win pays more than a loss costs)' : '(wins are too small versus losses)'}`, tgt >= 1.5]);
      checks.push([pos <= 1000 ? 'No leverage needed' : pos <= 3000 ? `Leverage ${(pos / 1000).toFixed(1)}× (under 3×, acceptable)` : `Leverage ${(pos / 1000).toFixed(1)}× (over 3×, one bad fill hurts a lot)`, pos <= 3000]);
    }
    const score = dir === 0 ? null : checks.filter((x) => x[1]).length / checks.length;
    setPlaying(true);
    let i = 60;
    let res: { R: number; txt: string } | null = null;
    timer.current = setInterval(() => {
      if (pl && !res) {
        const [, h, l] = c[i];
        const hitS = dir! > 0 ? l <= pl.stop : h >= pl.stop;
        const hitT = dir! > 0 ? h >= pl.target : l <= pl.target;
        if (hitS) res = { R: -1, txt: 'Stopped out' };
        else if (hitT) res = { R: tgt, txt: 'Target hit' };
      }
      i++;
      setShown(i);
      if (i >= c.length) {
        clearInterval(timer.current);
        let outcome = 'No position, so nothing won or lost.';
        if (pl) {
          if (!res) {
            const fin = c[c.length - 1][3];
            res = { R: (dir! * (fin / last - 1) * 100) / stop, txt: 'Time ran out, closed at market' };
          }
          outcome = `${res.txt}: ${res.R >= 0 ? '+' : ''}${res.R.toFixed(2)}R = ${usd((res.R * 1000 * risk) / 100)}`;
        }
        onGraded({ score, checks, outcome });
      }
    }, 55);
  };

  return (
    <View>
      <Text style={[T.h2, { fontSize: 19 }]}>Plan before the chart moves</Text>
      <Text style={[T.body, { marginTop: 6 }]}>
        Real BTC 15-minute candles from {new Date(p.seg.t * 1000).toISOString().slice(0, 10)}. Account: $1,000. Set your plan, then watch the next 5 hours. You are graded on the plan, not the profit.
      </Text>
      <View style={{ backgroundColor: C.bg2, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 10, marginTop: 12 }}>
        <CandleChart c={c} width={width - 20} height={190} shown={shown} plan={plan} divider={60} dimAfter={60} />
        <Text style={[T.dim, { fontSize: 12, marginTop: 4 }]}>Typical 15m range lately: {pct(atrPct)} of price</Text>
      </View>
      {!playing && (
        <View style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[
              [1, 'Long', C.green],
              [-1, 'Short', C.red],
              [0, 'No trade', C.dim],
            ].map(([d, l, col]) => (
              <Pressable key={l as string} style={{ flex: 1 }} onPress={() => { haptic('tap'); setDir(d as number); }}>
                <View style={{ borderWidth: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', borderColor: dir === d ? (col as string) : C.line, backgroundColor: dir === d ? C.cardHi : C.card }}>
                  <Text style={{ color: dir === d ? (col as string) : C.txt, fontFamily: F.bold, fontSize: 15 }}>{l}</Text>
                </View>
              </Pressable>
            ))}
          </View>
          {dir !== 0 && (
            <View style={{ marginTop: 6 }}>
              <Stepper label="Risk per trade" value={risk} onChange={setRisk} min={0.25} max={5} step={0.25} fmt={(v) => v + '%'} hint={`Max loss ${usd((1000 * risk) / 100)}`} />
              <Stepper label="Stop distance" value={stop} onChange={setStop} min={0.1} max={4} step={0.1} fmt={(v) => v + '%'} hint={`${(stop / atrPct).toFixed(1)}× the typical range`} />
              <Stepper label="Target (× your risk)" value={tgt} onChange={setTgt} min={0.5} max={5} step={0.25} fmt={(v) => v + 'R'} hint={`${pct(stop * tgt)} move`} />
              <Text style={[T.dim, { marginTop: 2 }]}>
                Position size: <Text style={{ color: C.txt, fontFamily: F.black }}>{usd(pos)}</Text>
                {pos > 1000 ? <Text style={{ color: C.orange }}> (needs {(pos / 1000).toFixed(1)}× leverage)</Text> : null}
              </Text>
            </View>
          )}
          {warn ? <Text style={{ color: C.red, fontFamily: F.bold, marginTop: 8 }}>{warn}</Text> : null}
          <Btn label="Lock plan and play" onPress={go} style={{ marginTop: 14 }} />
        </View>
      )}
    </View>
  );
}
