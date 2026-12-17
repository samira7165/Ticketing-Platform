// Fan media: templates the team uploads in Admin → Fan media, and the posters fans make.
// - "going" templates: an image plus a prompt for the "I'm going!" AI clip maker.
// - "poster" templates: background images for the fan poster maker.
// - posters: a copy of every poster a fan downloads or shares, for the team to see and download.
// Images live in data/music/fan (see music/files.ts); the lists live in the 'fan-media' collection,
// so every function here must run inside a database scope (withDatabase / databaseRoute).
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { jsonDoc } from './jsondb';
import { pathFor, removeFile, saveFile, sniffImage } from './music/files';

export type TemplateKind = 'going' | 'poster';
export type FanTemplate = { id: string; kind: TemplateKind; label: string; prompt: string; image: string; enabled: boolean; createdAt: number };
export type FanPoster = { id: string; image: string; gp: string | null; template: string; createdAt: number };

// Every request loads this collection, so the poster list is capped: the oldest posters (and files) go first.
const MAX_POSTERS = 2000;
const MAX_TEMPLATES = 60;
const media = jsonDoc<{ templates: FanTemplate[]; posters: FanPoster[] }>('fan-media', () => ({ templates: [], posters: [] }));

export class FanMediaError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const newId = () => randomBytes(8).toString('hex');
const ID = /^[a-f0-9]{16}$/;
const MIME: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** Checks an uploaded file is a real JPG/PNG/WebP under maxBytes; returns its bytes and extension. */
export async function readImage(file: FormDataEntryValue | null, maxBytes: number) {
  if (!file || typeof file === 'string' || !file.size) throw new FanMediaError('Choose an image.');
  const ext = (file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1]) ?? '';
  if (!MIME[ext]) throw new FanMediaError('Use a JPG, PNG or WebP image.');
  if (file.size > maxBytes) throw new FanMediaError(`The image must be under ${Math.round(maxBytes / 1048576)} MB.`);
  const buf = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(buf, ext)) throw new FanMediaError("That file doesn't look like a real image.");
  return { buf, ext };
}

/* ── templates ── */
export const templateImageUrl = (t: FanTemplate) => `/api/fan/templates/${t.id}/image?v=${t.createdAt}`;

export function listTemplates(kind?: TemplateKind, includeDisabled = false) {
  return media.data.templates.filter((t) => (!kind || t.kind === kind) && (includeDisabled || t.enabled));
}

export function getTemplate(id: unknown) {
  return typeof id === 'string' && ID.test(id) ? media.data.templates.find((t) => t.id === id) ?? null : null;
}

function cleanLabel(v: unknown) {
  const label = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (!label || label.length > 40) throw new FanMediaError('Give the template a name (up to 40 characters).');
  return label;
}
function cleanPrompt(v: unknown, kind: TemplateKind) {
  if (kind === 'poster') return '';
  const prompt = typeof v === 'string' ? v.trim() : '';
  if (prompt.length < 10 || prompt.length > 1000) throw new FanMediaError('Write a prompt between 10 and 1000 characters.');
  return prompt;
}

export function addTemplate(input: { kind: unknown; label: unknown; prompt: unknown; buf: Buffer; ext: string }) {
  const kind = input.kind === 'going' || input.kind === 'poster' ? input.kind : null;
  if (!kind) throw new FanMediaError('Unknown template type.');
  if (media.data.templates.length >= MAX_TEMPLATES) throw new FanMediaError(`You can keep up to ${MAX_TEMPLATES} templates. Delete one first.`);
  const t: FanTemplate = {
    id: newId(), kind, label: cleanLabel(input.label), prompt: cleanPrompt(input.prompt, kind),
    image: saveFile('fan', input.ext, input.buf), enabled: true, createdAt: Date.now(),
  };
  media.data.templates.push(t);
  media.save();
  return t;
}

export function updateTemplate(id: string, patch: { label?: unknown; prompt?: unknown; enabled?: unknown }) {
  const t = getTemplate(id);
  if (!t) throw new FanMediaError('Template not found.', 404);
  if (patch.label !== undefined) t.label = cleanLabel(patch.label);
  if (patch.prompt !== undefined) t.prompt = cleanPrompt(patch.prompt, t.kind);
  if (typeof patch.enabled === 'boolean') t.enabled = patch.enabled;
  media.save();
  return t;
}

export function deleteTemplate(id: string) {
  const t = getTemplate(id);
  if (!t) throw new FanMediaError('Template not found.', 404);
  media.data.templates = media.data.templates.filter((x) => x !== t);
  removeFile('fan', t.image);
  media.save();
}

/** The template image as a data URL, for sending to the AI video provider. */
export function templateDataUrl(t: FanTemplate) {
  return `data:${MIME[t.image.split('.').pop()!]};base64,${readFileSync(pathFor('fan', t.image)).toString('base64')}`;
}

/* ── fan posters ── */
export function addPoster(input: { buf: Buffer; ext: string; gp: string | null; template: unknown }) {
  const template = typeof input.template === 'string' ? input.template.slice(0, 40) : '';
  const p: FanPoster = { id: newId(), image: saveFile('fan', input.ext, input.buf), gp: input.gp, template, createdAt: Date.now() };
  media.data.posters.push(p);
  while (media.data.posters.length > MAX_POSTERS) removeFile('fan', media.data.posters.shift()!.image);
  media.save();
  return p;
}

export function listPosters(offset: number, limit: number) {
  const all = media.data.posters;
  const newestFirst = all.slice().reverse().slice(offset, offset + limit);
  return { total: all.length, posters: newestFirst };
}

export function getPoster(id: unknown) {
  return typeof id === 'string' && ID.test(id) ? media.data.posters.find((p) => p.id === id) ?? null : null;
}

export function deletePoster(id: string) {
  const p = getPoster(id);
  if (!p) throw new FanMediaError('Poster not found.', 404);
  media.data.posters = media.data.posters.filter((x) => x !== p);
  removeFile('fan', p.image);
  media.save();
}
