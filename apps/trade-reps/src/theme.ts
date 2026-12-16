export const C = {
  bg: '#F2F3F7',
  bg2: '#E9ECF3',
  card: '#FFFFFF',
  cardHi: '#EEF1F7',
  line: '#E3E6EE',
  txt: '#0B1020',
  dim: '#5A6275',
  faint: '#9AA1B2',
  accent: '#2453FF',
  accentDark: '#2453FF',
  accentSoft: '#E8EDFF',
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
  lime: '#FF7A1A',
  ink: '#2453FF',
  cobalt: '#2453FF',
  cobaltDeep: '#1A36D9',
  orange2: '#FF7A1A',
};

export const F = {
  reg: 'Inter_400Regular',
  med: 'Inter_500Medium',
  bold: 'Inter_600SemiBold',
  black: 'Inter_700Bold',
  head: 'Inter_600SemiBold',
  serif: 'Inter_700Bold',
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
