/**
 * Shared, mutable flight state. Scroll (DOM) writes target `u`; Atmosphere advances
 * `uSmooth` once per frame so Atmosphere, Site, Drone, TelemetryMesh, CameraRig,
 * PostFX, and HUD always evaluate at the exact same synchronized position.
 */
import type { Object3D } from "three";

export const FLIGHT_UNITS = 10;

export const CHAPTERS = {
  hero: [0, 1],
  anatomy: [1, 4],
  descent: [4, 6],
  visual: [6, 7.4],
  thermal: [7.4, 8.7],
  survey: [8.7, 10],
} as const;

export type ChapterId = keyof typeof CHAPTERS;

export type StageMode = "flight" | "contact" | "hidden";

export const story = {
  /** target position along the flight from scroll, 0..FLIGHT_UNITS */
  u: 0,
  /** single synchronized damped flight coordinate consumed by all 3D + HUD loops */
  uSmooth: 0,
  /** smoothed flight coordinate velocity (units / sec) */
  uVel: 0,
  /** instantaneous Lenis velocity */
  scrollVel: 0,
  /** instantaneous Lenis scroll progress 0..1 across full document */
  pageProgress: 0,
  /** which scene the stage should compose */
  mode: "flight" as StageMode,
  /** 0..1 progress through the contact section */
  contact: 0,
  /** normalized pointer, -1..1 */
  pointer: { x: 0, y: 0 },
  /** user drag rotation of the aircraft (radians) */
  dragYaw: 0,
  dragPitch: 0,
  dragging: false,
  /** interactive hold-to-ping LiDAR sonar state */
  pingHolding: false,
  /** expanding ping progress (0..1) and smoothed intensity (0..1) */
  pingProgress: 0,
  pingStrength: 0,
  /** hovered/focused aircraft anchor key */
  focusAnchor: null as string | null,
  reducedMotion: false,
  /** lowered automatically if PerformanceMonitor detects GPU pressure */
  lowPower: false,
  /** true once the boot sequence has finished */
  launched: false,
  /** true once stage initializes uSmooth */
  initialized: false,
  /** live telemetry, written by the scene, read by the HUD */
  telemetry: { alt: 0, hdg: 0, spd: 0, pitch: 0, roll: 0, layer: 0 },
  /** 3D anchors registered by the models, projected by the camera rig */
  anchors: new Map<string, Object3D>(),
};

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
export const range = (u: number, a: number, b: number) => clamp((u - a) / (b - a));
export const window1 = (u: number, a: number, b: number, f = 0.25) =>
  Math.min(range(u, a - f, a), 1 - range(u, b, b + f));

export function chapterAt(u: number): ChapterId {
  let current: ChapterId = "hero";
  for (const [id, [a]] of Object.entries(CHAPTERS) as [ChapterId, readonly [number, number]][]) {
    if (u >= a - 0.001) current = id;
  }
  return current;
}

export type CalloutReg = {
  el: HTMLElement;
  anchor: string;
  from: number;
  to: number;
  mode?: StageMode;
};
export const callouts = new Set<CalloutReg>();

export type FadeReg = { el: HTMLElement; from: number; to: number; edge: number };
export const fades = new Set<FadeReg>();

export function setStageMode(m: StageMode) {
  if (story.mode === m) return;
  const prev = story.mode;
  story.mode = m;
  document.documentElement.dataset.stage = m;
  if (m === "flight" && prev !== "flight") {
    story.uSmooth = story.u;
    story.uVel = 0;
  }
  window.dispatchEvent(new Event("stage-mode"));
}
