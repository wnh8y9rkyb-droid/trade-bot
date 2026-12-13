import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Line, Rect, Path, Text as SvgText, Defs, LinearGradient, Stop } from 'react-native-svg';
import { Candle, ema } from '../content/puzzles';
import { C, F } from '../theme';

export function CandleChart({
  c, width, height, shown, ema: emas, marks, plan, divider, dimAfter,
}: {
  c: Candle[]; width: number; height: number; shown?: number; ema?: number[]; marks?: { price: number; color: string; label: string }[];
  plan?: { entry: number; stop: number; target: number } | null; divider?: number; dimAfter?: number;
}) {
  const vis = c.slice(0, shown ?? c.length);
  let mx = Math.max(...c.map((x) => x[1]));
  let mn = Math.min(...c.map((x) => x[2]));
  (marks || []).forEach((m) => {
    mx = Math.max(mx, m.price);
    mn = Math.min(mn, m.price);
  });
  if (plan) {
    mx = Math.max(mx, plan.stop, plan.target);
    mn = Math.min(mn, plan.stop, plan.target);
  }
  const pad = (mx - mn) * 0.06;
  mx += pad;
  mn -= pad;
  const axisW = 0;
  const plotW = width - axisW - (marks ? 26 : 0);
  const w = plotW / c.length;
  const Y = (v: number) => 6 + ((mx - v) / (mx - mn)) * (height - 12);
  const emaLines = (emas || []).map((p, k) => {
    const e = ema(c, p).slice(0, vis.length);
    const d = e.map((v, i) => `${i ? 'L' : 'M'}${(i * w + w / 2).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
    return <Path key={p} d={d} stroke={k === 0 ? C.blue : C.gold} strokeWidth={2} fill="none" opacity={0.95} />;
  });
  return (
    <Svg width={width} height={height}>
      {[0.25, 0.5, 0.75].map((f) => (
        <Line key={f} x1={0} x2={plotW} y1={height * f} y2={height * f} stroke="#1F2846" strokeWidth={1} />
      ))}
      {vis.map((x, i) => {
        const [o, h, l, cl] = x;
        const up = cl >= o;
        const after = dimAfter !== undefined && i >= dimAfter;
        const col = up ? (after ? '#86EFAC' : C.candleUp) : after ? '#FDA4AF' : C.candleDown;
        const xc = i * w + w / 2;
        const t = Math.min(Y(o), Y(cl));
        const b = Math.max(Y(o), Y(cl));
        return (
          <React.Fragment key={i}>
            <Line x1={xc} x2={xc} y1={Y(h)} y2={Y(l)} stroke={col} strokeWidth={1.2} />
            <Rect x={i * w + w * 0.16} y={t} width={Math.max(1, w * 0.68)} height={Math.max(1.2, b - t)} fill={col} rx={Math.min(1.5, w * 0.15)} />
          </React.Fragment>
        );
      })}
      {emaLines}
      {divider !== undefined && <Line x1={divider * w} x2={divider * w} y1={0} y2={height} stroke="#5C6A92" strokeDasharray="5,5" strokeWidth={1.2} />}
      {plan &&
        ([
          [plan.entry, '#E2E8F0', 'entry'],
          [plan.stop, C.red, 'stop'],
          [plan.target, C.green, 'target'],
        ] as [number, string, string][]).map(([v, col, lab]) => (
          <React.Fragment key={lab}>
            <Line x1={0} x2={plotW} y1={Y(v)} y2={Y(v)} stroke={col} strokeWidth={1.5} strokeDasharray="6,4" />
            <SvgText x={4} y={Y(v) - 4} fill={col} fontSize={11} fontWeight="bold" fontFamily="Nunito_800ExtraBold">
              {lab}
            </SvgText>
          </React.Fragment>
        ))}
      {(marks || []).map((m) => (
        <React.Fragment key={m.label}>
          <Line x1={0} x2={plotW} y1={Y(m.price)} y2={Y(m.price)} stroke={m.color} strokeWidth={1.6} strokeDasharray="5,4" />
          <Rect x={plotW + 4} y={Y(m.price) - 10} width={20} height={20} rx={6} fill={m.color} />
          <SvgText x={plotW + 14} y={Y(m.price) + 4.5} fill="#0B1020" fontSize={12} fontWeight="bold" fontFamily="Nunito_800ExtraBold" textAnchor="middle">
            {m.label}
          </SvgText>
        </React.Fragment>
      ))}
    </Svg>
  );
}

export function BigCandle({ o, h, l, c }: { o: number; h: number; l: number; c: number }) {
  const up = c >= o;
  const col = up ? C.candleUp : C.candleDown;
  const H = 130, mx = h + 2, mn = l - 2;
  const Y = (v: number) => 8 + ((mx - v) / (mx - mn)) * (H - 16);
  const lab = (v: number, txt: string, side: 'l' | 'r') => (
    <SvgText x={side === 'l' ? 62 : 138} y={Y(v) + 4} fill={C.dim} fontSize={12} fontWeight="bold" fontFamily="Nunito_800ExtraBold" textAnchor={side === 'l' ? 'end' : 'start'}>
      {txt}
    </SvgText>
  );
  return (
    <Svg width={200} height={H}>
      <Line x1={100} x2={100} y1={Y(h)} y2={Y(l)} stroke={col} strokeWidth={3} strokeLinecap="round" />
      <Rect x={80} y={Math.min(Y(o), Y(c))} width={40} height={Math.max(3, Math.abs(Y(o) - Y(c)))} rx={4} fill={col} />
      {lab(h, 'High', 'r')}
      {lab(l, 'Low', 'r')}
      {lab(o, 'Open', 'l')}
      {lab(c, 'Close', 'l')}
    </Svg>
  );
}

export function EquityChart({ is, oos, width, height }: { is: number[]; oos?: number[]; width: number; height: number }) {
  const all = is.concat(oos || []);
  const mx = Math.max(...all), mn = Math.min(...all);
  const n = all.length;
  const X = (i: number) => 4 + (i * (width - 8)) / (n - 1);
  const Y = (v: number) => height - 18 - ((v - mn) / (mx - mn || 1)) * (height - 36);
  const d1 = is.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const area = d1 + ` L${X(is.length - 1)},${height} L${X(0)},${height} Z`;
  const d2 = oos ? oos.map((v, i) => `${i ? 'L' : 'M'}${X(i + is.length - 1).toFixed(1)},${Y(v).toFixed(1)}`).join(' ') : '';
  return (
    <View>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="eq" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={C.blue} stopOpacity={0.35} />
            <Stop offset="1" stopColor={C.blue} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path d={area} fill="url(#eq)" />
        <Path d={d1} stroke={C.blue} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
        {oos && <Line x1={X(is.length - 1)} x2={X(is.length - 1)} y1={0} y2={height} stroke="#5C6A92" strokeDasharray="5,5" />}
        {oos && <Path d={d2} stroke={C.gold} strokeWidth={2.5} fill="none" strokeLinejoin="round" />}
      </Svg>
      <View style={{ flexDirection: 'row', gap: 14, marginTop: 4 }}>
        <Text style={{ color: C.blue, fontFamily: F.bold, fontSize: 12 }}>● tested data</Text>
        {oos && <Text style={{ color: C.gold, fontFamily: F.bold, fontSize: 12 }}>● unseen data</Text>}
        <Text style={{ color: C.faint, fontFamily: F.reg, fontSize: 12 }}>curve is illustrative</Text>
      </View>
    </View>
  );
}
