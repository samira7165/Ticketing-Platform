'use client';

// Bloom (so the LED wall, fixtures, phones and beams glow), a light vignette and a very light film grain, with
// three.js's own passes: they are far smaller than a postprocessing library, which keeps /experience inside its
// JavaScript budget. While a band's members are on stage (desktop), a shallow depth of field also focuses on them, so
// the filmed members and the 3D stage look shot through one lens. It reads the main render's own depth (a depth texture
// on the composer's target), so cut-outs blur by their real outline; its shader loads only when first needed.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/examples/jsm/shaders/VignetteShader.js';
import { XP } from '@/lib/experience';
import { xp } from '../state';
import { isMobileView } from './layout';

/** Film grain, after tone mapping: a fine noise that changes every frame, the same over the 3D and the footage. */
const GrainShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAmount: { value: XP.grain } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform float uTime, uAmount; varying vec2 vUv;
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * vec2(61.7, 23.3), vec2(12.9898, 78.233))) * 43758.5453);
  c.rgb += (n - 0.5) * uAmount;
  gl_FragColor = c;
}`,
};

export function Effects() {
  const { gl, scene, camera, size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  const mobile = useMemo(() => isMobileView(), []);
  const composer = useMemo(() => {
    // The depth texture lets the depth of field read the scene's depth without rendering it a second time.
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1) });
    const c = new EffectComposer(gl, target);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), XP.bloom.intensity, XP.bloom.radius, XP.bloom.threshold));
    const vignette = new ShaderPass(VignetteShader);
    vignette.uniforms.offset.value = XP.vignette.offset;
    vignette.uniforms.darkness.value = XP.vignette.darkness;
    c.addPass(vignette);
    c.addPass(new OutputPass());
    c.addPass(new ShaderPass(GrainShader));
    return c;
  }, [gl, scene, camera]);
  const grain = composer.passes[composer.passes.length - 1] as ShaderPass;
  // The depth of field: null until the line-up first comes on (desktop only), then a pass right after the render.
  const dof = useRef<{ pass: ShaderPass; amount: number } | null>(null);
  const loading = useRef(false);

  useEffect(() => {
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size, dpr]);
  useEffect(() => () => composer.dispose(), [composer]);

  // Priority 1: this pass takes over rendering from R3F.
  useFrame((state, delta) => {
    grain.uniforms.uTime.value = state.clock.elapsedTime;
    if (!mobile && xp.ready && !dof.current && !loading.current) {
      loading.current = true;
      void import('three/examples/jsm/shaders/BokehShader.js').then(({ BokehShader }) => {
        const pass = new ShaderPass(BokehShader, 'tColor');
        pass.material.defines.DEPTH_PACKING = 0; // a plain depth texture, not packed RGBA
        pass.material.needsUpdate = true;
        // It reads the depth of whatever the render pass just drew into.
        const render = pass.render.bind(pass);
        pass.render = (renderer, writeBuffer, readBuffer, deltaTime, maskActive) => {
          pass.uniforms.tDepth.value = readBuffer.depthTexture;
          render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
        };
        pass.enabled = false;
        composer.insertPass(pass, 1);
        // Compile it now, not on the first band.
        const before = gl.getRenderTarget();
        gl.setRenderTarget(composer.readBuffer);
        const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pass.material);
        gl.compileAsync(quad, camera).catch(() => {}).finally(() => quad.geometry.dispose());
        gl.setRenderTarget(before);
        dof.current = { pass, amount: 0 };
      });
    }
    const d = dof.current;
    if (d) {
      // Eases in with the framing; off with splats on stage (they don't write depth, so they'd blur).
      const on = !!xp.framing && !xp.splatsOn && !xp.orbiting;
      d.amount += ((on ? 1 : 0) - d.amount) * (1 - Math.exp(-3 * delta));
      d.pass.enabled = d.amount > 0.02;
      if (d.pass.enabled) {
        const cam = camera as THREE.PerspectiveCamera;
        const f = xp.framing;
        if (f) d.pass.uniforms.focus.value = Math.hypot(f.look[0] - cam.position.x, f.look[1] - cam.position.y, f.look[2] - cam.position.z);
        d.pass.uniforms.aperture.value = XP.dof.aperture * d.amount;
        d.pass.uniforms.maxblur.value = XP.dof.maxBlur;
        d.pass.uniforms.aspect.value = size.width / size.height;
        d.pass.uniforms.nearClip.value = cam.near;
        d.pass.uniforms.farClip.value = cam.far;
      }
    }
    composer.render(delta);
  }, 1);
  return null;
}
