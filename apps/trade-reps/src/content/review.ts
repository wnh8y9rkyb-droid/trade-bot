// Review your misses: when you miss a skill, it comes back a couple of days later as a NEW question
// on the same skill (spaced repetition). Never the exact same question.
import { Puzzle, GEN } from './puzzles';
import { BANK } from './bank';

export type ReviewItem = { due: string; n: number; label: string }; // n = times missed
export type Review = Record<string, ReviewItem>;
export const REVIEW_DAYS = 2;

const dayStr = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const daysFromNow = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return dayStr(d); };

/** Skill key for a question: its skill type, or its unit for one-off teaching questions. */
export function skillKey(p: Puzzle, unitId?: string) {
  return p.type === 'Lesson' ? (unitId ? 'unit:' + unitId : null) : 'type:' + p.type;
}

// Which generators make each skill type (found by sampling once)
let byType: Record<string, (() => Puzzle)[]> | null = null;
function typeGens() {
  if (byType) return byType;
  byType = {};
  const all = [...Object.values(BANK).flat(), ...Object.values(GEN)] as (() => Puzzle)[];
  for (const g of all) {
    const seen = new Set<string>();
    for (let i = 0; i < 6; i++) {
      try { seen.add(g().type); } catch {}
    }
    seen.forEach((t) => { (byType![t] = byType![t] || []).includes(g) || byType![t].push(g); });
  }
  return byType;
}

/** A maker that builds a fresh question for this skill. */
export function makerFor(key: string): (() => Puzzle) | null {
  let gens: (() => Puzzle)[] = [];
  if (key.startsWith('unit:')) gens = BANK[key.slice(5)] || [];
  else gens = typeGens()[key.slice(5)] || [];
  if (!gens.length) return null;
  return () => gens[Math.floor(Math.random() * gens.length)]();
}

/** Skills due for review today (oldest misses first). */
export function dueKeys(rv: Review | undefined, today: string, all = false) {
  return Object.entries(rv || {})
    .filter(([, v]) => all || v.due <= today)
    .sort((a, b) => (a[1].due < b[1].due ? -1 : 1))
    .map(([k]) => k)
    .filter((k) => !!makerFor(k));
}

/** Update the review list after a session: misses get scheduled, a right answer on a due skill clears it. */
export function applyResults(rv: Review | undefined, items: { p: Puzzle; ok: boolean; unitId?: string }[], today: string, clearAny = false): Review {
  const n: Review = { ...(rv || {}) };
  for (const { p, ok, unitId } of items) {
    const k = skillKey(p, unitId);
    if (!k) continue;
    if (!ok) n[k] = { due: daysFromNow(REVIEW_DAYS), n: (n[k]?.n || 0) + 1, label: p.type === 'Lesson' ? 'Unit basics' : p.type };
    else if (n[k] && (clearAny || n[k].due <= today)) delete n[k];
  }
  return n;
}
