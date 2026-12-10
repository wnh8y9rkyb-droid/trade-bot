"""LCA-coin PAPER ledger: Switch and U1 on Alpaca's 16 low-cap coins. No orders, no money.

Each strategy has its own pretend $500. Every run rebuilds the signals from the last ~150 days of
Alpaca 1-hour bars (completed bars only), exactly like the backtest (tradelab/lca_research_2026-12-10),
works out the target holdings at the latest completed hour, and rebalances its pretend ledger at that
hour's close, paying 0.40% per side (Alpaca taker fee + spread). Missed runs are harmless: the next run
trades at the latest completed hour.

Switch: BTC above its 100-day average (yesterday's daily close) -> hold coins whose hourly close made a
        new 60-day (1,440h) high, split equally over max(3, number of signals); sell each when it closes
        below its 7-day (168h) low. BTC below -> crash bounce: buy coins down >20% in 24h, hold 72h,
        split over max(10, signals).
U1:     same, but BTC's 50-day average, and split over max(1, signals) (all-in on a lone signal).

Usage: python3 -I lca_paper.py STATE_DIR [--dry-run]
Writes STATE_DIR/lca/: state.json, trades.jsonl, equity.jsonl, summary.json
"""
import json, os, sys, urllib.request, urllib.parse
from datetime import datetime, timedelta, timezone

DATA_URL = "https://data.alpaca.markets"
COINS = ["DOGE/USD", "SHIB/USD", "PEPE/USD", "BONK/USD", "WIF/USD", "TRUMP/USD", "ADA/USD", "ARB/USD", "BAT/USD",
         "CRV/USD", "GRT/USD", "ONDO/USD", "POL/USD", "SUSHI/USD", "XTZ/USD", "XRP/USD"]
BTC = "BTC/USD"
BANKROLL = 500.0
FEE = 0.004
HOURS = 150 * 24          # history pulled each run (needs 1,440h lookback + room for open positions)
STRATS = {
    "Switch": dict(n=1440, m=168, K=3, sma=100),
    "U1": dict(n=1440, m=168, K=1, sma=50),
}
CRASH = dict(lb=24, drop=0.20, hold=72, K=10)
H1 = timedelta(hours=1)


def req(url):
    headers = {"Accept": "application/json"}
    if os.environ.get("APCA_API_KEY_ID"):
        headers["APCA-API-KEY-ID"] = os.environ["APCA_API_KEY_ID"]
        headers["APCA-API-SECRET-KEY"] = os.environ["APCA_API_SECRET_KEY"]
    import time, urllib.error
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=30) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 5:
                raise
            time.sleep(5 * (attempt + 1))      # rate limited: back off


def hourly_closes(now):
    """{symbol: {bar_start: close}} for completed 1h bars."""
    start = (now - H1 * HOURS).strftime("%Y-%m-%dT%H:%M:%SZ")
    out, token = {}, None
    while True:
        q = {"symbols": ",".join(COINS + [BTC]), "timeframe": "1Hour", "start": start, "limit": 10000}
        if token:
            q["page_token"] = token
        j = req(f"{DATA_URL}/v1beta3/crypto/us/bars?" + urllib.parse.urlencode(q))
        for s, bs in j.get("bars", {}).items():
            d = out.setdefault(s, {})
            for b in bs:
                t = datetime.fromisoformat(b["t"].replace("Z", "+00:00"))
                if t + H1 <= now:
                    d[t] = float(b["c"])
        token = j.get("next_page_token")
        if not token:
            break
    return out


def align(raw, idx):
    """closes on a full hourly grid, forward-filled up to 6h (thin coins skip quiet hours)."""
    res = {}
    for s in COINS + [BTC]:
        d = raw.get(s, {}); last, age, col = None, 99, []
        for t in idx:
            if t in d:
                last, age = d[t], 0
            else:
                age += 1
            col.append(last if (last is not None and age <= 6) else None)
        res[s] = col
    return res


def btc_regime(idx, btc, sma):
    """bull at the last bar = yesterday's UTC daily close > average of the last `sma` daily closes."""
    daily = {}
    for t, c in zip(idx, btc):
        if c is not None:
            daily[t.date()] = c           # last hourly close of each UTC day
    today = idx[-1].date()
    days = sorted(d for d in daily if d < today)
    if len(days) < sma:
        return None
    closes = [daily[d] for d in days[-sma:]]
    return closes[-1] > sum(closes) / sma


def roll(c, n, fn):
    """fn (max/min) of the previous n values (excluding t), via a monotonic deque. None values are skipped."""
    from collections import deque
    out, dq = [None] * len(c), deque()
    better = (lambda a, b: a >= b) if fn == "max" else (lambda a, b: a <= b)
    for t in range(len(c)):
        while dq and dq[0] < t - n:
            dq.popleft()
        if t >= n and c[t - n] is not None and dq:
            out[t] = c[dq[0]]
        x = c[t]
        if x is not None:
            while dq and better(x, c[dq[-1]]):
                dq.pop()
            dq.append(t)
    return out


def breakout_flags(c, n, m):
    """replay: in position until a close below the previous m-bar low; enter on a close above the previous n-bar high."""
    hi, lo = roll(c, n, "max"), roll(c, m, "min"); inpos = False
    for t in range(len(c)):
        x = c[t]
        if x is None:
            inpos = False
            continue
        if inpos and lo[t] is not None and x < lo[t]:
            inpos = False
        if not inpos and hi[t] is not None and x > hi[t]:
            inpos = True
    return inpos


def crash_flag(c, lb, drop, hold):
    inpos, k = False, 0
    for t in range(len(c)):
        x = c[t]
        if x is None:
            inpos = False
            continue
        if inpos:
            k += 1
            if k >= hold:
                inpos = False
        if not inpos and t >= lb and c[t - lb] and x / c[t - lb] - 1 < -drop:
            inpos, k = True, 0
    return inpos


def targets(cl, idx):
    """target weights per strategy at the last completed hour, plus the mode."""
    bull_raw = {s: breakout_flags(cl[s], 1440, 168) for s in COINS}
    crash = [s for s in COINS if crash_flag(cl[s], CRASH["lb"], CRASH["drop"], CRASH["hold"])]
    out = {}
    for name, p in STRATS.items():
        bull = btc_regime(idx, cl[BTC], p["sma"])
        if bull is None:
            out[name] = (None, {}); continue
        pick = [s for s, f in bull_raw.items() if f] if bull else crash
        k = p["K"] if bull else CRASH["K"]
        out[name] = ("bull" if bull else "bear", {s: 1.0 / max(k, len(pick)) for s in pick})
    return out


def main():
    sd = os.path.join(sys.argv[1], "lca"); dry = "--dry-run" in sys.argv
    os.makedirs(sd, exist_ok=True)
    sp = os.path.join(sd, "state.json")
    st = json.load(open(sp)) if os.path.exists(sp) else {}
    now = datetime.now(timezone.utc)
    last = now.replace(minute=0, second=0, microsecond=0) - H1          # last completed bar start
    idx = [last - H1 * i for i in range(HOURS - 1, -1, -1)]
    raw = hourly_closes(now)
    if max(raw.get(BTC, {0: 0}), default=None) != last:
        last = max(raw[BTC]); idx = [last - H1 * i for i in range(HOURS - 1, -1, -1)]
    cl = align(raw, idx)
    price = {s: cl[s][-1] for s in COINS}
    tg = targets(cl, idx)
    bar = last.strftime("%Y-%m-%dT%H:%MZ")
    trades, eqrows = [], []
    for name in STRATS:
        s = st.setdefault(name, dict(cash=BANKROLL, units={}, basis={}, opened={}, target={}, last_bar=None, mode=None))
        mode, w = tg[name]
        if s["last_bar"] == bar:
            continue                                   # this hour already handled
        held = {k: u for k, u in s["units"].items() if u > 0}
        equity = s["cash"] + sum(u * (price[k] or 0) for k, u in held.items())
        if mode is not None:
            want = {k: round(v, 6) for k, v in w.items() if price.get(k)}
            if want != s["target"]:                    # rebalance only when the target set/split changes
                diffs = []
                for k in set(held) | set(want):
                    px = price.get(k)
                    if px:
                        diffs.append((equity * want.get(k, 0.0) - held.get(k, 0.0) * px, k, px))
                for diff, k, px in sorted(diffs):          # sells first, so their cash funds the buys
                    if abs(diff) < 0.01:
                        continue
                    if diff < 0:                       # sell
                        qty = min(-diff / px, held[k]); frac = qty / held[k]
                        cost = s["basis"].get(k, 0.0) * frac; proceeds = qty * px * (1 - FEE)
                        s["cash"] += proceeds; s["units"][k] = held[k] - qty; s["basis"][k] = s["basis"].get(k, 0.0) - cost
                        if want.get(k, 0.0) == 0:
                            s["units"].pop(k, None); s["basis"].pop(k, None)
                            trades.append(dict(strategy=name, coin=k, opened=s["opened"].pop(k, None), closed=bar,
                                               exit_px=px, pnl=round(proceeds - cost, 2), pct=round((proceeds / cost - 1) * 100, 2) if cost else None,
                                               why="signal ended" if mode == s["mode"] else "regime " + str(s["mode"]) + "->" + mode))
                    else:                              # buy (fee paid on top, from cash)
                        spend = min(diff, s["cash"] / (1 + FEE))
                        if spend <= 0.01:
                            continue
                        s["cash"] -= spend * (1 + FEE); s["units"][k] = s["units"].get(k, 0.0) + spend / px
                        s["basis"][k] = s["basis"].get(k, 0.0) + spend * (1 + FEE); s["opened"].setdefault(k, bar)
                s["target"] = want
            s["mode"] = mode
        s["last_bar"] = bar
        equity = s["cash"] + sum(u * (price[k] or 0) for k, u in s["units"].items())
        s["equity"] = round(equity, 2)
        eqrows.append(dict(t=bar, strategy=name, equity=round(equity, 2), mode=mode, holdings=sorted(s["units"])))
    st["updated"] = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    if dry:
        print(json.dumps(dict(targets=tg, state=st, trades=trades), indent=1, default=str)); return
    json.dump(st, open(sp, "w"), indent=1)
    with open(os.path.join(sd, "trades.jsonl"), "a") as f:
        for t in trades: f.write(json.dumps(t) + "\n")
    with open(os.path.join(sd, "equity.jsonl"), "a") as f:
        for r in eqrows: f.write(json.dumps(r) + "\n")
    # summary for the phone widget
    allt = [json.loads(l) for l in open(os.path.join(sd, "trades.jsonl"))] if os.path.exists(os.path.join(sd, "trades.jsonl")) else []
    summ = dict(updated=st["updated"], bankroll=BANKROLL, strategies={})
    for name in STRATS:
        s = st[name]; tt = [t for t in allt if t["strategy"] == name]
        summ["strategies"][name] = dict(equity=s.get("equity", BANKROLL), pnl=round(s.get("equity", BANKROLL) - BANKROLL, 2),
                                        mode=s.get("mode"), holdings=sorted(s["units"]), trades=len(tt),
                                        wins=sum(t["pnl"] > 0 for t in tt), ticker="".join("W" if t["pnl"] > 0 else "L" for t in tt[-20:]))
    json.dump(summ, open(os.path.join(sd, "summary.json"), "w"), indent=1)
    print(json.dumps(summ))


if __name__ == "__main__":
    main()
