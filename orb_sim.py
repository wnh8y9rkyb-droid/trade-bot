"""Prompt v2 day-trading EXPERIMENT: forward paper simulation of Opening Range Breakout.

Runs once each weekday evening (GitHub Actions). For SPY and QQQ it replays THAT day's 5-minute bars:
  - opening range = 9:30-9:45 New York (first three 5-min bars)
  - entry: first 5-min close above the range high -> buy next bar open (+0.05% slippage)
  - stop: range low.  target: entry + 2R.  flat at the 15:55 bar (1:55 PM Mountain).
  - long only, max 1 trade per symbol per day (2 a day), skipped on FOMC/CPI days.
No orders are sent: the hourly bot can't react to 5-min bars, so this earns its way in first.
Promotion gate (checked in the Sunday review): 60+ simulated trades, positive average after
slippage, and positive on the newest data. Results append to state/orb_sim.jsonl.
Usage: python3 -I orb_sim.py STATE_DIR [YYYY-MM-DD]
"""
import json, os, sys
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bot  # noqa: E402

SYMS = ["SPY", "QQQ"]
SLIP = 0.0005  # per side
NY = ZoneInfo("America/New_York")


def day_bars(sym, day):
    q = bot.urllib.parse.urlencode({"symbols": sym, "timeframe": "5Min", "start": f"{day}T13:00:00Z",
                                    "end": f"{day}T21:05:00Z", "limit": 10000, "feed": "sip", "adjustment": "all"})
    out = bot.req("GET", f"{bot.DATA_URL}/v2/stocks/bars?{q}")["bars"].get(sym, [])
    for b in out:
        b["ny"] = datetime.fromisoformat(b["t"].replace("Z", "+00:00")).astimezone(NY)
    return [b for b in out if (9, 30) <= (b["ny"].hour, b["ny"].minute) < (16, 0)]


def simulate(b):
    rng = [x for x in b if (x["ny"].hour, x["ny"].minute) < (9, 45)]
    rest = [x for x in b if (x["ny"].hour, x["ny"].minute) >= (9, 45)]
    if len(rng) < 3 or len(rest) < 3:
        return None
    hi, lo = max(x["h"] for x in rng), min(x["l"] for x in rng)
    for i, x in enumerate(rest[:-1]):
        if (x["ny"].hour, x["ny"].minute) >= (15, 55):
            return {"result": "no breakout", "range_high": hi, "range_low": lo}
        if x["c"] > hi:
            entry = rest[i + 1]["o"] * (1 + SLIP)
            risk = entry - lo
            if risk <= 0:
                return {"result": "gap past range, skipped"}
            tgt = entry + 2 * risk
            for y in rest[i + 1:]:
                if y["l"] <= lo:
                    px, why = min(y["o"], lo), "Stop-loss at range low"
                elif y["h"] >= tgt:
                    px, why = max(y["o"], tgt) if y is not rest[i + 1] else tgt, "Hit 2R target"
                elif (y["ny"].hour, y["ny"].minute) >= (15, 55):
                    px, why = y["c"], "Flat by 1:55 PM MT"
                else:
                    continue
                px *= (1 - SLIP)
                return {"result": "trade", "entry_time": rest[i + 1]["ny"].isoformat(), "exit_time": y["ny"].isoformat(),
                        "entry": round(entry, 4), "exit": round(px, 4), "stop": lo, "target": round(tgt, 4),
                        "r": round((px - entry) / risk, 2), "pct": round((px / entry - 1) * 100, 3), "exit_reason": why,
                        "why_in": f"5-min close {x['c']:.2f} broke the 9:30-9:45 high {hi:.2f}"}
            return None
    return {"result": "no breakout", "range_high": hi, "range_low": lo}


def main():
    state = sys.argv[1]
    day = sys.argv[2] if len(sys.argv) > 2 else datetime.now(NY).strftime("%Y-%m-%d")
    path = os.path.join(state, "orb_sim.jsonl")
    done = set()
    if os.path.exists(path):
        done = {(j["day"], j["symbol"]) for j in map(json.loads, open(path))}
    if day in bot.NEWS_DAYS:
        print(day, "is an FOMC/CPI day: skipped"); return
    with open(path, "a") as f:
        for sym in SYMS:
            if (day, sym) in done:
                continue
            b = day_bars(sym, day)
            if not b:
                print(day, sym, "no bars (market closed?)"); continue
            r = simulate(b)
            if r is None:
                continue
            row = {"strategy": "ORB 15m SPY/QQQ (sim)", "day": day, "symbol": sym, **r, "logged": False}
            f.write(json.dumps(row) + "\n")
            print(json.dumps(row))


if __name__ == "__main__":
    main()
