import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ALL_LESSONS, LEVEL_START, UNITS } from './content/course';

export type Level = 'beginner' | 'intermediate' | 'advanced';
export type State = {
  level: Level | null;
  xp: number;
  rating: number;
  solved: number;
  streak: number;
  bestStreak: number;
  lastDay: string | null;
  xpByDay: Record<string, number>;
  done: Record<string, number>; // lessonId -> best accuracy 0..1 (or -1 = tested out)
  chests: Record<string, boolean>;
  gems: number;
  freezes: number;
  freezeUsed: string | null;
  daily: Record<string, { score: number; total: number }>;
  byType: Record<string, { n: number; right: number }>;
};

const DEFAULT: State = {
  level: null, xp: 0, rating: 800, solved: 0, streak: 0, bestStreak: 0, lastDay: null, xpByDay: {}, done: {}, chests: {}, gems: 0, freezes: 0, freezeUsed: null, daily: {}, byType: {},
};
const KEY = 'tradereps_v1';

export function today(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function yesterday() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return today(d);
}

type Ctx = {
  s: State;
  ready: boolean;
  setLevel: (l: Level | null) => void;
  answer: (type: string, puzzleRating: number, score: number) => number;
  finishLesson: (id: string, accuracy: number, xp: number) => { streakUp: boolean };
  finishDaily: (score: number, total: number, xp: number) => { streakUp: boolean };
  openChest: (unitId: string) => number;
  buyFreeze: () => boolean;
  reset: () => void;
};
const StoreCtx = createContext<Ctx>(null as any);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<State>(DEFAULT);
  const [ready, setReady] = useState(false);
  const ref = useRef(s);
  ref.current = s;

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v) {
          const loaded = { ...DEFAULT, ...JSON.parse(v) } as State;
          // streak breaks if a day was missed
          if (loaded.lastDay && loaded.lastDay !== today() && loaded.lastDay !== yesterday()) {
            const d2 = new Date();
            d2.setDate(d2.getDate() - 2);
            if (loaded.lastDay === today(d2) && loaded.freezes > 0 && loaded.streak > 0) {
              loaded.freezes -= 1;
              loaded.lastDay = yesterday();
              loaded.freezeUsed = today();
            } else loaded.streak = 0;
          }
          setS(loaded);
        }
      })
      .finally(() => setReady(true));
  }, []);

  const commit = useCallback((n: State) => {
    ref.current = n;
    setS(n);
    AsyncStorage.setItem(KEY, JSON.stringify(n)).catch(() => {});
  }, []);

  const setLevel = useCallback((l: Level | null) => {
    const n = { ...ref.current, level: l, done: { ...ref.current.done } };
    if (l) {
      const start = LEVEL_START[l];
      UNITS.slice(0, start).forEach((u) => {
        u.lessons.forEach((les) => {
          if (n.done[les.id] === undefined) n.done[les.id] = -1;
        });
      });
    }
    commit(n);
  }, [commit]);

  const answer = useCallback((type: string, pr: number, score: number) => {
    const cur = ref.current;
    const exp = 1 / (1 + Math.pow(10, (pr - cur.rating) / 400));
    const d = 24 * (score - exp);
    const bt = { ...cur.byType };
    const t = bt[type] || { n: 0, right: 0 };
    bt[type] = { n: t.n + 1, right: t.right + (score >= 1 ? 1 : 0) };
    commit({ ...cur, rating: Math.max(100, cur.rating + d), solved: cur.solved + 1, byType: bt });
    return d;
  }, [commit]);

  const bump = (cur: State, xp: number) => {
    const t = today();
    let streak = cur.streak;
    let streakUp = false;
    if (cur.lastDay !== t) {
      streak = cur.lastDay === yesterday() ? cur.streak + 1 : 1;
      streakUp = true;
    }
    return {
      next: { ...cur, xp: cur.xp + xp, streak, bestStreak: Math.max(cur.bestStreak, streak), lastDay: t, xpByDay: { ...cur.xpByDay, [t]: (cur.xpByDay[t] || 0) + xp } },
      streakUp,
    };
  };

  const finishLesson = useCallback((id: string, acc: number, xp: number) => {
    const cur = ref.current;
    const { next, streakUp } = bump(cur, xp);
    if (id !== 'gym') next.done = { ...cur.done, [id]: Math.max(acc, cur.done[id] ?? 0) };
    if (acc === 1) next.gems = cur.gems + 5;
    commit(next);
    return { streakUp };
  }, [commit]);

  const finishDaily = useCallback((score: number, total: number, xp: number) => {
    const cur = ref.current;
    const { next, streakUp } = bump(cur, xp);
    next.daily = { ...cur.daily, [today()]: { score, total } };
    commit(next);
    return { streakUp };
  }, [commit]);

  const openChest = useCallback((unitId: string) => {
    const cur = ref.current;
    if (cur.chests[unitId]) return 0;
    const g = 25;
    commit({ ...cur, gems: cur.gems + g, chests: { ...cur.chests, [unitId]: true } });
    return g;
  }, [commit]);

  const buyFreeze = useCallback(() => {
    const cur = ref.current;
    if (cur.gems < 50 || cur.freezes >= 2) return false;
    commit({ ...cur, gems: cur.gems - 50, freezes: cur.freezes + 1 });
    return true;
  }, [commit]);

  const reset = useCallback(() => commit(DEFAULT), [commit]);

  return <StoreCtx.Provider value={{ s, ready, setLevel, answer, finishLesson, finishDaily, openChest, buyFreeze, reset }}>{children}</StoreCtx.Provider>;
}

export const useStore = () => useContext(StoreCtx);

export function nextLessonId(done: State['done']) {
  return ALL_LESSONS.find((l) => done[l.id] === undefined)?.id ?? null;
}
