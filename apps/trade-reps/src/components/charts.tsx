import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Line, Rect, Path, Text as SvgText, Defs, LinearGradient, Stop } from 'react-native-svg';
import { Candle, ema } from '../content/puzzles';
import { C, F } from '../theme';

type Mark = { price: number; color: string; label: string };
const NICE: Record<string, string> = { IN: 'Entry', SL: 'Stop', TP: 'Target', SUP: 'Support', RES: 'Resist', BUY: 'Buy', SELL: 'Sell', L: 'Limit' };
const nice = (l: string) => NICE[l] ?? l;
const tagW = (t: string) => Math.max(20, t.length * 6.3 + 12);
/** Width of the right-hand gutter used for price tags / axis. ChartTask uses this to map taps. */
export function chartGutter(marks?: Mark[], axis?: boolean) {
  const m = (marks || []).filter((x) => x.label && x.color !== 'transparent');
  const need = m.length ? Math.max(...m.map((x) => tagW(nice(x.label)))) + 8 : marks ? 26 : 0;
  return Math.max(need, axis ? 62 : 0);
}
const fmtAxis = (v: number) => (v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 10 ? v.toFixed(1) : v.toFixed(3));

export function CandleChart({
  c, width, height, shown, ema: emas, marks, plan, divider, dimAfter, axis, times, lastTag,
}: {
  c: Candle[]; width: number; height: number; shown?: number; ema?: number[]; marks?: Mark[];
  plan?: { entry: number; stop: number; target: number } | null; divider?: number; dimAfter?: number;
  axis?: boolean; times?: (string | null)[]; lastTag?: boolean;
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
  const gut = chartGutter(marks, axis);
  const left = axis ? 6 : 0;
  const plotW = width - gut - left;
  const w = plotW / c.length;
  const top = axis ? 14 : 6;
  const bottom = times ? 24 : axis ? 14 : 6;
  const plotH = height - top - bottom;
  const Y = (v: number) => top + ((mx - v) / (mx - mn)) * plotH;
  const X = (i: number) => left + i * w;
  const emaLines = (emas || []).map((p, k) => {
    const e = ema(c, p).slice(0, vis.length);
    const d = e.map((v, i) => `${i ? 'L' : 'M'}${(X(i) + w / 2).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
    return <Path key={p} d={d} stroke={k === 0 ? C.blue : C.gold} strokeWidth={1.8} fill="none" opacity={0.95} />;
  });
  // price grid: 4 round levels
  const grid: number[] = [];
  if (axis) {
    const raw = (mx - mn) / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const stepV = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw) || raw;
    for (let v = Math.ceil(mn / stepV) * stepV; v <= mx; v += stepV) grid.push(v);
  }
  // tags: keep them apart so labels never overlap
  const all: (Mark & { t: string; y: number })[] = (marks || []).filter((m) => m.label && m.color !== 'transparent').map((m) => ({ ...m, t: nice(m.label), y: Y(m.price) }));
  const last = vis.length ? vis[vis.length - 1][3] : null;
  if (lastTag && last != null) all.push({ price: last, color: C.accent, label: '_last', t: fmtAxis(last), y: Y(last) });
  const tags = [...all].sort((a, b) => a.y - b.y);
  for (let k = 1; k < tags.length; k++) if (tags[k].y - tags[k - 1].y < 19) tags[k].y = tags[k - 1].y + 19;
  const maxY = top + plotH - 4;
  if (tags.length && tags[tags.length - 1].y > maxY) {
    tags[tags.length - 1].y = maxY;
    for (let k = tags.length - 2; k >= 0; k--) if (tags[k + 1].y - tags[k].y < 19) tags[k].y = tags[k + 1].y - 19;
  }
  return (
    <Svg width={width} height={height}>
      {axis
        ? grid.map((v) => (
            <React.Fragment key={v}>
              <Line x1={0} x2={left + plotW + 4} y1={Y(v)} y2={Y(v)} stroke="#E8EAEE" strokeOpacity={0.7} strokeWidth={1} />
              <SvgText x={left + plotW + 10} y={Y(v) + 3.5} fill="#5D636F" fontSize={10} fontFamily="Inter_500Medium">{fmtAxis(v)}</SvgText>
            </React.Fragment>
          ))
        : [0.25, 0.5, 0.75].map((f) => <Line key={f} x1={0} x2={plotW} y1={height * f} y2={height * f} stroke="#EEF0F3" strokeWidth={1} />)}
      {times
        ? times.map((t, i) =>
            t ? (
              <React.Fragment key={'t' + i}>
                <Line x1={X(i) + w / 2} x2={X(i) + w / 2} y1={top} y2={top + plotH} stroke="#E8EAEE" strokeOpacity={0.35} />
                <SvgText x={X(i) + w / 2} y={height - 7} fill="#5D636F" fontSize={10} fontFamily="Inter_500Medium" textAnchor="middle">{t}</SvgText>
              </React.Fragment>
            ) : null,
          )
        : null}
      {vis.map((x, i) => {
        const [o, h, l, cl] = x;
        const up = cl >= o;
        const after = dimAfter !== undefined && i >= dimAfter;
        const col = up ? (after ? '#86EFAC' : C.candleUp) : after ? '#FDA4AF' : C.candleDown;
        const xc = X(i) + w / 2;
        const t = Math.min(Y(o), Y(cl));
        const b = Math.max(Y(o), Y(cl));
        return (
          <React.Fragment key={i}>
            <Line x1={xc} x2={xc} y1={Y(h)} y2={Y(l)} stroke={col} strokeWidth={1} />
            <Rect x={X(i) + w * 0.2} y={t} width={Math.max(1.5, w * 0.6)} height={Math.max(1.2, b - t)} fill={col} rx={Math.min(1.2, w * 0.15)} />
          </React.Fragment>
        );
      })}
      {emaLines}
      {divider !== undefined && <Line x1={X(divider)} x2={X(divider)} y1={0} y2={height} stroke="#5C6A92" strokeDasharray="5,5" strokeWidth={1.2} />}
      {plan &&
        ([
          [plan.entry, '#E2E8F0', 'entry'],
          [plan.stop, C.red, 'stop'],
          [plan.target, C.green, 'target'],
        ] as [number, string, string][]).map(([v, col, lab]) => (
          <React.Fragment key={lab}>
            <Line x1={0} x2={plotW} y1={Y(v)} y2={Y(v)} stroke={col} strokeWidth={1.5} strokeDasharray="6,4" />
            <SvgText x={4} y={Y(v) - 4} fill={col} fontSize={11} fontWeight="bold" fontFamily="Inter_600SemiBold">
              {lab}
            </SvgText>
          </React.Fragment>
        ))}
      {all.map((m) => (
        <Line key={'l' + m.label} x1={0} x2={left + plotW + 4} y1={Y(m.price)} y2={Y(m.price)} stroke={m.color} strokeOpacity={0.9} strokeWidth={1.2} strokeDasharray="4,4" />
      ))}
      {tags.map((m) => {
        const tw = tagW(m.t);
        const dark = m.color === '#E2E8F0' || m.color === '#9AA0AC' || m.color === C.green || m.color === '#4CC9F0' || m.color === C.gold;
        return (
          <React.Fragment key={'g' + m.label}>
            <Rect x={left + plotW + 4} y={m.y - 9} width={tw} height={18} rx={5} fill={m.color} />
            <SvgText x={left + plotW + 4 + tw / 2} y={m.y + 3.8} fill={dark ? '#08090C' : '#fff'} fontSize={10.5} fontWeight="bold" fontFamily="Inter_600SemiBold" textAnchor="middle">
              {m.t}
            </SvgText>
          </React.Fragment>
        );
      })}
    </Svg>
  );
}

export function BigCandle({ o, h, l, c }: { o: number; h: number; l: number; c: number }) {
  const up = c >= o;
  const col = up ? C.candleUp : C.candleDown;
  const H = 130, mx = h + 2, mn = l - 2;
  const Y = (v: number) => 8 + ((mx - v) / (mx - mn)) * (H - 16);
  const lab = (v: number, txt: string, side: 'l' | 'r') => (
    <SvgText x={side === 'l' ? 62 : 138} y={Y(v) + 4} fill={C.dim} fontSize={12} fontWeight="bold" fontFamily="Inter_600SemiBold" textAnchor={side === 'l' ? 'end' : 'start'}>
      {txt}
    </SvgText>
  );
  return (
    <Svg width={200} height={H}>
      <Line x1={100} x2={100} y1={Y(h)} y2={Y(l)} stroke={col} strokeWidth={3} strokeLinecap="round" />
      <Rect x={80} y={Math.min(Y(o), Y(c))} width={40} height={Math.max(3, Math.abs(Y(o) - Y(c)))} rx={4} fill={col} />
      {lab(h, 'High', 'r')}
      {lab(l, 'Low', 'r')}
      {(() => {
        // keep Open/Close labels apart when the body is tiny
        let yo = Y(o), yc = Y(c);
        if (Math.abs(yo - yc) < 15) { const m = (yo + yc) / 2, d = 7.5 * (yo >= yc ? 1 : -1); yo = m + d; yc = m - d; }
        const t = (y: number, txt: string) => <SvgText key={txt} x={62} y={y + 4} fill={C.dim} fontSize={12} fontWeight="bold" fontFamily="Inter_600SemiBold" textAnchor="end">{txt}</SvgText>;
        return [t(yo, 'Open'), t(yc, 'Close')];
      })()}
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
