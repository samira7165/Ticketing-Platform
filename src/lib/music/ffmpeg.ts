// FFmpeg / ffprobe wrapper. Server only.
// Binaries are run with execFile and an argument array (never a shell), and every path passed in
// is one this app generated, so user input never reaches a command line.
import { execFile } from 'node:child_process';
import type { AudioMeta } from './types';

const FFMPEG = () => process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE = () => process.env.FFPROBE_PATH || 'ffprobe';

function run(bin: string, args: string[], timeoutMs = 120_000, maxBuffer = 64 * 1024 * 1024): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { encoding: 'buffer', timeout: timeoutMs, maxBuffer, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === 'ENOENT') return reject(new Error(`${bin} was not found. Install FFmpeg (README → FFmpeg) or set FFMPEG_PATH / FFPROBE_PATH.`));
        const msg = stderr?.toString('utf8').trim().split('\n').slice(-2).join(' ') || err.message;
        return reject(new Error(msg.slice(0, 300)));
      }
      resolve(stdout);
    });
  });
}

let available: Promise<boolean> | null = null;
export function ffmpegAvailable() {
  available ??= Promise.all([run(FFMPEG(), ['-version'], 10_000), run(FFPROBE(), ['-version'], 10_000)])
    .then(() => true)
    .catch(() => { available = null; return false; });
  return available;
}

export async function probe(file: string): Promise<AudioMeta> {
  const out = await run(FFPROBE(), ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], 30_000);
  const j = JSON.parse(out.toString('utf8'));
  const a = (j.streams ?? []).find((s: { codec_type?: string }) => s.codec_type === 'audio');
  if (!a) throw new Error('No audio stream found in this file.');
  const durationSec = Number(j.format?.duration ?? a.duration);
  if (!Number.isFinite(durationSec) || durationSec <= 0) throw new Error("Couldn't read the song length.");
  return {
    durationSec: Math.round(durationSec * 100) / 100,
    codec: String(a.codec_name ?? ''),
    format: String(j.format?.format_name ?? ''),
    bitRate: Number(j.format?.bit_rate ?? a.bit_rate ?? 0),
    sampleRate: Number(a.sample_rate ?? 0),
    channels: Number(a.channels ?? 0),
  };
}

/** `count` loudness peaks (0–1) across the whole song, for drawing a waveform. */
export async function peaks(file: string, count = 300): Promise<number[]> {
  const rate = 2000;
  const pcm = await run(FFMPEG(), ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(rate), '-f', 's16le', 'pipe:1'], 120_000, 256 * 1024 * 1024);
  const samples = Math.floor(pcm.length / 2);
  if (!samples) return [];
  const per = Math.max(1, Math.floor(samples / count));
  const out: number[] = [];
  let max = 1;
  for (let i = 0; i < count && i * per < samples; i++) {
    let peak = 0;
    for (let j = i * per; j < Math.min(samples, (i + 1) * per); j++) peak = Math.max(peak, Math.abs(pcm.readInt16LE(j * 2)));
    out.push(peak);
    max = Math.max(max, peak);
  }
  return out.map((p) => Math.round((p / max) * 100) / 100);
}

/**
 * Cuts `seconds` from `startSec` into a small gameplay MP3: loudness-normalised, short fades,
 * all metadata removed (no ID3 tags, no Xing header with encoder info).
 */
export async function renderClip(src: string, dest: string, startSec: number, seconds: number) {
  const fadeOut = Math.max(0, seconds - 0.15).toFixed(2);
  await run(FFMPEG(), [
    '-v', 'error', '-y',
    '-ss', startSec.toFixed(2), '-t', seconds.toFixed(2), '-i', src,
    '-vn', '-sn', '-dn', '-map', '0:a:0', '-map_metadata', '-1', '-map_chapters', '-1',
    '-af', `loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:d=0.05,afade=t=out:st=${fadeOut}:d=0.15`,
    '-ac', '2', '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', '96k',
    '-id3v2_version', '0', '-write_id3v1', '0', '-write_xing', '0',
    dest,
  ], 60_000);
}

/** Turns a short video into a looping, shareable GIF (two-pass palette for clean colours, capped width and length). */
export async function videoToGif(src: string, dest: string) {
  await run(FFMPEG(), [
    '-v', 'error', '-y', '-i', src, '-t', '6', '-an',
    '-vf', 'fps=12,scale=360:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
    '-loop', '0', dest,
  ], 120_000);
}

/** Size, length and rotation of a fan's video (for "Moments"). Width/height are as displayed (rotation applied). */
export async function probeVideo(file: string) {
  const out = await run(FFPROBE(), ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], 30_000);
  const j = JSON.parse(out.toString('utf8'));
  const v = (j.streams ?? []).find((s: { codec_type?: string }) => s.codec_type === 'video');
  if (!v) throw new Error('No video found in this file.');
  const rotation = Number(v.tags?.rotate ?? v.side_data_list?.find((d: { rotation?: number }) => d.rotation !== undefined)?.rotation ?? 0);
  const sideways = Math.abs(rotation) % 180 === 90;
  const durationSec = Number(j.format?.duration ?? v.duration);
  return {
    width: Number(sideways ? v.height : v.width),
    height: Number(sideways ? v.width : v.height),
    durationSec: Number.isFinite(durationSec) ? durationSec : 0,
  };
}

/**
 * Makes a fan's video web-friendly: H.264/AAC MP4, long side at most 1280 px, at most `maxSec` long,
 * with the year sticker (a PNG) burned into the bottom-right corner. Then grabs a 480 px JPEG thumbnail.
 */
export async function renderMoment(src: string, sticker: string, dest: string, thumb: string, maxSec = 60) {
  const { width, height, durationSec } = await probeVideo(src);
  if (!width || !height) throw new Error("Couldn't read the video size.");
  const k = Math.min(1, 1280 / Math.max(width, height));
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const w = even(width * k), h = even(height * k);
  const stickerW = even(Math.min(w, h) * 0.36), margin = Math.round(Math.min(w, h) * 0.04);
  await run(FFMPEG(), [
    '-v', 'error', '-y', '-i', src, '-i', sticker, '-t', String(maxSec),
    '-filter_complex', `[0:v]scale=${w}:${h}:flags=lanczos,setsar=1,format=yuv420p[v];[1:v]scale=${stickerW}:-1[s];[v][s]overlay=main_w-overlay_w-${margin}:main_h-overlay_h-${margin}[out]`,
    '-map', '[out]', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart', dest,
  ], 600_000);
  const at = Math.min(1, Math.max(0, Math.min(durationSec, maxSec) / 2));
  await run(FFMPEG(), ['-v', 'error', '-y', '-ss', String(at), '-i', dest, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', thumb], 60_000);
}
