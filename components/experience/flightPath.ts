/**
 * Continuous C1 Hermite flight choreography. World space is the site GLB (Y-up,
 * metres; -Z is north). The drone's local axes: +X nose, +Y up, +Z right wing.
 *
 * Every position, tangent, yaw, pitch, roll, and camera key is evaluated at the
 * same synchronized `uSmooth` so the drone and camera never drift apart, clip,
 * or disappear mid-scroll.
 */
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { clamp, range, smooth } from "./story";

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Points of interest (fallbacks; replaced by GLB anchors at load) */
export const POI = {
  building: V(-32, 12, -12),
  hotPanel: V(77.6, 10.2, 4.2),
  leak: V(63.8, 5.4, -95),
  mapCenter: V(24, 0, -40),
};

const yawTo = (from: Vector3, to: Vector3) => Math.atan2(-(to.z - from.z), to.x - from.x);

export const HOVER = V(-105, 52, 120);
export const HERO_YAW = -2.07;

type Knot = { u: number; pos: Vector3 };

// Continuous aerial mission knots from hover takeoff (4.05) to nadir survey (10.5)
export const FLIGHT_KNOTS: Knot[] = [
  { u: 4.05, pos: HOVER.clone() },
  { u: 4.95, pos: V(-56, 55, 84) },
  { u: 5.80, pos: V(-4, 50, 50) },
  { u: 6.65, pos: V(-14, 50, 49) },
  { u: 7.35, pos: V(-22, 50, 44) },
  { u: 7.90, pos: V(56, 35, 34) },
  { u: 8.25, pos: V(54, 33, 14) },
  { u: 8.65, pos: V(48, 29, -60) },
  { u: 9.05, pos: V(38, 54, -46) },
  { u: 9.75, pos: V(24, 230, -8) },
  { u: 10.50, pos: V(24, 244, -12) },
];

// Precompute weighted Catmull-Rom / Bessel Hermite tangents for C1 velocity continuity
const TANGENTS: Vector3[] = (() => {
  const n = FLIGHT_KNOTS.length;
  const out: Vector3[] = Array.from({ length: n }, () => new Vector3());
  const v0 = new Vector3();
  const v1 = new Vector3();
  for (let i = 1; i < n - 1; i++) {
    const du0 = FLIGHT_KNOTS[i].u - FLIGHT_KNOTS[i - 1].u;
    const du1 = FLIGHT_KNOTS[i + 1].u - FLIGHT_KNOTS[i].u;
    v0.subVectors(FLIGHT_KNOTS[i].pos, FLIGHT_KNOTS[i - 1].pos).divideScalar(du0);
    v1.subVectors(FLIGHT_KNOTS[i + 1].pos, FLIGHT_KNOTS[i].pos).divideScalar(du1);
    out[i].copy(v0).multiplyScalar(du1).addScaledVector(v1, du0).divideScalar(du0 + du1);
  }
  return out;
})();

function evalSpline(u: number, posOut: Vector3, velOut: Vector3, accOut: Vector3) {
  const first = FLIGHT_KNOTS[0];
  const last = FLIGHT_KNOTS[FLIGHT_KNOTS.length - 1];
  if (u <= first.u) {
    posOut.copy(first.pos);
    velOut.set(0, 0, 0);
    accOut.set(0, 0, 0);
    return;
  }
  if (u >= last.u) {
    posOut.copy(last.pos);
    velOut.set(0, 0, 0);
    accOut.set(0, 0, 0);
    return;
  }

  let i = 0;
  while (i < FLIGHT_KNOTS.length - 2 && u > FLIGHT_KNOTS[i + 1].u) i++;
  const a = FLIGHT_KNOTS[i];
  const b = FLIGHT_KNOTS[i + 1];
  const ta = TANGENTS[i];
  const tb = TANGENTS[i + 1];
  const h = b.u - a.u;
  const t = clamp((u - a.u) / h);
  const t2 = t * t;
  const t3 = t2 * t;

  // Cubic Hermite position
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = (t3 - 2 * t2 + t) * h;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = (t3 - t2) * h;

  posOut
    .copy(a.pos)
    .multiplyScalar(h00)
    .addScaledVector(ta, h10)
    .addScaledVector(b.pos, h01)
    .addScaledVector(tb, h11);

  // First derivative dP/du
  const dh00 = (6 * (t2 - t)) / h;
  const dh10 = 3 * t2 - 4 * t + 1;
  const dh01 = (6 * (t - t2)) / h;
  const dh11 = 3 * t2 - 2 * t;

  velOut
    .copy(a.pos)
    .multiplyScalar(dh00)
    .addScaledVector(ta, dh10)
    .addScaledVector(b.pos, dh01)
    .addScaledVector(tb, dh11);

  // Second derivative d2P/du2
  const d2h00 = (12 * t - 6) / (h * h);
  const d2h10 = (6 * t - 4) / h;
  const d2h01 = (6 - 12 * t) / (h * h);
  const d2h11 = (6 * t - 2) / h;

  accOut
    .copy(a.pos)
    .multiplyScalar(d2h00)
    .addScaledVector(ta, d2h10)
    .addScaledVector(b.pos, d2h01)
    .addScaledVector(tb, d2h11);
}

/** Continuous gaze target over the inspection basin (no corner jumps). */
const _look = new Vector3();
export function lookTargetAt(u: number, out = new Vector3()): Vector3 {
  if (u <= 7.25) return out.copy(POI.building);
  if (u <= 7.85) return out.lerpVectors(POI.building, POI.hotPanel, smooth(range(u, 7.25, 7.85)));
  if (u <= 8.15) return out.copy(POI.hotPanel);
  if (u <= 8.65) return out.lerpVectors(POI.hotPanel, POI.leak, smooth(range(u, 8.15, 8.65)));
  if (u <= 8.95) return out.copy(POI.leak);
  return out.lerpVectors(POI.leak, POI.mapCenter, smooth(range(u, 8.95, 9.65)));
}

function shortestAngle(a: number, b: number, t: number) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/** matrix: full attitude (for the airframe); frame: yaw-only (camera operators don't pitch with the aircraft) */
export type DronePose = {
  pos: Vector3;
  vel: Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  matrix: Matrix4;
  frame: Matrix4;
};

const _q = new Quaternion();
const _e = new Euler(0, 0, 0, "YXZ");
const _one = V(1, 1, 1);
const _up = V(0, 1, 0);
const _acc = new Vector3();
const _fwd = new Vector3();
const _right = new Vector3();

export function makePose(): DronePose {
  return {
    pos: new Vector3(),
    vel: new Vector3(),
    yaw: 0,
    pitch: 0,
    roll: 0,
    matrix: new Matrix4(),
    frame: new Matrix4(),
  };
}

/** Contact (dusk) hover position */
export const CONTACT_HOVER = V(-105, 50, 120);
export const CONTACT_YAW = 2.35;

export function dronePose(u: number, out: DronePose, contact = false): DronePose {
  if (contact) {
    out.pos.copy(CONTACT_HOVER);
    out.vel.set(0, 0, 0);
    out.yaw = CONTACT_YAW;
    out.pitch = 0;
    out.roll = 0;
  } else {
    evalSpline(u, out.pos, out.vel, _acc);
    lookTargetAt(u, _look);
    const targetYaw = yawTo(out.pos, _look);
    if (u <= 4.05) {
      out.yaw = HERO_YAW;
    } else if (u < 5.4) {
      out.yaw = shortestAngle(HERO_YAW, targetYaw, smooth(range(u, 4.05, 5.4)));
    } else {
      out.yaw = targetYaw;
    }

    // Smooth aerodynamic pitch and banking from continuous velocity & lateral acceleration
    _fwd.set(Math.cos(out.yaw), 0, -Math.sin(out.yaw));
    _right.set(Math.sin(out.yaw), 0, Math.cos(out.yaw));
    const fwdSpeed = out.vel.dot(_fwd);
    const fwdAccel = _acc.dot(_fwd);
    const latAccel = _acc.dot(_right);

    // Nose-down proportional to forward cruise + subtle flare on deceleration
    out.pitch = MathUtils.clamp(-fwdSpeed * 0.0038 - fwdAccel * 0.0012, -0.24, 0.14);
    out.roll = MathUtils.clamp(-latAccel * 0.0022, -0.22, 0.22);
  }

  _e.set(out.roll, out.yaw, out.pitch, "YXZ");
  _q.setFromEuler(_e);
  out.matrix.compose(out.pos, _q, _one);
  _q.setFromAxisAngle(_up, out.yaw);
  out.frame.compose(out.pos, _q, _one);
  return out;
}

/* ------------------------------------------------------------------ camera keys */
type Space = "local" | "world" | "pov";
type CamKey = {
  u: number;
  pos: Vector3 | (() => Vector3);
  posSpace: Space;
  target: Vector3 | (() => Vector3);
  targetSpace: "local" | "world";
  fov: number;
  /** subject framing on desktop / mobile, fraction of viewport */
  frame: [number, number];
  frameMobile: [number, number];
};

const L = (
  u: number,
  pos: Vector3,
  target: Vector3,
  fov = 30,
  frame: [number, number] = [0.16, 0],
  frameMobile: [number, number] = [0, -0.15],
): CamKey => ({
  u,
  pos,
  posSpace: "local",
  target,
  targetSpace: "local",
  fov,
  frame,
  frameMobile,
});

// All aircraft close-up keys stay on a safe spherical radius (>= 1.28m) and sweep
// smoothly along the starboard quarter into the gimbal lens so the airframe never clips.
export const CAMERA_KEYS: CamKey[] = [
  L(0.0, V(1.85, -0.1, 1.98), V(0.02, -0.02, 0), 30, [0.2, 0.03], [0, -0.17]),
  L(1.0, V(1.92, 0.22, 1.42), V(0, -0.02, 0), 30, [0.2, 0], [0, -0.17]),
  // gimbal: close under the nose (radius 1.28m)
  L(1.55, V(1.2, -0.1, 0.42), V(0.16, -0.09, 0.01), 26, [0.16, 0.02], [0, -0.16]),
  L(1.98, V(1.2, -0.1, 0.42), V(0.16, -0.09, 0.01), 26, [0.16, 0.02], [0, -0.16]),
  // propulsion: above the front-left motor
  L(2.35, V(1.08, 0.8, -1.22), V(0.2, 0.04, -0.15), 30, [0.2, 0], [0, -0.16]),
  L(2.70, V(1.08, 0.8, -1.22), V(0.2, 0.04, -0.15), 30, [0.2, 0], [0, -0.16]),
  // positioning: high over the top deck (positive Y keeps orbit cleanly above fuselage)
  L(3.05, V(-0.55, 1.5, 1.12), V(-0.02, 0.0, 0), 30, [0.2, 0], [0, -0.17]),
  L(3.38, V(-0.55, 1.5, 1.12), V(-0.02, 0.0, 0), 30, [0.2, 0], [0, -0.17]),
  // full profile, credentials
  L(3.75, V(0.05, 0.18, 2.65), V(0, -0.04, 0), 30, [0.2, 0], [0, -0.17]),
  L(4.05, V(0.05, 0.18, 2.65), V(0, -0.04, 0), 30, [0.2, 0], [0, -0.17]),
  // descent chase: stay behind-and-above the aircraft looking forward along its nose
  // so the drone remains cleanly framed all the way into the belly gimbal entry
  L(4.65, V(-3.3, 1.15, 2.05), V(0.8, -0.15, 0), 35, [0.1, 0.04], [0, 0]),
  L(5.25, V(-5.6, 1.75, 1.1), V(2.4, -0.45, 0), 40, [0.04, 0.02], [0, 0]),
  {
    u: 5.65,
    pos: V(-2.2, 1.05, 0.28),
    posSpace: "local",
    target: () => lookTargetAt(5.65),
    targetSpace: "world",
    fov: 43,
    frame: [0.02, 0.01],
    frameMobile: [0, 0],
  },
  {
    u: 5.88,
    pos: V(-0.78, 0.34, 0.1),
    posSpace: "local",
    target: () => lookTargetAt(5.88),
    targetSpace: "world",
    fov: 45,
    frame: [0, 0],
    frameMobile: [0, 0],
  },
  // into the gimbal: from here we see what the aircraft sees
  { u: 6.0, pos: V(0, 0, 0), posSpace: "pov", target: () => lookTargetAt(6.0), targetSpace: "world", fov: 46, frame: [0, 0], frameMobile: [0, 0] },
  { u: 7.35, pos: V(0, 0, 0), posSpace: "pov", target: () => lookTargetAt(7.35), targetSpace: "world", fov: 42, frame: [0, 0], frameMobile: [0, 0] },
  { u: 7.9, pos: V(0, 0, 0), posSpace: "pov", target: () => lookTargetAt(7.9), targetSpace: "world", fov: 34, frame: [0, 0], frameMobile: [0, 0] },
  { u: 8.25, pos: V(0, 0, 0), posSpace: "pov", target: () => lookTargetAt(8.25), targetSpace: "world", fov: 31, frame: [0, 0], frameMobile: [0, 0] },
  { u: 8.65, pos: V(0, 0, 0), posSpace: "pov", target: () => lookTargetAt(8.65), targetSpace: "world", fov: 34, frame: [0, 0], frameMobile: [0, 0] },
  { u: 9.05, pos: V(0, 0, 0), posSpace: "pov", target: () => lookTargetAt(9.05), targetSpace: "world", fov: 36, frame: [0, 0], frameMobile: [0, 0] },
  { u: 9.75, pos: V(0, 0, 0), posSpace: "pov", target: () => lookTargetAt(9.75), targetSpace: "world", fov: 40, frame: [0, 0], frameMobile: [0, 0] },
  { u: 10.5, pos: V(0, 0, 0), posSpace: "pov", target: () => lookTargetAt(10.5), targetSpace: "world", fov: 40, frame: [0, 0], frameMobile: [0, 0] },
];

export const CONTACT_KEY: CamKey = L(0, V(1.65, 0.08, -1.8), V(0, -0.03, 0), 30, [0.24, 0.02], [0, -0.28]);

const POV_OFFSET = V(0.26, -0.14, 0);
const _a = new Vector3();
const _b = new Vector3();
const _ta = new Vector3();
const _tb = new Vector3();
const _c = new Vector3();
const _bn = new Vector3();
const _qa = new Quaternion();
const _qs = new Quaternion();

const val = (v: Vector3 | (() => Vector3)) => (typeof v === "function" ? v() : v);

function keyPos(k: CamKey, pose: DronePose, mobileScale: number, out: Vector3) {
  const p = val(k.pos);
  if (k.posSpace === "world") return out.copy(p);
  if (k.posSpace === "pov") return out.copy(POV_OFFSET).applyMatrix4(pose.frame);
  return out.copy(p).multiplyScalar(mobileScale).applyMatrix4(pose.frame);
}

function keyTarget(k: CamKey, pose: DronePose, out: Vector3) {
  const t = val(k.target);
  if (k.targetSpace === "world") return out.copy(t);
  return out.copy(t).applyMatrix4(pose.frame);
}

export type CamResult = {
  pos: Vector3;
  target: Vector3;
  fov: number;
  frame: [number, number];
  /** 0 = third person, 1 = in the gimbal */
  pov: number;
};

export function cameraAt(u: number, pose: DronePose, mobile: boolean, aspect: number, out: CamResult, contact = false) {
  const mobileScale = aspect < 1 ? MathUtils.lerp(1, 1.85, clamp((1 - aspect) / 0.55)) : 1;
  if (contact) {
    keyPos(CONTACT_KEY, pose, mobileScale, out.pos);
    keyTarget(CONTACT_KEY, pose, out.target);
    out.fov = CONTACT_KEY.fov;
    out.frame = mobile ? CONTACT_KEY.frameMobile : CONTACT_KEY.frame;
    out.pov = 0;
    return out;
  }

  const keys = CAMERA_KEYS;
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1].u) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const t = smooth(range(u, a.u, b.u));

  keyPos(a, pose, mobileScale, _a);
  keyPos(b, pose, mobileScale, _b);
  if (a.posSpace === "local" && b.posSpace === "local") {
    // Orbit around the aircraft instead of cutting through it
    _a.sub(pose.pos);
    _b.sub(pose.pos);
    const ra = _a.length();
    const rb = _b.length();
    _c.copy(_a).normalize();
    _bn.copy(_b).normalize();
    _qa.setFromUnitVectors(_c, _bn);
    _qs.identity().slerp(_qa, t);
    out.pos.copy(_c).applyQuaternion(_qs).multiplyScalar(MathUtils.lerp(ra, rb, t)).add(pose.pos);
  } else {
    out.pos.lerpVectors(_a, _b, t);
  }

  keyTarget(a, pose, _ta);
  keyTarget(b, pose, _tb);
  out.target.lerpVectors(_ta, _tb, t);
  out.fov = MathUtils.lerp(a.fov, b.fov, t);
  const fa = mobile ? a.frameMobile : a.frame;
  const fb = mobile ? b.frameMobile : b.frame;
  out.frame = [MathUtils.lerp(fa[0], fb[0], t), MathUtils.lerp(fa[1], fb[1], t)];
  const povA = a.posSpace === "pov" ? 1 : 0;
  const povB = b.posSpace === "pov" ? 1 : 0;
  out.pov = MathUtils.lerp(povA, povB, t);
  return out;
}

/* ------------------------------------------------------------------ atmosphere & layers */
/** 0 = pre-dawn, 1 = full day */
export const dayAt = (u: number) => smooth(range(u, 3.4, 6.1));

export type Layers = { thermal: number; survey: number; r1: number; r2: number; center: Vector3 };
export function layersAt(u: number, out: Layers): Layers {
  const t = range(u, 7.45, 8.05);
  const s = range(u, 8.75, 9.45);
  out.r1 = t <= 0 ? 0 : Math.pow(t, 2.2) * 900;
  out.r2 = s <= 0 ? 0 : Math.pow(s, 2.2) * 1100;
  out.thermal = smooth(range(u, 7.6, 8.05));
  out.survey = smooth(range(u, 8.9, 9.45));
  out.center.copy(u < 8.7 ? POI.hotPanel : POI.mapCenter);
  return out;
}
