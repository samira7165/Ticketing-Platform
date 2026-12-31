// The arch LED screen and its reflection in the polished deck. Two pictures at a time (the one leaving and the one
// coming on), cross-faded on the graphics card, so a band change never redraws the canvas frame by frame.
import * as THREE from 'three';
import { XP } from '@/lib/experience';
import { prepareLighting, SCREEN } from '../screen-art';
import { LAYOUT, ORIGIN_Z } from './stageLayout';

const { arch, deck } = LAYOUT;

function surface(width: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((width * arch.h) / arch.w);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { canvas, ctx: canvas.getContext('2d')!, texture };
}

export function buildScreen(mobile: boolean) {
  const content = document.createElement('canvas');
  content.width = SCREEN.w;
  content.height = SCREEN.h;
  const width = mobile ? 1024 : 2048; // sharp logos on big screens
  const faces = [surface(width), surface(width)];
  prepareLighting(faces[0].canvas.width, faces[0].canvas.height);
  // Shared by both materials: the same object, so one write reaches the screen and its reflection.
  const shared = {
    uFrom: { value: faces[1].texture as THREE.Texture },
    uTo: { value: faces[0].texture as THREE.Texture },
    uMix: { value: 1 },
    uTime: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...shared, uGlow: { value: XP.screenGlow } },
    vertexShader: /* glsl */ `varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
vUv = uv;
vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `uniform sampler2D uFrom, uTo;
uniform float uMix, uTime, uGlow;
varying vec2 vUv;
#include <fog_pars_fragment>
void main() {
vec3 c = mix(texture2D(uFrom, vUv).rgb, texture2D(uTo, vUv).rgb, uMix);
// The picture breathes a little, like light moving through smoke.
c *= 0.96 + 0.08 * sin(vUv.x * 5.0 + uTime * 0.35) * sin(vUv.y * 4.0 - uTime * 0.27);
gl_FragColor = vec4(c * uGlow, 1.0);
#include <fog_fragment>
}`,
  });

  // The reflection: for each point of the deck, where the mirrored line of sight meets the screen. Blurrier the
  // further the light travels, stronger at a shallow angle, broken up a little by the deck's surface.
  const reflection = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      ...shared,
      uEdge: { value: new THREE.Color() },
      uArch: { value: new THREE.Vector4(arch.w, arch.h, ORIGIN_Z + arch.z, deck.h) },
    },
    vertexShader: /* glsl */ `varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform sampler2D uFrom, uTo;
uniform float uMix;
uniform vec3 uEdge;
uniform vec4 uArch;
varying vec3 vW;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
vec3 v = normalize(vW - cameraPosition);
if (v.z > -0.02 || v.y > 0.0) discard;
float t = (uArch.z - vW.z) / v.z;
if (t < 0.0) discard;
float n = noise(vW.xz * vec2(1.6, 5.0)) - 0.5;
vec2 hit = vec2(vW.x + v.x * t + n * 0.05 * t, -v.y * t * (1.0 + n * 0.12));
// Distance outside the arch outline (metres; negative inside).
float r = uArch.x * 0.5;
float up = max(hit.y - (uArch.y - r), 0.0);
float d = length(vec2(hit.x, up)) - r;
float soft = 0.15 + t * 0.09;
float inside = 1.0 - smoothstep(-soft, soft, d);
vec2 uv = vec2(hit.x / uArch.x + 0.5, clamp(hit.y / uArch.y, 0.0, 1.0));
float lod = 3.5 + t * 0.22;
vec3 c = mix(textureLod(uFrom, uv, lod).rgb, textureLod(uTo, uv, lod).rgb, uMix) * inside;
c += uEdge * exp(-abs(d - 0.25) * 3.2) * 0.35;
float fresnel = 0.16 + 0.6 * pow(1.0 + v.y, 4.0);
float fade = smoothstep(0.0, -1.2, vW.z - (uArch.z + 9.0)) * (1.0 - smoothstep(6.0, 12.0, abs(vW.x)));
gl_FragColor = vec4(c * fresnel * (0.8 + 0.4 * n) * fade, 1.0);
}`,
  });

  let on = 0;
  return {
    content, material, reflection, shared,
    textures: faces.map((f) => f.texture),
    /** The picture being shown (or faded in). */
    face: () => faces[on],
    /** Starts a cross-fade: the current picture becomes the old one, and drawing goes to the other surface. */
    swap() {
      shared.uFrom.value = faces[on].texture;
      on = 1 - on;
      shared.uTo.value = faces[on].texture;
      shared.uMix.value = 0;
    },
    dispose() { faces.forEach((f) => f.texture.dispose()); material.dispose(); reflection.dispose(); },
  };
}
