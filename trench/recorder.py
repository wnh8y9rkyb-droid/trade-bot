"""Live recorder: enrolls newly minted Solana coins as they appear (winners AND losers, no hindsight),
snapshots price/buys/sells/volume/liquidity. Coins over $10K market cap are polled every ~10s for 2h.
usage: recorder.py OUT.jsonl MINUTES"""
import json,sys,time,threading,queue,urllib.request
from concurrent.futures import ThreadPoolExecutor
OUT,MIN=sys.argv[1],float(sys.argv[2]); end=time.time()+MIN*60
COLD=[30,60,120,180,300,480,720,1200,1800,2700,3600]
def g(u):
    try: return json.loads(urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"curl/8"}),timeout=12).read())
    except Exception as e: stats["err"]=stats.get("err",0)+1; stats["last"]=str(e)[:60]
stats={};T={};f=open(OUT,"a");lk=threading.Lock()
def w(o):
    with lk: f.write(json.dumps(o,separators=(",",":"))+"\n"); f.flush()
def enroll():
    while time.time()<end:
        for x in g("https://api.rugcheck.xyz/v1/stats/new_tokens") or []:
            m=x["mint"]
            if m not in T: T[m]=dict(t0=time.time(),next=time.time()+30,i=0,hot=0,pk=0)
        time.sleep(3)
def audit(m):
    j=g(f"https://api.rugcheck.xyz/v1/tokens/{m}/report")
    if j: w(dict(k="audit",t=time.time(),m=m,score=j.get("score_normalised"),risks=[r["name"] for r in j.get("risks") or []],holders=j.get("totalHolders"),top=[(round(h["pct"],2),h.get("insider")) for h in (j.get("topHolders") or [])[:12]],insiders=j.get("graphInsidersDetected"),creator=j.get("creator"),cbal=j.get("creatorBalance"),ctok=len(j.get("creatorTokens") or []),mint=j.get("mintAuthority"),frz=j.get("freezeAuthority")))
ex=ThreadPoolExecutor(6)
def snap(ms):
    now=time.time(); d=g("https://api.dexscreener.com/tokens/v1/solana/"+",".join(ms))
    if d is None: return
    t=time.time(); best={}
    for p in d:
        m=p["baseToken"]["address"]
        if m in T and (m not in best or (p.get("volume") or {}).get("m5",0)>(best[m].get("volume") or {}).get("m5",0)): best[m]=p
    for m,p in best.items():
        s=T[m]; mc=p.get("marketCap") or p.get("fdv") or 0; s["pk"]=max(s["pk"],mc); x=p["txns"];v=p.get("volume") or {}
        if mc>=10000 and not s["hot"]: s["hot"]=t; s["next"]=t+5; ex.submit(audit,m)
        w(dict(k="s",t=round(t,1),m=m,n=p["baseToken"]["symbol"],d=p["dexId"],pa=p["pairAddress"],mc=mc,liq=(p.get("liquidity") or {}).get("usd"),b5=x["m5"]["buys"],s5=x["m5"]["sells"],v5=v.get("m5",0),b1=x["h1"]["buys"],s1=x["h1"]["sells"],v1=v.get("h1",0),c=p["pairCreatedAt"]/1000,soc=len((p.get("info") or {}).get("socials") or []),bo=(p.get("boosts") or {}).get("active",0)))
        if s["hot"]: s["mc"]=mc
def main():
    threading.Thread(target=enroll,daemon=True).start(); last=time.time()
    while time.time()<end:
        now=time.time(); due=[]
        for m,s in T.items():
            if s["next"]<=now:
                due.append(m)
                if s["hot"]:
                    dead=s.get("mc",1e9)<4000
                    s["next"]=now+(60 if dead else 10) if now-s["hot"]<7200 else 9e18
                else:
                    a=[c for c in COLD if c>now-s["t0"]]; s["next"]=s["t0"]+a[0] if a else 9e18
        for i in range(0,len(due),30): ex.submit(snap,due[i:i+30])
        if now-last>60:
            last=now; print(time.strftime("%H:%M:%S"),"coins",len(T),"hot",sum(1 for s in T.values() if s["hot"]),">30k",sum(s["pk"]>30000 for s in T.values()),stats,flush=True)
        time.sleep(2)
main()
