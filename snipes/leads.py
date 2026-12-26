"""Paper log for the two basketball leads: NBA new starters (points over) and women's college spreads that don't fit the game's other prices.
Reads public data only and places no bets. Writes leads.jsonl in the same format as snipes.jsonl, plus "lead". Losers are never removed.
Both leads are unproven (270 and 247 past bets), so this log is the test.
Starting lineups are confirmed about 15-20 minutes before tipoff and Kalshi lists the new starters' bets a few minutes later, while GitHub often starts
scheduled runs late. So a run that sees an NBA game coming up within HORIZON stays, and checks every EVERY seconds from WATCH minutes before each start until it."""
import json,os,time,datetime as D
from zoneinfo import ZoneInfo
import log_snipe,starter_scan,odd_one_out
from scan import H,fee
F=os.path.join(H,'leads.jsonl');STAKE=5.
HORIZON,WATCH=90*60,20*60   # seconds before a start: stay for it, and check closely
EVERY,WOMEN_EVERY=90,600    # seconds between checks
MAX_RUN=110*60              # must stay below the workflow's time limit
def row(o,lead,sport,bet,reason,warn):
    st=D.datetime.fromisoformat(o['tip']);p=o['pay'];t=int(time.time())
    return dict(ticker=o['ticker'],side=o['side'],sport=sport,bet=bet,st=st.timestamp(),own=o.get('our_chance'),chance=o['kalshi'],poly=None,price=p,pay=STAKE,profit=round(STAKE/(p+fee(p))-STAKE,2),
        day=str(st.astimezone(ZoneInfo('America/Denver')).date()),won=None,made=t,found=t,live=False,reason=reason,warn=warn,lead=lead,dollars_available=o['dollars_available'])
def load():return [json.loads(l) for l in open(F) if l.strip()] if os.path.exists(F) else []
def save(P):
    open(F+'.tmp','w').write(''.join(json.dumps(p)+'\n' for p in P));os.replace(F+'.tmp',F)
def key(r):   # one bet per player-game and one spread per game
    return r['lead'],r['ticker'].rsplit('-',1)[0] if r['lead']=='new starter' else r['ticker'].split('-')[1]
def attempt(name,f):   # one feed failing must not stop the other
    try:return f()
    except Exception as e:print(name,'failed:',type(e).__name__,e);return []
def starters():
    now=starter_scan.now=D.datetime.now(D.timezone.utc);starter_scan.LO=0;starter_scan.DAY=now.astimezone(starter_scan.ET).strftime('%Y%m%d')
    return [row(o,'new starter','NBA',f"{o['bet']} ({o['game']})",f"{o['player']} starts tonight after starting {o['starts_last_8']} recent games.",'He may still play limited minutes.') for o in starter_scan.main()]
def spreads():
    return [row(o,'odd one out',"Women's college basketball",('' if o['side']=='yes' else 'NO on: ')+f"{o['bet']} ({o['game']})","This price does not fit the other prices on the same game.",'Often only a few dollars are for sale at this price.') for o in odd_one_out.scan('w') if o['type']=='SPREAD']
def add(P,new,done):
    """Log each new bet once. A player Kalshi has no bet on yet never gets here, so he is looked up again on the next check."""
    for r in new:
        if key(r) in done or r['st']<time.time():continue
        done.add(key(r))   # the first usable price decides: waiting for a better one would not match the past-games test
        if r['profit']<log_snipe.MIN_PROFIT*r['pay']:print('skipped, pays too little:',r['bet']);continue
        P.append(r);save(P);print('LOGGED',r['bet'],r['price'])
def nba_starts():
    day=D.datetime.now(starter_scan.ET).strftime('%Y%m%d')
    return [D.datetime.fromisoformat(e['date'].replace('Z','+00:00')).timestamp() for e in starter_scan.js(f'{starter_scan.ESPN}scoreboard?dates={day}').get('events',[])]
def pause(starts,now):
    """Seconds until the next check, or None when no NBA game starts soon enough to wait for."""
    left=[s-now for s in starts if 0<s-now<=HORIZON]
    if not left:return None
    return min(EVERY,min(left)) if min(left)<=WATCH else min(WOMEN_EVERY,min(left)-WATCH)
def main():
    P=load();done={key(p) for p in P};begin=time.time();women=0
    starts=attempt('NBA schedule',nba_starts)
    while True:
        add(P,attempt('new starters',starters),done)
        if time.time()-women>=WOMEN_EVERY:women=time.time();add(P,attempt("women's spreads",spreads),done)
        wait=pause(starts,time.time())
        if wait is None or time.time()+wait-begin>MAX_RUN:break
        print(f'next check in {wait:.0f} seconds',flush=True);time.sleep(max(wait,1))
    log_snipe.grade(P);save(P)
    print('leads on record',len(P),'graded',sum(p.get('won') is not None for p in P))
if __name__=='__main__':main()
