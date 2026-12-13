import React from 'react';
import Svg, { Path, Circle, Rect, Defs, LinearGradient, Stop, G, Text as SvgText } from 'react-native-svg';

type P = { size?: number; color?: string; dim?: boolean };

export function Flame({ size = 24, dim }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <LinearGradient id="fl" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={dim ? '#5C6A92' : '#FFC800'} />
          <Stop offset="1" stopColor={dim ? '#3B4566' : '#FF6A00'} />
        </LinearGradient>
      </Defs>
      <Path d="M12 1.5c1 3.6 5.8 6.4 5.8 12a5.8 5.8 0 0 1-11.6 0c0-2.6 1.3-4.4 2.6-5.6.2 1.7 1 2.9 2.2 3.3C10.6 8.2 11.2 4.8 12 1.5z" fill="url(#fl)" />
      <Path d="M12 12.5c.6 1.6 2.6 2.6 2.6 4.8a2.6 2.6 0 0 1-5.2 0c0-1.5.9-2.4 1.6-3 .1.7.4 1.1.8 1.3 0-1 .1-2 .2-3.1z" fill={dim ? '#7C88AE' : '#FFF1B8'} />
    </Svg>
  );
}

export function Bolt({ size = 24, color = '#FFC800' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M13.5 1.8 4.6 13.4c-.4.5 0 1.2.6 1.2h5.6l-1.4 7.4c-.1.6.7.9 1 .4l8.9-11.6c.4-.5 0-1.2-.6-1.2h-5.6l1.4-7.4c.1-.6-.7-.9-1-.4z" fill={color} />
    </Svg>
  );
}

export function Gem({ size = 24 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M6 3h12l4 6-10 12L2 9z" fill="#1CB0F6" />
      <Path d="M6 3h12l4 6H2z" fill="#7DD3FC" />
      <Path d="M9 9h6l-3 12z" fill="#38BDF8" />
      <Path d="M8.5 4.5 7 8h3.5z" fill="#E0F2FE" opacity={0.8} />
    </Svg>
  );
}

export function Check({ size = 24, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M5 12.5l4.2 4.2L19 7" stroke={color} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
export function Cross({ size = 24, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M6 6l12 12M18 6 6 18" stroke={color} strokeWidth={3.4} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export function Lock({ size = 24, color = '#5C6A92' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={4.5} y={10} width={15} height={11} rx={3} fill={color} />
      <Path d="M8 10V7.5a4 4 0 0 1 8 0V10" stroke={color} strokeWidth={2.6} fill="none" />
    </Svg>
  );
}

export function Star({ size = 24, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill={color} stroke={color} strokeWidth={1.2} strokeLinejoin="round" />
    </Svg>
  );
}

export function Chest({ size = 48, open }: P & { open?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      {open ? (
        <G>
          <Path d="M8 14l32 0-3-8H11z" fill="#C79A00" />
          <Rect x={6} y={20} width={36} height={22} rx={4} fill="#A86B00" />
          <Rect x={6} y={20} width={36} height={6} fill="#C98500" />
          <Circle cx={24} cy={16} r={5} fill="#7DD3FC" />
        </G>
      ) : (
        <G>
          <Path d="M6 20c0-7 4-11 18-11s18 4 18 11z" fill="#FFB300" />
          <Rect x={6} y={20} width={36} height={22} rx={4} fill="#E08E00" />
          <Rect x={6} y={20} width={36} height={5} fill="#FFC800" />
          <Rect x={20} y={21} width={8} height={10} rx={2} fill="#FFF1B8" />
          <Path d="M10 13c3-2 7-3 14-3" stroke="#FFE38A" strokeWidth={2} strokeLinecap="round" />
        </G>
      )}
    </Svg>
  );
}

export function Trophy({ size = 28, color = '#FFC800' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7 3h10v5a5 5 0 0 1-10 0z" fill={color} />
      <Path d="M7 5H4v1.5A3.5 3.5 0 0 0 7.5 10M17 5h3v1.5A3.5 3.5 0 0 1 16.5 10" stroke={color} strokeWidth={2} fill="none" />
      <Rect x={10.5} y={12.5} width={3} height={4} fill={color} />
      <Rect x={7.5} y={16.5} width={9} height={3.5} rx={1.2} fill={color} />
    </Svg>
  );
}

export function Book({ size = 26, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 6.2C10 4.6 7 4 3.5 4.3c-.5 0-.9.5-.9 1v12.2c0 .6.5 1 1.1 1 3-.2 5.7.4 8.3 2.1z" fill={color} />
      <Path d="M12 6.2c2-1.6 5-2.2 8.5-1.9.5 0 .9.5.9 1v12.2c0 .6-.5 1-1.1 1-3-.2-5.7.4-8.3 2.1z" fill={color} opacity={0.75} />
    </Svg>
  );
}
export function Dumbbell({ size = 26, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={2} y={8} width={3.5} height={8} rx={1.2} fill={color} />
      <Rect x={5.5} y={6} width={3.5} height={12} rx={1.2} fill={color} />
      <Rect x={15} y={6} width={3.5} height={12} rx={1.2} fill={color} />
      <Rect x={18.5} y={8} width={3.5} height={8} rx={1.2} fill={color} />
      <Rect x={9} y={10.5} width={6} height={3} fill={color} />
    </Svg>
  );
}
export function Calendar({ size = 26, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={3} y={5} width={18} height={16} rx={3} fill={color} />
      <Rect x={3} y={5} width={18} height={5} rx={2} fill={color} opacity={0.6} />
      <Rect x={7} y={2.5} width={2.4} height={5} rx={1.2} fill={color} />
      <Rect x={14.6} y={2.5} width={2.4} height={5} rx={1.2} fill={color} />
    </Svg>
  );
}
export function Shield({ size = 26, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" fill={color} />
    </Svg>
  );
}

export function RankBadge({ size = 56, color, level }: { size?: number; color: string; level: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 56 56">
      <Defs>
        <LinearGradient id={`rb${level}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} />
          <Stop offset="1" stopColor={color} stopOpacity={0.55} />
        </LinearGradient>
      </Defs>
      <Path d="M28 3 49 12v15c0 13-9 22-21 26C16 49 7 40 7 27V12z" fill={`url(#rb${level})`} />
      <Path d="M28 9 43 15.5v11.3c0 9.5-6.4 16.2-15 19.4-8.6-3.2-15-9.9-15-19.4V15.5z" fill="#0B1020" opacity={0.25} />
      <Path d="M28 17l3.3 6.7 7.4 1.1-5.4 5.2 1.3 7.3L28 33.8l-6.6 3.5 1.3-7.3-5.4-5.2 7.4-1.1z" fill="#fff" />
    </Svg>
  );
}
