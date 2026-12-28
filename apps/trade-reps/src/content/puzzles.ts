import SEGS_RAW from '../data/segs.json';

export type Candle = [number, number, number, number]; // open high low close
export type Seg = { t: number; c: Candle[] };
export const SEGS = SEGS_RAW as unknown as Seg[];

export type Visual =
  | { kind: 'candles'; c: Candle[]; ema?: number[]; marks?: { price: number; color: string; label: string }[]; caption?: string }
  | { kind: 'candle'; o: number; h: number; l: number; c: number }
  | { kind: 'equity'; is: number[]; oos?: number[] }
  | { kind: 'table'; rows: [string, string][] };

export type MC = {
  kind: 'mc';
  type: string;
  rating: number;
  q: string;
  opts: string[];
  ans: number;
  why: string;
  visuals?: Visual[];
  partial?: (picked: number) => number; // optional partial credit
};
export type Bug = { kind: 'bug'; type: string; rating: number; title: string; code: string[]; bug: number; why: string };
export type Replay = { kind: 'replay'; type: string; rating: number; seg: Seg };
export type ChartTaskP = { kind: 'chart'; type: string; rating: number; task: 'green' | 'red' | 'support' | 'resistance' | 'stop' | 'target' | 'trade'; seg: number };
export type Puzzle = MC | Bug | Replay | ChartTaskP;

// ---------- random ----------
export function mulberry(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(s: string) {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
let R: () => number = Math.random;
export function setSeed(seed: number | null) {
  R = seed === null ? Math.random : mulberry(seed);
}
const pick = <T,>(a: T[]): T => a[Math.floor(R() * a.length)];
export const between = (a: number, b: number) => a + R() * (b - a);
function shuffle<T>(a: T[]): T[] {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const usd = (n: number) =>
  (n < 0 ? '-' : '') + '$' + (Math.abs(n) >= 100 ? Math.round(Math.abs(n)).toLocaleString('en-US') : Math.abs(n).toFixed(2));
export const pct = (n: number) => +n.toFixed(2) + '%';

function choices(correct: number, wrongs: number[], fmt: (n: number) => string) {
  const seen = new Set([fmt(correct)]);
  const w: number[] = [];
  for (const x of wrongs) {
    const f = fmt(x);
    if (!seen.has(f) && isFinite(x) && x > 0) {
      seen.add(f);
      w.push(x);
    }
    if (w.length === 3) break;
  }
  const all = shuffle([correct, ...w]);
  return { opts: all.map(fmt), ans: all.indexOf(correct) };
}

export function ema(c: Candle[], p: number) {
  const a = 2 / (p + 1);
  let e = c[0][3];
  return c.map((x) => (e = a * x[3] + (1 - a) * e));
}
export function atr(c: Candle[], n: number) {
  let s = 0;
  for (let i = c.length - n; i < c.length; i++) {
    const p = c[i - 1][3];
    s += Math.max(c[i][1] - c[i][2], Math.abs(c[i][1] - p), Math.abs(c[i][2] - p));
  }
  return s / n;
}

// ---------- simple lesson question ----------
export function mc(q: string, opts: string[], ans: number, why: string, visuals?: Visual[], rating = 900): () => MC {
  return () => {
    // shuffle options so the right answer is not always first
    const order = shuffle(opts.map((_, i) => i));
    return { kind: 'mc', type: 'Lesson', rating, q, opts: order.map((i) => opts[i]), ans: order.indexOf(ans), why, visuals };
  };
}

// ---------- 1. Position sizing ----------
export function genSizing(): MC {
  const seg = pick(SEGS);
  const price = seg.c[0][3];
  const acct = pick([200, 300, 400, 500, 750, 1000, 1500, 2500, 5000]);
  const risk = pick([0.5, 1, 1, 2, 2, 3]);
  const stop = pick([0.4, 0.6, 0.8, 1, 1.2, 1.5, 1.8, 2, 2.5, 3]);
  const riskUsd = (acct * risk) / 100;
  const pos = riskUsd / (stop / 100);
  const v = Math.floor(R() * 3);
  if (v === 0) {
    const c = choices(pos, [riskUsd, acct, pos * 2, riskUsd * stop, pos / 2, (acct * risk) / 10], usd);
    return {
      kind: 'mc', type: 'Position sizing', rating: 950,
      q: `Account: **${usd(acct)}**. You risk **${risk}%** per trade. BTC is at ${usd(price)} and your stop is **${stop}%** below entry. How big should the position be?`,
      ...c,
      why: `Risk in dollars = ${usd(acct)} × ${risk}% = **${usd(riskUsd)}**. Position = risk ÷ stop distance = ${usd(riskUsd)} ÷ ${stop}% = **${usd(pos)}**. If the stop hits, you lose exactly ${usd(riskUsd)}.${pos > acct ? ' That is bigger than the account, so it needs leverage. A beginner should cut risk or skip the trade.' : ''}`,
    };
  }
  if (v === 1) {
    const btc = pos / price;
    const f = (x: number) => x.toFixed(5) + ' BTC';
    const c = choices(btc, [riskUsd / price, acct / price, btc * 10, btc / 10, btc * 2], f);
    return {
      kind: 'mc', type: 'Position sizing', rating: 1100,
      q: `Account **${usd(acct)}**, risk **${risk}%**, stop **${stop}%** away, BTC at **${usd(price)}**. How many BTC do you buy?`,
      ...c,
      why: `Position = ${usd(acct)} × ${risk}% ÷ ${stop}% = ${usd(pos)}. In coins: ${usd(pos)} ÷ ${usd(price)} = **${f(btc)}**.`,
    };
  }
  const size = pick([100, 250, 500, 1000, 2000]);
  const loss = (size * stop) / 100;
  const asPct = (loss / acct) * 100;
  const c = choices(asPct, [stop, asPct * 2, asPct / 2, (stop * size) / 100, risk * 2], pct);
  return {
    kind: 'mc', type: 'Position sizing', rating: 1000,
    q: `You bought **${usd(size)}** of BTC with a **${stop}%** stop. Your account is **${usd(acct)}**. If the stop hits, what share of the account do you lose?`,
    ...c,
    why: `Loss = ${usd(size)} × ${stop}% = ${usd(loss)}. As a share of ${usd(acct)} that is **${pct(asPct)}**. ${asPct > 2 ? 'That is above the common 1 to 2% ceiling.' : 'That is inside a sane 1 to 2% range.'}`,
  };
}

// ---------- 2. Expected value after fees ----------
export function genEV(): MC {
  const fee = pick([0.1, 0.1, 0.075, 0.05]);
  const rt = fee * 2;
  const v = Math.floor(R() * 3);
  const sp = (x: number) => (x >= 0 ? '+' : '') + x.toFixed(2) + '%';
  if (v === 0) {
    const s = pick([0.3, 0.5, 0.8, 1, 1.5, 2]);
    const tm = pick([1, 1.5, 2, 3]);
    const tg = +(s * tm).toFixed(2);
    const be = ((s + rt) / (s + tg)) * 100;
    const f = (x: number) => x.toFixed(0) + '%';
    const cand = [be, (s / (s + tg)) * 100, 50, be + 8, be - 8, 100 / (1 + tm) + 15, be + 15];
    const u: number[] = [];
    const seen = new Set<string>();
    for (const x of cand) {
      if (x > 0 && x < 100 && !seen.has(f(x))) {
        seen.add(f(x));
        u.push(x);
      }
      if (u.length === 4) break;
    }
    const all = shuffle(u);
    return {
      kind: 'mc', type: 'Expected value', rating: 1250,
      q: `BTC trade: stop **${s}%** below entry, target **${tg}%** above. The exchange charges **${fee}%** per side (in and out). What win rate do you need just to break even?`,
      opts: all.map(f), ans: all.indexOf(be),
      why: `Fees cost ${rt}% per round trip. A win nets ${tg}% − ${rt}% = ${(tg - rt).toFixed(2)}%. A loss costs ${s}% + ${rt}% = ${(s + rt).toFixed(2)}%. Break-even win rate = loss ÷ (win + loss) = **${f(be)}**.${s <= 0.5 ? ' Tight stops make fees a big share of every loss, which is why fast scalping is so hard.' : ''}`,
    };
  }
  const W = pick([35, 40, 45, 50, 55, 60, 65]);
  const aw = pick([0.4, 0.6, 0.8, 1, 1.5, 2, 3]);
  const al = pick([0.3, 0.5, 0.8, 1, 1.2, 1.5, 2]);
  const ev = (W / 100) * (aw - rt) - (1 - W / 100) * (al + rt);
  if (v === 1) {
    const ok = ev > 0;
    const pre = (W / 100) * aw - (1 - W / 100) * al;
    return {
      kind: 'mc', type: 'Expected value', rating: 1150,
      q: `A crypto strategy wins **${W}%** of trades. Average win **+${aw}%**, average loss **−${al}%** (before fees). Fees are **${fee}%** per side. Does it make money?`,
      opts: ['Yes, positive after fees', 'No, zero or negative after fees'], ans: ok ? 0 : 1,
      why: `EV per trade = ${W}% × (${aw} − ${rt}) − ${100 - W}% × (${al} + ${rt}) = **${sp(ev)}**.${!ok && pre > 0 ? ' Before fees it was positive. The fees ate the whole edge, which happens to most fast strategies.' : ''}${W >= 60 && !ok ? ' A high win rate means nothing if the losses are bigger than the wins.' : ''}`,
    };
  }
  const cand = [ev, (W / 100) * aw - (1 - W / 100) * al, ev - rt, ev + rt, (W / 100) * aw - al];
  const u: number[] = [];
  const seen = new Set<string>();
  for (const x of cand) {
    if (!seen.has(sp(x))) {
      seen.add(sp(x));
      u.push(x);
    }
    if (u.length === 4) break;
  }
  const all = shuffle(u);
  return {
    kind: 'mc', type: 'Expected value', rating: 1300,
    q: `Win rate **${W}%**, average win **+${aw}%**, average loss **−${al}%**, fees **${fee}%** per side. What is the expected result per trade after fees?`,
    opts: all.map(sp), ans: all.indexOf(ev),
    why: `Each trade pays ${rt}% in fees, win or lose. EV = ${W}% × (${aw} − ${rt}) − ${100 - W}% × (${al} + ${rt}) = **${sp(ev)}** per trade.`,
  };
}

// ---------- 3. Overfit or real? ----------
const VERDICTS = ['Trade it small with real money', 'Paper-test it longer first', 'Reject it'];
type Case = { id: string; title: string; rating: number; is: [number, number]; oos?: [number, number]; crash?: boolean; stats: Record<string, string>; ans: number; why: string };
export const CASES: Case[] = [
  { id: 'j300', title: 'The best-coin bot', rating: 1350, is: [0.9, 2.2],
    stats: { Market: 'BTC, ETH, SOL spot', 'Test length': '61 days', Result: '$100 → $474', Rule: 'Each day, trade whichever coin turned out to have the best signal' },
    ans: 2, why: '"Whichever turned out best" is hindsight: at trade time you cannot know which coin will win. Re-run with the coin you would actually pick live, the profit fell and the risk of going broke rose. Always ask: could I have known this at the moment of the trade?' },
  { id: 'cvl12', title: 'Good signal, big bets', rating: 1300, is: [0.6, 3.5],
    stats: { Market: 'Crypto, 15-minute trades', 'Edge per trade': 'Small but positive', 'Risk per trade': '12% of the account', 'Worst losing streak': '9 in a row' },
    ans: 2, why: 'A real edge still goes broke if each trade risks too much. Nine losses at 12% each leaves about a third of the account. At 2% per trade the same streak costs about 17%. Sizing decides survival, not the signal.' },
  { id: 'candles', title: 'The candlestick filter', rating: 1250, is: [1.2, 1.6], oos: [-0.1, 1.6],
    stats: { 'Patterns tried': '20', 'Best pattern, in-sample': 'Clearly profitable', 'Same pattern, new data': 'About 50/50', 'Added to a working bot': 'Profit fell by a third to two thirds' },
    ans: 2, why: 'Try 20 patterns and one will look great by luck. On fresh data it was a coin flip, and adding it to a working bot made it worse. Many tries, great best result, nothing out of sample: textbook overfit.' },
  { id: 'fills', title: 'Perfect fills', rating: 1400, is: [0.5, 0.9],
    stats: { Market: 'Altcoins, 5-minute trades', 'Assumed fill': 'The candle close, every time', 'Profit per trade': '0.12% after fees', 'With 0.1% slippage': 'Over 80% of profit gone' },
    ans: 1, why: 'Profit per trade is barely bigger than normal slippage on thin altcoins. You cannot know your real fills from a backtest, so paper-trade it live and measure fills before risking money.' },
  { id: 'j330', title: '2% of balance per trade', rating: 1350, is: [0.8, 2.0], oos: [-0.2, 2.0],
    stats: { 'Test length': '61 days', Result: '+$584 on $100', 'Lowest balance': '$45', 'Simulated bust risk': 'About 2%', 'Newest 2 days': 'Lost money (small sample)' },
    ans: 1, why: 'Sensible sizing and a decent backtest, but the newest unseen days lost money. A couple of days proves little either way: not dead, not proven. Paper-test longer.' },
  { id: 'ema', title: 'Trend filter on crypto', rating: 1300, is: [0.35, 1.0], oos: [0.3, 1.0],
    stats: { Rule: 'EMA 20/50 cross, only when BTC is above its 200 EMA', Parameters: '3, all standard', 'Unseen data': 'Still positive, after fees', Trades: 'Hundreds' },
    ans: 1, why: 'Few standard settings, hundreds of trades, and it held up on unseen data after fees. That earns a live paper run, not real money yet.' },
  { id: 'grid', title: '400 combos, best one wins', rating: 1450, is: [1.5, 1.3], oos: [0.6, 1.4],
    stats: { 'Combos tried': '400', 'Best Sharpe (in-sample)': '3.1', 'Unseen-data trades': '12', 'Unseen-data result': 'Slightly positive' },
    ans: 1, why: 'A Sharpe of 3.1 after 400 tries is mostly selection luck, and 12 trades cannot tell skill from noise. Not proven, not disproven: paper-test it until it has a real sample.' },
  { id: 'mart', title: '98% win rate', rating: 1150, is: [0.4, 0.3], crash: true,
    stats: { 'Win rate': '98%', Rule: 'Double the bet after every loss until a win', 'Largest bet': '64× the starting bet', 'Test length': '4 months' },
    ans: 2, why: 'Doubling after losses wins small almost every time, then loses everything on one long streak. A 98% win rate with exploding bet sizes is a warning, not a feature.' },
  { id: 'scalp', title: 'The 1-minute scalper', rating: 1200, is: [0.7, 0.8],
    stats: { Timeframe: '1-minute bars', 'Profit per trade': '0.03%', 'Trades per day': '150', 'Fees in backtest': 'None (real: 0.1% per side)' },
    ans: 2, why: 'Each trade makes 0.03% but would pay 0.2% in fees. It loses about 0.17% per trade for real. Put fees in first; most fast strategies die right here.' },
  { id: 'bull', title: 'The 2021 rocket', rating: 1250, is: [2.5, 1.5], oos: [-0.6, 1.5],
    stats: { 'Built on': '2021 bull market', 'Return in 2021': '+410%', 'Return in 2022': '−38%', Rule: 'Buy every dip on altcoins' },
    ans: 2, why: 'It only worked in one kind of market. In a bear market every dip keeps dipping. If unseen data is a different market type and it fails, reject it.' },
  { id: 'solid', title: 'Boring and consistent', rating: 1400, is: [0.3, 0.8], oos: [0.28, 0.8],
    stats: { Parameters: '2', 'Unseen-data trades': '850', 'Unseen vs in-sample': 'Nearly the same, fees included', 'Live paper run': '3 months, matches backtest', 'Max drawdown': '12%' },
    ans: 0, why: 'Few settings, a big unseen sample, matching results and a live paper run that agrees. This is what "earned the right to real money" looks like. Start small and keep comparing live to backtest.' },
];
function curve(seed: number, drift: number, vol: number, n: number, crash?: boolean) {
  const r = mulberry(seed);
  let v = 100;
  const a = [v];
  for (let i = 0; i < n; i++) {
    v *= 1 + (drift + (r() * 2 - 1) * vol * 1.7) / 100;
    if (crash && i === n - 6) v *= 0.05;
    a.push(Math.max(v, 0.5));
  }
  return a;
}
export function genOverfit(): MC {
  const c = pick(CASES);
  const isA = curve(hash(c.id), c.is[0], c.is[1], 60, c.crash);
  const oos = c.oos ? curve(hash(c.id) + 1, c.oos[0], c.oos[1], 25).map((v) => (v * isA[isA.length - 1]) / 100) : undefined;
  return {
    kind: 'mc', type: 'Overfit or real?', rating: c.rating,
    q: `**${c.title}.** What do you do with this strategy?`,
    visuals: [{ kind: 'equity', is: isA, oos }, { kind: 'table', rows: Object.entries(c.stats) }],
    opts: VERDICTS, ans: c.ans, why: c.why,
    partial: (i) => (i === c.ans ? 1 : Math.abs(i - c.ans) === 1 && c.ans !== 0 && i !== 0 ? 0.4 : 0),
  };
}

// ---------- 4. Spot the bug ----------
export const BUGS: Omit<Bug, 'kind' | 'type'>[] = [
  { rating: 1250, title: 'A moving-average backtest', code: [
    "df['sma'] = df['close'].rolling(20).mean()",
    "df['signal'] = (df['close'] > df['sma'])",
    "df['ret'] = df['close'].pct_change()",
    "df['strat'] = df['signal'] * df['ret']",
    "total = (1 + df['strat']).prod() - 1",
    "print(f'Return: {total:.1%}')"], bug: 3,
    why: "Line 4 multiplies today's signal by today's return, but the signal uses today's close, which you only know when the bar is over. That is trading on the future. Fix: shift the signal by one bar." },
  { rating: 1350, title: 'A mean-reversion signal', code: [
    "prices = load_btc('2024-01-01', '2026-12-01')",
    'z = (prices - prices.mean()) / prices.std()',
    'buy = z < -1.5',
    'sell = z > 1.5',
    'res = backtest(prices, buy, sell, fee=0.001)',
    'print(res.summary())'], bug: 1,
    why: 'Line 2 uses the average of the whole period, including years in the future. Early trades secretly know where price will average. Use a rolling window instead.' },
  { rating: 1100, title: 'A 1-minute scalper', code: [
    'for t in trades:',
    '    entry = t.entry_price',
    '    exit = t.exit_price',
    '    pnl = (exit - entry) / entry',
    '    equity *= 1 + pnl',
    "print('Final equity:', equity)"], bug: 3,
    why: 'Line 4 has no fees or slippage. On fast strategies, fees of 0.1% per side usually exceed the average win. Subtract your real costs from every trade.' },
  { rating: 1300, title: 'A coin-picking test', code: [
    "coins = top_100_by_market_cap(date='2026-12-01')",
    "for day in days('2020-01-01', '2026-12-01'):",
    '    picks = top_momentum(coins, day, n=10)',
    '    rebalance(portfolio, picks, day)',
    'report(portfolio)'], bug: 0,
    why: "Line 1 uses today's top 100 coins for a test starting in 2020. Coins that crashed and dropped out are missing, and later winners are included. That is survivorship bias. Use the list as of each date." },
  { rating: 1400, title: 'Stop-loss handling', code: [
    'for bar in bars:',
    '    if position and bar.low <= stop:',
    '        exit_price = stop',
    '        close_position(exit_price)',
    '    elif position and bar.high >= target:',
    '        close_position(target)'], bug: 2,
    why: 'Line 3 assumes you always get filled exactly at your stop. If price gaps through it, you get the open, which is worse. For a long: exit at the lower of the stop and the bar open.' },
  { rating: 1450, title: 'Parameter tuning', code: [
    "data = load('btc_15m.csv')",
    'params = [(f, s) for f in range(5, 50) for s in range(20, 200, 5)]',
    'best = max(params, key=lambda p: sharpe(backtest(data, p)))',
    "print('Best params:', best)",
    "print('Expected Sharpe:', sharpe(backtest(data, best)))"], bug: 4,
    why: 'Line 5 reports the best of about 1,600 combos on the same data used to pick it. That number is inflated by luck. Choose on one part of the data, report on a part the search never saw.' },
  { rating: 1300, title: 'A crypto paper bot', code: [
    "book = exchange.fetch_ticker('SOL/USDT')",
    "if signal(candles) == 'buy':",
    "    fill = book['last']",
    "    paper_buy('SOL/USDT', qty, price=fill)",
    "    log_trade('SOL/USDT', fill)"], bug: 2,
    why: 'Line 3 assumes you buy at the last traded price. To buy now you pay the ask, which can be noticeably higher on thin altcoins, plus the fee. Otherwise paper results look better than reality.' },
];
export function genBug(): Bug {
  const b = pick(BUGS);
  return { kind: 'bug', type: 'Spot the bug', ...b };
}

// ---------- 5. Plan replay ----------
export function genReplay(): Replay {
  return { kind: 'replay', type: 'Plan replay', rating: 1250, seg: pick(SEGS) };
}

// ---------- strategy drills ----------
export function genTrend(): MC {
  const seg = pick(SEGS);
  const c = seg.c.slice(0, 70);
  const e20 = ema(c, 20), e50 = ema(c, 50);
  let cross = false;
  for (let k = 66; k < 70; k++) if (e20[k] > e50[k] && e20[k - 1] <= e50[k - 1]) cross = true;
  const above = e20[69] > e50[69];
  const crossOk = cross || (above && R() < 0.5);
  const filt = R() < 0.6;
  const target = pick([0.3, 0.6, 1, 1.5]);
  const feeOk = 0.2 / target <= 0.25;
  const valid = crossOk && above && filt && feeOk;
  const tick = (ok: boolean) => (ok ? '✓' : '✗');
  return {
    kind: 'mc', type: 'Trend filter drill', rating: 1200,
    q: '**Trend filter:** is this a valid entry right now, on the last candle?',
    visuals: [
      { kind: 'candles', c, ema: [20, 50], caption: 'BTC 15m · blue = EMA 20 · gold = EMA 50' },
      { kind: 'table', rows: [['BTC above its 200 EMA', filt ? 'Yes' : 'No'], ['Planned target move', `${target}% (fees 0.2% round trip)`]] },
    ],
    opts: ['Take it', 'Skip it'], ans: valid ? 0 : 1,
    why: `${tick(crossOk && above)} EMA 20 above EMA 50\n${tick(filt)} BTC in an uptrend (above 200 EMA)\n${tick(feeOk)} Fees under 25% of the target\n${valid ? 'Every rule passes, so it is a valid entry.' : 'At least one rule fails, so you skip. Much of a strategy\'s edge comes from the trades it skips.'}`,
  };
}
export function genCrash(): MC {
  const g = genSizing();
  return { ...g, type: 'Crash bounce drill', q: '**Crash bounce on a small coin.** These coins swing hard, so stops are wide. ' + g.q };
}

export function stopQ(): MC {
  const seg = pick(SEGS);
  const c = seg.c.slice(0, 40);
  const last = c[39][3];
  const low = Math.min(...c.slice(-12).map((x) => x[2]));
  return {
    kind: 'mc', type: 'Lesson', rating: 950,
    q: 'You just bought BTC at the last candle. Where should your stop go?',
    visuals: [{ kind: 'candles', c, marks: [
      { price: last * 0.9993, color: C_GOLD, label: 'A' },
      { price: low * 0.9995, color: C_BLUE, label: 'B' },
      { price: last * 0.97, color: '#AEB6C4', label: 'C' }] }],
    opts: ['A · Just under my entry', 'B · Just below the recent low', 'C · 3% away, far below everything'], ans: 1,
    why: 'Below the recent low, normal noise won\'t hit it. A sits inside the noise, so a random wiggle stops you out. C is so far away that your position has to be tiny to keep risk at 1 to 2%.',
  };
}
const C_GOLD = '#FFC800';
const C_BLUE = '#1CB0F6';

export const GEN = { sizing: genSizing, ev: genEV, overfit: genOverfit, bug: genBug, replay: genReplay, trend: genTrend, crash: genCrash };

// ---------- hands-on chart tasks ----------
function midRangeSegs() {
  return SEGS.map((sg, i) => ({ i, c: sg.c.slice(0, 45) }))
    .filter(({ c }) => {
      const hi = Math.max(...c.map((x) => x[1])), lo = Math.min(...c.map((x) => x[2]));
      const p = (c[c.length - 1][3] - lo) / (hi - lo);
      return p > 0.3 && p < 0.75;
    })
    .map((x) => x.i);
}
const MID = midRangeSegs();
export function genChart(task: ChartTaskP['task']): () => ChartTaskP {
  return () => {
    const pool = task === 'green' || task === 'red' || task === 'trade' ? SEGS.map((_, i) => i) : MID.length ? MID : [0];
    const rating = { green: 700, red: 700, support: 900, resistance: 900, stop: 1000, target: 1000, trade: 1200 }[task];
    return { kind: 'chart', type: 'Chart skills', rating, task, seg: pool[Math.floor(R() * pool.length)] };
  };
}
