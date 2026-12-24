import React from 'react';
import Svg, { Path, Circle, Rect, Defs, LinearGradient, Stop, G } from 'react-native-svg';

type P = { size?: number; color?: string; dim?: boolean };
const sw = 1.9;

export function Flame({ size = 24, dim }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <LinearGradient id="fl" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={dim ? '#5D636F' : '#FFC861'} />
          <Stop offset="1" stopColor={dim ? '#3A3F48' : '#FF7A3D'} />
        </LinearGradient>
      </Defs>
      <Path d="M12 2.5c.9 3.3 5.3 5.8 5.3 11a5.3 5.3 0 0 1-10.6 0c0-2.4 1.2-4 2.4-5.1.2 1.6.9 2.6 2 3 .1-3.2.6-6.2.9-8.9z" fill="url(#fl)" />
    </Svg>
  );
}

export function Bolt({ size = 24, color = '#F2C14E' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z" fill={color} stroke={color} strokeWidth={1.2} strokeLinejoin="round" />
    </Svg>
  );
}

export function Gem({ size = 24, color = '#7C83FF' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7 4h10l4 5-9 11L3 9z" stroke={color} strokeWidth={sw} strokeLinejoin="round" fill={color} fillOpacity={0.18} />
      <Path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5" stroke={color} strokeWidth={1.4} strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function Check({ size = 24, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M5 12.5l4.2 4.2L19 7" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
export function Cross({ size = 24, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke={color} strokeWidth={2.4} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export function Lock({ size = 24, color = '#5D636F' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={5} y={10.5} width={14} height={10} rx={2.5} stroke={color} strokeWidth={sw} fill="none" />
      <Path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" stroke={color} strokeWidth={sw} fill="none" />
    </Svg>
  );
}

export function Star({ size = 24, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.2 6.1L12 16.8l-5.5 2.9 1.2-6.1-4.5-4.2 6.1-.8z" fill={color} strokeLinejoin="round" />
    </Svg>
  );
}

export function Play({ size = 24, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M8 5.5v13l10.5-6.5z" fill={color} strokeLinejoin="round" stroke={color} strokeWidth={1.2} />
    </Svg>
  );
}

/** Unit reward (gift). */
export function Chest({ size = 48, open, color = '#F2C14E' }: P & { open?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={4} y={10} width={16} height={10.5} rx={2} stroke={color} strokeWidth={1.7} fill={color} fillOpacity={open ? 0.25 : 0.1} />
      <Path d={open ? 'M3 6.5l17.5-2.8.4 3L3.4 9.5z' : 'M3 7h18v3H3z'} stroke={color} strokeWidth={1.7} strokeLinejoin="round" fill={color} fillOpacity={0.15} />
      <Path d="M12 10v10.5" stroke={color} strokeWidth={1.7} />
      {!open && <Path d="M12 7c-1.5-3-5-3.5-5-1.3S10 7 12 7zm0 0c1.5-3 5-3.5 5-1.3S14 7 12 7z" stroke={color} strokeWidth={1.5} fill="none" />}
    </Svg>
  );
}

export function Trophy({ size = 28, color = '#F2C14E' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z" stroke={color} strokeWidth={sw} fill="none" />
      <Path d="M7.5 6H4.5v1a3 3 0 0 0 3 3M16.5 6h3v1a3 3 0 0 1-3 3M12 13.5V17M8.5 20h7M9.5 17h5v3h-5z" stroke={color} strokeWidth={sw} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function Book({ size = 26, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 6.5C10.2 5 7.5 4.5 4 4.7v13.6c3.5-.2 6.2.4 8 1.9 1.8-1.5 4.5-2.1 8-1.9V4.7c-3.5-.2-6.2.3-8 1.8zM12 6.5v13.7" stroke={color} strokeWidth={sw} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}
export function Dumbbell({ size = 26, color = '#fff' }: P) {
  // target / practice
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={sw} fill="none" />
      <Circle cx={12} cy={12} r={4.5} stroke={color} strokeWidth={sw} fill="none" />
      <Circle cx={12} cy={12} r={1.2} fill={color} />
    </Svg>
  );
}
export function Calendar({ size = 26, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={3.5} y={5} width={17} height={15.5} rx={3} stroke={color} strokeWidth={sw} fill="none" />
      <Path d="M3.5 10h17M8 3v4M16 3v4" stroke={color} strokeWidth={sw} strokeLinecap="round" />
      <Circle cx={12} cy={15} r={1.6} fill={color} />
    </Svg>
  );
}
export function Shield({ size = 26, color = '#fff' }: P) {
  // profile / rank
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 3l7.5 4.3v9.4L12 21l-7.5-4.3V7.3z" stroke={color} strokeWidth={sw} fill="none" strokeLinejoin="round" />
      <Path d="M12 8.5l1.3 2.6 2.8.4-2 2 .5 2.8L12 15l-2.6 1.3.5-2.8-2-2 2.8-.4z" fill={color} />
    </Svg>
  );
}
export function Chart({ size = 26, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M4 19.5h16" stroke={color} strokeWidth={sw} strokeLinecap="round" />
      <Path d="M7 8v8M12 5v10M17 9v6" stroke={color} strokeWidth={1.4} strokeLinecap="round" />
      <Rect x={5.6} y={10} width={2.8} height={4} rx={0.8} fill={color} />
      <Rect x={10.6} y={7} width={2.8} height={5} rx={0.8} fill={color} />
      <Rect x={15.6} y={10.5} width={2.8} height={3} rx={0.8} fill={color} />
    </Svg>
  );
}

export function RankBadge({ size = 56, color, level }: { size?: number; color: string; level: number }) {
  const n = Math.min(level + 1, 7);
  return (
    <Svg width={size} height={size} viewBox="0 0 56 56">
      <Defs>
        <LinearGradient id={`rb${level}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.35} />
          <Stop offset="1" stopColor={color} stopOpacity={0.08} />
        </LinearGradient>
      </Defs>
      <Path d="M28 3l21.6 12.5v25L28 53 6.4 40.5v-25z" fill={`url(#rb${level})`} stroke={color} strokeWidth={2} strokeLinejoin="round" />
      <Path d="M28 11l14.7 8.5v17L28 45l-14.7-8.5v-17z" fill="none" stroke={color} strokeOpacity={0.35} strokeWidth={1.2} strokeLinejoin="round" />
      <G>
        {Array.from({ length: n }).map((_, i) => {
          const x = 28 + (i - (n - 1) / 2) * 5.2;
          return <Rect key={i} x={x - 1.6} y={22} width={3.2} height={12} rx={1.6} fill={color} />;
        })}
      </G>
    </Svg>
  );
}
export function User({ size = 24, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={8.5} r={3.8} stroke={color} strokeWidth={1.7} fill="none" />
      <Path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4" stroke={color} strokeWidth={1.7} fill="none" strokeLinecap="round" />
    </Svg>
  );
}
