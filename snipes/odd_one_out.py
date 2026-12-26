"""College basketball odd-one-out scanner. PAPER ONLY: it reads public data and never places a bet.
Usage: python3 odd_one_out.py [--from MIN] [--to MIN] [--edge .04] [--log]   (default: games tipping off in 20 to 45 minutes)
Idea: every "wins by more than X" and "over X points" bet on one game implies the same margin and total. Fit those from all
related bets, price each bet from the fit, and show any whose buy price plus fee is at least --edge below that fair chance.
Backtest (VERDICT.md): women's spreads at 30 min before tip, edge .04, best one per game. Men's full-game spreads and totals showed no edge."""
import json,math,os,sys,time,datetime as D,urllib.request,urllib.parse,urllib.error
from statistics import NormalDist
from zoneinfo import ZoneInfo
H=os.path.dirname(os.path.abspath(__file__));N=NormalDist();API='https://api.elections.kalshi.com/trade-api/v2'
arg=lambda k,d:float(sys.argv[sys.argv.index(k)+1]) if k in sys.argv else d
LO,HI,EDGE=arg('--from',20),arg('--to',45),arg('--edge',.04)
SD={'m':(11.3,16.5),'w':(12.0,16.0)};PRE={'m':'KXNCAAMB','w':'KXNCAAWB'};ESPN={'m':'mens-college-basketball','w':'womens-college-basketball'}
CODES=json.load(open(f'{H}/data/team_codes.json'));fee=lambda p:.07*p*(1-p)
def js(u):
    for t in range(8):
        try:return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'python'}),timeout=40))
        except urllib.error.HTTPError as e:
            if e.code!=429 and e.code<500:raise
        except (urllib.error.URLError,TimeoutError):pass
        time.sleep(1+t)
    raise RuntimeError('no answer: '+u.split('?')[0])
def markets(s):
    out=[];c=''
    while True:
        d=js(f'{API}/markets?'+urllib.parse.urlencode(dict(series_ticker=s,status='open',limit=1000,cursor=c)));out+=d['markets'];c=d.get('cursor')
        if not c or not d['markets']:return out
def tips(l):
    now=D.datetime.now(D.timezone.utc);r={}
    for k in range(int(HI//1440)+2):
        day=(now.astimezone(ZoneInfo('America/New_York'))+D.timedelta(days=k)).strftime('%Y%m%d')
        for e in js(f'https://site.api.espn.com/apis/site/v2/sports/basketball/{ESPN[l]}/scoreboard?dates={day}&limit=400&groups=50').get('events',[]):
            c=e['competitions'][0];t={x['homeAway']:x['team']['id'] for x in c['competitors']}
            if c['status']['type']['state']!='pre' or c.get('timeValid') is False:continue
            r[day[2:],frozenset(t.values())]=(D.datetime.fromisoformat(e['date'].replace('Z','+00:00')),t['home'],e['name'])
    return r
def split(tail,l):
    for j in range(2,len(tail)-1):
        a,b=CODES[l].get(tail[:j]),CODES[l].get(tail[j:])
        if a and b:return {tail[:j]:a,tail[j:]:b}
def scan(l):
    T=tips(l);G={};now=D.datetime.now(D.timezone.utc);out=[]
    for s in('GAME','SPREAD','TOTAL'):
        for m in markets(PRE[l]+s):
            x=m['ticker'].split('-');tm=split(x[1][7:],l)
            if not tm:continue
            g=T.get((D.datetime.strptime(x[1][:7],'%y%b%d').strftime('%y%m%d'),frozenset(tm.values())))
            if not g or not LO<=(g[0]-now).total_seconds()/60<=HI:continue
            b,a=float(m.get('yes_bid_dollars') or 0),float(m.get('yes_ask_dollars') or 1);sg=0
            if s!='TOTAL':
                c=x[2] if s=='GAME' else x[2].rstrip('0123456789')
                if c not in tm:continue
                sg=1 if tm[c]==g[1] else -1
            G.setdefault(x[1],(g,[]))[1].append(dict(s=s,sg=sg,k=float(m.get('floor_strike') or 0) if s!='GAME' else 0.,b=b,a=a,t=m['ticker'],nm=m['yes_sub_title'],v=float(m.get('volume_fp') or 0),na=float(m.get('yes_ask_size_fp') or 0),nb=float(m.get('yes_bid_size_fp') or 0)))
    sm,st=SD[l]
    for ev,(g,R) in G.items():
        fit={}
        for kind in('m','t'):
            n=d=0
            for r in R:
                mid=(r['a']+r['b'])/2
                if (r['s']=='TOTAL')!=(kind=='t') or r['b']<=0 or r['a']>=1 or r['a']-r['b']>.0601 or not .15<=mid<=.85:continue
                w=math.sqrt(r['v']+1);z=N.inv_cdf(mid);n+=w*(r['k']+z*st if kind=='t' else r['sg']*(r['k']+z*sm));d+=w
            if d:fit[kind]=n/d
        for r in R:
            mu=fit.get('t' if r['s']=='TOTAL' else 'm')
            if mu is None or r['b']<=0 or r['a']>=1 or r['a']-r['b']>.2001:continue
            q=N.cdf((mu-r['k'])/st) if r['s']=='TOTAL' else N.cdf((r['sg']*mu-r['k'])/sm)
            for side,pay,fair,size in(('yes',r['a'],q,r['na']),('no',1-r['b'],1-q,r['nb'])):
                if fair-pay-fee(pay)>EDGE:out.append(dict(league=l,game=g[2],tip=g[0].isoformat(),ticker=r['t'],bet=r['nm'],side=side,pay=round(pay,4),our_chance=round(fair,3),kalshi=round((r['a']+r['b'])/2 if side=='yes' else 1-(r['a']+r['b'])/2,3),edge=round(fair-pay-fee(pay),3),dollars_available=round(size*pay,2),type=r['s'],event=ev))
    best={}
    for o in sorted(out,key=lambda o:-o['edge']):best.setdefault((o['event'],o['type']),o)
    print(f'{l}: {len(G)} games in window, {len(best)} odd ones out');return list(best.values())
if __name__=='__main__':
    P=[o for l in('w','m') for o in scan(l)]
    for o in P:
        s=5;prof=s/o['pay']*(1-o['pay']-fee(o['pay']))
        print(f"{o['game']} | {o['bet']} ({'YES' if o['side']=='yes' else 'NO'}) | ours {o['our_chance']:.0%}, Kalshi {o['kalshi']:.0%} | pay $5, profit about ${prof:.2f} | about ${o['dollars_available']:.0f} available"+('' if o['league']=='w' and o['type']=='SPREAD' else ' | type not backed by the backtest'))
    if '--log' in sys.argv and P:
        f=f'{H}/paper_log.jsonl';seen={json.loads(x)['ticker'] for x in open(f)} if os.path.exists(f) else set()
        with open(f,'a') as h:
            for o in P:
                if o['ticker'] not in seen:h.write(json.dumps(o|{'logged':D.datetime.now(D.timezone.utc).isoformat()})+'\n')
