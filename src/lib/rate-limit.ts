// In-memory sliding-window rate limiter for the mock backend. Per process only:
// put a shared limiter (Redis, or the API gateway) in front before running more than one server.
import { NextResponse } from 'next/server';

const g = globalThis as unknown as { __gpCholoRate?: Map<string, number[]> };
const hits: Map<string, number[]> = (g.__gpCholoRate ??= new Map());

/** True when `key` has made fewer than `limit` calls in the last `windowMs`. Records this call. */
export function allow(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    hits.set(key, list);
    return false;
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 50_000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > windowMs) hits.delete(k);
  return true;
}

export const clientIp = (req: Request) =>
  req.headers.get('x-forwarded-for')?.split(',')[0].trim() || req.headers.get('x-real-ip') || 'local';

/** Returns a 429 response when over the limit, otherwise null. */
export function limit(req: Request, scope: string, who: string, max: number, windowMs: number) {
  if (allow(`${scope}:${who}`, max, windowMs) && allow(`${scope}:ip:${clientIp(req)}`, max * 5, windowMs)) return null;
  return NextResponse.json({ ok: false, error: 'Slow down a little and try again in a moment.' }, { status: 429 });
}
