"""Paper trading bot for Alpaca (crypto, 4-hour bars).

Runs once per call (a scheduled task calls it every 4 hours). It:
  1. pulls completed 4h bars for each coin from Alpaca
  2. for each strategy x coin, checks stops and exit signals, then entry signals
  3. sends market orders to the PAPER account and records fills
  4. appends every closed trade to trades.jsonl (logged to Notion afterwards)

Keys are never in this file: the cloud environment adds the Alpaca headers itself.
Guard rules (Notion Mistakes Register) built in:
  - signals use completed bars only
  - PAPER endpoint is hard-coded; the script refuses any other base URL
  - 1% account risk per trade, 15% max notional per position
  - kill switch: no new entries if equity is down 3%+ on the day
Usage: python3 -I bot.py STATE_DIR [--dry-run]
"""
import json, os, sys, time, math, urllib.request, urllib.parse, urllib.error
from datetime import datetime, timedelta, timezone

TRADE_URL = "https://paper-api.alpaca.markets"
DATA_URL = "https://data.alpaca.markets"
assert TRADE_URL.startswith("https://paper-api."), "paper trading only"

SYMBOLS = ["BTC/USD", "ETH/USD", "SOL/USD"]
RISK_PER_TRADE = 0.005   # 0.5% per trade: many strategies share one account
MAX_NOTIONAL = 0.08      # 8% of equity max per strategy position
DAILY_LOSS_LIMIT = 0.03
BAR = timedelta(hours=4)


# ---------------------------------------------------------------- http
def req(method, url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    # On GitHub Actions the keys come from repository secrets; in Claude's cloud they are added by the network.
    if os.environ.get("APCA_API_KEY_ID"):
        headers["APCA-API-KEY-ID"] = os.environ["APCA_API_KEY_ID"]
        headers["APCA-API-SECRET-KEY"] = os.environ["APCA_API_SECRET_KEY"]
    r = urllib.request.Request(url, data=data, method=method, headers=headers)
    with urllib.request.urlopen(r, timeout=30) as resp:
        txt = resp.read().decode()
        return json.loads(txt) if txt else None


TF = {"4Hour": timedelta(hours=4), "1Hour": timedelta(hours=1)}


STOCKS = ["SPY", "QQQ", "AAPL", "NVDA", "TSLA"]


def stock_bars(symbol, tf):
    """Hourly stock bars, regular-hours hours only (9:00-15:00 New York bar starts), completed only."""
    from zoneinfo import ZoneInfo
    ny = ZoneInfo("America/New_York")
    start = (datetime.now(timezone.utc) - timedelta(days=150)).strftime("%Y-%m-%dT%H:%M:%SZ")
    out, token = [], None
    while True:
        q = {"symbols": symbol, "timeframe": tf, "start": start, "limit": 10000, "feed": "iex", "adjustment": "all"}
        if token:
            q["page_token"] = token
        j = req("GET", f"{DATA_URL}/v2/stocks/bars?" + urllib.parse.urlencode(q))
        out += j["bars"].get(symbol, [])
        token = j.get("next_page_token")
        if not token:
            break
    now = datetime.now(timezone.utc)
    keep = []
    for b in out:
        t = datetime.fromisoformat(b["t"].replace("Z", "+00:00"))
        if 9 <= t.astimezone(ny).hour <= 15 and t + TF[tf] <= now:
            keep.append(b)
    return keep


def bars(symbol, tf="4Hour", n=320):
    if "/" not in symbol:
        return stock_bars(symbol, tf)
    BAR = TF[tf]
    start = (datetime.now(timezone.utc) - BAR * n).strftime("%Y-%m-%dT%H:%M:%SZ")
    out, token = [], None
    while True:
        q = {"symbols": symbol, "timeframe": tf, "start": start, "limit": 10000}
        if token:
            q["page_token"] = token
        j = req("GET", f"{DATA_URL}/v1beta3/crypto/us/bars?" + urllib.parse.urlencode(q))
        out += j["bars"].get(symbol, [])
        token = j.get("next_page_token")
        if not token:
            break
    now = datetime.now(timezone.utc)
    done = [b for b in out if datetime.fromisoformat(b["t"].replace("Z", "+00:00")) + BAR <= now]
    return done  # completed bars only


# ---------------------------------------------------------------- indicators
def ema(xs, n):
    k, e, out = 2 / (n + 1), xs[0], []
    for x in xs:
        e = x * k + e * (1 - k)
        out.append(e)
    return out


def atr(b, n=14):
    trs = []
    for i, x in enumerate(b):
        pc = b[i - 1]["c"] if i else x["c"]
        trs.append(max(x["h"] - x["l"], abs(x["h"] - pc), abs(x["l"] - pc)))
    return sum(trs[-n:]) / n


# ---------------------------------------------------------------- strategies
# Each returns (enter, exit, stop_distance, why) judged on the LAST completed bar.
def ema_50_200(b):
    c = [x["c"] for x in b]
    f, s = ema(c, 50), ema(c, 200)
    cross_up = f[-1] > s[-1] and f[-2] <= s[-2]
    below = f[-1] < s[-1]
    why_in = f"50-bar average ({f[-1]:.2f}) crossed above 200-bar average ({s[-1]:.2f}): new uptrend"
    why_out = f"50-bar average ({f[-1]:.2f}) fell below 200-bar average ({s[-1]:.2f}): uptrend over"
    return cross_up, below, 3 * atr(b), why_in, why_out


def donchian_55(b):
    hi = max(x["h"] for x in b[-56:-1])
    lo = min(x["l"] for x in b[-28:-1])
    c = b[-1]["c"]
    return (c > hi, c < lo, 2 * atr(b),
            f"closed at {c:.2f}, above the 55-bar high ({hi:.2f}): breakout",
            f"closed at {c:.2f}, below the 27-bar low ({lo:.2f}): breakout failed")


def ema_20_50(b):
    c = [x["c"] for x in b]
    f, s = ema(c, 20), ema(c, 50)
    return (f[-1] > s[-1] and f[-2] <= s[-2], f[-1] < s[-1], 3 * atr(b),
            f"20-bar average crossed above the 50-bar average: short uptrend starting",
            f"20-bar average fell back below the 50-bar average")


def rsi(c, n):
    up = dn = 0.0
    for i in range(1, len(c)):
        d = c[i] - c[i - 1]
        up = (up * (n - 1) + max(d, 0)) / n
        dn = (dn * (n - 1) + max(-d, 0)) / n
    return 100 - 100 / (1 + up / dn) if dn else 100


def rsi_dip(n, lvl):
    def f(b):
        c = [x["c"] for x in b]
        r, trend = rsi(c, n), ema(c, 200)[-1]
        return (r < lvl and c[-1] > trend, rsi(c, n) > 50, 3 * atr(b),
                f"RSI({n}) dropped to {r:.0f} (below {lvl}) while price is above its 200-bar average: dip in an uptrend",
                f"RSI({n}) recovered above 50: bounce done")
    return f


def donchian_20(b):
    hi = max(x["h"] for x in b[-21:-1]); lo = min(x["l"] for x in b[-11:-1]); c = b[-1]["c"]
    return (c > hi, c < lo, 2 * atr(b), f"closed {c:.2f} above the 20-bar high {hi:.2f}: short breakout",
            f"closed {c:.2f} below the 10-bar low {lo:.2f}")


def squeeze(b):
    c = [x["c"] for x in b]
    def bands(i):
        w = c[i - 20:i]; m = sum(w) / 20; sd = (sum((x - m) ** 2 for x in w) / 20) ** 0.5
        return m, sd
    widths = []
    for i in range(len(c) - 120, len(c)):
        m, sd = bands(i); widths.append(4 * sd / m)
    tight = sorted(widths)[len(widths) // 5]
    m, sd = bands(len(c)); pm, psd = bands(len(c) - 1)
    return ((4 * psd / pm) <= tight and c[-1] > m + 2 * sd, c[-1] < m, 2 * atr(b),
            "price burst out of a tight, quiet range (Bollinger squeeze breakout)", "price fell back below the middle band")


def rsi_dip_any(n, lvl):
    def f(b):
        c = [x["c"] for x in b]
        r = rsi(c, n)
        return (r < lvl, r > 50, 3 * atr(b), f"RSI({n}) dropped to {r:.0f} (below {lvl}): oversold dip",
                f"RSI({n}) recovered above 50: bounce done")
    return f


def donchian_100(b):
    hi = max(x["h"] for x in b[-101:-1]); lo = min(x["l"] for x in b[-51:-1]); c = b[-1]["c"]
    return (c > hi, c < lo, 2 * atr(b), f"closed {c:.2f} above the 100-bar high {hi:.2f}: big breakout",
            f"closed {c:.2f} below the 50-bar low {lo:.2f}")


# Stock strategies (lab test 2, 2026-12-09: best stock results, no commission)
STOCK_STRATEGIES = {
    "Stocks: RSI(14)<25 dip on 1h": (rsi_dip_any(14, 25), "1Hour"),
    "Stocks: Donchian 100-bar breakout on 1h": (donchian_100, "1Hour"),
    "Stocks: Bollinger squeeze breakout on 1h": (squeeze, "1Hour"),
}

# name: (function, bar timeframe)
STRATEGIES = {
    "EMA 50/200 cross on 4h": (ema_50_200, "4Hour"),
    "Donchian 55-bar breakout on 4h": (donchian_55, "4Hour"),
    "EMA 20/50 cross on 4h": (ema_20_50, "4Hour"),
    "RSI(14)<30 dip on 1h, uptrend only": (rsi_dip(14, 30), "1Hour"),
    "RSI(2)<10 dip on 1h, uptrend only": (rsi_dip(2, 10), "1Hour"),
    "Donchian 20-bar breakout on 1h": (donchian_20, "1Hour"),
    "Bollinger squeeze breakout on 1h": (squeeze, "1Hour"),
    "EMA 50/200 cross on 1h": (ema_50_200, "1Hour"),
}


# ---------------------------------------------------------------- broker
def account():
    return req("GET", f"{TRADE_URL}/v2/account")


def held(symbol):
    """Coins actually held (Alpaca takes crypto fees out of the coin received)."""
    try:
        return float(req("GET", f"{TRADE_URL}/v2/positions/{symbol.replace('/', '')}")["qty"])
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return 0.0
        raise


def market(symbol, side, qty, dry):
    if dry:
        return {"filled_avg_price": None, "id": "dry-run", "status": "dry"}
    o = req("POST", f"{TRADE_URL}/v2/orders", {"symbol": symbol, "qty": f"{qty:.8f}".rstrip("0").rstrip("."),
                                              "side": side, "type": "market",
                                              "time_in_force": "gtc" if "/" in symbol else "day"})
    for _ in range(10):
        time.sleep(2)
        o = req("GET", f"{TRADE_URL}/v2/orders/{o['id']}")
        if o["status"] in ("filled", "canceled", "rejected", "expired"):
            break
    return o


# ---------------------------------------------------------------- main loop
def main():
    state_dir = sys.argv[1]
    dry = "--dry-run" in sys.argv
    os.makedirs(state_dir, exist_ok=True)
    sp = os.path.join(state_dir, "state.json")
    st = json.load(open(sp)) if os.path.exists(sp) else {"positions": {}, "day": None, "day_equity": None, "last_bar": {}}
    acct = account()
    equity = float(acct["equity"])
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if st["day"] != today:
        st["day"], st["day_equity"] = today, equity
    killed = equity < st["day_equity"] * (1 - DAILY_LOSS_LIMIT)
    log = {"run": datetime.now(timezone.utc).isoformat(timespec="seconds"), "equity": equity,
           "kill_switch": killed, "dry_run": dry, "events": []}
    trades_path = os.path.join(state_dir, "trades.jsonl")

    clock = req("GET", f"{TRADE_URL}/v2/clock")
    jobs = [(s_, t_, STRATEGIES) for s_ in SYMBOLS for t_ in ("4Hour", "1Hour")]
    if clock["is_open"]:
        jobs += [(s_, "1Hour", STOCK_STRATEGIES) for s_ in STOCKS]
    for sym, tf, book in jobs:
        b = bars(sym, tf)
        if len(b) < 210:
            log["events"].append(f"{sym} {tf}: only {len(b)} bars, skipped")
            continue
        last_t = b[-1]["t"]
        if st["last_bar"].get(f"{sym}|{tf}") == last_t:
            continue  # no new completed bar for this timeframe
        st["last_bar"][f"{sym}|{tf}"] = last_t
        bar = b[-1]
        for name, (fn, stf) in book.items():
            if stf != tf:
                continue
            key = f"{name}|{sym}"
            enter, leave, stop_dist, why_in, why_out = fn(b)
            pos = st["positions"].get(key)
            if pos:
                reason, why = None, None
                if bar["l"] <= pos["stop"]:
                    reason, why = "Stop-loss", f"price touched the stop at {pos['stop']:.2f} (low {bar['l']:.2f})"
                elif leave:
                    reason, why = "Signal exit", why_out
                if reason:
                    sell_qty = pos["qty"] if dry else min(pos["qty"], held(sym))
                    o = market(sym, "sell", sell_qty, dry)
                    px = float(o.get("filled_avg_price") or bar["c"])
                    pnl = (px - pos["entry"]) * pos["qty"]
                    risk = (pos["entry"] - pos["initial_stop"]) * pos["qty"]
                    t = dict(strategy=name, symbol=sym, side="Long", entry=pos["entry"], exit=px, qty=pos["qty"],
                             opened=pos["opened"], closed=log["run"], pnl=round(pnl, 2),
                             r=round(pnl / risk, 2) if risk > 0 else None, exit_reason=reason,
                             why_in=pos["why"], why_out=why, order=o.get("id"), logged=False)
                    with open(trades_path, "a") as f:
                        f.write(json.dumps(t) + "\n")
                    del st["positions"][key]
                    log["events"].append(f"CLOSED {key} at {px:.2f}: {reason}, P&L ${pnl:.2f}")
                continue
            if enter and not killed:
                qty = min(RISK_PER_TRADE * equity / stop_dist, MAX_NOTIONAL * equity / bar["c"])
                qty = math.floor(qty * 1e6) / 1e6
                if qty * bar["c"] < 10:  # Alpaca minimum order is $10
                    continue
                before = 0.0 if dry else held(sym)
                o = market(sym, "buy", qty, dry)
                if not dry and o["status"] != "filled":
                    log["events"].append(f"ORDER NOT FILLED {key}: {o['status']}")
                    continue
                px = float(o.get("filled_avg_price") or bar["c"])
                if not dry:
                    time.sleep(2)
                    qty = round(held(sym) - before, 9)  # what we actually received after fees
                stop = px - stop_dist
                st["positions"][key] = dict(qty=qty, entry=px, stop=stop, initial_stop=stop,
                                            opened=log["run"], why=why_in, order=o.get("id"))
                log["events"].append(f"OPENED {key}: {qty} at {px:.2f}, stop {stop:.2f}. {why_in}")
            elif enter and killed:
                log["events"].append(f"SKIPPED entry {key}: daily loss kill switch is on")

    if not dry:
        json.dump(st, open(sp, "w"), indent=1)
    with open(os.path.join(state_dir, "runs.jsonl"), "a") as f:
        f.write(json.dumps(log) + "\n")
    print(json.dumps(log, indent=1))
    print("open positions:", json.dumps(st["positions"], indent=1))


if __name__ == "__main__":
    main()
