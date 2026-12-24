import { MORE_UNITS, MORE_TIPS } from './course2';
import { Puzzle, mc, genSizing, genEV, genOverfit, genBug, genReplay, genTrend, stopQ, SEGS, genChart } from './puzzles';

export type LCard = {
  kicker: string;
  title: string;
  body: string;
  /** Two boxes side by side: [label, big number, small line] */
  vs?: { bad: [string, string, string]; good: [string, string, string] };
  /** Worked math rows: [label, value] */
  math?: [string, string][];
  after?: string;
  /** A big labeled candle (Open/High/Low/Close) */
  candle?: { o: number; h: number; l: number; c: number };
  /** A real chart with labeled price lines */
  chart?: { c: [number, number, number, number][]; marks?: { price: number; color: string; label: string }[] };
  /** "Try it" example: the learner answers, then sees the solution step by step */
  try?: { q: string; opts: string[]; right: number; steps: string[] };
};
export type Tip = { title: string; points: string[]; cards?: LCard[] };
export type Lesson = { id: string; title: string; make: (() => Puzzle)[]; tip?: Tip };
export type Unit = { id: string; n: number; title: string; sub: string; color: string; dark: string; lessons: Lesson[] };

const realCandle = () => {
  const s = SEGS[3].c;
  return s.find((x) => x[3] > x[0] && x[1] - x[3] > (x[3] - x[0]) * 0.6) || s[0];
};

export const UNITS: Unit[] = [
  {
    id: 'u1', n: 1, title: 'Read the chart', sub: 'Candles, timeframes, long and short', color: '#7C83FF', dark: '#5B61E6',
    lessons: [
      { id: 'u1l0', title: 'Why most traders lose', make: [
        mc('**$2,000** account, risk **1%**. ETH is at **$3,600**, your stop is **$3,500**. What position size?', ['0.2 ETH ($720)', '0.5 ETH ($1,800)', '2 ETH ($7,200)', '0.02 ETH ($72)'], 0,
          'Risk = $2,000 × 1% = **$20**. Stop distance = $3,600 − $3,500 = **$100** per ETH. Size = $20 ÷ $100 = **0.2 ETH**. If the stop hits you lose $20, exactly 1%.'),
        mc('Maya is up 40% this week risking **10% per trade**. What is the honest take?', ['She is one normal losing streak from losing most of her account', 'She found an edge and should size up', '10% is fine if her win rate is high', 'She should remove stops so she stops getting stopped out'], 0,
          'One hot week proves nothing. At 10% risk, **7 losses in a row** takes her account down about **52%**, and streaks like that happen to every trader.'),
        mc('BTC is choppy, so you want a **wider stop**. To keep your risk at 1%, you should…', ['Make the position smaller', 'Keep the same size', 'Make the position bigger', 'Skip the stop this time'], 0,
          'A wider stop means you lose more per coin if it hits. To keep the same dollar risk the position must shrink. **Size = risk ÷ stop distance.**'),
        mc('Which habit loses traders the most money?', ['Betting too big on each trade', 'Using the wrong chart colors', 'Trading on weekends', 'Using limit orders'], 0,
          'Studies of real day traders find the big killers are **oversized bets**, no stops, trading too often and fees. Chart reading matters less than survival.'),
      ] },
      { id: 'u1l1', title: 'What a candle tells you', make: [genChart('green'), genChart('red'), 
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
      { id: 'u1l2', title: 'Timeframes', make: [genChart('support'), 
        mc('Which timeframe has the most random noise?', ['1 minute', '1 hour', 'Daily', 'Weekly'], 0, 'The shorter the timeframe, the more each candle is just random wiggle. That is why fast trading is so hard.'),
        mc('Crypto trades 24/7. A daily candle covers…', ['24 hours', '8 hours of market time', 'The US session only', '6.5 hours'], 0, 'Unlike stocks, crypto never closes, so a daily candle is a full 24 hours.'),
        mc('The same 3% move on a 1-hour chart vs a 1-minute chart…', ['Takes fewer candles on the 1-hour chart', 'Is bigger on the 1-hour chart', 'Is smaller on the 1-hour chart', 'Only shows on the 1-minute chart'], 0,
          'The move is the same size; the 1-hour chart just packs it into fewer, bigger candles.'),
        mc('You see a scary red candle on the 1-minute chart. What should you check first?', ['The bigger timeframe, to see if it even matters', 'Sell everything right away', 'Buy because it is cheap now', 'Nothing, red always means down'], 0,
          'Zoom out. A big candle on the 1-minute chart is often a tiny wiggle on the 1-hour chart. Decide which timeframe your plan lives on and judge moves on that one.'),
      ] },
      { id: 'u1l3', title: 'Long and short', make: [genChart('resistance'), 
        mc('"Going long" BTC means…', ['You buy and profit if price rises', 'You hold it for a long time', 'You profit if price falls', 'You use a long stop'], 0, 'Long = you own it and want the price to go up. It has nothing to do with how long you hold.'),
        mc('"Going short" means…', ['You profit if price falls', 'You hold for a short time', 'You buy a small amount', 'You sell everything you own'], 0, 'Short = you profit when price drops. On most spot exchanges beginners can only go long, which is fine.'),
        mc('A market order…', ['Fills right away at the best available price', 'Waits for your exact price', 'Never pays fees', 'Only works at market open'], 0,
          'Market orders fill now, at whatever price is available, and usually pay the higher "taker" fee. Limit orders wait for your price.'),
        mc('You place a limit buy for BTC at $90,000 while it trades at $92,000. What happens?', ['It waits and only fills if price drops to $90,000', 'It fills now at $92,000', 'It fills now at $90,000', 'The exchange rejects it'], 0,
          'A limit order only fills at your price or better. If price never comes down, it never fills, and that is fine: you missed a trade, not money.'),
      ] },
    ],
  },
  {
    id: 'u2', n: 2, title: 'Protect your money', sub: 'Stops and position sizing', color: '#4CC9F0', dark: '#2A9CC2',
    lessons: [
      { id: 'u2l1', title: 'Your first stop-loss', make: [genChart('stop'), 
        stopQ,
        mc('Why use a stop-loss at all?', ['To cap how much one trade can lose', 'To make trades win more often', 'Because exchanges require it', 'To pay lower fees'], 0,
          'A stop decides your maximum loss before you enter. Without one, one bad trade can wipe out weeks of wins.'),
        mc('Price is getting close to your stop. What should you do?', ['Leave it and let the plan work', 'Move the stop further away', 'Add more to the position', 'Remove the stop'], 0,
          'Moving your stop further away is how small losses become huge ones. Decide before the trade, then stick to it.'),
        stopQ,
      ] },
      { id: 'u2l2', title: 'Risk 1 to 2%', make: [genChart('target'), 
        mc('Your account is $1,000. Risking 1% per trade means…', ['You lose at most $10 if the stop hits', 'You buy $10 of BTC', 'You make 1% per trade', 'You trade once a day'], 0,
          'Risk is what you lose if the stop hits, not how much you buy. $1,000 × 1% = $10.'),
        genSizing, genSizing,
      ] },
      { id: 'u2l3', title: 'Sizing drills', make: [genSizing, genSizing, genSizing, genSizing, genSizing, genChart('trade')] },
    ],
  },
  {
    id: 'u3', n: 3, title: 'Fees and the math', sub: 'Why most fast trading loses', color: '#F2C14E', dark: '#C99A2E',
    lessons: [
      { id: 'u3l1', title: 'Fees eat small wins', make: [
        mc('An exchange charges 0.1% per side. What does one full trade (in and out) cost?', ['0.2%', '0.1%', '0.05%', 'Nothing if you win'], 0, 'You pay on the way in and on the way out: 0.1% + 0.1% = 0.2%, win or lose.'),
        genEV, genEV,
       genChart('trade')] },
      { id: 'u3l2', title: 'Break-even win rate', make: [genEV, genEV, genEV, genEV] },
      { id: 'u3l3', title: 'Why guessing fails', make: [
        mc('We tested 20 candlestick patterns on months of real BTC 15-minute data. They predicted the next move…', ['About 50/50, like a coin flip', 'About 70% of the time', 'About 90% of the time', 'Only on weekends'], 0,
          'Short-term direction is close to random. That is why this app trains decisions you control (size, stops, fees, testing) instead of guessing candles.'),
        mc('Which of these can you actually get better at?', ['Sizing each trade so a loss is small', "Knowing the next candle's color", 'Picking the exact top', 'Avoiding all losing trades'], 0,
          'You cannot control the next candle. You can always control how much you risk and whether you follow your plan.'),
        mc('A friend guessed right 5 trades in a row. That proves…', ['Nothing yet: 5 trades is a tiny sample', 'They found a real edge', 'They should go all in', 'The market is easy'], 0,
          'Flip a coin 5 times and 1 in 32 people get 5 heads. You need hundreds of trades before results mean much.'),
        mc('A signal group says their calls win 80% of the time. What do you need to know before believing it?', ['How big the losses are vs the wins, after fees, over many trades', 'How many members the group has', 'If the leader drives a nice car', 'Nothing, 80% is great'], 0,
          'Win rate alone means nothing. Win 80% of the time for +1% and lose 20% for −6%, and you lose money. Always ask for average win, average loss, fees and sample size.'),
       genChart('trade')] },
    ],
  },
  {
    id: 'u4', n: 4, title: 'Test like a pro', sub: 'Overfit or real? Spot the cheat', color: '#B48CFF', dark: '#8A63D9',
    lessons: [
      { id: 'u4l1', title: 'Is this backtest real?', make: [genOverfit, genOverfit, genOverfit, genOverfit] },
      { id: 'u4l2', title: 'Spot the cheating code', make: [genBug, genBug, genBug, genBug] },
      { id: 'u4l3', title: 'Robust or lucky?', make: [U4_NEW[0], U4_NEW[2], U4_NEW[3], U4_NEW[0], U4_NEW[6]] },
      { id: 'u4l4', title: 'Backtest traps', make: [U4_NEW[1], U4_NEW[5], U4_NEW[4], U4_NEW[7], genBug] },
      { id: 'u4l5', title: 'Mixed review', make: [genOverfit, genBug, genEV, U4_NEW[0], U4_NEW[5], genChart('trade')] },
    ],
  },
  {
    id: 'u5', n: 5, title: 'Plan your trades', sub: 'Real candles, graded on the plan', color: '#2FD98A', dark: '#1FAF6E',
    lessons: [
      { id: 'u5l1', title: 'Trend filter drill', make: [genTrend, genTrend, genTrend, genTrend, genChart('trade')] },
      { id: 'u5l2', title: 'Plan replay', make: [genReplay, genSizing, genReplay, genChart('trade')] },
      { id: 'u5l3', title: 'Final exam', make: [genReplay, genOverfit, genBug, genEV, genTrend, genChart('trade')] },
    ],
  },
];

export const TIPS: Record<string, Tip> = {
  u1l0: { title: 'Risk per trade decides if you survive', points: [], cards: [
    { kicker: 'Why this matters', title: '97% of day traders who kept going lost money.',
      body: 'A study followed everyone in Brazil who day traded futures for 300+ days. **97% lost money.** Only 0.4% earned more than a bank teller.\n\nThey didn\'t lose because they read charts badly. They lost because of **a few habits you can learn to avoid**. This lesson is the biggest one.' },
    { kicker: 'The idea', title: 'Your risk per trade decides if you survive.',
      body: '**Risk per trade** = how much of your account you lose if the trade hits your stop.\n\nEven great traders lose 5 to 10 trades in a row sometimes. Your job is to still be in the game after that streak.' },
    { kicker: 'See it', title: 'Same trader, same 10 losses in a row.', body: '',
      vs: { bad: ['Risking 10%', '−65%', '$1,000 → $349'], good: ['Risking 1%', '−10%', '$1,000 → $904'] },
      after: 'After −65% you need **+186%** just to get back to even. After −10% you need **+11%**.' },
    { kicker: 'Worked example', title: 'Size a trade from your stop.',
      body: 'Account $1,000. You\'ll risk 1%. BTC is at $97,000 and your stop is $96,000.',
      math: [['Risk in dollars', '$1,000 × 1% = $10'], ['Stop distance', '$97,000 − $96,000 = $1,000'], ['Position size', '$10 ÷ $1,000 = 0.01 BTC'], ['Position value', '0.01 × $97,000 = $970']],
      after: 'You buy $970 of BTC but only risk $10. **The stop sets the size, not your gut.**' },
    { kicker: 'Your turn', title: 'Now you size one.', body: 'Same steps as before: risk in dollars, then stop distance, then divide.',
      try: { q: 'Account **$500**, risk **2%**. SOL is at **$150**, stop at **$145**. How much SOL do you buy?', opts: ['2 SOL ($300)', '10 SOL ($1,500)', '0.2 SOL ($30)', '3.3 SOL ($500)'], right: 0,
        steps: ['Risk in dollars: $500 × 2% = **$10**.', 'Stop distance: $150 − $145 = **$5** per SOL.', 'Size: $10 ÷ $5 = **2 SOL**, worth $300.', 'If SOL drops to $145 you lose 2 × $5 = **$10**. Exactly 2%. Done.'] } },
    { kicker: 'Common mistake', title: '"I\'ll just buy $500 and see."',
      body: 'Picking a dollar amount first, then a stop (or no stop), makes your risk random. One trade risks 2%, the next 15%.\n\nPros go in this order:\n**1.** Where am I wrong? That\'s the stop.\n**2.** How much will I lose there? 1 to 2%.\n**3.** Size = risk ÷ stop distance.' },
  ] },
  u1l1: { title: 'A candle is a summary', points: [
    'Each candle shows four prices for one period: open, high, low and close.',
    'Green means it closed above where it opened. Red means it closed below.',
    'The thin lines (wicks) show the highest and lowest prices traded.',
    'A candle describes the past. On its own it does not predict the next one.'] },
  u1l2: { title: 'Pick your timeframe', points: [
    'The same market looks different on 1-minute, 1-hour and daily charts.',
    'Shorter timeframes are mostly random noise, and fees hit harder because moves are smaller.',
    'Crypto trades 24/7, so a daily candle is a full 24 hours.',
    'Decide which timeframe your plan uses before you trade, and judge moves on that one.'] },
  u1l3: { title: 'Long, short and order types', points: [
    'Long: you buy and profit if price goes up.',
    'Short: you profit if price goes down. Most beginners only need long.',
    'Market order: fills now at the best available price, usually with the higher fee.',
    'Limit order: waits for your price. It may never fill, which costs you nothing.'] },
  u2l1: { title: 'Decide your exit before you enter', points: [
    'A stop-loss is the price where you admit the idea was wrong and get out.',
    'Put it where normal wiggles will not reach it, like just below a recent low.',
    'Too tight and random noise stops you out. Too wide and you must trade tiny.',
    'Never move a stop further away once you are in a trade.'] },
  u2l2: { title: 'The 1 to 2% rule', points: [
    'Risk is what you lose if the stop hits, not how much you buy.',
    'Most pros risk 1 to 2% of the account per trade, so a losing streak is survivable.',
    'Position size = (account × risk %) ÷ stop distance %.',
    'Example: $1,000 × 1% = $10 risk. With a 2% stop, buy $500 of BTC.'] },
  u2l3: { title: 'Sizing until it is automatic', points: [
    'Same formula every time: risk dollars ÷ stop distance.',
    'A wider stop means a smaller position. A tighter stop means a bigger one.',
    'If the answer is bigger than your account, you need leverage. Lower your risk or skip.'] },
  u3l1: { title: 'Fees come out of every trade', points: [
    'Exchanges charge a fee when you buy and again when you sell.',
    'At 0.1% per side, every round trip costs 0.2%, win or lose.',
    'If your average win is small, fees can eat the whole edge.'] },
  u3l2: { title: 'Break-even win rate', points: [
    'Win rate alone tells you nothing. Size of wins vs losses matters just as much.',
    'Break-even win rate = average loss ÷ (average win + average loss), with fees added to the loss and removed from the win.',
    'Expected value per trade = win% × avg win − loss% × avg loss, after fees. Positive is the goal.'] },
  u3l3: { title: 'Control what you can', points: [
    'We tested 20 popular candlestick patterns on months of real BTC data: about 50/50.',
    'Short-term direction is close to random, so guessing it is not a skill you can train.',
    'Sizing, stops, fees and honest testing are skills you can train. That is what this app drills.'] },
  u4l1: { title: 'Most backtests lie a little', points: [
    'Try enough ideas and one will look amazing by pure luck. That is overfitting.',
    'The real test is data the strategy never saw while it was being built.',
    'Few settings, hundreds of trades, fees included, and similar results on unseen data: that earns a paper test.',
    'Only a live paper run that matches the backtest earns small real money.'] },
  u4l2: { title: 'Common backtest cheats', points: [
    'Lookahead: using a price you could not have known yet at trade time.',
    'No fees or slippage: real fills are always a bit worse.',
    'Survivorship: testing only on coins that still exist today.',
    'Reporting the best of many tries on the same data used to pick it.'] },
  u4l3: { title: 'Robust or lucky?', points: [
    'A real edge works across nearby settings. A lone spike at one number is usually luck.',
    'Try 100 ideas on the same data and the best one will look great by chance.',
    'Judge return next to the worst drop. A huge drawdown is one most people quit during.'] },
  u4l4: { title: 'Backtest traps', points: [
    'Survivorship: only testing coins that still exist or rank high today.',
    'Lookahead: any rule that needs a price you could not know yet.',
    'Zero fees: many small trades can flip from profit to loss once fees are in.'] },
  u4l5: { title: 'Put it together', points: [
    'Mixed questions from fees, testing and code. Take your time: you are graded on getting it right, not speed.'] },
  u5l1: { title: 'Rules, not feelings', points: [
    'A strategy is a checklist. Every rule must pass before you enter.',
    'Trend filter: EMA 20 above EMA 50, BTC above its 200 EMA, and fees small next to the target.',
    'Skipping a trade that fails a rule is a win for your process.'] },
  u5l2: { title: 'Plan, then watch', points: [
    'Pick direction, risk, stop and target before you see what happens.',
    'Good plans: risk 1 to 2%, stop outside normal noise, target at least 1.5× the risk, little or no leverage.',
    'You are graded on the plan. A good plan can lose and a bad plan can win; over hundreds of trades, the plan wins.'] },
  u5l3: { title: 'Final exam', points: [
    'Everything from the course in one session. Pass it and you have the core skills most new traders skip.'] },
};
UNITS.push(...MORE_UNITS);
Object.assign(TIPS, MORE_TIPS);
UNITS.forEach((u) => u.lessons.forEach((l) => (l.tip = TIPS[l.id])));

export const ALL_LESSONS = UNITS.flatMap((u) => u.lessons.map((l) => ({ ...l, unit: u })));

export const LEVEL_START: Record<string, number> = { beginner: 0, intermediate: 2, advanced: 3 }; // unit index to start at

export type GymItem = { k: keyof typeof GYM_GEN; name: string; desc: string; badge: string; tone: 'good' | 'warn' | 'info'; seg: number; ema?: boolean };
import { GEN } from './puzzles';
import { bankUpTo, U4_NEW } from './bank';
export const GYM_GEN = { ...GEN, mixed: () => { const b = bankUpTo(8); return b[Math.floor(Math.random() * b.length)](); } };
export const GYM: GymItem[] = [
  { k: 'mixed', name: 'Mixed review', desc: 'Fresh questions from every unit: candles, stops, fees, backtests, streaks. New numbers every time.', badge: 'Never repeats', tone: 'good', seg: 14 },
  { k: 'trend', name: 'Trend filter', desc: 'EMA 20/50 cross, only when BTC is in an uptrend.', badge: 'Held up on unseen data', tone: 'good', seg: 5, ema: true },
  { k: 'crash', name: 'Crash bounce', desc: 'Buy small coins after a sharp drop. Drills sizing on volatile coins.', badge: 'Promising, still testing', tone: 'warn', seg: 20 },
  { k: 'overfit', name: 'Is this backtest real?', desc: 'Judge strategies like a pro: trade, paper-test or reject.', badge: 'Core skill', tone: 'info', seg: 30 },
  { k: 'bug', name: 'Spot the cheating code', desc: 'Find the line that makes a backtest look better than reality.', badge: 'Advanced', tone: 'info', seg: 12 },
  { k: 'replay', name: 'Plan replay', desc: 'Set direction, risk, stop and target on real BTC candles, then watch.', badge: 'Graded on the plan', tone: 'info', seg: 8 },
];

const LESSON_SEG = SEGS[5].c.slice(20, 50);
const segLow = Math.min(...LESSON_SEG.slice(-12).map((x) => x[2]));
const segHigh = Math.max(...LESSON_SEG.slice(-12).map((x) => x[1]));
const segLast = LESSON_SEG[LESSON_SEG.length - 1][3];
const r0 = (n: number) => Math.round(n);
const STOP_CHART = { c: LESSON_SEG, marks: [{ price: segLast, color: '#9AA0AC', label: 'Entry' }, { price: segLow * 0.998, color: '#E5484D', label: 'Stop' }] };
const LEVEL_CHART = { c: LESSON_SEG, marks: [{ price: segHigh, color: '#E5484D', label: 'RES' }, { price: segLow, color: '#05B169', label: 'SUP' }] };

const MORE_CARDS: Record<string, LCard[]> = {
  u1l1: [
    { kicker: 'The idea', title: 'One candle = one slice of time.',
      body: 'Every candle answers four questions about its time period: where did price **open**, how **high** did it go, how **low** did it go, and where did it **close**?',
      candle: { o: 100, h: 112, l: 94, c: 108 },
      after: 'Close above open = **green**. Close below open = **red**. That\'s all the color means.' },
    { kicker: 'Read the wicks', title: 'Wicks show where price got rejected.',
      body: 'The thick part (the **body**) is open to close. The thin lines (**wicks**) are prices that traded but didn\'t hold.\n\nThis candle went up to 114, got pushed down, and closed at 97. Sellers won this period.',
      candle: { o: 108, h: 114, l: 92, c: 97 } },
    { kicker: 'Real chart', title: 'Here\'s a real BTC chart.',
      body: 'Each candle is 15 minutes. Read it left to right like a story: where did buyers push, where did sellers push back?',
      chart: { c: LESSON_SEG },
      after: 'A candle describes the past. **It does not predict the next one.** Pros use candles to find levels and place stops, not to guess.' },
    { kicker: 'Your turn', title: 'Read this candle.', body: '',
      candle: { o: 96, h: 115, l: 94, c: 99 },
      try: { q: 'This candle opened at 96, went up to 115 and closed at 99. What happened?', opts: ['Buyers pushed up hard, then sellers pushed it back down', 'Price went straight up', 'It will go up next', 'Nobody traded'], right: 0,
        steps: ['The **top wick** reaches 115, so price did trade that high.', 'But it **closed at 99**, way below the high. Sellers pushed it back.', 'It\'s green only because 99 is above the open of 96.', 'A long top wick shows where buyers ran out **this time**. It\'s information, not a signal.'] } },
  ],
  u1l2: [
    { kicker: 'The idea', title: 'Same market, different zoom.',
      body: 'A **1-minute** chart shows each minute. A **1-hour** chart packs 60 of those into one candle. A **daily** chart packs 24 hours.\n\nThe price is the same. Only the zoom changes.',
      vs: { bad: ['1-minute', 'Noisy', 'Mostly random wiggles'], good: ['1-hour', 'Clearer', 'Real moves stand out'] } },
    { kicker: 'Why it matters', title: 'Short timeframes eat your money in fees.',
      body: 'On a 1-minute chart a typical move is about **0.1%**. A round trip in fees costs about **0.2 to 0.5%**.',
      math: [['Typical 1m move', '~0.1%'], ['Typical 1h move', '~0.6%'], ['Fees per round trip', '~0.2–0.5%']],
      after: 'On 1-minute charts, fees are bigger than the move you\'re trying to catch. **That\'s why most scalpers lose.**' },
    { kicker: 'Your turn', title: 'Scary candle.', body: '',
      try: { q: 'Your plan trades the **1-hour** chart. A huge red candle appears on the **1-minute** chart. What do you do?', opts: ['Check the 1-hour chart before doing anything', 'Sell right away', 'Buy the dip right away', 'Move your stop lower'], right: 0,
        steps: ['Your plan lives on the **1-hour** chart, so that\'s the one that counts.', 'A big 1-minute candle is often a **tiny wiggle** on the 1-hour.', 'If your stop hasn\'t hit, the plan is still working. **Do nothing.**', 'Reacting to every 1-minute candle is how people overtrade.'] } },
  ],
  u1l3: [
    { kicker: 'The idea', title: 'Long or short: which way you win.',
      body: '**Long** = you buy. You make money if price goes up.\n**Short** = you make money if price goes down.\n\nOn spot crypto apps you can only go long, so start there.',
      vs: { bad: ['Short', '↓', 'Win if price falls'], good: ['Long', '↑', 'Win if price rises'] } },
    { kicker: 'Order types', title: 'Market vs limit.',
      body: '**Market order:** fills right now at the best price available. Fast, but pays the higher fee and can slip.\n\n**Limit order:** you pick the price. It waits. It might never fill, and that costs you nothing.',
      chart: { c: LESSON_SEG, marks: [{ price: segLast, color: '#9AA0AC', label: 'Now' }, { price: segLow, color: '#5B61E6', label: 'L' }] },
      after: 'The blue line is a limit buy waiting below price. It only fills if price comes down to it.' },
    { kicker: 'Your turn', title: 'Which order?', body: '',
      try: { q: 'BTC is at **$92,000**. You only want to buy if it dips to **$90,000**. What do you place?', opts: ['A limit buy at $90,000', 'A market buy now', 'A short at $92,000', 'A market buy at $90,000'], right: 0,
        steps: ['A market order fills **now** at $92,000. Not what you want.', 'A **limit buy at $90,000** waits for your price.', 'If BTC never drops that far, it never fills. You missed a trade, **not money**.', 'Limits also usually pay the **lower maker fee**.'] } },
  ],
  u2l1: [
    { kicker: 'The idea', title: 'Decide where you\'re wrong before you enter.',
      body: 'A **stop-loss** is a price where you automatically sell because your idea was wrong.\n\nYou set it **before** the trade, when you\'re calm. Not during, when you\'re scared.' },
    { kicker: 'Where to put it', title: 'Just past where the idea breaks.',
      body: 'If you bought because price bounced off a recent low, your idea is wrong if price **breaks below that low**. So the stop goes just under it.',
      chart: STOP_CHART,
      after: 'Not at a random %. At the price that proves you wrong.' },
    { kicker: 'See it', title: 'Too tight vs right.', body: '',
      vs: { bad: ['Stop too tight', '0.2%', 'Normal wiggles stop you out'], good: ['Stop past the low', '1.5%', 'Only a real break stops you'] },
      after: 'A wider stop is fine. You just buy **less**, so the dollar risk stays the same.' },
    { kicker: 'Your turn', title: 'Price is near your stop.', body: '',
      try: { q: 'You\'re long ETH. Price is creeping toward your stop. What do you do?', opts: ['Leave the stop where it is', 'Move the stop lower to give it room', 'Buy more to average down', 'Remove the stop'], right: 0,
        steps: ['You picked the stop when you were calm. **Trust that version of you.**', 'Moving it lower turns a planned 1% loss into 3%, then 10%.', 'Averaging down without a plan doubles a losing bet.', 'Small planned losses are **the cost of doing business**.'] } },
  ],
  u2l2: [
    { kicker: 'The idea', title: 'Risk is what you lose, not what you buy.',
      body: 'If you buy **$500** of BTC with a stop **2%** below, you risk **$10**, not $500.\n\nPros keep that risk at **1 to 2%** of the account on every trade.',
      math: [['Buy', '$500 of BTC'], ['Stop distance', '2%'], ['Risk if stopped', '$500 × 2% = $10'], ['On a $1,000 account', '1% risk']] },
    { kicker: 'See it', title: 'Why 1 to 2% and not 10%?', body: 'Every trader hits losing streaks. Here\'s 7 losses in a row:',
      vs: { bad: ['10% per trade', '−52%', 'Need +108% to recover'], good: ['1% per trade', '−7%', 'Need +7.5% to recover'] } },
    { kicker: 'Your turn', title: 'Find the risk.', body: '',
      try: { q: 'Account **$2,000**. You buy **$1,000** of ETH with a stop **3%** below. What % of your account are you risking?', opts: ['1.5%', '3%', '50%', '0.3%'], right: 0,
        steps: ['Dollars at risk: $1,000 × 3% = **$30**.', 'As % of account: $30 ÷ $2,000 = **1.5%**.', 'That\'s inside the 1–2% zone. **Good trade size.**'] } },
  ],
  u2l3: [
    { kicker: 'The formula', title: 'One formula, every trade.',
      body: '**Size = risk dollars ÷ stop distance.**\n\nDo it enough times and it becomes automatic, like checking your mirrors.',
      math: [['1. Risk dollars', 'account × risk %'], ['2. Stop distance', 'entry − stop'], ['3. Size', 'step 1 ÷ step 2']] },
    { kicker: 'Your turn', title: 'Size this one.', body: '',
      try: { q: 'Account **$1,000**, risk **1%**. BTC at **$100,000**, stop at **$98,000**. Position value?', opts: ['$500', '$1,000', '$10', '$5,000'], right: 0,
        steps: ['Risk dollars: $1,000 × 1% = **$10**.', 'Stop distance: $2,000, which is **2%** of the price.', 'Size: $10 ÷ 2% = **$500** of BTC (0.005 BTC).', 'If it hits $98,000 you lose exactly **$10**.'] } },
  ],
};
for (const k in MORE_CARDS) if (TIPS[k]) TIPS[k].cards = MORE_CARDS[k];
