export const C = {
  bg: '#08090C',
  bg2: '#0D0F13',
  card: '#121419',
  cardHi: '#191C23',
  line: '#23272F',
  txt: '#F3F4F6',
  dim: '#9AA0AC',
  faint: '#5D636F',
  accent: '#7C83FF',
  accentDark: '#5B61E6',
  accentSoft: '#181A35',
  green: '#2FD98A',
  greenDark: '#1FAF6E',
  greenSoft: '#0E261C',
  blue: '#7C83FF',
  blueDark: '#5B61E6',
  blueSoft: '#181A35',
  gold: '#F2C14E',
  goldDark: '#C99A2E',
  orange: '#FF9F43',
  red: '#FF5C61',
  redDark: '#D9444A',
  redSoft: '#2B1215',
  purple: '#B48CFF',
  purpleDark: '#8A63D9',
  teal: '#3DD6D0',
  candleUp: '#2FD98A',
  candleDown: '#FF5C61',
};

export const F = {
  reg: 'Inter_400Regular',
  med: 'Inter_500Medium',
  bold: 'Inter_600SemiBold',
  black: 'SpaceGrotesk_700Bold',
  head: 'SpaceGrotesk_600SemiBold',
};

export const RANKS: { name: string; min: number; color: string }[] = [
  { name: 'Paper Hands', min: 0, color: '#8B8F98' },
  { name: 'Chart Rookie', min: 900, color: '#B9C2D0' },
  { name: 'Risk Manager', min: 1200, color: '#4CC9F0' },
  { name: 'Setup Sniper', min: 1400, color: '#7C83FF' },
  { name: 'Edge Hunter', min: 1600, color: '#B48CFF' },
  { name: 'Quant', min: 1800, color: '#3DD6D0' },
  { name: 'Market Wizard', min: 2000, color: '#F2C14E' },
];

export function rankIndex(rating: number) {
  let i = 0;
  RANKS.forEach((r, j) => {
    if (rating >= r.min) i = j;
  });
  return i;
}
