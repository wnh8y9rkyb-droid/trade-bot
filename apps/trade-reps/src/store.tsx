import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ALL_LESSONS, LEVEL_START, UNITS } from './content/course';
import { Seen, addSeen } from './content/fresh';
import { Review, applyResults } from './content/review';
import type { Puzzle } from './content/puzzles';
import { PAYMENTS_LIVE } from './payments';
import { CLOUD_ON, deleteCloudAccount, pullState, pushState } from './cloud';

export type Level = 'beginner' | 'intermediate' | 'advanced';
export type Profile = { coins: string[]; style: string; strategies: string[]; struggles: string[]; minutes: number; goal?: string; future?: string; regret?: string };
export type Account = { name: string; email: string; via: 'email' | 'apple' | 'google' | 'guest'; at: number; uid?: string /* set when signed in online */ };
export type State = {
  profile?: Profile | null;
  account?: Account | null;
  trialStart?: number | null;
  pro?: boolean;
  paywallSeen?: boolean;
  level: Level | null;
  xp: number;
  rating: number; // rank points: only go up, earned by right answers
  v?: number;
  league: number; // tier index
  leagueWeek: string | null;
  leagueResult: { week: string; place: number; moved: number } | null;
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
  seen?: Seen; // questions already answered, so they are not recycled
  review?: Review; // skills missed, scheduled to come back as new questions
};

const DEFAULT: State = {
  v: 2, league: 0, leagueWeek: null, leagueResult: null,
  level: null, xp: 0, rating: 0, solved: 0, streak: 0, bestStreak: 0, lastDay: null, xpByDay: {}, done: {}, chests: {}, gems: 0, freezes: 0, freezeUsed: null, daily: {}, byType: {},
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
  markSeen: (key: string, ok: boolean) => void;
  applyReview: (items: { p: Puzzle; ok: boolean; unitId?: string }[], clearAny?: boolean) => void;
  finishLesson: (id: string, accuracy: number, xp: number) => { streakUp: boolean };
  finishDaily: (score: number, total: number, xp: number) => { streakUp: boolean };
  openChest: (unitId: string) => number;
  buyFreeze: () => boolean;
  reset: () => void;
  setProfile: (p: Profile, l: Level) => void;
  signIn: (a: Account) => Promise<void>;
  syncPro: (v: boolean) => void;
  deleteAccount: () => Promise<void>;
  startTrial: () => void;
  setPro: () => void;
  skipPaywall: () => void;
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
          if (loaded.v !== 2) {
            loaded.v = 2;
            loaded.rating = 0; // switched from Elo to rank points
          }
          settleLeague(loaded);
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

  const pushTimer = useRef<any>(null);
  const commit = useCallback((n: State) => {
    ref.current = n;
    setS(n);
    AsyncStorage.setItem(KEY, JSON.stringify(n)).catch(() => {});
    // signed in online: back up progress a few seconds after the last change
    if (CLOUD_ON && n.account?.uid) {
      clearTimeout(pushTimer.current);
      pushTimer.current = setTimeout(() => { pushState(ref.current).catch(() => {}); }, 3000);
    }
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
    // Rank points: every right answer is exactly 10 RP, so each rank takes an exact number of right answers. Wrong = 0.
    const d = score >= 1 ? RP_PER_RIGHT : 0;
    const bt = { ...cur.byType };
    const t = bt[type] || { n: 0, right: 0 };
    bt[type] = { n: t.n + 1, right: t.right + (score >= 1 ? 1 : 0) };
    commit({ ...cur, rating: cur.rating + d, solved: cur.solved + 1, byType: bt });
    return d;
  }, [commit]);

  const markSeen = useCallback((key: string, ok: boolean) => {
    commit({ ...ref.current, seen: addSeen(ref.current.seen, key, ok) });
  }, [commit]);

  const applyReview = useCallback((items: { p: Puzzle; ok: boolean; unitId?: string }[], clearAny = false) => {
    commit({ ...ref.current, review: applyResults(ref.current.review, items, today(), clearAny) });
  }, [commit]);

  const bump = (cur0: State, xp: number) => {
    let cur = cur0;
    const t = today();
    let streak = cur.streak;
    let streakUp = false;
    if (cur.lastDay !== t) {
      streak = cur.lastDay === yesterday() ? cur.streak + 1 : 1;
      streakUp = true;
    }
    if (!cur.leagueWeek) cur = { ...cur, leagueWeek: weekKey() };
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
  // Delete account: erase everything stored on this phone and start over from the first screen
  const deleteAccount = useCallback(async () => {
    clearTimeout(pushTimer.current);
    if (ref.current.account?.uid) await deleteCloudAccount(); // throws if the server delete fails, so nothing is wiped locally
    await AsyncStorage.multiRemove(['tradereps_sim_v1', 'tradereps_remind_v1']).catch(() => {});
    commit({ ...DEFAULT });
  }, [commit]);
  const setProfile = useCallback((p: Profile, l: Level) => {
    commit({ ...ref.current, profile: p });
    setLevel(l);
  }, [commit, setLevel]);
  const signIn = useCallback(async (a: Account) => {
    if (!a.uid) { commit({ ...ref.current, account: a }); return; }
    // Online sign-in: keep whichever copy has more progress (a new phone has none), then back it up.
    let remote: State | null = null;
    try { remote = (await pullState())?.state ?? null; } catch {}
    const local = ref.current;
    const useRemote = !!remote && (remote.xp ?? 0) > (local.xp ?? 0);
    const base = useRemote ? ({ ...DEFAULT, ...remote } as State) : local;
    const n: State = { ...base, account: { ...a, name: a.name || base.account?.name || '' } };
    commit(n);
    pushState(n).catch(() => {});
  }, [commit]);
  const startTrial = useCallback(() => commit({ ...ref.current, trialStart: Date.now(), paywallSeen: true }), [commit]);
  const setPro = useCallback(() => commit({ ...ref.current, pro: true, paywallSeen: true }), [commit]);
  const syncPro = useCallback((v: boolean) => { if (!!ref.current.pro !== v) commit({ ...ref.current, pro: v }); }, [commit]);
  const skipPaywall = useCallback(() => commit({ ...ref.current, paywallSeen: true }), [commit]);

  return <StoreCtx.Provider value={{ s, ready, setLevel, answer, markSeen, applyReview, finishLesson, finishDaily, openChest, buyFreeze, reset, deleteAccount, setProfile, signIn, startTrial, setPro, syncPro, skipPaywall }}>{children}</StoreCtx.Provider>;
}

import { weekKey, standings } from './league';
function settleLeague(st: State) {
  const wk = weekKey();
  if (st.leagueWeek && st.leagueWeek !== wk) {
    const board = standings(st, st.leagueWeek, 1);
    const place = board.findIndex((r) => r.me) + 1;
    const moved = place <= 5 ? 1 : place > 25 && st.league > 0 ? -1 : 0;
    st.league = Math.max(0, Math.min(4, st.league + moved));
    st.leagueResult = { week: st.leagueWeek, place, moved };
  }
  st.leagueWeek = wk;
}

export const useStore = () => useContext(StoreCtx);

export function nextLessonId(done: State['done']) {
  return ALL_LESSONS.find((l) => done[l.id] === undefined)?.id ?? null;
}

export const RP_PER_RIGHT = 10;
export const TRIAL_MS = 3 * 24 * 60 * 60 * 1000;
/** Pro access: paid, or inside the 3-day trial. */
export function hasPro(st: State) {
  // With real payments, Pro comes only from the App Store subscription (its free trial included)
  if (PAYMENTS_LIVE) return !!st.pro;
  return !!st.pro || (!!st.trialStart && Date.now() - st.trialStart < TRIAL_MS);
}
export function trialLeft(st: State) {
  if (!st.trialStart) return 0;
  return Math.max(0, TRIAL_MS - (Date.now() - st.trialStart));
}
