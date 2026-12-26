"""NBA new-starter scanner. PAPER ONLY: it reads public data and never places a bet.
Usage: python3 starter_scan.py [--from MIN] [--to MIN] [--log] [--day YYYYMMDD]   (default: games starting in 3 to 30 minutes)
Rule: a player in tonight's CONFIRMED starting five who started under 30% of his last 8 games (5+ games on record).
Bet: his points over at the number priced closest to 50%, buy/sell gap 8 points or less. Backtest and limits: VERDICT.md."""
import json,os,re,sys,time,subprocess,unicodedata,datetime as D,urllib.request,urllib.parse,urllib.error
from zoneinfo import ZoneInfo
H=os.path.dirname(os.path.abspath(__file__));ET=ZoneInfo('America/New_York');now=D.datetime.now(D.timezone.utc)
arg=lambda k,d:sys.argv[sys.argv.index(k)+1] if k in sys.argv else d
LO,HI=float(arg('--from',3)),float(arg('--to',30));DAY=arg('--day',now.astimezone(ET).strftime('%Y%m%d'))
ESPN='https://site.api.espn.com/apis/site/v2/sports/basketball/nba/';API='https://api.elections.kalshi.com/trade-api/v2'
K={'GS':'GSW','NO':'NOP','NY':'NYK','SA':'SAS','UTAH':'UTA','WSH':'WAS'};fee=lambda p:.07*p*(1-p)
nz=lambda s:re.sub(r'[^a-z]','',re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()))
def js(u):
    for t in range(6):
        try:return json.loads(subprocess.run(['curl','-s','-m','30',u],capture_output=True,text=True).stdout)
        except ValueError:time.sleep(1+t)
    raise RuntimeError('no answer: '+u.split('?')[0])
def history():
    f=f'{H}/data/nba_starts.json';S=json.load(open(f));done=set(S['done']);last=max(v[-1][0] for v in S['h'].values())[:10]
    d=D.date.fromisoformat(last)-D.timedelta(1);new=0
    while d<=now.astimezone(ET).date():
        for e in js(f'{ESPN}scoreboard?dates={d:%Y%m%d}').get('events',[]):
            if e['id'] in done or not e['status']['type'].get('completed') or e.get('season',{}).get('type') not in(2,3,5):continue
            for t in js(f"{ESPN}summary?event={e['id']}").get('boxscore',{}).get('players',[]):
                for s in t['statistics']:
                    for a in s['athletes']:
                        m=dict(zip(s['labels'],a.get('stats') or [])).get('MIN','0');m=float(str(m).split(':')[0]) if str(m)[:1].isdigit() else 0
                        if m>0:S['h'].setdefault(nz(a['athlete']['displayName']),[]).append([e['date'],int(bool(a.get('starter'))),m])
            S['done'].append(e['id']);new+=1
        d+=D.timedelta(1)
    for k in S['h']:S['h'][k]=sorted(S['h'][k])[-12:]
    if new:json.dump(S,open(f+'.tmp','w'));os.replace(f+'.tmp',f)
    return S['h']
def main():
    h=history();G={}
    for e in js(f'{ESPN}scoreboard?dates={DAY}').get('events',[]):
        c={x['homeAway']:K.get(x['team']['abbreviation'],x['team']['abbreviation']) for x in e['competitions'][0]['competitors']}
        G[c['home']]=(D.datetime.fromisoformat(e['date'].replace('Z','+00:00')),c['away'],e['name'])
    try:L=js(f'https://stats.nba.com/js/data/leaders/00_daily_lineups_{DAY}.json')['games']
    except RuntimeError:print('Lineups are not posted yet, or the NBA feed did not answer.');return []
    P=[];seen=conf=0
    for g in L:
        hm=g['homeTeam']['teamAbbreviation'];z=G.get(hm)
        if not z or not LO<=(z[0]-now).total_seconds()/60<=HI:continue
        seen+=1
        for tm in('homeTeam','awayTeam'):
            s=[p for p in g[tm]['players'] if p.get('position')]
            if len(s)!=5 or any(p['lineupStatus']!='Confirmed' for p in s):continue
            conf+=1
            for p in s:
                r=[x for x in h.get(nz(p['playerName']),[]) if x[0]<z[0].isoformat()][-8:]
                if len(r)<5 or sum(x[1] for x in r)/len(r)>=.3:continue
                ev=f"KXNBAPTS-{z[0].astimezone(ET):%y%b%d}".upper()+z[1]+hm;b=[]
                for m in js(f'{API}/markets?event_ticker={ev}&limit=500').get('markets',[]):
                    bid,ask=float(m.get('yes_bid_dollars') or 0),float(m.get('yes_ask_dollars') or 1)
                    if nz(m['yes_sub_title'].split(':')[0])==nz(p['playerName']) and bid>0 and ask<1 and ask-bid<=.0801:b.append((abs(ask-.5),m,bid,ask))
                if not b:print(f"{p['playerName']} is a new starter, but Kalshi has no usable points bet on him.");continue
                _,m,bid,ask=min(b,key=lambda x:x[0]);P.append(dict(game=z[2],tip=z[0].isoformat(),player=p['playerName'],bet=m['yes_sub_title']+' points',ticker=m['ticker'],side='yes',pay=ask,kalshi=round((bid+ask)/2,3),starts_last_8=f"{sum(x[1] for x in r)} of {len(r)}",avg_minutes=round(sum(x[2] for x in r)/len(r),1),dollars_available=round(float(m.get('yes_ask_size_fp') or 0)*ask,2),lineup_time=p.get('timestamp')))
    print(f'{seen} games in window, {conf} confirmed lineups, {len(P)} new-starter bets')
    for o in P:print(f"{o['game']} | {o['bet']} | Kalshi {o['kalshi']:.0%} | started {o['starts_last_8']}, {o['avg_minutes']} min a game | pay $5, profit about ${5/o['pay']*(1-o['pay']-fee(o['pay'])):.2f} | about ${o['dollars_available']:.0f} available")
    if '--log' not in sys.argv:return P
    if P:
        f=f'{H}/starter_paper_log.jsonl';old={json.loads(x)['ticker'] for x in open(f)} if os.path.exists(f) else set()
        with open(f,'a') as w:
            for o in P:
                if o['ticker'] not in old:w.write(json.dumps(o|{'logged':now.isoformat()})+'\n')
    return P
if __name__=='__main__':main()
