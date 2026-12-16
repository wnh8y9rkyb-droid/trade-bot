import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { C, F } from '../theme';

type Coin = 'BTC' | 'ETH' | 'SOL';
const NAMES: Record<Coin, { n: string; bg: string }> = {
  BTC: { n: 'Bitcoin', bg: '#F7931A' },
  ETH: { n: 'Ethereum', bg: '#627EEA' },
  SOL: { n: 'Solana', bg: '#14C38E' },
};
type Row = { price: number; chg: number; pts: number[] };

async function load(coin: Coin): Promise<Row | null> {
  // Coinbase first (what the Trade tab uses), Binance as a backup. 24 hourly closes.
  try {
    const r = await fetch(`https://api.exchange.coinbase.com/products/${coin}-USD/candles?granularity=3600`);
    if (r.ok) {
      const j: number[][] = await r.json();
      const closes = j.slice(0, 25).reverse().map((x) => x[4]);
      if (closes.length > 5) return { price: closes[closes.length - 1], chg: closes[closes.length - 1] / closes[0] - 1, pts: closes };
    }
  } catch {}
  try {
    const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${coin}USDT&interval=1h&limit=25`);
    if (r.ok) {
      const j: any[][] = await r.json();
      const closes = j.map((x) => +x[4]);
      return { price: closes[closes.length - 1], chg: closes[closes.length - 1] / closes[0] - 1, pts: closes };
    }
  } catch {}
  return null;
}

function Spark({ pts, up, w = 72, h = 28 }: { pts: number[]; up: boolean; w?: number; h?: number }) {
  const lo = Math.min(...pts), hi = Math.max(...pts), rg = hi - lo || 1;
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * w).toFixed(1)},${(h - 2 - ((p - lo) / rg) * (h - 4)).toFixed(1)}`).join(' ');
  return (
    <Svg width={w} height={h}>
      <Path d={d} stroke={up ? C.green : C.red} strokeWidth={1.8} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}

const fmt = (p: number) => '$' + p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Live prices with 24h sparklines. Tapping a row opens the Trade tab. */
export default function LiveMarkets({ onOpen }: { onOpen: () => void }) {
  const [rows, setRows] = useState<Partial<Record<Coin, Row>>>({});
  useEffect(() => {
    let dead = false;
    const go = () => (['BTC', 'ETH', 'SOL'] as Coin[]).forEach((c) => load(c).then((r) => { if (r && !dead) setRows((o) => ({ ...o, [c]: r })); }));
    go();
    const id = setInterval(go, 30000);
    return () => { dead = true; clearInterval(id); };
  }, []);
  return (
    <View style={{ marginHorizontal: 24, marginBottom: 22 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 17 }}>Markets</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.green }} />
          <Text style={{ color: C.faint, fontFamily: F.med, fontSize: 13 }}>Live · 24h</Text>
        </View>
      </View>
      {(['BTC', 'ETH', 'SOL'] as Coin[]).map((c, i) => {
        const r = rows[c];
        const up = (r?.chg ?? 0) >= 0;
        return (
          <Pressable key={c} onPress={onOpen} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: C.line, gap: 12 }}>
              <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: NAMES[c].bg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontFamily: F.bold, fontSize: 13 }}>{c}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15.5 }}>{NAMES[c].n}</Text>
                <Text style={{ color: C.faint, fontFamily: F.med, fontSize: 13 }}>{c}</Text>
              </View>
              {r ? <Spark pts={r.pts} up={up} /> : <View style={{ width: 72 }} />}
              <View style={{ alignItems: 'flex-end', minWidth: 92 }}>
                <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15 }}>{r ? fmt(r.price) : '—'}</Text>
                <Text style={{ color: r ? (up ? C.green : C.red) : C.faint, fontFamily: F.bold, fontSize: 13 }}>{r ? `${up ? '+' : ''}${(r.chg * 100).toFixed(2)}%` : 'Loading'}</Text>
              </View>
            </View>
          </Pressable>
        );
      })}
      <Text style={{ color: C.faint, fontFamily: F.reg, fontSize: 12, marginTop: 4 }}>Real prices. You practice with paper money, never real money.</Text>
    </View>
  );
}
