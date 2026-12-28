import { hash, mulberry } from './content/puzzles';

export const TIERS = [
  { name: 'Bronze', color: '#C08457' },
  { name: 'Silver', color: '#B9C2D0' },
  { name: 'Gold', color: '#F2C14E' },
  { name: 'Platinum', color: '#3DD6D0' },
  { name: 'Diamond', color: '#7C83FF' },
];

const NAMES = ['cryptokai', 'mia.trades', 'dex_r', 'satsnstacks', 'lowcapluke', 'zee', 'hodl_hannah', 'wickwatcher', 'rlong', 'gwei.gary', 'fomo_free', 'candlequeen', 'stoploss_sam', 'ema_emma', 'basedbenji', 'dca_dan', 'limitlily', 'risk1pct', 'chartchad', 'noahbtc', 'sol_sara', 'theta_tom', 'vol_val', 'quietquant', 'tick_tia', 'marc.makes', 'jules.r', 'orderbook_omar', 'pnl_priya', 'spread_sid', 'kelly_k', 'drawdown_dee'];

function ymd(d: Date) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function monday(d = new Date()) {
  const m = new Date(d);
  m.setHours(0, 0, 0, 0);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}
export function weekKey(d = new Date()) {
  return ymd(monday(d));
}
export function weekFraction(d = new Date()) {
  return Math.min(1, Math.max(0.02, (d.getTime() - monday(d).getTime()) / (7 * 864e5)));
}
export function weekEnds(d = new Date()) {
  const end = monday(d);
  end.setDate(end.getDate() + 7);
  const ms = end.getTime() - d.getTime();
  const days = Math.floor(ms / 864e5);
  const hrs = Math.floor((ms % 864e5) / 36e5);
  return days > 0 ? `${days}d ${hrs}h` : `${hrs}h`;
}

export function myWeekXP(xpByDay: Record<string, number>, wk: string) {
  const m = new Date(wk + 'T00:00:00');
  let t = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(m);
    d.setDate(m.getDate() + i);
    t += xpByDay[ymd(d)] || 0;
  }
  return t;
}

export type Row = { name: string; xp: number; me?: boolean };

export function standings(st: { xpByDay: Record<string, number>; league: number }, wk = weekKey(), frac = weekFraction()): Row[] {
  const r = mulberry(hash(wk + ':' + st.league));
  const mult = [1, 1.4, 1.9, 2.5, 3.2][st.league] || 1;
  const names = NAMES.slice().sort(() => r() - 0.5).slice(0, 29);
  const rows: Row[] = names.map((name) => {
    const fin = Math.round((10 + Math.pow(r(), 2) * 200) * mult);
    const pace = 0.6 + r() * 0.8; // some rivals front-load, some finish late
    const f = Math.min(1, Math.pow(frac, pace));
    return { name, xp: Math.round(fin * f) };
  });
  rows.push({ name: 'You', xp: myWeekXP(st.xpByDay, wk), me: true });
  return rows.sort((a, b) => b.xp - a.xp || (a.me ? -1 : 1));
}
