'use client';

// Bloom (so the LED wall, fixtures, phones and beams glow) and a light vignette, with three.js's own passes.
// They are far smaller than a postprocessing library, which keeps /experience inside its JavaScript budget.
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/examples/jsm/shaders/VignetteShader.js';
import { XP } from '@/lib/experience';

export function Effects() {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const c = new EffectComposer(gl, target);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), XP.bloom.intensity, XP.bloom.radius, XP.bloom.threshold));
    const vignette = new ShaderPass(VignetteShader);
    vignette.uniforms.offset.value = XP.vignette.offset;
    vignette.uniforms.darkness.value = XP.vignette.darkness;
    c.addPass(vignette);
    c.addPass(new OutputPass());
    return c;
  }, [gl, scene, camera]);

  useEffect(() => {
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size]);
  useEffect(() => () => composer.dispose(), [composer]);

  // Priority 1: this pass takes over rendering from R3F.
  useFrame((_, delta) => composer.render(delta), 1);
  return null;
}
