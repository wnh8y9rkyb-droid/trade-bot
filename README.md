# Trade bot (paper trading)

Runs every hour on GitHub Actions against the **Alpaca paper account only** (the URL is hard-coded and checked).

- `bot.py`: 8 crypto strategies (BTC, ETH, SOL; 4h and 1h bars) + 3 stock strategies (SPY, QQQ, AAPL, NVDA, TSLA; market hours only). 0.5% account risk per trade, 8% max position, 3% daily-loss kill switch.
- `state/state.json`: open positions per strategy. `state/trades.jsonl`: every closed trade with strategy, result and why. `state/runs.jsonl`: every run.
- Keys: repository secrets `APCA_API_KEY_ID` and `APCA_API_SECRET_KEY` (paper keys).
- Claude reads `state/` daily to log trades to Notion, and every Sunday re-scores strategies (1-100), retires losers and tests new ones.

## Prompt v2 (2026-12-09)
- Stock core: Setup A (RSI(14)<25 dip, exit RSI>55 or 40 bars, stop 2x ATR) and Setup B (Donchian 100 breakout,
  exit below 50-bar low, stop 2x ATR) on SPY, QQQ, AAPL, NVDA, TSLA, AMD, META, MSFT, AMZN, GOOGL. Max 3 open.
  Old stock strategies retired (exits only).
- Risk: no new entries after -2% on the day; pause at -10% from peak; no stock entries on FOMC/CPI days.
- Day-trading experiment: `orb_sim.py` replays each day's 5-min SPY/QQQ bars after the close (0.05% slippage
  per side) and logs to `state/orb_sim.jsonl`. No orders. Promotion gate: 60+ trades, positive after slippage.
- Not automated yet: skipping stocks with earnings that day (no free earnings calendar in Alpaca).

## 2026-12-09 evening: lab 3 + meme winners, $100 per trade
- Every trade is a fixed ~$100 (memes $30, max 3 open), never more than the $1,000's free cash.
- Crypto (BTC/ETH/SOL): EMA 50/200 4h and EMA 20/50 4h only while BTC is above its 200-/50-day average;
  Keltner breakout daily (20, 1.5 ATR, exit below 20-day EMA). Unfiltered EMA 50/200 4h moved to shadow.
- Stocks (10 names): D EMA 20/100 cross daily, E IBS dip-buy daily (bottom 20% of range, above 50-day avg,
  exit on strong close or 10 days), plus B and C.
- Memes (DOGE SHIB PEPE BONK WIF TRUMP): crash bounce: 24h drop > 20% and RSI(14) < 30, hold 48h, 15% stop.

## 2026-12-10: LCA-coin paper ledger (`lca_paper.py`)
Pretend $500 each, no orders: **Switch** (BTC > 100-day avg: coins at a new 60-day high, up to 3, sell below 7-day low;
else crash bounce: >20% 24h drop, hold 72h) and **U1** (BTC 50-day avg, all-in on a lone signal). 16 Alpaca coins under ~$2,
1h bars, 0.40% per side. Writes `state/lca/` (state, trades, equity, summary.json for the phone widget).
Research: project files `tradelab/lca_research_2026-12-10/VERDICT.md`.
