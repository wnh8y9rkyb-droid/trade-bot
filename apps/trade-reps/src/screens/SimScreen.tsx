import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { C, F } from '../theme';
import { Btn, Card, FadeUp, Pop, T, TickerText, haptic } from '../components/ui';
import { CandleChart } from '../components/charts';
import { Candle, SEGS, atr, ema, usd } from '../content/puzzles';
import { Lock } from '../components/icons';
import SEGS2_RAW from '../data/segs2.json';
import { today } from '../store';

/* ---------------- engine (works like a real spot exchange) ---------------- */

export const START_BAL = 10000;
export const FEE = 0.0025; // taker fee: market orders and stops (typical retail tier)
export const MAKER = 0.0015; // maker fee: limit orders that rest on the book
type Side = 'long' | 'short';
type Mode = 'replay' | 'live';
type Coin = 'BTC' | 'ETH' | 'SOL';
type TF = 60 | 300 | 900 | 3600 | 86400;
const TF_LABEL: Record<TF, string> = { 60: '1m', 300: '5m', 900: '15m', 3600: '1h', 86400: '1d' };
// Replay library: real past charts for each coin and timeframe (Binance spot history)
type RSeg = { coin: Coin; tf: TF; t: number; c: Candle[] };
const TF_OF: Record<string, TF> = { '15m': 900, '1h': 3600, '1d': 86400 };
const RSEGS: RSeg[] = [
  ...SEGS.map((g) => ({ coin: 'BTC' as Coin, tf: 900 as TF, t: g.t, c: g.c })),
  ...(SEGS2_RAW as { coin: Coin; tf: string; t: number; c: Candle[] }[]).map((g) => ({ coin: g.coin, tf: TF_OF[g.tf], t: g.t, c: g.c })),
];
// Typical spread and top-of-book depth (USD) for each coin
const MKT: Record<Coin, { spread: number; depth: number }> = {
  BTC: { spread: 0.0002, depth: 2_500_000 },
  ETH: { spread: 0.0003, depth: 1_200_000 },
  SOL: { spread: 0.0006, depth: 400_000 },
};

type Pos = { side: Side; entry: number; qty: number; stop: number | null; target: number | null; risk: number; feeIn: number; coin: Coin; mode: Mode; at: number; slip?: number };
type Closed = Pos & { exit: number; feeOut: number; pnl: number; r: number | null; why: 'stop' | 'target' | 'manual' | 'end'; closedAt: number; slipOut?: number; gap?: boolean };
type Pending = { side: Side; limit: number; qty: number; stop: number | null; target: number | null; risk: number; coin: Coin; mode: Mode; at: number };
type Fill = { what: string; price: number; qty: number; fee: number; slip: number; coin: Coin };
type Sim = { balance: number; trades: Closed[]; live: Pos | null; livePending: Pending | null; replayDay: string | null; replaysToday: number; coach?: boolean; book?: boolean; ind?: boolean };
const KEY = 'tradereps_sim_v1';
const EMPTY: Sim = { balance: START_BAL, trades: [], live: null, livePending: null, replayDay: null, replaysToday: 0 };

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

/** Bid / ask around the last trade price. */
export function quote(mid: number, coin: Coin = 'BTC') {
  const h = (mid * MKT[coin].spread) / 2;
  return { bid: mid - h, ask: mid + h };
}
/** Market order fill: pay the spread plus slippage that grows with size. */
function marketFill(mid: number, side: 'buy' | 'sell', qty: number, coin: Coin = 'BTC') {
  const { bid, ask } = quote(mid, coin);
  const notional = qty * mid;
  const slipPct = (notional / MKT[coin].depth) * 0.002 + Math.random() * 0.00004;
  const px = side === 'buy' ? ask * (1 + slipPct) : bid * (1 - slipPct);
  return { px, slip: Math.abs(px - (side === 'buy' ? ask : bid)) * qty };
}

function closePos(p: Pos, raw: number, why: Closed['why'], gapOpen?: number): Closed {
  // Stops and manual closes are market orders (spread + slippage, taker fee). Targets are resting limits (exact price, maker fee).
  let exit = raw, feeRate = FEE, slipOut = 0;
  if (why === 'target') feeRate = MAKER;
  else {
    const base = gapOpen != null ? gapOpen : raw; // price gapped through the stop: fill at the open
    const f = marketFill(base, p.side === 'long' ? 'sell' : 'buy', p.qty, p.coin);
    exit = f.px;
    slipOut = f.slip;
  }
  const feeOut = exit * p.qty * feeRate;
  const gross = (p.side === 'long' ? exit - p.entry : p.entry - exit) * p.qty;
  const pnl = gross - p.feeIn - feeOut;
  return { ...p, exit, feeOut, pnl, r: p.risk > 0 ? pnl / p.risk : null, why, closedAt: Date.now(), slipOut, gap: gapOpen != null };
}

/** Did this candle hit the stop or target? Stop checked first (worst case). Gaps fill at the open. */
function hit(p: Pos, c: Candle): { price: number; why: 'stop' | 'target'; gap?: number } | null {
  const [o, h, l] = c;
  if (p.side === 'long') {
    if (p.stop != null && l <= p.stop) return { price: p.stop, why: 'stop', gap: o < p.stop ? o : undefined };
    if (p.target != null && h >= p.target) return { price: p.target, why: 'target' };
  } else {
    if (p.stop != null && h >= p.stop) return { price: p.stop, why: 'stop', gap: o > p.stop ? o : undefined };
    if (p.target != null && l <= p.target) return { price: p.target, why: 'target' };
  }
  return null;
}
/** Does a resting limit order fill on this candle? */
function limitFills(o: Pending, c: Candle) {
  const [op, h, l] = c;
  if (o.side === 'long' && l <= o.limit) return Math.min(op, o.limit);
  if (o.side === 'short' && h >= o.limit) return Math.max(op, o.limit);
  return null;
}
function openFromLimit(o: Pending, px: number): Pos {
  return { side: o.side, entry: px, qty: o.qty, stop: o.stop, target: o.target, risk: o.risk, feeIn: px * o.qty * MAKER, coin: o.coin, mode: o.mode, at: Date.now(), slip: 0 };
}

const money = (v: number) => (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (v: number) => (v >= 0 ? '+' : '') + money(v);
const px2 = (v: number) => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ---------------- live data ---------------- */

function useCandles(coin: Coin, tf: TF, on: boolean) {
  const [d, setD] = useState<{ c: Candle[]; live: boolean; t?: number[] }>({ c: [], live: false });
  useEffect(() => {
    if (!on) return;
    let alive = true;
    let ws: WebSocket | null = null;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;
    const loadCoinbase = async () => {
      const r = await fetch(`https://api.exchange.coinbase.com/products/${coin}-USD/candles?granularity=${tf}`);
      const j = await r.json();
      if (!Array.isArray(j) || j.length < 20) throw new Error('bad');
      const rows = j.slice(0, 70).reverse();
      return { c: rows.map((x: number[]) => [x[3], x[2], x[1], x[4]] as Candle), t: rows.map((x: number[]) => x[0]) };
    };
    const loadBinance = async () => {
      const iv = tf === 60 ? '1m' : tf === 300 ? '5m' : tf === 900 ? '15m' : tf === 3600 ? '1h' : '1d';
      const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${coin}USDT&interval=${iv}&limit=70`);
      const j = await r.json();
      if (!Array.isArray(j) || j.length < 20) throw new Error('bad');
      return { c: j.map((x: any[]) => [+x[1], +x[2], +x[3], +x[4]] as Candle), t: j.map((x: any[]) => Math.floor(x[0] / 1000)) };
    };
    // Apply one live trade price to the last candle (or start a new candle when the period rolls over)
    const tick = (price: number) => {
      if (!alive || !price) return;
      setD((p) => {
        if (!p.c.length || !p.t) return p;
        const c = p.c.slice();
        const t = p.t.slice();
        const bucket = Math.floor(Date.now() / 1000 / tf) * tf;
        const lastT = t[t.length - 1];
        if (bucket > lastT) {
          const prev = c[c.length - 1][3];
          c.push([prev, Math.max(prev, price), Math.min(prev, price), price]);
          t.push(bucket);
          if (c.length > 90) { c.shift(); t.shift(); }
        } else {
          const [o, h, l] = c[c.length - 1];
          c[c.length - 1] = [o, Math.max(h, price), Math.min(l, price), price];
        }
        return { ...p, c, t };
      });
    };
    const openStream = () => {
      try {
        ws = new WebSocket('wss://ws-feed.exchange.coinbase.com');
        ws.onopen = () => ws?.send(JSON.stringify({ type: 'subscribe', product_ids: [`${coin}-USD`], channels: ['ticker'] }));
        ws.onmessage = (m: any) => {
          try {
            const j = JSON.parse(m.data);
            if (j.type === 'ticker' && j.price) tick(+j.price);
          } catch {}
        };
        ws.onclose = () => { if (alive) setTimeout(() => alive && openStream(), 3000); };
      } catch {}
    };
    const load = async (first: boolean) => {
      try {
        const r = await loadCoinbase();
        if (alive) setD({ c: r.c, live: true, t: r.t });
        if (first) openStream();
      } catch {
        try {
          const r = await loadBinance();
          if (alive) setD({ c: r.c, live: true, t: r.t });
          // No Coinbase stream: refresh the last candle every 2 seconds instead
          if (first && !fallbackTimer) {
            fallbackTimer = setInterval(async () => {
              try {
                const q = await fetch(`https://data-api.binance.vision/api/v3/ticker/price?symbol=${coin}USDT`);
                const j = await q.json();
                tick(+j.price);
              } catch {}
            }, 2000);
          }
        } catch {
          // Offline fallback: a real past BTC chart, clearly labeled
          if (alive) setD((p) => (p.c.length ? p : { c: SEGS[3].c.slice(0, 70), live: false }));
        }
      }
    };
    setD({ c: [], live: false });
    load(true);
    const t = setInterval(() => load(false), 60000);
    return () => {
      alive = false;
      clearInterval(t);
      if (fallbackTimer) clearInterval(fallbackTimer);
      if (ws) { ws.onclose = null; ws.close(); }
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


/* ---------------- order book + receipt ---------------- */

function OrderBook({ mid, coin }: { mid: number; coin: Coin }) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 1500);
    return () => clearInterval(t);
  }, []);
  if (!mid) return null;
  const { bid, ask } = quote(mid, coin);
  const step = mid * 0.00012;
  const rnd = (i: number) => {
    const x = Math.sin(i * 12.9898 + tick * 78.233 + mid) * 43758.5453;
    return x - Math.floor(x);
  };
  const lvl = (i: number, sideK: number) => ({ p: sideK > 0 ? ask + step * i : bid - step * i, q: (0.05 + rnd(i * sideK + 7) * 1.6) * (1 + i * 0.35) * (MKT[coin].depth / 2_500_000) * (60000 / mid) });
  const asks = [5, 4, 3, 2, 1, 0].map((i) => lvl(i, 1));
  const bids = [0, 1, 2, 3, 4, 5].map((i) => lvl(i, -1));
  const mx = Math.max(...asks.map((a) => a.q), ...bids.map((b) => b.q));
  const row = (p: number, q: number, col: string, key: string) => (
    <View key={key} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2, paddingHorizontal: 6 }}>
      <View style={{ position: 'absolute', right: 0, top: 1, bottom: 1, width: `${(q / mx) * 100}%`, backgroundColor: col, opacity: 0.12, borderRadius: 3 }} />
      <Text style={{ color: col, fontFamily: F.med, fontSize: 12 }}>{px2(p)}</Text>
      <Text style={{ color: C.dim, fontFamily: F.med, fontSize: 12 }}>{q.toFixed(4)}</Text>
    </View>
  );
  return (
    <Card style={{ marginTop: 12, padding: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, paddingHorizontal: 6 }}>
        <Text style={T.label}>Order book</Text>
        <Text style={[T.label, { color: C.faint }]}>simulated depth</Text>
      </View>
      {asks.map((a, i) => row(a.p, a.q, C.red, 'a' + i))}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, paddingHorizontal: 6, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line, marginVertical: 2 }}>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 13.5 }}>{px2(mid)}</Text>
        <Text style={[T.dim, { fontSize: 12 }]}>Spread {px2(ask - bid)} ({((ask - bid) / mid * 100).toFixed(3)}%)</Text>
      </View>
      {bids.map((b, i) => row(b.p, b.q, C.green, 'b' + i))}
    </Card>
  );
}

function FillReceipt({ f, onClose }: { f: Fill; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [f]);
  return (
    <Pop>
      <Pressable onPress={onClose}>
        <View style={{ marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: C.cardHi, borderWidth: 1, borderColor: C.line }}>
          <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 14 }}>✓ {f.what}</Text>
          <Text style={[T.dim, { fontSize: 12.5, marginTop: 2 }]}>
            {f.qty.toFixed(5)} {f.coin} @ {px2(f.price)} · fee {money(f.fee)}{f.slip > 0.005 ? ` · slippage ${money(f.slip)}` : ''}
          </Text>
        </View>
      </Pressable>
    </Pop>
  );
}

/* ---------------- order ticket ---------------- */

type Ticket = { side: Side; riskPct: number; stopK: 'tight' | 'atr' | 'swing' | 'none' | 'custom'; rr: 0 | 1 | 2 | 3 | -1 };
type OrderOut = { side: Side; type: 'market' | 'limit'; limit: number | null; qty: number; stop: number | null; target: number | null; risk: number };

const num = (v: string) => {
  const n = parseFloat(v.replace(/[$,\s]/g, ''));
  return isFinite(n) && n > 0 ? n : null;
};
const inputSt = { backgroundColor: C.bg2, borderWidth: 1, borderColor: C.line, borderRadius: 10, height: 42, paddingHorizontal: 12, color: C.txt, fontFamily: F.bold, fontSize: 15, marginTop: 8 } as const;

function levels(c: Candle[], side: Side, price: number, t: Ticket, cs?: number | null, ct?: number | null) {
  const a = atr(c, 14);
  const look = c.slice(-12);
  let stop: number | null = null;
  if (t.stopK === 'tight') stop = side === 'long' ? price * 0.999 : price * 1.001;
  if (t.stopK === 'atr') stop = side === 'long' ? price - 1.5 * a : price + 1.5 * a;
  if (t.stopK === 'swing') {
    const sw = side === 'long' ? Math.min(...look.map((x) => x[2])) - a * 0.2 : Math.max(...look.map((x) => x[1])) + a * 0.2;
    stop = side === 'long' ? Math.min(sw, price - a * 0.5) : Math.max(sw, price + a * 0.5);
  }
  if (t.stopK === 'custom') stop = cs ?? null;
  const dist = stop != null ? Math.abs(price - stop) : null;
  const target = t.rr === -1 ? ct ?? null : dist && t.rr ? (side === 'long' ? price + dist * t.rr : price - dist * t.rr) : null;
  return { stop, target, dist };
}

function TicketCard({ c, price, balance, side: side0, coin = 'BTC', onCancel, onConfirm, preset, coach, startAdv }: { c: Candle[]; price: number; balance: number; side: Side; coin?: Coin; preset?: Ticket['stopK']; coach?: boolean; startAdv?: boolean; onCancel: () => void; onConfirm: (o: OrderOut) => void }) {
  const [side, setSide] = useState<Side>(side0);
  const [t, setT] = useState<Ticket>({ side: side0, riskPct: 1, stopK: preset || 'swing', rr: 2 });
  const [otype, setOtype] = useState<'market' | 'limit'>('market');
  const [sizeBy, setSizeBy] = useState<'risk' | 'amount'>('risk');
  const [amtPct, setAmtPct] = useState(25);
  const [limOff, setLimOff] = useState(0.3); // % away from price, in your favor
  const [cStop, setCStop] = useState('');
  const [cTgt, setCTgt] = useState('');
  const [cAmt, setCAmt] = useState('');
  const [cLim, setCLim] = useState('');
  const [adv, setAdv] = useState(!!startAdv);
  const { bid, ask } = quote(price, coin);
  const ref = otype === 'limit' ? (limOff === -1 ? num(cLim) || price : side === 'long' ? price * (1 - limOff / 100) : price * (1 + limOff / 100)) : side === 'long' ? ask : bid;
  const { stop, target, dist } = levels(c, side, ref, t, num(cStop), num(cTgt));
  const long = side === 'long';
  const err =
    t.stopK === 'custom' && !stop ? 'Type your stop price.'
    : stop != null && (long ? stop >= ref : stop <= ref) ? (long ? 'Your stop must be below your entry.' : 'Your stop must be above your entry.')
    : t.rr === -1 && !target ? 'Type your target price.'
    : target != null && (long ? target <= ref : target >= ref) ? (long ? 'Your target must be above your entry.' : 'Your target must be below your entry.')
    : sizeBy === 'amount' && amtPct === -1 && !num(cAmt) ? 'Type how many dollars to trade.'
    : null;
  let qty: number;
  if (sizeBy === 'risk' && dist) qty = (balance * t.riskPct) / 100 / dist;
  else if (sizeBy === 'amount' && amtPct === -1) qty = (num(cAmt) || 0) / ref;
  else qty = (balance * (sizeBy === 'amount' ? amtPct : Math.min(50, t.riskPct * 10))) / 100 / ref;
  const maxQty = (balance * 0.99) / ref / (1 + FEE);
  const capped = qty > maxQty;
  qty = Math.min(qty, maxQty);
  const notional = qty * ref;
  const feeIn = notional * (otype === 'limit' ? MAKER : FEE);
  const est = otype === 'market' ? marketFill(price, side === 'long' ? 'buy' : 'sell', qty, coin) : null;
  const lossAtStop = dist ? qty * dist + feeIn + (stop ?? 0) * qty * FEE : null;
  const a = atr(c, 14);
  return (
    <Card style={{ marginTop: 12, borderColor: side === 'long' ? '#A8E5C9' : '#F5B8BA' }}>
      {adv ? (
        <View style={{ marginBottom: 10 }}>
          <Seg2 value={side} onPick={setSide} opts={[{ v: 'long', t: 'Buy / Long' }, { v: 'short', t: 'Sell / Short' }]} />
        </View>
      ) : null}
      <Text style={{ color: side === 'long' ? C.green : C.red, fontFamily: F.black, fontSize: 18 }}>{side === 'long' ? 'Buy' : 'Sell short'} {coin}</Text>
      <Text style={[T.dim, { fontSize: 12.5, marginTop: 2 }]}>Bid {px2(bid)} · Ask {px2(ask)}</Text>
      {adv ? (
      <View>
      <View style={{ marginTop: 10 }}>
        <Seg2 value={otype} onPick={setOtype} opts={[{ v: 'market', t: 'Market' }, { v: 'limit', t: 'Limit' }]} />
      </View>
      {otype === 'limit' ? (
        <View>
          <Chips label={`Limit price · ${px2(ref)}`} value={limOff} onPick={setLimOff} opts={[{ v: 0.1, t: '0.1% better' }, { v: 0.3, t: '0.3%' }, { v: 1, t: '1%' }, { v: -1, t: 'My price' }]} />
          {limOff === -1 ? <TextInput value={cLim} onChangeText={setCLim} placeholder={`Limit price, e.g. ${Math.round(price * (long ? 0.995 : 1.005))}`} placeholderTextColor={C.faint} keyboardType="decimal-pad" style={inputSt} /> : null}
        </View>
      ) : null}
      <View style={{ marginTop: 12 }}>
        <Seg2 value={sizeBy} onPick={setSizeBy} opts={[{ v: 'risk', t: 'Size by risk' }, { v: 'amount', t: 'Size by amount' }]} />
      </View>
      {sizeBy === 'risk' ? (
        <Chips label="Risk per trade" value={t.riskPct} onPick={(v) => setT({ ...t, riskPct: v })} opts={[{ v: 0.5, t: '0.5%' }, { v: 1, t: '1%' }, { v: 2, t: '2%' }, { v: 5, t: '5%' }]} />
      ) : (
        <View>
          <Chips label="Amount of balance" value={amtPct} onPick={setAmtPct} opts={[{ v: 10, t: '10%' }, { v: 25, t: '25%' }, { v: 100, t: 'Max' }, { v: -1, t: 'My amount' }]} />
          {amtPct === -1 ? <TextInput value={cAmt} onChangeText={setCAmt} placeholder="Dollars to trade, e.g. 2500" placeholderTextColor={C.faint} keyboardType="decimal-pad" style={inputSt} /> : null}
        </View>
      )}
      <Chips
        label="Stop-loss (stop-market)"
        value={t.stopK}
        onPick={(v) => setT({ ...t, stopK: v })}
        opts={[{ v: 'swing', t: side === 'long' ? 'Below swing low' : 'Above swing high' }, { v: 'atr', t: '1.5x avg move' }, { v: 'custom', t: 'My price' }, { v: 'none', t: 'No stop' }]}
      />
      {t.stopK === 'custom' ? <TextInput value={cStop} onChangeText={setCStop} placeholder={`Stop price, e.g. ${Math.round(price * (long ? 0.99 : 1.01))}`} placeholderTextColor={C.faint} keyboardType="decimal-pad" style={inputSt} /> : null}
      <Chips
        label="Take-profit (limit)"
        value={t.rr}
        onPick={(v) => setT({ ...t, rr: v })}
        opts={t.stopK === 'none' ? [{ v: -1, t: 'My price' }, { v: 0, t: 'None' }] : [{ v: 1, t: '1R' }, { v: 2, t: '2R' }, { v: 3, t: '3R' }, { v: -1, t: 'My price' }, { v: 0, t: 'None' }]}
      />
      {t.rr === -1 ? <TextInput value={cTgt} onChangeText={setCTgt} placeholder={`Target price, e.g. ${Math.round(price * (long ? 1.02 : 0.98))}`} placeholderTextColor={C.faint} keyboardType="decimal-pad" style={inputSt} /> : null}
      </View>
      ) : null}
      <View style={{ marginTop: 12, backgroundColor: C.bg2, borderRadius: 12, padding: 12 }}>
        <Row k={otype === 'market' ? 'Est. fill price' : 'Limit price'} v={px2(est ? est.px : ref)} />
        <Row k="Size" v={`${money(notional)} · ${qty.toFixed(qty < 1 ? 5 : 3)} ${coin}`} />
        <Row k="Stop" v={stop ? `${px2(stop)} (${((Math.abs(ref - stop) / ref) * 100).toFixed(2)}%)` : 'None'} col={stop ? C.red : C.gold} />
        <Row k="Target" v={target ? px2(target) : 'None'} col={target ? C.green : C.dim} />
        <Row k="Max loss (incl. fees)" v={lossAtStop ? money(lossAtStop) : 'Unlimited'} col={C.red} />
        <Row k={`Entry fee (${otype === 'market' ? 'taker 0.25%' : 'maker 0.15%'})`} v={money(feeIn)} />
        {adv && est && est.slip > 0.005 ? <Row k="Est. spread + slippage" v={money(est.slip + (ask - bid) / 2 * qty)} /> : null}
      </View>
      <Pressable onPress={() => { haptic('tap'); setAdv(!adv); }} hitSlop={8} style={{ alignSelf: 'center', marginTop: 12 }}>
        <Text style={{ color: C.accent, fontFamily: F.bold, fontSize: 13.5 }}>{adv ? 'Hide options' : 'Customize order (limit, size, stop, target)'}</Text>
      </Pressable>
      {capped ? <Text style={{ color: C.gold, fontFamily: F.med, fontSize: 13, marginTop: 8 }}>Capped at your balance. Spot trading has no leverage.</Text> : null}
      {otype === 'limit' ? <Text style={[T.dim, { fontSize: 12.5, marginTop: 8 }]}>A limit order waits on the book. It only fills if price reaches {px2(ref)}, and it might never fill.</Text> : null}
      {err ? <Text style={{ color: C.red, fontFamily: F.bold, fontSize: 13, marginTop: 8 }}>{err}</Text> : null}
      {coach && stop != null && dist && dist < a * 0.7 ? (
        <Text style={{ color: C.gold, fontFamily: F.med, fontSize: 13, marginTop: 8 }}>Coach: this stop is smaller than a normal candle ({((a / price) * 100).toFixed(2)}%). Noise will likely hit it.</Text>
      ) : null}
      {coach && t.stopK === 'none' ? <Text style={{ color: C.gold, fontFamily: F.med, fontSize: 13, marginTop: 8 }}>Coach: with no stop, one bad move can take a big piece of your account.</Text> : null}
      {coach && lossAtStop && dist && feeIn * 2 > qty * dist * 0.5 ? <Text style={{ color: C.gold, fontFamily: F.med, fontSize: 13, marginTop: 8 }}>Coach: fees in and out (about {money(feeIn * 2)}) are over half your planned risk. Your stop is too tight for this size.</Text> : null}
      {coach && sizeBy === 'risk' && t.riskPct >= 5 ? <Text style={{ color: C.gold, fontFamily: F.med, fontSize: 13, marginTop: 8 }}>Coach: 5% per trade means 10 losses in a row cuts your account by about 40%.</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
        <Btn label="Cancel" outline small onPress={onCancel} style={{ flex: 1 }} />
        <Btn
          label={otype === 'market' ? (side === 'long' ? 'Buy now' : 'Sell now') : 'Place limit order'}
          small
          disabled={!!err || qty <= 0}
          color={side === 'long' ? C.greenDark : C.redDark}
          onPress={() => onConfirm({ side, type: otype, limit: otype === 'limit' ? ref : null, qty, stop, target, risk: dist ? qty * dist : 0 })}
          style={{ flex: 2 }}
        />
      </View>
    </Card>
  );
}

function openMarket(o: OrderOut, side: Side, mid: number, coin: Coin, mode: Mode): { pos: Pos; fill: Fill } {
  const f = marketFill(mid, side === 'long' ? 'buy' : 'sell', o.qty, coin);
  // keep the planned stop distance from the real fill
  const shift = f.px - (side === 'long' ? quote(mid, coin).ask : quote(mid, coin).bid);
  const stop = o.stop != null ? o.stop + shift : null;
  const target = o.target != null ? o.target + shift : null;
  const feeIn = f.px * o.qty * FEE;
  return {
    pos: { side, entry: f.px, qty: o.qty, stop, target, risk: stop != null ? Math.abs(f.px - stop) * o.qty : 0, feeIn, coin, mode, at: Date.now(), slip: f.slip },
    fill: { what: side === 'long' ? 'Bought at market' : 'Sold short at market', price: f.px, qty: o.qty, fee: feeIn, slip: f.slip, coin },
  };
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
      <Card style={{ marginTop: 12, borderColor: '#C9CCFF', backgroundColor: '#ECF8CF' }}>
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

/* ---------------- edit stop / target while in a trade ---------------- */

function EditLevels({ pos, price, onSave }: { pos: Pos; price: number; onSave: (stop: number | null, target: number | null) => void }) {
  const [open, setOpen] = useState(false);
  const [st, setSt] = useState(pos.stop ? pos.stop.toFixed(2) : '');
  const [tg, setTg] = useState(pos.target ? pos.target.toFixed(2) : '');
  const long = pos.side === 'long';
  if (!open)
    return (
      <View style={{ flexDirection: 'row', gap: 14, marginTop: 10 }}>
        <Pressable onPress={() => setOpen(true)}><Text style={{ color: C.accent, fontFamily: F.bold, fontSize: 13 }}>Edit stop / target</Text></Pressable>
        {pos.stop != null && (long ? price > pos.entry && pos.stop < pos.entry : price < pos.entry && pos.stop > pos.entry) ? (
          <Pressable onPress={() => { haptic('tap'); onSave(pos.entry, pos.target); }}><Text style={{ color: C.accent, fontFamily: F.bold, fontSize: 13 }}>Move stop to breakeven</Text></Pressable>
        ) : null}
      </View>
    );
  const sv = st.trim() ? num(st) : null;
  const tv = tg.trim() ? num(tg) : null;
  const err =
    st.trim() && !sv ? 'Stop is not a number.'
    : sv != null && (long ? sv >= price : sv <= price) ? `Stop must be ${long ? 'below' : 'above'} the current price (${px2(price)}).`
    : tg.trim() && !tv ? 'Target is not a number.'
    : tv != null && (long ? tv <= price : tv >= price) ? `Target must be ${long ? 'above' : 'below'} the current price.`
    : null;
  return (
    <View style={{ marginTop: 10 }}>
      <Text style={T.label}>Stop (leave empty for none)</Text>
      <TextInput value={st} onChangeText={setSt} keyboardType="decimal-pad" placeholder="No stop" placeholderTextColor={C.faint} style={inputSt} />
      <Text style={[T.label, { marginTop: 10 }]}>Target (leave empty for none)</Text>
      <TextInput value={tg} onChangeText={setTg} keyboardType="decimal-pad" placeholder="No target" placeholderTextColor={C.faint} style={inputSt} />
      {err ? <Text style={{ color: C.red, fontFamily: F.bold, fontSize: 13, marginTop: 8 }}>{err}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
        <Btn small outline label="Cancel" style={{ flex: 1 }} onPress={() => setOpen(false)} />
        <Btn small label="Save" disabled={!!err} style={{ flex: 1 }} onPress={() => { onSave(sv, tv); setOpen(false); haptic('tap'); }} />
      </View>
    </View>
  );
}
const withLevels = (p: Pos, stop: number | null, target: number | null): Pos => ({ ...p, stop, target, risk: p.risk > 0 ? p.risk : stop != null ? Math.max(0, (p.side === 'long' ? p.entry - stop : stop - p.entry) * p.qty) : 0 }); // R stays measured against your first planned risk

/* ---------------- shared trade layout (Figma v2) ---------------- */

const SW = Math.min(Dimensions.get('window').width, 520);
const COINS: Record<Coin, { bg: string; s: string }> = { BTC: { bg: '#F7931A', s: '₿' }, ETH: { bg: '#627EEA', s: 'Ξ' }, SOL: { bg: '#9945FF', s: '◎' } };

function AssetRow({ coin, price, chg, sub, onCoin }: { coin: Coin; price: number; chg: number; sub: string; onCoin?: () => void }) {
  return (
    <Pressable disabled={!onCoin} onPress={onCoin} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: COINS[coin].bg, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontFamily: F.black, fontSize: 15 }}>{COINS[coin].s}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15 }}>{coin} / USD{onCoin ? '  ⌄' : ''}</Text>
        <Text style={{ color: C.faint, fontFamily: F.reg, fontSize: 12 }}>{sub}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <TickerText value={price} text={price ? price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'} style={{ color: C.txt, fontFamily: F.bold, fontSize: 20, letterSpacing: -0.3 }} />
        <Text style={{ color: chg >= 0 ? C.green : C.red, fontFamily: F.bold, fontSize: 12 }}>{chg >= 0 ? '+' : ''}{(chg * 100).toFixed(2)}% on chart</Text>
      </View>
    </Pressable>
  );
}

function TfRow({ tfs, tf, onTf, ind, onInd }: { tfs: TF[]; tf: TF; onTf?: (t: TF) => void; ind: boolean; onInd: () => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {tfs.map((x) => {
          const on = x === tf;
          return (
            <Pressable key={x} disabled={!onTf} onPress={() => { haptic('tap'); onTf?.(x); }}>
              <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: on ? C.cardHi : 'transparent', borderWidth: 1, borderColor: on ? C.line : 'transparent' }}>
                <Text style={{ color: on ? C.txt : C.faint, fontFamily: on ? F.bold : F.med, fontSize: 13 }}>{TF_LABEL[x]}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Pressable onPress={() => { haptic('tap'); onInd(); }} hitSlop={8}>
        <Text style={{ color: ind ? C.accent : C.dim, fontFamily: F.med, fontSize: 13 }}>⚙ Indicators{ind ? ' · EMA' : ''}</Text>
      </Pressable>
    </View>
  );
}

function BigChart({ c, marks, times, ema: e }: { c: Candle[]; marks?: { price: number; color: string; label: string }[]; times: (string | null)[]; ema?: boolean }) {
  return (
    <View style={{ marginHorizontal: -16, marginTop: 10, backgroundColor: '#FFFFFF' }}>
      {c.length ? <CandleChart c={c} width={SW} height={SW < 380 ? 240 : 300} marks={marks} axis times={times} lastTag ema={e ? [20, 50] : undefined} /> : <View style={{ height: SW < 380 ? 240 : 300 }} />}
    </View>
  );
}

function PosCard({ pos, coin, unreal, children }: { pos: Pos; coin: Coin; unreal: number; children?: React.ReactNode }) {
  const long = pos.side === 'long';
  const f0 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: v >= 1000 ? 0 : 2 });
  return (
    <Card style={{ marginTop: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ backgroundColor: long ? C.greenSoft : C.redSoft, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}>
          <Text style={{ color: long ? C.green : C.red, fontFamily: F.bold, fontSize: 11, letterSpacing: 0.4 }}>{long ? 'LONG' : 'SHORT'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 14 }}>{pos.qty.toFixed(4)} {coin} · {money(pos.qty * pos.entry).replace('.00', '')}</Text>
          <Text style={{ color: C.faint, fontFamily: F.reg, fontSize: 12 }}>Stop {pos.stop ? f0(pos.stop) : 'none'} · Target {pos.target ? f0(pos.target) : 'none'}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: unreal >= 0 ? C.green : C.red, fontFamily: F.bold, fontSize: 16 }}>{signed(unreal)}</Text>
          <Text style={{ color: C.faint, fontFamily: F.reg, fontSize: 11 }}>after fees</Text>
        </View>
      </View>
      {children}
    </Card>
  );
}

function BuySell({ onBuy, onSell, disabled }: { onBuy: () => void; onSell: () => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
      <Btn label="Buy" color={C.green} textColor="#fff" disabled={disabled} onPress={onBuy} style={{ flex: 1 }} />
      <Btn label="Sell" color={C.red} disabled={disabled} onPress={onSell} style={{ flex: 1 }} />
    </View>
  );
}

function LinkRow({ onCustomize, onMore, mid }: { onCustomize?: () => void; onMore: () => void; mid?: { t: string; go: () => void } }) {
  const st = { color: C.dim, fontFamily: F.med, fontSize: 14 } as const;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 }}>
      <Pressable disabled={!onCustomize} onPress={onCustomize} hitSlop={8}><Text style={[st, !onCustomize && { opacity: 0 }]}>Customize order</Text></Pressable>
      {mid ? <Pressable onPress={mid.go} hitSlop={8}><Text style={st}>{mid.t}</Text></Pressable> : null}
      <Pressable onPress={onMore} hitSlop={8}><Text style={st}>More ···</Text></Pressable>
    </View>
  );
}

/** Replay charts hide the date; show times of day so the axis still reads like a real chart. */
function replayTimes(n: number, seg: number) {
  const g = RSEGS[seg];
  if (g.tf === 86400) return Array.from({ length: n }).map((_, i) => (i > 0 && i % 20 === 0 && i < n - 2 ? `Day ${i}` : null));
  const every = 12; // a label every 3h on 15m, every 12h on 1h
  return Array.from({ length: n }).map((_, i) => {
    const d = new Date((g.t + i * g.tf) * 1000);
    const ok = (Math.floor((g.t + i * g.tf) / g.tf) % every) === 0 && i > 1 && i < n - 2;
    return ok ? `${String(d.getUTCHours()).padStart(2, '0')}:00` : null;
  });
}
function liveTimes(t: number[] | undefined, n: number) {
  if (!t || !t.length) return Array.from({ length: n }).map(() => null);
  const every = Math.max(1, Math.round(n / 4));
  return t.map((x, i) => (i % every === Math.floor(every / 2) ? new Date(x * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }) : null));
}

/* ---------------- replay ---------------- */

function pickSeg(coin: Coin = 'BTC', tf: TF = 900) {
  const pool = RSEGS.map((g, i) => ({ g, i })).filter(({ g }) => g.coin === coin && g.tf === tf);
  return pool[Math.floor(Math.random() * pool.length)].i;
}
const START_SHOWN = 45;

function PendingCard({ o, onCancel }: { o: Pending; onCancel: () => void }) {
  return (
    <Card style={{ marginTop: 12, borderColor: C.line }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 15 }}>Open order · {o.side === 'long' ? 'Buy' : 'Sell'} limit</Text>
        <Text style={[T.label, { color: C.gold }]}>WAITING</Text>
      </View>
      <Text style={[T.dim, { marginTop: 4 }]}>{o.qty.toFixed(5)} {o.coin} @ {px2(o.limit)} · Stop {o.stop ? px2(o.stop) : 'none'} · Target {o.target ? px2(o.target) : 'none'}</Text>
      <Text style={[T.dim, { marginTop: 4, fontSize: 12 }]}>Fills only if price trades at {px2(o.limit)} or better. If it fills, your stop and target go live right away.</Text>
      <Btn small outline label="Cancel order" style={{ marginTop: 10 }} onPress={onCancel} />
    </Card>
  );
}

function marksFor(pos: Pos | null, pend: Pending | null) {
  if (pos) return [{ price: pos.entry, color: '#E2E8F0', label: 'IN' }, ...(pos.stop ? [{ price: pos.stop, color: C.red, label: 'SL' }] : []), ...(pos.target ? [{ price: pos.target, color: C.green, label: 'TP' }] : [])];
  if (pend) return [{ price: pend.limit, color: C.gold, label: 'L' }];
  return undefined;
}

function Replay({ sim, save, pro, onPaywall, W, onMore }: { sim: Sim; save: (s: Sim) => void; pro: boolean; onPaywall: () => void; W: number; onMore: () => void }) {
  const coachOn = !!sim.coach;
  const [seg, setSeg] = useState(() => pickSeg());
  const [shown, setShown] = useState(START_SHOWN);
  const [pos, setPos] = useState<Pos | null>(null);
  const [pend, setPend] = useState<Pending | null>(null);
  const [done, setDone] = useState<Closed | null>(null);
  const [fill, setFill] = useState<Fill | null>(null);
  const [ticket, setTicket] = useState<Side | null>(null);
  const [advT, setAdvT] = useState(false);
  const [coach, setCoach] = useState<Side | null>(null);
  const [coached, setCoached] = useState(false);
  const [preset, setPreset] = useState<Ticket['stopK'] | undefined>();
  const [playing, setPlaying] = useState(false);
  const book = !!sim.book;
  const rs = RSEGS[seg];
  const all = rs.c;
  const vis = all.slice(0, shown);
  const price = vis[vis.length - 1][3];
  const ended = shown >= all.length;
  const usedToday = sim.replayDay === today() ? sim.replaysToday : 0;
  const locked = !pro && usedToday >= 1 && !pos && !pend && !done;

  const finish = (p: Pos, exit: number, why: Closed['why'], gap?: number) => {
    const cl = closePos(p, exit, why, gap);
    setPos(null);
    setDone(cl);
    setPlaying(false);
    setFill(null);
    const day = today();
    save({ ...sim, balance: sim.balance + cl.pnl, trades: [cl, ...sim.trades].slice(0, 300), replayDay: day, replaysToday: (sim.replayDay === day ? sim.replaysToday : 0) + 1 });
    haptic(cl.pnl >= 0 ? 'good' : 'bad');
  };

  const step = () => {
    if (ended) return;
    const nx = all[shown];
    setShown(shown + 1);
    let p = pos;
    if (!p && pend) {
      const px = limitFills(pend, nx);
      if (px != null) {
        p = openFromLimit(pend, px);
        setPend(null);
        setPos(p);
        setFill({ what: pend.side === 'long' ? 'Limit buy filled' : 'Limit sell filled', price: px, qty: p.qty, fee: p.feeIn, slip: 0, coin: p.coin });
        haptic('big');
      } else if (shown + 1 >= all.length) {
        setPend(null);
        setPlaying(false);
      }
    }
    if (p) {
      const h = hit(p, nx);
      if (h) return finish(p, h.price, h.why, h.gap);
      if (shown + 1 >= all.length) return finish(p, nx[3], 'end');
    }
  };
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(step, 380);
    return () => clearTimeout(t);
  });

  const { bid, ask } = quote(price, rs.coin);
  // Unrealized P/L marks to the price you could close at (bid for longs, ask for shorts)
  const unreal = pos ? (pos.side === 'long' ? bid - pos.entry : pos.entry - ask) * pos.qty - pos.feeIn : 0;

  // Switch coin or timeframe: loads a fresh real chart (only while flat, so a trade is never orphaned)
  const busy = !!pos || !!pend;
  const switchTo = (coin: Coin, tf: TF) => {
    if (busy) return;
    setSeg(pickSeg(coin, tf));
    setShown(START_SHOWN);
    setDone(null);
    setTicket(null);
    setCoach(null);
    setPlaying(false);
  };

  const newReplay = () => {
    if (!pro && (sim.replayDay === today() ? sim.replaysToday : 0) >= 1) return onPaywall();
    setSeg(pickSeg(rs.coin, rs.tf));
    setShown(START_SHOWN);
    setDone(null);
    setPos(null);
    setPend(null);
    setTicket(null);
    setCoach(null);
  };

  return (
    <View>
      <AssetRow coin={rs.coin} price={price} chg={price / vis[0][0] - 1} sub={`Replay · real past ${TF_LABEL[rs.tf]} chart`} onCoin={busy ? undefined : () => switchTo(rs.coin === 'BTC' ? 'ETH' : rs.coin === 'ETH' ? 'SOL' : 'BTC', rs.tf)} />
      <TfRow tfs={[900, 3600, 86400]} tf={rs.tf} onTf={busy ? undefined : (t) => switchTo(rs.coin, t)} ind={!!sim.ind} onInd={() => save({ ...sim, ind: !sim.ind })} />
      <BigChart c={vis} marks={marksFor(pos, pend)} times={replayTimes(vis.length, seg)} ema={!!sim.ind} />
      {book ? <OrderBook mid={price} coin={rs.coin} /> : null}
      {fill ? <FillReceipt f={fill} onClose={() => setFill(null)} /> : null}

      {done ? (
        <Pop>
          <Card style={{ marginTop: 12 }}>
            <Text style={[T.label, { color: done.pnl >= 0 ? C.green : C.red }]}>{done.why === 'stop' ? 'Stopped out' : done.why === 'target' ? 'Target hit' : done.why === 'end' ? 'Replay ended' : 'You closed it'}</Text>
            <Text style={{ color: done.pnl >= 0 ? C.green : C.red, fontFamily: F.serif, fontSize: 30, marginTop: 4 }}>{signed(done.pnl)}</Text>
            <Row k="Result in R (risk units)" v={done.r != null ? `${done.r >= 0 ? '+' : ''}${done.r.toFixed(2)}R` : 'No stop, no R'} />
            <Row k="Fees paid" v={money(done.feeIn + done.feeOut)} />
            {(done.slip || 0) + (done.slipOut || 0) > 0.01 ? <Row k="Spread + slippage" v={money((done.slip || 0) + (done.slipOut || 0))} /> : null}
            <Row k="Entry → exit" v={`${px2(done.entry)} → ${px2(done.exit)}`} />
            <Text style={[T.dim, { marginTop: 8 }]}>
              {done.stop == null
                ? 'You traded without a stop. Next time, decide where you are wrong before you enter.'
                : done.gap
                ? 'Price jumped past your stop, so it filled worse than planned. That is real: stops are market orders and can slip.'
                : (done.r ?? 0) < -1.3 && done.feeIn + done.feeOut > Math.abs(done.pnl) * 0.5
                ? 'Fees cost more than the risk you planned. With a stop this tight, fees alone beat your stop. Use a wider stop with a smaller size.'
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
        <View>
          <PosCard pos={pos} coin={rs.coin} unreal={unreal}>
            <EditLevels key={`${pos.stop}-${pos.target}`} pos={pos} price={price} onSave={(a, b) => setPos(withLevels(pos, a, b))} />
          </PosCard>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Btn outline label={playing ? 'Pause' : 'Play ▶'} onPress={() => setPlaying(!playing)} style={{ flex: 1 }} />
            <Btn outline label="Next" onPress={step} style={{ flex: 1 }} />
            <Btn label="Close" color={C.cardHi} onPress={() => finish(pos, price, 'manual')} style={{ flex: 1 }} />
          </View>
          <LinkRow onMore={onMore} />
        </View>
      ) : pend ? (
        <View>
          <PendingCard o={pend} onCancel={() => { setPend(null); setPlaying(false); }} />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <Btn small outline label={playing ? 'Pause' : 'Play'} onPress={() => setPlaying(!playing)} style={{ flex: 1 }} />
            <Btn small outline label="Next" disabled={ended} onPress={step} style={{ flex: 1 }} />
          </View>
        </View>
      ) : coach ? (
        <CoachStop side={coach} onPick={(k) => { setCoached(true); setPreset(k); setTicket(coach); setCoach(null); }} />
      ) : ticket ? (
        <TicketCard
          coin={rs.coin}
          c={vis}
          price={price}
          balance={sim.balance}
          side={ticket}
          preset={preset}
          coach={coachOn}
          startAdv={advT}
          onCancel={() => setTicket(null)}
          onConfirm={(o) => {
            if (o.type === 'limit' && o.limit) {
              setPend({ side: o.side, limit: o.limit, qty: o.qty, stop: o.stop, target: o.target, risk: o.risk, coin: rs.coin, mode: 'replay', at: Date.now() });
            } else {
              const r = openMarket(o, o.side, price, rs.coin, 'replay');
              setPos(r.pos);
              setFill(r.fill);
            }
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
        <View>
          <BuySell
            onBuy={() => { setAdvT(false); coached || !coachOn ? setTicket('long') : setCoach('long'); }}
            onSell={() => { setAdvT(false); coached || !coachOn ? setTicket('short') : setCoach('short'); }}
          />
          <LinkRow onCustomize={() => { setAdvT(true); setTicket('long'); }} onMore={onMore} mid={ended ? undefined : { t: 'Next candle ›', go: step }} />
        </View>
      )}
    </View>
  );
}

/* ---------------- live ---------------- */

function LiveTrade({ sim, save, W, onMore }: { sim: Sim; save: (s: Sim) => void; W: number; onMore: () => void }) {
  const [coin, setCoin] = useState<Coin>(sim.live?.coin || sim.livePending?.coin || 'BTC');
  const [tf, setTf] = useState<TF>(60);
  const d = useCandles(coin, tf, true);
  const [ticket, setTicket] = useState<Side | null>(null);
  const [advT, setAdvT] = useState(false);
  const [fill, setFill] = useState<Fill | null>(null);
  const book = !!sim.book;
  const pos = sim.live && sim.live.coin === coin ? sim.live : null;
  const pend = sim.livePending && sim.livePending.coin === coin ? sim.livePending : null;
  const busy = (sim.live && sim.live.coin !== coin ? sim.live.coin : null) || (sim.livePending && sim.livePending.coin !== coin ? sim.livePending.coin : null);
  const last = d.c[d.c.length - 1];
  const price = last ? last[3] : 0;

  // On each refresh: fill a resting limit, then check stop / target
  useEffect(() => {
    if (!last) return;
    const s = sim;
    if (pend) {
      const px = limitFills(pend, last);
      if (px != null) {
        const p = openFromLimit(pend, px);
        save({ ...s, live: p, livePending: null });
        setFill({ what: pend.side === 'long' ? 'Limit buy filled' : 'Limit sell filled', price: px, qty: p.qty, fee: p.feeIn, slip: 0, coin });
        haptic('big');
      }
      return;
    }
    if (!pos) return;
    const h = hit(pos, last);
    if (h) {
      const cl = closePos(pos, h.price, h.why, h.gap);
      save({ ...s, live: null, balance: s.balance + cl.pnl, trades: [cl, ...s.trades].slice(0, 300) });
      haptic(cl.pnl >= 0 ? 'good' : 'bad');
    }
  }, [last?.[1], last?.[2], last?.[3]]);

  const { bid, ask } = price ? quote(price, coin) : { bid: 0, ask: 0 };
  const unreal = pos && price ? (pos.side === 'long' ? bid - pos.entry : pos.entry - ask) * pos.qty - pos.feeIn : 0;

  return (
    <View>
      <AssetRow
        coin={coin}
        price={price}
        chg={d.c.length ? price / d.c[0][0] - 1 : 0}
        sub={d.live ? `Live · ${TF_LABEL[tf]} candles` : d.c.length ? 'Offline · showing a past BTC chart' : 'Loading…'}
        onCoin={() => { setCoin(coin === 'BTC' ? 'ETH' : coin === 'ETH' ? 'SOL' : 'BTC'); setTicket(null); }}
      />
      <TfRow tfs={[60, 900, 3600]} tf={tf} onTf={setTf} ind={!!sim.ind} onInd={() => save({ ...sim, ind: !sim.ind })} />
      <BigChart c={d.c} marks={marksFor(pos, pend)} times={liveTimes(d.t, d.c.length)} ema={!!sim.ind} />
      {book && price ? <OrderBook mid={price} coin={coin} /> : null}
      {fill ? <FillReceipt f={fill} onClose={() => setFill(null)} /> : null}
      {pos ? (
        <View>
          <PosCard pos={pos} coin={coin} unreal={unreal}>
            <EditLevels key={`${pos.stop}-${pos.target}`} pos={pos} price={price} onSave={(a, b) => save({ ...sim, live: withLevels(pos, a, b) })} />
          </PosCard>
          <Btn color={C.cardHi} label="Close at market" style={{ marginTop: 12 }} onPress={() => {
            const cl = closePos(pos, price, 'manual');
            save({ ...sim, live: null, balance: sim.balance + cl.pnl, trades: [cl, ...sim.trades].slice(0, 300) });
            setFill({ what: 'Closed at market', price: cl.exit, qty: cl.qty, fee: cl.feeOut, slip: cl.slipOut || 0, coin });
            haptic(cl.pnl >= 0 ? 'good' : 'bad');
          }} />
          <LinkRow onMore={onMore} />
        </View>
      ) : pend ? (
        <PendingCard o={pend} onCancel={() => save({ ...sim, livePending: null })} />
      ) : busy ? (
        <Card style={{ marginTop: 12 }}>
          <Text style={T.dim}>You have an open {busy} trade or order. Finish it before starting a new one.</Text>
          <Btn small outline label={`Go to ${busy}`} style={{ marginTop: 10 }} onPress={() => setCoin(busy)} />
        </Card>
      ) : ticket && d.c.length ? (
        <TicketCard c={d.c} price={price} balance={sim.balance} side={ticket} coin={coin} coach={!!sim.coach} startAdv={advT} onCancel={() => setTicket(null)} onConfirm={(o) => {
          if (o.type === 'limit' && o.limit) {
            save({ ...sim, livePending: { side: o.side, limit: o.limit, qty: o.qty, stop: o.stop, target: o.target, risk: o.risk, coin, mode: 'live', at: Date.now() } });
          } else {
            const r = openMarket(o, o.side, price, coin, 'live');
            save({ ...sim, live: r.pos });
            setFill(r.fill);
          }
          setTicket(null);
          haptic('big');
        }} />
      ) : (
        <View>
          <BuySell disabled={!d.c.length} onBuy={() => { setAdvT(false); setTicket('long'); }} onSell={() => { setAdvT(false); setTicket('short'); }} />
          <LinkRow onCustomize={() => { setAdvT(true); setTicket('long'); }} onMore={onMore} />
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
          <Text style={{ color: C.dim, fontFamily: F.serif, fontSize: 22 }}>✕</Text>
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < info.n || step === 'done' ? C.green : i === info.n ? C.accent : '#E2DDD2' }} />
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
          <View style={{ marginTop: 12, padding: 14, borderRadius: 14, backgroundColor: msg.ok ? C.greenSoft : C.redSoft, borderWidth: 1, borderColor: msg.ok ? '#A8E5C9' : '#F5B8BA' }}>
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
            <Text style={{ color: result.pnl >= 0 ? C.green : C.red, fontFamily: F.serif, fontSize: 30, marginTop: 4 }}>{signed(result.pnl)}</Text>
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

export default function SimScreen({ pro, onPaywall, onLab }: { pro: boolean; onPaywall: (r?: 'trade' | 'live' | 'journal') => void; onLab: () => void }) {
  const { sim, save } = useSim();
  const [mode, setMode] = useState<'replay' | 'live' | 'journal'>('live');
  const [more, setMore] = useState(false);
  const W = Math.min(Dimensions.get('window').width, 520);
  const pnl = sim.balance - START_BAL;
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View>
          <Text style={{ color: C.dim, fontFamily: F.med, fontSize: 12 }}>Paper balance</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: SW < 380 ? 19 : 26, lineHeight: 32, letterSpacing: -0.6 }}>{money(sim.balance)}</Text>
            <View style={{ backgroundColor: pnl >= 0 ? C.greenSoft : C.redSoft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 }}>
              <Text style={{ color: pnl >= 0 ? C.green : C.red, fontFamily: F.bold, fontSize: 11 }}>{pnl >= 0 ? '+' : ''}{((pnl / START_BAL) * 100).toFixed(2)}%</Text>
            </View>
          </View>
        </View>
        {mode === 'journal' ? (
          <Pressable onPress={() => setMode('replay')} hitSlop={8}><Text style={{ color: C.dim, fontFamily: F.bold, fontSize: 14 }}>‹ Back</Text></Pressable>
        ) : (
          <View style={{ flexDirection: 'row', backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 11, padding: 3, gap: 2 }}>
            {(['live', 'replay'] as const).map((m) => (
              <Pressable key={m} onPress={() => { haptic('tap'); setMode(m); }}>
                <View style={{ backgroundColor: mode === m ? C.cardHi : 'transparent', borderRadius: 8, paddingHorizontal: SW < 380 ? 7 : 11, paddingVertical: 6 }}>
                  <Text style={{ color: mode === m ? C.txt : C.faint, fontFamily: mode === m ? F.bold : F.med, fontSize: 13 }}>{m === 'replay' ? 'Replay' : 'Live'}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {mode === 'replay' ? <Replay sim={sim} save={save} pro={pro} onPaywall={() => onPaywall('trade')} W={W} onMore={() => setMore(!more)} /> : null}
      {mode === 'live' ? <LiveTrade sim={sim} save={save} W={W} onMore={() => setMore(!more)} /> : null}
      {mode === 'journal' ? <Journal sim={sim} pro={pro} onPaywall={() => onPaywall('journal')} onReset={() => save({ ...EMPTY, replayDay: sim.replayDay, replaysToday: sim.replaysToday })} /> : null}
      {more && mode !== 'journal' ? (
        <Card style={{ marginTop: 12, paddingVertical: 4 }}>
          {[
            { t: 'Trade journal', d: 'Your trades, win rate and stats', on: undefined as boolean | undefined, go: () => { setMode('journal'); setMore(false); } },
            { t: 'Order book', d: 'Show bids and asks under the chart', on: !!sim.book, go: () => save({ ...sim, book: !sim.book }) },
            { t: 'Coach tips', d: 'Warnings about risky stops and sizes', on: !!sim.coach, go: () => save({ ...sim, coach: !sim.coach }) },
            { t: 'Chart lesson', d: '2 minutes: support, stops, targets', on: undefined, go: () => { setMore(false); onLab(); } },
          ].map((r, i) => (
            <Pressable key={r.t} onPress={() => { haptic('tap'); r.go(); }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15 }}>{r.t}</Text>
                  <Text style={[T.dim, { fontSize: 12.5 }]}>{r.d}</Text>
                </View>
                {r.on === undefined ? <Text style={{ color: C.faint, fontSize: 20 }}>›</Text> : (
                  <View style={{ width: 42, height: 24, borderRadius: 12, padding: 3, backgroundColor: r.on ? C.accent : C.bg2, borderWidth: 1, borderColor: r.on ? C.accent : C.line }}>
                    <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: '#fff', marginLeft: r.on ? 18 : 0 }} />
                  </View>
                )}
              </View>
            </Pressable>
          ))}
        </Card>
      ) : null}
    </ScrollView>
  );
}
