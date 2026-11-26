"use client";

import { PerformanceMonitor, useProgress } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ACESFilmicToneMapping, PCFShadowMap } from "three";
import Atmosphere from "./Atmosphere";
import CameraRig from "./CameraRig";
import Drone from "./Drone";
import PostFX from "./PostFX";
import Site from "./Site";
import TelemetryMesh from "./TelemetryMesh";
import { story } from "./story";

/** Pauses rendering while opaque sections fully cover the stage. */
function FrameGate() {
  const setFrameloop = useThree((s) => s.setFrameloop);
  useEffect(() => {
    const syncLoop = () => setFrameloop(document.hidden || story.mode === "hidden" ? "never" : "always");
    syncLoop();
    window.addEventListener("stage-mode", syncLoop);
    document.addEventListener("visibilitychange", syncLoop);
    return () => {
      window.removeEventListener("stage-mode", syncLoop);
      document.removeEventListener("visibilitychange", syncLoop);
    };
  }, [setFrameloop]);
  return null;
}

export default function Stage() {
  const maxDpr = Math.min(window.devicePixelRatio || 1, window.matchMedia("(max-width: 767px)").matches ? 1.5 : 1.75);
  const [dpr, setDpr] = useState<number>(maxDpr);
  const [failed, setFailed] = useState(false);

  const cameraCfg = useMemo(() => ({ fov: 30, near: 0.05, far: 3000, position: [0, 50, 70] as [number, number, number] }), []);
  const glCfg = useMemo(
    () => ({ antialias: false, powerPreference: "high-performance" as const, toneMapping: ACESFilmicToneMapping, stencil: false }),
    [],
  );
  const shadowCfg = useMemo(() => ({ type: PCFShadowMap }), []);
  const styleCfg = useMemo(() => ({ position: "absolute" as const, inset: 0 }), []);

  if (failed) return null;

  return (
    <div className="stage" aria-hidden="true" data-stage>
      <Canvas
        shadows={shadowCfg}
        dpr={dpr}
        camera={cameraCfg}
        gl={glCfg}
        onCreated={(state) => {
          state.gl.domElement.addEventListener("webglcontextlost", () => setFailed(true));
          if (process.env.NODE_ENV !== "production") (window as unknown as { __r3f: unknown }).__r3f = state;
        }}
        style={styleCfg}
      >
        <PerformanceMonitor
          factor={1}
          step={0.15}
          flipflops={6}
          onDecline={() => {
            story.lowPower = true;
          }}
          onIncline={() => {
            story.lowPower = false;
          }}
          onChange={({ factor }) => setDpr(Math.round((0.6 + (maxDpr - 0.6) * factor) * 20) / 20)}
        />
        <FrameGate />
        <Suspense fallback={null}>
          <Atmosphere />
          <Site />
          <Drone />
          <TelemetryMesh />
          <CameraRig />
          <PostFX />
        </Suspense>
      </Canvas>
    </div>
  );
}

export { useProgress };
