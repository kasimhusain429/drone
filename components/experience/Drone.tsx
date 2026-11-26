"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Object3D,
} from "three";
import { dronePose, lookTargetAt, makePose } from "./flightPath";
import { range, story } from "./story";

const PROPS = ["Prop_FL", "Prop_FR", "Prop_RL", "Prop_RR"] as const;
const SPIN_DIR: Record<string, number> = { Prop_FL: 1, Prop_RR: 1, Prop_FR: -1, Prop_RL: -1 };

function blurTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  grd.addColorStop(0, "rgba(18,20,22,0)");
  grd.addColorStop(0.16, "rgba(18,20,22,0.42)");
  grd.addColorStop(0.7, "rgba(18,20,22,0.22)");
  grd.addColorStop(0.9, "rgba(18,20,22,0.12)");
  grd.addColorStop(1, "rgba(18,20,22,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

function haloTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.18, "rgba(255,255,255,0.65)");
  grd.addColorStop(0.5, "rgba(255,255,255,0.14)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

const pose = makePose();
const target = new Vector3();
const localTmp = new Vector3();
const setEmissive = (mats: MeshStandardMaterial[], v: number) => {
  for (const m of mats) m.emissiveIntensity = v;
};
const setHalos = (sprites: Sprite[], opacity: number, scale: number) => {
  for (const sp of sprites) {
    (sp.material as SpriteMaterial).opacity = opacity;
    sp.scale.setScalar(scale);
  }
};

export default function Drone({ contact = false }: { contact?: boolean }) {
  const { scene } = useGLTF("/models/drone.glb");
  const group = useRef<Group>(null);
  const parts = useRef<{
    props: Object3D[];
    blades: Object3D[];
    discs: Mesh[];
    yaw: Object3D | null;
    pitch: Object3D | null;
    ledFront: MeshStandardMaterial[];
    ledRear: MeshStandardMaterial[];
    frontHalos: Sprite[];
    rearHalos: Sprite[];
  }>({ props: [], blades: [], discs: [], yaw: null, pitch: null, ledFront: [], ledRear: [], frontHalos: [], rearHalos: [] });
  const spin = useRef(0);

  const model = useMemo(() => {
    const m = scene.clone(true);
    m.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        // Hero aircraft never frustum-culls mid-orbit
        mesh.frustumCulled = false;
        const c = (mesh.material as MeshStandardMaterial).clone();
        c.envMapIntensity = /Lens|Sensor|Glass/.test(c.name) ? 3.4 : 2.3;
        mesh.material = c;
      }
    });
    return m;
  }, [scene]);

  useLayoutEffect(() => {
    const p = parts.current;
    const tex = blurTexture();
    const hTex = haloTexture();
    const discGeo = new CircleGeometry(0.205, 48);
    discGeo.rotateX(-Math.PI / 2);
    p.props = PROPS.map((n) => model.getObjectByName(n)!).filter(Boolean);
    p.blades = p.props.map((pr) => pr.children[0]);
    p.discs = p.props.map((pr) => {
      const disc = new Mesh(
        discGeo,
        new MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }),
      );
      disc.position.y = 0.002;
      disc.renderOrder = 2;
      disc.frustumCulled = false;
      pr.add(disc);
      return disc;
    });

    // Optical additive strobe halos on front/rear motor pods
    const frontColor = new Color("#a6ff4d");
    const rearColor = new Color("#ff3b2f");
    p.frontHalos = [];
    p.rearHalos = [];
    for (const pr of p.props) {
      const isFront = pr.name === "Prop_FL" || pr.name === "Prop_FR";
      const sp = new Sprite(
        new SpriteMaterial({
          map: hTex,
          color: isFront ? frontColor : rearColor,
          transparent: true,
          opacity: 0,
          blending: AdditiveBlending,
          depthWrite: false,
        }),
      );
      sp.position.set(isFront ? 0.014 : -0.014, -0.086, 0);
      sp.scale.setScalar(0.26);
      sp.frustumCulled = false;
      pr.add(sp);
      if (isFront) p.frontHalos.push(sp);
      else p.rearHalos.push(sp);
    }

    p.yaw = model.getObjectByName("Gimbal_Yaw") ?? null;
    p.pitch = model.getObjectByName("Gimbal_Pitch") ?? null;
    p.ledFront = [];
    p.ledRear = [];
    model.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as MeshStandardMaterial;
      if (mat.name === "LED_Green") p.ledFront.push(mat);
      if (mat.name === "LED_Red") p.ledRear.push(mat);
    });
    model.traverse((o) => {
      if (o.name.startsWith("Anchor_")) story.anchors.set(`Drone:${o.name}`, o);
    });
    return () => {
      for (const k of [...story.anchors.keys()]) if (k.startsWith("Drone:")) story.anchors.delete(k);
      for (const d of p.discs) (d.material as MeshBasicMaterial).dispose();
      for (const s of [...p.frontHalos, ...p.rearHalos]) (s.material as SpriteMaterial).dispose();
      discGeo.dispose();
      tex.dispose();
      hTex.dispose();
    };
  }, [model]);

  // Runs at priority -1 (after Atmosphere's uSmooth update at -2, before CameraRig at 0)
  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    const u = story.uSmooth;
    const p = parts.current;
    const isContact = contact || story.mode === "contact";

    dronePose(u, pose, isContact);

    // Subtle multi-harmonic hover stabilization
    const calm = story.reducedMotion ? 0.25 : 1;
    const cruiseBlend = isContact ? 1 : 1 - Math.min(1, Math.abs(story.uVel) * 0.45);
    const bob = (Math.sin(t * 1.45) * 0.015 + Math.sin(t * 0.52) * 0.009) * calm * (0.4 + 0.6 * cruiseBlend);
    g.position.copy(pose.pos);
    g.position.y += bob;

    // Smoothly spring drag inspection angles back after release
    if (!story.dragging) {
      const decay = Math.exp(-dt * 2.8);
      story.dragYaw *= decay;
      story.dragPitch *= decay;
    }

    const focusTilt = story.focusAnchor === "Drone:Anchor_Prop" ? 0.05 : 0;
    g.rotation.set(
      pose.roll + Math.sin(t * 0.92) * 0.01 * calm + story.dragPitch,
      pose.yaw + story.dragYaw,
      pose.pitch + Math.sin(t * 0.71 + 1.0) * 0.008 * calm + focusTilt,
      "YXZ",
    );

    // Spin-up on launch + subtle acceleration boost while flying
    const targetSpin = story.launched ? 1 : 0;
    spin.current = MathUtils.damp(spin.current, targetSpin, 1.5, dt);
    const s = spin.current;
    const thrustBoost = 1 + Math.min(0.45, Math.abs(story.uVel) * 0.22);
    for (let i = 0; i < p.props.length; i++) {
      const pr = p.props[i];
      pr.rotation.y += SPIN_DIR[pr.name] * dt * (2 + s * 48 * thrustBoost);
      const blade = p.blades[i];
      if (blade) blade.visible = s < 0.96;
      (p.discs[i].material as MeshBasicMaterial).opacity = MathUtils.smoothstep(s, 0.35, 0.95) * 0.72;
    }

    // Gimbal: tracks pointer subtly during inspection/contact, locks onto basin target during descent & POV
    if (p.yaw && p.pitch) {
      let yaw = Math.sin(t * 0.35) * 0.16 + story.pointer.x * 0.22;
      let pitch = -0.18 + Math.sin(t * 0.23) * 0.06 - story.pointer.y * 0.14;
      const gimbalShow = isContact ? 0 : range(u, 1.15, 1.55) * (1 - range(u, 1.98, 2.32));
      yaw = MathUtils.lerp(yaw, 0.32 + story.pointer.x * 0.08, gimbalShow);
      pitch = MathUtils.lerp(pitch, 0.02 - story.pointer.y * 0.06, gimbalShow);

      if (u > 4.5 && !isContact) {
        lookTargetAt(u, target);
        g.updateMatrixWorld(true);
        localTmp.copy(target);
        g.worldToLocal(localTmp);
        localTmp.sub(p.yaw.position);
        yaw = Math.atan2(-localTmp.z, localTmp.x);
        pitch = -MathUtils.clamp(Math.atan2(-localTmp.y, Math.hypot(localTmp.x, localTmp.z)), -0.2, 1.5);
      }
      p.yaw.rotation.y = MathUtils.damp(p.yaw.rotation.y, yaw, 4.5, dt);
      p.pitch.rotation.z = MathUtils.damp(p.pitch.rotation.z, pitch, 4.5, dt);
    }

    // Anti-collision strobes + optical additive halos + interactive LiDAR core glow
    const ph = t % 1.6;
    const frontPulse = (ph < 0.06 || (ph > 0.16 && ph < 0.22)) && story.launched ? 1 : 0.15;
    const rearPulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    const pingBoost = story.pingStrength * 8;
    setEmissive(p.ledFront, 2 + frontPulse * 18 + pingBoost);
    setEmissive(p.ledRear, 2 + rearPulse * 10 + pingBoost);
    setHalos(p.frontHalos, story.launched ? frontPulse * 0.55 + story.pingStrength * 0.25 : 0.05, 0.18 + frontPulse * 0.24);
    setHalos(p.rearHalos, 0.12 + rearPulse * 0.34 + story.pingStrength * 0.2, 0.18 + rearPulse * 0.14);

    // Deterministic visibility: hide ONLY once inside the optical gimbal (u >= ~5.93),
    // never from stale-frame distance checks or frustum shortcuts.
    g.visible = isContact || u < 5.93;

    // Ensure world matrices are fresh for CameraRig's anchor projection on the SAME frame
    g.updateMatrixWorld(true);

    // Real telemetry driven by the actual smooth flight state
    const tel = story.telemetry;
    const hdg = (Math.atan2(Math.cos(pose.yaw), Math.sin(pose.yaw)) * 180) / Math.PI;
    tel.hdg = (hdg + 360) % 360;
    tel.alt = g.position.y;
    tel.pitch = pose.pitch;
    tel.roll = pose.roll;
  }, -1);

  return (
    <group ref={group} dispose={null}>
      <primitive object={model} />
    </group>
  );
}

useGLTF.preload("/models/drone.glb");
