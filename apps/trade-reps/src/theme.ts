const BASE = {
  bg: '#F6F7FB',
  bg2: '#F7F8FA',
  card: '#FFFFFF',
  cardHi: '#ECEEF2',
  line: '#E5E7EB',
  txt: '#0A0B0D',
  dim: '#5B616E',
  faint: '#9AA0AC',
  accent: '#5B61E6',
  accentDark: '#5B61E6',
  accentSoft: '#EEF0FF',
  green: '#05B169',
  greenDark: '#048A52',
  greenSoft: '#E6F7EF',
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
  candleUp: '#05B169',
  candleDown: '#E5484D',
  lime: '#7C83FF',
  ink: '#5B61E6',
  cobalt: '#5B61E6',
  cobaltDeep: '#4A50D4',
  orange2: '#5B61E6',
  hero: '#5B61E6',
  onHero: '#FFFFFF',
  onHeroDim: 'rgba(255,255,255,0.75)',
  onHeroSoft: 'rgba(255,255,255,0.16)',
  heroBtn: '#FFFFFF',
  heroBtnTxt: '#5B61E6',
};
/** Design variant for review screenshots: 'white' (Butlers cut colors) or 'dark' (first TestFlight colors). */
export const VARIANT = 'white' as 'white' | 'dark';
const WHITE = { bg: '#F7F7FC', bg2: '#F7F8FA', card: '#FFFFFF', cardHi: '#ECEEF2', line: '#E5E7EB', hero: '#F7F7FC', onHero: '#0A0B0D', onHeroDim: '#5B616E', onHeroSoft: '#EEF0FF', heroBtn: '#5B61E6', heroBtnTxt: '#FFFFFF' };
const DARK = { bg: '#0B0C10', bg2: '#111318', card: '#16181F', cardHi: '#1E212B', line: '#272B36', txt: '#F2F3F5', dim: '#A0A6B4', faint: '#6B7180', accent: '#7C83FF', accentDark: '#5B61E6', accentSoft: '#1E2142', greenSoft: '#0F2A1E', redSoft: '#2E1416', hero: '#0B0C10', onHero: '#FFFFFF', onHeroDim: '#A0A6B4', onHeroSoft: '#1E212B', heroBtn: '#5B61E6', heroBtnTxt: '#FFFFFF', cobalt: '#7C83FF', ink: '#7C83FF', orange2: '#7C83FF' };
export const C = { ...BASE, ...(VARIANT === 'dark' ? DARK : WHITE) };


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
