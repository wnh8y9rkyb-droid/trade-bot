import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { C, F } from '../theme';
import { haptic } from '../components/ui';
import { State, useStore } from '../store';
import { ALL_LESSONS } from '../content/course';

/**
 * First-week plan: one short to-do list per day for the first 7 days, built to get new players
 * through days 1 to 3. Every goal is a running total, so it works on the free plan and
 * nothing is lost if someone skips a day.
 */
type Stats = { lessons: number; dailies: number; trades: number; stopTrades: number; right: number; best: number };
type Goal = { t: string; ok: (x: Stats) => boolean; go: 'lesson' | 'daily' | 'trade' };
const DAYS: { title: string; why: string; goals: Goal[] }[] = [
  { title: 'Learn the chart', why: 'Two small wins to start.', goals: [
    { t: 'Finish your first lesson', ok: (x) => x.lessons >= 1, go: 'lesson' },
    { t: 'Place your first paper trade', ok: (x) => x.trades >= 1, go: 'trade' },
  ] },
  { title: 'Build the habit', why: 'Show up two days in a row.', goals: [
    { t: 'Do your first Daily 5', ok: (x) => x.dailies >= 1, go: 'daily' },
    { t: 'Finish 2 lessons in total', ok: (x) => x.lessons >= 2, go: 'lesson' },
  ] },
  { title: 'Protect your money', why: 'Day 3 is where most people quit. Not you.', goals: [
    { t: 'Finish Unit 1 (3 lessons)', ok: (x) => x.lessons >= 3, go: 'lesson' },
    { t: 'Place a trade with a stop-loss', ok: (x) => x.stopTrades >= 1, go: 'trade' },
  ] },
  { title: 'Make it routine', why: 'Same time, every day.', goals: [
    { t: 'Do 2 Daily 5s in total', ok: (x) => x.dailies >= 2, go: 'daily' },
    { t: 'Place 2 paper trades in total', ok: (x) => x.trades >= 2, go: 'trade' },
  ] },
  { title: 'Earn your first rank', why: 'Right answers only.', goals: [
    { t: 'Do 3 Daily 5s in total', ok: (x) => x.dailies >= 3, go: 'daily' },
    { t: 'Get 10 right answers (Chart Rookie)', ok: (x) => x.right >= 10, go: 'daily' },
  ] },
  { title: 'Trade with a plan', why: 'Stop first, then entry.', goals: [
    { t: 'Do 4 Daily 5s in total', ok: (x) => x.dailies >= 4, go: 'daily' },
    { t: 'Place 3 trades with a stop-loss', ok: (x) => x.stopTrades >= 3, go: 'trade' },
  ] },
  { title: 'Lock it in', why: 'One week of reps.', goals: [
    { t: 'Do 5 Daily 5s in total', ok: (x) => x.dailies >= 5, go: 'daily' },
    { t: 'Reach a 3-day streak', ok: (x) => x.best >= 3, go: 'daily' },
  ] },
];

export function planDay(s: State) {
  return s.account ? Math.floor((Date.now() - s.account.at) / 86400000) + 1 : 1;
}

export default function WeekPlan({ onLesson, onDaily, onTrade }: { onLesson: () => void; onDaily: () => void; onTrade: () => void }) {
  const { s } = useStore();
  const [sim, setSim] = useState<{ trades: number; stops: number } | null>(null);
  useEffect(() => {
    AsyncStorage.getItem('tradereps_sim_v1')
      .then((v) => {
        const t = v ? JSON.parse(v).trades || [] : [];
        setSim({ trades: t.length, stops: t.filter((x: { stop: number | null }) => x.stop != null).length });
      })
      .catch(() => setSim({ trades: 0, stops: 0 }));
  }, []);
  const day = planDay(s);
  if (day > 8 || !sim) return null;
  const st: Stats = {
    lessons: ALL_LESSONS.filter((l) => s.done[l.id] !== undefined && s.done[l.id] >= 0).length,
    dailies: Object.keys(s.daily).length,
    trades: sim.trades,
    stopTrades: sim.stops,
    right: Math.floor(s.rating / 10),
    best: s.bestStreak,
  };
  const dayDone = DAYS.map((d) => d.goals.every((g) => g.ok(st)));
  const allDone = dayDone.every(Boolean);
  if (day === 8 && !allDone) return null;
  const idx = Math.min(day, 7) - 1;
  const d = DAYS[idx];
  const go = (g: Goal) => { haptic('tap'); (g.go === 'lesson' ? onLesson : g.go === 'daily' ? onDaily : onTrade)(); };
  return (
    <View style={{ marginHorizontal: 24, marginTop: -8, marginBottom: 16, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: C.accent, fontFamily: F.bold, fontSize: 11, letterSpacing: 0.6 }}>YOUR FIRST WEEK · DAY {idx + 1} OF 7</Text>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {DAYS.map((_, i) => (
            <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dayDone[i] ? C.green : i === idx ? C.accent : C.line }} />
          ))}
        </View>
      </View>
      {allDone ? (
        <>
          <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 17, marginTop: 8 }}>Week one complete ✓</Text>
          <Text style={{ color: C.dim, fontFamily: F.reg, fontSize: 13.5, marginTop: 2 }}>You built the habit. Keep going one lesson and one Daily 5 a day.</Text>
        </>
      ) : (
        <>
          <Text style={{ color: C.txt, fontFamily: F.bold, fontSize: 17, marginTop: 8 }}>{d.title}</Text>
          <Text style={{ color: C.dim, fontFamily: F.reg, fontSize: 13.5, marginTop: 2 }}>{dayDone[idx] ? 'Done for today. Come back tomorrow for the next step.' : d.why}</Text>
          <View style={{ marginTop: 10, gap: 8 }}>
            {d.goals.map((g) => {
              const ok = g.ok(st);
              return (
                <Pressable key={g.t} disabled={ok} onPress={() => go(g)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: ok ? 0 : 1.5, borderColor: C.faint, backgroundColor: ok ? C.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                    {ok ? <Text style={{ color: '#06140C', fontFamily: F.bold, fontSize: 13 }}>✓</Text> : null}
                  </View>
                  <Text style={{ flex: 1, color: ok ? C.faint : C.txt, fontFamily: F.med, fontSize: 14.5, textDecorationLine: ok ? 'line-through' : 'none' }}>{g.t}</Text>
                  {!ok ? <Text style={{ color: C.accent, fontFamily: F.bold, fontSize: 13 }}>Go ›</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}
