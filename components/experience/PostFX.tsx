"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { HalfFloatType, MathUtils, Vector2, Vector3, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { layersAt } from "./flightPath";
import { range, story } from "./story";

const CinemaLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAberration: { value: 0.0005 },
    uVignette: { value: 0.24 },
    uGrain: { value: 0.022 },
    uPulse: { value: 0 },
    uPulseStrength: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAberration;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uPulse;
    uniform float uPulseStrength;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r = length(centered);
      vec2 dir = r > 0.0001 ? centered / r : vec2(0.0);

      float wave = exp(-pow((r - uPulse * 0.85) / 0.045, 2.0)) * uPulseStrength;
      vec2 uvShift = vUv - dir * wave * 0.016;

      float ab = uAberration * (0.4 + r * 2.2) + wave * 0.0045;
      float red = texture2D(tDiffuse, uvShift + dir * ab).r;
      float green = texture2D(tDiffuse, uvShift).g;
      float blue = texture2D(tDiffuse, uvShift - dir * ab).b;
      vec3 col = vec3(red, green, blue);

      col += vec3(0.784, 0.961, 0.227) * wave * 0.10;

      float vig = smoothstep(0.32, 0.92, r);
      col *= 1.0 - vig * uVignette;

      float n = (hash12(vUv * 820.0 + fract(uTime * 17.3)) - 0.5) * uGrain;
      col += n;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

const tmpLayers = { thermal: 0, survey: 0, r1: 0, r2: 0, center: new Vector3() };

type Pipeline = {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  cinemaPass: ShaderPass;
  rt: WebGLRenderTarget;
};

/**
 * HDR HalfFloat MSAA EffectComposer with selective UnrealBloom + OutputPass +
 * optical chromatic aberration & hold-to-ping shockwave ShaderPass.
 * Runs at priority 1 so it owns composer.render() per R3F convention.
 */
export default function PostFX() {
  const { gl, scene, camera, size } = useThree();
  const pipeRef = useRef<Pipeline | null>(null);

  useEffect(() => {
    const isWebGL2 = gl.capabilities.isWebGL2;
    const rt = new WebGLRenderTarget(Math.max(1, size.width), Math.max(1, size.height), {
      type: HalfFloatType,
      samples: isWebGL2 ? 4 : 0,
    });
    const composer = new EffectComposer(gl, rt);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new Vector2(size.width, size.height), 0.24, 0.38, 1.18);
    const outputPass = new OutputPass();
    const cinemaPass = new ShaderPass(CinemaLensShader);

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    composer.addPass(cinemaPass);

    pipeRef.current = { composer, bloomPass, cinemaPass, rt };
    return () => {
      pipeRef.current = null;
      composer.dispose();
      rt.dispose();
    };
  }, [gl, scene, camera]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const pipe = pipeRef.current;
    if (!pipe) return;
    const pr = Math.min(window.devicePixelRatio || 1, 1.75);
    pipe.composer.setPixelRatio(pr);
    pipe.composer.setSize(size.width, size.height);
    pipe.bloomPass.resolution.set(size.width, size.height);
  }, [size.width, size.height]);

  useFrame((state, dt) => {
    const pipe = pipeRef.current;
    if (!pipe) return;
    const u = story.uSmooth;
    const L = layersAt(story.mode === "contact" ? 0 : u, tmpLayers);

    const bloomWeight = story.lowPower || story.reducedMotion ? 0 : 1 - L.survey * 0.95;
    pipe.bloomPass.enabled = bloomWeight > 0.05;
    pipe.bloomPass.strength = 0.24 * bloomWeight;

    const irisPulse = story.mode === "flight" ? 1 - Math.abs(range(u, 5.76, 6.08) * 2 - 1) : 0;
    const targetAb = story.reducedMotion
      ? 0
      : 0.00035 + Math.min(0.0018, Math.abs(story.uVel) * 0.0006) + irisPulse * 0.0024;

    const cu = pipe.cinemaPass.uniforms;
    cu.uTime.value = state.clock.elapsedTime;
    cu.uAberration.value = MathUtils.damp(cu.uAberration.value, targetAb, 8, dt);
    cu.uVignette.value = (1 - L.survey) * 0.24;
    cu.uGrain.value = story.reducedMotion ? 0 : (1 - L.survey * 0.85) * 0.022;
    cu.uPulse.value = story.pingProgress;
    cu.uPulseStrength.value = story.pingStrength;

    pipe.composer.render(dt);
  }, 1);

  return null;
}
