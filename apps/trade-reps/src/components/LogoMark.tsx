import React from 'react';
import Svg, { Rect as SRect, Line as SLine, Defs as SDefs, LinearGradient as SLG, Stop as SStop } from 'react-native-svg';

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <SDefs>
        <SLG id="lg" x1="0" y1="0" x2="1" y2="1">
          <SStop offset="0" stopColor="#9AA0FF" />
          <SStop offset="1" stopColor="#5B61E6" />
        </SLG>
      </SDefs>
      <SRect width={32} height={32} rx={9} fill="url(#lg)" />
      <SLine x1={10} x2={10} y1={12} y2={24} stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
      <SRect x={8} y={15} width={4} height={6} rx={1} fill="#fff" />
      <SLine x1={16} x2={16} y1={8} y2={21} stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
      <SRect x={14} y={10} width={4} height={8} rx={1} fill="#fff" />
      <SLine x1={22} x2={22} y1={6} y2={17} stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
      <SRect x={20} y={8} width={4} height={6} rx={1} fill="#fff" />
    </Svg>
  );
}

