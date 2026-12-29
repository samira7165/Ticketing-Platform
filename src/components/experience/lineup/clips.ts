// Video members: a member's transparent loop (scripts/prepare-member-video.mjs) played on their standee. Chrome, Edge
// and Firefox get VP9 with alpha (.webm, the 720 px copy on phones); Safari gets HEVC with alpha (.mov). A clip that
// can't play (no file for this browser, a decode error, autoplay refused) reports `failed`, and the member shows the
// poster / photo instead. Only the band on stage has clips open; closing one frees its decoder and memory.
import * as THREE from 'three';
import type { BandMember } from '@/lib/event';

export type Clip = {
  video: HTMLVideoElement;
  texture: THREE.VideoTexture;
  /** Playing, with a frame to show. */
  ready: boolean;
  failed: boolean;
  aspect: number;
  texel: THREE.Vector2;
};

const probe = typeof document !== 'undefined' ? document.createElement('video') : null;
const can = (type: string) => !!probe && probe.canPlayType(type) !== '';
// Safari reports VP9 support but drops the alpha channel, so it must get the HEVC file.
const safari = typeof navigator !== 'undefined' && /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);

/** The file this browser should play for a member, or null (then the member shows the poster / photo). */
export function clipSource(m: BandMember, available: Set<string>, mobile: boolean): string | null {
  const v = m.video;
  if (!v) return null;
  if (safari) return v.mov && available.has(v.mov) && can('video/mp4; codecs="hvc1"') ? v.mov : null;
  if (!v.webm || !can('video/webm; codecs="vp9"')) return null;
  const small = v.webm.replace(/\.webm$/, '-720.webm');
  if (mobile && available.has(small)) return small;
  return available.has(v.webm) ? v.webm : null;
}

// Dev server only: window.__xpClips lists the open clips, for the screenshot checks.
const open = new Set<Clip>();
if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  (window as unknown as { __xpClips: () => object[] }).__xpClips = () => [...open].map((c) => ({
    src: c.video.currentSrc.split('/').pop(), ready: c.ready, failed: c.failed, paused: c.video.paused, t: +c.video.currentTime.toFixed(2), w: c.video.videoWidth, h: c.video.videoHeight,
  }));
}

/** Starts a clip at a random point of its loop (so a band's members don't move in step). */
export function openClip(src: string): Clip {
  const video = document.createElement('video');
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.setAttribute('aria-hidden', 'true');
  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const clip: Clip = { video, texture, ready: false, failed: false, aspect: 0.4, texel: new THREE.Vector2(1 / 400, 1 / 1000) };
  const fail = () => { clip.failed = true; };
  video.addEventListener('error', fail, { once: true });
  video.addEventListener('loadedmetadata', () => {
    clip.aspect = video.videoWidth / Math.max(1, video.videoHeight);
    clip.texel.set(1 / Math.max(1, video.videoWidth), 1 / Math.max(1, video.videoHeight));
    if (Number.isFinite(video.duration) && video.duration > 1) video.currentTime = Math.random() * video.duration;
  }, { once: true });
  video.addEventListener('canplay', () => {
    video.play().then(() => {
      // The first frame is on its way; show the clip once it has one.
      const shown = () => { clip.ready = !clip.failed; };
      if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(shown);
      else shown();
    }, fail);
  }, { once: true });
  video.src = src;
  if (process.env.NODE_ENV !== 'production') open.add(clip);
  return clip;
}

/** Stops a clip and frees it (the element, its decoder and the texture). */
export function closeClip(c: Clip) {
  if (process.env.NODE_ENV !== 'production') open.delete(c);
  c.video.pause();
  c.video.removeAttribute('src');
  c.video.load();
  c.texture.dispose();
}
