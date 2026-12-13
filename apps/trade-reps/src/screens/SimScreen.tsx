import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions, Pressable, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { C, F } from '../theme';
import { Btn, Card, FadeUp, Pop, T, haptic } from '../components/ui';
import { CandleChart } from '../components/charts';
import { Candle, SEGS, atr, ema, usd } from '../content/puzzles';
import { Lock } from '../components/icons';
import { today } from '../store';

/* ---------------- engine ---------------- */

export const START_BAL = 10000;
export const FEE = 0.0025; // 0.25% per side, a typical exchange taker fee
type Side = 'long' | 'short';
type Mode = 'replay' | 'live';
type Coin = 'BTC' | 'ETH' | 'SOL';
type TF = 60 | 300 | 900 | 3600;
const TF_LABEL: Record<TF, string> = { 60: '1m', 300: '5m', 900: '15m', 3600: '1h' };

type Pos = { side: Side; entry: number; qty: number; stop: number | null; target: number | null; risk: number; feeIn: number; coin: Coin; mode: Mode; at: number };
type Closed = Pos & { exit: number; feeOut: number; pnl: number; r: number | null; why: 'stop' | 'target' | 'manual' | 'end'; closedAt: number };
type Sim = { balance: number; trades: Closed[]; live: Pos | null; replayDay: string | null; replaysToday: number };
const KEY = 'tradereps_sim_v1';
const EMPTY: Sim = { balance: START_BAL, trades: [], live: null, replayDay: null, replaysToday: 0 };

function useSim() {
  const [sim, setSim] = useState<Sim>(EMPTY);
  const ref = useRef(sim);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => {
      if (v) {
        const s = { ...EMPTY, ...JSON.parse(v) };
        ref.current = s;
        setSim(s);
      }
    });
  }, []);
  const save = useCallback((n: Sim) => {
    ref.current = n;
    setSim(n);
    AsyncStorage.setItem(KEY, JSON.stringify(n)).catch(() => {});
  }, []);
  return { sim, ref, save };
}

function closePos(p: Pos, exit: number, why: Closed['why']): Closed {
  const feeOut = exit * p.qty * FEE;
  const gross = (p.side === 'long' ? exit - p.entry : p.entry - exit) * p.qty;
  const pnl = gross - p.feeIn - feeOut;
  return { ...p, exit, feeOut, pnl, r: p.risk > 0 ? pnl / p.risk : null, why, closedAt: Date.now() };
}

/** Did this candle hit the stop or target? Stop is checked first (worst case). */
function hit(p: Pos, c: Candle): { price: number; why: 'stop' | 'target' } | null {
  const [, h, l] = c;
  if (p.side === 'long') {
    if (p.stop != null && l <= p.stop) return { price: p.stop, why: 'stop' };
    if (p.target != null && h >= p.target) return { price: p.target, why: 'target' };
  } else {
    if (p.stop != null && h >= p.stop) return { price: p.stop, why: 'stop' };
    if (p.target != null && l <= p.target) return { price: p.target, why: 'target' };
  }
  return null;
}

const money = (v: number) => (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (v: number) => (v >= 0 ? '+' : '') + money(v);

/* ---------------- live data ---------------- */

function useCandles(coin: Coin, tf: TF, on: boolean) {
  const [d, setD] = useState<{ c: Candle[]; live: boolean }>({ c: [], live: false });
  useEffect(() => {
    if (!on) return;
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch(`https://api.exchange.coinbase.com/products/${coin}-USD/candles?granularity=${tf}`);
        const j = await r.json();
        if (!Array.isArray(j) || j.length < 20) throw new Error('bad');
        const c: Candle[] = j.slice(0, 70).reverse().map((x: number[]) => [x[3], x[2], x[1], x[4]]);
        if (alive) setD({ c, live: true });
      } catch {
        // Offline fallback: a real past BTC chart, clearly labeled
        if (alive) setD((p) => (p.c.length ? p : { c: SEGS[3].c.slice(0, 70), live: false }));
      }
    };
    setD({ c: [], live: false });
    load();
    const t = setInterval(load, 10000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [coin, tf, on]);
  return d;
}

/* ---------------- small UI bits ---------------- */

function Chips<V extends string | number>({ opts, value, onPick, label }: { opts: { v: V; t: string }[]; value: V; onPick: (v: V) => void; label: string }) {
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={T.label}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
        {opts.map((o) => {
          const on = o.v === value;
          return (
            <Pressable key={String(o.v)} onPress={() => { haptic('tap'); onPick(o.v); }}>
              <View style={{ paddingHorizontal: 12, height: 36, borderRadius: 10, justifyContent: 'center', borderWidth: 1, borderColor: on ? C.accent : C.line, backgroundColor: on ? C.accentSoft : C.bg2 }}>
                <Text style={{ color: on ? C.txt : C.dim, fontFamily: F.bold, fontSize: 13.5 }}>{o.t}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Seg2<V extends string>({ opts, value, onPick }: { opts: { v: V; t: string; lock?: boolean }[]; value: V; onPick: (v: V) => void }) {
  return (
    <View style={{ flexDirection: 'row', backgroundColor: C.bg2, borderRadius: 12, padding: 3, borderWidth: 1, borderColor: C.line }}>
      {opts.map((o) => {
        const on = o.v === value;
        return (
          <Pressable key={o.v} style={{ flex: 1 }} onPress={() => { haptic('tap'); onPick(o.v); }}>
            <View style={{ height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, backgroundColor: on ? C.cardHi : 'transparent' }}>
              <Text style={{ color: on ? C.txt : C.dim, fontFamily: F.bold, fontSize: 14 }}>{o.t}</Text>
              {o.lock ? <Lock size={13} color={C.gold} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function Row({ k, v, col }: { k: string; v: string; col?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
      <Text style={[T.dim, { fontSize: 13.5 }]}>{k}</Text>
      <Text style={{ color: col || C.txt, fontFamily: F.bold, fontSize: 13.5 }}>{v}</Text>
    </View>
  );
}

/* ---------------- order ticket ---------------- */

type Ticket = { side: Side; riskPct: number; stopK: 'tight' | 'atr' | 'swing' | 'none'; rr: 0 | 1 | 2 | 3 };

function levels(c: Candle[], side: Side, price: number, t: Ticket) {
  const a = atr(c, 14);
  const look = c.slice(-12);
  let stop: number | null = null;
  if (t.stopK === 'tight') stop = side === 'long' ? price * 0.999 : price * 1.001;
  if (t.stopK === 'atr') stop = side === 'long' ? price - 1.5 * a : price + 1.5 * a;
  if (t.stopK === 'swing') {
    const sw = side === 'long' ? Math.min(...look.map((x) => x[2])) - a * 0.2 : Math.max(...look.map((x) => x[1])) + a * 0.2;
    stop = side === 'long' ? Math.min(sw, price - a * 0.5) : Math.max(sw, price + a * 0.5);
  }
  const dist = stop != null ? Math.abs(price - stop) : null;
  const target = dist && t.rr ? (side === 'long' ? price + dist * t.rr : price - dist * t.rr) : null;
  return { stop, target, dist };
}

function sizeFor(balance: number, price: number, dist: number | null, riskPct: number) {
  // With a stop: size so a stop-out loses about riskPct of the balance. Without one: use riskPct x 10 of the balance as notional.
  const riskUsd = (balance * riskPct) / 100;
  let qty = dist ? riskUsd / dist : (balance * Math.min(50, riskPct * 10)) / 100 / price;
  qty = Math.min(qty, (balance * 0.98) / price / (1 + FEE)); // no leverage
  return { qty, riskUsd: dist ? qty * dist : 0 };
}

function TicketCard({ c, price, balance, side, onCancel, onConfirm, preset }: { c: Candle[]; price: number; balance: number; side: Side; preset?: Ticket['stopK']; onCancel: () => void; onConfirm: (p: { qty: number; stop: number | null; target: number | null; risk: number }) => void }) {
  const [t, setT] = useState<Ticket>({ side, riskPct: 1, stopK: preset || 'swing', rr: 2 });
  const { stop, target, dist } = levels(c, side, price, t);
  const { qty, riskUsd } = sizeFor(balance, price, dist, t.riskPct);
  const notional = qty * price;
  const fees = notional * FEE * 2;
  const a = atr(c, 14);
  return (
    <Card style={{ marginTop: 12, borderColor: side === 'long' ? '#1F5C42' : '#5C1F27' }}>
      <Text style={{ color: side === 'long' ? C.green : C.red, fontFamily: F.black, fontSize: 17 }}>{side === 'long' ? 'Buy / Long' : 'Sell / Short'} at {usd(price)}</Text>
      <Chips label="Risk per trade" value={t.riskPct} onPick={(v) => setT({ ...t, riskPct: v })} opts={[{ v: 0.5, t: '0.5%' }, { v: 1, t: '1%' }, { v: 2, t: '2%' }, { v: 5, t: '5%' }]} />
      <Chips
        label="Stop-loss"
        value={t.stopK}
        onPick={(v) => setT({ ...t, stopK: v })}
        opts={[{ v: 'swing', t: side === 'long' ? 'Below swing low' : 'Above swing high' }, { v: 'atr', t: '1.5x avg move' }, { v: 'tight', t: 'Tight 0.1%' }, { v: 'none', t: 'No stop' }]}
      />
      {t.stopK !== 'none' ? (
        <Chips label="Take-profit" value={t.rr} onPick={(v) => setT({ ...t, rr: v })} opts={[{ v: 1, t: '1R' }, { v: 2, t: '2R' }, { v: 3, t: '3R' }, { v: 0, t: 'None' }]} />
      ) : null}
      <View style={{ marginTop: 12, backgroundColor: C.bg2, borderRadius: 12, padding: 12 }}>
        <Row k="Position size" v={`${money(notional)} · ${qty.toFixed(qty < 1 ? 5 : 3)}`} />
        <Row k="Stop" v={stop ? `${usd(stop)} (${((Math.abs(price - stop) / price) * 100).toFixed(2)}%)` : 'None'} col={stop ? C.red : C.gold} />
        <Row k="Target" v={target ? usd(target) : 'None'} col={target ? C.green : C.dim} />
        <Row k="Max loss at stop" v={stop ? money(riskUsd + fees) : 'Unlimited'} col={C.red} />
        <Row k="Fees in + out (0.25% each)" v={money(fees)} />
      </View>
      {t.stopK === 'tight' && dist && dist < a ? (
        <Text style={{ color: C.gold, fontFamily: F.med, fontSize: 13, marginTop: 8 }}>Coach: this stop is smaller than a normal candle ({((a / price) * 100).toFixed(2)}%). Noise will likely hit it.</Text>
      ) : null}
      {t.stopK === 'none' ? <Text style={{ color: C.gold, fontFamily: F.med, fontSize: 13, marginTop: 8 }}>Coach: with no stop, one bad move can take a big piece of your account.</Text> : null}
      {t.riskPct >= 5 ? <Text style={{ color: C.gold, fontFamily: F.med, fontSize: 13, marginTop: 8 }}>Coach: 5% per trade means 10 losses in a row cuts your account by about 40%.</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
        <Btn label="Cancel" outline small onPress={onCancel} style={{ flex: 1 }} />
        <Btn label="Place trade" small color={side === 'long' ? C.greenDark : C.redDark} onPress={() => onConfirm({ qty, stop, target, risk: riskUsd })} style={{ flex: 2 }} />
      </View>
    </Card>
  );
}

/* ---------------- coach pause ---------------- */

function CoachStop({ side, onPick }: { side: Side; onPick: (k: Ticket['stopK']) => void }) {
  const [pick, setPick] = useState<number | null>(null);
  const opts = [
    { t: side === 'long' ? 'Just below the recent swing low' : 'Just above the recent swing high', k: 'swing' as const, ok: true, why: 'Right. If price breaks that level, your idea was wrong, so that is where you get out.' },
    { t: 'Very close, 0.1% away', k: 'tight' as const, ok: false, why: 'Too tight. Normal wiggle is bigger than 0.1%, so you would get stopped out by noise.' },
    { t: "No stop, I'll watch it", k: 'none' as const, ok: false, why: 'Risky. Without a stop, one fast move can wipe out weeks of gains.' },
  ];
  return (
    <Pop>
      <Card style={{ marginTop: 12, borderColor: '#3A3F8F', backgroundColor: '#12142A' }}>
        <Text style={[T.label, { color: C.accent }]}>Coach pause</Text>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 17, marginTop: 4 }}>Before you {side === 'long' ? 'buy' : 'short'}: where would you put your stop?</Text>
        <View style={{ gap: 8, marginTop: 10 }}>
          {opts.map((o, i) => {
            const show = pick !== null;
            const col = show ? (o.ok ? C.green : i === pick ? C.red : C.line) : C.line;
            return (
              <Pressable key={o.k} disabled={show} onPress={() => { setPick(i); haptic(o.ok ? 'good' : 'bad'); }}>
                <View style={{ padding: 12, borderRadius: 12, borderWidth: 1, borderColor: col, backgroundColor: C.card }}>
                  <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 14.5 }}>{o.t}</Text>
                  {show && (o.ok || i === pick) ? <Text style={[T.dim, { marginTop: 4 }]}>{o.why}</Text> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        {pick !== null ? <Btn small label="Continue to order" style={{ marginTop: 12 }} onPress={() => onPick('swing')} /> : null}
      </Card>
    </Pop>
  );
}

/* ---------------- replay ---------------- */

function pickSeg() {
  return Math.floor(Math.random() * SEGS.length);
}
const START_SHOWN = 45;

function Replay({ sim, save, pro, onPaywall, W }: { sim: Sim; save: (s: Sim) => void; pro: boolean; onPaywall: () => void; W: number }) {
  const [seg, setSeg] = useState(pickSeg);
  const [shown, setShown] = useState(START_SHOWN);
  const [pos, setPos] = useState<Pos | null>(null);
  const [done, setDone] = useState<Closed | null>(null);
  const [ticket, setTicket] = useState<Side | null>(null);
  const [coach, setCoach] = useState<Side | null>(null);
  const [coached, setCoached] = useState(false);
  const [preset, setPreset] = useState<Ticket['stopK'] | undefined>();
  const [playing, setPlaying] = useState(false);
  const all = SEGS[seg].c;
  const vis = all.slice(0, shown);
  const price = vis[vis.length - 1][3];
  const ended = shown >= all.length;
  const usedToday = sim.replayDay === today() ? sim.replaysToday : 0;
  const locked = !pro && usedToday >= 1 && !pos && !done;

  const finish = (p: Pos, exit: number, why: Closed['why']) => {
    const cl = closePos(p, exit, why);
    setPos(null);
    setDone(cl);
    setPlaying(false);
    const day = today();
    save({ ...sim, balance: sim.balance + cl.pnl, trades: [cl, ...sim.trades].slice(0, 300), replayDay: day, replaysToday: (sim.replayDay === day ? sim.replaysToday : 0) + 1 });
    haptic(cl.pnl >= 0 ? 'good' : 'bad');
  };

  const step = () => {
    if (ended) return;
    const nx = all[shown];
    setShown(shown + 1);
    if (pos) {
      const h = hit(pos, nx);
      if (h) return finish(pos, h.price, h.why);
      if (shown + 1 >= all.length) return finish(pos, nx[3], 'end');
    }
  };
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(step, 380);
    return () => clearTimeout(t);
  });

  const unreal = pos ? (pos.side === 'long' ? price - pos.entry : pos.entry - price) * pos.qty - pos.feeIn : 0;
  const marks = pos
    ? [{ price: pos.entry, color: '#E2E8F0', label: 'IN' }, ...(pos.stop ? [{ price: pos.stop, color: C.red, label: 'SL' }] : []), ...(pos.target ? [{ price: pos.target, color: C.green, label: 'TP' }] : [])]
    : undefined;

  const newReplay = () => {
    if (!pro && (sim.replayDay === today() ? sim.replaysToday : 0) >= 1) return onPaywall();
    setSeg(pickSeg());
    setShown(START_SHOWN);
    setDone(null);
    setPos(null);
    setTicket(null);
    setCoach(null);
  };

  return (
    <View>
      <Card style={{ padding: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 6 }}>
          <Text style={T.label}>Replay · BTC / USD · 15m</Text>
          <Text style={[T.label, { color: C.dim }]}>{price ? usd(price) : ''}</Text>
        </View>
        <View style={{ backgroundColor: C.bg2, borderRadius: 12, padding: 4 }}>
          <CandleChart c={vis} width={W - 48} height={200} marks={marks} />
        </View>
        <Text style={[T.dim, { fontSize: 12, marginTop: 6, paddingHorizontal: 4 }]}>A real past chart. The date is hidden so you can't look up what happened.</Text>
      </Card>

      {done ? (
        <Pop>
          <Card style={{ marginTop: 12 }}>
            <Text style={[T.label, { color: done.pnl >= 0 ? C.green : C.red }]}>{done.why === 'stop' ? 'Stopped out' : done.why === 'target' ? 'Target hit' : done.why === 'end' ? 'Replay ended' : 'You closed it'}</Text>
            <Text style={{ color: done.pnl >= 0 ? C.green : C.red, fontFamily: F.black, fontSize: 30, marginTop: 4 }}>{signed(done.pnl)}</Text>
            <Row k="Result in R (risk units)" v={done.r != null ? `${done.r >= 0 ? '+' : ''}${done.r.toFixed(2)}R` : 'No stop, no R'} />
            <Row k="Fees paid" v={money(done.feeIn + done.feeOut)} />
            <Row k="Entry → exit" v={`${usd(done.entry)} → ${usd(done.exit)}`} />
            <Text style={[T.dim, { marginTop: 8 }]}>
              {done.r == null
                ? 'You traded without a stop. Next time, decide where you are wrong before you enter.'
                : done.pnl < 0 && done.why === 'stop'
                ? 'A planned loss is a good loss. You lost what you chose to risk, nothing more.'
                : done.pnl > 0
                ? 'Nice. Ask yourself: would you take this exact setup 100 times?'
                : 'Small loss after fees. Fees turn tiny wins into losses, so aim for moves bigger than your costs.'}
            </Text>
            <Btn label={!pro && usedToday >= 1 ? 'New replay (Pro)' : 'New replay'} style={{ marginTop: 12 }} onPress={newReplay} />
            {!pro ? <Text style={[T.dim, { textAlign: 'center', fontSize: 12, marginTop: 8 }]}>Free plan: 1 sim trade a day. Pro: unlimited.</Text> : null}
          </Card>
        </Pop>
      ) : pos ? (
        <Card style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: pos.side === 'long' ? C.green : C.red, fontFamily: F.black, fontSize: 16 }}>{pos.side === 'long' ? 'LONG' : 'SHORT'} {pos.qty.toFixed(5)} BTC</Text>
            <Text style={{ color: unreal >= 0 ? C.green : C.red, fontFamily: F.black, fontSize: 18 }}>{signed(unreal)}</Text>
          </View>
          <Text style={[T.dim, { marginTop: 4 }]}>Entry {usd(pos.entry)} · Stop {pos.stop ? usd(pos.stop) : 'none'} · Target {pos.target ? usd(pos.target) : 'none'}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Btn small outline label={playing ? 'Pause' : 'Play ▶'} onPress={() => setPlaying(!playing)} style={{ flex: 1 }} />
            <Btn small outline label="Next candle" onPress={step} style={{ flex: 1 }} />
            <Btn small color={C.cardHi} label="Close" onPress={() => finish(pos, price, 'manual')} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : coach ? (
        <CoachStop side={coach} onPick={(k) => { setCoached(true); setPreset(k); setTicket(coach); setCoach(null); }} />
      ) : ticket ? (
        <TicketCard
          c={vis}
          price={price}
          balance={sim.balance}
          side={ticket}
          preset={preset}
          onCancel={() => setTicket(null)}
          onConfirm={({ qty, stop, target, risk }) => {
            setPos({ side: ticket, entry: price, qty, stop, target, risk, feeIn: price * qty * FEE, coin: 'BTC', mode: 'replay', at: Date.now() });
            setTicket(null);
            haptic('big');
          }}
        />
      ) : locked ? (
        <Card style={{ marginTop: 12, alignItems: 'center' }}>
          <Lock size={22} color={C.gold} />
          <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 16, marginTop: 8 }}>You used today's free sim trade</Text>
          <Text style={[T.dim, { textAlign: 'center', marginTop: 4 }]}>Come back tomorrow, or go Pro for unlimited trading on replays and live charts.</Text>
          <Btn label="Unlock unlimited trading" style={{ marginTop: 12, alignSelf: 'stretch' }} onPress={onPaywall} />
        </Card>
      ) : (
        <View style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Btn label="Buy / Long" color={C.greenDark} onPress={() => (coached ? setTicket('long') : setCoach('long'))} style={{ flex: 1 }} />
            <Btn label="Sell / Short" color={C.redDark} onPress={() => (coached ? setTicket('short') : setCoach('short'))} style={{ flex: 1 }} />
          </View>
          <Btn small outline label={ended ? 'Replay ended' : 'Wait for the next candle'} disabled={ended} onPress={step} style={{ marginTop: 10 }} />
          <Text style={[T.dim, { textAlign: 'center', fontSize: 12, marginTop: 8 }]}>Not trading is a choice too. Wait until you see a setup you'd take 100 times.</Text>
        </View>
      )}
    </View>
  );
}

/* ---------------- live ---------------- */

function LiveTrade({ sim, save, W }: { sim: Sim; save: (s: Sim) => void; W: number }) {
  const [coin, setCoin] = useState<Coin>(sim.live?.coin || 'BTC');
  const [tf, setTf] = useState<TF>(300);
  const d = useCandles(coin, tf, true);
  const [ticket, setTicket] = useState<Side | null>(null);
  const pos = sim.live && sim.live.coin === coin ? sim.live : null;
  const other = sim.live && sim.live.coin !== coin ? sim.live : null;
  const last = d.c[d.c.length - 1];
  const price = last ? last[3] : 0;

  // Check stop / target on each refresh
  useEffect(() => {
    if (!pos || !last) return;
    const h = hit(pos, last);
    if (h) {
      const cl = closePos(pos, h.price, h.why);
      save({ ...sim, live: null, balance: sim.balance + cl.pnl, trades: [cl, ...sim.trades].slice(0, 300) });
      haptic(cl.pnl >= 0 ? 'good' : 'bad');
    }
  }, [last?.[1], last?.[2]]);

  const unreal = pos && price ? (pos.side === 'long' ? price - pos.entry : pos.entry - price) * pos.qty - pos.feeIn : 0;
  const marks = pos ? [{ price: pos.entry, color: '#E2E8F0', label: 'IN' }, ...(pos.stop ? [{ price: pos.stop, color: C.red, label: 'SL' }] : []), ...(pos.target ? [{ price: pos.target, color: C.green, label: 'TP' }] : [])] : undefined;

  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 3 }}>
          <Seg2 value={coin} onPick={(v) => { setCoin(v); setTicket(null); }} opts={[{ v: 'BTC', t: 'BTC' }, { v: 'ETH', t: 'ETH' }, { v: 'SOL', t: 'SOL' }]} />
        </View>
      </View>
      <View style={{ marginTop: 8 }}>
        <Seg2 value={String(tf) as any} onPick={(v) => setTf(+v as TF)} opts={([60, 300, 900, 3600] as TF[]).map((x) => ({ v: String(x), t: TF_LABEL[x] })) as any} />
      </View>
      <Card style={{ padding: 10, marginTop: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 6, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: d.live ? C.green : C.faint }} />
            <Text style={T.label}>{d.live ? `Live · ${coin} / USD · ${TF_LABEL[tf]}` : d.c.length ? 'Offline · showing a past BTC chart' : 'Loading…'}</Text>
          </View>
          <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 15 }}>{price ? usd(price) : ''}</Text>
        </View>
        <View style={{ backgroundColor: C.bg2, borderRadius: 12, padding: 4, minHeight: 208 }}>{d.c.length ? <CandleChart c={d.c} width={W - 48} height={200} marks={marks} /> : null}</View>
      </Card>
      {pos ? (
        <Card style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: pos.side === 'long' ? C.green : C.red, fontFamily: F.black, fontSize: 16 }}>{pos.side === 'long' ? 'LONG' : 'SHORT'} {pos.qty.toFixed(4)} {coin}</Text>
            <Text style={{ color: unreal >= 0 ? C.green : C.red, fontFamily: F.black, fontSize: 18 }}>{signed(unreal)}</Text>
          </View>
          <Text style={[T.dim, { marginTop: 4 }]}>Entry {usd(pos.entry)} · Stop {pos.stop ? usd(pos.stop) : 'none'} · Target {pos.target ? usd(pos.target) : 'none'}</Text>
          <Text style={[T.dim, { marginTop: 4, fontSize: 12 }]}>Your stop and target are checked every 10 seconds while the app is open.</Text>
          <Btn small color={C.cardHi} label="Close trade at market" style={{ marginTop: 12 }} onPress={() => {
            const cl = closePos(pos, price, 'manual');
            save({ ...sim, live: null, balance: sim.balance + cl.pnl, trades: [cl, ...sim.trades].slice(0, 300) });
            haptic(cl.pnl >= 0 ? 'good' : 'bad');
          }} />
        </Card>
      ) : other ? (
        <Card style={{ marginTop: 12 }}>
          <Text style={T.dim}>You have an open {other.coin} trade. Close it before opening a new one.</Text>
          <Btn small outline label={`Go to ${other.coin}`} style={{ marginTop: 10 }} onPress={() => setCoin(other.coin)} />
        </Card>
      ) : ticket && d.c.length ? (
        <TicketCard c={d.c} price={price} balance={sim.balance} side={ticket} onCancel={() => setTicket(null)} onConfirm={({ qty, stop, target, risk }) => {
          save({ ...sim, live: { side: ticket, entry: price, qty, stop, target, risk, feeIn: price * qty * FEE, coin, mode: 'live', at: Date.now() } });
          setTicket(null);
          haptic('big');
        }} />
      ) : (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Btn label="Buy / Long" color={C.greenDark} disabled={!d.c.length} onPress={() => setTicket('long')} style={{ flex: 1 }} />
          <Btn label="Sell / Short" color={C.redDark} disabled={!d.c.length} onPress={() => setTicket('short')} style={{ flex: 1 }} />
        </View>
      )}
    </View>
  );
}

/* ---------------- journal ---------------- */

function Journal({ sim, pro, onPaywall, onReset }: { sim: Sim; pro: boolean; onPaywall: () => void; onReset: () => void }) {
  const tr = sim.trades;
  const wins = tr.filter((t) => t.pnl > 0).length;
  const net = tr.reduce((a, t) => a + t.pnl, 0);
  const fees = tr.reduce((a, t) => a + t.feeIn + t.feeOut, 0);
  const rs = tr.filter((t) => t.r != null).map((t) => t.r as number);
  const avgR = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 0;
  const noStop = tr.filter((t) => t.stop == null).length;
  const stats: [string, string, string?][] = [
    ['Trades', String(tr.length)],
    ['Win rate', tr.length ? `${Math.round((wins / tr.length) * 100)}%` : '–'],
    ['Net P&L', signed(net), net >= 0 ? C.green : C.red],
    ['Avg result', rs.length ? `${avgR >= 0 ? '+' : ''}${avgR.toFixed(2)}R` : '–'],
    ['Fees paid', money(fees)],
    ['No-stop trades', String(noStop), noStop ? C.gold : undefined],
  ];
  return (
    <View>
      <Card>
        <Text style={T.label}>Your stats</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          {stats.map(([k, v, col]) => (
            <View key={k} style={{ width: '50%', paddingVertical: 8 }}>
              <Text style={{ color: col || C.txt, fontFamily: F.black, fontSize: 19 }}>{pro ? v : '•••'}</Text>
              <Text style={[T.dim, { fontSize: 12.5 }]}>{k}</Text>
            </View>
          ))}
        </View>
        {!pro ? <Btn small label="See your stats with Pro" style={{ marginTop: 6 }} onPress={onPaywall} /> : null}
      </Card>
      <Text style={[T.label, { marginTop: 18, marginBottom: 8 }]}>Trade journal</Text>
      {tr.length === 0 ? <Text style={T.dim}>No trades yet. Your closed trades show up here.</Text> : null}
      {(pro ? tr.slice(0, 50) : tr.slice(0, 1)).map((t, i) => (
        <View key={t.closedAt + '-' + i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, gap: 10 }}>
          <View style={{ width: 6, height: 34, borderRadius: 3, backgroundColor: t.pnl >= 0 ? C.green : C.red }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 14 }}>{t.side === 'long' ? 'Long' : 'Short'} {t.coin} · {t.mode === 'replay' ? 'Replay' : 'Live'}</Text>
            <Text style={[T.dim, { fontSize: 12.5 }]}>{usd(t.entry)} → {usd(t.exit)} · {t.why === 'stop' ? 'stop hit' : t.why === 'target' ? 'target hit' : t.why === 'end' ? 'replay ended' : 'closed'}{t.stop == null ? ' · no stop' : ''}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: t.pnl >= 0 ? C.green : C.red, fontFamily: F.black, fontSize: 14 }}>{signed(t.pnl)}</Text>
            <Text style={[T.dim, { fontSize: 12 }]}>{t.r != null ? `${t.r >= 0 ? '+' : ''}${t.r.toFixed(2)}R` : ''}</Text>
          </View>
        </View>
      ))}
      {!pro && tr.length > 1 ? (
        <Pressable onPress={onPaywall}>
          <Text style={{ color: C.gold, fontFamily: F.bold, textAlign: 'center', marginTop: 12 }}>+{tr.length - 1} more trades · unlock with Pro</Text>
        </Pressable>
      ) : null}
      <Btn small outline label="Reset balance to $10,000" style={{ marginTop: 18 }} onPress={onReset} />
    </View>
  );
}


/* ---------------- guided chart lesson ---------------- */

const LAB_N = 45;
function labSeg() {
  // Pick a real past chart where price sits mid-range, so support and resistance are both visible.
  const ok = SEGS.map((sg, i) => ({ i, c: sg.c.slice(0, LAB_N) })).filter(({ c }) => {
    const hi = Math.max(...c.map((x) => x[1])), lo = Math.min(...c.map((x) => x[2]));
    const p = (c[c.length - 1][3] - lo) / (hi - lo);
    return p > 0.3 && p < 0.7;
  });
  const pool = ok.length ? ok : [{ i: 0 }];
  return pool[Math.floor(Math.random() * pool.length)].i;
}

type LabStep = 'support' | 'resistance' | 'stop' | 'target' | 'ema' | 'order' | 'play' | 'done';
const STEP_INFO: Record<LabStep, { n: number; title: string; how: string }> = {
  support: { n: 1, title: 'Find support', how: 'Support is a floor where price kept bouncing up. Tap the chart where you see the floor.' },
  resistance: { n: 2, title: 'Find resistance', how: 'Resistance is a ceiling where price kept getting pushed down. Tap where you see it.' },
  stop: { n: 3, title: 'Set your stop-loss', how: "You're buying here. Tap just below support. If price breaks the floor, your idea was wrong." },
  target: { n: 4, title: 'Set your take-profit', how: 'Aim to make 2x what you risk (2R). Tap where your target should be.' },
  ema: { n: 5, title: 'Add an indicator', how: 'Turn on the EMA 20 and EMA 50 lines. They show the trend.' },
  order: { n: 6, title: 'Place the order', how: 'Check your plan, then place it. Size is set so a stop-out loses 1% of $10,000.' },
  play: { n: 6, title: 'Watch it play out', how: 'Real candles from the past. No touching the plan now.' },
  done: { n: 6, title: 'Lesson complete', how: '' },
};

export function ChartLab({ onExit }: { onExit: () => void }) {
  const W = Math.min(Dimensions.get('window').width, 520);
  const [seg] = useState(labSeg);
  const all = SEGS[seg].c;
  const [shown, setShown] = useState(LAB_N);
  const vis = all.slice(0, shown);
  const base = all.slice(0, LAB_N);
  const hi = Math.max(...base.map((x) => x[1]));
  const lo = Math.min(...base.map((x) => x[2]));
  const range = hi - lo;
  const a = atr(base, 14);
  const entry = base[LAB_N - 1][3];
  const [step, setStep] = useState<LabStep>('support');
  const [sup, setSup] = useState<number | null>(null);
  const [res, setRes] = useState<number | null>(null);
  const [stop, setStop] = useState<number | null>(null);
  const [tgt, setTgt] = useState<number | null>(null);
  const [emaOn, setEmaOn] = useState(false);
  const [trendAns, setTrendAns] = useState<null | boolean>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [result, setResult] = useState<Closed | null>(null);
  const H = 230;
  const chartRef = useRef<any>(null);
  const chartW = W - 48;

  // Same price scale as CandleChart (range from candles + marks, 6% padding)
  const markPrices = [sup, res, stop, tgt, step === 'target' && stop != null ? entry + 3.2 * (entry - stop) : null].filter((x): x is number => x != null);
  let mx = Math.max(...vis.map((x) => x[1]), ...markPrices);
  let mn = Math.min(...vis.map((x) => x[2]), ...markPrices);
  const pad = (mx - mn) * 0.06;
  mx += pad;
  mn -= pad;
  const yToPrice = (y: number) => mx - ((y - 6) / (H - 12)) * (mx - mn);

  const e20 = ema(base, 20)[LAB_N - 1], e50 = ema(base, 50)[LAB_N - 1];
  const trendUp = e20 > e50;

  const tap = (y: number) => {
    const p = Math.max(lo - range * 0.5, Math.min(hi + range * 3, yToPrice(y)));
    if (step === 'support') {
      setSup(p);
      const good = p <= lo + range * 0.25 && p >= lo - range * 0.06;
      setMsg(good ? { ok: true, t: 'Nice. Price bounced off that area more than once.' } : { ok: false, t: 'Look lower. Find where price stopped falling and turned back up.' });
    } else if (step === 'resistance') {
      setRes(p);
      const good = p >= hi - range * 0.25 && p <= hi + range * 0.1;
      setMsg(good ? { ok: true, t: 'Yes. Buyers ran out of steam up there.' } : { ok: false, t: 'Look higher. Find where price kept getting rejected.' });
    } else if (step === 'stop') {
      setStop(p);
      const s0 = sup ?? lo;
      if (p >= entry) setMsg({ ok: false, t: 'For a buy, the stop goes below your entry price.' });
      else if (p > s0) setMsg({ ok: false, t: 'That is above support. Normal dips will stop you out. Go just below the floor.' });
      else if (s0 - p > 2 * a) setMsg({ ok: false, t: 'Too far below. You would lose more than you need to. Stay close under the floor.' });
      else setMsg({ ok: true, t: `Good stop. You risk ${(((entry - p) / entry) * 100).toFixed(2)}% from entry.` });
    } else if (step === 'target' && stop != null) {
      setTgt(p);
      const want = entry + 2 * (entry - stop);
      if (p <= entry) setMsg({ ok: false, t: 'For a buy, your target goes above the entry.' });
      else if (Math.abs(p - want) > (entry - stop) * 0.6) setMsg({ ok: false, t: `2R is about ${usd(want)}. Tap closer to it.` });
      else setMsg({ ok: true, t: res && p > res ? 'Good 2R target. Heads up: it is above resistance, so price has to break through first.' : 'Good. If you are right, you make about twice what you risk.' });
    }
  };

  const next = () => {
    setMsg(null);
    const order: LabStep[] = ['support', 'resistance', 'stop', 'target', 'ema', 'order'];
    setStep(order[order.indexOf(step) + 1]);
  };

  const qty = stop != null ? (START_BAL * 0.01) / (entry - stop) : 0;
  const pos: Pos | null = stop != null ? { side: 'long', entry, qty, stop, target: tgt, risk: qty * (entry - stop), feeIn: entry * qty * FEE, coin: 'BTC', mode: 'replay', at: 0 } : null;

  useEffect(() => {
    if (step !== 'play' || !pos) return;
    if (shown >= all.length) {
      setResult(closePos(pos, all[all.length - 1][3], 'end'));
      setStep('done');
      return;
    }
    const t = setTimeout(() => {
      const nx = all[shown];
      setShown(shown + 1);
      const h = hit(pos, nx);
      if (h) {
        setResult(closePos(pos, h.price, h.why));
        setStep('done');
        haptic('big');
      }
    }, 280);
    return () => clearTimeout(t);
  });

  const marks = [
    ...(sup != null ? [{ price: sup, color: '#4CC9F0', label: 'SUP' }] : []),
    ...(res != null ? [{ price: res, color: C.gold, label: 'RES' }] : []),
    ...(stop != null ? [{ price: stop, color: C.red, label: 'SL' }] : []),
    ...(tgt != null ? [{ price: tgt, color: C.green, label: 'TP' }] : []),
    ...(step === 'target' && stop != null ? [{ price: entry + 3.2 * (entry - stop), color: 'transparent', label: '' }] : []),
  ];
  const info = STEP_INFO[step];
  const tapStep = step === 'support' || step === 'resistance' || step === 'stop' || step === 'target';

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={onExit} hitSlop={12}>
          <Text style={{ color: C.dim, fontFamily: F.bold, fontSize: 22 }}>✕</Text>
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < info.n || step === 'done' ? C.green : i === info.n ? C.accent : '#1C1F26' }} />
          ))}
        </View>
      </View>
      <Text style={[T.label, { color: C.accent, marginTop: 16 }]}>Chart skills · step {info.n} of 6</Text>
      <Text style={[T.h1, { marginTop: 4 }]}>{info.title}</Text>
      {info.how ? <Text style={[T.dim, { fontSize: 15, marginTop: 4 }]}>{info.how}</Text> : null}

      <Card style={{ padding: 10, marginTop: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 6 }}>
          <Text style={T.label}>BTC / USD · 15m · real past chart</Text>
          {tapStep ? <Text style={[T.label, { color: C.accent }]}>Tap the chart</Text> : null}
        </View>
        <Pressable
          disabled={!tapStep}
          onPress={(e) => {
            haptic('tap');
            const py = e.nativeEvent.pageY;
            chartRef.current?.measureInWindow((_x: number, y: number) => {
              const ly = typeof py === 'number' && !isNaN(py) ? py - y : e.nativeEvent.locationY;
              if (typeof ly === 'number' && !isNaN(ly)) tap(ly - 4);
            });
          }}
        >
          <View ref={chartRef} style={{ backgroundColor: C.bg2, borderRadius: 12, padding: 4 }} pointerEvents="box-only">
            <CandleChart c={vis} width={chartW} height={H} marks={marks} ema={emaOn ? [20, 50] : undefined} divider={step === 'play' || step === 'done' ? LAB_N : undefined} />
          </View>
        </Pressable>
        {emaOn ? (
          <View style={{ flexDirection: 'row', gap: 14, paddingHorizontal: 4, marginTop: 6 }}>
            <Text style={{ color: C.blue, fontFamily: F.bold, fontSize: 12 }}>— EMA 20</Text>
            <Text style={{ color: C.gold, fontFamily: F.bold, fontSize: 12 }}>— EMA 50</Text>
          </View>
        ) : null}
      </Card>

      {msg ? (
        <Pop>
          <View style={{ marginTop: 12, padding: 14, borderRadius: 14, backgroundColor: msg.ok ? C.greenSoft : C.redSoft, borderWidth: 1, borderColor: msg.ok ? '#1F5C42' : '#5C1F27' }}>
            <Text style={{ color: msg.ok ? C.green : C.red, fontFamily: F.black, fontSize: 15 }}>{msg.ok ? 'Correct' : 'Try again'}</Text>
            <Text style={{ color: C.txt, fontFamily: F.med, fontSize: 14, marginTop: 4 }}>{msg.t}</Text>
          </View>
        </Pop>
      ) : null}
      {msg?.ok ? <Btn label="Next step" style={{ marginTop: 12 }} onPress={next} /> : null}

      {step === 'ema' ? (
        <View style={{ marginTop: 12 }}>
          {!emaOn ? (
            <Btn label="+ Add EMA 20 and EMA 50" outline onPress={() => setEmaOn(true)} />
          ) : (
            <Card>
              <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 16 }}>Is the blue line (EMA 20) above the gold line (EMA 50) right now?</Text>
              <Text style={[T.dim, { marginTop: 4 }]}>Fast above slow usually means an uptrend. Many traders only buy when it is.</Text>
              {trendAns === null ? (
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                  <Btn small outline label="Yes, above" style={{ flex: 1 }} onPress={() => { setTrendAns(true); haptic(trendUp ? 'good' : 'bad'); }} />
                  <Btn small outline label="No, below" style={{ flex: 1 }} onPress={() => { setTrendAns(false); haptic(!trendUp ? 'good' : 'bad'); }} />
                </View>
              ) : (
                <View style={{ marginTop: 10 }}>
                  <Text style={{ color: trendAns === trendUp ? C.green : C.red, fontFamily: F.black }}>{trendAns === trendUp ? 'Correct.' : 'Look again.'} The blue line is {trendUp ? 'above' : 'below'} the gold line.</Text>
                  <Text style={[T.dim, { marginTop: 4 }]}>{trendUp ? 'The trend agrees with a buy here.' : 'The trend is down. A trend-follower would skip this buy. We will place it anyway so you can see what happens.'}</Text>
                  <Btn label="Next step" style={{ marginTop: 12 }} onPress={next} />
                </View>
              )}
            </Card>
          )}
        </View>
      ) : null}

      {step === 'order' && pos ? (
        <Card style={{ marginTop: 12 }}>
          <Text style={{ color: C.green, fontFamily: F.black, fontSize: 17 }}>Buy BTC at {usd(entry)}</Text>
          <View style={{ marginTop: 8 }}>
            <Row k="Stop-loss" v={usd(stop!)} col={C.red} />
            <Row k="Take-profit" v={tgt ? usd(tgt) : 'None'} col={C.green} />
            <Row k="Size (1% risk of $10,000)" v={`${money(qty * entry)} · ${qty.toFixed(4)} BTC`} />
            <Row k="Max loss at stop" v={money(pos.risk + pos.feeIn + stop! * qty * FEE)} col={C.red} />
            <Row k="Fees (0.25% in and out)" v={money(pos.feeIn + (tgt || entry) * qty * FEE)} />
          </View>
          <Btn label="Place order" color={C.greenDark} style={{ marginTop: 12 }} onPress={() => { haptic('big'); setStep('play'); }} />
        </Card>
      ) : null}

      {step === 'done' && result ? (
        <Pop>
          <Card style={{ marginTop: 12 }}>
            <Text style={[T.label, { color: result.pnl >= 0 ? C.green : C.red }]}>{result.why === 'stop' ? 'Stopped out' : result.why === 'target' ? 'Target hit' : 'Chart ended, closed at the last price'}</Text>
            <Text style={{ color: result.pnl >= 0 ? C.green : C.red, fontFamily: F.black, fontSize: 30, marginTop: 4 }}>{signed(result.pnl)}</Text>
            <Text style={[T.dim, { marginTop: 6 }]}>
              {result.why === 'stop'
                ? 'You lost about 1%, exactly what you planned. That is how pros survive: small planned losses, bigger planned wins.'
                : result.why === 'target'
                ? 'Your plan worked. Remember, one win proves nothing. Good plans still lose often; the math works over many trades.'
                : 'Neither level was hit. Sometimes the market just drifts, and that is fine.'}
            </Text>
            <Text style={{ color: C.txt, fontFamily: F.bold, marginTop: 12 }}>You just practiced:</Text>
            {['Finding support and resistance', 'Placing a stop below support', 'Setting a 2R target', 'Reading EMA trend lines', 'Sizing to risk 1%'].map((x) => (
              <Text key={x} style={[T.dim, { marginTop: 3 }]}>✓ {x}</Text>
            ))}
            <Btn label="Done" style={{ marginTop: 14 }} onPress={onExit} />
          </Card>
        </Pop>
      ) : null}
    </ScrollView>
  );
}

/* ---------------- screen ---------------- */

export default function SimScreen({ pro, onPaywall, onLab }: { pro: boolean; onPaywall: () => void; onLab: () => void }) {
  const { sim, save } = useSim();
  const [mode, setMode] = useState<'replay' | 'live' | 'journal'>('replay');
  const W = Math.min(Dimensions.get('window').width, 520);
  const pnl = sim.balance - START_BAL;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
      <FadeUp>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Text style={T.h1}>Paper trading</Text>
            <Text style={[T.dim, { fontSize: 13 }]}>Practice money only. Real fees, no real risk.</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 19 }}>{money(sim.balance)}</Text>
            <Text style={{ color: pnl >= 0 ? C.green : C.red, fontFamily: F.bold, fontSize: 12.5 }}>{signed(pnl)} all time</Text>
          </View>
        </View>
      </FadeUp>
      <View style={{ marginTop: 14, marginBottom: 12 }}>
        <Seg2
          value={mode}
          onPick={(v) => (v === 'live' && !pro ? onPaywall() : setMode(v))}
          opts={[{ v: 'replay', t: 'Replay' }, { v: 'live', t: 'Live', lock: !pro }, { v: 'journal', t: 'Journal' }]}
        />
      </View>
      {mode === 'replay' ? (
        <Pressable onPress={() => { haptic('tap'); onLab(); }} style={{ marginBottom: 12 }}>
          <View style={{ borderRadius: 16, borderWidth: 1, borderColor: '#3A3F8F', backgroundColor: '#12142A', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={[T.label, { color: C.accent }]}>Guided lesson · free</Text>
              <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 16, marginTop: 2 }}>Learn to use a real chart</Text>
              <Text style={[T.dim, { fontSize: 13 }]}>Draw support and resistance, set a stop and target, add EMAs, place the order.</Text>
            </View>
            <Text style={{ color: C.accent, fontFamily: F.black, fontSize: 22 }}>›</Text>
          </View>
        </Pressable>
      ) : null}
      {mode === 'replay' ? <Replay sim={sim} save={save} pro={pro} onPaywall={onPaywall} W={W} /> : null}
      {mode === 'live' && pro ? <LiveTrade sim={sim} save={save} W={W} /> : null}
      {mode === 'journal' ? <Journal sim={sim} pro={pro} onPaywall={onPaywall} onReset={() => save({ ...EMPTY, replayDay: sim.replayDay, replaysToday: sim.replaysToday })} /> : null}
    </ScrollView>
  );
}
