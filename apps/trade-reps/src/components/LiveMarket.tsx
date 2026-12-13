import React, { useEffect, useState } from 'react';
import { Dimensions, Pressable, Text, View } from 'react-native';
import { C, F } from '../theme';
import { Candle, SEGS, atr, usd } from '../content/puzzles';
import { CandleChart } from './charts';
import { Card, T, haptic } from './ui';
import { Stepper } from './PuzzleViews';

type Live = { candles: Candle[]; price: number; change: number; live: boolean; updated: Date | null };

const FALLBACK: Live = (() => {
  const c = SEGS[0].c;
  return { candles: c, price: c[c.length - 1][3], change: (c[c.length - 1][3] / c[0][0] - 1) * 100, live: false, updated: null };
})();

let cache: Live = FALLBACK;

export function useLiveBTC() {
  const [d, setD] = useState<Live>(cache);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        // Coinbase public candles: [time, low, high, open, close, volume], newest first
        const r = await fetch('https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=900');
        const j = await r.json();
        if (!Array.isArray(j) || j.length < 100) throw new Error('bad');
        const rows = j.slice(0, 96).reverse();
        const candles: Candle[] = rows.map((x: number[]) => [x[3], x[2], x[1], x[4]]);
        const price = candles[candles.length - 1][3];
        cache = { candles, price, change: (price / candles[0][0] - 1) * 100, live: true, updated: new Date() };
        if (alive) setD(cache);
      } catch {}
    };
    load();
    const t = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return d;
}

export function LiveMarketCard() {
  const d = useLiveBTC();
  const W = Math.min(Dimensions.get('window').width, 520) - 32;
  const move = (atr(d.candles, 14) / d.price) * 100;
  const up = d.change >= 0;
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: d.live ? C.green : C.faint }} />
          <Text style={T.label}>{d.live ? 'Live · BTC / USD · 15m' : 'BTC / USD · sample data (offline)'}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 6 }}>
        <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 28, lineHeight: 36 }}>{usd(d.price)}</Text>
        <Text style={{ color: up ? C.green : C.red, fontFamily: F.black, fontSize: 15 }}>
          {up ? '▲' : '▼'} {Math.abs(d.change).toFixed(2)}% {d.live ? '24h' : ''}
        </Text>
      </View>
      <View style={{ backgroundColor: C.bg2, borderRadius: 14, padding: 6, marginTop: 10 }}>
        <CandleChart c={d.candles} width={W - 48} height={110} />
      </View>
      <Text style={[T.dim, { marginTop: 8 }]}>
        Typical 15-minute move right now: <Text style={{ color: C.txt, fontFamily: F.black }}>{move.toFixed(2)}%</Text>. A stop tighter than that will likely get hit by noise.
      </Text>
    </Card>
  );
}

export function RiskCalculator() {
  const d = useLiveBTC();
  const [acct, setAcct] = useState(1000);
  const [risk, setRisk] = useState(1);
  const [stop, setStop] = useState(1.5);
  const riskUsd = (acct * risk) / 100;
  const pos = riskUsd / (stop / 100);
  return (
    <Card>
      <Text style={T.h2}>Position size calculator</Text>
      <Text style={[T.dim, { marginTop: 2 }]}>Use it before every real trade. Same formula as the lessons.</Text>
      <Text style={[T.label, { marginTop: 14 }]}>Account size</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        {[250, 500, 1000, 5000, 10000].map((v) => (
          <Pressable key={v} onPress={() => { haptic('tap'); setAcct(v); }}>
            <View style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 2, borderBottomWidth: 4, borderColor: acct === v ? C.blue : C.line, backgroundColor: acct === v ? C.blueSoft : C.bg2 }}>
              <Text style={{ color: acct === v ? '#BDE7FF' : C.txt, fontFamily: F.black }}>{usd(v)}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      <Stepper label="Risk per trade" value={risk} onChange={setRisk} min={0.25} max={5} step={0.25} fmt={(v) => v + '%'} hint={risk > 2 ? 'Above the 1 to 2% most pros use' : 'Inside the 1 to 2% range'} />
      <Stepper label="Stop distance" value={stop} onChange={setStop} min={0.1} max={10} step={0.1} fmt={(v) => v + '%'} />
      <View style={{ backgroundColor: C.bg2, borderRadius: 16, padding: 14, marginTop: 8, gap: 6 }}>
        <Row k="Max loss if stopped" v={usd(riskUsd)} />
        <Row k="Position size" v={usd(pos)} big />
        <Row k={`In BTC at ${usd(d.price)}`} v={(pos / d.price).toFixed(5) + ' BTC'} />
        {pos > acct && <Text style={{ color: C.orange, fontFamily: F.bold }}>Needs {(pos / acct).toFixed(1)}× leverage. Lower the risk or use a wider stop.</Text>}
      </View>
    </Card>
  );
}
function Row({ k, v, big }: { k: string; v: string; big?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <Text style={T.dim}>{k}</Text>
      <Text style={{ color: big ? C.green : C.txt, fontFamily: F.black, fontSize: big ? 22 : 15 }}>{v}</Text>
    </View>
  );
}
