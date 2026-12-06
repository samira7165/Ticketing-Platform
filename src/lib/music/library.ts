// Central music library service: songs, uploads, processing and gameplay clips. Server only.
// One upload serves every game: each approved clip gets renditions at the lengths games need (2 s, 5 s, 8 s…).
import { randomBytes } from 'node:crypto';
import { DAYS } from '../event';
import { enqueue } from '../jobs';
import { jsonDoc } from '../jsondb';
import { withDatabase } from '../mysql';
import { ffmpegAvailable, peaks, probe, renderClip } from './ffmpeg';
import { fileExists, pathFor, removeFile, saveFile, sniffAudio, sniffImage } from './files';
import { ART_EXTENSIONS, AUDIO_EXTENSIONS, GENRES, LIBRARY_GAMES, type AdminSong, type MusicClip, type MusicSong } from './types';

export const MAX_UPLOAD_MB = Number(process.env.MUSIC_MAX_UPLOAD_MB) || 40;
const MAX_ART_MB = 5;
export const CLIP_MIN = 1;
export const CLIP_MAX = 30;

type Library = { songs: MusicSong[]; renditionSeconds: number[] };
const defaultRenditions = [2, 5, 8];
const lib = jsonDoc<Library>('music-library', () => ({ songs: [], renditionSeconds: [...defaultRenditions] }));

const id = (prefix: string) => `${prefix}_${randomBytes(6).toString('hex')}`;
const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const ext = (name: string) => (name.split('.').pop() ?? '').toLowerCase();

export class LibraryError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export const songs = () => lib.data.songs;
export const getSong = (songId: string) => lib.data.songs.find((s) => s.id === songId) ?? null;
export const renditionSeconds = () => lib.data.renditionSeconds ?? [...defaultRenditions];

function mustGet(songId: string) {
  const s = getSong(songId);
  if (!s) throw new LibraryError('That song is no longer in the library.', 404);
  return s;
}
function touch(s: MusicSong) {
  s.updatedAt = Date.now();
  lib.save();
}

// ───────── metadata ─────────

function cleanFields(input: Record<string, unknown>, current?: MusicSong) {
  const out: Partial<MusicSong> = {};
  if ('title' in input || !current) {
    out.title = text(input.title, 120);
    if (!out.title) throw new LibraryError('Enter the song title.');
  }
  if ('artist' in input || !current) {
    out.artist = text(input.artist, 100);
    if (!out.artist) throw new LibraryError('Enter the artist or band.');
  }
  if ('genre' in input || !current) {
    const g = text(input.genre, 40) || 'Other';
    out.genre = (GENRES as readonly string[]).includes(g) ? g : 'Other';
  }
  if ('album' in input) out.album = text(input.album, 120);
  if ('nights' in input) {
    const list = Array.isArray(input.nights) ? input.nights : String(input.nights ?? '').split(',');
    out.nights = [...new Set(list.map(Number).filter((n) => DAYS.some((d) => d.id === n)))].sort();
  }
  if ('games' in input) {
    const list = Array.isArray(input.games) ? input.games : String(input.games ?? '').split(',');
    out.games = [...new Set(list.map(String).filter((g) => LIBRARY_GAMES.some((x) => x.id === g)))];
  }
  for (const k of ['enabled', 'popular', 'rightsConfirmed'] as const) {
    if (k in input) out[k] = input[k] === true || input[k] === 'true' || input[k] === 'on';
  }
  if ('rightsNote' in input) out.rightsNote = text(input.rightsNote, 300);
  return out;
}

export async function uploadSong(file: File | null, fields: Record<string, unknown>) {
  if (!file || typeof file === 'string' || !file.size) throw new LibraryError('Choose an audio file to upload.');
  const e = ext(file.name);
  if (!(AUDIO_EXTENSIONS as readonly string[]).includes(e)) throw new LibraryError(`Upload MP3, WAV, OGG, FLAC, M4A or AAC. "${file.name}" isn't one of those.`);
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) throw new LibraryError(`That file is over ${MAX_UPLOAD_MB} MB. Export a smaller MP3 and try again.`);
  const meta = cleanFields(fields);
  const buf = Buffer.from(await file.arrayBuffer());
  if (!sniffAudio(buf, e)) throw new LibraryError(`"${file.name}" doesn't look like a real ${e.toUpperCase()} file.`);
  if (!(await ffmpegAvailable())) throw new LibraryError('FFmpeg is not installed on the server, so songs can’t be processed. See README → FFmpeg.', 503);

  const now = Date.now();
  const song: MusicSong = {
    id: id('song'),
    title: meta.title!, artist: meta.artist!, genre: meta.genre ?? 'Other', album: meta.album ?? '',
    nights: meta.nights ?? [], games: meta.games ?? LIBRARY_GAMES.map((g) => g.id),
    enabled: false, popular: meta.popular ?? false,
    rightsConfirmed: meta.rightsConfirmed ?? false, rightsNote: meta.rightsNote ?? '',
    rightsConfirmedAt: meta.rightsConfirmed ? now : undefined,
    status: 'processing',
    original: { file: saveFile('originals', e, buf), name: text(file.name, 120), size: file.size, mime: text(file.type, 60) },
    clips: [], createdAt: now, updatedAt: now,
  };
  lib.data.songs.unshift(song);
  lib.flush();
  queueProcessing(song.id);
  return song;
}

function queueProcessing(songId: string) {
  const target = getSong(songId);
  if (!target) return;
  const token = id('process');
  target.processingJob = token;
  lib.save();
  const current = () => {
    const song = getSong(songId);
    return song?.processingJob === token ? song : null;
  };
  enqueue(`process ${songId}`, async () => {
    const source = await withDatabase(() => current()?.original.file);
    if (!source) return;
    try {
      const path = pathFor('originals', source);
      const meta = await probe(path);
      if (meta.durationSec < 3) throw new Error('This file is shorter than 3 seconds.');
      const waveform = await peaks(path);
      await withDatabase(() => {
        const s = current();
        if (!s) return;
        s.meta = meta;
        s.peaks = waveform;
        s.status = 'ready';
        s.error = undefined;
        delete s.processingJob;
        // Suggest a clip after the intro for the admin to preview.
        if (!s.clips.length) {
          const len = 5;
          const start = Math.max(0, Math.min(Math.round(meta.durationSec * 0.33), meta.durationSec - Math.max(len, ...renditionSeconds())));
          s.clips.push(newClip(start, len));
        }
        touch(s);
        for (const c of s.clips) if (c.status === 'processing') queueRender(s.id, c.id, false);
      }, true);
    } catch (e) {
      await withDatabase(() => {
        const s = current();
        if (!s) return;
        s.status = 'failed';
        s.error = (e as Error).message;
        delete s.processingJob;
        touch(s);
      }, true);
      throw e;
    }
  });
}

export function retryProcessing(songId: string) {
  const s = mustGet(songId);
  s.status = 'processing';
  s.error = undefined;
  touch(s);
  queueProcessing(s.id);
  return s;
}

export function updateSong(songId: string, input: Record<string, unknown>) {
  const s = mustGet(songId);
  const patch = cleanFields(input, s);
  if (patch.rightsConfirmed === false) patch.enabled = false;
  const rights = patch.rightsConfirmed ?? s.rightsConfirmed;
  if (patch.enabled && !rights) throw new LibraryError('Confirm you have the rights to use this song before enabling it.');
  if (patch.enabled && s.status !== 'ready') throw new LibraryError('Wait until the song has finished processing.');
  if (patch.rightsConfirmed && !s.rightsConfirmed) s.rightsConfirmedAt = Date.now();
  Object.assign(s, patch);
  touch(s);
  return s;
}

export async function setArtwork(songId: string, file: File | null) {
  const s = mustGet(songId);
  if (!file || typeof file === 'string' || !file.size) throw new LibraryError('Choose an image.');
  const e = ext(file.name);
  if (!(ART_EXTENSIONS as readonly string[]).includes(e)) throw new LibraryError('Use a JPG, PNG or WebP image.');
  if (file.size > MAX_ART_MB * 1024 * 1024) throw new LibraryError(`Artwork must be under ${MAX_ART_MB} MB.`);
  const buf = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(buf, e)) throw new LibraryError("That file doesn't look like a real image.");
  removeFile('art', s.artwork);
  s.artwork = saveFile('art', e === 'jpeg' ? 'jpg' : e, buf);
  touch(s);
  return s;
}

export function removeArtwork(songId: string) {
  const s = mustGet(songId);
  removeFile('art', s.artwork);
  s.artwork = undefined;
  touch(s);
  return s;
}

/** Deletes the song and every file made from it. Questions already handed out in a running game just get skipped (no penalty). */
export function deleteSong(songId: string) {
  const s = mustGet(songId);
  removeFile('originals', s.original.file);
  removeFile('art', s.artwork);
  for (const c of s.clips) for (const f of Object.values(c.renditions)) removeFile('clips', f);
  lib.data.songs = lib.data.songs.filter((x) => x.id !== songId);
  lib.flush();
}

// ───────── clips ─────────

function newClip(startSec: number, lengthSec: number): MusicClip {
  const now = Date.now();
  return { id: id('clip'), startSec, lengthSec, status: 'processing', renditions: {}, createdAt: now, updatedAt: now };
}

function checkRange(s: MusicSong, startSec: number, lengthSec: number) {
  if (s.status !== 'ready' || !s.meta) throw new LibraryError('Wait until the song has finished processing.');
  if (!Number.isFinite(startSec) || startSec < 0) throw new LibraryError('Pick a start time.');
  if (!Number.isFinite(lengthSec) || lengthSec < CLIP_MIN || lengthSec > CLIP_MAX) throw new LibraryError(`Clip length must be ${CLIP_MIN}–${CLIP_MAX} seconds.`);
  if (startSec + lengthSec > s.meta.durationSec) throw new LibraryError('The clip runs past the end of the song. Start earlier or make it shorter.');
}

export function addClip(songId: string, startSec: number, lengthSec: number) {
  const s = mustGet(songId);
  checkRange(s, startSec, lengthSec);
  if (s.clips.length >= 10) throw new LibraryError('A song can have at most 10 clips.');
  const c = newClip(Math.round(startSec * 10) / 10, Math.round(lengthSec * 10) / 10);
  s.clips.push(c);
  touch(s);
  queueRender(s.id, c.id, false);
  return s;
}

/** Re-cut a clip (new start/length or just again). It needs approving again afterwards. */
export function regenerateClip(songId: string, clipId: string, startSec?: number, lengthSec?: number) {
  const s = mustGet(songId);
  const c = s.clips.find((x) => x.id === clipId);
  if (!c) throw new LibraryError('That clip no longer exists.', 404);
  const start = startSec ?? c.startSec;
  const len = lengthSec ?? c.lengthSec;
  checkRange(s, start, len);
  c.startSec = Math.round(start * 10) / 10;
  c.lengthSec = Math.round(len * 10) / 10;
  c.status = 'processing';
  c.error = undefined;
  c.approvedAt = undefined;
  c.updatedAt = Date.now();
  touch(s);
  queueRender(s.id, c.id, false);
  return s;
}

export function approveClip(songId: string, clipId: string, approve: boolean) {
  const s = mustGet(songId);
  const c = s.clips.find((x) => x.id === clipId);
  if (!c) throw new LibraryError('That clip no longer exists.', 404);
  if (approve) {
    if (c.status !== 'ready' && c.status !== 'approved') throw new LibraryError('Only a generated clip can be approved.');
    c.status = 'approved';
    c.approvedAt = Date.now();
  } else if (c.status === 'approved') {
    c.status = 'ready';
    c.approvedAt = undefined;
  }
  c.updatedAt = Date.now();
  touch(s);
  return s;
}

export function deleteClip(songId: string, clipId: string) {
  const s = mustGet(songId);
  const c = s.clips.find((x) => x.id === clipId);
  if (!c) throw new LibraryError('That clip no longer exists.', 404);
  for (const f of Object.values(c.renditions)) removeFile('clips', f);
  s.clips = s.clips.filter((x) => x.id !== clipId);
  touch(s);
  return s;
}

/**
 * Renders the clip at every length games need. `keepApproval` is for topping up new lengths on an
 * already approved clip (same start time, so the admin's approval still stands).
 */
function queueRender(songId: string, clipId: string, keepApproval: boolean) {
  const token = randomBytes(6).toString('hex');
  const target = getSong(songId)?.clips.find((x) => x.id === clipId);
  if (target) target.job = token;
  const current = () => {
    const song = getSong(songId);
    const clip = song?.clips.find((item) => item.id === clipId);
    return song && clip?.job === token ? { song, clip } : null;
  };
  enqueue(`clip ${clipId}`, async () => {
    const source = await withDatabase(() => {
      const active = current();
      if (!active) return null;
      const { song, clip } = active;
      if (!song.meta) return null;
      return {
        file: song.original.file,
        duration: song.meta.durationSec,
        start: clip.startSec,
        renditions: { ...clip.renditions },
        wanted: [...new Set([...renditionSeconds(), clip.lengthSec])],
      };
    });
    if (!source) return;
    const made: Record<string, string> = {};
    const generated: string[] = [];
    try {
      const src = pathFor('originals', source.file);
      for (const sec of source.wanted) {
        const key = String(sec);
        if (keepApproval && source.renditions[key] && fileExists('clips', source.renditions[key])) {
          made[key] = source.renditions[key];
          continue;
        }
        // Longer renditions that would run past the end start a little earlier instead.
        const start = Math.max(0, Math.min(source.start, source.duration - sec));
        const name = saveFile('clips', 'mp3', Buffer.alloc(0));
        generated.push(name);
        await renderClip(src, pathFor('clips', name), start, Math.min(sec, source.duration));
        made[key] = name;
      }
      const published = await withDatabase(() => {
        const active = current();
        if (!active) return false;
        const { song, clip } = active;
        for (const [key, file] of Object.entries(clip.renditions)) if (made[key] !== file) removeFile('clips', file);
        clip.renditions = made;
        if (!keepApproval) clip.status = 'ready';
        clip.error = undefined;
        clip.updatedAt = Date.now();
        touch(song);
        return true;
      }, true);
      if (!published) for (const file of generated) removeFile('clips', file);
    } catch (e) {
      for (const file of generated) removeFile('clips', file);
      await withDatabase(() => {
        const active = current();
        if (!active) return;
        const { song, clip } = active;
        if (!keepApproval) clip.status = 'failed';
        clip.error = (e as Error).message;
        clip.updatedAt = Date.now();
        touch(song);
      }, true);
      throw e;
    }
  });
}

/** Called when a game's settings change the clip lengths it plays. Tops up existing clips in the background. */
export function setRenditionSeconds(list: number[]) {
  const next = [...new Set(list.map((n) => Math.round(n * 10) / 10).filter((n) => n >= CLIP_MIN && n <= CLIP_MAX))].sort((a, b) => a - b);
  if (!next.length || JSON.stringify(next) === JSON.stringify(lib.data.renditionSeconds)) return;
  lib.data.renditionSeconds = next;
  lib.save();
  for (const s of lib.data.songs) {
    for (const c of s.clips) {
      if ((c.status === 'approved' || c.status === 'ready') && next.some((sec) => !c.renditions[String(sec)])) queueRender(s.id, c.id, true);
    }
  }
}

// ───────── gameplay selection ─────────

export type Playable = { song: MusicSong; clipFiles: string[] };

/** Songs a game may use right now, each with the approved clip files at `seconds` long. */
export function playableSongs(gameId: string, seconds: number, nights: number[] = []): Playable[] {
  const key = String(seconds);
  return lib.data.songs
    .filter((s) => s.enabled && s.rightsConfirmed && s.status === 'ready' && s.games.includes(gameId))
    .filter((s) => !nights.length || s.nights.some((n) => nights.includes(n)))
    .map((song) => ({ song, clipFiles: song.clips.filter((c) => c.status === 'approved' && c.renditions[key]).map((c) => c.renditions[key]) }))
    .filter((p) => p.clipFiles.length > 0);
}

// ───────── admin view ─────────

export function toAdmin(s: MusicSong): AdminSong {
  const { processingJob: _processingJob, ...visible } = s;
  const base = `/api/admin/music/${s.id}`;
  const eligibleFor = Object.fromEntries(LIBRARY_GAMES.map((g) => [g.id,
    s.enabled && s.rightsConfirmed && s.status === 'ready' && s.games.includes(g.id) && s.clips.some((c) => c.status === 'approved')]));
  return {
    ...visible,
    original: { name: s.original.name, size: s.original.size, mime: s.original.mime, url: `${base}/original` },
    artworkUrl: s.artwork ? `${base}/artwork?v=${s.updatedAt}` : undefined,
    clips: s.clips.map(({ renditions, ...c }) => ({
      ...c,
      renditions: Object.keys(renditions).map(Number).sort((a, b) => a - b),
      previewUrl: renditions[String(c.lengthSec)] ? `${base}/clips/${c.id}/audio?v=${c.updatedAt}` : undefined,
    })),
    eligibleFor,
  };
}

/** The stored file name for a clip's admin preview (its own length). */
export function clipPreviewFile(songId: string, clipId: string) {
  const c = getSong(songId)?.clips.find((x) => x.id === clipId);
  return c?.renditions[String(c.lengthSec)] ?? null;
}
