// Question bank: every generator builds a brand-new question each time (new coin, prices, sizes,
// or a different real chart), so no two players get the same copy-paste set and nobody gets
// recycled questions. Grouped by unit so swaps stay on the skill being learned.
import { MC, Puzzle, SEGS, ema, genChart, genEV, genOverfit, genSizing, genTrend } from './puzzles';

const r = () => Math.random();
const pick = <T,>(a: T[]): T => a[Math.floor(r() * a.length)];
const between = (a: number, b: number, step = 1) => a + Math.floor(r() * ((b - a) / step + 1)) * step;
const COINS = [
  { s: 'BTC', lo: 40000, hi: 110000, step: 50 },
  { s: 'ETH', lo: 1500, hi: 4500, step: 5 },
  { s: 'SOL', lo: 60, hi: 250, step: 0.5 },
];
const coin = () => pick(COINS);
const priceOf = (c: (typeof COINS)[number]) => between(c.lo, c.hi, c.step);
const usd = (v: number, d = 2) => (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const usd0 = (v: number) => usd(v, Math.abs(v) >= 100 ? 0 : 2);
const pct = (v: number, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d) + '%';

/** Build a multiple-choice question with distinct, shuffled options. */
function q(type: string, rating: number, text: string, right: string, wrongs: string[], why: string, visuals?: MC['visuals']): MC {
  const opts = [right, ...wrongs.filter((w, i) => w !== right && wrongs.indexOf(w) === i)].slice(0, 4);
  const order = opts.map((_, i) => i).sort(() => r() - 0.5);
  return { kind: 'mc', type, rating, q: text, opts: order.map((i) => opts[i]), ans: order.indexOf(0), why, visuals };
}

/* ---------------- Unit 1: read the chart ---------------- */

function candleRead(): Puzzle {
  const c = coin();
  const o = priceOf(c);
  const st = c.s === 'SOL' ? 0.01 : c.step;
  const up = r() < 0.5;
  const move = o * between(4, 30) / 1000;
  const cl = Math.round((up ? o + move : o - move) / st) * st;
  const h = Math.round((Math.max(o, cl) + o * between(2, 15) / 1000) / st) * st;
  const l = Math.round((Math.min(o, cl) - o * between(2, 15) / 1000) / st) * st;
  const v = { kind: 'candle' as const, o, h, l, c: cl };
  const kind = pick(['close', 'color', 'range', 'low']);
  const f = (x: number) => usd(Math.round(x * 100) / 100, c.s === 'SOL' ? 2 : 0);
  if (kind === 'close')
    return q('Candles', 750, `This ${c.s} candle opened at ${f(o)}, went as high as ${f(h)} and as low as ${f(l)}. Where did it close?`, f(cl), [f(h), f(l), f(o)],
      `The close is the top of the body on a green candle and the bottom on a red one. Here it closed at **${f(cl)}**. The wicks show the high and low.`, [v]);
  if (kind === 'color')
    return q('Candles', 700, `A ${c.s} candle opened at ${f(o)} and closed at ${f(cl)}. What color is it?`, up ? 'Green' : 'Red', [up ? 'Red' : 'Green', 'Gray, it means no change', 'You can only tell from volume'],
      `Close ${up ? 'above' : 'below'} the open means **${up ? 'green' : 'red'}**. Color only describes that one period, not what comes next.`, [v]);
  if (kind === 'range')
    return q('Candles', 800, `High ${f(h)}, low ${f(l)}. How far did ${c.s} travel from top to bottom in this candle?`, f(h - l), [f(Math.abs(cl - o)), f(h - o), f(o - l > 0 ? o - l : l - o + 1)],
      `The full range is high minus low: ${f(h)} − ${f(l)} = **${f(h - l)}**. The body (open to close) is only part of it.`, [v]);
  return q('Candles', 750, `This candle opened at ${f(o)} and closed at ${f(cl)}. What does the bottom of the lower wick show?`, `The lowest price, ${f(l)}`, [`Where it closed, ${f(cl)}`, 'The average price', 'Where buyers will step in next'],
    `Wicks mark the extremes. The bottom tip is the **lowest traded price** in that period: ${f(l)}.`, [v]);
}

function tfMath(): Puzzle {
  const tf = pick([{ l: '5m', m: 5 }, { l: '15m', m: 15 }, { l: '1h', m: 60 }, { l: '4h', m: 240 }]);
  const spans = [{ l: '1 hour', m: 60 }, { l: '4 hours', m: 240 }, { l: '12 hours', m: 720 }, { l: '1 day', m: 1440 }, { l: '1 week', m: 10080 }].filter((s) => s.m > tf.m && s.m / tf.m <= 2016);
  const s = pick(spans);
  const n = s.m / tf.m;
  return q('Timeframes', 800, `How many ${tf.l} candles cover ${s.l} of crypto trading? (Crypto trades 24/7.)`, String(n), [String(n * 2), String(Math.max(1, Math.round(n / 2))), String(n + (tf.m === 60 ? 4 : 12))],
    `${s.l} = ${s.m} minutes. ${s.m} ÷ ${tf.m} = **${n} candles**. Crypto never closes, so there are no gaps for nights or weekends.`);
}

function longShort(): Puzzle {
  const c = coin();
  const side = pick(['long', 'short'] as const);
  const e = priceOf(c);
  const qty = c.s === 'BTC' ? pick([0.01, 0.02, 0.05]) : c.s === 'ETH' ? pick([0.2, 0.5, 1]) : pick([2, 5, 10]);
  const chg = (between(-60, 60, 5) || 25) / 1000;
  const x = Math.round(e * (1 + chg) / c.step) * c.step;
  const pnl = (side === 'long' ? x - e : e - x) * qty;
  return q('Long and short', 900, `You go **${side}** ${qty} ${c.s} at ${usd(e)}. Price moves to ${usd(x)}. What is your profit or loss before fees?`,
    usd(pnl), [usd(-pnl), usd((x - e) * qty * 10), usd(Math.abs(pnl) / 2)],
    side === 'long'
      ? `Long profits when price rises: (${usd(x)} − ${usd(e)}) × ${qty} = **${usd(pnl)}**.`
      : `Short profits when price falls: (${usd(e)} − ${usd(x)}) × ${qty} = **${usd(pnl)}**.`);
}

function pctMove(): Puzzle {
  const c = coin();
  const a = priceOf(c);
  const ch = (between(-150, 150, 5) || 40) / 10;
  const b = Math.round(a * (1 + ch / 100) / c.step) * c.step;
  const real = (b / a - 1) * 100;
  return q('Percent moves', 850, `${c.s} goes from ${usd(a)} to ${usd(b)}. What is the percent change?`, pct(real), [pct(-real), pct(real * 2), pct(real / 2)],
    `(new − old) ÷ old = (${usd(b)} − ${usd(a)}) ÷ ${usd(a)} = **${pct(real)}**.`);
}

/* ---------------- Unit 2: protect your money ---------------- */

function stopDistance(): Puzzle {
  const c = coin();
  const e = priceOf(c);
  const d = between(5, 40) / 10;
  const s = Math.round(e * (1 - d / 100) / c.step) * c.step;
  const real = (1 - s / e) * 100;
  return q('Stops', 900, `You buy ${c.s} at ${usd(e)} with a stop at ${usd(s)}. How far is the stop from your entry?`, pct(real, 2), [pct(real * 2, 2), pct(real / 2, 2), pct(real + 1, 2)],
    `(entry − stop) ÷ entry = **${pct(real, 2)}**. You need this number to size the trade.`);
}

function riskReward(): Puzzle {
  const c = coin();
  const e = priceOf(c);
  const risk = e * between(5, 25) / 1000;
  const R = pick([1, 1.5, 2, 2.5, 3, 4]);
  const s = Math.round((e - risk) / c.step) * c.step;
  const t = Math.round((e + risk * R) / c.step) * c.step;
  const real = (t - e) / (e - s);
  const f = (x: number) => x.toFixed(1) + ' to 1';
  return q('Risk and reward', 950, `Long ${c.s}: entry ${usd(e)}, stop ${usd(s)}, target ${usd(t)}. What is the reward-to-risk?`, f(real), [f(1 / real), f(real + 1), f(Math.max(0.5, real - 1))],
    `Reward = target − entry = ${usd(t - e)}. Risk = entry − stop = ${usd(e - s)}. ${usd(t - e)} ÷ ${usd(e - s)} = **${f(real)}**.`);
}

function lossAtStop(): Puzzle {
  const size = pick([200, 300, 500, 800, 1000, 1500, 2000]);
  const d = pick([1, 1.5, 2, 2.5, 3, 4, 5]);
  const loss = (size * d) / 100;
  return q('Position sizing', 900, `You put ${usd0(size)} into a coin with a stop ${d}% below your entry. If the stop hits, about how much do you lose before fees?`, usd(loss), [usd(loss * 10), usd(d), usd(size - loss)],
    `Loss = position × stop distance = ${usd0(size)} × ${d}% = **${usd(loss)}**. That is the number to keep at 1 to 2% of your account.`);
}

function drawdown(): Puzzle {
  const l = pick([10, 20, 25, 33, 40, 50, 60, 75]);
  const need = (1 / (1 - l / 100) - 1) * 100;
  return q('Drawdown math', 1000, `Your account drops ${l}%. What gain do you need just to get back to where you started?`, pct(need, 0), [pct(l, 0), pct(l * 1.1, 0), pct(need * 1.6, 0)],
    `After a ${l}% loss you have ${100 - l}% left. To get back you need ${100 - l} × (1 + x) = 100, so x = **${pct(need, 0)}**. Big losses are much harder to undo than to take.`);
}

/* ---------------- Unit 3: fees and the math ---------------- */

function roundTripFee(): Puzzle {
  const size = pick([250, 500, 1000, 2000, 5000]);
  const fee = pick([0.1, 0.25, 0.4, 0.6]);
  const tot = size * fee * 2 / 100;
  return q('Fees', 900, `You buy ${usd0(size)} of a coin and sell it later. The fee is ${fee}% each way. Total fees?`, usd(tot), [usd(tot / 2), usd(tot * 10), usd(fee)],
    `You pay the fee twice, on the way in and on the way out: ${usd0(size)} × ${fee}% × 2 = **${usd(tot)}**.`);
}

function netAfterFees(): Puzzle {
  const gross = pick([0.3, 0.5, 0.8, 1, 1.5, 2]);
  const fee = pick([0.1, 0.25, 0.4, 0.6]);
  const net = gross - 2 * fee;
  return q('Fees', 1000, `A trade makes ${gross}% before costs. Fees are ${fee}% per side. What do you actually keep?`, pct(net, 2), [pct(gross, 2), pct(gross - fee, 2), pct(gross + 2 * fee, 2)],
    `${gross}% − (${fee}% × 2) = **${pct(net, 2)}**. ${net <= 0 ? 'The "win" is really a loss. Small targets die to fees.' : 'Fees took a big bite of a small win.'}`);
}

function breakEvenWR(): Puzzle {
  const R = pick([0.5, 1, 1.5, 2, 3, 4]);
  const be = 100 / (1 + R);
  return q('Break-even', 1050, `Your wins are ${R}× the size of your losses (before fees). What win rate do you need just to break even?`, pct(be, 0), [pct(be + 15, 0), pct(Math.max(5, be - 15), 0), pct(be / 2, 0)],
    `Break-even win rate = 1 ÷ (1 + reward/risk) = 1 ÷ ${1 + R} = **${pct(be, 0)}**. Fees push it a little higher.`);
}

function spreadCost(): Puzzle {
  const c = coin();
  const mid = priceOf(c);
  const sp = pick([0.02, 0.05, 0.1, 0.2]);
  const ask = mid * (1 + sp / 200), bid = mid * (1 - sp / 200);
  const size = pick([500, 1000, 2000]);
  const cost = size * sp / 100;
  return q('Spread', 1050, `${c.s} bid ${usd(bid)}, ask ${usd(ask)} (a ${sp}% spread). If you buy ${usd0(size)} and sell right away, about what does the spread alone cost you?`, usd(cost), [usd(cost / 2), usd(0), usd(cost * 10)],
    `You buy at the ask and sell at the bid, so you lose the whole spread: ${usd0(size)} × ${sp}% = **${usd(cost)}**, before fees.`);
}

/* ---------------- Unit 4: test like a pro ---------------- */

function sampleSize(): Puzzle {
  const n = pick([6, 9, 12, 18, 25, 40, 150, 300, 600]);
  const wr = between(55, 85);
  const enough = n >= 100;
  return q('Backtests', 1150, `A strategy won ${wr}% of ${n} backtest trades. How much should you trust that win rate?`, enough ? 'More than a small sample, but still test it on unseen data' : 'Very little. That is too few trades to mean much',
    [enough ? 'Very little. That is too few trades to mean much' : 'More than a small sample, but still test it on unseen data', 'Fully, a backtest is proof', 'It guarantees the same win rate live'],
    enough ? `${n} trades is a real sample, but markets change. The fix is always the same: **test on data the strategy never saw**.` : `With ${n} trades, luck alone can easily give ${wr}%. You want **100+ trades**, then a test on unseen data.`);
}

function oosCheck(): Puzzle {
  const isR = between(30, 120);
  const bad = r() < 0.5;
  const oos = bad ? between(-25, 3) : Math.round(isR * between(4, 8) / 10);
  return q('Backtests', 1200, `Backtest on the data used to build it: +${isR}%/yr. Same rules on later, unseen data: ${oos >= 0 ? '+' : ''}${oos}%/yr. What is the honest read?`,
    bad ? 'Likely overfit. It learned the past, not an edge' : 'Some edge held up. Paper trade it before real money',
    [bad ? 'Some edge held up. Paper trade it before real money' : 'Likely overfit. It learned the past, not an edge', 'Ship it with real money now', 'Unseen data does not matter'],
    bad ? 'When results collapse on unseen data, the rules were fitted to old noise. That is **overfitting**.' : 'A smaller but positive result on unseen data is normal and a good sign. Next step: **paper trade** it.');
}


/* ---------------- Unit 4: more kinds of "test like a pro" questions ---------------- */

/** One setting is a lone spike, or results are a steady plateau? */
function paramSpike(): Puzzle {
  const ind = pick(['EMA length', 'RSI level', 'Stop %', 'Lookback']);
  const base = ind === 'RSI level' ? pick([25, 30, 35]) : ind === 'Stop %' ? pick([1.5, 2, 2.5]) : pick([14, 20, 30, 50]);
  const step = ind === 'Stop %' ? 0.5 : ind === 'RSI level' ? 5 : 2;
  const spike = r() < 0.5;
  const peak = between(35, 90);
  const vals = [-2, -1, 0, 1, 2].map((k) => {
    if (spike) return k === 0 ? peak : between(-12, 6);
    return Math.round(peak * (0.6 + 0.08 * (2 - Math.abs(k))) + between(-3, 3));
  });
  const rows: [string, string][] = vals.map((v, i) => [`${ind}: ${+(base + (i - 2) * step).toFixed(1)}`, `${v >= 0 ? '+' : ''}${v}%/yr`]);
  return q('Robust or lucky?', 1250, `You tried 5 nearby settings for one strategy. ${ind} = ${+base.toFixed(1)} looks best. What does this table tell you?`,
    spike ? 'Likely luck: one setting works and its neighbors do not' : 'More robust: nearby settings work too',
    [spike ? 'More robust: nearby settings work too' : 'Likely luck: one setting works and its neighbors do not', 'Pick the best number and go live', 'Settings never matter'],
    spike ? 'A real edge rarely lives at **exactly one number**. When the neighbors fail, the winner was probably fitted to noise.' : 'Results stay positive when you nudge the setting. That **plateau** is what a real effect looks like. Still test it on unseen data.',
    [{ kind: 'table', rows }]);
}

/** Survivorship bias: which test universe is honest? */
function survivorship(): Puzzle {
  const yr = pick([2019, 2020, 2021, 2022]);
  const n = pick([20, 30, 50]);
  return q('Backtest traps', 1200, `A "buy the dip" test from ${yr} to now only uses the coins in **today's** top ${n}. Results look great. What is wrong?`,
    'It skips coins that crashed and dropped out, so results look too good',
    ['Nothing, top coins are the safest test', 'It should use fewer coins', `${yr} is too recent to test`],
    `Picking coins by **today's** rank means you only test winners. Coins that collapsed after ${yr} are missing. That is **survivorship bias**. Use the list as it was at each date.`);
}

/** Many tries on the same data: is the best one real? */
function multipleTests(): Puzzle {
  const n = pick([50, 100, 200, 500, 1000]);
  const best = between(30, 120);
  return q('Robust or lucky?', 1250, `You tried ${n} strategy variations on the same 2 years of data. The best one made +${best}%/yr. What is the honest next step?`,
    'Treat it as luck until it works on data none of the tries saw', [`Trade it, +${best}% is proof`, 'Try even more variations on the same data', 'Average all of them and trade that'],
    `With ${n} tries, a few will look great **by chance alone**. The best-of-${n} result is not evidence. Test the winner on fresh, unseen data.`);
}

/** Return alone vs return with drawdown. */
function compareRisk(): Puzzle {
  const ra = between(30, 80), da = between(40, 70);
  const rb = Math.max(8, Math.round(ra * between(30, 55) / 100)), db = between(6, 15);
  const better = rb / db > ra / da;
  return q('Robust or lucky?', 1200, 'Two strategies, same coins and period. Which is better for a small account that cannot take big swings?',
    better ? 'B: less return, but far smaller drops' : 'A: higher return for its drop size',
    [better ? 'A: it made the most money' : 'B: less return, but far smaller drops', 'They are the same', 'Neither can be compared'],
    better
      ? `A makes ${ra}% but falls ${da}% at worst (${(ra / da).toFixed(1)}× its drop). B makes ${rb}% with only a ${db}% drop (${(rb / db).toFixed(1)}×). Most people quit A during a ${da}% fall. **Return per unit of drawdown** matters.`
      : `A returns ${(ra / da).toFixed(1)}× its worst drop, B only ${(rb / db).toFixed(1)}×. Here A is better per unit of risk.`,
    [{ kind: 'table', rows: [['A: return / max drop', `+${ra}%/yr / −${da}%`], ['B: return / max drop', `+${rb}%/yr / −${db}%`]] }]);
}

/** Zero-fee backtest with many small trades. */
function zeroFeeTest(): Puzzle {
  const tpd = pick([5, 10, 20, 40]);
  const avg = pick([0.08, 0.12, 0.15, 0.2, 0.3]);
  const fee = pick([0.1, 0.25]);
  const net = avg - 2 * fee;
  return q('Backtest traps', 1150, `A backtest with **no fees** makes ${tpd} trades a day and averages +${avg}% per trade. Your exchange charges ${fee}% per side. Is it still profitable?`,
    net > 0 ? `Yes, barely: about +${net.toFixed(2)}% per trade` : `No: about ${net.toFixed(2)}% per trade after fees`,
    [net > 0 ? `No: about ${(-Math.abs(net) - 0.05).toFixed(2)}% per trade after fees` : `Yes: +${avg}% per trade`, 'Fees do not matter for small trades', 'Only if it trades more often'],
    `Each trade pays ${fee}% twice: ${avg}% − ${(2 * fee).toFixed(2)}% = **${net.toFixed(2)}%**. ${net > 0 ? 'Any slippage could flip it negative.' : `Over ${tpd} trades a day, that loss compounds fast.`}`);
}

/** Which of these backtests uses future information? */
function lookaheadPick(): Puzzle {
  const bad = pick([
    'Buys at the open when that same day closes green',
    "Uses the whole year's average price to decide entries in January",
    'Sets the stop at the day’s low, known only after the day ends',
    'Picks coins using next month’s trading volume',
  ]);
  const fine = ['Buys after a candle closes above its 20 EMA', 'Uses the last 50 closes for the average', 'Enters on the next candle’s open after a signal', 'Includes 0.25% fees each side', 'Waits for the 4h candle to close'];
  return q('Backtest traps', 1300, 'Three of these rules are honest. Which one secretly uses information from the future?', bad, fine.sort(() => r() - 0.5).slice(0, 3),
    `"${bad}" needs data you could not have had at the moment of the trade. That is **lookahead bias**, and it makes backtests look far better than reality.`);
}

/* ---------------- Unit 5: plan your trades ---------------- */

function planCheck(): Puzzle {
  const acct = pick([500, 1000, 2000, 5000]);
  const issues = [
    { bad: 'There is no stop-loss', why: 'Without a stop, one bad move can take far more than 2%. **Every trade needs a stop.**' },
    { bad: `It risks ${pick([8, 10, 15, 25])}% of the account`, why: 'Risking more than 1 to 2% per trade means a normal losing streak can wipe out most of the account.' },
    { bad: 'The target is smaller than the fees', why: 'If the target is under the round-trip fees, even a "win" loses money.' },
    { bad: 'The stop is moved further away when price gets close', why: 'Widening a stop mid-trade turns a small planned loss into a big unplanned one.' },
  ];
  const k = pick(issues);
  const goods = ['It names the entry price', 'It has a target', 'It sets the size before entering', 'It is written down before the trade'];
  return q('Trade plans', 1100, `A trader with ${usd0(acct)} writes a plan. Which part breaks the rules?`, k.bad, goods.sort(() => r() - 0.5).slice(0, 3), k.why);
}

function avgEntry(): Puzzle {
  const c = coin();
  const a = priceOf(c);
  const b = Math.round(a * (1 - between(3, 12) / 100) / c.step) * c.step;
  const usdEach = pick([200, 500, 1000]);
  const qa = usdEach / a, qb = usdEach / b;
  const avg = (2 * usdEach) / (qa + qb);
  return q('Planning', 1150, `You buy ${usd0(usdEach)} of ${c.s} at ${usd(a)}, then another ${usd0(usdEach)} at ${usd(b)}. What is your average entry price?`, usd(avg), [usd((a + b) / 2 + (a - b) / 4), usd(a), usd(b)],
    `Average = total dollars ÷ total coins = ${usd0(2 * usdEach)} ÷ ${(qa + qb).toPrecision(4)} = **${usd(avg)}**. Equal dollars buy more coins at the lower price, so the average sits a bit below the midpoint.`);
}

/* ---------------- Unit 6: trends and averages ---------------- */

function emaCross(): Puzzle {
  const s = pick(SEGS).c.slice(0, 70);
  const e20 = ema(s, 20), e50 = ema(s, 50);
  const up = e20[e20.length - 1] > e50[e50.length - 1];
  return q('Moving averages', 1000, 'On this real BTC chart, is the fast average (EMA 20) above or below the slow one (EMA 50) at the end?', up ? 'Above: short-term trend is up' : 'Below: short-term trend is down',
    [up ? 'Below: short-term trend is down' : 'Above: short-term trend is up', 'They are the same line', 'Averages only work on daily charts'],
    `At the last candle the EMA 20 is **${up ? 'above' : 'below'}** the EMA 50. Traders use this as a trend filter, not a buy button.`,
    [{ kind: 'candles', c: s, ema: [20, 50], caption: 'BTC 15m · EMA 20 and EMA 50' }]);
}

/* ---------------- Unit 7: indicators, no hype ---------------- */

function slippage(): Puzzle {
  const c = coin();
  const ask = priceOf(c);
  const levels = [ask, ask * 1.001, ask * 1.003].map((x) => Math.round(x * 100) / 100);
  const usdEach = pick([1000, 2000, 3000]);
  const avg = 3 / levels.reduce((sum, p) => sum + 1 / p, 0);
  const slip = (avg / ask - 1) * 100;
  return q('Liquidity', 1250, `You market-buy ${usd0(usdEach * 3)} of ${c.s}. The book has ${usd0(usdEach)} for sale at each of ${levels.map((x) => usd(x)).join(', ')}. About what is your average fill?`, usd(avg),
    [usd(levels[0]), usd(levels[2]), usd(levels[0] * 0.999)],
    `A big market order eats through levels. Average ≈ **${usd(avg)}**, about ${pct(slip, 3)} worse than the best ask. That gap is **slippage**.`);
}

/* ---------------- Unit 8: survive the streaks ---------------- */

function lossStreak(): Puzzle {
  const wr = pick([40, 45, 50, 55, 60]);
  const n = pick([3, 4, 5, 6]);
  const p = Math.pow(1 - wr / 100, n) * 100;
  return q('Losing streaks', 1150, `A strategy wins ${wr}% of trades. What are the odds that the next ${n} trades are all losses?`, pct(p, 1), [pct(p * 3, 1), pct(100 - wr, 1), pct(p / 4, 1)],
    `Each loss is ${100 - wr}%, so ${n} in a row is (${(1 - wr / 100).toFixed(2)})^${n} = **${pct(p, 1)}**. Over hundreds of trades, streaks like this are guaranteed to show up.`);
}

function riskOfStreak(): Puzzle {
  const risk = pick([1, 2, 5, 10]);
  const n = pick([5, 8, 10]);
  const left = Math.pow(1 - risk / 100, n) * 100;
  return q('Losing streaks', 1200, `You risk ${risk}% of your account per trade and lose ${n} in a row. About how much of the account is left?`, pct(left, 0), [pct(100 - risk * n * 1.5, 0), pct(100 - risk, 0), pct(left / 2, 0)],
    `Each loss takes ${risk}% of what is left: (1 − ${risk / 100})^${n} ≈ **${pct(left, 0)}**. ${risk <= 2 ? 'Small risk means a streak only dents you.' : 'Big risk turns a normal streak into a disaster.'}`);
}

function expectancy(): Puzzle {
  const wr = pick([35, 40, 45, 50, 55, 60]);
  const win = pick([1, 1.5, 2, 3]);
  const exp = (wr / 100) * win - (1 - wr / 100) * 1;
  const f = (x: number) => (x >= 0 ? '+' : '') + x.toFixed(2) + 'R';
  return q('Expectancy', 1250, `You win ${wr}% of trades. Wins average +${win}R and losses −1R. What do you make per trade on average (before fees)?`, f(exp), [f(-exp - 0.25), f(win * wr / 100), f(exp + 0.5), f(exp - 0.5)],
    `${wr}% × ${win}R − ${100 - wr}% × 1R = **${f(exp)}** per trade. ${exp > 0 ? 'Positive, so the system can work if fees stay small.' : 'Negative: this loses over time no matter how it feels.'}`);
}

export const BANK: Record<string, (() => Puzzle)[]> = {
  u1: [candleRead, candleRead, tfMath, longShort, pctMove, genChart('green'), genChart('red'), genChart('support'), genChart('resistance')],
  u2: [stopDistance, riskReward, lossAtStop, drawdown, genSizing, genChart('stop'), genChart('target')],
  u3: [roundTripFee, netAfterFees, breakEvenWR, spreadCost, genEV],
  u4: [sampleSize, oosCheck, genOverfit, paramSpike, survivorship, multipleTests, compareRisk, zeroFeeTest, lookaheadPick],
  u5: [planCheck, avgEntry, riskReward, genTrend, genChart('trade')],
  u6: [emaCross, genTrend, pctMove, genChart('support')],
  u7: [slippage, spreadCost, sampleSize, netAfterFees],
  u8: [lossStreak, riskOfStreak, expectancy, drawdown],
};
/** Everything unlocked up to a unit number, for mixed review. */
export function bankUpTo(n: number) {
  return Object.entries(BANK).filter(([k]) => Number(k.slice(1)) <= n).flatMap(([, v]) => v);
}

export const U4_NEW = [paramSpike, survivorship, multipleTests, compareRisk, zeroFeeTest, lookaheadPick, sampleSize, oosCheck];
