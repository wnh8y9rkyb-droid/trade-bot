// Units 6 to 8: trends, indicators without the hype, and surviving losing streaks. Crypto spot only.
import { Candle, MC, SEGS, ema, genChart, genEV, genSizing, genTrend, mc } from './puzzles';
import type { Tip, Unit } from './course';

const rnd = () => Math.random();
const pickOne = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];

/** Pick a real BTC segment that moved clearly up or down over 60 candles. */
function trendSeg(dir: 'up' | 'down'): Candle[] {
  const scored = SEGS.map((s) => {
    const c = s.c.slice(0, 60);
    return { c, m: c[59][3] / c[0][0] - 1 };
  }).sort((a, b) => (dir === 'up' ? b.m - a.m : a.m - b.m));
  return pickOne(scored.slice(0, 6)).c;
}
function flatSeg(): Candle[] {
  const scored = SEGS.map((s) => {
    const c = s.c.slice(0, 60);
    return { c, m: Math.abs(c[59][3] / c[0][0] - 1) };
  }).sort((a, b) => a.m - b.m);
  return pickOne(scored.slice(0, 6)).c;
}
const shuffled = (opts: string[], ans: number) => {
  const order = opts.map((_, i) => i).sort(() => rnd() - 0.5);
  return { opts: order.map((i) => opts[i]), ans: order.indexOf(ans) };
};

/** Which way is this real chart trending? */
function genTrendRead(): MC {
  const kind = pickOne(['up', 'down', 'flat'] as const);
  const c = kind === 'flat' ? flatSeg() : trendSeg(kind);
  const o = shuffled(['Uptrend: higher highs and higher lows', 'Downtrend: lower highs and lower lows', 'Sideways: no clear direction'], kind === 'up' ? 0 : kind === 'down' ? 1 : 2);
  return {
    kind: 'mc', type: 'Trends', rating: 900,
    q: 'Look at this real BTC chart. What is the trend?',
    visuals: [{ kind: 'candles', c, caption: 'BTC 15m · real past chart' }],
    ...o,
    why:
      kind === 'up'
        ? 'Each swing high is above the last one and each dip stops higher. That is an **uptrend**.'
        : kind === 'down'
        ? 'Each bounce fails lower and each low breaks the last one. That is a **downtrend**.'
        : 'Price keeps going back and forth in a range. Highs and lows are not stepping in one direction, so it is **sideways**.',
  };
}

/** Is price above or below its moving average? */
function genEmaRead(): MC {
  const c = pickOne([trendSeg('up'), trendSeg('down')]);
  const e = ema(c, 20);
  const last = c[c.length - 1][3];
  const above = last > e[e.length - 1];
  const o = shuffled(['Above its EMA 20', 'Below its EMA 20', 'Exactly on it'], above ? 0 : 1);
  return {
    kind: 'mc', type: 'Moving averages', rating: 950,
    q: 'Where is the last price compared with the blue line (EMA 20)?',
    visuals: [{ kind: 'candles', c, ema: [20], caption: 'Blue line = EMA 20, the average of recent closes' }],
    ...o,
    why: above
      ? 'The last candle closed **above** the blue line. Price above a rising average is one simple sign of an uptrend.'
      : 'The last candle closed **below** the blue line. Price below a falling average is one simple sign of a downtrend.',
  };
}

/** RSI on a real chart. */
function rsi(c: Candle[], p = 14) {
  let g = 0, l = 0;
  for (let i = c.length - p; i < c.length; i++) {
    const d = c[i][3] - c[i - 1][3];
    if (d > 0) g += d;
    else l -= d;
  }
  if (l === 0) return 100;
  const rs = g / l;
  return 100 - 100 / (1 + rs);
}
function genRsiRead(): MC {
  const c = pickOne([trendSeg('up'), trendSeg('down'), flatSeg()]);
  const v = Math.round(rsi(c));
  const zone = v >= 70 ? 0 : v <= 30 ? 1 : 2;
  const o = shuffled(['Above 70 ("overbought" zone)', 'Below 30 ("oversold" zone)', 'In the middle, between 30 and 70'], zone);
  return {
    kind: 'mc', type: 'RSI', rating: 1000,
    q: `The RSI (14) on this chart reads **${v}**. Which zone is that?`,
    visuals: [{ kind: 'candles', c: c.slice(-40), caption: 'BTC 15m · RSI measures how strong recent up moves were vs down moves' }],
    ...o,
    why: `RSI ${v} is ${zone === 0 ? 'above 70' : zone === 1 ? 'below 30' : 'between 30 and 70'}. Remember: "overbought" does not mean price must fall. In strong trends RSI can stay high for a long time.`,
  };
}

/** Longest losing streak you should expect. */
function genStreak(): MC {
  const w = pickOne([0.4, 0.5, 0.6]);
  const n = pickOne([100, 200]);
  const exp = Math.log(n) / Math.log(1 / (1 - w));
  const k = Math.round(exp);
  const opts = [`About ${k} in a row`, `About ${Math.max(1, Math.round(k / 3))} in a row`, 'Never more than 2', `About ${k * 3} in a row`];
  const o = shuffled(opts, 0);
  return {
    kind: 'mc', type: 'Losing streaks', rating: 1050,
    q: `Your strategy wins **${w * 100}%** of trades. Over ${n} trades, about how long is the longest losing streak you should expect?`,
    ...o,
    why: `A rough rule: longest streak ≈ log(trades) ÷ log(1 ÷ loss rate) = log(${n}) ÷ log(${(1 / (1 - w)).toFixed(2)}) ≈ **${exp.toFixed(1)}**. Even good strategies lose ${k} times in a row sometimes. Plan for it before it happens.`,
  };
}

/** How much a streak costs at a given risk per trade. */
function genStreakCost(): MC {
  const r = pickOne([1, 2, 5, 10]);
  const k = pickOne([5, 7, 10]);
  const left = Math.pow(1 - r / 100, k);
  const loss = Math.round((1 - left) * 100);
  const opts = [`About ${loss}%`, `About ${Math.max(1, Math.round(loss / 3))}%`, `About ${Math.min(99, loss * 2)}%`, 'Nothing, you only lose on one trade'];
  const o = shuffled(opts, 0);
  return {
    kind: 'mc', type: 'Losing streaks', rating: 1050,
    q: `You risk **${r}%** of your account per trade and hit **${k} losses in a row**. About how much of the account is gone?`,
    ...o,
    why: `Each loss takes ${r}% of what is left: 1 − (1 − ${r / 100})^${k} ≈ **${loss}%**. ${r >= 5 ? 'That is why big risk per trade is so dangerous.' : 'Small risk per trade keeps a bad streak survivable.'}`,
  };
}

export const MORE_UNITS: Unit[] = [
  {
    id: 'u6', n: 6, title: 'Trends and averages', sub: 'Read direction, use moving averages', color: '#3DD6D0', dark: '#2AA8A3',
    lessons: [
      { id: 'u6l1', title: 'Higher highs, higher lows', make: [genTrendRead, genTrendRead,
        mc('An uptrend is best described as…', ['Higher highs and higher lows', 'Every candle green', 'Price above $100,000', 'A big green candle'], 0,
          'A trend is about the steps, not single candles. Uptrend: each high and each low is higher than the last. Red candles happen inside uptrends all the time.'),
        mc('In a clear downtrend, which trade fights the trend?', ['Buying because "it is cheap now"', 'Waiting on the sidelines', 'Selling a position you already own', 'Lowering your size'], 0,
          'Buying because price fell is called catching a falling knife. Cheap can get cheaper. Many traders simply wait until the trend turns.'),
        genTrendRead, genChart('support')] },
      { id: 'u6l2', title: 'Moving averages (EMA)', make: [
        mc('What is a moving average?', ['The average of recent closing prices, drawn as a line', 'A prediction of the next price', 'The price big traders are buying at', 'The daily high'], 0,
          'A moving average just smooths recent closes into one line. EMA gives more weight to the newest candles. It shows what happened, not what will happen.'),
        genEmaRead, genEmaRead,
        mc('Why do moving averages "lag"?', ['They are built from past prices, so they turn after price turns', 'The app updates them slowly', 'Exchanges delay them', 'They do not lag'], 0,
          'Every average is made of old prices, so it always reacts late. That is the price you pay for a smoother line.'),
        genChart('resistance')] },
      { id: 'u6l3', title: 'Trade with the trend', make: [genTrend, genTrend,
        mc('A simple trend filter says "only buy when price is above the EMA 50." What does it do?', ['Skips buys while the market is falling', 'Guarantees winning trades', 'Makes you trade more often', 'Removes the need for a stop'], 0,
          'A filter cuts down the trades you take against the trend. In our own tests a trend filter mostly helped by avoiding bad stretches, not by finding magic winners. You still need a stop.'),
        genChart('trade')] },
    ],
  },
  {
    id: 'u7', n: 7, title: 'Indicators, no hype', sub: 'RSI, liquidity and why signals lag', color: '#FF9F43', dark: '#D9822E',
    lessons: [
      { id: 'u7l1', title: 'RSI basics', make: [
        mc('RSI (Relative Strength Index) measures…', ['How strong recent up moves were compared with down moves', 'How many people own the coin', 'The chance price goes up', 'Trading volume'], 0,
          'RSI runs from 0 to 100. High means recent moves were mostly up; low means mostly down. It describes the past few candles.'),
        genRsiRead, genRsiRead,
        mc('RSI is 82 ("overbought"). What does that tell you?', ['Price rose strongly recently, nothing more', 'Price must drop now', 'You should short right away', 'The coin is a scam'], 0,
          'Overbought is a description, not a sell signal. In strong uptrends RSI can sit above 70 for days while price keeps climbing.'),
      ] },
      { id: 'u7l2', title: 'Spread, slippage, liquidity', make: [
        mc('The "spread" is…', ['The gap between the best buy price (ask) and best sell price (bid)', 'The exchange fee', 'How far your stop is', 'The daily range'], 0,
          'You buy at the ask and sell at the bid. That gap is a hidden cost on every market order, on top of fees.'),
        mc('Which usually has the smallest spread?', ['BTC/USD on a big exchange', 'A tiny new meme coin', 'Any coin at 3 AM on a small exchange', 'They are all the same'], 0,
          'More buyers and sellers (liquidity) means a tighter spread. Small coins can cost you 1% or more just to get in and out.'),
        mc('Slippage is when…', ['Your market order fills at a worse price than you saw', 'Your stop moves by itself', 'Fees are refunded', 'A limit order fills early'], 0,
          'Big orders eat through the order book and fill at worse prices. Fast markets make it worse. Try it in the Trade tab: the receipt shows your slippage.'),
        genEV] },
      { id: 'u7l3', title: 'Why signals lag', make: [
        mc('Most indicators are calculated from…', ['Past prices', 'Future prices', 'News headlines', 'Other traders’ orders'], 0,
          'RSI, moving averages and most others are math on past candles. They can help you describe the market, not see the future.'),
        mc('A video says "this indicator is 95% accurate." Your best response?', ['Ask for results on unseen data, after fees, over hundreds of trades', 'Buy their course', 'Use it with your whole account', 'Trust it because it has many views'], 0,
          'Accuracy claims without unseen-data tests, fees and sample size mean nothing. In our own tests, popular candle patterns were close to a coin flip.'),
        genTrendRead, genChart('trade')] },
    ],
  },
  {
    id: 'u8', n: 8, title: 'Survive the streaks', sub: 'Losing streaks, journaling, your plan', color: '#FF5C61', dark: '#D9444A',
    lessons: [
      { id: 'u8l1', title: 'Losing streaks happen', make: [genStreak, genStreakCost, genStreak, genStreakCost,
        mc('You hit 6 losses in a row following your plan. What is the best move?', ['Keep the same small size and check your journal', 'Double your size to win it back', 'Switch strategies right now', 'Remove your stops'], 0,
          'Streaks are normal. Doubling up after losses ("revenge trading") is how accounts blow up. Check whether you followed the plan, then keep going small.')] },
      { id: 'u8l2', title: 'Your trading journal', make: [
        mc('What is the most useful thing to write in a journal for each trade?', ['Why you entered, your stop and target, and if you followed the plan', 'Only the profit', 'How you felt about the market news', 'Nothing, the exchange keeps records'], 0,
          'The exchange records numbers. Only you can record the reason. Reasons are what you review to find mistakes that repeat.'),
        mc('Your journal shows most losses came from trades you took after a big loss. What does that point to?', ['Revenge trading: take a break after a big loss', 'Bad luck', 'The strategy is broken', 'You need more indicators'], 0,
          'A pattern in your journal is a habit, not luck. A simple rule like "stop for the day after 2 losses" can fix it.'),
        genSizing, genEV] },
      { id: 'u8l3', title: 'Write your plan', make: [
        mc('A real trading plan must include…', ['What you trade, when you enter, where your stop goes, and how much you risk', 'A price target for BTC this year', 'A list of influencers to follow', 'How rich you want to be'], 0,
          'If you cannot write the rules down, you cannot follow them or test them. Market, entry, stop, size, exit.'),
        mc('When should you change your plan?', ['After reviewing many trades, not in the middle of a trade', 'Every time you lose', 'When someone online disagrees', 'Never, under any conditions'], 0,
          'Change rules after a planned review of enough trades. Changing them mid-trade is just emotion with extra steps.'),
        genStreakCost, genTrend, genChart('trade')] },
    ],
  },
];

export const MORE_TIPS: Record<string, Tip> = {
  u6l1: { title: 'Trends are steps', points: [
    'Uptrend: each high and each low is higher than the one before.',
    'Downtrend: lower highs and lower lows.',
    'Sideways: price bounces in a range with no clear steps.',
    'Red candles inside an uptrend are normal. Judge the steps, not one candle.'] },
  u6l2: { title: 'Moving averages smooth the noise', points: [
    'A moving average is the average of recent closes, drawn as a line.',
    'EMA weights the newest candles more, so it reacts a bit faster.',
    'Price above a rising average is a simple uptrend sign.',
    'Averages lag: they always turn after price turns.'] },
  u6l3: { title: 'Filters keep you out of trouble', points: [
    'A trend filter only allows trades in the trend direction, like "buy only above EMA 50".',
    'It cuts bad trades during falling markets more than it finds big winners.',
    'A filter never replaces a stop or position sizing.'] },
  u7l1: { title: 'RSI describes, it does not predict', points: [
    'RSI runs 0 to 100 and compares recent up moves to down moves.',
    'Above 70 is called overbought, below 30 oversold.',
    'In strong trends RSI can stay "overbought" for a long time while price keeps rising.'] },
  u7l2: { title: 'Hidden costs', points: [
    'You buy at the ask and sell at the bid. The gap is the spread.',
    'Slippage is filling at a worse price than you saw, worse for big orders and fast markets.',
    'Big coins on big exchanges have the smallest spreads. Small coins can cost 1% or more.'] },
  u7l3: { title: 'Every indicator looks backward', points: [
    'Indicators are math on past prices.',
    'Ignore accuracy claims without unseen-data tests, fees and hundreds of trades.',
    'Use indicators to describe the market and build rules you can test.'] },
  u8l1: { title: 'Plan for the bad run', points: [
    'Even a 50% win rate strategy will lose 6 or 7 times in a row over 100 trades.',
    'At 1% risk, 7 losses cost about 7%. At 10% risk, about 52%.',
    'Never double your size to win losses back.'] },
  u8l2: { title: 'The journal finds your habits', points: [
    'Write the reason, stop, target and whether you followed the plan.',
    'Review weekly. Look for the same mistake twice.',
    'Turn each repeated mistake into a written rule.'] },
  u8l3: { title: 'If it is not written, it is not a plan', points: [
    'Write: market, entry rule, stop rule, risk per trade, exit rule.',
    'Test it in practice first, on many trades.',
    'Only change the plan during a planned review, never mid-trade.'] },
};
