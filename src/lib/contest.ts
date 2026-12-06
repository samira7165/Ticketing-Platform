// Music contest: people with a verified GP number submit a song they made (today: made on Suno or any other tool,
// then uploaded here), admins listen in the dashboard and pick the winners later. Server only.
//
// Songs are uploaded files, so the contest doesn't depend on Suno having a public API. When one is available, add a
// generator that saves its audio with the same `saveEntryAudio` and records `source: 'suno-api'`; nothing else changes.
import { randomBytes } from 'node:crypto';
import { jsonDoc } from './jsondb';
import { removeFile, saveFile, sniffAudio } from './music/files';
import { firstName, type Player } from './player-auth';
import { maskNumber } from './validate';

export class ContestError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export type EntryStatus = 'submitted' | 'shortlisted' | 'winner' | 'rejected';
export const ENTRY_STATUSES: EntryStatus[] = ['submitted', 'shortlisted', 'winner', 'rejected'];

export type Entry = {
  id: string;
  gp: string;
  name: string; // full name from the player's verification (admins only; public pages show the first name)
  title: string;
  story: string; // optional: how they made it, the prompt, who it's for
  sunoUrl: string; // optional link to the song on suno.com
  source: 'upload' | 'suno-api'; // 'suno-api' is for a future direct integration
  audioFile: string; // in data/music/contest
  size: number;
  listenKey: string; // unguessable: lets the owner (and, once announced, everyone for winners) play it in <audio>
  status: EntryStatus;
  adminNote: string;
  createdAt: number;
  updatedAt: number;
};

export type ContestConfig = {
  enabled: boolean;
  title: string;
  description: string;
  prize: string;
  opensAt: string; // ISO, '' = no start limit
  closesAt: string; // ISO, '' = no end limit
  maxPerPlayer: number;
  maxUploadMb: number;
  showWinners: boolean; // announce the winners on the contest page
  updatedAt: number;
};

export const DEFAULT_CONTEST: ContestConfig = {
  enabled: true,
  title: 'Make the anthem',
  description: 'Make a song for Cholo Bangladesh with Suno (or any music tool), upload it here, and the best one gets played at the concert.',
  prize: 'The winning song plays live at Cholo Bangladesh, and its maker gets a backstage pass.',
  opensAt: '',
  closesAt: '',
  maxPerPlayer: 3,
  maxUploadMb: 30,
  showWinners: false,
  updatedAt: 0,
};

export const AUDIO_TYPES = ['mp3', 'm4a', 'wav', 'ogg'] as const;

const doc = jsonDoc<{ config: ContestConfig; entries: Entry[] }>('contest', () => ({ config: { ...DEFAULT_CONTEST }, entries: [] }));
const save = () => doc.flush();

export const getContestConfig = (): ContestConfig => ({ ...DEFAULT_CONTEST, ...doc.data.config });
const entries = () => doc.data.entries;

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanLong = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const isoOrEmpty = (v: unknown) => {
  const s = String(v ?? '').trim();
  if (!s) return '';
  const t = Date.parse(s);
  if (Number.isNaN(t)) throw new ContestError('Use a valid date and time.');
  return new Date(t).toISOString();
};
const intIn = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function saveContestConfig(input: Record<string, unknown>) {
  const cur = getContestConfig();
  const next: ContestConfig = {
    enabled: input.enabled === undefined ? cur.enabled : Boolean(input.enabled),
    title: input.title === undefined ? cur.title : clean(input.title, 80) || DEFAULT_CONTEST.title,
    description: input.description === undefined ? cur.description : cleanLong(input.description, 600),
    prize: input.prize === undefined ? cur.prize : cleanLong(input.prize, 300),
    opensAt: input.opensAt === undefined ? cur.opensAt : isoOrEmpty(input.opensAt),
    closesAt: input.closesAt === undefined ? cur.closesAt : isoOrEmpty(input.closesAt),
    maxPerPlayer: input.maxPerPlayer === undefined ? cur.maxPerPlayer : intIn(input.maxPerPlayer, 1, 20, cur.maxPerPlayer),
    maxUploadMb: input.maxUploadMb === undefined ? cur.maxUploadMb : intIn(input.maxUploadMb, 1, 100, cur.maxUploadMb),
    showWinners: input.showWinners === undefined ? cur.showWinners : Boolean(input.showWinners),
    updatedAt: Date.now(),
  };
  if (next.opensAt && next.closesAt && next.closesAt <= next.opensAt) throw new ContestError('The closing time must be after the opening time.');
  doc.data.config = next;
  save();
  return next;
}

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function contestState(cfg = getContestConfig(), now = Date.now()) {
  if (!cfg.enabled) return { phase: 'off' as const, open: false, message: 'The music contest isn’t running right now.' };
  if (cfg.opensAt && now < Date.parse(cfg.opensAt)) return { phase: 'upcoming' as const, open: false, message: `Entries open ${when(cfg.opensAt)}.` };
  if (cfg.closesAt && now >= Date.parse(cfg.closesAt)) return { phase: 'closed' as const, open: false, message: cfg.showWinners ? 'Entries are closed. Here are the winners!' : 'Entries are closed. Winners will be announced here soon.' };
  return { phase: 'open' as const, open: true, message: cfg.closesAt ? `Entries close ${when(cfg.closesAt)}.` : '' };
}

/** A Suno song link (suno.com/song/…, suno.com/s/…, or the older app.suno.ai), without tracking parameters. */
export function cleanSunoUrl(v: unknown) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  let u: URL;
  try { u = new URL(s); } catch { throw new ContestError('That Suno link doesn’t look right. Copy it from the song’s Share button.'); }
  const host = u.hostname.replace(/^www\./, '');
  if (u.protocol !== 'https:' || !['suno.com', 'app.suno.ai'].includes(host) || !/^\/(song|s)\/[A-Za-z0-9-]{4,80}\/?$/.test(u.pathname)) {
    throw new ContestError('Paste the link to your song on suno.com (it looks like suno.com/song/…).');
  }
  return `https://${host}${u.pathname.replace(/\/$/, '')}`;
}

const entryAudioUrl = (e: Entry) => `/api/contest/audio/${e.id}?k=${e.listenKey}`;

/** What the player sees about their own entry. Shortlists and rejections stay private until winners are announced. */
function ownView(e: Entry, cfg: ContestConfig) {
  const announced = cfg.showWinners;
  return {
    id: e.id,
    title: e.title,
    story: e.story,
    sunoUrl: e.sunoUrl,
    createdAt: e.createdAt,
    audioUrl: entryAudioUrl(e),
    result: announced ? (e.status === 'winner' ? 'winner' : 'not-selected') : 'received',
    canWithdraw: contestState(cfg).open && e.status === 'submitted',
  };
}

export function playerEntries(gp: string) {
  const cfg = getContestConfig();
  return entries().filter((e) => e.gp === gp).sort((a, b) => b.createdAt - a.createdAt).map((e) => ownView(e, cfg));
}

export function publicWinners() {
  const cfg = getContestConfig();
  if (!cfg.showWinners) return [];
  return entries()
    .filter((e) => e.status === 'winner')
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((e) => ({ id: e.id, title: e.title, name: firstName(e.name), gp: maskNumber(e.gp), story: e.story, sunoUrl: e.sunoUrl, audioUrl: entryAudioUrl(e) }));
}

export async function submitEntry(player: Player, file: File | null, fields: Record<string, unknown>) {
  const cfg = getContestConfig();
  const state = contestState(cfg);
  if (!state.open) throw new ContestError(state.message, 403);
  const count = () => entries().filter((e) => e.gp === player.gp).length;
  if (count() >= cfg.maxPerPlayer) throw new ContestError(`You can send up to ${cfg.maxPerPlayer} ${cfg.maxPerPlayer === 1 ? 'song' : 'songs'}. Withdraw one to send another.`, 429);

  const title = clean(fields.title, 80);
  if (title.length < 2) throw new ContestError('Give your song a title.');
  const story = cleanLong(fields.story, 500);
  const sunoUrl = cleanSunoUrl(fields.sunoUrl);
  if (fields.agree !== 'true' && fields.agree !== true) throw new ContestError('Please confirm you made this song and agree to the rules.');

  if (!file || typeof file === 'string' || !file.size) throw new ContestError('Choose your song file (MP3, M4A or WAV).');
  const ext = (file.name.split('.').pop() ?? '').toLowerCase();
  if (!(AUDIO_TYPES as readonly string[]).includes(ext)) throw new ContestError('Upload an MP3, M4A, WAV or OGG file. On Suno, use Download → MP3 Audio.');
  if (file.size > cfg.maxUploadMb * 1024 * 1024) throw new ContestError(`That file is over ${cfg.maxUploadMb} MB. Download the MP3 version instead.`, 413);
  const buf = Buffer.from(await file.arrayBuffer());
  if (!sniffAudio(buf, ext)) throw new ContestError('That file doesn’t look like real audio. Download the song again and upload that file.');

  const now = Date.now();
  const currentConfig = getContestConfig();
  const currentState = contestState(currentConfig, now);
  if (!currentState.open) throw new ContestError(currentState.message, 403);
  if (count() >= currentConfig.maxPerPlayer) throw new ContestError(`You can send up to ${currentConfig.maxPerPlayer} songs.`, 429);
  if (file.size > currentConfig.maxUploadMb * 1024 * 1024) throw new ContestError(`That file is over ${currentConfig.maxUploadMb} MB. Download the MP3 version instead.`, 413);
  const entry: Entry = {
    id: randomBytes(8).toString('base64url'),
    gp: player.gp,
    name: player.name,
    title,
    story,
    sunoUrl,
    source: 'upload',
    audioFile: saveFile('contest', ext, buf),
    size: file.size,
    listenKey: randomBytes(18).toString('base64url'),
    status: 'submitted',
    adminNote: '',
    createdAt: now,
    updatedAt: now,
  };
  entries().push(entry);
  save();
  return ownView(entry, currentConfig);
}

export function withdrawEntry(player: Player, id: string) {
  const e = entries().find((x) => x.id === id && x.gp === player.gp);
  if (!e) throw new ContestError('That entry was not found.', 404);
  if (!contestState().open) throw new ContestError('Entries are closed, so songs can’t be withdrawn now.', 409);
  if (e.status !== 'submitted') throw new ContestError('This song is already being judged, so it can’t be withdrawn.', 409);
  removeEntry(e.id);
}

function removeEntry(id: string) {
  const i = entries().findIndex((x) => x.id === id);
  if (i < 0) throw new ContestError('That entry was not found.', 404);
  const [e] = entries().splice(i, 1);
  removeFile('contest', e.audioFile);
  save();
}

/** The audio file for a listen link: the owner's key, or anyone once the song is an announced winner. */
export function audioForKey(id: string, key: string) {
  const e = entries().find((x) => x.id === id);
  if (!e || !key || key !== e.listenKey) return null;
  return e.audioFile;
}

// ───────── admin ─────────

export function adminEntries() {
  return [...entries()].sort((a, b) => b.createdAt - a.createdAt).map((e) => ({
    id: e.id, gp: e.gp, name: e.name, title: e.title, story: e.story, sunoUrl: e.sunoUrl, source: e.source, size: e.size,
    status: e.status, adminNote: e.adminNote, createdAt: e.createdAt, updatedAt: e.updatedAt,
  }));
}

export function adminCounts() {
  const list = entries();
  const by = (s: EntryStatus) => list.filter((e) => e.status === s).length;
  return { total: list.length, players: new Set(list.map((e) => e.gp)).size, submitted: by('submitted'), shortlisted: by('shortlisted'), winner: by('winner'), rejected: by('rejected') };
}

export function adminUpdateEntry(id: string, input: Record<string, unknown>) {
  const e = entries().find((x) => x.id === id);
  if (!e) throw new ContestError('That entry was not found.', 404);
  if (input.status !== undefined) {
    if (!ENTRY_STATUSES.includes(input.status as EntryStatus)) throw new ContestError('Unknown status.');
    e.status = input.status as EntryStatus;
  }
  if (input.adminNote !== undefined) e.adminNote = cleanLong(input.adminNote, 500);
  e.updatedAt = Date.now();
  save();
  return e;
}

export const adminDeleteEntry = (id: string) => removeEntry(id);

export function adminAudio(id: string) {
  return entries().find((x) => x.id === id)?.audioFile ?? null;
}
