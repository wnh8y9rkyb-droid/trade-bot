import { Puzzle, mc, genSizing, genEV, genOverfit, genBug, genReplay, genTrend, stopQ, SEGS } from './puzzles';

export type Lesson = { id: string; title: string; make: (() => Puzzle)[] };
export type Unit = { id: string; n: number; title: string; sub: string; color: string; dark: string; lessons: Lesson[] };

const realCandle = () => {
  const s = SEGS[3].c;
  return s.find((x) => x[3] > x[0] && x[1] - x[3] > (x[3] - x[0]) * 0.6) || s[0];
};

export const UNITS: Unit[] = [
  {
    id: 'u1', n: 1, title: 'Read the chart', sub: 'Candles, timeframes, long and short', color: '#58CC02', dark: '#3F9A00',
    lessons: [
      { id: 'u1l1', title: 'What a candle tells you', make: [
        mc('A candle is green. What does that mean?', ['It closed higher than it opened', 'More people bought than sold', 'The price will go up next', 'The volume was high'], 0,
          'Green only means the close was above the open for that time period. It says nothing about what comes next.', [{ kind: 'candle', o: 100, h: 112, l: 94, c: 108 }]),
        mc('What does the top of the thin line (the wick) show?', ['The highest price in that period', 'Where it closed', 'The average price', 'The next target'], 0,
          'The top of the wick is the highest price traded during that candle; the bottom is the lowest.', [{ kind: 'candle', o: 108, h: 114, l: 92, c: 97 }]),
        mc('On a 15-minute chart, each candle is…', ['15 minutes of trading', '15 trades', '15% of the day', '15 dollars of movement'], 0,
          'Each candle sums up one period of time. On a 15m chart that is 15 minutes: open, high, low and close.'),
        () => {
          const [o, h, l, c] = realCandle();
          return mc('This real BTC candle has a long wick on top. What happened during it?', ['Price went up, then got pushed back down', 'Price only went up', 'Nobody traded', 'It will drop next'], 0,
            'Price traded up to the top of the wick, then fell back before the candle closed. A long upper wick shows where buyers ran out, for that period only. It is not a prediction.',
            [{ kind: 'candle', o, h, l, c }])();
        },
      ] },
      { id: 'u1l2', title: 'Timeframes', make: [
        mc('Which timeframe has the most random noise?', ['1 minute', '1 hour', 'Daily', 'Weekly'], 0, 'The shorter the timeframe, the more each candle is just random wiggle. That is why fast trading is so hard.'),
        mc('Crypto trades 24/7. A daily candle covers…', ['24 hours', '8 hours of market time', 'The US session only', '6.5 hours'], 0, 'Unlike stocks, crypto never closes, so a daily candle is a full 24 hours.'),
        mc('The same 3% move on a 1-hour chart vs a 1-minute chart…', ['Takes fewer candles on the 1-hour chart', 'Is bigger on the 1-hour chart', 'Is smaller on the 1-hour chart', 'Only shows on the 1-minute chart'], 0,
          'The move is the same size; the 1-hour chart just packs it into fewer, bigger candles.'),
      ] },
      { id: 'u1l3', title: 'Long and short', make: [
        mc('"Going long" BTC means…', ['You buy and profit if price rises', 'You hold it for a long time', 'You profit if price falls', 'You use a long stop'], 0, 'Long = you own it and want the price to go up. It has nothing to do with how long you hold.'),
        mc('"Going short" means…', ['You profit if price falls', 'You hold for a short time', 'You buy a small amount', 'You sell everything you own'], 0, 'Short = you profit when price drops. On most spot exchanges beginners can only go long, which is fine.'),
        mc('A market order…', ['Fills right away at the best available price', 'Waits for your exact price', 'Never pays fees', 'Only works at market open'], 0,
          'Market orders fill now, at whatever price is available, and usually pay the higher "taker" fee. Limit orders wait for your price.'),
      ] },
    ],
  },
  {
    id: 'u2', n: 2, title: 'Protect your money', sub: 'Stops and position sizing', color: '#1CB0F6', dark: '#1083BA',
    lessons: [
      { id: 'u2l1', title: 'Your first stop-loss', make: [
        stopQ,
        mc('Why use a stop-loss at all?', ['To cap how much one trade can lose', 'To make trades win more often', 'Because exchanges require it', 'To pay lower fees'], 0,
          'A stop decides your maximum loss before you enter. Without one, one bad trade can wipe out weeks of wins.'),
        mc('Price is getting close to your stop. What should you do?', ['Leave it and let the plan work', 'Move the stop further away', 'Add more to the position', 'Remove the stop'], 0,
          'Moving your stop further away is how small losses become huge ones. Decide before the trade, then stick to it.'),
        stopQ,
      ] },
      { id: 'u2l2', title: 'Risk 1 to 2%', make: [
        mc('Your account is $1,000. Risking 1% per trade means…', ['You lose at most $10 if the stop hits', 'You buy $10 of BTC', 'You make 1% per trade', 'You trade once a day'], 0,
          'Risk is what you lose if the stop hits, not how much you buy. $1,000 × 1% = $10.'),
        genSizing, genSizing,
      ] },
      { id: 'u2l3', title: 'Sizing drills', make: [genSizing, genSizing, genSizing, genSizing] },
    ],
  },
  {
    id: 'u3', n: 3, title: 'Fees and the math', sub: 'Why most fast trading loses', color: '#FF9600', dark: '#C46F00',
    lessons: [
      { id: 'u3l1', title: 'Fees eat small wins', make: [
        mc('An exchange charges 0.1% per side. What does one full trade (in and out) cost?', ['0.2%', '0.1%', '0.05%', 'Nothing if you win'], 0, 'You pay on the way in and on the way out: 0.1% + 0.1% = 0.2%, win or lose.'),
        genEV, genEV,
      ] },
      { id: 'u3l2', title: 'Break-even win rate', make: [genEV, genEV, genEV] },
      { id: 'u3l3', title: 'Why guessing fails', make: [
        mc('We tested 20 candlestick patterns on months of real BTC 15-minute data. They predicted the next move…', ['About 50/50, like a coin flip', 'About 70% of the time', 'About 90% of the time', 'Only on weekends'], 0,
          'Short-term direction is close to random. That is why this app trains decisions you control (size, stops, fees, testing) instead of guessing candles.'),
        mc('Which of these can you actually get better at?', ['Sizing each trade so a loss is small', "Knowing the next candle's color", 'Picking the exact top', 'Avoiding all losing trades'], 0,
          'You cannot control the next candle. You can always control how much you risk and whether you follow your plan.'),
        mc('A friend guessed right 5 trades in a row. That proves…', ['Nothing yet: 5 trades is a tiny sample', 'They found a real edge', 'They should go all in', 'The market is easy'], 0,
          'Flip a coin 5 times and 1 in 32 people get 5 heads. You need hundreds of trades before results mean much.'),
      ] },
    ],
  },
  {
    id: 'u4', n: 4, title: 'Test like a pro', sub: 'Overfit or real? Spot the cheat', color: '#CE82FF', dark: '#9A55D0',
    lessons: [
      { id: 'u4l1', title: 'Is this backtest real?', make: [genOverfit, genOverfit, genOverfit] },
      { id: 'u4l2', title: 'Spot the cheating code', make: [genBug, genBug, genBug] },
      { id: 'u4l3', title: 'Mixed review', make: [genOverfit, genBug, genEV, genOverfit] },
    ],
  },
  {
    id: 'u5', n: 5, title: 'Plan your trades', sub: 'Real candles, graded on the plan', color: '#FF4B4B', dark: '#C93030',
    lessons: [
      { id: 'u5l1', title: 'Trend filter drill', make: [genTrend, genTrend, genTrend] },
      { id: 'u5l2', title: 'Plan replay', make: [genReplay, genSizing] },
      { id: 'u5l3', title: 'Final exam', make: [genReplay, genOverfit, genBug, genEV, genTrend] },
    ],
  },
];

export const ALL_LESSONS = UNITS.flatMap((u) => u.lessons.map((l) => ({ ...l, unit: u })));

export const LEVEL_START: Record<string, number> = { beginner: 0, intermediate: 2, advanced: 3 }; // unit index to start at

export type GymItem = { k: keyof typeof GYM_GEN; name: string; desc: string; badge: string; tone: 'good' | 'warn' | 'info'; seg: number; ema?: boolean };
import { GEN } from './puzzles';
export const GYM_GEN = GEN;
export const GYM: GymItem[] = [
  { k: 'trend', name: 'Trend filter', desc: 'EMA 20/50 cross, only when BTC is in an uptrend.', badge: 'Held up on unseen data', tone: 'good', seg: 5, ema: true },
  { k: 'crash', name: 'Crash bounce', desc: 'Buy small coins after a sharp drop. Drills sizing on volatile coins.', badge: 'Promising, still testing', tone: 'warn', seg: 20 },
  { k: 'overfit', name: 'Is this backtest real?', desc: 'Judge strategies like a pro: trade, paper-test or reject.', badge: 'Core skill', tone: 'info', seg: 30 },
  { k: 'bug', name: 'Spot the cheating code', desc: 'Find the line that makes a backtest look better than reality.', badge: 'Advanced', tone: 'info', seg: 12 },
  { k: 'replay', name: 'Plan replay', desc: 'Set direction, risk, stop and target on real BTC candles, then watch.', badge: 'Graded on the plan', tone: 'info', seg: 8 },
];
