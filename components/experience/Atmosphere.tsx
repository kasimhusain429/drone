"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Fog,
  HemisphereLight,
  Line,
  LineBasicMaterial,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  ShaderMaterial,
  Vector3,
} from "three";
import { flightAudio, updateFlightAudio } from "@/lib/flightAudio";
import { dayAt, dronePose, layersAt, makePose, POI, type Layers } from "./flightPath";
import { siteUniforms } from "./siteMaterial";
import { range, story, window1 } from "./story";

type Tod = {
  zenith: string;
  horizon: string;
  glow: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  sun: [number, number, number];
  sunColor: string;
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  env: number;
  exposure: number;
};

const DAWN: Tod = {
  zenith: "#0c1829",
  horizon: "#a38c80",
  glow: "#f6a56b",
  fog: "#8b807b",
  fogNear: 75,
  fogFar: 980,
  sun: [0.72, 0.06, -0.48],
  sunColor: "#ffad73",
  sunI: 1.75,
  hemiSky: "#3d5678",
  hemiGround: "#241f1c",
  hemiI: 0.44,
  env: 0.88,
  exposure: 1.0,
};
const DAY: Tod = {
  zenith: "#4d80b4",
  horizon: "#d6dcd6",
  glow: "#fff4dc",
  fog: "#cdd4d0",
  fogNear: 160,
  fogFar: 1250,
  sun: [0.5, 0.72, -0.3],
  sunColor: "#fff0da",
  sunI: 3.6,
  hemiSky: "#b9cde0",
  hemiGround: "#8a7258",
  hemiI: 0.62,
  env: 0.75,
  exposure: 0.94,
};
const DUSK: Tod = {
  zenith: "#0d1421",
  horizon: "#945f4e",
  glow: "#ff8c4e",
  fog: "#4a3f45",
  fogNear: 65,
  fogFar: 820,
  sun: [-0.85, 0.07, 0.25],
  sunColor: "#ff9c64",
  sunI: 2.2,
  hemiSky: "#3c4a5e",
  hemiGround: "#3a2f2a",
  hemiI: 0.62,
  env: 0.64,
  exposure: 1.0,
};

// Linear HDR sky shader (OutputPass handles ACESFilmic + LinearToSRGB)
const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const SKY_FRAG = /* glsl */ `
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uSunDir;
uniform float uThermal; uniform float uSurvey; uniform vec3 uPaper;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -1.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.6, h), 0.7));
  col = mix(col, uHorizon * 0.85, smoothstep(0.0, -0.2, h));
  float sun = max(dot(d, normalize(uSunDir)), 0.0);
  col += uGlow * (pow(sun, 6.0) * 0.38 + pow(sun, 64.0) * 0.9) * (1.0 - smoothstep(0.1, 0.5, h) * 0.6);
  col += uGlow * 0.14 * exp(-abs(h) * 9.0);
  vec3 thermal = mix(vec3(0.015, 0.004, 0.045), vec3(0.004, 0.001, 0.015), smoothstep(0.0, 0.5, h));
  col = mix(col, thermal, uThermal);
  col = mix(col, uPaper, uSurvey);
  gl_FragColor = vec4(col, 1.0);
}`;

const MOTE_VERT = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
attribute float aPhase;
attribute float aSize;
varying float vAlpha;
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.22 + aPhase) * 2.4;
  p.y += sin(uTime * 0.31 + aPhase * 1.7) * 1.1;
  p.z += cos(uTime * 0.19 + aPhase * 0.9) * 2.4;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dist = -mv.z;
  float fade = smoothstep(2.0, 9.0, dist) * (1.0 - smoothstep(140.0, 260.0, dist));
  vAlpha = uOpacity * fade * (0.35 + 0.35 * sin(uTime * 0.9 + aPhase * 3.0));
  gl_PointSize = clamp(aSize * (220.0 / max(dist, 1.0)), 1.0, 6.5);
  gl_Position = projectionMatrix * mv;
}`;

const MOTE_FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = dot(c, c);
  if (r > 0.25) discard;
  float soft = smoothstep(0.25, 0.02, r);
  gl_FragColor = vec4(uColor * 1.35, soft * vAlpha);
}`;

const c = (h: string) => new Color(h);
const tmp = {
  a: new Color(),
  b: new Color(),
  v: new Vector3(),
  layers: { center: new Vector3() } as Layers,
  pose: makePose(),
};
const fog = new Fog("#5d6a73", 40, 620);
const conv = (t: Tod) => ({
  ...t,
  cZenith: c(t.zenith),
  cHorizon: c(t.horizon),
  cGlow: c(t.glow),
  cFog: c(t.fog),
  cSun: c(t.sunColor),
  cHemiSky: c(t.hemiSky),
  cHemiGround: c(t.hemiGround),
  vSun: new Vector3(...t.sun).normalize(),
});
const pal = { dawn: conv(DAWN), day: conv(DAY), dusk: conv(DUSK) };
const lastSun = new Vector3();
let shadowAge = 0;
let pingCooldown = 0;

const sky = new ShaderMaterial({
  vertexShader: SKY_VERT,
  fragmentShader: SKY_FRAG,
  side: BackSide,
  depthWrite: false,
  fog: false,
  uniforms: {
    uZenith: { value: new Color() },
    uHorizon: { value: new Color() },
    uGlow: { value: new Color() },
    uSunDir: { value: new Vector3() },
    uThermal: { value: 0 },
    uSurvey: { value: 0 },
    uPaper: { value: new Color("#e7e9e4").multiplyScalar(1.36) },
  },
});

const motes = (() => {
  const count = 520;
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const size = new Float32Array(count);
  const rnd = (i: number) => {
    const s = Math.sin(i * 127.1 + 31.7) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i < count; i++) {
    if (i < 180) {
      pos[i * 3] = -105 + (rnd(i * 3) - 0.5) * 42;
      pos[i * 3 + 1] = 44 + rnd(i * 3 + 1) * 20;
      pos[i * 3 + 2] = 120 + (rnd(i * 3 + 2) - 0.5) * 42;
    } else {
      pos[i * 3] = (rnd(i * 3) - 0.45) * 240;
      pos[i * 3 + 1] = 6 + rnd(i * 3 + 1) * 76;
      pos[i * 3 + 2] = (rnd(i * 3 + 2) - 0.5) * 240;
    }
    phase[i] = rnd(i * 7 + 1) * Math.PI * 2;
    size[i] = 1.4 + rnd(i * 11 + 2) * 2.2;
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("aPhase", new BufferAttribute(phase, 1));
  geo.setAttribute("aSize", new BufferAttribute(size, 1));
  const mat = new ShaderMaterial({
    vertexShader: MOTE_VERT,
    fragmentShader: MOTE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.55 },
      uColor: { value: new Color("#ffdcb8") },
    },
  });
  return { geo, mat };
})();

const corridor = (() => {
  const pts: number[] = [];
  const steps = 90;
  for (let i = 0; i <= steps; i++) {
    const u = 4.05 + (i / steps) * (8.8 - 4.05);
    dronePose(u, tmp.pose, false);
    pts.push(tmp.pose.pos.x, tmp.pose.pos.y - 0.6, tmp.pose.pos.z);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
  const mat = new LineBasicMaterial({ color: "#c8f53a", transparent: true, opacity: 0, depthWrite: false });
  return { line: new Line(geo, mat), mat };
})();

const ringGeo = (() => {
  const g = new RingGeometry(4.2, 4.75, 48);
  g.rotateX(-Math.PI / 2);
  return g;
})();

const ringMats = {
  build: new MeshBasicMaterial({ color: "#c8f53a", transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }),
  solar: new MeshBasicMaterial({ color: "#ff9b3d", transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }),
  leak: new MeshBasicMaterial({ color: "#4de1ff", transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }),
};

export default function Atmosphere() {
  const sun = useRef<DirectionalLight>(null);
  const fill = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const beaconBuild = useRef<Mesh>(null);
  const beaconSolar = useRef<Mesh>(null);
  const beaconLeak = useRef<Mesh>(null);

  // Runs FIRST (priority -2): advances synchronized uSmooth, uVel, interactive ping, sky, lights, and uniforms
  useFrame((state, dt) => {
    const prevU = story.uSmooth;
    if (!story.initialized || story.reducedMotion || story.mode !== "flight") {
      story.uSmooth = story.u;
      story.uVel = 0;
    } else {
      const nextU = MathUtils.damp(story.uSmooth, story.u, 7.2, dt);
      const rawVel = (nextU - prevU) / Math.max(dt, 1e-3);
      story.uVel = MathUtils.damp(story.uVel, rawVel, 8.0, dt);
      story.uSmooth = nextU;
    }

    // Interactive Hold-to-Ping sonar state
    if (pingCooldown > 0) pingCooldown -= dt;
    if (story.pingHolding) {
      if (story.pingProgress <= 0.001 && pingCooldown <= 0) {
        flightAudio.playTick("ping");
        pingCooldown = 0.45;
      }
      story.pingProgress = (story.pingProgress + dt * 0.72) % 1;
      story.pingStrength = MathUtils.damp(story.pingStrength, 1, 9, dt);
    } else {
      if (story.pingProgress > 0 && story.pingProgress < 0.99) {
        story.pingProgress = Math.min(1, story.pingProgress + dt * 0.9);
      }
      story.pingStrength = MathUtils.damp(story.pingStrength, 0, 5, dt);
      if (story.pingStrength < 0.01) story.pingProgress = 0;
    }

    const uSmooth = story.uSmooth;
    const { scene, gl } = state;
    const t = state.clock.elapsedTime;
    scene.fog = fog;
    const contact = story.mode === "contact";
    const A = contact ? pal.dusk : pal.dawn;
    const B = contact ? pal.dusk : pal.day;
    const k = contact ? 0 : dayAt(uSmooth);
    const mixC = (out: Color, a: Color, b: Color) => out.copy(a).lerp(b, k);

    const L = layersAt(contact ? 0 : uSmooth, tmp.layers);
    const u = sky.uniforms;
    mixC(u.uZenith.value, A.cZenith, B.cZenith);
    mixC(u.uHorizon.value, A.cHorizon, B.cHorizon);
    mixC(u.uGlow.value, A.cGlow, B.cGlow);
    u.uSunDir.value.copy(A.vSun).lerp(B.vSun, k).normalize();
    u.uThermal.value = L.thermal * (1 - L.survey);
    u.uSurvey.value = L.survey;

    mixC(fog.color, A.cFog, B.cFog);
    // Keep linear values because OutputPass applies tone-mapping + sRGB gamma at end
    siteUniforms.uHorizon.value.copy(u.uHorizon.value);
    siteUniforms.uHaze.value.copy(fog.color);
    fog.color
      .lerp(tmp.a.set("#1a0d33"), L.thermal * (1 - L.survey))
      .lerp(tmp.b.set("#e7e9e4").multiplyScalar(1.36), L.survey);
    fog.near = MathUtils.lerp(A.fogNear, B.fogNear, k) + L.survey * 400;
    fog.far = MathUtils.lerp(A.fogFar, B.fogFar, k) + L.survey * 800;

    if (sun.current) {
      tmp.v.copy(A.vSun).lerp(B.vSun, k).normalize();
      sun.current.position.copy(tmp.v).multiplyScalar(320);
      sun.current.target.position.set(0, 0, -20);
      sun.current.target.updateMatrixWorld();
      mixC(sun.current.color, A.cSun, B.cSun);
      sun.current.intensity = MathUtils.lerp(A.sunI, B.sunI, k);
      siteUniforms.uSunDir.value.copy(tmp.v);
      gl.shadowMap.autoUpdate = false;
      shadowAge++;
      if (lastSun.distanceToSquared(tmp.v) > 4e-6 || shadowAge > 12) {
        gl.shadowMap.needsUpdate = true;
        lastSun.copy(tmp.v);
        shadowAge = 0;
      }
    }
    if (hemi.current) {
      mixC(hemi.current.color, A.cHemiSky, B.cHemiSky);
      mixC(hemi.current.groundColor, A.cHemiGround, B.cHemiGround);
      hemi.current.intensity = MathUtils.lerp(A.hemiI, B.hemiI, k);
    }
    if (fill.current) {
      const cam = state.camera;
      fill.current.position.copy(cam.position).add(tmp.v.set(-2, 3, 0).applyQuaternion(cam.quaternion));
      fill.current.target.position.copy(cam.position).add(tmp.v.set(0, 0, -6).applyQuaternion(cam.quaternion));
      fill.current.target.updateMatrixWorld();
      const close = contact ? 1 : 1 - range(uSmooth, 4.2, 5.1);
      fill.current.intensity = 1.75 * close;
      fill.current.visible = close > 0.01;
    }
    scene.environmentIntensity = MathUtils.lerp(A.env, B.env, k);
    gl.toneMappingExposure = MathUtils.lerp(A.exposure, B.exposure, k);

    dronePose(uSmooth, tmp.pose, contact);
    siteUniforms.uDroneXZ.value.set(tmp.pose.pos.x, tmp.pose.pos.z);
    siteUniforms.uPingRadius.value = story.pingProgress * 320;
    siteUniforms.uPingStrength.value = story.pingStrength * (1 - L.survey * 0.65);

    siteUniforms.uCenter.value.set(L.center.x, L.center.z);
    siteUniforms.uR1.value = L.r1;
    siteUniforms.uR2.value = L.r2;
    siteUniforms.uRing1.value = L.r1 > 0 && L.r1 < 750 ? 1 - range(L.r1, 450, 750) : 0;
    siteUniforms.uRing2.value = L.r2 > 0 && L.r2 < 850 ? 1 - range(L.r2, 540, 850) : 0;
    story.telemetry.layer = L.survey > 0.5 ? 2 : L.thermal > 0.5 ? 1 : 0;

    motes.mat.uniforms.uTime.value = t;
    motes.mat.uniforms.uOpacity.value = story.reducedMotion ? 0 : (1 - L.survey) * (contact ? 0.45 : 0.65);
    motes.mat.uniforms.uColor.value.copy(u.uGlow.value).lerp(tmp.a.set("#f2683a"), L.thermal * 0.5);

    corridor.mat.opacity = contact ? 0 : window1(uSmooth, 4.35, 5.75, 0.35) * 0.42;

    const pulse = 1 + 0.14 * Math.sin(t * 2.4);
    const pulseA = 0.45 + 0.3 * Math.sin(t * 2.4);
    if (beaconBuild.current) {
      beaconBuild.current.position.set(POI.building.x, POI.building.y + 0.6, POI.building.z);
      beaconBuild.current.scale.setScalar(pulse * 1.4);
      ringMats.build.opacity = contact ? 0 : window1(uSmooth, 5.2, 7.25, 0.3) * pulseA * 0.65;
    }
    if (beaconSolar.current) {
      beaconSolar.current.position.set(POI.hotPanel.x, POI.hotPanel.y + 0.4, POI.hotPanel.z);
      beaconSolar.current.scale.setScalar(pulse * 0.9);
      ringMats.solar.opacity = contact ? 0 : window1(uSmooth, 7.75, 8.4, 0.2) * pulseA * 0.75;
    }
    if (beaconLeak.current) {
      beaconLeak.current.position.set(POI.leak.x, POI.leak.y + 0.4, POI.leak.z);
      beaconLeak.current.scale.setScalar(pulse * 1.0);
      ringMats.leak.opacity = contact ? 0 : window1(uSmooth, 8.45, 8.95, 0.2) * pulseA * 0.7;
    }

    updateFlightAudio(story.telemetry.spd, story.launched, story.mode !== "hidden");
  }, -2);

  const mobile = typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;

  return (
    <>
      <mesh material={sky} frustumCulled={false} renderOrder={-1}>
        <sphereGeometry args={[2000, 32, 16]} />
      </mesh>
      <points geometry={motes.geo} material={motes.mat} frustumCulled={false} />
      <primitive object={corridor.line} />
      <mesh ref={beaconBuild} geometry={ringGeo} material={ringMats.build} />
      <mesh ref={beaconSolar} geometry={ringGeo} material={ringMats.solar} />
      <mesh ref={beaconLeak} geometry={ringGeo} material={ringMats.leak} />

      <hemisphereLight ref={hemi} />
      <directionalLight ref={fill} color="#dce6f0" intensity={1.75} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={mobile ? [1024, 1024] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.6}
        shadow-camera-left={-170}
        shadow-camera-right={170}
        shadow-camera-top={170}
        shadow-camera-bottom={-170}
        shadow-camera-near={10}
        shadow-camera-far={800}
      />
      <Environment resolution={256} frames={1}>
        <mesh scale={100}>
          <sphereGeometry args={[1, 32, 16]} />
          <meshBasicMaterial color="#3a4652" side={BackSide} />
        </mesh>
        <Lightformer form="rect" intensity={2.6} color="#dfe8f2" position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[14, 14, 1]} />
        <Lightformer form="rect" intensity={4.0} color="#ffd2a6" position={[8, 1.4, -3]} rotation-y={-Math.PI / 2} scale={[10, 1.4, 1]} />
        <Lightformer form="rect" intensity={2.4} color="#b9d4e0" position={[-8, 1.8, 4]} rotation-y={Math.PI / 2} scale={[9, 2.8, 1]} />
        <Lightformer form="ring" intensity={1.6} color="#ffffff" position={[0, 2, 9]} scale={3} />
        <mesh position={[0, -3, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[60, 60]} />
          <meshBasicMaterial color="#3a3029" />
        </mesh>
      </Environment>
    </>
  );
}
