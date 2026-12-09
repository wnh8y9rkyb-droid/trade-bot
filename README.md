# Trade bot (paper trading)

Runs every hour on GitHub Actions against the **Alpaca paper account only** (the URL is hard-coded and checked).

- `bot.py`: 8 crypto strategies (BTC, ETH, SOL; 4h and 1h bars) + 3 stock strategies (SPY, QQQ, AAPL, NVDA, TSLA; market hours only). 0.5% account risk per trade, 8% max position, 3% daily-loss kill switch.
- `state/state.json`: open positions per strategy. `state/trades.jsonl`: every closed trade with strategy, result and why. `state/runs.jsonl`: every run.
- Keys: repository secrets `APCA_API_KEY_ID` and `APCA_API_SECRET_KEY` (paper keys).
- Claude reads `state/` daily to log trades to Notion, and every Sunday re-scores strategies (1-100), retires losers and tests new ones.
