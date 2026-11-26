"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { cameraAt, dronePose, makePose, type CamResult } from "./flightPath";
import { callouts, story, window1 } from "./story";

const pose = makePose();
const want: CamResult = { pos: new Vector3(), target: new Vector3(), fov: 30, frame: [0, 0], pov: 0 };
const prevDrone = new Vector3();
const tmp = new Vector3();
const parallax = new Vector3();

/**
 * Evaluates camera and projects DOM callouts on the EXACT same `story.uSmooth`
 * as Drone (priority 0 after Atmosphere -2 and Drone -1). This eliminates all
 * Cartesian damping shortcuts, frustum drift, and 1-frame anchor lag.
 */
export default function CameraRig() {
  const ptr = useRef({ x: 0, y: 0, init: false });
  const spd = useRef(0);
  const fovBreath = useRef(0);

  useFrame((state, dt) => {
    const cam = state.camera as PerspectiveCamera;
    const size = state.size;
    const contact = story.mode === "contact";
    const mobile = size.width < 768;
    const aspect = size.width / Math.max(1, size.height);
    const u = story.uSmooth;

    dronePose(u, pose, contact);
    cameraAt(u, pose, mobile, aspect, want, contact);

    // Smooth pointer parallax only during close-ups (never pushes the camera through the airframe)
    const targetPx = !mobile && want.pov < 0.45 && !story.reducedMotion ? story.pointer.x : 0;
    const targetPy = !mobile && want.pov < 0.45 && !story.reducedMotion ? story.pointer.y : 0;
    if (!ptr.current.init) {
      ptr.current.x = targetPx;
      ptr.current.y = targetPy;
      ptr.current.init = true;
      prevDrone.copy(pose.pos);
    } else {
      ptr.current.x = MathUtils.damp(ptr.current.x, targetPx, 6, dt);
      ptr.current.y = MathUtils.damp(ptr.current.y, targetPy, 6, dt);
    }

    cam.position.copy(want.pos);
    cam.lookAt(want.target);

    if (Math.abs(ptr.current.x) > 1e-4 || Math.abs(ptr.current.y) > 1e-4) {
      parallax.set(ptr.current.x * 0.065, -ptr.current.y * 0.045, 0).applyQuaternion(cam.quaternion);
      cam.position.add(parallax);
      cam.lookAt(want.target);
    }

    // Near plane tracks distance cleanly and only expands once truly in gimbal POV
    const dDrone = cam.position.distanceTo(pose.pos);
    cam.near = MathUtils.lerp(MathUtils.clamp(dDrone * 0.06, 0.04, 0.8), 2.2, MathUtils.smoothstep(want.pov, 0.88, 1));
    cam.far = 3000;

    // Subtle velocity-driven FOV breathing during high-speed flight transitions
    const targetBreath = contact || story.reducedMotion ? 0 : Math.min(2.8, Math.abs(story.uVel) * 0.75) * (want.pov > 0.5 ? 0.5 : 1);
    fovBreath.current = MathUtils.damp(fovBreath.current, targetBreath, 5, dt);

    cam.fov = (want.fov + fovBreath.current) * (aspect < 1 ? MathUtils.lerp(1, 1.25, MathUtils.clamp((1 - aspect) / 0.5, 0, 1)) : 1);
    const w = size.width;
    const h = size.height;
    cam.setViewOffset(w, h, -want.frame[0] * w, -want.frame[1] * h, w, h);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);

    // Ground speed telemetry from actual smooth world displacement
    const instV = prevDrone.distanceTo(pose.pos) / Math.max(dt, 1e-3);
    spd.current = MathUtils.damp(spd.current, contact ? 0 : Math.min(instV, 35), 4, dt);
    story.telemetry.spd = spd.current;
    prevDrone.copy(pose.pos);

    // Project 3D anchors to DOM callouts using freshly updated Drone & Camera matrices
    for (const reg of callouts) {
      const anchor = story.anchors.get(reg.anchor);
      const mode = reg.mode ?? "flight";
      let o = 0;
      if (anchor && story.mode === mode) {
        anchor.getWorldPosition(tmp);
        tmp.project(cam);
        const inFront = tmp.z < 1;
        const x = (tmp.x * 0.5 + 0.5) * w;
        const y = (-tmp.y * 0.5 + 0.5) * h;
        o = inFront ? window1(u, reg.from, reg.to, 0.12) : 0;
        reg.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        const pref = reg.el.dataset.pref;
        const lbl = reg.el.lastElementChild as HTMLElement | null;
        const lblW = lbl?.offsetWidth || 220;
        const gap = w < 640 ? 36 : 62;
        const needed = lblW + gap + 12;
        let side = pref;
        if (pref === "right" && x > w - needed) side = "left";
        else if (pref === "left" && x < needed) side = "right";
        else if ((pref === "down" || pref === "up") && (x < lblW * 0.5 + 12 || x > w - lblW * 0.5 - 12)) {
          side = x < w * 0.5 ? "right" : "left";
        } else if (pref === "down" && y > h - 140) side = "up";
        else if (pref === "up" && y < 140) side = "down";
        if (reg.el.dataset.side !== side) reg.el.dataset.side = side;

        // Guarantee label never overflows off the left or right viewport edge
        if (lbl) {
          let shiftX = 0;
          if (side === "right") {
            const overR = x + gap + lblW - (w - 12);
            if (overR > 0) shiftX = -overR;
          } else if (side === "left") {
            const overL = 12 - (x - gap - lblW);
            if (overL > 0) shiftX = overL;
          }
          lbl.style.setProperty("--cx", shiftX ? `${Math.round(shiftX)}px` : "0px");
        }
      }
      reg.el.style.opacity = o.toFixed(3);
      reg.el.style.visibility = o > 0.01 ? "visible" : "hidden";
    }
  }, 0);

  return null;
}
