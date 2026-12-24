import { Puzzle, hash, genSizing, genEV, genTrend, genOverfit, genChart } from './puzzles';
import type { Unit } from './course';
import { BANK } from './bank';

/**
 * No recycled questions: every question has a fingerprint, and the app remembers the ones you
 * already answered. New sessions skip them and pull a fresh question instead (new numbers,
 * a different real chart, or another question on the same skill).
 */
export type Seen = Record<string, number>; // fingerprint -> 1 right, 2 wrong

/** Same question = same fingerprint, even if the answer options were shuffled. */
export function sig(p: Puzzle): string {
  const o: any = { ...p };
  if (Array.isArray(o.opts)) o.opts = [...o.opts].sort();
  delete o.ans;
  if (o.seg && typeof o.seg === 'object') o.seg = o.seg.t ?? JSON.stringify(o.seg.c?.[0]);
  return p.kind + ':' + hash(JSON.stringify(o)).toString(36);
}

// Generators that make a different question every call, per unit (found by calling each lesson step twice)
const poolCache: Record<string, (() => Puzzle)[]> = {};
function unitPool(u: Unit) {
  if (poolCache[u.id]) return poolCache[u.id];
  const gens: (() => Puzzle)[] = [];
  u.lessons.forEach((l) =>
    l.make.forEach((f) => {
      try {
        const a = sig(f()), b = sig(f()), c = sig(f());
        if (a !== b || b !== c) gens.push(f);
      } catch {}
    }),
  );
  return (poolCache[u.id] = [...gens, ...(BANK[u.id] || [])]);
}
const GLOBAL: (() => Puzzle)[] = [genSizing, genEV, genTrend, genOverfit, genChart('support'), genChart('resistance'), genChart('stop'), genChart('target')];

/** Build a session where no question repeats one you have already answered (when possible). */
export function freshSet(makers: (() => Puzzle)[], seen: Seen, unit?: Unit): Puzzle[] {
  const used = new Set<string>();
  const pool = unit ? unitPool(unit) : [];
  const score = (p: Puzzle) => {
    const k = sig(p);
    if (used.has(k)) return 9;
    const v = seen[k];
    return v === undefined ? 0 : v === 1 ? 1 : 2; // unseen, then seen-right, then seen-wrong
  };
  return makers.map((make) => {
    let best: Puzzle | null = null;
    let bs = 99;
    const tryGen = (g: () => Puzzle, n: number) => {
      for (let i = 0; i < n && bs > 0; i++) {
        let p: Puzzle;
        try { p = g(); } catch { continue; }
        const sc = score(p);
        if (sc < bs) { best = p; bs = sc; }
      }
    };
    tryGen(make, 12);
    // That exact question was already used: swap in a fresh one on the same unit's skills
    if (bs > 0 && pool.length) tryGen(() => pool[Math.floor(Math.random() * pool.length)](), 24);
    if (bs > 0) tryGen(() => GLOBAL[Math.floor(Math.random() * GLOBAL.length)](), 24);
    used.add(sig(best!));
    return best!;
  });
}

/** Keep the memory bounded: newest 5,000 questions. */
export function addSeen(seen: Seen | undefined, k: string, ok: boolean): Seen {
  const n: Seen = { ...(seen || {}) };
  delete n[k];
  n[k] = ok ? 1 : 2;
  const keys = Object.keys(n);
  if (keys.length > 5000) keys.slice(0, keys.length - 5000).forEach((x) => delete n[x]);
  return n;
}
