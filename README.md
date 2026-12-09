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
