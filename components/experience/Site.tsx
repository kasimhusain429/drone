"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { Mesh, Vector3, type Object3D } from "three";
import { POI } from "./flightPath";
import { makeSiteMaterial, siteUniforms } from "./siteMaterial";
import { story } from "./story";

const ROAD_Z = 43.2;

export default function Site() {
  const { scene } = useGLTF("/models/site.glb");
  const crane = useRef<Object3D | null>(null);
  const truck = useRef<Object3D | null>(null);

  const root = useMemo(() => {
    const cache = new Map<string, ReturnType<typeof makeSiteMaterial>>();
    scene.traverse((o) => {
      if ((o as Mesh).isMesh) {
        const mesh = o as Mesh;
        const src = mesh.material as Mesh["material"];
        const srcMat = Array.isArray(src) ? src[0] : src;
        const cls = srcMat.name;
        if (!cache.has(cls)) cache.set(cls, makeSiteMaterial(cls, srcMat as never));
        const made = cache.get(cls)!;
        mesh.material = made.material;
        mesh.castShadow = made.cast;
        mesh.receiveShadow = cls !== "Ridge" && cls !== "Plain";
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        if (cls === "Ridge" || cls === "Plain") mesh.frustumCulled = false;
      }
    });
    return scene;
  }, [scene]);

  useLayoutEffect(() => {
    const anchors: Record<string, Vector3> = {
      Anchor_Construction: POI.building,
      Anchor_HotPanel: POI.hotPanel,
      Anchor_RoofLeak: POI.leak,
    };
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (o.name.startsWith("Anchor_")) {
        story.anchors.set(o.name, o);
        const poi = anchors[o.name];
        if (poi) o.getWorldPosition(poi);
      }
    });
    siteUniforms.uHot.value.copy(POI.hotPanel);
    siteUniforms.uLeak.value.copy(POI.leak);
    crane.current = root.getObjectByName("Crane_Slew") ?? null;
    truck.current = root.getObjectByName("Truck") ?? null;
    return () => {
      for (const k of [...story.anchors.keys()]) if (!k.startsWith("Drone:")) story.anchors.delete(k);
    };
  }, [root]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    siteUniforms.uTime.value = t;
    if (crane.current) {
      // slow, purposeful slew between two picks
      crane.current.rotation.y = 3.4 + Math.sin(t * 0.06) * 0.55;
    }
    if (truck.current) {
      const span = 280;
      const x = ((t * 6.5) % span) - span / 2;
      truck.current.position.set(x, 0.12, ROAD_Z);
      truck.current.updateMatrixWorld();
    }
  });

  return <primitive object={root} />;
}

useGLTF.preload("/models/site.glb");
