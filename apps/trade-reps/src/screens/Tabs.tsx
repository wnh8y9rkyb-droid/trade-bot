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
        <View style={{ backgroundColor: '#3B2A8F', borderRadius: 24, paddingBottom: 6 }}>
          <LinearGradient colors={['#7C5CFF', '#4F46E5']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: 20 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Calendar size={26} />
              <Text style={{ color: '#fff', fontFamily: F.black, fontSize: 14, letterSpacing: 1, textTransform: 'uppercase' }}>
                {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
              </Text>
            </View>
            <Text style={{ color: '#fff', fontFamily: F.black, fontSize: 30, marginTop: 10 }}>Daily 5</Text>
            <Text style={{ color: 'rgba(255,255,255,0.92)', fontFamily: F.reg, fontSize: 15, marginTop: 2 }}>
              Same 5 puzzles for everyone today: sizing, fees, a backtest verdict, a code bug and a plan replay on real BTC candles.
            </Text>
            <View style={{ marginTop: 16 }}>
              {doneToday ? (
                <View style={{ backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Check size={24} />
                  <Text style={{ color: '#fff', fontFamily: F.black, fontSize: 16, flex: 1 }}>
                    Done today · {doneToday.score}/{doneToday.total}
                  </Text>
                  <Text style={{ color: '#fff', fontFamily: F.bold }}>New set tomorrow</Text>
                </View>
              ) : (
                <Btn label="Start today's 5" color="#fff" dark="rgba(0,0,0,0.25)" textColor="#4F46E5" onPress={onStart} />
              )}
            </View>
          </LinearGradient>
        </View>
      </FadeUp>
      <FadeUp delay={100}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Flame size={40} dim={!s.streak} />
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
                  <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: xp ? C.orange : C.bg2, borderWidth: 2, borderColor: isT ? C.orange : xp ? '#FFB547' : C.line }}>
                    {xp ? <Check size={18} /> : null}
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
        <Text style={T.h1}>Strategy gym</Text>
        <Text style={[T.dim, { marginTop: 4, fontSize: 15 }]}>
          Drill one skill at a time. Each label says how that idea did on data it was never tuned on. None of them is proven to make money.
        </Text>
      </FadeUp>
      <FadeUp delay={60}>
        <LiveMarketCard />
      </FadeUp>
      {GYM.map((g, i) => {
        const tone = g.tone === 'good' ? { bg: '#16301A', fg: '#86EFAC' } : g.tone === 'warn' ? { bg: '#33260E', fg: '#FCD34D' } : { bg: C.blueSoft, fg: '#93D9FF' };
        return (
          <FadeUp key={g.k} delay={80 + i * 70}>
            <Pressable onPress={() => { haptic('tap'); onStart(g); }} style={({ pressed }) => ({ transform: [{ translateY: pressed ? 3 : 0 }] })}>
              <View style={{ backgroundColor: C.card, borderRadius: 20, borderWidth: 2, borderBottomWidth: 5, borderColor: C.line, padding: 14 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 17, flex: 1 }}>{g.name}</Text>
                  <View style={{ backgroundColor: tone.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={{ color: tone.fg, fontFamily: F.black, fontSize: 11.5 }}>{g.badge}</Text>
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

export function ProfileTab({ onChangeLevel, onReset }: { onChangeLevel: () => void; onReset: () => void }) {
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
          <Text style={[T.h1, { marginTop: 10, color: cur.color }]}>{cur.name}</Text>
          <Text style={T.dim}>Rating {Math.round(s.rating)}</Text>
          <View style={{ alignSelf: 'stretch', marginTop: 16 }}>
            <Bar value={prog} color={cur.color} height={14} />
            <Text style={[T.dim, { marginTop: 6, textAlign: 'center' }]}>
              {nxt ? `${Math.max(0, Math.ceil(nxt.min - s.rating))} rating to ${nxt.name}` : 'Top rank reached'}
            </Text>
          </View>
        </Card>
      </FadeUp>
      <FadeUp delay={80}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Stat icon={<Flame size={26} dim={!s.streak} />} v={s.streak} l="Day streak" />
          <Stat icon={<Bolt size={26} />} v={s.xp} l="Total XP" />
          <Stat icon={<Gem size={26} />} v={s.gems} l="Gems" />
        </View>
      </FadeUp>
      <FadeUp delay={110}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: C.blueSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Flame size={30} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 17 }}>Streak freeze</Text>
              <Text style={T.dim}>Covers one missed day so your streak survives. You have {s.freezes}/2.</Text>
            </View>
          </View>
          <Btn
            label={s.freezes >= 2 ? 'Fully stocked' : `Get one · 50 gems`}
            small
            color={C.blue}
            dark={C.blueDark}
            disabled={s.gems < 50 || s.freezes >= 2}
            onPress={() => { if (buyFreeze()) haptic('good'); }}
            style={{ marginTop: 12 }}
            icon={<Gem size={18} />}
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
              <Text style={{ color: i === rk ? r.color : C.txt, fontFamily: F.black, fontSize: 16, flex: 1 }}>{r.name}</Text>
              <Text style={T.dim}>{r.min}+</Text>
            </View>
          ))}
          <Text style={[T.dim, { fontSize: 12, marginTop: 6 }]}>Your rank measures decision skill in practice puzzles. It does not mean you will make money trading.</Text>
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
                  <Bar value={v.n ? v.right / v.n : 0} height={10} color={C.blue} />
                </View>
              </View>
            ))}
          </Card>
        </FadeUp>
      )}
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Shield size={22} color={C.dim} />
          <Text style={[T.dim, { flex: 1 }]}>Level: {s.level ? s.level[0].toUpperCase() + s.level.slice(1) : '-'}</Text>
        </View>
        <Btn label="Change level" small outline onPress={onChangeLevel} style={{ marginTop: 12 }} />
        <Btn label="Reset progress" small outline onPress={onReset} style={{ marginTop: 10 }} />
      </Card>
      <Text style={[T.dim, { textAlign: 'center', fontSize: 12 }]}>Practice only. No real money, not financial advice.</Text>
    </ScrollView>
  );
}

function Stat({ icon, v, l }: { icon: React.ReactNode; v: number; l: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.card, borderRadius: 18, borderWidth: 2, borderColor: C.line, padding: 12, gap: 4 }}>
      {icon}
      <Text style={{ color: C.txt, fontFamily: F.black, fontSize: 20 }}>{v}</Text>
      <Text style={[T.dim, { fontSize: 12 }]}>{l}</Text>
    </View>
  );
}
