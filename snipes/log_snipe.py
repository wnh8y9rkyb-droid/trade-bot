"""Run a scan, re-check every candidate and log the ones that hold up to ../snipes.jsonl (paper only, before the game). Also grades old ones.
Usage: python3 log_snipe.py [hours ahead, default 6] [leagues, e.g. NFL,NBA]
A snipe needs: a second price for the SAME bet 2+ points above the full cost (price + fee), every outside price agreeing, price 15% or more, profit after fees at least half of what is paid,
buy/sell gap 5 points or less, at least $20 for sale at that price, still there on a second look, and no player listed out. Losers are never removed."""
import json,os,re,sys,time,datetime as D
from zoneinfo import ZoneInfo
import scan
from scan import get,web,fee,nn,LG,PROP
F=os.environ.get('SNIPES') or os.path.join(scan.H,'..','snipes.jsonl');GAPS=os.path.join(scan.H,'gaps.jsonl');STAKE=5.;MIN_PROFIT=.5   # user rule 2026-12-26: never a bet that wins pennies; profit after fees must be at least half of what is paid
def load():return [json.loads(l) for l in open(F) if l.strip()] if os.path.exists(F) else []
def save(P):
    open(F+'.tmp','w').write(''.join(json.dumps(p)+'\n' for p in P));os.replace(F+'.tmp',F)
def grade(P):
    for p in P:
        if p.get('won') is None and p['st']<time.time():
            m=get('/markets/'+p['ticker'])['market']
            if m.get('result') in('yes','no'):p['won']=m['result']==p['side'];p['pnl']=round(p['profit'] if p['won'] else -p['pay'],2)
            elif m.get('status') in('finalized','settled'):p['won']='void';p['pnl']=0
    return P
def main():
    if not os.path.exists(F):save([])
    R=scan.main();C=scan.cands(R)
    with open(GAPS,'a') as o:   # every bet that looked better than its full cost, with the time, so early gaps can be scored later
        for g in scan.cands(R,gap=0.,show=False):o.write(json.dumps({k:g[k] for k in('at','t','lg','side','ts','price','need','pm','book','size','edge')})+'\n')
    P=grade(load());have={(p['ticker'],p['side']) for p in P};out={}
    print('candidates at 2+ points:',len(C))
    for lg in {c['lg'] for c in C}&{'NFL','NBA','CFB'}:
        for t in (web(f'https://site.api.espn.com/apis/site/v2/sports/{LG[lg][2]}/injuries') or {}).get('injuries',[]):
            for x in t['injuries']:out[nn(x['athlete']['displayName'])]=x['status']
    ev=set()
    for c in C:
        why=None;m=get('/markets/'+c['t'])['market'];b,a=float(m['yes_bid_dollars']),float(m['yes_ask_dollars'])
        p=a if c['side']=='yes' else round(1-b,4);sz=float((m['yes_ask_size_fp'] if c['side']=='yes' else m['yes_bid_size_fp']) or 0);src=[x for x in(c['pm'],c['book']) if x is not None]
        pl=nn(m['title'].split(':')[0]);need=p+fee(p)
        if (c['t'],c['side']) in have:why='already logged'
        elif c['k'] in PROP.get(c['lg'],{}) and out.get(pl) in('Out','Doubtful','Injured Reserve'):why='player listed '+out[pl]
        elif c['k'] in PROP.get(c['lg'],{}) and c['side']=='yes' and p<.40:why='player over priced under 40%, a group that lost 5-6% in testing'
        elif not .15<=p<=.85 or a-b>.05:why='price or buy/sell gap outside limits'
        elif 1/need-1<MIN_PROFIT:why='pays too little'
        elif min(src)<need or sum(src)/len(src)-need<.02:why='gone on second look'
        elif p*sz<20:why=f'only ${p*sz:.0f} for sale'
        elif c['ts']<time.time():why='game started'
        elif (c['game'],c['k']) in ev:why='same game and bet type as one already logged'
        if why:print('dropped',c['t'],c['side'],why);continue
        ev.add((c['game'],c['k']));q=STAKE/need;mid=(a+b)/2;mid=mid if c['side']=='yes' else 1-mid
        names=[f'Polymarket says {c["pm"]:.0%}'] if c['pm'] is not None else [];names+=[f'DraftKings says {c["book"]:.0%}'] if c['book'] is not None else []
        r=dict(ticker=c['t'],side=c['side'],sport={'CFB':'College football','CBB':'College basketball','WCBB':"Women's college basketball"}.get(c['lg'],c['lg']),
            bet=(m['title'].rstrip('?') if c['side']=='yes' else 'NO on: '+m['title'].rstrip('?'))+f" ({c['game']})",st=c['ts'],own=None,chance=round(mid,4),poly=c['pm'],book=c['book'] and round(c['book'],4),price=p,pay=STAKE,profit=round(q-STAKE,2),
            day=str(D.datetime.fromtimestamp(c['ts'],ZoneInfo('America/Denver')).date()),won=None,made=int(time.time()),found=int(time.time()),live=False,
            reason=f"{' and '.join(names)} for the same bet, and Kalshi only needs {need:.0%} to break even.",warn='Kalshi may be reacting to news the other price has not caught up with.')
        P.append(r);print('LOGGED',r['bet'],p,r['reason'])
    save(P);print('snipes on record',len(P),'graded',sum(p.get('won') is not None for p in P))
if __name__=='__main__':main()
