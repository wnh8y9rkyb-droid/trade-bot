"""Snipe scanner. Compares every open Kalshi bet on the next games with a second price for the SAME bet:
Polymarket (winners, spreads, totals, team totals, halves, quarters, player stats) and DraftKings via ESPN (winner, spread, total).
Usage: python3 scan.py [hours ahead, default 36]. Saves every comparison to scans/<UTC time>.jsonl (so results can be scored later)
and prints candidates. It never places bets and never writes snipes.jsonl by itself: see log_snipe.py."""
import json,re,os,sys,time,math,subprocess,collections,urllib.request,urllib.parse,urllib.error,datetime as D
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo
H=os.path.dirname(os.path.abspath(__file__));ET=ZoneInfo('America/New_York')
B='https://api.elections.kalshi.com/trade-api/v2'
fee=lambda p:.07*p*(1-p)
def get(path,**q):
    u=B+path+('?'+urllib.parse.urlencode(q) if q else '');d=.6
    for _ in range(14):
        try:
            r=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'research'}),timeout=40));time.sleep(.1);return r
        except urllib.error.HTTPError as e:
            if e.code!=429 and e.code<500:raise
        except (urllib.error.URLError,TimeoutError):pass
        time.sleep(d);d=min(d*1.5,8)
    raise RuntimeError('Kalshi not answering '+path)
def web(u):
    for t in range(4):
        r=subprocess.run(['curl','-s','--compressed','-m','30',u],capture_output=True,text=True)
        try:return json.loads(r.stdout)
        except ValueError:time.sleep(1+t)
    return None
LG={'NFL':('KXNFL','nfl','football/nfl',''),'NBA':('KXNBA','nba','basketball/nba',''),'CFB':('KXNCAAF','cfb','football/college-football','&groups=80'),
    'CBB':('KXNCAAMB','ncaa-basketball','basketball/mens-college-basketball','&groups=50'),'WCBB':('KXNCAAWB','cwbb','basketball/womens-college-basketball','&groups=50')}
TEAMK=['GAME','SPREAD','TOTAL','TEAMTOTAL','1H','1HSPREAD','1HTOTAL','1HTEAMTOTAL','2H','2HSPREAD','2HTOTAL','2HTEAMTOTAL']+[f'{q}Q{x}' for q in'1234' for x in('','SPREAD','TOTAL')]
PROP={'NFL':{'TD':None,'RECYDS':'receiving_yards','REC':'receptions','RSHYDS':'rushing_yards','PASSYDS':'passing_yards','PASSTDS':'passing_touchdowns','LONGREC':'longest_reception','FIRSTTD':'first_touchdowns'},
      'NBA':{'PTS':'points','REB':'rebounds','AST':'assists','3PT':'threes','STL':'steals','BLK':'blocks'}}
PM2K={'moneyline':'GAME','spreads':'SPREAD','totals':'TOTAL','team_totals':'TEAMTOTAL'}
for a,b in(('first_half','1H'),('second_half','2H'),('q1','1Q'),('q2','2Q'),('q3','3Q'),('q4','4Q')):
    PM2K|={a+'_moneyline':b,a+'_spreads':b+'SPREAD',a+'_totals':b+'TOTAL',a+'_team_totals':b+'TEAMTOTAL'}
nn=lambda s:re.sub(r'[^a-z]','',re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?','',(s or '').lower()))
tm=lambda s:nn((s or '').lower().replace('state','st').replace('saint','st'))
FIX={'JAC':'JAX','WAS':'WSH','LA':'LAR','CONN':'UCONN'}
N=lambda z:.5*(1+math.erf(z/2**.5))
SD={'NFL':(12.4,13.2),'NBA':(13.9,17.8),'CFB':(15.,15.5),'CBB':(11.6,16.8),'WCBB':(12.7,16.4)}   # measured on Sep-Dec 2026 games
def power(a,b):
    im=lambda o:100/(o+100) if o>0 else -o/(100-o)
    p,q=im(a),im(b)
    if not 1<p+q<1.15:return None
    lo,hi=.5,3.
    for _ in range(50):
        e=(lo+hi)/2
        if p**e+q**e>1:lo=e
        else:hi=e
    return p**e
def num(x):
    try:return float(str(x).lower().lstrip('ou').replace('even','100'))
    except ValueError:return None
def inv(p):
    lo,hi=-6,6
    for _ in range(50):
        m=(lo+hi)/2;lo,hi=(m,hi) if N(m)<p else (lo,m)
    return lo
def dk(lg,o):
    """home win chance, expected home margin with line, expected total with line"""
    r={}
    try:r['ml']=power(num(o['homeTeamOdds']['moneyLine']),num(o['awayTeamOdds']['moneyLine']))
    except Exception:pass
    if 'ml' not in r:
        try:r['ml']=power(num(o['moneyline']['home']['close']['odds']),num(o['moneyline']['away']['close']['odds']))
        except Exception:pass
    try:
        h,a=o['pointSpread']['home']['close'],o['pointSpread']['away']['close'];l=num(h['line']);p=power(num(h['odds']),num(a['odds']))
        r['sp']=(-l,-l+SD[lg][0]*inv(p))
    except Exception:pass
    try:
        h,a=o['total']['over']['close'],o['total']['under']['close'];l=num(h['line']);p=power(num(h['odds']),num(a['odds']))
        r['to']=(l,l+SD[lg][1]*inv(p))
    except Exception:pass
    return r
def espn(lg,days):
    G=[]
    for d in days:
        for e in (web(f"https://site.api.espn.com/apis/site/v2/sports/{LG[lg][2]}/scoreboard?dates={d:%Y%m%d}&limit=400{LG[lg][3]}") or {}).get('events',[]):
            c=e['competitions'][0];T={x['homeAway']:x['team'] for x in c['competitors']}
            t=D.datetime.fromisoformat(e['date'].replace('Z','+00:00'))
            G.append(dict(lg=lg,id=e['id'],name=e['name'],ts=t.timestamp(),day=t.astimezone(ET).date(),st=c['status']['type']['state'],T=T,dk=dk(lg,(c.get('odds')or[{}])[0] or {})))
    return G
def poly(lg,a,b):
    out=[]
    for off in range(0,500,25):
        r=web(f"https://gamma-api.polymarket.com/events?tag_slug={LG[lg][1]}&closed=false&limit=25&offset={off}&start_time_min={a:%Y-%m-%dT%H:%M:%SZ}&start_time_max={b:%Y-%m-%dT%H:%M:%SZ}")
        if not isinstance(r,list):break
        out+=r
        if len(r)<25:break
    return out
def teamscore(code,names,T):
    if FIX.get(code,code)==T.get('abbreviation'):return 2
    ns={tm(x) for x in names if x}
    if tm(T.get('location')) in ns or tm(T.get('displayName')) in ns or tm(T.get('shortDisplayName')) in ns:return 2
    return 0
def split(ev,names,G):
    d=D.datetime.strptime(ev[:7],'%y%b%d').date();x=re.sub(r'^\d{4}(?=[A-Z])','',ev[7:]);best=None
    for g in G:
        if abs((g['day']-d).days)>1 or 'home' not in g['T']:continue
        for i in range(2,len(x)-1):
            a,b=x[:i],x[i:]
            for aw,ho in((a,b),(b,a)):
                s,u=teamscore(aw,names.get(aw,()),g['T']['away']),teamscore(ho,names.get(ho,()),g['T']['home'])
                if s and u and (best is None or s+u-abs((g['day']-d).days)*1.5>best[0]):best=(s+u-abs((g['day']-d).days)*1.5,g,aw,ho)
    return best and best[1:]
def main():
    hrs=float(sys.argv[1]) if len(sys.argv)>1 else 36;lgs=sys.argv[2].split(',') if len(sys.argv)>2 else list(LG)
    now=D.datetime.now(D.timezone.utc);end=now+D.timedelta(hours=hrs);days=[(now.astimezone(ET)+D.timedelta(i)).date() for i in range(int(hrs//24)+2)];R=[]
    for lg in lgs:
        pre=LG[lg][0];G=[g for g in espn(lg,days) if g['st']=='pre' and now.timestamp()<g['ts']<end.timestamp()]
        if not G:print(lg,'no games');continue
        P=poly(lg,now,end);PX={};unm=0
        for e in P:
            ts=[t for t in e.get('teams') or []];g=None
            for c in G:
                if len(ts)==2 and all(any(tm(t['name']) in(tm(T.get('displayName')),tm(T.get('location')),tm(T.get('name'))) or tm(T.get('displayName')).startswith(tm(t['name'])) for t in ts) for T in c['T'].values()):g=c;break
            if not g:unm+=1;continue
            home=g['T']['home'];ish=lambda s:tm(s) and (tm(s) in(tm(home.get('name')),tm(home.get('displayName')),tm(home.get('location')),tm(home.get('shortDisplayName'))) or tm(home.get('displayName')).startswith(tm(s)) or tm(home.get('displayName')).endswith(tm(s)))
            for m in e['markets']:
                b,a=m.get('bestBid'),m.get('bestAsk');k=m.get('sportsMarketType')
                if b is None or a is None or a-b>.1 or m.get('closed'):continue
                L=m.get('line');o=json.loads(m['outcomes'])
                if k in PM2K:
                    K=PM2K[k]
                    if K.endswith('TOTAL') and 'TEAM' not in K:PX[g['id'],K,None,L]=(b,a)
                    elif 'TEAMTOTAL' in K:
                        nm=re.split(r' (?:1H |2H |[1-4]Q )?Team Total',m['question'])[0];PX[g['id'],K,ish(nm),L]=(b,a)
                    elif K.endswith('SPREAD'):
                        if L is None:continue
                        h=ish(o[0])
                        if L<0:PX[g['id'],K,h,-L]=(b,a)
                        else:PX[g['id'],K,not h,L]=(round(1-a,4),round(1-b,4))
                    elif K=='GAME':h=ish(o[0]);PX[g['id'],K,h,None]=(b,a);PX[g['id'],K,not h,None]=(round(1-a,4),round(1-b,4))
                    # halves/quarters winners: Polymarket ties settle differently from Kalshi (separate Tie bet), so not compared
                else:
                    pl=nn(m['question'].split(':')[0]) if k!='first_touchdowns' else nn(m.get('groupItemTitle'))
                    ln={'anytime_touchdowns':.5,'two_plus_touchdowns':1.5}.get(k,L);kk='TD' if 'touchdowns' in k and k in('anytime_touchdowns','two_plus_touchdowns') else k
                    PX[g['id'],kk,pl,ln]=(b,a)
        ks=TEAMK+list(PROP.get(lg,{}));names=collections.defaultdict(set);ev={};M=[]
        for k in ks:
            c=None
            while 1:
                try:r=get('/markets',series_ticker=pre+k,status='open',limit=1000,**({'cursor':c} if c else {}))
                except urllib.error.HTTPError:break
                for m in r.get('markets',[]):
                    M.append((k,m))
                    if k=='GAME':names[m['ticker'].split('-')[2]].add(m['yes_sub_title'])
                c=r.get('cursor')
                if not c or not r['markets']:break
        n=0;seen=set()
        for k,m in M:
            e=m['ticker'].split('-')[1]
            if e not in ev:ev[e]=split(e,names,G)
            if not ev[e]:continue
            g,aw,ho=ev[e];seen.add(g['id']);b,a=float(m['yes_bid_dollars']),float(m['yes_ask_dollars'])
            if not 0<a<1:continue
            c=m['ticker'].split('-')[-1];x=m.get('floor_strike');pm=None;bk=None;d=g['dk']
            if k in PROP.get(lg,{}):
                kk=PROP[lg][k] or 'TD';pl=nn(re.split(':',m['title'])[0]);pm=PX.get((g['id'],kk,pl,x))
            else:
                c=re.sub(r'\d+(\.\d+)?$','',c) if k.endswith('SPREAD') or 'TEAMTOTAL' in k else c
                h=True if c==ho else False if c==aw else None
                if k.endswith('TOTAL') and 'TEAM' not in k:pm=PX.get((g['id'],k,None,x))
                elif h is not None:pm=PX.get((g['id'],k,h,x if k.endswith('SPREAD') or 'TEAMTOTAL' in k else None))
                if k=='GAME' and h is not None and d.get('ml'):bk=d['ml'] if h else 1-d['ml']
                if k=='SPREAD' and h is not None and 'sp' in d and abs((d['sp'][0] if h else -d['sp'][0])-x)<=3:bk=N(((d['sp'][1] if h else -d['sp'][1])-x)/SD[lg][0])
                if k=='TOTAL' and 'to' in d and x is not None and abs(d['to'][0]-x)<=4:bk=N((d['to'][1]-x)/SD[lg][1])
            if pm is None and bk is None:continue
            n+=1;R.append(dict(t=m['ticker'],lg=lg,k=k,game=g['name'],ts=g['ts'],title=m['title'],x=x,b=b,a=a,bs=float(m['yes_bid_size_fp'] or 0),as_=float(m['yes_ask_size_fp'] or 0),vol=float(m['volume_fp'] or 0),pb=pm and pm[0],pa=pm and pm[1],bk=bk and round(bk,4),at=int(time.time())))
        print(lg,'games',len(G),'matched on Kalshi',len(seen),'polymarket events',len(P),'unmatched',unm,'comparisons',n,'with polymarket',sum(r['lg']==lg and r['pb'] is not None for r in R),flush=True)
    if os.path.isdir(f'{H}/scans'):
        f=f"{H}/scans/{now:%Y%m%d_%H%M}.jsonl";open(f,'w').write(''.join(json.dumps(r)+'\n' for r in R));print('saved',f,len(R))
    return R
def cands(R,gap=.02,show=True):
    out=[]
    for r in R:
        for side in('yes','no'):
            p=r['a'] if side=='yes' else round(1-r['b'],4);sz=r['as_'] if side=='yes' else r['bs']
            pm=None if r['pb'] is None else ((r['pb'],r['pa']) if side=='yes' else (1-r['pa'],1-r['pb']));bk=None if r['bk'] is None else r['bk'] if side=='yes' else 1-r['bk']
            if not .1<=p<=.9 or r['a']-r['b']>.05 or r['b']<=0:continue
            need=p+fee(p);src=[x for x in((sum(pm)/2 if pm and pm[1]-pm[0]<=.05 else None),bk) if x is not None]
            if not src or min(src)<need or sum(src)/len(src)-need<gap:continue
            out.append(dict(r,side=side,price=p,need=need,pm=pm and round(sum(pm)/2,4),pmbid=pm and pm[0],book=bk,edge=sum(src)/len(src)-need,size=sz))
    out.sort(key=lambda z:-z['edge'])
    if show:
        for z in out:print(f"{z['edge']*100:5.1f} {z['lg']:4s} {z['side']:3s} pay {z['price']:.2f} need {z['need']:.3f} PM {z['pm']} (bid {z['pmbid']}) DK {z['book'] and round(z['book'],3)} size {z['size']:.0f} vol {z['vol']:.0f} | {z['title']} [{z['k']}] {z['game']} {z['t']}")
    return out
if __name__=='__main__':cands(main())
