// Shared checks for the song request routes.
import { NextResponse } from 'next/server';
import { DAYS } from './event';
import { db, findPass, type Pass } from './store';
import { normaliseBdNumber } from './validate';

export const MAX_SUGGESTIONS = 3; // new songs per pass (votes are unlimited, one per song)
export const MAX_PER_NIGHT = 2000; // safety cap on distinct songs per night
export const BOARD_SIZE = 50;

export function bad(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

export const cleanText = (v: unknown, max: number) =>
  String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function parseNight(v: unknown) {
  const n = Number(v);
  return DAYS.some((d) => d.id === n) ? n : null;
}

/** The pass that's making the request, or an error response. */
export function passFrom(body: Record<string, unknown>): { pass: Pass } | { error: NextResponse } {
  const night = parseNight(body.night);
  if (!night) return { error: bad('Something went wrong. Reload the page and try again.') };
  const pass = findPass(String(body.passId ?? ''), normaliseBdNumber(String(body.gp ?? '')), night);
  if (!pass) return { error: bad(`We couldn't find your concert pass. Register first, then request songs.`, 403) };
  return { pass };
}

export function votedBy(passId: string, night: number) {
  return [...db.requests.values()].filter((r) => r.night === night && r.voters.has(passId)).map((r) => r.id);
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0].slice(0, 20);
