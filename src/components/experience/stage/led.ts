// LED columns: slim boxes with a glowing front face (a fine pixel grid and a slow shimmer), dark sides and back.
// All columns are one instanced mesh with one shader, so they pulse to the beat together.
import * as THREE from 'three';

export type Column = { x: number; y: number; z: number; w: number; h: number; d: number; turn: number; seed: number };

/** Collects a column: bottom-centre at (x, y, z), `turn` radians about y so its face follows the wing's curve. */
export function LedColumn(list: Column[], c: Column) {
  list.push(c);
}

export function buildLedColumns(list: Column[], color: string, glow: number) {
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const material = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { uColor: { value: new THREE.Color(color).multiplyScalar(glow) }, uLevel: { value: 1 }, uTime: { value: 0 } },
    ]),
    vertexShader: /* glsl */ `attribute vec3 aSize;
varying vec2 vPx;
varying float vFront;
varying float vSeed;
varying float vV;
#include <fog_pars_vertex>
void main() {
vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
vFront = step(0.5, normal.z);
vPx = vec2(position.x + 0.5, position.y) * aSize.xy / 0.1;
vSeed = aSize.z;
vV = position.y;
gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `uniform vec3 uColor;
uniform float uLevel;
uniform float uTime;
varying vec2 vPx;
varying float vFront;
varying float vSeed;
varying float vV;
#include <fog_pars_fragment>
void main() {
vec2 g = abs(fract(vPx) - 0.5);
float fw = max(fwidth(vPx.x), fwidth(vPx.y));
float grid = mix(1.0 - 0.4 * smoothstep(0.3, 0.48, max(g.x, g.y)), 0.82, smoothstep(0.25, 0.6, fw));
float shimmer = 0.88 + 0.12 * sin(uTime * 0.7 + vSeed * 40.0 + vPx.y * 0.06);
float grad = 0.82 + 0.18 * vV;
vec3 face = uColor * grid * shimmer * grad * uLevel;
gl_FragColor = vec4(mix(vec3(0.015, 0.018, 0.024), face, vFront), 1.0);
#include <fog_fragment>
}`,
  });
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, list.length));
  mesh.count = list.length;
  const size = new Float32Array(Math.max(1, list.length) * 3);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  list.forEach((c, i) => {
    q.setFromAxisAngle(up, c.turn);
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(c.x, c.y, c.z), q, new THREE.Vector3(c.w, c.h, c.d)));
    size.set([c.w, c.h, c.seed], i * 3);
  });
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 3));
  mesh.computeBoundingSphere();
  return { mesh, material };
}
