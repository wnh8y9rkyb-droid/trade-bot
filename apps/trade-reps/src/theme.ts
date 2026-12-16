export const C = {
  bg: '#F4F1EA',
  bg2: '#EDE9E0',
  card: '#FFFFFF',
  cardHi: '#ECE8DF',
  line: '#E2DDD2',
  txt: '#111111',
  dim: '#625D54',
  faint: '#A39E93',
  accent: '#111111',
  accentDark: '#111111',
  accentSoft: '#ECF8CF',
  green: '#0E9F5A',
  greenDark: '#048A52',
  greenSoft: '#E2F3E8',
  blue: '#5B61E6',
  blueDark: '#4A50D4',
  blueSoft: '#EEF0FF',
  gold: '#D99A00',
  goldDark: '#B07D00',
  orange: '#F08A24',
  red: '#E5484D',
  redDark: '#C93B40',
  redSoft: '#FDECEC',
  purple: '#8B5CF6',
  purpleDark: '#6D3FD9',
  teal: '#0FA5A0',
  candleUp: '#0E9F5A',
  candleDown: '#E5484D',
  lime: '#C5F04A',
  ink: '#111111',
};

export const F = {
  reg: 'Inter_400Regular',
  med: 'Inter_500Medium',
  bold: 'Inter_600SemiBold',
  black: 'Inter_700Bold',
  head: 'Inter_600SemiBold',
  serif: 'InstrumentSerif_400Regular',
};

export const RANKS: { name: string; min: number; color: string }[] = [
  { name: 'Paper Hands', min: 0, color: '#8B8F98' },
  { name: 'Chart Rookie', min: 100, color: '#B9C2D0' },
  { name: 'Risk Manager', min: 400, color: '#4CC9F0' },
  { name: 'Setup Sniper', min: 1000, color: '#7C83FF' },
  { name: 'Edge Hunter', min: 2000, color: '#B48CFF' },
  { name: 'Quant', min: 3500, color: '#3DD6D0' },
  { name: 'Market Wizard', min: 5000, color: '#F2C14E' },
];

export function rankIndex(rating: number) {
  let i = 0;
  RANKS.forEach((r, j) => {
    if (rating >= r.min) i = j;
  });
  return i;
}
