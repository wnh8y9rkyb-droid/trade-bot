import React from 'react';
import Svg, { Rect, Line, Defs, LinearGradient, Stop } from 'react-native-svg';

/** Official Trade Reps mark: three rising candles on an indigo tile. */
export function LogoMark({ size = 30 }: { size?: number }) {
  const c = (x: number, y1: number, y2: number, by: number, bh: number) => (
    <React.Fragment key={x}>
      <Line x1={x} x2={x} y1={y1} y2={y2} stroke="#C5F04A" strokeWidth={3.5} strokeLinecap="round" />
      <Rect x={x - 6} y={by} width={12} height={bh} rx={3} fill="#C5F04A" />
    </React.Fragment>
  );
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id="lm" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#2B2B2B" />
          <Stop offset="1" stopColor="#0A0A0A" />
        </LinearGradient>
      </Defs>
      <Rect width={100} height={100} rx={23} fill="url(#lm)" />
      {c(30, 44, 78, 52, 18)}
      {c(50, 32, 68, 38, 22)}
      {c(70, 20, 58, 26, 22)}
    </Svg>
  );
}
