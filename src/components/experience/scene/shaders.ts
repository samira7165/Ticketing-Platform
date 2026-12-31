// Small custom shaders. Everything that moves in large numbers (confetti) moves on the GPU, so the CPU does no
// per-instance work per frame. The crowd has its own shaders (scene/Crowd.tsx).
import * as THREE from 'three';

/** Confetti: each piece falls, drifts and tumbles on the GPU, looping from the top of the rig. */
export function confettiMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec4 aSeed;
attribute vec3 aColor;
uniform float uTime;
varying vec3 vColor;
varying float vShade;
void main() {
float t = uTime + aSeed.z;
float y = 17.0 - mod(t * aSeed.w, 16.5);
float a = t * 2.3 + aSeed.z;
float b = t * 1.7;
vec3 p = position;
p.yz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.yz;
p.xz = mat2(cos(b), -sin(b), sin(b), cos(b)) * p.xz;
vec3 at = vec3(aSeed.x + sin(t * 0.6) * 0.8, y, aSeed.y + cos(t * 0.5) * 0.6);
vec3 world = at + p * smoothstep(2.5, 7.0, distance(at, cameraPosition)); // none right in front of the lens
vShade = 0.45 + 0.55 * abs(cos(a));
vColor = aColor;
gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`,
    fragmentShader: /* glsl */ `varying vec3 vColor;
varying float vShade;
void main() { gl_FragColor = vec4(vColor * vShade * 1.25, 1.0); }`,
  });
}

/** One clock for the smoke in every beam (Lights.tsx moves it). */
export const beamTime = { value: 0 };

/** A light beam: an open cone, brightest at the fixture and along its axis, fading into the haze. Additive. */
export function beamMaterial(length: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#ffffff') }, uIntensity: { value: 0.35 }, uLen: { value: length }, uTime: beamTime },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `uniform float uLen;
varying float vT;
varying vec3 vN;
varying vec3 vView;
varying vec3 vW;
void main() {
vT = -position.y / uLen;
vec4 wp = modelMatrix * vec4(position, 1.0);
vW = wp.xyz;
vN = normalize(mat3(modelMatrix) * normal);
vView = normalize(cameraPosition - wp.xyz);
gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `uniform vec3 uColor;
uniform float uIntensity;
uniform float uTime;
varying float vT;
varying vec3 vN;
varying vec3 vView;
varying vec3 vW;
// Two layers of soft, drifting clumps.
float smoke(vec3 p) {
p += 0.8 * sin(p.yzx * 0.7 + uTime * 0.21);
float a = sin(p.x * 0.9 + uTime * 0.25) * sin(p.y * 0.7 - uTime * 0.18) * sin(p.z * 0.8 + 1.7);
float b = sin(p.x * 2.3 - uTime * 0.3 + 2.0) * sin(p.y * 1.9 + uTime * 0.22) * sin(p.z * 2.1);
return 0.8 + 0.55 * a + 0.3 * b;
}
void main() {
float along = pow(1.0 - clamp(vT, 0.0, 1.0), 1.7);
float core = pow(abs(dot(normalize(vN), normalize(vView))), 2.2);
gl_FragColor = vec4(uColor * along * core * smoke(vW) * uIntensity * 1.1, 1.0);
}`,
  });
}

/** Soft round glow on a plane: haze banks, and the light burst when a band comes on. Additive. */
export function glowMaterial(color: string, opacity: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
vec2 d = (vUv - 0.5) * 2.0;
float a = 1.0 - smoothstep(0.0, 1.0, dot(d, d));
gl_FragColor = vec4(uColor * a * uOpacity, 1.0);
}`,
  });
}
