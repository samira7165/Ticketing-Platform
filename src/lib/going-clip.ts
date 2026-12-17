// "I'm going!" clips: the fan takes or uploads a photo of themselves and picks a template. The fan's photo, the
// template's image and its prompt go to an AI video model, which makes a short clip of the fan; we also make a GIF.
// Templates are uploaded by the team in Admin → Fan media (image + prompt); the built-in vibes below are always offered too.
// Server only. The provider is Replicate (https://replicate.com): set AI_VIDEO_API_KEY, and optionally AI_VIDEO_MODEL.
// Prompts come only from the team (uploaded templates) or the built-in vibes, never from fans' text, so nobody can
// steer the model to produce anything off-brand. The fan's photo goes straight to the provider and is never written
// to our disk. Jobs are small JSON files under data/going-clips; they don't use the MySQL document store because
// generation takes a while and must not hold its write lock.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getTemplate, listTemplates, templateDataUrl, templateImageUrl } from './fan-media';
import { DATA_DIR } from './jsondb';
import { videoToGif } from './music/ffmpeg';

/** Built-in vibes: no template image, a fixed scene. */
export const STYLES = [
  { id: 'crowd', label: 'In the crowd', hint: 'Jumping with the whole crowd', scene: 'jumping and cheering in a huge energetic crowd right in front of the stage' },
  { id: 'shoulders', label: 'On shoulders', hint: 'Best view in the house', scene: 'sitting on a friend\'s shoulders, waving both arms to the music with a huge smile' },
  { id: 'torch', label: 'Phone lights', hint: 'Lights up for the big song', scene: 'swaying with a glowing phone torch held high in a sea of lights during a emotional song' },
  { id: 'gates', label: 'At the gates', hint: 'Just arrived, so excited', scene: 'running through the glowing entrance gates of the concert venue with friends, laughing' },
] as const;

const DIR = join(/* turbopackIgnore: true */ DATA_DIR, 'going-clips');
const ID = /^[a-f0-9]{24}$/;
export class ClipError extends Error { constructor(message: string, public status = 400) { super(message); } }

/** What fans can pick from: the team's uploaded templates first, then the built-in vibes. Needs a database scope. */
export function clipStyles() {
  return [
    ...listTemplates('going').map((t) => ({ id: t.id, label: t.label, hint: '', image: templateImageUrl(t) as string | null })),
    ...STYLES.map(({ id, label, hint }) => ({ id, label, hint, image: null })),
  ];
}

export type ClipStyle = { id: string; prompt: string; template: string | null };
const FINISH = 'Colourful stage lights, haze, confetti, hand-held camera, joyful, realistic, no text, no logos, no captions.';

/** Turns a fan's pick into the prompt and template image to send. Needs a database scope (reads uploaded templates). */
export function resolveStyle(id: unknown): ClipStyle | null {
  const builtIn = STYLES.find((s) => s.id === id);
  if (builtIn) {
    return {
      id: builtIn.id,
      prompt: `Cinematic vertical video of the person in the first photo, keeping their face, hair and clothes the same, ${builtIn.scene}, at a huge night concert in Dhaka. ${FINISH}`,
      template: null,
    };
  }
  const t = getTemplate(id);
  if (!t || t.kind !== 'going' || !t.enabled) return null;
  return {
    id: t.id,
    prompt: `${t.prompt} The person in the first photo is the fan: keep their face, hair and clothes the same. Follow the second photo for the scene, style and framing. Vertical video.`,
    template: templateDataUrl(t),
  };
}

const PHOTO = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
const MAGIC: Record<string, (b: Buffer) => boolean> = {
  jpeg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  webp: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};
/** Checks the fan's photo is a real JPEG/PNG/WebP data URL under ~1 MB (Replicate's guidance for inline files). */
export function checkPhoto(value: unknown): string {
  if (typeof value !== 'string' || !value) throw new ClipError('Add a photo of yourself first.');
  if (value.length > 1_400_000) throw new ClipError('That photo is too big. Try another one.');
  const m = PHOTO.exec(value);
  if (!m) throw new ClipError('Use a JPG, PNG or WebP photo.');
  const bytes = Buffer.from(m[2], 'base64');
  if (bytes.length < 2_000 || !MAGIC[m[1]](bytes)) throw new ClipError('That photo could not be read. Try another one.');
  return value;
}

export type Job = { id: string; gp: string; style: string; predictionId: string; status: 'processing' | 'ready' | 'failed'; error?: string; gif: boolean; createdAt: number };

const metaPath = (id: string) => join(/* turbopackIgnore: true */ DIR, `${id}.json`);
export const clipPath = (id: string, ext: 'mp4' | 'gif') => join(/* turbopackIgnore: true */ DIR, `${id}.${ext}`);

export function loadJob(id: string): Job | null {
  if (!ID.test(id)) return null;
  try { return JSON.parse(readFileSync(metaPath(id), 'utf8')) as Job; } catch { return null; }
}
function saveJob(job: Job) {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(`${metaPath(job.id)}.tmp`, JSON.stringify(job));
  renameSync(`${metaPath(job.id)}.tmp`, metaPath(job.id));
}

const key = () => process.env.AI_VIDEO_API_KEY || process.env.REPLICATE_API_TOKEN || '';
const model = () => process.env.AI_VIDEO_MODEL || 'bytedance/seedance-1-lite';
export const clipsConfigured = () => Boolean(key());

async function replicate(path: string, init?: RequestInit) {
  const res = await fetch(`https://api.replicate.com/v1${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', ...init?.headers },
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('[going-clip] provider error', res.status, JSON.stringify(data).slice(0, 300));
    throw new ClipError(res.status === 429 ? 'The video maker is busy. Try again in a minute.' : 'The video maker had a problem. Try again in a moment.', 502);
  }
  return data as { id: string; status: string; output?: string | string[]; error?: string };
}

// The model input that takes the photos as a list. Seedance Lite calls it reference_images; other models differ.
const photosField = () => process.env.AI_VIDEO_PHOTOS_FIELD || 'reference_images';

export async function startClip(gp: string, style: ClipStyle, photo: string): Promise<Job> {
  if (!clipsConfigured()) throw new ClipError('Clip maker is not switched on yet. Check back soon.', 503);
  const { prompt, template } = style;
  let extra: Record<string, unknown> = {};
  try { extra = JSON.parse(process.env.AI_VIDEO_INPUT_JSON || '{}'); } catch {}
  const p = await replicate(`/models/${model()}/predictions`, {
    method: 'POST',
    body: JSON.stringify({ input: { prompt, duration: 5, resolution: '480p', aspect_ratio: '9:16', [photosField()]: template ? [photo, template] : [photo], ...extra } }),
  });
  const job: Job = { id: randomBytes(12).toString('hex'), gp, style: style.id, predictionId: p.id, status: 'processing', gif: false, createdAt: Date.now() };
  saveJob(job);
  return job;
}

const finishing = new Map<string, Promise<Job>>();

/** Asks the provider how the job is going; when the video is done, downloads it and makes the GIF. */
export async function refreshJob(job: Job): Promise<Job> {
  if (job.status !== 'processing') return job;
  const running = finishing.get(job.id);
  if (running) return running;
  const work = (async () => {
    const p = await replicate(`/predictions/${encodeURIComponent(job.predictionId)}`);
    if (p.status === 'failed' || p.status === 'canceled') {
      console.error('[going-clip] generation failed:', p.error);
      const next: Job = { ...job, status: 'failed', error: 'We could not make your clip this time. Please try again.' };
      saveJob(next);
      return next;
    }
    if (p.status !== 'succeeded') return job;
    const url = Array.isArray(p.output) ? p.output[0] : p.output;
    if (typeof url !== 'string' || !url.startsWith('https://')) throw new ClipError('The video maker returned nothing.', 502);
    const video = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!video.ok) throw new ClipError('Could not fetch the finished video.', 502);
    const bytes = Buffer.from(await video.arrayBuffer());
    if (bytes.length > 60 * 1024 * 1024) throw new ClipError('The video was too large.', 502);
    mkdirSync(DIR, { recursive: true });
    writeFileSync(clipPath(job.id, 'mp4'), bytes);
    let gif = false;
    try { await videoToGif(clipPath(job.id, 'mp4'), clipPath(job.id, 'gif')); gif = existsSync(clipPath(job.id, 'gif')); }
    catch (e) { console.error('[going-clip] GIF conversion failed:', (e as Error).message); }
    const next: Job = { ...job, status: 'ready', gif };
    saveJob(next);
    return next;
  })().finally(() => finishing.delete(job.id));
  finishing.set(job.id, work);
  return work;
}
