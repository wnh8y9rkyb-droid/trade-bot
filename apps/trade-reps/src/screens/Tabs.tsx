import { Platform, Switch } from 'react-native';
import { HOURS, RemindCfg, hourLabel } from '../reminders';
import { LegalDoc, LegalLinks } from './Legal';
import { CLOUD_ON } from '../cloud';
import React from 'react';
import { Dimensions, Pressable, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { C, F, RANKS, rankIndex } from '../theme';
import { Bar, Btn, Card, FadeUp, T, haptic } from '../components/ui';
import { Calendar, Flame, RankBadge, Bolt, Check, Shield, Gem } from '../components/icons';
import { CandleChart } from '../components/charts';
import { GYM, GymItem } from '../content/course';
import { SEGS } from '../content/puzzles';
import { today, useStore } from '../store';
import { TIERS, standings, weekEnds, weekKey } from '../league';
import { LiveMarketCard, RiskCalculator } from '../components/LiveMarket';
import { Chest } from '../components/icons';

const W = Math.min(Dimensions.get('window').width, 520);

export function DailyTab({ onStart }: { onStart: () => void }) {
  const { s } = useStore();
  const t = today();
  const doneToday = s.daily[t];
  const days = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return { key: today(d), label: ['S', 'M', 'T', 'W', 'T', 'F', 'S'][d.getDay()] };
  });
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 14 }}>
      <FadeUp>
        <View style={{ borderRadius: 20, borderWidth: 1, borderColor: '#C9CCFF', overflow: 'hidden' }}>
          <LinearGradient colors={['#EEF0FF', '#F2F3F7']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 20 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Calendar size={20} color={C.accent} />
              <Text style={[T.label, { color: C.accent }]}>
                {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
              </Text>
            </View>
            <Text style={{ color: C.txt, fontFamily: F.serif, fontSize: 30, lineHeight: 38, letterSpacing: -0.9, marginTop: 8 }}>Daily 5</Text>
            <Text style={[T.dim, { fontSize: 15, lineHeight: 22, marginTop: 2 }]}>
              5 puzzles today: sizing, fees, a hands-on chart task, a backtest verdict and one more, all on real BTC data.
            </Text>
            <View style={{ marginTop: 16 }}>
              {doneToday ? (
                <View style={{ backgroundColor: C.greenSoft, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Check size={20} color={C.green} />
                  <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15, flex: 1 }}>
                    Done today · {doneToday.score}/{doneToday.total}
                  </Text>
                  <Text style={[T.dim, { fontSize: 13 }]}>New set tomorrow</Text>
                </View>
              ) : (
                <Btn label="Start today's 5" onPress={onStart} />
              )}
            </View>
          </LinearGradient>
        </View>
      </FadeUp>
      <FadeUp delay={100}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Flame size={32} dim={!s.streak} />
            <View style={{ flex: 1 }}>
              <Text style={T.h2}>{s.streak} day streak</Text>
              <Text style={T.dim}>Best: {s.bestStreak} {s.bestStreak === 1 ? 'day' : 'days'}. Any lesson or Daily 5 counts.</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 }}>
            {days.map((d) => {
              const xp = s.xpByDay[d.key] || 0;
              const isT = d.key === t;
              return (
                <View key={d.key} style={{ alignItems: 'center', gap: 6 }}>
                  <Text style={[T.label, { color: isT ? C.orange : C.faint }]}>{d.label}</Text>
                  <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: xp ? C.orange : C.bg2, borderWidth: 1, borderColor: isT ? C.orange : xp ? C.orange : C.line }}>
                    {xp ? <Check size={16} color="#fff" /> : null}
                  </View>
                </View>
              );
            })}
          </View>
        </Card>
      </FadeUp>
      <FadeUp delay={180}>
        <Card>
          <Text style={T.label}>Daily goal</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
            <Bolt size={26} />
            <View style={{ flex: 1 }}>
              <Bar value={Math.min(1, (s.xpByDay[t] || 0) / 50)} color={C.gold} />
            </View>
            <Text style={{ color: C.txt, fontFamily: F.black }}>{Math.min(50, s.xpByDay[t] || 0)}/50 XP</Text>
          </View>
        </Card>
      </FadeUp>
    </ScrollView>
  );
}

export function GymTab({ onStart }: { onStart: (g: GymItem) => void }) {
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 12 }}>
      <FadeUp>
        <Text style={T.h1}>Drills</Text>
        <Text style={[T.dim, { marginTop: 4, fontSize: 15 }]}>
          Drill one skill at a time with the strategy gym. Each label says how that idea did on data it was never tuned on. None of them is proven to make money.
        </Text>
      </FadeUp>
      <FadeUp delay={60}>
        <LiveMarketCard />
      </FadeUp>
      {GYM.map((g, i) => {
        const tone = g.tone === 'good' ? { bg: C.greenSoft, fg: C.green } : g.tone === 'warn' ? { bg: '#FFF6E0', fg: C.gold } : { bg: C.accentSoft, fg: '#AEB2FF' };
        return (
          <FadeUp key={g.k} delay={80 + i * 70}>
            <Pressable onPress={() => { haptic('tap'); onStart(g); }} style={({ pressed }) => ({ transform: [{ translateY: pressed ? 3 : 0 }] })}>
              <View style={{ backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: 14 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: C.txt, fontFamily: F.head, fontSize: 17, flex: 1 }}>{g.name}</Text>
                  <View style={{ backgroundColor: tone.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={{ color: tone.fg, fontFamily: F.bold, fontSize: 11.5 }}>{g.badge}</Text>
                  </View>
                </View>
                <View style={{ backgroundColor: C.bg2, borderRadius: 12, marginTop: 10, padding: 6 }}>
                  <CandleChart c={SEGS[g.seg].c.slice(0, 60)} width={W - 72} height={54} ema={g.ema ? [20, 50] : undefined} />
                </View>
                <Text style={[T.dim, { marginTop: 8 }]}>{g.desc}</Text>
              </View>
            </Pressable>
          </FadeUp>
        );
      })}
      <Text style={[T.label, { marginTop: 10 }]}>Tools</Text>
      <RiskCalculator />
    </ScrollView>
  );
}

export function ProfileTab({ onChangeLevel, onReset, onDelete, onBackup, remind, onRemind, onLegal }: { onChangeLevel: () => void; onReset: () => void; onDelete: () => void; onBackup: () => void; remind: RemindCfg; onRemind: (c: RemindCfg) => void; onLegal: (d: LegalDoc) => void }) {
  const { s, buyFreeze } = useStore();
  const rk = rankIndex(s.rating);
  const cur = RANKS[rk];
  const nxt = RANKS[rk + 1];
  const prog = nxt ? (s.rating - cur.min) / (nxt.min - cur.min) : 1;
  const types = Object.entries(s.byType);
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 14 }}>
      <FadeUp>
        <Card style={{ alignItems: 'center', paddingVertical: 22 }}>
          <RankBadge color={cur.color} level={rk} size={96} />
          <Text style={[T.h1, { marginTop: 10 }]}>{cur.name}</Text>
          <Text style={T.dim}>{Math.round(s.rating)} rank points</Text>
          <View style={{ alignSelf: 'stretch', marginTop: 16 }}>
            <Bar value={prog} color={cur.color} height={14} />
            <Text style={[T.dim, { marginTop: 6, textAlign: 'center' }]}>
              {nxt ? `${Math.max(1, Math.ceil((nxt.min - s.rating) / 10))} more right answers to ${nxt.name}` : 'Top rank reached'}
            </Text>
          </View>
        </Card>
      </FadeUp>
      <FadeUp delay={80}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Stat icon={<Flame size={22} dim={!s.streak} />} v={s.streak} l="Day streak" />
          <Stat icon={<Bolt size={20} />} v={s.xp} l="Total XP" />
          <Stat icon={<Gem size={20} />} v={s.gems} l="Gems" />
        </View>
      </FadeUp>
      <FadeUp delay={110}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: '#FFF1E3', alignItems: 'center', justifyContent: 'center' }}>
              <Flame size={24} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.txt, fontFamily: F.head, fontSize: 17 }}>Streak freeze</Text>
              <Text style={T.dim}>Covers one missed day so your streak survives. You have {s.freezes}/2.</Text>
            </View>
          </View>
          <Btn
            label={s.freezes >= 2 ? 'Fully stocked' : `Get one · 50 gems`}
            small
            disabled={s.gems < 50 || s.freezes >= 2}
            onPress={() => { if (buyFreeze()) haptic('good'); }}
            style={{ marginTop: 12 }}
            icon={<Gem size={18} color="#fff" />}
          />
          <Text style={[T.dim, { fontSize: 12, marginTop: 8 }]}>Earn gems with perfect lessons (+5) and unit chests (+25).</Text>
          {s.freezeUsed === today() && <Text style={{ color: C.blue, fontFamily: F.bold, marginTop: 6 }}>A freeze saved your streak yesterday.</Text>}
        </Card>
      </FadeUp>
      <FadeUp delay={140}>
        <Card>
          <Text style={T.label}>Rank ladder</Text>
          {RANKS.map((r, i) => (
            <View key={r.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, opacity: i <= rk ? 1 : 0.45 }}>
              <RankBadge color={r.color} level={i} size={34} />
              <Text style={{ color: i === rk ? r.color : C.txt, fontFamily: F.bold, fontSize: 15.5, flex: 1 }}>{r.name}</Text>
              <Text style={T.dim}>{r.min / 10} right</Text>
            </View>
          ))}
          <Text style={[T.dim, { fontSize: 12, marginTop: 6 }]}>Every right answer is worth 10 rank points, so each rank takes an exact number of right answers. Wrong answers earn 0, and you never get the same question twice. Your rank measures decision skill in practice, not trading profits.</Text>
        </Card>
      </FadeUp>
      {types.length > 0 && (
        <FadeUp delay={200}>
          <Card>
            <Text style={T.label}>Accuracy by skill</Text>
            {types.map(([k, v]) => (
              <View key={k} style={{ marginTop: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: C.txt, fontFamily: F.bold }}>{k}</Text>
                  <Text style={T.dim}>
                    {v.right}/{v.n}
                  </Text>
                </View>
                <View style={{ marginTop: 6 }}>
                  <Bar value={v.n ? v.right / v.n : 0} color={C.accent} />
                </View>
              </View>
            ))}
          </Card>
        </FadeUp>
      )}
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.txt, fontFamily: F.head, fontSize: 17 }}>Practice reminders</Text>
            <Text style={[T.dim, { marginTop: 2 }]}>{Platform.OS === 'web' ? 'Reminders work in the phone app.' : remind.on ? `Daily at ${hourLabel(remind.hour)}, skipped on days you already practiced.` : 'Off'}</Text>
          </View>
          <Switch
            value={remind.on}
            disabled={Platform.OS === 'web'}
            onValueChange={(v) => onRemind({ ...remind, on: v, asked: true })}
            trackColor={{ true: C.accentDark, false: C.line }}
            thumbColor="#fff"
          />
        </View>
        {remind.on ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            {HOURS.map((h) => {
              const on = h === remind.hour;
              return (
                <Pressable key={h} onPress={() => onRemind({ ...remind, hour: h })} style={{ flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center', backgroundColor: on ? C.accentSoft : C.cardHi, borderWidth: 1, borderColor: on ? C.accent : C.line }}>
                  <Text style={{ color: on ? C.txt : C.dim, fontFamily: F.bold, fontSize: 13 }}>{hourLabel(h)}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </Card>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Shield size={22} color={C.dim} />
          <Text style={[T.dim, { flex: 1 }]}>Level: {s.level ? s.level[0].toUpperCase() + s.level.slice(1) : '-'}</Text>
        </View>
        <Btn label="Change level" small outline onPress={onChangeLevel} style={{ marginTop: 12 }} />
        <Btn label="Reset progress" small outline onPress={onReset} style={{ marginTop: 10 }} />
      </Card>
      <Card>
        <Text style={{ color: C.txt, fontFamily: F.head, fontSize: 17 }}>Account</Text>
        <Text style={[T.dim, { marginTop: 2 }]}>{s.account?.email ? `${s.account.name ? s.account.name + ' · ' : ''}${s.account.email}` : 'Guest (no email saved)'}</Text>
        {CLOUD_ON ? (
          s.account?.uid ? (
            <Text style={{ color: C.green, fontFamily: F.bold, fontSize: 13, marginTop: 6 }}>Signed in with {s.account.via === 'apple' ? 'Apple' : 'email'} · progress backed up online</Text>
          ) : (
            <Btn label="Back up progress" small onPress={onBackup} style={{ marginTop: 12 }} />
          )
        ) : null}
        <Pressable onPress={onDelete} hitSlop={8} style={{ marginTop: 12 }}>
          <Text style={{ color: C.red, fontFamily: F.bold, fontSize: 14.5 }}>Delete account</Text>
        </Pressable>
        <Text style={[T.dim, { fontSize: 12, marginTop: 4 }]}>{s.account?.uid ? 'Erases your account and all progress from this phone and our server for good.' : 'Erases your account and all progress from this phone for good.'}</Text>
      </Card>
      <Text style={[T.dim, { textAlign: 'center', fontSize: 12 }]}>Practice only. No real money, not financial advice.</Text>
      <LegalLinks onOpen={onLegal} />
    </ScrollView>
  );
}

function Stat({ icon, v, l }: { icon: React.ReactNode; v: number; l: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 12, gap: 4 }}>
      {icon}
      <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 20, lineHeight: 26 }}>{v}</Text>
      <Text style={[T.dim, { fontSize: 12 }]}>{l}</Text>
    </View>
  );
}

export function LeagueTab() {
  const { s } = useStore();
  const tier = TIERS[s.league];
  const rows = standings(s);
  const me = rows.findIndex((r) => r.me);
  const lastWk = (() => { const d = new Date(); d.setDate(d.getDate() - 7); return weekKey(d); })();
  const res = s.leagueResult && s.leagueResult.week === lastWk ? s.leagueResult : null;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }}>
      <FadeUp>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginBottom: 6 }}>
          {TIERS.map((t, i) => (
            <View key={t.name} style={{ opacity: i === s.league ? 1 : i < s.league ? 0.55 : 0.25, transform: [{ scale: i === s.league ? 1.15 : 1 }] }}>
              <RankBadge color={t.color} level={i} size={i === s.league ? 50 : 38} />
            </View>
          ))}
        </View>
        <Text style={[T.h1, { textAlign: 'center' }]}>{tier.name} League</Text>
        <Text style={[T.dim, { textAlign: 'center' }]}>Top 5 move up{s.league > 0 ? ', bottom 5 move down' : ''} · ends in {weekEnds()}</Text>
      </FadeUp>
      {res && (
        <Card style={{ borderColor: res.moved > 0 ? C.green : res.moved < 0 ? C.red : C.line }}>
          <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 15 }}>
            Last week you finished #{res.place}. {res.moved > 0 ? `Promoted to ${tier.name}!` : res.moved < 0 ? `Moved down to ${tier.name}.` : `You stay in ${tier.name}.`}
          </Text>
        </Card>
      )}
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {rows.map((r, i) => {
          const zoneUp = i === 4;
          const zoneDown = s.league > 0 && i === 24;
          return (
            <View key={r.name}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: r.me ? C.accentSoft : 'transparent' }}>
                <Text style={{ width: 24, color: i < 5 ? C.green : s.league > 0 && i >= 25 ? C.red : C.faint, fontFamily: F.bold, fontSize: 14, textAlign: 'center' }}>{i + 1}</Text>
                <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: r.me ? C.accent : avatarColor(r.name) }}>
                  <Text style={{ color: '#fff', fontFamily: F.bold, fontSize: 13 }}>{r.name[0].toUpperCase()}</Text>
                </View>
                <Text style={{ flex: 1, color: r.me ? C.txt : C.dim, fontFamily: r.me ? F.bold : F.med, fontSize: 15 }}>{r.name}</Text>
                <Text style={{ color: r.me ? C.txt : C.dim, fontFamily: F.bold, fontSize: 14 }}>{r.xp} XP</Text>
              </View>
              {zoneUp && <Zone label="Promotion zone" color={C.green} />}
              {zoneDown && <Zone label="Demotion zone" color={C.red} />}
              {!zoneUp && !zoneDown && i < rows.length - 1 && <View style={{ height: 1, backgroundColor: C.line, marginLeft: 50 }} />}
            </View>
          );
        })}
      </Card>
      <Text style={[T.dim, { fontSize: 12.5, textAlign: 'center' }]}>
        You are #{me + 1} this week. League XP only comes from right answers. Rivals are simulated practice opponents until online leagues launch; your score is real.
      </Text>
    </ScrollView>
  );
}

function Zone({ label, color }: { label: string; color: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 6 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: color, opacity: 0.4 }} />
      <Text style={{ color, fontFamily: F.bold, fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase' }}>{label}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: color, opacity: 0.4 }} />
    </View>
  );
}

const AV = ['#4CC9F0', '#B48CFF', '#F2C14E', '#2FD98A', '#FF9F43', '#3DD6D0', '#FF8FA3'];
function avatarColor(n: string) {
  let h = 0;
  for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AV[h % AV.length];
}
