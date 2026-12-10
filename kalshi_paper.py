"""Kalshi PAPER bot: BTC up/down markets, streak-reversal bets. No account, no orders, no money.

How it stays honest without running every minute:
each run looks at Kalshi windows that have already settled since the last run, and for each one
takes the REAL Kalshi ask price in the first minute of that window (worst price of that minute),
decides the bet using only results that were known before the window opened, then scores it with
Kalshi's real fee and the real settlement. Missed runs are harmless: the next run catches up (24h max).

Usage: python3 -I kalshi_paper.py state
Entry price = Kalshi ask at the end of the window's first minute (book is empty at the very open).
Writes state/kalshi/: state.json, markets.jsonl (every window), bets.jsonl (every pretend bet), summary.json
"""
import json, math, os, sys, time, urllib.request, urllib.error
from datetime import datetime, timezone

HOSTS = ["https://api.elections.kalshi.com/trade-api/v2", "https://external-api.kalshi.com/trade-api/v2"]
SERIES = ["KXBTC15M", "KXBTC5M"]          # 5-minute series is skipped automatically if Kalshi has none
STRATEGIES = {"fade2": 2, "fade3": 3, "fade4": 4}   # bet against a run of N+ same results
CONTRACTS = 10                             # per pretend bet (about $5 at 50c)
BANKROLL = 100.0                           # paper bankroll for the Kalshi bot
FEE_RATE = 0.07                            # Kalshi: fee = ceil(0.07 * C * P * (1-P)) to the cent
LOOKBACK_H = 24
UA = {"User-Agent": "paper-bot/1.0", "Accept": "application/json"}


def get(path, params=None):
    q = ""
    if params:
        q = "?" + "&".join(f"{k}={v}" for k, v in params.items() if v not in (None, ""))
    last = None
    for host in HOSTS:
        for attempt in range(3):
            try:
                req = urllib.request.Request(host + path + q, headers=UA)
                with urllib.request.urlopen(req, timeout=20) as r:
                    return json.load(r)
            except urllib.error.HTTPError as e:
                last = f"{e.code} {host}{path}"
                if e.code == 404:
                    break
                time.sleep(1.5 * (attempt + 1))
            except Exception as e:
                last = f"{e} {host}{path}"
                time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(last)


def ts(iso):
    return int(datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp())


def fee(c, p):
    return math.ceil(round(FEE_RATE * c * p * (1 - p) * 100, 6)) / 100


def num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def settled_markets(series, since, until):
    out, cursor = [], None
    while True:
        d = get("/markets", {"series_ticker": series, "status": "settled", "min_close_ts": since,
                             "max_close_ts": until, "limit": 1000, "cursor": cursor})
        for m in d.get("markets", []):
            if m.get("result") in ("yes", "no") and m.get("open_time") and m.get("close_time"):
                out.append(m)
        cursor = d.get("cursor")
        if not cursor or not d.get("markets"):
            break
    out.sort(key=lambda m: ts(m["close_time"]))
    return out


def px(obj, key):
    """Price from a candle side: dollars string (new API) or cents (old API)."""
    obj = obj or {}
    for k in (key + "_dollars", "close_dollars"):
        v = num(obj.get(k))
        if v is not None:
            return v
    for k in (key, "close"):
        v = num(obj.get(k))
        if v is not None:
            return v / 100
    return None


DEBUG = {}
MAX_SPREAD = 0.05   # skip a window whose book is still wider than 5c


def open_quote(series, m):
    """Worst Yes-ask and worst No-ask in the window's first minute with a quote (real Kalshi quotes)."""
    o = ts(m["open_time"])
    d = get(f"/series/{series}/markets/{m['ticker']}/candlesticks",
            {"start_ts": o, "end_ts": o + 300, "period_interval": 1})
    if not DEBUG:
        DEBUG.update({"ticker": m["ticker"], "raw": d})
    for c in sorted(d.get("candlesticks", []), key=lambda c: c.get("end_period_ts", 0)):
        if c.get("end_period_ts", 0) <= o or c.get("end_period_ts", 0) > o + 180:
            continue
        # quotes at the END of the window's first minute: the book is empty for the first seconds
        # (ask 0.999 / bid 0), so a bot acting in minute one realistically fills at this price
        ya = px(c.get("yes_ask"), "close")
        yb = px(c.get("yes_bid"), "close")
        if ya is None or yb is None or not (0 < ya < 1) or not (0 < yb < 1) or ya - yb > MAX_SPREAD:
            continue
        if ya is None or yb is None or not (0 < ya < 1) or not (0 < yb < 1):
            return None
        return {"yes_ask": ya, "no_ask": round(1 - yb, 4), "spread": round(ya - yb, 4)}
    return None


def jl(path, row):
    with open(path, "a") as f:
        f.write(json.dumps(row) + "\n")


def main(state_dir):
    d = os.path.join(state_dir, "kalshi")
    os.makedirs(d, exist_ok=True)
    sp = os.path.join(d, "state.json")
    st = json.load(open(sp)) if os.path.exists(sp) else {}
    if st.get("v") != 3:   # v1/v2 read the empty opening book (99c asks): start fresh
        st = {"v": 3, "series": {}, "stats": {}}
        for f in ("markets.jsonl", "bets.jsonl"):
            if os.path.exists(os.path.join(d, f)):
                os.remove(os.path.join(d, f))
    now = int(time.time())
    notes = []
    for series in SERIES:
        s = st["series"].setdefault(series, {"last_close": 0, "results": []})
        since = max(s["last_close"] + 1, now - LOOKBACK_H * 3600)
        try:
            mkts = settled_markets(series, since, now)
        except Exception as e:
            notes.append(f"{series}: {e}")
            continue
        if not mkts:
            notes.append(f"{series}: no new settled windows")
            continue
        for m in mkts:
            res = m["result"]
            # streak known when this window opened = run of identical previous results
            hist, streak = s["results"], 0
            if hist and hist[-1]["close"] == ts(m["open_time"]):   # contiguous windows only
                for h in reversed(hist):
                    if h["r"] == hist[-1]["r"]:
                        streak += 1
                    else:
                        break
            last = hist[-1]["r"] if streak else None
            try:
                q = open_quote(series, m)
            except Exception as e:
                q, notes = None, notes + [f"{m['ticker']}: quote {e}"]
            row = {"series": series, "ticker": m["ticker"], "open": m["open_time"], "close": m["close_time"],
                   "result": res, "streak": streak, "streak_side": last, "quote": q}
            jl(os.path.join(d, "markets.jsonl"), row)
            if q:
                for name, k in STRATEGIES.items():
                    if streak < k:
                        continue
                    side = "no" if last == "yes" else "yes"       # bet the run breaks
                    price = q["yes_ask"] if side == "yes" else q["no_ask"]
                    f = fee(CONTRACTS, price)
                    cost = round(CONTRACTS * price + f, 2)
                    won = side == res
                    pnl = round((CONTRACTS if won else 0) - cost, 2)
                    jl(os.path.join(d, "bets.jsonl"), {
                        "strategy": f"{series}:{name}", "ticker": m["ticker"], "open": m["open_time"],
                        "side": side, "price": price, "contracts": CONTRACTS, "fee": f, "cost": cost,
                        "result": res, "won": won, "pnl": pnl, "streak": streak,
                        "why": f"{streak} {last} in a row, bet {side} at {price:.2f} (real Kalshi ask)"})
                    a = st["stats"].setdefault(f"{series}:{name}", {"bets": 0, "wins": 0, "pnl": 0.0, "cost": 0.0, "be_sum": 0.0})
                    a["bets"] += 1; a["wins"] += won; a["pnl"] = round(a["pnl"] + pnl, 2)
                    a["cost"] = round(a["cost"] + cost, 2); a["be_sum"] = round(a["be_sum"] + cost / CONTRACTS, 4)
            hist.append({"close": ts(m["close_time"]), "r": res})
            del hist[:-20]
            s["last_close"] = ts(m["close_time"])
            time.sleep(0.12)
        notes.append(f"{series}: {len(mkts)} windows")
    json.dump(st, open(sp, "w"), indent=1)
    if DEBUG:
        json.dump(DEBUG, open(os.path.join(d, "debug_candles.json"), "w"), indent=1)
    # summary for the phone widget
    strat = {}
    for k, a in st["stats"].items():
        strat[k] = {"bets": a["bets"], "win_pct": round(100 * a["wins"] / a["bets"], 1) if a["bets"] else None,
                    "breakeven_pct": round(100 * a["be_sum"] / a["bets"], 1) if a["bets"] else None,
                    "pnl": a["pnl"]}
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    bets_today = pnl_today = 0
    last_bet, wins, be = None, 0, 0.0
    bp = os.path.join(d, "bets.jsonl")
    if os.path.exists(bp):
        for line in open(bp):
            b = json.loads(line)
            if b["open"][:10] == today:
                bets_today += 1; pnl_today += b["pnl"]
            wins += b["won"]; be += b["cost"] / b["contracts"]; last_bet = b
    tot = round(sum(a["pnl"] for a in st["stats"].values()), 2)
    summary = {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "bankroll": BANKROLL,
               "balance": round(BANKROLL + tot, 2), "pnl": tot, "bets": sum(a["bets"] for a in st["stats"].values()),
               "win_pct": round(100 * wins / max(1, sum(a["bets"] for a in st["stats"].values())), 1),
               "breakeven_pct": round(100 * be / max(1, sum(a["bets"] for a in st["stats"].values())), 1),
               "last_bet": last_bet, "bets_today_utc": bets_today, "pnl_today_utc": round(pnl_today, 2), "strategies": strat, "notes": notes}
    json.dump(summary, open(os.path.join(d, "summary.json"), "w"), indent=1)
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "state")
