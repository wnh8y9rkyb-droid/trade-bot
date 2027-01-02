"""Backtest scalp rules on recorder snapshots. Signal on one snapshot, FILL ON THE NEXT (~10s later), all exits too.
Cost per side: 1.25% pump.fun + 0.95% Axiom + price impact for the size + $0.06 priority. One trade per coin per rule."""
import json,sys,math,itertools,statistics as st,random
from collections import defaultdict
SIZE=20
def load(fs):
    S=defaultdict(list);A={}
    for fn in fs:
        for l in open(fn):
            try:o=json.loads(l)
            except: continue
            if o["k"]=="s":
                if o["mc"]: S[o["m"]].append(o)
            else: A.setdefault(o["m"],o)
    S={m:[o for o in s if o["d"] in("pumpfun","pumpswap")] for m,s in S.items() if m.endswith("pump")} # real pump.fun launches only
    S={m:s for m,s in S.items() if s}
    for m in S: S[m].sort(key=lambda o:o["t"])
    return {m:fresh(s) for m,s in S.items()},A
def fresh(s):
    """DexScreener sometimes serves an OLD cached answer after a newer one (a fake crash, then a fake pump). Drop those."""
    out=[];mx=0;seen={}
    for o in s:
        n=o["b1"]+o["s1"]; key=(o["pa"],o["mc"],o["b1"],o["s1"])
        if o["t"]-o["c"]<3600 and n<mx: continue
        if key in seen and seen[key]!=len(out)-1: continue
        mx=max(mx,n) if o["t"]-o["c"]<3600 else 0
        out.append(o); seen[key]=len(out)-1
    return out
def side(o):
    q=(o["liq"] or 0)/2 if o["d"]!="pumpfun" else math.sqrt(max(o["mc"]/58,28)*32.19)*58
    return .022+.06/SIZE+min(SIZE/max(q,1),.9)
def trade(s,i,tp,sl,hold,trail=None,maxgap=1e9):
    if i+1>=len(s): return None
    e=s[i+1]
    if e["t"]-s[i]["t"]>maxgap: return None
    pe=e["mc"]/(1-side(e)) ; pk=e["mc"]
    for j in range(i+2,len(s)):
        o=s[j]; r=o["mc"]/e["mc"]; pk=max(pk,o["mc"])
        if r>=1+tp or r<=1-sl or o["t"]-e["t"]>=hold or (trail and o["mc"]<=pk*(1-trail)):
            x=s[min(j+1,len(s)-1)]
            return x["mc"]*(1-side(x))/pe-1,e["t"],r
    x=s[-1]; return (x["mc"]*(1-side(x))/pe-1,e["t"],x["mc"]/e["mc"]) if x["t"]-e["t"]>120 else None
def back(s,i,sec):
    j=i
    while j>0 and s[i]["t"]-s[j]["t"]<sec: j-=1
    return s[j]
def fl(o): n=o["b5"]+o["s5"]; return o["b5"]/n if n else 0
def clean(a):
    if not a or a.get("mint") or a.get("frz"): return False
    t=sorted([p for p,_ in a["top"]],reverse=True)
    return sum(t[1:11])<30 and not any("nsider" in r or "rug" in r.lower() for r in a["risks"]) # t[0] = curve/pool
def real_pool(o): return (o["liq"] or 0)>=5000 and o["liq"]>=.02*o["mc"]  # skips drained/fake pools; stand-in for Axiom's "global fees paid"
age=lambda o:o["t"]-o["c"]
R={
 "YOURS final stretch (>=15K, <1h)":lambda s,i,a:s[i]["d"]=="pumpfun" and s[i]["mc"]>=15000 and age(s[i])<3600,
 "YOURS + rug filter":lambda s,i,a:s[i]["d"]=="pumpfun" and s[i]["mc"]>=15000 and age(s[i])<3600 and clean(a),
 "YOURS migrated (>=30K)":lambda s,i,a:s[i]["d"]=="pumpswap" and real_pool(s[i]) and s[i]["mc"]>=30000,
 "YOURS migrated + rug filter":lambda s,i,a:s[i]["d"]=="pumpswap" and real_pool(s[i]) and s[i]["mc"]>=30000 and clean(a),
 "flow60 (60% buys, 100+ trades/5m)":lambda s,i,a:s[i]["mc"]>=10000 and fl(s[i])>=.6 and s[i]["b5"]+s[i]["s5"]>=100,
 "flow60 + rug filter":lambda s,i,a:s[i]["mc"]>=10000 and fl(s[i])>=.6 and s[i]["b5"]+s[i]["s5"]>=100 and clean(a),
 "flow70 (100+ trades)":lambda s,i,a:s[i]["mc"]>=10000 and fl(s[i])>=.7 and s[i]["b5"]+s[i]["s5"]>=100,
 "balanced flow 50-60, 300+ trades":lambda s,i,a:s[i]["mc"]>=10000 and .5<=fl(s[i])<.6 and s[i]["b5"]+s[i]["s5"]>=300,
 "momentum +30%/60s":lambda s,i,a:i>0 and s[i]["mc"]>=10000 and s[i]["mc"]/back(s,i,60)["mc"]>=1.3,
 "momentum + flow + rug filter":lambda s,i,a:i>0 and s[i]["mc"]>=10000 and s[i]["mc"]/back(s,i,60)["mc"]>=1.3 and fl(s[i])>=.55 and clean(a),
 "dip -40% then +10% bounce":lambda s,i,a:i>3 and s[i]["mc"]>=10000 and s[i-1]["mc"]<=.6*max(o["mc"] for o in s[:i]) and s[i]["mc"]>=1.1*s[i-1]["mc"],
 "bigger coin >=60K, flow 55%+":lambda s,i,a:s[i]["mc"]>=60000 and fl(s[i])>=.55,
 "any coin over 10K (baseline)":lambda s,i,a:s[i]["mc"]>=10000,
}
EX=[(tp,sl,h,tr) for tp in (.2,.5,1,3) for sl in (.15,.3,.5) for h in (300,900,3600) for tr in (None,.25)]
def run(S,A):
    sig={}
    for r,f in R.items():
        sig[r]=[]
        for m,s in S.items():
            for i in range(len(s)):
                if f(s,i,A.get(m)) and i+1<len(s) and s[i+1]["t"]-s[i]["t"]<=45: sig[r].append((m,i)); break
    return sig
if __name__=="__main__":
    S,A=load(sys.argv[1:]); sig=run(S,A)
    T=sorted(s[i]["t"] for s in S.values() for i in [0]); ent=sorted(S[m][i]["t"] for m,i in sig["any coin over 10K (baseline)"]); cut=ent[int(len(ent)*.55)]
    print("coins",len(S),"reached 10K",len(ent),"audits",len(A)); tot=0
    print(f"{'rule':38}{'n tune':>7}{'avg%':>7} | {'n unseen':>8}{'avg%':>7}{'win%':>6}{'no top3':>8}  {'avg all exits':>9}  best exit on tune half")
    for r,L in sig.items():
        best=None;allu=[]
        for x in EX:
            tr=[];te=[]
            for m,i in L:
                z=trade(S[m],i,*x)
                if z: (tr if z[1]<cut else te).append(z[0])
            tot+=1; allu+=te
            if len(tr)>=5 and (best is None or st.mean(tr)>best[0]): best=(st.mean(tr),x,tr,te)
        if not best: print(f"{r:38} too few ({len(L)})"); continue
        b,x,tr,te=best
        if not te: print(r,len(tr),"no unseen"); continue
        t3=sorted(te)[:-3]
        print(f"{r:38}{len(tr):7}{100*b:7.1f} | {len(te):8}{100*st.mean(te):7.1f}{100*sum(v>0 for v in te)/len(te):6.0f}{100*st.mean(t3) if t3 else float('nan'):8.1f}  {100*st.mean(allu):9.1f}   tp{x[0]} sl{x[1]} {x[2]}s trail{x[3]}")
    print("variants",tot)
