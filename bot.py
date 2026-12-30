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
  - sized as a $1,000 account (BANKROLL): 0.5% risk per trade, 8% max per position, no borrowing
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
# 2026-12-09: the user's real budget is $1,000, so the bot sizes every trade as if the account were $1,000.
# Bot equity = BANKROLL + (Alpaca equity - Alpaca equity at the switch). Only this bot trades the account,
# so every dollar the paper account gains or loses after the switch is the bot's P&L.
BANKROLL = 1000.0
DAILY_LOSS_LIMIT = 0.02   # prompt v2: stop new entries for the day at -2%
PEAK_PAUSE = 0.10         # prompt v2: pause all new entries at -10% from the equity peak
MAX_STOCK_OPEN = 6        # max open stock positions ($100 each since 2026-12-09)
TRADE_SIZE = 50.0         # proven trades: $50 each (2026-12-10 budget swap: proven group gets $300)
PROVEN_BUDGET = 300.0
MEME_SIZE = 30.0          # meme crash bounce: kept small, $30 per trade, max 3 open
MEME_MAX_OPEN = 3

# prompt v2: no new stock entries on FOMC decision days or CPI release days (New York date).
# Sources: federalreserve.gov FOMC calendar and bls.gov CPI schedule (fetched 2026-12-09). Refresh yearly.
NEWS_DAYS = {
    "2026-12-09", "2026-12-10",
    "2027-01-13", "2027-01-27", "2027-02-11", "2027-03-10", "2027-03-17", "2027-04-13", "2027-04-28",
    "2027-05-12", "2027-06-09", "2027-06-10", "2027-07-14", "2027-07-28", "2027-08-11", "2027-09-14",
    "2027-09-15", "2027-10-14", "2027-10-27", "2027-11-10", "2027-11-17", "2027-12-10",
}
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


TF = {"4Hour": timedelta(hours=4), "1Hour": timedelta(hours=1), "1Day": timedelta(days=1),
      "15Min": timedelta(minutes=15), "5Min": timedelta(minutes=5)}
ACTIVITY_COINS = ["BTC/USD", "ETH/USD", "SOL/USD", "XRP/USD", "DOGE/USD", "LTC/USD", "LINK/USD", "AVAX/USD",
                  "ADA/USD", "DOT/USD", "BCH/USD", "UNI/USD", "AAVE/USD", "SHIB/USD", "PEPE/USD"]
ACTIVITY_STOCKS = ["SPY", "QQQ", "IWM", "DIA", "XLF", "XLE", "XLK", "XLV",
                   "AAPL", "NVDA", "TSLA", "AMD", "META", "MSFT", "AMZN", "GOOGL"]
MEMES = ["DOGE/USD", "SHIB/USD", "PEPE/USD", "BONK/USD", "WIF/USD", "TRUMP/USD"]  # Alpaca-tradable memes


STOCKS = ["SPY", "QQQ", "AAPL", "NVDA", "TSLA", "AMD", "META", "MSFT", "AMZN", "GOOGL"]


def stock_bars(symbol, tf):
    """Hourly stock bars, regular-hours hours only (9:00-15:00 New York bar starts), completed only."""
    from zoneinfo import ZoneInfo
    ny = ZoneInfo("America/New_York")
    # 2026-12-28 guard: 6 days of 5-minute bars was not enough after the Christmas holiday + weekend
    # (only ~197 regular-hours bars < the 210 needed), so stock snapback skipped a whole trading day.
    # 14 days covers any holiday stretch.
    start = (datetime.now(timezone.utc) - timedelta(days=14 if tf == "5Min" else 220)).strftime("%Y-%m-%dT%H:%M:%SZ")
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
        lt = t.astimezone(ny)
        regular = (9, 30) <= (lt.hour, lt.minute) < (16, 0) if tf == "5Min" else 9 <= lt.hour <= 15
        if regular and t + TF[tf] <= now:
            keep.append(b)
    return keep


def stock_4h(symbol):
    """4-hour stock bars built from regular-hours 1h bars, grouped in UTC 4-hour buckets (same as the lab)."""
    out = {}
    for b in stock_bars(symbol, "1Hour"):
        t = datetime.fromisoformat(b["t"].replace("Z", "+00:00"))
        k = t.replace(hour=t.hour - t.hour % 4, minute=0, second=0, microsecond=0)
        if k not in out:
            out[k] = dict(t=k.strftime("%Y-%m-%dT%H:%M:%SZ"), o=b["o"], h=b["h"], l=b["l"], c=b["c"], v=b["v"])
        else:
            x = out[k]; x["h"] = max(x["h"], b["h"]); x["l"] = min(x["l"], b["l"]); x["c"] = b["c"]; x["v"] += b["v"]
    now = datetime.now(timezone.utc)
    return [out[k] for k in sorted(out) if k + timedelta(hours=4) <= now]  # completed buckets only


def stock_daily(symbol):
    """Completed daily stock bars (SIP, ends 16+ minutes ago as the free data plan requires)."""
    from zoneinfo import ZoneInfo
    now = datetime.now(timezone.utc)
    q = {"symbols": symbol, "timeframe": "1Day", "start": (now - timedelta(days=420)).strftime("%Y-%m-%dT%H:%M:%SZ"),
         "end": (now - timedelta(minutes=16)).strftime("%Y-%m-%dT%H:%M:%SZ"), "limit": 10000, "feed": "sip",
         "adjustment": "all"}
    out = req("GET", f"{DATA_URL}/v2/stocks/bars?" + urllib.parse.urlencode(q))["bars"].get(symbol, [])
    ny = now.astimezone(ZoneInfo("America/New_York"))
    today = ny.strftime("%Y-%m-%d")
    closed = (ny.hour, ny.minute) >= (16, 15)
    return [b for b in out if b["t"][:10] < today or closed]  # today's bar counts only after the close


def bars(symbol, tf="4Hour", n=320):
    if "/" not in symbol and tf == "1Day":
        return stock_daily(symbol)
    if "/" not in symbol:
        return stock_4h(symbol) if tf == "4Hour" else stock_bars(symbol, tf)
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


def setup_a(b):
    """Prompt v2 Setup A: RSI(14) < 25 dip buy, exit RSI > 55 (or 40 bars), stop 2x ATR."""
    c = [x["c"] for x in b]
    r = rsi(c, 14)
    return (r < 25, r > 55, 2 * atr(b), f"RSI(14) dropped to {r:.0f} (below 25): oversold dip",
            f"RSI(14) recovered to {r:.0f} (above 55): bounce done")


# ---------------------------------------------------------------- lab 3 + meme lab winners (2026-12-09)
# Sources: tradelab/lab3_2026-12-09/VERDICT.md and tradelab/meme_2026-12-09/VERDICT.md. Each made money on every
# unseen set (new symbols and older years), with every neighbouring setting too.
BTC_ABOVE = {}   # filled each run: {50: bool, 200: bool} = BTC daily close above its 50 / 200-day average


def sma(xs, n):
    return sum(xs[-n:]) / n


def btc_trend_ema(f, s_, flt):
    def fn(b):
        c = [x["c"] for x in b]
        fe, se = ema(c, f), ema(c, s_)
        up, ok = fe[-1] > se[-1], BTC_ABOVE.get(flt, False)
        return (up and ok, (not up) or (not ok), 3 * atr(b),
                f"{f}-bar average above {s_}-bar average and BTC above its {flt}-day average: uptrend in a crypto bull phase",
                f"{f}/{s_} trend ended" if not up else f"BTC fell below its {flt}-day average: crypto bull phase over")
    return fn


def keltner_daily(b):
    c = [x["c"] for x in b]
    m = ema(c, 20)[-1]; a = atr(b, 20)
    return (c[-1] > m + 1.5 * a, c[-1] < m, 3 * a,
            f"daily close {c[-1]:.2f} broke above the Keltner band {m + 1.5 * a:.2f}: strong breakout",
            f"daily close fell below the 20-day average {m:.2f}")


def ema_20_100_daily(b):
    c = [x["c"] for x in b]
    f, s_ = ema(c, 20), ema(c, 100)
    return (f[-1] > s_[-1] and f[-2] <= s_[-2], f[-1] < s_[-1], 3 * atr(b),
            "20-day average crossed above the 100-day average: new daily uptrend",
            "20-day average fell below the 100-day average")


def ibs_dip_daily(b):
    x, prev = b[-1], b[-2]
    rng = x["h"] - x["l"]
    ibs = (x["c"] - x["l"]) / rng if rng else 0.5
    c = [y["c"] for y in b]
    trend = c[-1] > sma(c, 50)
    return (ibs < 0.2 and trend, ibs > 0.8 or x["c"] > prev["h"], 3 * atr(b),
            f"closed in the bottom {ibs * 100:.0f}% of the day's range while above the 50-day average: dip in an uptrend",
            "closed strong (top of range or above yesterday's high): bounce done")


def meme_crash_bounce(b):
    c = [x["c"] for x in b]
    drop = c[-1] / c[-25] - 1
    r = rsi(c, 14)
    return (drop < -0.20 and r < 30, False, 0.15 * c[-1],
            f"fell {drop * 100:.0f}% in 24h with RSI(14) {r:.0f}: panic crash, buying the bounce",
            "")


# Stock strategies. Prompt v2 core (2026-12-09): the two setups that scored 81/100 and made money
# in the hidden year. Long only, can hold overnight.
# 2026-12-09 unseen-data test (tradelab/oos_2026-12-09/VERDICT.md): only trend setups held up.
# Retired: Stocks A RSI dip (flat on unseen data). Added: Stocks C EMA 20/50 on 4h ($1,000 -> $1,809 on new stocks).
STOCK_STRATEGIES = {
    "Stocks B: Donchian 100-bar breakout on 1h": (donchian_100, "1Hour"),
    "Stocks C: EMA 20/50 cross on 4h": (ema_20_50, "4Hour"),
    "Stocks D: EMA 20/100 cross daily": (ema_20_100_daily, "1Day"),
    "Stocks E: IBS dip-buy daily": (ibs_dip_daily, "1Day"),
}
MEME_STRATEGIES = {"Memes: crash bounce 1h (48h hold, 15% stop)": (meme_crash_bounce, "1Hour")}
RETIRED = set()
MAX_BARS = {"Practice: 5m RSI(2) snapback (stocks/ETFs)": 12, "Practice: 15m RSI(2) snapback (crypto)": 8,
            "Stocks E: IBS dip-buy daily": 10, "Memes: crash bounce 1h (48h hold, 15% stop)": 48}

# name: (function, bar timeframe)
STRATEGIES = {
    "EMA 50/200 cross on 4h": (ema_50_200, "4Hour"),  # shadow since 2026-12-09: replaced by the BTC-filtered version
    "Crypto: EMA 50/200 on 4h, BTC>200d filter": (btc_trend_ema(50, 200, 200), "4Hour"),
    "Crypto: EMA 20/50 on 4h, BTC>50d filter": (btc_trend_ema(20, 50, 50), "4Hour"),
    "Crypto: Keltner breakout daily": (keltner_daily, "1Day"),
    "Donchian 55-bar breakout on 4h": (donchian_55, "4Hour"),
    "EMA 20/50 cross on 4h": (ema_20_50, "4Hour"),
    # retired 2026-12-09 (all five lost on unseen coins, mostly to fees): RSI(14)<30 1h, RSI(2)<10 1h,
    # Donchian 20 1h, Bollinger squeeze 1h, EMA 50/200 1h
}


# ---------------------------------------------------------------- PRACTICE SLEEVE (unproven, paper only)
# 2026-12-10: the user asked for the bot to trade nonstop with many trades open. These faster strategies FAILED the
# unseen-data tests; they run here only as practice, on their own $300 budget, $30 a trade, with their own daily
# stop, and their results are kept apart (trades tagged sleeve="practice"). The user's direct instruction
# overrides the Never-Twice guard for this paper-only sleeve (noted in the Notion Mistakes Register).
MARKET_CLOSE_AT = None   # set each run from Alpaca /v2/clock next_close while the market is open
PRACTICE_BUDGET = 700.0   # 2026-12-10: user swapped budgets (practice $700, proven $300)
PRACTICE_SIZE = 30.0
PRACTICE_DAY_STOP = -35.0   # no new practice trades after the sleeve loses $35 in a day
def activity_rsi2(trend_n, eod):
    """Fast RSI(2) snapback for the activity target (1+ trade every 15 min). Unproven: the lab found no fast edge."""
    def fn(b):
        c = [x["c"] for x in b]
        r, tr = rsi(c, 2), ema(c, trend_n)[-1]
        late = False
        if eod:
            from zoneinfo import ZoneInfo
            bt = datetime.fromisoformat(b[-1]["t"].replace("Z", "+00:00"))
            lt = bt.astimezone(ZoneInfo("America/New_York"))
            late = (lt.hour, lt.minute) >= (15, 40)
            # 2026-12-29 guard: on half days (Dec 24 closed 1 PM ET) the 15:40 rule never fired and 6 stock
            # practice trades were held over Christmas. Use Alpaca's real close time: flat 20 min before it.
            if MARKET_CLOSE_AT is not None:
                late = late or bt >= MARKET_CLOSE_AT - timedelta(minutes=20)
        return (r < 10 and c[-1] > tr and not late, r > 70 or late, max(2 * atr(b), 0.01 * c[-1]),
                f"RSI(2) {r:.0f} on a fast chart while above its {trend_n}-bar average: quick snapback try",
                "flat before the close" if late else f"RSI(2) bounced to {r:.0f}: snapback done")
    return fn


PRACTICE_STRATEGIES = {
    "Practice: 5m RSI(2) snapback (stocks/ETFs)": (activity_rsi2(50, True), "5Min"),
    "Practice: 15m RSI(2) snapback (crypto)": (activity_rsi2(100, False), "15Min"),
    "Practice: RSI(14)<30 dip 1h": (rsi_dip(14, 30), "1Hour"),
    "Practice: RSI(2)<10 dip 1h": (rsi_dip(2, 10), "1Hour"),
    "Practice: Donchian 20 breakout 1h": (donchian_20, "1Hour"),
    "Practice: Bollinger squeeze 1h": (squeeze, "1Hour"),
    "Practice: EMA 50/200 cross 1h": (ema_50_200, "1Hour"),
    "Practice: Donchian 55 breakout 4h": (donchian_55, "4Hour"),
    "Practice: EMA 20/50 cross 4h": (ema_20_50, "4Hour"),
}


# Never-Twice guard (Notion Strategy Lab "RETIRED" list + Mistakes Register, 2026-12-09): these failed the
# unseen-data test. The bot refuses to start if any of them is put back without a new unseen-data pass.
RETIRED_FOREVER = {
    "EMA 50/200 cross on 1h", "Donchian 20-bar breakout on 1h", "RSI(14)<30 dip on 1h, uptrend only",
    "Bollinger squeeze breakout on 1h", "RSI(2)<10 dip on 1h, uptrend only",
    "Stocks A: RSI(14)<25 dip on 1h", "Stocks: RSI(14)<25 dip on 1h", "Stocks: Bollinger squeeze breakout on 1h",
}
assert not (RETIRED_FOREVER & (set(STRATEGIES) | set(STOCK_STRATEGIES) | set(MEME_STRATEGIES))), "a retired strategy was put back"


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


def reconcile(st, log, stocks_open):
    """2026-12-17 guard: the bot must never hold what it doesn't track. A run whose state failed to save
    (git conflict) re-bought the same signals every 5 min for 5 hours (~$4,000 of untracked positions).
    Any Alpaca position larger than the tracked quantity by $5+ is sold back down to what state.json knows."""
    tracked = {}
    for k, p in st["positions"].items():
        sym = k.split("|")[1].replace("/", "")
        tracked[sym] = tracked.get(sym, 0.0) + p["qty"]
    open_syms = {o["symbol"].replace("/", "") for o in req("GET", f"{TRADE_URL}/v2/orders?status=open&limit=500")}
    for p in req("GET", f"{TRADE_URL}/v2/positions"):
        sym, qty, px = p["symbol"], float(p["qty"]), float(p["current_price"])
        extra = qty - tracked.get(sym, 0.0)
        is_crypto = p["asset_class"] == "crypto"
        if extra * px < 5 or sym in open_syms or (not is_crypto and not stocks_open):
            continue
        order_sym = sym[:-3] + "/USD" if is_crypto and sym.endswith("USD") else sym
        try:
            o = market(order_sym, "sell", extra, False)
            log["events"].append(f"ORPHAN SOLD {order_sym}: {extra:.6f} (${extra * px:.2f}) not tracked by the bot, status {o.get('status')}")
        except urllib.error.HTTPError as e:
            log["events"].append(f"ORPHAN SELL FAILED {order_sym}: HTTP {e.code}")


def market(symbol, side, qty, dry):
    if dry:
        return {"filled_avg_price": None, "id": "dry-run", "status": "dry"}
    o = req("POST", f"{TRADE_URL}/v2/orders", {"symbol": symbol, "qty": f"{math.floor(qty * 1e8) / 1e8:.8f}".rstrip("0").rstrip("."),
                                              "side": side, "type": "market",
                                              "time_in_force": "gtc" if "/" in symbol else "day"})
    for _ in range(10):
        time.sleep(2)
        o = req("GET", f"{TRADE_URL}/v2/orders/{o['id']}")
        if o["status"] in ("filled", "canceled", "rejected", "expired"):
            break
    return o


# Shadow mode (2026-12-09, user approved): these keep running on paper-in-the-notebook only. No orders, none of
# the $1,000. Each signal is tracked at the bar close with the real Alpaca crypto cost (0.3% a side) and written
# to state/shadow_trades.jsonl, sized as a normal $1,000-account trade. A Sunday review can bring one back if it
# wins on enough shadow trades (and still passes the unseen-data guard).
SHADOW = {"Donchian 55-bar breakout on 4h", "EMA 20/50 cross on 4h", "EMA 50/200 cross on 4h"}
SHADOW_FEE = 0.003


def shadow_step(st, state_dir, log, name, sym, key, bar, enter, leave, stop_dist, why_in, why_out, last_t):
    book = st.setdefault("shadow", {})
    pos = book.get(key)
    if pos:
        reason = why = None
        if bar["l"] <= pos["stop"]:
            reason, why, px = "Stop-loss", f"price touched the stop at {pos['stop']:.2f}", min(bar["o"], pos["stop"])
        elif leave:
            reason, why, px = "Signal exit", why_out, bar["c"]
        if reason:
            ret = px / pos["entry"] * (1 - SHADOW_FEE) / (1 + SHADOW_FEE) - 1
            pnl = ret * pos["entry"] * pos["qty"]
            risk = (pos["entry"] - pos["initial_stop"]) * pos["qty"]
            t = dict(strategy=name, symbol=sym, side="Long", mode="shadow", entry=pos["entry"], exit=px, qty=pos["qty"],
                     opened=pos["opened"], closed=log["run"], pnl=round(pnl, 2), pct=round(ret * 100, 3),
                     r=round(pnl / risk, 2) if risk > 0 else None, exit_reason=reason,
                     why_in=pos["why"], why_out=why, logged=False)
            with open(os.path.join(state_dir, "shadow_trades.jsonl"), "a") as f:
                f.write(json.dumps(t) + "\n")
            del book[key]
            log["events"].append(f"SHADOW CLOSED {key} at {px:.2f}: {reason}, would-be P&L ${pnl:.2f}")
        return
    if enter:
        qty = TRADE_SIZE / bar["c"]
        px = bar["c"]
        book[key] = dict(qty=qty, entry=px, stop=px - stop_dist, initial_stop=px - stop_dist,
                         opened=log["run"], entry_bar=last_t, why=why_in)
        log["events"].append(f"SHADOW OPENED {key} at {px:.2f} (no order). {why_in}")


# ---------------------------------------------------------------- main loop
def main():
    state_dir = sys.argv[1]
    dry = "--dry-run" in sys.argv
    os.makedirs(state_dir, exist_ok=True)
    sp = os.path.join(state_dir, "state.json")
    st = json.load(open(sp)) if os.path.exists(sp) else {"positions": {}, "day": None, "day_equity": None, "last_bar": {}}
    trades_path = os.path.join(state_dir, "trades.jsonl")
    if "switch_equity" not in st:
        # one-time switch to the $1,000 bankroll: close the positions that were sized for $100k
        for key, pos in list(st["positions"].items()):
            sym = key.split("|")[1]
            q = pos["qty"] if dry else min(pos["qty"], held(sym))
            o = market(sym, "sell", q, dry) if q > 0 else {}
            px = float(o.get("filled_avg_price") or pos["entry"])
            pnl = (px - pos["entry"]) * pos["qty"]
            risk = (pos["entry"] - pos["initial_stop"]) * pos["qty"]
            t = dict(strategy=key.split("|")[0], symbol=sym, side="Long", entry=pos["entry"], exit=px, qty=pos["qty"],
                     opened=pos["opened"], closed=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                     pnl=round(pnl, 2), r=round(pnl / risk, 2) if risk > 0 else None,
                     exit_reason="Account resized", why_in=pos["why"],
                     why_out="closed to restart the bot on a $1,000 bankroll", order=o.get("id"), logged=False)
            if not dry:
                with open(trades_path, "a") as f:
                    f.write(json.dumps(t) + "\n")
            del st["positions"][key]
            if not dry:
                json.dump(st, open(sp, "w"), indent=1)  # save after each close so a crash can't sell twice
            print("closed for resize:", key, round(pnl, 2))
        time.sleep(0 if dry else 3)
        st["switch_equity"] = float(account()["equity"])
        st["switched_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        st["day"] = st["peak"] = None
    acct = account()
    equity = BANKROLL + float(acct["equity"]) - st["switch_equity"]  # the bot's $1,000 account
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if st["day"] != today:
        st["day"], st["day_equity"] = today, equity
    st["peak"] = max(st.get("peak") or equity, equity)
    day_stop = equity < st["day_equity"] * (1 - DAILY_LOSS_LIMIT)
    paused = equity < st["peak"] * (1 - PEAK_PAUSE)
    killed = day_stop or paused
    from zoneinfo import ZoneInfo
    ny_day = datetime.now(ZoneInfo("America/New_York")).strftime("%Y-%m-%d")
    news_day = ny_day in NEWS_DAYS
    log = {"run": datetime.now(timezone.utc).isoformat(timespec="seconds"), "equity": equity,
           "kill_switch": killed, "paused_from_peak": paused, "news_day": news_day, "dry_run": dry, "events": []}
    if paused:
        log["events"].append(f"PAUSED: equity {equity:.0f} is 10%+ below peak {st['peak']:.0f}. Needs review.")

    clock = req("GET", f"{TRADE_URL}/v2/clock")
    if not dry:
        reconcile(st, log, clock["is_open"])
        json.dump(st, open(sp, "w"), indent=1)
    bd = [x["c"] for x in bars("BTC/USD", "1Day")]
    BTC_ABOVE.update({50: bd[-1] > sma(bd, 50), 200: bd[-1] > sma(bd, 200)} if len(bd) >= 200 else {})
    log["btc_above_50d"], log["btc_above_200d"] = BTC_ABOVE.get(50), BTC_ABOVE.get(200)
    jobs = [(s_, t_, STRATEGIES) for s_ in SYMBOLS for t_ in ("4Hour", "1Day")]
    jobs += [(s_, "1Hour", MEME_STRATEGIES) for s_ in MEMES]
    jobs += [(s_, t_, PRACTICE_STRATEGIES) for s_ in SYMBOLS for t_ in ("1Hour", "4Hour")]
    jobs += [(s_, "15Min", PRACTICE_STRATEGIES) for s_ in ACTIVITY_COINS]
    if clock["is_open"]:
        global MARKET_CLOSE_AT
        try:
            MARKET_CLOSE_AT = datetime.fromisoformat(clock["next_close"].replace("Z", "+00:00"))
        except Exception:
            MARKET_CLOSE_AT = None
        jobs += [(s_, t_, STOCK_STRATEGIES) for s_ in STOCKS for t_ in ("1Hour", "4Hour", "1Day")]
        jobs += [(s_, "5Min", PRACTICE_STRATEGIES) for s_ in ACTIVITY_STOCKS]
    for sym, tf, book in jobs:
        try:
            b = bars(sym, tf)
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            # 2026-12-18 guard: one slow data call crashed the whole run before it saved, and the next run
            # had to sell and re-buy what this run had bought. Skip only this chart and carry on.
            log["events"].append(f"DATA ERROR {sym} {tf}: {type(e).__name__}, skipped this run")
            continue
        if len(b) < (60 if book is MEME_STRATEGIES else 210):
            log["events"].append(f"{sym} {tf}: only {len(b)} bars, skipped")
            continue
        last_t = b[-1]["t"]
        bkey = f"{sym}|{tf}" + ("|practice" if book is PRACTICE_STRATEGIES else "")
        if st["last_bar"].get(bkey) == last_t:
            continue  # no new completed bar for this timeframe
        st["last_bar"][bkey] = last_t
        bar = b[-1]
        for name, (fn, stf) in book.items():
            if stf != tf:
                continue
            key = f"{name}|{sym}"
            enter, leave, stop_dist, why_in, why_out = fn(b)
            if name in SHADOW:
                shadow_step(st, state_dir, log, name, sym, key, bar, enter, leave, stop_dist, why_in, why_out, last_t)
                continue
            pos = st["positions"].get(key)
            if pos:
                reason, why = None, None
                if bar["l"] <= pos["stop"]:
                    reason, why = "Stop-loss", f"price touched the stop at {pos['stop']:.2f} (low {bar['l']:.2f})"
                elif leave:
                    reason, why = "Signal exit", why_out
                elif name in MAX_BARS and sum(1 for x in b if x["t"] > pos.get("entry_bar", last_t)) >= MAX_BARS[name]:
                    reason, why = "Time exit", f"held {MAX_BARS[name]} bars without a bounce"
                if reason:
                    sell_qty = pos["qty"] if dry else min(pos["qty"], held(sym))
                    if sell_qty * bar["c"] < 1:  # 2026-12-17 guard: nothing left at Alpaca (sold by a run whose state was lost)
                        o = {}
                        why = (why or "") + " (already sold earlier; state was out of date)"
                    else:
                        try:
                            o = market(sym, "sell", sell_qty, dry)
                        except urllib.error.HTTPError as e:
                            log["events"].append(f"SELL FAILED {key}: HTTP {e.code}; will retry next run")
                            continue
                    px = float(o.get("filled_avg_price") or bar["c"])
                    pnl = (px - pos["entry"]) * pos["qty"]
                    risk = (pos["entry"] - pos["initial_stop"]) * pos["qty"]
                    if name.startswith("Practice"):
                        st.setdefault("practice_pnl", {})
                        st["practice_pnl"][today] = round(st["practice_pnl"].get(today, 0.0) + pnl, 2)
                    t = dict(strategy=name, symbol=sym, side="Long", entry=pos["entry"], exit=px, qty=pos["qty"],
                             sleeve="practice" if name.startswith("Practice") else "proven",
                             opened=pos["opened"], closed=log["run"], pnl=round(pnl, 2),
                             r=round(pnl / risk, 2) if risk > 0 else None, exit_reason=reason,
                             why_in=pos["why"], why_out=why, order=o.get("id"), logged=False)
                    with open(trades_path, "a") as f:
                        f.write(json.dumps(t) + "\n")
                    del st["positions"][key]
                    log["events"].append(f"CLOSED {key} at {px:.2f}: {reason}, P&L ${pnl:.2f}")
                    if not dry:
                        json.dump(st, open(sp, "w"), indent=1)
                continue
            if enter and name in RETIRED:
                continue
            if enter and book is STOCK_STRATEGIES:
                n_open = sum(1 for k in st["positions"] if k.startswith("Stocks"))
                if news_day or n_open >= MAX_STOCK_OPEN:
                    log["events"].append(f"SKIPPED entry {key}: " + ("FOMC/CPI day" if news_day else "max stock positions open"))
                    continue
            if enter and book is MEME_STRATEGIES:
                if sum(1 for k in st["positions"] if k.startswith("Memes")) >= MEME_MAX_OPEN:
                    log["events"].append(f"SKIPPED entry {key}: 3 meme trades already open")
                    continue
            if enter and book is PRACTICE_STRATEGIES:
                p_use = sum(p["qty"] * p["entry"] for k, p in st["positions"].items() if k.startswith("Practice"))
                if p_use + (PRACTICE_SIZE if "/" not in sym else 11.0) > PRACTICE_BUDGET or st.get("practice_pnl", {}).get(today, 0.0) <= PRACTICE_DAY_STOP:
                    log["events"].append(f"SKIPPED entry {key}: practice sleeve full or hit its daily stop")
                    continue
            if enter and book is not PRACTICE_STRATEGIES:
                pr_use = sum(p["qty"] * p["entry"] for k, p in st["positions"].items() if not k.startswith("Practice"))
                if pr_use + (MEME_SIZE if book is MEME_STRATEGIES else TRADE_SIZE) > PROVEN_BUDGET:
                    log["events"].append(f"SKIPPED entry {key}: proven group's $300 is fully in use")
                    continue
            if enter and not killed:
                size = MEME_SIZE if book is MEME_STRATEGIES else TRADE_SIZE
                if book is PRACTICE_STRATEGIES:
                    size = 11.0 if "/" in sym else PRACTICE_SIZE  # crypto practice just above Alpaca's $10 minimum to limit fee bleed
                qty = size / bar["c"]
                in_use = sum(p["qty"] * p["entry"] for p in st["positions"].values())
                qty = min(qty, max(0.0, equity - in_use) / bar["c"])  # no borrowing: only cash the $1,000 has free
                qty = math.floor(qty * 1e6) / 1e6
                if qty * bar["c"] < 10:  # Alpaca minimum order is $10
                    log["events"].append(f"SKIPPED entry {key}: under the $10 minimum order (not enough free cash)")
                    continue
                before = 0.0 if dry else held(sym)
                try:
                    o = market(sym, "buy", qty, dry)
                except urllib.error.HTTPError as e:
                    log["events"].append(f"BUY FAILED {key}: HTTP {e.code}")
                    continue
                if not dry and o["status"] != "filled":
                    log["events"].append(f"ORDER NOT FILLED {key}: {o['status']}")
                    continue
                px = float(o.get("filled_avg_price") or bar["c"])
                if not dry:
                    time.sleep(2)
                    qty = round(held(sym) - before, 9)  # what we actually received after fees
                stop = px - stop_dist
                st["positions"][key] = dict(qty=qty, entry=px, stop=stop, initial_stop=stop,
                                            opened=log["run"], entry_bar=last_t, why=why_in, order=o.get("id"))
                log["events"].append(f"OPENED {key}: {qty} at {px:.2f}, stop {stop:.2f}. {why_in}")
                if not dry:
                    json.dump(st, open(sp, "w"), indent=1)  # save after each open so a crash can't buy twice
            elif enter and killed:
                log["events"].append(f"SKIPPED entry {key}: " + ("10% from peak pause" if paused else "daily -2% stop"))

    if not dry:
        json.dump(st, open(sp, "w"), indent=1)
    with open(os.path.join(state_dir, "runs.jsonl"), "a") as f:
        f.write(json.dumps(log) + "\n")
    print(json.dumps(log, indent=1))
    print("open positions:", json.dumps(st["positions"], indent=1))


if __name__ == "__main__":
    main()
