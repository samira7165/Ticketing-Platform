// Sing the Note: pitch detection and semitone maths. Plain functions, no browser APIs, so they can be unit tested.
// Pitch is found with the normalised square difference function (the McLeod pitch method), which is robust for the
// human voice and rarely jumps an octave when a harmonic is louder than the fundamental.

export type Reading = { hz: number; clarity: number };

/** Separate room noise from periodic input. A held note needs less signal to stay locked. */
export function runnerVoiceGate(power: number, noise: number, normal: number, sensitivity: number, tracking: boolean) {
  const gain = Math.max(0.5, sensitivity);
  const floor = Math.max(0.00065, noise * 1.35, Math.min(normal * 0.045, noise + 0.0012)) / gain;
  return {
    audible: power >= floor * (tracking ? 0.7 : 1),
    floor,
    clarity: tracking ? 0.59 : 0.68,
  };
}

/** Loudness of a buffer (root mean square, 0–1). */
export function rms(buf: ArrayLike<number>) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return buf.length ? Math.sqrt(s / buf.length) : 0;
}

/** Halves the sample rate by averaging pairs (cheap low-pass), so detection costs a quarter as much. */
export function decimate(buf: ArrayLike<number>, out: Float32Array) {
  const n = Math.min(out.length, Math.floor(buf.length / 2));
  for (let i = 0; i < n; i++) out[i] = (buf[2 * i] + buf[2 * i + 1]) / 2;
  return out.subarray(0, n);
}

/**
 * The fundamental frequency of a buffer, or null when there's no clear pitch (silence, noise, breath).
 * `clarity` is 0–1: how periodic the sound is. A held sung note is usually above 0.9.
 */
export function detectPitch(
  buf: ArrayLike<number>,
  sampleRate: number,
  { minHz = 70, maxHz = 1100, threshold = 0.9 }: { minHz?: number; maxHz?: number; threshold?: number } = {},
): Reading | null {
  const n = buf.length;
  const maxTau = Math.min(n - 2, Math.floor(sampleRate / minHz));
  const minTau = Math.max(2, Math.floor(sampleRate / maxHz));
  if (maxTau <= minTau) return null;

  const nsdf = new Float32Array(maxTau + 2);
  for (let tau = 0; tau <= maxTau + 1; tau++) {
    let acf = 0;
    let m = 0;
    for (let i = 0; i < n - tau; i++) {
      const a = buf[i];
      const b = buf[i + tau];
      acf += a * b;
      m += a * a + b * b;
    }
    nsdf[tau] = m > 0 ? (2 * acf) / m : 0;
  }

  // Skip the first lobe (around tau = 0), then take the highest point of each positive lobe.
  let tau = 1;
  while (tau <= maxTau && nsdf[tau] > 0) tau++;
  const peaks: number[] = [];
  while (tau <= maxTau) {
    if (nsdf[tau] > 0) {
      let peak = tau;
      while (tau <= maxTau && nsdf[tau] > 0) {
        if (nsdf[tau] > nsdf[peak]) peak = tau;
        tau++;
      }
      if (peak >= minTau && peak < maxTau) peaks.push(peak);
    } else {
      tau++;
    }
  }
  if (!peaks.length) return null;

  // The first lobe that is nearly as strong as the strongest is the true period (later ones are its multiples).
  let top = 0;
  for (const p of peaks) top = Math.max(top, nsdf[p]);
  const chosen = peaks.find((p) => nsdf[p] >= threshold * top)!;

  // Parabolic interpolation between samples for a sub-sample period.
  const a = nsdf[chosen - 1];
  const b = nsdf[chosen];
  const c = nsdf[chosen + 1];
  const denom = a - 2 * b + c;
  const shift = denom ? (0.5 * (a - c)) / denom : 0;
  const period = chosen + shift;
  const clarity = Math.min(1, b - 0.25 * (a - c) * shift);
  return period > 0 ? { hz: sampleRate / period, clarity } : null;
}

/**
 * Semitones above the player's Sa. Whole octaves are folded into roughly Sa−2…Sa'+2, so someone who sings
 * an octave lower or higher than they set their Sa still lands on the right note.
 */
export function semitonesFrom(hz: number, saHz: number) {
  let s = 12 * Math.log2(hz / saHz);
  while (s < -2.5) s += 12;
  while (s > 14.5) s -= 12;
  return s;
}

/**
 * Semitones above Sa, in whichever octave is closest to `near` (the note the player is aiming for).
 * Low Ni sung an octave down still counts as Ni, while a wrong note stays wrong in every octave.
 */
export function semitonesNear(hz: number, saHz: number, near: number) {
  const s = 12 * Math.log2(hz / saHz);
  return s - 12 * Math.round((s - near) / 12);
}

/**
 * Where the ball goes for a sung pitch while aiming at `target`: the pitch in the player's usual octave range,
 * except when the same note in another octave is right on target (then it counts as that note).
 * So low Ni is Ni, but singing Pa while aiming for Sa still shows the ball up at Pa, not wrapped to the bottom.
 */
export function semitonesFor(hz: number, saHz: number, target: number | null) {
  const base = semitonesFrom(hz, saHz);
  if (target === null) return base;
  const near = semitonesNear(hz, saHz, target);
  return Math.abs(near - target) < 1.5 ? near : base;
}

export function median(xs: number[]) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
