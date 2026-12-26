"""Paper log for the two basketball leads: NBA new starters (points over) and women's college spreads that don't fit the game's other prices.
Reads public data only and places no bets. Writes leads.jsonl in the same format as snipes.jsonl, plus "lead". Losers are never removed.
Both leads are unproven (270 and 247 past bets), so this log is the test."""
import json,os,time,datetime as D
from zoneinfo import ZoneInfo
import log_snipe,starter_scan,odd_one_out
from scan import H,fee
F=os.path.join(H,'leads.jsonl');STAKE=5.
def row(o,lead,sport,bet,reason,warn):
    st=D.datetime.fromisoformat(o['tip']);p=o['pay'];t=int(time.time())
    return dict(ticker=o['ticker'],side=o['side'],sport=sport,bet=bet,st=st.timestamp(),own=o.get('our_chance'),chance=o['kalshi'],poly=None,price=p,pay=STAKE,profit=round(STAKE/(p+fee(p))-STAKE,2),
        day=str(st.astimezone(ZoneInfo('America/Denver')).date()),won=None,made=t,found=t,live=False,reason=reason,warn=warn,lead=lead,dollars_available=o['dollars_available'])
def main():
    P=[json.loads(l) for l in open(F) if l.strip()] if os.path.exists(F) else [];new=[]
    def attempt(name,f):   # one feed failing must not stop the other
        try:new.extend(f())
        except Exception as e:print(name,'failed:',type(e).__name__,e)
    attempt('new starters',lambda:[row(o,'new starter','NBA',f"{o['bet']} ({o['game']})",f"{o['player']} starts tonight after starting {o['starts_last_8']} recent games.",'He may still play limited minutes.') for o in starter_scan.main()])
    attempt("women's spreads",lambda:[row(o,'odd one out',"Women's college basketball",('' if o['side']=='yes' else 'NO on: ')+f"{o['bet']} ({o['game']})","This price does not fit the other prices on the same game.",'Often only a few dollars are for sale at this price.') for o in odd_one_out.scan('w') if o['type']=='SPREAD'])
    # one bet per player-game and one spread per game
    key=lambda r:(r['lead'],r['ticker'].rsplit('-',1)[0] if r['lead']=='new starter' else r['ticker'].split('-')[1]);seen={key(p) for p in P}
    for r in new:
        if r['profit']<log_snipe.MIN_PROFIT*r['pay']:print('skipped, pays too little:',r['bet']);continue
        if key(r) in seen or r['st']<time.time():continue
        seen.add(key(r));P.append(r);print('LOGGED',r['bet'],r['price'])
    log_snipe.grade(P);open(F+'.tmp','w').write(''.join(json.dumps(p)+'\n' for p in P));os.replace(F+'.tmp',F)
    print('leads on record',len(P),'graded',sum(p.get('won') is not None for p in P))
if __name__=='__main__':main()
