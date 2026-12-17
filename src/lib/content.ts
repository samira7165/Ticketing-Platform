// Editable site content: event details, line-up and songs/lyrics. Admins change it at /admin → Content.
// Defaults come from event.ts. Saved edits live in data/content.json (CONTENT_FILE) so they survive restarts.
// Server only. Before launch, move this to your NestJS backend + database (see README → Content).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DAYS, EVENT, NIGHTS, SONGS } from './event';
import { jsonDoc } from './jsondb';
import { databaseScope, mysqlEnabled } from './mysql';

export type EventInfo = { name: string; venue: string; gatesOpen: string; hotline: string };
export type NightInfo = { id: number; date: string; headliner: string; bands: string[] };
export type SongInfo = { id: string; title: string; band: string; night: number; bn: string[]; ro: string[] };
export type Content = { event: EventInfo; nights: NightInfo[]; songs: SongInfo[]; updatedAt: number };

const FILE = process.env.CONTENT_FILE
  ? resolve(/* turbopackIgnore: true */ process.env.CONTENT_FILE)
  : join(process.cwd(), 'data', 'content.json');

export const LIMITS = { text: 120, line: 240, lines: 300, songs: 200, bands: 20 };

function defaults(): Content {
  return {
    event: { ...EVENT },
    nights: DAYS.map((d, i) => ({
      id: d.id,
      date: NIGHTS[i]?.date ?? d.concertDate,
      headliner: NIGHTS[i]?.headliner ?? '',
      bands: (NIGHTS[i]?.support ?? '').split('·').map((s) => s.trim()).filter(Boolean),
    })),
    songs: SONGS.map((s, i) => ({ id: `s${i + 1}`, title: s.title, band: s.band, night: s.night, bn: [...s.bn], ro: [...s.ro] })),
    updatedAt: 0,
  };
}

const g = globalThis as unknown as { __gpCholoContent?: Content };
const contentDoc = jsonDoc<Content>('content', defaults);

export function getContent(): Content {
  if (mysqlEnabled()) {
    const scope = databaseScope();
    const existing = scope?.values.get('content') as Content | undefined;
    if (existing) return existing;
    const content = clean(contentDoc.data, defaults());
    scope?.values.set('content', content);
    return content;
  }
  if (g.__gpCholoContent) return g.__gpCholoContent;
  let c = defaults();
  try {
    c = clean(JSON.parse(readFileSync(FILE, 'utf8')), c);
  } catch {
    // no saved file yet (or unreadable): use event.ts
  }
  return (g.__gpCholoContent = c);
}

/** Validates, saves to disk and swaps in the new content. Throws an Error with a message for the admin. */
export function saveContent(patch: Partial<Content>) {
  const next = clean({ ...getContent(), ...patch }, getContent());
  next.updatedAt = Date.now();
  if (mysqlEnabled()) {
    contentDoc.data = next;
    contentDoc.flush();
    databaseScope()?.values.set('content', next);
    return next;
  }
  try {
    mkdirSync(dirname(FILE), { recursive: true });
    writeFileSync(`${FILE}.tmp`, JSON.stringify(next, null, 2));
    renameSync(`${FILE}.tmp`, FILE);
  } catch {
    throw new Error("Couldn't save to disk. The server's folder may be read-only.");
  }
  g.__gpCholoContent = next;
  return next;
}

export function resetContent() {
  return saveContent(defaults());
}

export const nightFor = (id: number) => getContent().nights.find((n) => n.id === id);

// ───────── validation ─────────

const text = (v: unknown, max = LIMITS.text) =>
  String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// Bangla saved or uploaded with the wrong text encoding turns into "à¦•à§‹…" (UTF-8 read as Windows-1252),
// or into U+FFFD replacement marks. Refuse it rather than publish garbled lyrics.
const GARBLED = /à[¦§]|�/;

/** Lyric lines: one per line, trimmed, blank lines dropped. Accepts an array or a block of text. */
export function lyricLines(v: unknown): string[] {
  const raw = Array.isArray(v) ? v.map(String) : String(v ?? '').split(/\r?\n/);
  if (raw.some((l) => GARBLED.test(l))) throw new Error('Some lyrics look garbled (wrong text encoding). Save the file as UTF-8 and upload it again.');
  const lines = raw.map((l) => text(l, LIMITS.line)).filter(Boolean);
  if (lines.length > LIMITS.lines) throw new Error(`A song can have at most ${LIMITS.lines} lines.`);
  return lines;
}

function clean(input: unknown, fallback: Content): Content {
  const c = (input && typeof input === 'object' ? input : {}) as Partial<Content>;
  const e = (c.event ?? fallback.event) as Partial<EventInfo>;
  const event: EventInfo = { name: text(e.name), venue: text(e.venue), gatesOpen: text(e.gatesOpen, 40), hotline: text(e.hotline, 40) };
  if (!event.name) throw new Error('The event needs a name.');

  const nightsIn = Array.isArray(c.nights) ? c.nights : fallback.nights;
  const nights: NightInfo[] = DAYS.map((d) => {
    const n = (nightsIn.find((x) => Number(x?.id) === d.id) ?? fallback.nights.find((x) => x.id === d.id) ?? {}) as Partial<NightInfo>;
    const bands = (Array.isArray(n.bands) ? n.bands : String(n.bands ?? '').split(/\r?\n|·/)).map((b) => text(b, 80)).filter(Boolean);
    if (bands.length > LIMITS.bands) throw new Error(`The line-up can list at most ${LIMITS.bands} bands.`);
    return { id: d.id, date: text(n.date, 60), headliner: text(n.headliner, 80), bands };
  });

  const songsIn = Array.isArray(c.songs) ? c.songs : fallback.songs;
  if (songsIn.length > LIMITS.songs) throw new Error(`At most ${LIMITS.songs} songs.`);
  const ids = new Set<string>();
  const songs: SongInfo[] = songsIn.map((s, i) => {
    const title = text(s?.title, 100);
    if (!title) throw new Error(`Song ${i + 1} needs a title.`);
    // One concert day: songs saved for an old night (or none) all belong to it.
    const asked = Number(s?.night);
    const night = DAYS.some((d) => d.id === asked) ? asked : DAYS[0].id;
    let id = text(s?.id, 40).replace(/[^\w-]/g, '') || `s${Date.now().toString(36)}${i}`;
    while (ids.has(id)) id += 'x';
    ids.add(id);
    return { id, title, band: text(s?.band, 80), night, bn: lyricLines(s?.bn), ro: lyricLines(s?.ro) };
  });

  return { event, nights, songs, updatedAt: Number(c.updatedAt) || fallback.updatedAt };
}
