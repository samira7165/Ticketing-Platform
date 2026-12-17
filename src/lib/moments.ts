// "Moments": photos and short videos fans took at past concerts, shown on a public wall (/moments).
// - The fan picks the concert year; a year sticker is burned into the picture or video, so it stays on when shared.
//   Photos arrive already stickered (the browser draws it); videos are converted here with FFmpeg, sticker included.
// - New moments wait for review in Admin → Fan moments, unless the team switches on "publish immediately".
// Files live in data/music/moments (see music/files.ts); the list lives in the 'moments' collection, so the
// list functions need a database scope (withDatabase / databaseRoute). Video work runs in the background queue.
import { randomBytes } from 'node:crypto';
import { enqueue } from './jobs';
import { jsonDoc } from './jsondb';
import { renderMoment } from './music/ffmpeg';
import { pathFor, removeFile, randomName, saveFile } from './music/files';
import { withDatabase } from './mysql';

export type MomentStatus = 'processing' | 'pending' | 'approved' | 'hidden' | 'failed';
export type Moment = {
  id: string; gp: string; name: string; kind: 'photo' | 'video'; year: number; caption: string;
  media: string; thumb: string; status: MomentStatus; error?: string; createdAt: number;
  /** Video only, while processing: the upload and the sticker PNG, deleted once the video is ready. */
  source?: string; sticker?: string;
};

export const FIRST_YEAR = 2010;
const MAX_MOMENTS = 3000; // the collection is loaded on every request, so it's capped (oldest first)
const moments = jsonDoc<{ autoPublish: boolean; items: Moment[] }>('moments', () => ({ autoPublish: false, items: [] }));

export class MomentError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const ID = /^[a-f0-9]{16}$/;
export const currentYear = () => new Date().getFullYear();

export function cleanYear(v: unknown) {
  const year = Number(v);
  if (!Number.isInteger(year) || year < FIRST_YEAR || year > currentYear()) throw new MomentError('Pick the year of the concert.');
  return year;
}
export function cleanCaption(v: unknown) {
  const caption = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (caption.length > 100) throw new MomentError('Keep the caption under 100 characters.');
  return caption;
}

/** Checks the first bytes really are an MP4/MOV or WebM video. */
export function sniffVideo(buf: Buffer) {
  if (buf.subarray(4, 8).toString('latin1') === 'ftyp') return buf.subarray(8, 10).toString('latin1') === 'qt' ? 'mov' : 'mp4';
  if (buf.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return 'webm';
  return null;
}

export const isAutoPublish = () => moments.data.autoPublish;
export function setAutoPublish(on: boolean) {
  moments.data.autoPublish = on;
  moments.save();
}

export function getMoment(id: unknown) {
  return typeof id === 'string' && ID.test(id) ? moments.data.items.find((m) => m.id === id) ?? null : null;
}

function insert(m: Moment) {
  moments.data.items.push(m);
  while (moments.data.items.length > MAX_MOMENTS) removeFiles(moments.data.items.shift()!);
  moments.save();
}

function removeFiles(m: Moment) {
  for (const f of [m.media, m.thumb, m.source, m.sticker]) if (f) removeFile('moments', f);
}

/** A stickered photo (JPEG) and its thumbnail, both made in the fan's browser. */
export function addPhoto(input: { gp: string; name: string; year: number; caption: string; photo: Buffer; thumb: Buffer }) {
  const m: Moment = {
    id: randomBytes(8).toString('hex'), gp: input.gp, name: input.name, kind: 'photo', year: input.year, caption: input.caption,
    media: saveFile('moments', 'jpg', input.photo), thumb: saveFile('moments', 'jpg', input.thumb),
    status: isAutoPublish() ? 'approved' : 'pending', createdAt: Date.now(),
  };
  insert(m);
  return m;
}

/** A raw video plus the sticker PNG; the conversion runs in the background after the response. */
export function addVideo(input: { gp: string; name: string; year: number; caption: string; video: Buffer; ext: string; sticker: Buffer }) {
  const m: Moment = {
    id: randomBytes(8).toString('hex'), gp: input.gp, name: input.name, kind: 'video', year: input.year, caption: input.caption,
    media: '', thumb: '', status: 'processing', createdAt: Date.now(),
    source: saveFile('moments', input.ext, input.video), sticker: saveFile('moments', 'png', input.sticker),
  };
  insert(m);
  enqueue(`moment ${m.id}`, () => processVideo(m.id));
  return m;
}

async function processVideo(id: string) {
  const job = await withDatabase(() => {
    const m = getMoment(id);
    return m?.status === 'processing' && m.source && m.sticker ? { source: m.source, sticker: m.sticker } : null;
  });
  if (!job) return;
  const media = randomName('mp4'), thumb = randomName('jpg');
  try {
    await renderMoment(pathFor('moments', job.source), pathFor('moments', job.sticker), pathFor('moments', media), pathFor('moments', thumb));
  } catch (e) {
    console.error(`[moments] video ${id} failed:`, (e as Error).message);
    removeFile('moments', media);
    removeFile('moments', thumb);
    await withDatabase(() => {
      const m = getMoment(id);
      if (!m) return;
      m.status = 'failed';
      m.error = 'This video could not be converted.';
      moments.save();
    }, true);
    return;
  }
  await withDatabase(() => {
    const m = getMoment(id);
    if (!m) { removeFile('moments', media); removeFile('moments', thumb); return; } // deleted meanwhile
    removeFile('moments', m.source);
    removeFile('moments', m.sticker);
    Object.assign(m, { media, thumb, source: undefined, sticker: undefined, status: isAutoPublish() ? 'approved' : 'pending' });
    moments.save();
  }, true);
}

/** Public wall: approved moments, newest first. */
export function listApproved(offset: number, limit: number) {
  const approved = moments.data.items.filter((m) => m.status === 'approved').reverse();
  return { total: approved.length, items: approved.slice(offset, offset + limit) };
}

export function listForAdmin(status: MomentStatus | 'all', offset: number, limit: number) {
  const all = moments.data.items;
  const counts: Record<MomentStatus, number> = { processing: 0, pending: 0, approved: 0, hidden: 0, failed: 0 };
  for (const m of all) counts[m.status]++;
  const matching = all.filter((m) => status === 'all' || m.status === status).reverse();
  return { counts, total: matching.length, items: matching.slice(offset, offset + limit) };
}

export function setStatus(id: string, status: unknown) {
  const m = getMoment(id);
  if (!m) throw new MomentError('Moment not found.', 404);
  if (status !== 'approved' && status !== 'hidden') throw new MomentError('Unknown status.');
  if (m.status === 'processing' || m.status === 'failed') throw new MomentError('This video is not ready.');
  m.status = status;
  moments.save();
}

export function deleteMoment(id: string) {
  const m = getMoment(id);
  if (!m) throw new MomentError('Moment not found.', 404);
  moments.data.items = moments.data.items.filter((x) => x !== m);
  removeFiles(m);
  moments.save();
}

/** What the public wall and share pages show. Never includes the fan's number. */
export const publicMoment = (m: Moment) => ({
  id: m.id, kind: m.kind, year: m.year, caption: m.caption, name: m.name, createdAt: m.createdAt,
  mediaUrl: `/api/moments/${m.id}/media`, thumbUrl: `/api/moments/${m.id}/thumb`,
});
