// Shared response handling for game and music-library routes: errors become { ok: false, error } like the rest of the API.
import { NextResponse } from 'next/server';
import { LibraryError } from '../music/library';
import { GameError } from './guess/engine';

export async function handle(fn: () => unknown | Promise<unknown>) {
  try {
    const out = await fn();
    if (out instanceof Response) return out;
    return NextResponse.json({ ok: true, ...(out as object) });
  } catch (e) {
    if (e instanceof GameError) return NextResponse.json({ ok: false, error: e.message, ...e.extra }, { status: e.status });
    if (e instanceof LibraryError) return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    console.error('[games] unexpected error:', e);
    return NextResponse.json({ ok: false, error: 'Something went wrong. Try again.' }, { status: 500 });
  }
}

export const readJson = (req: Request) => req.json().catch(() => ({})) as Promise<Record<string, unknown>>;
