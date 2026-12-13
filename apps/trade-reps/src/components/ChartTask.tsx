import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { C, F } from '../theme';
import { Btn, Card, T, haptic } from './ui';
import { CandleChart } from './charts';
import { Candle, ChartTaskP, SEGS, atr } from '../content/puzzles';

export type ChartTaskResult = { score: number; why: string };
type Mark = { price: number; color: string; label: string };

const N = 45; // candles shown before the task
const FWD = 20; // candles played forward after the answer

/** Map a tap to a price / candle the same way CandleChart draws. */
function scale(c: Candle[], marks: Mark[], width: number, height: number) {
  let mx = Math.max(...c.map((x) => x[1]), ...marks.map((m) => m.price));
  let mn = Math.min(...c.map((x) => x[2]), ...marks.map((m) => m.price));
  const pad = (mx - mn) * 0.06;
  mx += pad;
  mn -= pad;
  const plotW = width - 26;
  return {
    price: (y: number) => mx - ((y - 6) / (height - 12)) * (mx - mn),
    index: (x: number) => Math.floor(x / (plotW / c.length)),
  };
}

const LEARN: Record<ChartTaskP['task'], string> = {
  green: 'A green candle closed higher than it opened. Buyers won that period.',
  red: 'A red candle closed lower than it opened. Sellers won that period.',
  support: 'Support is a floor: a price where buyers stepped in and price bounced more than once.',
  resistance: 'Resistance is a ceiling: a price where sellers kept pushing price back down.',
  stop: 'A stop-loss is where you admit you were wrong. For a buy, put it just below support, not inside the normal wiggle.',
  target: 'A take-profit locks in a win. Aim for about 2x what you risk (2R) so wins pay for losses.',
  trade: 'Your turn: pick a side, set a stop where the idea is wrong, and a target at least 1.5x your risk.',
};
const ASK: Record<ChartTaskP['task'], string> = {
  green: 'Tap any green candle.',
  red: 'Tap any red candle.',
  support: 'Tap the chart where you see support.',
  resistance: 'Tap the chart where you see resistance.',
  stop: "You're buying at the last price. Tap where your stop-loss goes.",
  target: 'Your stop is set. Tap where a 2R take-profit goes.',
  trade: 'Pick a side, then tap your stop, then your target.',
};

export default function ChartTaskView({ p, width, onGraded }: { p: ChartTaskP; width: number; onGraded: (r: ChartTaskResult) => void }) {
  const all = SEGS[p.seg].c;
  const base = all.slice(0, N);
  const hi = Math.max(...base.map((x) => x[1]));
  const lo = Math.min(...base.map((x) => x[2]));
  const range = hi - lo;
  const a = atr(base, 14);
  const entry0 = base[N - 1][3];
  const supLevel = Math.min(...base.slice(-15).map((x) => x[2]));
  const resLevel = Math.max(...base.slice(-15).map((x) => x[1]));

  const [shown, setShown] = useState(N);
  const [marks, setMarks] = useState<Mark[]>(() => {
    if (p.task === 'stop') return [{ price: entry0, color: '#E2E8F0', label: 'BUY' }, { price: supLevel, color: '#4CC9F0', label: 'SUP' }];
    if (p.task === 'target') {
      const st = supLevel - a * 0.3;
      return [{ price: entry0, color: '#E2E8F0', label: 'BUY' }, { price: st, color: C.red, label: 'SL' }, { price: entry0 + 3.2 * (entry0 - st), color: 'transparent', label: '' }];
    }
    return [];
  });
  const [side, setSide] = useState<'long' | 'short' | null>(p.task === 'trade' ? null : 'long');
  const [stopP, setStopP] = useState<number | null>(null);
  const [hint, setHint] = useState('');
  const [done, setDone] = useState(false);
  const pending = useRef<ChartTaskResult | null>(null);
  const ref = useRef<any>(null);
  const H = 210;
  const W = width - 24;
  const vis = all.slice(0, shown);

  // After answering, play the chart forward, then report.
  useEffect(() => {
    if (!done) return;
    if (shown >= Math.min(all.length, N + FWD)) {
      const r = pending.current;
      if (r) {
        pending.current = null;
        setTimeout(() => onGraded(r), 250);
      }
      return;
    }
    const t = setTimeout(() => setShown(shown + 1), 110);
    return () => clearTimeout(t);
  });

  const finish = (r: ChartTaskResult, play = true) => {
    pending.current = r;
    haptic(r.score >= 1 ? 'good' : 'bad');
    if (!play) setShown(Math.min(all.length, N + FWD));
    setDone(true);
  };

  const after = (lvl: number, below: boolean) => {
    const fwd = all.slice(N, N + FWD);
    const broke = below ? fwd.some((x) => x[3] < lvl) : fwd.some((x) => x[3] > lvl);
    return broke;
  };

  const onTap = (x: number, y: number) => {
    if (done) return;
    const sc = scale(vis, marks, W, H);
    const price = Math.max(lo - range * 0.5, Math.min(hi + range * 3, sc.price(y)));
    if (p.task === 'green' || p.task === 'red') {
      const i = sc.index(x);
      const cnd = base[Math.max(0, Math.min(N - 1, i))];
      const isGreen = cnd[3] >= cnd[0];
      const ok = p.task === 'green' ? isGreen : !isGreen;
      setMarks([{ price: cnd[3], color: isGreen ? C.green : C.red, label: '●' }]);
      finish({ score: ok ? 1 : 0, why: ok ? `Yes. That candle ${isGreen ? 'closed above its open' : 'closed below its open'}.` : `That one is ${isGreen ? 'green: it closed above its open' : 'red: it closed below its open'}. ${LEARN[p.task]}` }, false);
      return;
    }
    if (p.task === 'support' || p.task === 'resistance') {
      const isSup = p.task === 'support';
      setMarks([{ price, color: isSup ? '#4CC9F0' : C.gold, label: isSup ? 'SUP' : 'RES' }]);
      const ok = isSup ? price <= lo + range * 0.25 && price >= lo - range * 0.08 : price >= hi - range * 0.25 && price <= hi + range * 0.08;
      const broke = after(price, isSup);
      finish({
        score: ok ? 1 : 0,
        why:
          (ok ? `Good ${isSup ? 'floor' : 'ceiling'}: price turned there before.` : `Look ${isSup ? 'lower, where price stopped falling and bounced' : 'higher, where price kept getting rejected'}.`) +
          `\n\nWhat happened next: price ${broke ? `broke ${isSup ? 'below' : 'above'} your line. Levels fail sometimes, which is why you need a stop` : `respected your line`}.`,
      });
      return;
    }
    if (p.task === 'stop') {
      setMarks([...marks.filter((m) => m.label !== 'SL'), { price, color: C.red, label: 'SL' }]);
      let ok = false, why = '';
      if (price >= entry0) why = 'For a buy, the stop goes below your entry.';
      else if (price > supLevel) why = 'That is above support, inside the normal wiggle. A small dip would stop you out for no reason.';
      else if (supLevel - price > 2 * a) why = 'Too far below support. You would lose much more than needed when wrong.';
      else (ok = true), (why = 'Just under the floor. If price breaks it, your idea was wrong, and you are out with a small loss.');
      const hitStop = all.slice(N, N + FWD).some((x) => x[2] <= price);
      finish({ score: ok ? 1 : 0, why: why + `\n\nWhat happened next: ${hitStop ? 'price reached your stop.' : 'your stop was not touched.'}` });
      return;
    }
    if (p.task === 'target') {
      const st = marks.find((m) => m.label === 'SL')!.price;
      const want = entry0 + 2 * (entry0 - st);
      setMarks([...marks.filter((m) => m.label !== 'TP'), { price, color: C.green, label: 'TP' }]);
      const r = (price - entry0) / (entry0 - st);
      const ok = Math.abs(r - 2) <= 0.6;
      finish({ score: ok ? 1 : r > 1 && r < 4 ? 0.5 : 0, why: `Your target is ${r.toFixed(1)}R. ${ok ? 'Right around 2R. Win once and you cover two losses.' : `2R here is about $${Math.round(want).toLocaleString('en-US')}.`}` });
      return;
    }
    if (p.task === 'trade') {
      if (!side) return setHint('Pick Buy or Sell first.');
      const long = side === 'long';
      if (stopP == null) {
        if (long ? price >= entry0 : price <= entry0) return setHint(long ? 'For a buy, the stop goes below the price.' : 'For a short, the stop goes above the price.');
        setStopP(price);
        setMarks([{ price: entry0, color: '#E2E8F0', label: long ? 'BUY' : 'SELL' }, { price, color: C.red, label: 'SL' }]);
        setHint('Now tap your target.');
        return;
      }
      if (long ? price <= entry0 : price >= entry0) return setHint(long ? 'For a buy, the target goes above the price.' : 'For a short, the target goes below the price.');
      setMarks([...marks, { price, color: C.green, label: 'TP' }]);
      setHint('');
      const risk = Math.abs(entry0 - stopP);
      const rr = Math.abs(price - entry0) / risk;
      const tooTight = risk < a * 0.7;
      const checks: [string, boolean][] = [
        ['Stop outside the normal wiggle', !tooTight],
        ['Reward at least 1.5x the risk', rr >= 1.5],
      ];
      const score = checks.filter((c) => c[1]).length / checks.length;
      const fwd = all.slice(N, N + FWD);
      let out = 'neither level hit in the next 20 candles';
      for (const cd of fwd) {
        if (long ? cd[2] <= stopP : cd[1] >= stopP) { out = 'stopped out'; break; }
        if (long ? cd[1] >= price : cd[2] <= price) { out = 'target hit'; break; }
      }
      finish({ score: score >= 1 ? 1 : score, why: checks.map(([t, k]) => `${k ? '✓' : '✗'} ${t}`).join('\n') + `\nReward to risk: **${rr.toFixed(1)}R**\n\nWhat happened (luck, not graded): **${out}**.` });
    }
  };

  return (
    <View>
      <Card style={{ backgroundColor: '#12142A', borderColor: '#2E3370' }}>
        <Text style={[T.label, { color: C.accent }]}>Learn</Text>
        <Text style={{ color: C.txt, fontFamily: F.med, fontSize: 15, lineHeight: 22, marginTop: 4 }}>{LEARN[p.task]}</Text>
      </Card>
      <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 19, lineHeight: 26, marginTop: 16 }}>Do it: {ASK[p.task]}</Text>
      {p.task === 'trade' && !side ? (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Btn small color={C.greenDark} label="Buy / Long" style={{ flex: 1 }} onPress={() => { setSide('long'); setHint('Tap your stop-loss.'); }} />
          <Btn small color={C.redDark} label="Sell / Short" style={{ flex: 1 }} onPress={() => { setSide('short'); setHint('Tap your stop-loss.'); }} />
        </View>
      ) : null}
      {hint ? <Text style={{ color: C.gold, fontFamily: F.bold, marginTop: 10 }}>{hint}</Text> : null}
      <Card style={{ padding: 6, marginTop: 12 }}>
        <Pressable
          disabled={done}
          onPress={(e) => {
            const { pageX, pageY, locationX, locationY } = e.nativeEvent;
            ref.current?.measureInWindow((wx: number, wy: number) => {
              const x = typeof pageX === 'number' && !isNaN(pageX) ? pageX - wx : locationX;
              const y = typeof pageY === 'number' && !isNaN(pageY) ? pageY - wy : locationY;
              if (typeof x === 'number' && typeof y === 'number' && !isNaN(x) && !isNaN(y)) {
                haptic('tap');
                onTap(x - 6, y - 6);
              }
            });
          }}
        >
          <View ref={ref} pointerEvents="box-only" style={{ backgroundColor: C.bg2, borderRadius: 12, padding: 6 }}>
            <CandleChart c={vis} width={W} height={H} marks={marks} divider={done ? N : undefined} />
          </View>
        </Pressable>
        <Text style={[T.dim, { fontSize: 12, marginTop: 6, paddingHorizontal: 4 }]}>{done ? 'Playing forward: what really happened next' : 'Real past BTC chart · tap the chart'}</Text>
      </Card>
    </View>
  );
}
