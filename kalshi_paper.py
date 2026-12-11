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
SERIES = ["KXBTC15M", "KXETH15M", "KXSOL15M"]   # XRP/DOGE only ran fav_safe (retired)
CV_COINS = {"KXBTC15M", "KXETH15M", "KXSOL15M"}   # chart_value_3coin fails on XRP/DOGE: fav_safe only there
FEED = {"KXBTC15M": ("BTCUSDT", "BTC-USD"), "KXETH15M": ("ETHUSDT", "ETH-USD"), "KXSOL15M": ("SOLUSDT", "SOL-USD"),
        "KXXRP15M": ("XRPUSDT", "XRP-USD"), "KXDOGE15M": ("DOGEUSDT", "DOGE-USD")}
STRATEGIES = {"fade2": 2, "fade3": 3, "fade4": 4}   # bet against a run of N+ same results
CONTRACTS = 10                             # per pretend bet (about $5 at 50c)
BANKROLL = 100.0                           # paper bankroll PER STRATEGY (each strategy has its own $100)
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


STATUS_SEEN = {}


def settled_markets(series, since, until):
    """Live endpoint, plus the historical one: Kalshi moves settled markets there after a cutoff."""
    seen = {}
    for m in _markets("/markets", series, since, until) + _markets("/historical/markets", series, since, until):
        seen.setdefault(m["ticker"], m)
    out = sorted(seen.values(), key=lambda m: ts(m["close_time"]))
    return out


def _markets(path, series, since, until, any_result=False):
    out, cursor = [], None
    while True:
        # no status filter: Kalshi can take a while to mark windows "settled", but the result is set at close
        try:
            d = get(path, {"series_ticker": series, "min_close_ts": since,
                           "max_close_ts": until, "limit": 1000, "cursor": cursor})
        except Exception as e:
            STATUS_SEEN[f"{path} error"] = str(e)[:80]
            break
        for m in d.get("markets", []):
            if not str(m.get("ticker", "")).startswith(series + "-"):
                continue
            if not (since <= ts(m.get("close_time", "1970-01-01T00:00:00Z")) <= until):
                continue
            k = f"{path}:{m.get('status')}"
            STATUS_SEEN[k] = STATUS_SEEN.get(k, 0) + 1
            if (any_result or m.get("result") in ("yes", "no")) and m.get("open_time") and m.get("close_time"):
                out.append(m)
        cursor = d.get("cursor")
        if not cursor or not d.get("markets"):
            break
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


def window_candles(series, m):
    """Kalshi 1-minute candles for the whole window, sorted by minute end."""
    o, c = ts(m["open_time"]), ts(m["close_time"])
    prm = {"start_ts": o, "end_ts": c, "period_interval": 1}
    try:
        d = get(f"/series/{series}/markets/{m['ticker']}/candlesticks", prm)
    except Exception:
        d = {}
    if not d.get("candlesticks"):   # settled before Kalshi's historical cutoff
        d = get(f"/historical/markets/{m['ticker']}/candlesticks", prm)
    if not DEBUG:
        DEBUG.update({"ticker": m["ticker"], "raw": d})
    return sorted(d.get("candlesticks", []), key=lambda c: c.get("end_period_ts", 0))


def minute_quotes(cands):
    """{minute_end_ts: (yes_bid, yes_ask)} using each minute's closing quote."""
    out = {}
    for c in cands:
        ya, yb = px(c.get("yes_ask"), "close"), px(c.get("yes_bid"), "close")
        if ya is not None and yb is not None and 0 < ya < 1 and 0 < yb < 1:
            out[c.get("end_period_ts", 0)] = (yb, ya)
    return out


def open_quote(m, cands):
    """Kalshi ask at the end of the window's first minute (real Kalshi quotes)."""
    o = ts(m["open_time"])
    for c in cands:
        if c.get("end_period_ts", 0) <= o or c.get("end_period_ts", 0) > o + 180:
            continue
        # quotes at the END of the window's first minute: the book is empty for the first seconds
        # (ask 0.999 / bid 0), so a bot acting in minute one realistically fills at this price
        ya = px(c.get("yes_ask"), "close")
        yb = px(c.get("yes_bid"), "close")
        if ya is None or yb is None or not (0 < ya < 1) or not (0 < yb < 1) or ya - yb > MAX_SPREAD:
            continue
        return {"yes_ask": ya, "no_ask": round(1 - yb, 4), "spread": round(ya - yb, 4)}
    return None


# ---------------- live BTC chart (1-minute candles) ----------------
def btc_1m(start, end, sym=("BTCUSDT", "BTC-USD")):
    """{minute_end_ts: close} for BTC. Binance first, Coinbase as backup."""
    out = {}
    try:
        t = start
        while t < end:
            req = urllib.request.Request(f"https://data-api.binance.vision/api/v3/klines?symbol={sym[0]}&interval=1m"
                                         f"&startTime={t * 1000}&limit=1000", headers=UA)
            k = json.load(urllib.request.urlopen(req, timeout=20))
            if not k:
                break
            for r in k:
                out[r[0] // 1000 + 60] = float(r[4])
            t = k[-1][0] // 1000 + 60
        if out:
            return out
    except Exception:
        pass
    t = start
    while t < end:
        e = min(end, t + 300 * 60)
        iso = lambda x: datetime.fromtimestamp(x, timezone.utc).isoformat()
        req = urllib.request.Request(f"https://api.exchange.coinbase.com/products/{sym[1]}/candles?granularity=60"
                                     f"&start={iso(t)}&end={iso(e)}", headers=UA)
        for r in json.load(urllib.request.urlopen(req, timeout=20)):
            out[int(r[0]) + 60] = float(r[4])
        t = e
    return out


def chart_z(btc, o, t, close):
    """How far BTC has moved since the window opened, in units of the move still possible before close."""
    p0, pt = btc.get(o), btc.get(t)
    if not p0 or not pt:
        return None
    rets = [math.log(btc[x] / btc[x - 60]) for x in range(t - 3600, t, 60) if x in btc and x - 60 in btc]
    if len(rets) < 30:
        return None
    mu = sum(rets) / len(rets)
    sig = math.sqrt(sum((r - mu) ** 2 for r in rets) / (len(rets) - 1)) or 1e-6
    rem = max(1, (close - t) // 60)
    return math.log(pt / p0) / (sig * math.sqrt(rem))


def p_yes(model, z):
    x = model["a"] + model["b"] * z
    return 1 / (1 + math.exp(-max(-30, min(30, x))))


# your method: buy the likely side when it pays under 1.76x and the chart backs it,
# cash out at +$1 (up to $1.50 if it jumps), hold to the end only when 85%+ sure, stop if it turns
SC = {"min_price": 0.57, "max_price": 0.80, "edge": 0.06, "stake": 12.0, "take": 1.00,
      "hold_conf": 0.85, "stop_conf": 0.35, "first_min": 2, "last_min": 10}


def scalp(m, quotes, btc, model):
    o, c = ts(m["open_time"]), ts(m["close_time"])
    for k in range(SC["first_min"], SC["last_min"] + 1):
        t = o + 60 * k
        q, z = quotes.get(t), chart_z(btc, o, t, c)
        if not q or z is None or q[1] - q[0] > MAX_SPREAD:
            continue
        py = p_yes(model, z)
        side = "yes" if py >= 0.5 else "no"
        conf = py if side == "yes" else 1 - py
        ask = q[1] if side == "yes" else round(1 - q[0], 4)
        if not (SC["min_price"] <= ask <= SC["max_price"]) or conf - ask < SC["edge"]:
            continue
        n = int(SC["stake"] // ask)
        cost = round(n * ask + fee(n, ask), 2)
        hold = conf >= SC["hold_conf"]
        for j in range(k + 1, (c - o) // 60):
            tj = o + 60 * j
            qj, zj = quotes.get(tj), chart_z(btc, o, tj, c)
            if not qj:
                continue
            bid = qj[0] if side == "yes" else round(1 - qj[1], 4)
            val = round(n * bid - fee(n, bid), 2)
            cj = None if zj is None else (p_yes(model, zj) if side == "yes" else 1 - p_yes(model, zj))
            if not hold and val - cost >= SC["take"]:
                return dict(side=side, price=ask, contracts=n, cost=cost, pnl=round(val - cost, 2), entry_min=k,
                            exit=f"cash out +${val - cost:.2f} at {bid:.2f} (min {j})", conf=round(conf, 3))
            if cj is not None and cj < SC["stop_conf"]:
                return dict(side=side, price=ask, contracts=n, cost=cost, pnl=round(val - cost, 2), entry_min=k,
                            exit=f"stop: chart turned, sold at {bid:.2f} (min {j})", conf=round(conf, 3))
        won = side == m["result"]
        return dict(side=side, price=ask, contracts=n, cost=cost, pnl=round((n if won else 0) - cost, 2), entry_min=k,
                    exit=("held to end (85%+ sure)" if hold else "no cash-out hit, held to end") + (" WON" if won else " LOST"),
                    conf=round(conf, 3))
    return None


# chart-value (from the real-Kalshi-price lab, 2026-12-10): in minutes 2-8, if the BTC chart says a side
# priced 30-60c is worth 10c+ more than its ask (after fee), buy it one minute later and hold to the end.
CV = {"k0": 2, "k1": 8, "edge": 0.10, "pmin": 0.30, "pmax": 0.60, "delay": 1, "stake": 12.0}
RETIRED = {"my_method", "fade2", "fade3", "fade4", "chart_value_longshot",
           "chart_value", "chart_value_hf", "chart_value_3coin", "fav_safe"}   # 2026-12-10 user: only CVL + CVLX3   # longshot -> renamed CVL with a fresh $100   # stopped 2026-12-10 after the real-price lab; history kept


def ncdf(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


# high-frequency version (strategy-lab thread, 2026-12-10): minutes 2-13, 30-70c, edge 6c, up to 3 bets a window
CV_HF = {"k0": 2, "k1": 13, "edge": 0.06, "pmin": 0.30, "pmax": 0.70, "delay": 1, "stake": 12.0, "max_bets": 3}


# 3-coin version (strategy-lab thread, 2026-12-10): BTC, ETH, SOL; minutes 2-13, 30-70c, edge 8c, ONE bet a window
CV_3C = {"k0": 2, "k1": 13, "edge": 0.08, "pmin": 0.30, "pmax": 0.70, "delay": 1, "stake": 12.0, "max_bets": 1}


# longshot variant (strategy-lab, 2026-12-10): same as 3coin, but only if the k+1 fill is 10-30c
CV_LS = dict(CV_3C, fill_min=0.10, fill_max=0.30)
CV_LS3 = dict(CV_3C, fill_min=0.10, fill_max=0.40)   # CVL_3x: wider fill band (2.5x-10x payouts)
# J300 (user, 2026-12-11): CVLX3 rules, $2 a bet, ONE bet per 15-min window across BTC/ETH/SOL (highest edge wins).
# Lab (tradelab/cvlx3_fixes_2026-12-11): from $100 this survived (4.5% bust, +$374/61d); $12 stakes busted.
CV_J = dict(CV_LS3, stake=2.0)
# J330 (user's name; first called J300 2%, 2026-12-11): same signal, 1 bet per window, but the FIRST signal in the window (earliest fill minute,
# ties -> biggest edge), as a live bot would see it; stake = 2% of its current balance, min $1.
# Lab: tradelab/rival_j300_2026-12-11/VERDICT.md (+$584/61d, low $45, 2.1% bust vs J300 live-possible +$283, 7.2%).
J2_KEY, J2_FRAC = "ALL:J330", 0.02   # was "ALL:J300 2%"; user renamed it J330


def j2_size(b, bal, result):
    """Re-size a CV_J signal to 2% of balance (min $1). None if under 1 bet."""
    n = int(max(1.0, J2_FRAC * bal) // b["price"])
    if n < 1:
        return None
    cost = round(n * b["price"] + fee(n, b["price"]), 2)
    won = result is not None and b["side"] == result
    return dict(b, contracts=n, cost=cost, pnl=round((n if won else 0) - cost, 2))


def chart_value(m, quotes, btc, cfg=None):
    """Returns a list of bets (empty if none)."""
    cfg = cfg or CV
    out = []
    o = ts(m["open_time"])
    rets = [math.log(btc[t] / btc[t - 60]) for t in range(o - 3600, o, 60) if t in btc and t - 60 in btc]
    if len(rets) <= 30 or o not in btc:
        return out
    mu = sum(rets) / len(rets)
    sig = math.sqrt(sum((r - mu) ** 2 for r in rets) / len(rets))
    if sig <= 0:
        return out
    for k in range(cfg["k0"], cfg["k1"] + 1):
        if len(out) >= cfg.get("max_bets", 1):
            break
        q, bk = quotes.get(o + 60 * k), btc.get(o + 60 * k)
        if not q or q[1] - q[0] > MAX_SPREAD or not bk:
            continue
        f = ncdf(math.log(bk / btc[o]) / (sig * math.sqrt(max(1, 15 - k))))
        for side, ask, pr in (("yes", q[1], f), ("no", round(1 - q[0], 4), 1 - f)):
            if cfg["pmin"] <= ask <= cfg["pmax"] and pr - ask - fee(1, ask) >= cfg["edge"]:
                kk = k + cfg["delay"]
                qq = quotes.get(o + 60 * kk)
                if kk > 14 or not qq or qq[1] - qq[0] > MAX_SPREAD:
                    if cfg.get("max_bets", 1) == 1:
                        return out
                    break
                buy = qq[1] if side == "yes" else round(1 - qq[0], 4)
                if "fill_min" in cfg and not (cfg["fill_min"] <= buy <= cfg["fill_max"]):
                    return out   # longshot variant: only take fills priced 10-30c; no second try
                n = int(cfg["stake"] // buy)
                if n < 1:
                    break
                cost = round(n * buy + fee(n, buy), 2)
                won = side == m["result"]
                out.append(dict(side=side, price=buy, contracts=n, cost=cost, pnl=round((n if won else 0) - cost, 2),
                            edge=round(pr - ask, 4), k=kk,
                            why=f"min {k}: chart says {side} worth {pr:.2f}, ask {ask:.2f}; bought min {kk} at {buy:.2f}, held to end"))
                break
        if out and cfg.get("max_bets", 1) == 1:
            break
    return out


# fav_safe (strategy-lab Round 6, 2026-12-10): minute 10 only, favourite priced 90-97c, chart agrees by >= fee
FS = {"k": 10, "pmin": 0.90, "pmax": 0.97, "stake": 12.0}


def fav_safe(m, quotes, btc):
    o = ts(m["open_time"])
    rets = [math.log(btc[t] / btc[t - 60]) for t in range(o - 3600, o, 60) if t in btc and t - 60 in btc]
    t = o + 60 * FS["k"]
    q = quotes.get(t)
    if len(rets) <= 30 or o not in btc or t not in btc or not q or q[1] - q[0] > MAX_SPREAD:
        return []
    mu = sum(rets) / len(rets)
    sig = math.sqrt(sum((r - mu) ** 2 for r in rets) / len(rets))
    if sig <= 0:
        return []
    f = ncdf(math.log(btc[t] / btc[o]) / (sig * math.sqrt(15 - FS["k"])))
    side = "yes" if q[0] + q[1] > 1 else "no"
    ask = q[1] if side == "yes" else round(1 - q[0], 4)
    pr = f if side == "yes" else 1 - f
    if not (FS["pmin"] <= ask <= FS["pmax"]) or pr < ask + fee(1, ask):
        return []
    n = int(FS["stake"] // ask)
    cost = round(n * ask + fee(n, ask), 2)
    won = side == m.get("result")
    return [dict(side=side, price=ask, contracts=n, cost=cost, pnl=round((n if won else 0) - cost, 2),
                 why=f"min 10: favourite {side} at {ask:.2f}, chart says {pr:.2f}; bought min 10 at {ask:.2f}, held to end")]


def plans_for(series):
    p = [(f"{series}:fav_safe", fav_safe)]
    if series in CV_COINS:
        p.append((f"{series}:chart_value_3coin", lambda m, q, b: chart_value(m, q, b, CV_3C)))
        p.append(("ALL:CVL", lambda m, q, b: chart_value(m, q, b, CV_LS)))   # CVL: one shared $100 across BTC/ETH/SOL
        p.append(("ALL:CVLX3", lambda m, q, b: chart_value(m, q, b, CV_LS3)))   # wider-band CVL, its own shared $100
    if series == "KXBTC15M":
        p += [(f"{series}:chart_value", lambda m, q, b: chart_value(m, q, b, CV)),
              (f"{series}:chart_value_hf", lambda m, q, b: chart_value(m, q, b, CV_HF))]
    return [(key, fn) for key, fn in p if key.split(":")[1] not in RETIRED]


# ---------------- learning ----------------
def fit(rows):
    a, b = 0.0, 1.7
    for _ in range(25):   # Newton steps for 2-parameter logistic regression
        ga = gb = haa = hab = hbb = 0.0
        for z, y in rows:
            p = 1 / (1 + math.exp(-max(-30, min(30, a + b * z))))
            w = p * (1 - p)
            ga += y - p; gb += (y - p) * z
            haa += w; hab += w * z; hbb += w * z * z
        det = haa * hbb - hab * hab + 1e-9
        a += (hbb * ga - hab * gb) / det
        b += (haa * gb - hab * ga) / det
    return {"a": round(a, 4), "b": round(b, 4)}


def logloss(model, rows):
    e = 1e-6
    return sum(-(y * math.log(max(e, p_yes(model, z))) + (1 - y) * math.log(max(e, 1 - p_yes(model, z))))
               for z, y in rows) / max(1, len(rows))


def learn(st, feat_path):
    """Re-fit on older windows, test on the newest 30% it never saw. Keep only if it predicts better."""
    if not os.path.exists(feat_path):
        return None
    rows = [(r["z"], r["y"]) for r in map(json.loads, open(feat_path))][-6000:]
    if len(rows) < 300:
        return f"learning: {len(rows)}/300 chart samples before first re-fit"
    cut = int(len(rows) * 0.7)
    new = fit(rows[:cut])
    old_ll, new_ll = logloss(st["model"], rows[cut:]), logloss(new, rows[cut:])
    if new_ll < old_ll - 0.002:
        st["model"] = new
        st.setdefault("model_log", []).append({"t": int(time.time()), "model": new, "unseen_logloss": round(new_ll, 4),
                                               "old": round(old_ll, 4)})
        return f"learning: adopted {new} (unseen log-loss {old_ll:.4f} -> {new_ll:.4f})"
    return f"learning: kept {st['model']} (new fit not better on unseen windows)"


def can_afford(st, key, cost):
    a = st["stats"].get(key)
    return BANKROLL + (a["pnl"] if a else 0) >= cost


def jl(path, row):
    with open(path, "a") as f:
        f.write(json.dumps(row) + "\n")


def main(state_dir):
    d = os.path.join(state_dir, "kalshi")
    os.makedirs(d, exist_ok=True)
    sp = os.path.join(d, "state.json")
    st = json.load(open(sp)) if os.path.exists(sp) else {}
    if st.get("v") != 6:   # v1-v3 pricing bug; v4 24h backfill test; v5 multi-strategy; v6 = CVL + CVLX3 only, fresh $100 each
        st = {"v": 6, "series": {}, "stats": {}, "model": st.get("model", {"a": 0.0, "b": 1.7}),
              "start": int(time.time()) - 900}
        for f in ("markets.jsonl", "bets.jsonl"):
            if os.path.exists(os.path.join(d, f)):   # keep old logs, start the totals fresh
                os.replace(os.path.join(d, f), os.path.join(d, f.replace(".jsonl", f"_old_v{st.get('v', 1)}.jsonl")))
    if "ALL:J300 2%" in st.get("stats", {}):   # renamed J300 2% -> J330 (user's name), keep history
        st["stats"]["ALL:J330"] = st["stats"].pop("ALL:J300 2%")
        bp1 = os.path.join(d, "bets.jsonl")
        if os.path.exists(bp1):
            open(bp1, "w").write(open(bp1).read().replace('"strategy": "ALL:J300 2%"', '"strategy": "ALL:J330"'))
    if "ALL:CVL_3x" in st.get("stats", {}):   # renamed CVL_3x -> CVLX3 (user's name), keep history
        st["stats"]["ALL:CVLX3"] = st["stats"].pop("ALL:CVL_3x")
        bp0 = os.path.join(d, "bets.jsonl")
        if os.path.exists(bp0):
            txt = open(bp0).read().replace('"strategy": "ALL:CVL_3x"', '"strategy": "ALL:CVLX3"')
            open(bp0, "w").write(txt)
    now = int(time.time())
    notes = []
    feeds = {}
    for series, sym in FEED.items():
        if series not in SERIES:
            continue
        try:
            feeds[series] = btc_1m(now - LOOKBACK_H * 3600 - 7200, now, sym)
        except Exception as e:
            feeds[series] = {}; notes.append(f"{sym[0]} chart: {e}")
    feat_path = os.path.join(d, "features.jsonl")
    st["stats"].setdefault("ALL:J300", {"bets": 0, "wins": 0, "pnl": 0.0, "cost": 0.0, "be_sum": 0.0})
    j_used = set(st.setdefault("j300_used", []))   # window open times J300 already bet (1 per window)
    j_best = {}   # open time -> best candidate across coins this run
    st["stats"].setdefault(J2_KEY, {"bets": 0, "wins": 0, "pnl": 0.0, "cost": 0.0, "be_sum": 0.0})
    j2_used = set(st.setdefault("j2_used", []))
    j2_first = {}   # open time -> first signal across coins (earliest fill minute, then edge)
    for series in SERIES:
        btc = feeds.get(series, {})   # this coin's 1-minute chart
        s = st["series"].setdefault(series, {"last_close": 0, "results": [], "n": 0})
        since = max(s["last_close"] + 1, now - LOOKBACK_H * 3600, st.get("start", 0))
        try:
            if not s["results"]:   # fresh start: learn the recent streak without betting on it
                for pm in settled_markets(series, since - 7200, since - 1)[-20:]:
                    s["results"].append({"close": ts(pm["close_time"]), "r": pm["result"]})
                if s["results"]:
                    s["last_close"] = max(s["last_close"], s["results"][-1]["close"])
                    since = s["last_close"] + 1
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
                cands = window_candles(series, m)
            except Exception as e:
                cands, notes = [], notes + [f"{m['ticker']}: quote {e}"]
            q, quotes = open_quote(m, cands), minute_quotes(cands)
            o, cl = ts(m["open_time"]), ts(m["close_time"])
            for k in ((2, 5, 8) if series == "KXBTC15M" else ()):   # chart samples for learning (BTC)
                z = chart_z(btc, o, o + 60 * k, cl)
                if z is not None:
                    jl(feat_path, {"ticker": m["ticker"], "min": k, "z": round(z, 4), "y": int(res == "yes")})
            s["n"] = s.get("n", 0) + 1
            mine = s["n"] % 3 == 0          # every 3rd window: your method; the other 2: streak reversal
            row = {"series": series, "ticker": m["ticker"], "open": m["open_time"], "close": m["close_time"],
                   "result": res, "streak": streak, "streak_side": last, "quote": q}
            jl(os.path.join(d, "markets.jsonl"), row)
            if quotes and btc:
              for key, fn in plans_for(series):
               for b in fn(m, quotes, btc):
                if can_afford(st, key, b["cost"]):
                    won = b["pnl"] > 0
                    jl(os.path.join(d, "bets.jsonl"), {
                        "strategy": key, "ticker": m["ticker"], "open": m["open_time"], "side": b["side"],
                        "price": b["price"], "contracts": b["contracts"], "fee": None, "cost": b["cost"],
                        "result": res, "won": won, "pnl": b["pnl"], "why": b["why"]})
                    a = st["stats"].setdefault(key, {"bets": 0, "wins": 0, "pnl": 0.0, "cost": 0.0, "be_sum": 0.0})
                    a["bets"] += 1; a["wins"] += won; a["pnl"] = round(a["pnl"] + b["pnl"], 2)
                    a["cost"] = round(a["cost"] + b["cost"], 2); a["be_sum"] = round(a["be_sum"] + b["price"], 4)
            if "J300" not in RETIRED and series in CV_COINS and quotes and btc and m["open_time"] not in j_used:
                for b in chart_value(m, quotes, btc, CV_J):
                    c = j_best.get(m["open_time"])
                    if not c or b["edge"] > c["b"]["edge"]:
                        j_best[m["open_time"]] = {"b": b, "m": m, "series": series}
            if "J330" not in RETIRED and series in CV_COINS and quotes and btc and m["open_time"] not in j2_used:
                for b in chart_value(m, quotes, btc, CV_J):
                    c = j2_first.get(m["open_time"])
                    if not c or (b["k"], -b["edge"]) < (c["b"]["k"], -c["b"]["edge"]):
                        j2_first[m["open_time"]] = {"b": b, "m": m}
            if "my_method" not in RETIRED and mine and quotes and btc:
                b = scalp(m, quotes, btc, st["model"])
                if b and can_afford(st, f"{series}:my_method", b["cost"]):
                    won = b["pnl"] > 0
                    jl(os.path.join(d, "bets.jsonl"), {
                        "strategy": f"{series}:my_method", "ticker": m["ticker"], "open": m["open_time"],
                        "side": b["side"], "price": b["price"], "contracts": b["contracts"], "fee": None,
                        "cost": b["cost"], "result": res, "won": won, "pnl": b["pnl"], "exit": b["exit"],
                        "why": f"chart {int(b['conf'] * 100)}% {b['side']}, bought at {b['price']:.2f} "
                               f"({1 / b['price']:.2f}x) in min {b['entry_min']}; {b['exit']}"})
                    a = st["stats"].setdefault(f"{series}:my_method", {"bets": 0, "wins": 0, "pnl": 0.0, "cost": 0.0, "be_sum": 0.0})
                    a["bets"] += 1; a["wins"] += won; a["pnl"] = round(a["pnl"] + b["pnl"], 2)
                    a["cost"] = round(a["cost"] + b["cost"], 2); a["be_sum"] = round(a["be_sum"] + b["price"], 4)
            if q and not mine:
                for name, k in STRATEGIES.items():
                    if name in RETIRED or streak < k:
                        continue
                    side = "no" if last == "yes" else "yes"       # bet the run breaks
                    price = q["yes_ask"] if side == "yes" else q["no_ask"]
                    f = fee(CONTRACTS, price)
                    cost = round(CONTRACTS * price + f, 2)
                    if not can_afford(st, f"{series}:{name}", cost):
                        continue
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
    for ot in sorted(j_best):   # J300: one $2 bet per window, the coin with the biggest chart edge
        c = j_best[ot]; b, m = c["b"], c["m"]
        if not can_afford(st, "ALL:J300", b["cost"]):
            continue
        won = b["pnl"] > 0
        jl(os.path.join(d, "bets.jsonl"), {
            "strategy": "ALL:J300", "ticker": m["ticker"], "open": m["open_time"], "side": b["side"],
            "price": b["price"], "contracts": b["contracts"], "fee": None, "cost": b["cost"],
            "result": m["result"], "won": won, "pnl": b["pnl"], "why": b["why"] + f" (best of 3 coins, edge {b['edge']:.2f})"})
        a = st["stats"]["ALL:J300"]
        a["bets"] += 1; a["wins"] += won; a["pnl"] = round(a["pnl"] + b["pnl"], 2)
        a["cost"] = round(a["cost"] + b["cost"], 2); a["be_sum"] = round(a["be_sum"] + b["price"], 4)
        j_used.add(ot)
    st["j300_used"] = sorted(j_used)[-200:]
    for ot in sorted(j2_first):   # J300 2%: first signal in the window, 2% of balance
        m = j2_first[ot]["m"]
        a = st["stats"][J2_KEY]
        j2_used.add(ot)   # the window is used even if the bet is too small, like the lab
        b = j2_size(j2_first[ot]["b"], BANKROLL + a["pnl"], m["result"])
        if not b or not can_afford(st, J2_KEY, b["cost"]):
            continue
        won = b["pnl"] > 0
        jl(os.path.join(d, "bets.jsonl"), {
            "strategy": J2_KEY, "ticker": m["ticker"], "open": m["open_time"], "side": b["side"],
            "price": b["price"], "contracts": b["contracts"], "fee": None, "cost": b["cost"],
            "result": m["result"], "won": won, "pnl": b["pnl"],
            "why": b["why"] + f" (first signal of 3 coins, 2% of ${BANKROLL + a['pnl']:.2f})"})
        a["bets"] += 1; a["wins"] += won; a["pnl"] = round(a["pnl"] + b["pnl"], 2)
        a["cost"] = round(a["cost"] + b["cost"], 2); a["be_sum"] = round(a["be_sum"] + b["price"], 4)
    st["j2_used"] = sorted(j2_used)[-200:]
    notes.append(f"market statuses seen: {STATUS_SEEN}")
    # bets already triggered in windows that are still open (for the live page); overwritten every run
    open_rows = []
    j_open = {}
    j2_open = {}
    for series in SERIES:
        btc = feeds.get(series, {})
        if not btc:
            continue
        try:
            for m in _markets("/markets", series, now, now + 1800, any_result=True):
                o = ts(m["open_time"])
                if o > now or ts(m["close_time"]) <= now:
                    continue
                d0 = get(f"/series/{series}/markets/{m['ticker']}/candlesticks",
                         {"start_ts": o, "end_ts": now, "period_interval": 1})
                quotes = minute_quotes(sorted(d0.get("candlesticks", []), key=lambda c: c.get("end_period_ts", 0)))
                quotes = {t: q for t, q in quotes.items() if t <= now}
                mm = dict(m, result=None)
                if "J300" not in RETIRED and series in CV_COINS and m["open_time"] not in j_used:
                    for b in chart_value(mm, quotes, btc, CV_J):
                        c = j_open.get(m["open_time"])
                        if not c or b["edge"] > c[1]["edge"]:
                            j_open[m["open_time"]] = (m, b)
                if "J330" not in RETIRED and series in CV_COINS and m["open_time"] not in j2_used:
                    for b in chart_value(mm, quotes, btc, CV_J):
                        c = j2_open.get(m["open_time"])
                        if not c or (b["k"], -b["edge"]) < (c[1]["k"], -c[1]["edge"]):
                            j2_open[m["open_time"]] = (m, b)
                for key, fn in plans_for(series):
                    for b in fn(mm, quotes, btc):
                        open_rows.append({"strategy": key, "ticker": m["ticker"], "open": m["open_time"],
                                          "side": b["side"], "price": b["price"], "contracts": b["contracts"],
                                          "cost": b["cost"], "why": b["why"], "status": "open",
                                          "placed_at": datetime.now(timezone.utc).isoformat(timespec="seconds")})
        except Exception as e:
            notes.append(f"{series} open-window check: {e}")
    for m, b in j_open.values():
        open_rows.append({"strategy": "ALL:J300", "ticker": m["ticker"], "open": m["open_time"],
                          "side": b["side"], "price": b["price"], "contracts": b["contracts"],
                          "cost": b["cost"], "why": b["why"] + " (best of 3 coins)", "status": "open",
                          "placed_at": datetime.now(timezone.utc).isoformat(timespec="seconds")})
    for m, b in j2_open.values():
        b = j2_size(b, BANKROLL + st["stats"][J2_KEY]["pnl"], None)
        if b:
            open_rows.append({"strategy": J2_KEY, "ticker": m["ticker"], "open": m["open_time"],
                              "side": b["side"], "price": b["price"], "contracts": b["contracts"],
                              "cost": b["cost"], "why": b["why"] + " (first signal, 2% of balance)", "status": "open",
                              "placed_at": datetime.now(timezone.utc).isoformat(timespec="seconds")})
    with open(os.path.join(d, "open.jsonl"), "w") as f:
        for r in open_rows:
            f.write(json.dumps(r) + "\n")
    try:
        msg = learn(st, feat_path)
        if msg:
            notes.append(msg)
    except Exception as e:
        notes.append(f"learning error: {e}")
    json.dump(st, open(sp, "w"), indent=1)
    if DEBUG:
        json.dump(DEBUG, open(os.path.join(d, "debug_candles.json"), "w"), indent=1)
    # summary for the phone widget
    strat = {}
    off = lambda k: k.split(":")[1] in RETIRED or (k.split(":")[0] not in SERIES and k.split(":")[0] != "ALL")
    act = {k: a for k, a in st["stats"].items() if not off(k)}
    for k, a in st["stats"].items():
        strat[k] = {"bets": a["bets"], "win_pct": round(100 * a["wins"] / a["bets"], 1) if a["bets"] else None,
                    "breakeven_pct": round(100 * a["be_sum"] / a["bets"], 1) if a["bets"] else None,
                    "pnl": a["pnl"], "bankroll": BANKROLL, "balance": round(BANKROLL + a["pnl"], 2),
                    "retired": off(k)}
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    bets_today = pnl_today = 0
    last_bet, wins, be, recent, days, weeks = None, 0, 0.0, {}, {}, {}
    bp = os.path.join(d, "bets.jsonl")
    if os.path.exists(bp):
        for line in open(bp):
            b = json.loads(line)
            day = b["open"][:10]
            wk = datetime.fromisoformat(day).strftime("%G-W%V")
            dd = days.setdefault(b["strategy"], {}); dd[day] = dd.get(day, 0) + b["pnl"]
            ww = weeks.setdefault(b["strategy"], {}); ww[wk] = ww.get(wk, 0) + b["pnl"]
            if b["strategy"] not in act:
                continue
            if b["open"][:10] == today:
                bets_today += 1; pnl_today += b["pnl"]
            wins += b["won"]; be += b["cost"] / b["contracts"]; last_bet = b
            recent.setdefault(b["strategy"], []).append("W" if b["won"] else "L")
    for k in strat:
        dd, ww = days.get(k, {}), weeks.get(k, {})
        strat[k]["days_green"] = f"{sum(v > 0 for v in dd.values())}/{len(dd)}"
        strat[k]["weeks_green"] = f"{sum(v > 0 for v in ww.values())}/{len(ww)}"
    tot = round(sum(a["pnl"] for a in act.values()), 2)
    nb = sum(a["bets"] for a in act.values())
    summary = {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "bankroll": BANKROLL * max(1, len(act)),
               "balance": round(BANKROLL * max(1, len(act)) + tot, 2), "pnl": tot, "bets": nb,
               "win_pct": round(100 * wins / max(1, nb), 1), "breakeven_pct": round(100 * be / max(1, nb), 1),
               "active": sorted(set(act) | {"ALL:CVL", "ALL:CVLX3", "ALL:J300", J2_KEY}),
               "last_bet": last_bet, "bets_today_utc": bets_today, "pnl_today_utc": round(pnl_today, 2), "strategies": strat, "ticker": {k: "".join(v[-10:]) for k, v in recent.items()},
               "recent": "".join(recent.get("KXBTC15M:chart_value", []))[-12:],
               "model": st["model"], "notes": notes}
    json.dump(summary, open(os.path.join(d, "summary.json"), "w"), indent=1)
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "state")
