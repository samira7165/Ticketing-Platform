// The pieces of a band member on stage: the photo standee's material, the silhouette used when there's no photo,
// photo loading, the soft contact shadow and the ankle haze.
import * as THREE from 'three';
import { XP } from '@/lib/experience';
import type { Slot } from './layout';

const L = XP.lineup;

/**
 * The standee, for photos and video alike: the footage, unlit, multiplied by the light that falls on it (the member's
 * spotlight plus the stage's mood colour, set per frame from the scene), with a slight contrast lift so it sits in the
 * same contrasty stage light as the 3D around it. Edges: the alpha is eroded by ~1.5 px and softened by a small blur,
 * and any green left at the edge is pulled out (despill), so there's no halo and no hard cut line. A rim light in the
 * band colour runs inside the edge, stronger at the top and on the side facing the nearest beam (uRimSide: -1 left …
 * 1 right). With a depth map the plane is subdivided and pushed forward (desktop photos only).
 */
export function standeeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: null as THREE.Texture | null },
      uDepth: { value: null as THREE.Texture | null },
      uDepthAmt: { value: 0 },
      uTexel: { value: new THREE.Vector2(1 / 512, 1 / 1024) },
      uLight: { value: new THREE.Color(0, 0, 0) },
      uContrast: { value: 1.08 },
      // Below 1 opens up the shadows (dark clothes) without touching the highlights.
      uLift: { value: 1 },
      uRim: { value: new THREE.Color('#ffffff') },
      uRimAmt: { value: 0 },
      uRimSide: { value: 0 },
      // The concert rig on a group photo (XP.lineup.group): 0 = off. Key from above in front, colours from both sides.
      uRig: { value: 0 },
      uKey: { value: new THREE.Color(L.group.key) },
      uLeft: { value: new THREE.Color(L.group.left).multiplyScalar(L.group.side) },
      uRight: { value: new THREE.Color(L.group.right).multiplyScalar(L.group.side) },
      uSkin: { value: new THREE.Vector3(...L.group.skin) },
      uBounce: { value: new THREE.Color(L.group.floor).multiplyScalar(L.group.bounce) },
      uOpacity: { value: 1 },
      // 1 for video: three uploads video frames as they are (sRGB), unlike images, so this shader decodes them.
      uSrgb: { value: 0 },
    },
    transparent: true,
    vertexShader: /* glsl */ `uniform sampler2D uDepth;
uniform float uDepthAmt;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  if (uDepthAmt > 0.0) p.z += texture2D(uDepth, uv).r * uDepthAmt;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */ `uniform sampler2D uMap;
uniform vec2 uTexel;
uniform vec3 uLight, uRim;
uniform vec3 uSkin, uKey, uLeft, uRight, uBounce;
uniform float uContrast, uLift, uRimAmt, uRimSide, uOpacity, uSrgb, uRig;
varying vec2 vUv;
vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
float a(vec2 o) { return texture2D(uMap, vUv + o * uTexel).a; }
// Which way the body turns away here, from the outline at a given softness (a smaller copy of the picture): about 0 in the
// middle of a person, growing towards the edge it faces.
vec2 turn(float lod) {
  vec2 s = exp2(lod) * uTexel;
  return vec2(textureLod(uMap, vUv - vec2(s.x, 0.0), lod).a - textureLod(uMap, vUv + vec2(s.x, 0.0), lod).a,
              textureLod(uMap, vUv - vec2(0.0, s.y), lod).a - textureLod(uMap, vUv + vec2(0.0, s.y), lod).a);
}
void main() {
  vec4 c = texture2D(uMap, vUv);
  if (uSrgb > 0.5) c.rgb = toLinear(c.rgb);
  // Erode (nearest transparency ~1.5 px away) and soften (the four diagonals 1 px away), then a smooth ramp.
  float er = min(min(a(vec2(1.5, 0.0)), a(vec2(-1.5, 0.0))), min(a(vec2(0.0, 1.5)), a(vec2(0.0, -1.5))));
  float bl = (a(vec2(1.0, 1.0)) + a(vec2(-1.0, 1.0)) + a(vec2(1.0, -1.0)) + a(vec2(-1.0, -1.0))) * 0.25;
  float alpha = smoothstep(0.1, 0.9, min(c.a, mix(er, bl, 0.5)));
  if (alpha < 0.02) discard;
  // Despill: no channel of green beyond what red and blue allow.
  c.g = min(c.g, max(c.r, c.b) * 1.05 + 0.02);
  vec3 col = pow(clamp((c.rgb - 0.5) * uContrast + 0.5, 0.0, 1.0), vec3(uLift)) * uLight;
  if (uRig > 0.0) {
    float k = log2(1.0 / (uTexel.y * 1800.0)); // the same width on people whatever the picture's size
    vec2 n = turn(3.2 + k) * 0.5 + turn(4.6 + k) * 0.6;
    float level = max(uLight.r, max(uLight.g, uLight.b));
    float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
    // Only the dark clothes are opened up. Skin keeps its depth: bright parts come down, so features stay clear.
    vec3 cloth = mix(pow(c.rgb, vec3(uLift)), c.rgb, smoothstep(0.02, 0.14, lum));
    cloth *= mix(1.0, uSkin.x, smoothstep(0.12, 0.75, lum));
    // Skin (warm colours) gets back the colour a studio flash bleached out of it. White shirts and prints stay neutral.
    float warm = smoothstep(0.03, 0.2, (c.r - c.b) / max(c.r, 0.001)) * step(c.b, c.g * 1.08) * smoothstep(0.08, 0.3, lum);
    float grey = dot(cloth, vec3(0.3, 0.55, 0.15));
    vec3 skin = max(grey + (cloth - grey) * uSkin.y, 0.0) * vec3(1.0, 0.93, 0.85);
    cloth = mix(cloth, skin, warm * uSkin.z);
    // Local contrast, so eyes, beards and glasses read from the crowd. Not at the outline, where the empty background mixes in.
    vec4 soft = textureLod(uMap, vUv, 4.6 + k);
    float around = dot(soft.rgb, vec3(0.2126, 0.7152, 0.0722));
    cloth *= mix(1.0, clamp(pow((lum + 0.02) / (around + 0.02), 0.45), 0.6, 1.35), smoothstep(0.9, 1.0, soft.a) * smoothstep(0.02, 0.1, around));
    // Front light from above: full on faces, falling away down the legs.
    float down = smoothstep(0.02, 0.85, vUv.y);
    vec3 lit = cloth * uLight * uKey * mix(0.55, 1.1, down);
    // Side and back light catches shoulders, hair and sleeves. Faces only get a touch of it, at their very edge.
    vec3 take = (min(cloth, vec3(0.3)) * 1.3 + 0.045) * level * mix(1.0, 0.25, smoothstep(0.05, 0.3, lum));
    float l = smoothstep(0.08, 0.8, -n.x), r = smoothstep(0.08, 0.8, n.x), t = smoothstep(0.1, 0.8, n.y);
    lit += take * (uLeft * l + uRight * r) * mix(0.5, 1.0, down);
    lit += take * mix(uLeft, uRight, smoothstep(0.1, 0.9, vUv.x)) * t * 0.8;
    lit += take * uBounce * (1.0 - smoothstep(0.0, 0.35, vUv.y));
    // Whatever is still too bright rolls off like on camera film, under the glow threshold.
    float peak = max(lit.r, max(lit.g, lit.b));
    if (peak > 0.46) lit *= (0.46 + 0.2 * (1.0 - exp(-(peak - 0.46) / 0.2))) / peak;
    col = mix(col, lit, uRig);
  }
  // Rim: inside the edge (nearest transparency within 5 px), weighted to the side that faces the beam.
  float n5 = min(min(a(vec2(5.0, 0.0)), a(vec2(-5.0, 0.0))), min(a(vec2(0.0, 5.0)), min(a(vec2(3.5, 3.5)), a(vec2(-3.5, 3.5)))));
  float side = a(vec2(-5.0, 0.0)) - a(vec2(5.0, 0.0)); // > 0: the edge faces right
  float facing = 0.45 + 0.55 * clamp(0.5 + 0.5 * side * uRimSide, 0.0, 1.0);
  col += uRim * uRimAmt * (1.0 - n5) * facing * (0.35 + 0.65 * vUv.y);
  gl_FragColor = vec4(col, alpha * uOpacity);
}`,
  });
}

// ── Silhouette, when a member has no photo yet (the crowd's flat dark look, facing the crowd) ──
let silhouettes: Map<string, THREE.CanvasTexture> | null = null;
/** A dark full-body figure; guitarists and bassists hold an instrument. Width : height = 0.5. */
export function silhouette(role: Slot['role']) {
  silhouettes ??= new Map();
  const key = role === 'guitar' || role === 'bass' ? 'guitar' : role === 'vocal' ? 'vocal' : 'plain';
  let t = silhouettes.get(key);
  if (t) return t;
  const W = 256;
  const H = 512;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#16171c';
  g.strokeStyle = '#16171c';
  g.lineCap = 'round';
  const cx = W / 2;
  // head, neck, torso
  g.beginPath(); g.ellipse(cx, 52, 25, 31, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(cx - 10, 76, 20, 22);
  g.beginPath();
  g.moveTo(cx - 52, 104); g.quadraticCurveTo(cx, 88, cx + 52, 104);
  g.lineTo(cx + 44, 270); g.lineTo(cx - 44, 270); g.closePath(); g.fill();
  // legs
  g.lineWidth = 34;
  g.beginPath(); g.moveTo(cx - 22, 262); g.lineTo(cx - 28, 496); g.stroke();
  g.beginPath(); g.moveTo(cx + 22, 262); g.lineTo(cx + 28, 496); g.stroke();
  // arms
  g.lineWidth = 22;
  if (key === 'guitar') {
    g.beginPath(); g.moveTo(cx - 48, 112); g.quadraticCurveTo(cx - 62, 190, cx - 18, 214); g.stroke();
    g.beginPath(); g.moveTo(cx + 48, 112); g.quadraticCurveTo(cx + 70, 160, cx + 62, 176); g.stroke();
    // the instrument across the body
    g.beginPath(); g.ellipse(cx - 18, 228, 46, 36, -0.5, 0, Math.PI * 2); g.fill();
    g.lineWidth = 12;
    g.beginPath(); g.moveTo(cx - 10, 214); g.lineTo(cx + 92, 150); g.stroke();
  } else if (key === 'vocal') {
    g.beginPath(); g.moveTo(cx - 48, 112); g.quadraticCurveTo(cx - 64, 200, cx - 54, 262); g.stroke();
    g.beginPath(); g.moveTo(cx + 48, 112); g.quadraticCurveTo(cx + 60, 120, cx + 20, 70); g.stroke(); // mic to mouth
  } else {
    g.beginPath(); g.moveTo(cx - 48, 112); g.quadraticCurveTo(cx - 64, 200, cx - 54, 262); g.stroke();
    g.beginPath(); g.moveTo(cx + 48, 112); g.quadraticCurveTo(cx + 64, 200, cx + 54, 262); g.stroke();
  }
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  silhouettes.set(key, t);
  return t;
}

// ── Photos ──
/** pad: the transparent margin above the head and below the feet, as a share of the height (20 px from the scripts). */
export type Photo = { texture: THREE.Texture; aspect: number; texel: THREE.Vector2; depth: THREE.Texture | null; pad: number; image: CanvasImageSource; ground?: THREE.CanvasTexture };
/** The scripts pad every cut-out with 20 px of transparency above and below. */
export const PAD_PX = 20;
const photos = new Map<string, Promise<Photo | null>>();
const ready = new Map<string, Photo | null>();

function loadImg(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Width of the small copy the floor shadows are worked out from. */
const GROUND_W = 512;
/** Decodes and resizes a picture off the main thread, so nothing on stage stutters while the next band loads. Null where
 *  the browser can't (then the ordinary image path below is used). */
async function decode(src: string, max: number) {
  try {
    const blob = await (await fetch(src)).blob();
    const full = await createImageBitmap(blob);
    const [nw, nh] = [full.width, full.height];
    const scale = Math.min(1, max / Math.max(nw, nh));
    const w = Math.round(nw * scale);
    const h = Math.round(nh * scale);
    full.close();
    // From the file each time: only then does the browser resize in the background instead of on the page's thread.
    // Bitmaps are uploaded as they are, so this one is flipped here (WebGL's rows start at the bottom).
    const [bitmap, small] = await Promise.all([
      createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', imageOrientation: 'flipY', premultiplyAlpha: 'none' }),
      createImageBitmap(blob, { resizeWidth: GROUND_W, resizeHeight: Math.round((GROUND_W * nh) / nw), resizeQuality: 'medium' }),
    ]);
    return { bitmap, small, w, h, nh };
  } catch { return null; }
}

/** Photos decoded but not yet on the graphics card: Lineup.tsx uploads them one at a time in a quiet moment. */
export const uploads: Photo[] = [];

/** Loads a member's cut-out (the WebP copy when there is one), capped at `max` px, and its depth map if wanted. */
export function loadPhoto(photo: string, depth: string | undefined, available: Set<string>, max: number, withDepth: boolean) {
  const webp = photo.replace(/\.png$/, '.webp');
  const src = available.has(webp) ? webp : available.has(photo) ? photo : null;
  if (!src) return Promise.resolve(null);
  let p = photos.get(src);
  if (!p) {
    p = Promise.all([decode(src, max), withDepth && depth && available.has(depth) ? loadImg(depth) : Promise.resolve(null)]).then(async ([bits, dimg]) => {
      if (bits) {
        const texture = new THREE.Texture(bits.bitmap);
        texture.flipY = false;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        let dtex: THREE.Texture | null = null;
        if (dimg) { dtex = new THREE.Texture(dimg); dtex.needsUpdate = true; }
        const out: Photo = { texture, aspect: bits.w / bits.h, texel: new THREE.Vector2(1 / bits.w, 1 / bits.h), depth: dtex, pad: PAD_PX / bits.nh, image: bits.small };
        ready.set(src, out);
        uploads.push(out);
        return out;
      }
      const img = await loadImg(src);
      if (!img) { ready.set(src, null); return null; }
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      let texture: THREE.Texture;
      let w = img.naturalWidth;
      let h = img.naturalHeight;
      if (scale < 1) {
        w = Math.round(w * scale);
        h = Math.round(h * scale);
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        cv.getContext('2d')!.drawImage(img, 0, 0, w, h);
        texture = new THREE.CanvasTexture(cv);
      } else {
        texture = new THREE.Texture(img);
        texture.needsUpdate = true;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      let dtex: THREE.Texture | null = null;
      if (dimg) { dtex = new THREE.Texture(dimg); dtex.needsUpdate = true; }
      const out: Photo = { texture, aspect: w / h, texel: new THREE.Vector2(1 / w, 1 / h), depth: dtex, pad: PAD_PX / img.naturalHeight, image: img };
      ready.set(src, out);
      return out;
    });
    photos.set(src, p);
  }
  return p;
}
/** The loaded photo for a member right now (undefined while loading, null when there is none). */
export function photoNow(photo: string, available: Set<string>) {
  const webp = photo.replace(/\.png$/, '.webp');
  const src = available.has(webp) ? webp : available.has(photo) ? photo : null;
  return src ? ready.get(src) : null;
}
/** Frees every loaded photo except those listed (the current and the next band's). */
export function disposePhotosExcept(keep: Set<string>) {
  for (const [src, p] of ready) {
    if (keep.has(src) || keep.has(src.replace(/\.webp$/, '.png'))) continue;
    p?.texture.dispose();
    p?.depth?.dispose();
    p?.ground?.dispose();
    if (p) {
      const i = uploads.indexOf(p);
      if (i >= 0) uploads.splice(i, 1);
      for (const b of [p.texture.image, p.image]) if (typeof ImageBitmap !== 'undefined' && b instanceof ImageBitmap) b.close();
    }
    ready.delete(src);
    photos.delete(src);
  }
}

// ── Floor pieces ──
/** The part of the picture's height the ground layer covers: from `from` (above the feet) to `to` (below the
 *  picture). side: extra room left and right, as a share of the width, so the outer shadows aren't cut off. */
export const GROUND = { from: 0.7, to: 1.3, side: 0.06 };
/**
 * What ties a group photo to the floor: a dark contact shadow under every shoe and a faint reflection below it. People
 * further back in the photo have their feet higher up, so both follow the lowest pixel of each column, not one line.
 */
export function groundOf(photo: Photo) {
  if (photo.ground) return photo.ground;
  const W = GROUND_W;
  const k0 = W / 1024; // the sizes below were chosen at 1024 px
  const H = Math.round(W / photo.aspect);
  const src = document.createElement('canvas');
  src.width = W;
  src.height = H;
  const sg = src.getContext('2d', { willReadFrequently: true })!;
  sg.drawImage(photo.image, 0, 0, W, H);
  const a = sg.getImageData(0, 0, W, H).data;
  const top = Math.round(H * GROUND.from);
  const rows = Math.round(H * GROUND.to) - top;
  const M = Math.round(W * GROUND.side);
  const layer = () => { const c = document.createElement('canvas'); c.width = W + M * 2; c.height = rows; return c; };
  const shadow = layer();
  const mirror = layer();
  const g = shadow.getContext('2d')!;
  const mg = mirror.getContext('2d')!;
  const out = mg.createImageData(W + M * 2, rows);
  const len = Math.round(H * 0.24);
  for (let x = 0; x < W; x++) {
    let b = H - 1;
    while (b > 0 && a[(b * W + x) * 4 + 3] < 128) b--;
    if (b < H * 0.8) continue; // no foot in this column
    g.fillStyle = 'rgba(0, 0, 0, 0.1)';
    g.beginPath(); g.ellipse(x + M, b - top, 46 * k0, 13 * k0, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(0, 0, 0, 0.3)';
    g.beginPath(); g.ellipse(x + M, b - top - 1, 9 * k0, 4 * k0, 0, 0, Math.PI * 2); g.fill();
    for (let k = 1; k < len; k++) {
      const y = b + k - top;
      if (y < 0 || y >= rows) continue;
      const from = ((b - k) * W + x) * 4;
      const to = (y * (W + M * 2) + x + M) * 4;
      for (let i = 0; i < 3; i++) out.data[to + i] = a[from + i];
      out.data[to + 3] = a[from + 3] * 0.42 * (1 - k / len) ** 2;
    }
  }
  mg.putImageData(out, 0, 0);
  const all = layer();
  const ag = all.getContext('2d')!;
  ag.filter = 'blur(1.5px)';
  ag.drawImage(mirror, 0, 0);
  ag.drawImage(shadow, 0, 0);
  const t = new THREE.CanvasTexture(all);
  t.colorSpace = THREE.SRGBColorSpace;
  photo.ground = t;
  return t;
}

/** A soft dark ellipse under the feet. */
export function shadowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uOpacity; varying vec2 vUv;
void main() { vec2 d = (vUv - 0.5) * 2.0; float a = 1.0 - smoothstep(0.0, 1.0, dot(d, d)); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * uOpacity); }`,
  });
}

/** Low haze at ankle height across the line-up: brightest at the floor, gone by knee height, soft at the ends. */
export function hazeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#ffffff') }, uOpacity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
void main() { float y = 1.0 - smoothstep(0.0, 1.0, vUv.y); float x = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
gl_FragColor = vec4(uColor * y * y * x * uOpacity, 1.0); }`,
  });
}
