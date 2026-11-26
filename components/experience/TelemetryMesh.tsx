"use client";

import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  Vector3,
} from "three";
import { story, window1 } from "./story";

// Igloo-inspired 3D spatial wireframe connecting real hardware anchors on the aircraft
const EDGES: [string, string][] = [
  ["Drone:Anchor_GNSS", "Drone:Anchor_Prop"],
  ["Drone:Anchor_GNSS", "Drone:Anchor_Prop_FR"],
  ["Drone:Anchor_Prop", "Drone:Anchor_Sensors"],
  ["Drone:Anchor_Prop_FR", "Drone:Anchor_Sensors"],
  ["Drone:Anchor_Sensors", "Drone:Anchor_Gimbal"],
  ["Drone:Anchor_Gimbal", "Drone:Anchor_LiDAR"],
  ["Drone:Anchor_LiDAR", "Drone:Anchor_Tail"],
  ["Drone:Anchor_Tail", "Drone:Anchor_Battery"],
  ["Drone:Anchor_Battery", "Drone:Anchor_GNSS"],
];

const NODES = [
  "Drone:Anchor_Gimbal",
  "Drone:Anchor_GNSS",
  "Drone:Anchor_Prop",
  "Drone:Anchor_Prop_FR",
  "Drone:Anchor_Sensors",
  "Drone:Anchor_LiDAR",
  "Drone:Anchor_Tail",
];

const _pA = new Vector3();
const _pB = new Vector3();

const telemetry = (() => {
  const pos = new Float32Array(EDGES.length * 6);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  const mat = new LineBasicMaterial({
    color: "#c8f53a",
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const lines = new LineSegments(geo, mat);
  lines.frustumCulled = false;

  const nodeGeo = new OctahedronGeometry(0.0085, 0);
  const nodeMat = new MeshBasicMaterial({
    color: "#c8f53a",
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const nodes = NODES.map(() => {
    const m = new Mesh(nodeGeo, nodeMat);
    m.frustumCulled = false;
    return m;
  });

  // Volumetric LiDAR downward scan cone under the belly puck
  const coneGeo = new ConeGeometry(3.2, 16, 32, 1, true);
  coneGeo.translate(0, -8, 0);
  const coneMat = new MeshBasicMaterial({
    color: "#c8f53a",
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    wireframe: true,
  });
  const cone = new Mesh(coneGeo, coneMat);
  cone.frustumCulled = false;

  return { pos, geo, mat, lines, nodes, nodeMat, cone, coneMat };
})();

/**
 * Spatial 3D wireframe telemetry & downward LiDAR scan cone.
 * Runs right after Drone (-1) updates matrices, inside priority 0.
 */
export default function TelemetryMesh() {
  useFrame((state) => {
    const u = story.uSmooth;
    const t = state.clock.elapsedTime;
    const isContact = story.mode === "contact";
    const visibleAirframe = isContact || u < 5.93;

    // Show wireframe lattice softly during anatomy/descent or strongly when holding ping
    const baseVis = isContact
      ? 0.14
      : Math.max(window1(u, 1.0, 4.2, 0.35) * 0.24, window1(u, 4.2, 5.75, 0.3) * 0.18);
    const pingBoost = story.pingStrength * 0.48;
    const alpha = visibleAirframe ? Math.min(0.65, baseVis + pingBoost) : 0;

    telemetry.mat.opacity = alpha;
    telemetry.nodeMat.opacity = alpha * 1.15;
    telemetry.lines.visible = alpha > 0.01;

    if (telemetry.lines.visible) {
      const attr = telemetry.geo.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < EDGES.length; i++) {
        const a = story.anchors.get(EDGES[i][0]);
        const b = story.anchors.get(EDGES[i][1]);
        if (a && b) {
          a.getWorldPosition(_pA);
          b.getWorldPosition(_pB);
          telemetry.pos[i * 6] = _pA.x;
          telemetry.pos[i * 6 + 1] = _pA.y;
          telemetry.pos[i * 6 + 2] = _pA.z;
          telemetry.pos[i * 6 + 3] = _pB.x;
          telemetry.pos[i * 6 + 4] = _pB.y;
          telemetry.pos[i * 6 + 5] = _pB.z;
        }
      }
      attr.needsUpdate = true;

      for (let i = 0; i < NODES.length; i++) {
        const anchor = story.anchors.get(NODES[i]);
        const mesh = telemetry.nodes[i];
        if (anchor) {
          anchor.getWorldPosition(mesh.position);
          mesh.visible = true;
          mesh.rotation.y = t * 1.4 + i;
          const s = story.focusAnchor === NODES[i] ? 1.55 : 1 + story.pingStrength * 0.45;
          mesh.scale.setScalar(s);
        } else {
          mesh.visible = false;
        }
      }
    } else {
      for (const m of telemetry.nodes) m.visible = false;
    }

    // Belly LiDAR volumetric scan cone during descent or active sonar hold
    const lidarAnchor = story.anchors.get("Drone:Anchor_LiDAR");
    const coneVis =
      visibleAirframe && lidarAnchor
        ? Math.min(0.14, (window1(u, 4.35, 5.75, 0.35) * 0.055 + story.pingStrength * 0.11))
        : 0;
    telemetry.cone.visible = coneVis > 0.005;
    if (telemetry.cone.visible && lidarAnchor) {
      lidarAnchor.getWorldPosition(telemetry.cone.position);
      telemetry.cone.rotation.y = t * 0.9;
      telemetry.cone.scale.set(1 + story.pingStrength * 0.7, 1 + story.pingStrength * 0.4, 1 + story.pingStrength * 0.7);
      telemetry.coneMat.opacity = coneVis;
    }
  }, 0);

  return (
    <>
      <primitive object={telemetry.lines} />
      <primitive object={telemetry.cone} />
      {telemetry.nodes.map((n, i) => (
        <primitive key={NODES[i]} object={n} />
      ))}
    </>
  );
}
