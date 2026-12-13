export const C = {
  bg: '#0B1020',
  bg2: '#0F1630',
  card: '#151D36',
  cardHi: '#1B2545',
  line: '#26304F',
  txt: '#F1F4FF',
  dim: '#93A0C4',
  faint: '#5C6A92',
  green: '#58CC02',
  greenDark: '#3F9A00',
  greenSoft: '#1D3A12',
  blue: '#1CB0F6',
  blueDark: '#1083BA',
  blueSoft: '#0E2C45',
  gold: '#FFC800',
  goldDark: '#C79A00',
  orange: '#FF9600',
  red: '#FF4B4B',
  redDark: '#C93030',
  redSoft: '#3A1520',
  purple: '#CE82FF',
  purpleDark: '#9A55D0',
  teal: '#2DD4BF',
  candleUp: '#22C55E',
  candleDown: '#F43F5E',
};

export const F = {
  reg: 'Nunito_600SemiBold',
  bold: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black',
};

export const RANKS: { name: string; min: number; color: string }[] = [
  { name: 'Paper Hands', min: 0, color: '#A8A29E' },
  { name: 'Chart Rookie', min: 900, color: '#94A3B8' },
  { name: 'Risk Manager', min: 1200, color: '#1CB0F6' },
  { name: 'Setup Sniper', min: 1400, color: '#FF9600' },
  { name: 'Edge Hunter', min: 1600, color: '#CE82FF' },
  { name: 'Quant', min: 1800, color: '#2DD4BF' },
  { name: 'Market Wizard', min: 2000, color: '#FF6AD5' },
];

export function rankIndex(rating: number) {
  let i = 0;
  RANKS.forEach((r, j) => {
    if (rating >= r.min) i = j;
  });
  return i;
}
