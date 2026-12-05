// Finish the Line leaderboards, shared by the public route (masked numbers) and the admin route (full details).
import { db } from './store';

export type BoardRow = {
  rank: number;
  gp: string; // full number: mask it before sending anywhere public
  name: string; // from the player's pass (admin only)
  points: number;
  correct: number;
  answered: number; // rounds answered (that day, or across all days)
  days: number; // days played (1 on a daily board)
  streak: number; // current correct-in-a-row streak
  lastPlayed: number; // ms
};

const nameFor = (gp: string) => {
  for (const p of db.passes.values()) if (p.gp === gp) return p.name;
  return '';
};

// More points first; then more correct answers; then whoever got there first.
const rank = (rows: Omit<BoardRow, 'rank'>[]): BoardRow[] =>
  rows.sort((a, b) => b.points - a.points || b.correct - a.correct || a.lastPlayed - b.lastPlayed).map((r, i) => ({ ...r, rank: i + 1 }));

export function dayBoard(date: string): BoardRow[] {
  // A play exists from the moment a round starts; only list players who have answered something.
  return rank([...db.gamePlays.values()].filter((p) => p.date === date && p.answers.some(Boolean)).map((p) => ({
    gp: p.gp,
    name: nameFor(p.gp),
    points: p.points,
    correct: p.correct,
    answered: p.answers.filter(Boolean).length,
    days: 1,
    streak: db.gamePlayers.get(p.gp)?.streak ?? 0,
    lastPlayed: p.updatedAt,
  })));
}

export function allTimeBoard(): BoardRow[] {
  const byGp = new Map<string, Omit<BoardRow, 'rank'>>();
  for (const p of db.gamePlays.values()) {
    const r = byGp.get(p.gp) ?? { gp: p.gp, name: nameFor(p.gp), points: 0, correct: 0, answered: 0, days: 0, streak: db.gamePlayers.get(p.gp)?.streak ?? 0, lastPlayed: 0 };
    r.points += p.points;
    r.correct += p.correct;
    r.answered += p.answers.filter(Boolean).length;
    r.days += 1;
    r.lastPlayed = Math.max(r.lastPlayed, p.updatedAt);
    byGp.set(p.gp, r);
  }
  return rank([...byGp.values()].filter((r) => r.answered > 0));
}
