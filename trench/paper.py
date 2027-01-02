"""Pretend-money scalper for brand-new pump.fun coins. Sends NO orders and has no wallet.
Replays the live recording in time order; fills use the NEXT snapshot (~10s late) and charge real fees (see sim.side).
usage: python3 trench/paper.py RECORDING.jsonl STATE_DIR"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sim import load, trade, back, clean, fl, age, real_pool, SIZE

# Frozen 2027-01-02, before any of the scheduled recordings. Don't tune these on the results; add a new rule instead.
EXIT = dict(tp=1.0, sl=.30, hold=3600)   # +100% / -30% / 1 hour
def final_stretch(s, i, a): return s[i]["d"] == "pumpfun" and s[i]["mc"] >= 15000 and age(s[i]) < 3600
def migrated(s, i, a): return s[i]["d"] == "pumpswap" and real_pool(s[i]) and s[i]["mc"] >= 30000
def ok(o): return o["d"] == "pumpfun" or real_pool(o)
def up(s, i): return i > 0 and s[i]["mc"] / back(s, i, 60)["mc"] >= 1.1
RULES = {
    "yours_final_stretch": final_stretch,
    "yours_migrated": migrated,
    "migrated_flow_rugcheck": lambda s, i, a: migrated(s, i, a) and fl(s[i]) >= .55 and clean(a),
    "flow_only": lambda s, i, a: ok(s[i]) and s[i]["mc"] >= 10000 and fl(s[i]) >= .6 and s[i]["b5"] + s[i]["s5"] >= 100,
    "momentum_30k": lambda s, i, a: ok(s[i]) and s[i]["mc"] >= 30000 and up(s, i) and fl(s[i]) >= .5,
    "baseline_any_10k": lambda s, i, a: ok(s[i]) and s[i]["mc"] >= 10000,
}

def run(files):
    S, A = load(files); out = []
    for name, rule in RULES.items():
        for m, s in S.items():
            i = next((i for i in range(len(s) - 1) if s[i + 1]["t"] - s[i]["t"] <= 45 and rule(s, i, A.get(m) if A.get(m, {}).get("t", 9e18) <= s[i]["t"] else None)), None)
            z = trade(s, i, **EXIT) if i is not None else None
            if z: out.append(dict(rule=name, coin=s[i]["n"], mint=m, t=round(z[1]), entry_mc=round(s[i + 1]["mc"]), ret=round(z[0], 4), pnl=round(z[0] * SIZE, 2)))
    return sorted(out, key=lambda x: x["t"])

def summarize(trades):
    r = {}
    for name in RULES:
        v = [t["pnl"] for t in trades if t["rule"] == name]
        r[name] = dict(trades=len(v), pnl=round(sum(v), 2), win=round(sum(x > 0 for x in v) / len(v), 3) if v else None,
                       avg_ret=round(sum(v) / len(v) / SIZE, 4) if v else None,
                       pnl_without_best_3=round(sum(sorted(v)[:-3]), 2))
    return r

if __name__ == "__main__":
    rec, d = sys.argv[1:3]; os.makedirs(d, exist_ok=True); f = d + "/trades.jsonl"
    old = [json.loads(l) for l in open(f)] if os.path.exists(f) else []
    seen = {(t["rule"], t["mint"]) for t in old}
    new = [t for t in run([rec]) if (t["rule"], t["mint"]) not in seen]
    with open(f, "a") as h:
        for t in new: h.write(json.dumps(t) + "\n")
    s = summarize(old + new); json.dump(dict(size_usd=SIZE, exit=EXIT, rules=s), open(d + "/summary.json", "w"), indent=1)
    print(len(new), "new pretend trades"); print(json.dumps(s, indent=1))
