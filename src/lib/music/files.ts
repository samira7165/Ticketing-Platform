// Where uploaded and generated audio lives, and how it's served. Server only.
// Local disk under data/music for now; swap these functions for S3 / object storage later.
import { randomBytes } from 'node:crypto';
import { mkdirSync, statSync, unlinkSync, createReadStream, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { DATA_DIR } from '../jsondb';
import { databaseScope } from '../mysql';

export type Bucket = 'originals' | 'clips' | 'art' | 'games' | 'contest' | 'fan' | 'moments';
// Runtime data folder (not part of the build): tell Turbopack not to trace it.
const dir = (b: Bucket) => join(/* turbopackIgnore: true */ DATA_DIR, 'music', b);

/** Random, meaningless file names: nothing in a URL or name hints at the song. */
export const randomName = (ext: string) => `${randomBytes(16).toString('hex')}.${ext}`;

export function pathFor(bucket: Bucket, name: string) {
  if (!/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/.test(name)) throw new Error('Bad file name.');
  return join(/* turbopackIgnore: true */ dir(bucket), name);
}

export function saveFile(bucket: Bucket, ext: string, data: Buffer) {
  mkdirSync(dir(bucket), { recursive: true });
  const name = randomName(ext);
  writeFileSync(pathFor(bucket, name), data);
  databaseScope()?.afterRollback.push(() => unlinkIfPresent(bucket, name));
  return name;
}

export function removeFile(bucket: Bucket, name: string | undefined) {
  if (!name) return;
  const scope = databaseScope();
  if (scope) scope.afterCommit.push(() => unlinkIfPresent(bucket, name));
  else unlinkIfPresent(bucket, name);
}

function unlinkIfPresent(bucket: Bucket, name: string) {
  try { unlinkSync(pathFor(bucket, name)); } catch {}
}

export function fileExists(bucket: Bucket, name: string) {
  try { return statSync(pathFor(bucket, name)).isFile(); } catch { return false; }
}

const TYPES: Record<string, string> = {
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', flac: 'audio/flac', m4a: 'audio/mp4', aac: 'audio/aac',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
};

/** Streams a stored file, with HTTP Range support so audio players can seek. */
export function sendFile(req: Request, bucket: Bucket, name: string, extraHeaders: Record<string, string> = {}) {
  let path: string;
  let size: number;
  try {
    path = pathFor(bucket, name);
    size = statSync(path).size;
  } catch {
    return new Response('Not found', { status: 404 });
  }
  const type = TYPES[name.split('.').pop() ?? ''] ?? 'application/octet-stream';
  const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff', ...extraHeaders };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '');
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    end = Math.min(end, size - 1);
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    start = Math.max(0, start);
    const body = Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream;
    return new Response(body, { status: 206, headers: { ...base, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}` } });
  }
  return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, { headers: { ...base, 'Content-Length': String(size) } });
}

/** Checks the first bytes really are an audio container of the claimed kind (not just a renamed file). */
export function sniffAudio(buf: Buffer, ext: string) {
  const s = (a: number, b: number) => buf.subarray(a, b).toString('latin1');
  const mpegSync = buf.length > 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
  switch (ext) {
    case 'mp3': return s(0, 3) === 'ID3' || mpegSync;
    case 'aac': return s(0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0);
    case 'wav': return s(0, 4) === 'RIFF' && s(8, 12) === 'WAVE';
    case 'ogg': case 'oga': return s(0, 4) === 'OggS';
    case 'flac': return s(0, 4) === 'fLaC' || s(0, 3) === 'ID3';
    case 'm4a': return s(4, 8) === 'ftyp';
    default: return false;
  }
}

export function sniffImage(buf: Buffer, ext: string) {
  if (ext === 'png') return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === 'jpg' || ext === 'jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (ext === 'webp') return buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP';
  return false;
}
