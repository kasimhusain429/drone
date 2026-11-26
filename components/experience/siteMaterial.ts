/**
 * One lit PBR material per site class, patched for linear HDR rendering through
 * EffectComposer + OutputPass (ACESFilmic + LinearSRGB). Renders three ways:
 * visual (daylight), thermal (ironbow false colour) and survey (LiDAR wave
 * resolving into hillshaded contour map), plus interactive hold-to-ping pulses.
 */
import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  Vector2,
  Vector3,
  type IUniform,
  type Material,
} from "three";

function makeNoiseTexture(size = 256, cells = 8) {
  const rnd = (i: number, j: number, seed: number) => {
    const x = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const value = (x: number, y: number, period: number, seed: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const m = (k: number) => ((k % period) + period) % period;
    const a = rnd(m(xi), m(yi), seed), b = rnd(m(xi + 1), m(yi), seed);
    const c = rnd(m(xi), m(yi + 1), seed), d = rnd(m(xi + 1), m(yi + 1), seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x / size) * cells, py = (y / size) * cells;
      const f = 0.57 * value(px, py, cells, 1) + 0.29 * value(px * 2, py * 2, cells * 2, 2) + 0.14 * value(px * 4, py * 4, cells * 4, 3);
      const g = value(px, py, cells, 7);
      const b = value(px * 8, py * 8, cells * 8, 11);
      const i = (y * size + x) * 4;
      data[i] = f * 255;
      data[i + 1] = g * 255;
      data[i + 2] = b * 255;
      data[i + 3] = 255;
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export const siteUniforms = {
  uTime: { value: 0 },
  uCenter: { value: new Vector2(0, 0) },
  uDroneXZ: { value: new Vector2(-105, 120) },
  uPingRadius: { value: 0 },
  uPingStrength: { value: 0 },
  uR1: { value: 0 },
  uR2: { value: 0 },
  uRing1: { value: 0 },
  uRing2: { value: 0 },
  uSunDir: { value: new Vector3(0.5, 0.6, -0.3).normalize() },
  uHot: { value: new Vector3(77.6, 10.2, 4.2) },
  uLeak: { value: new Vector3(63.8, 5.4, -95) },
  // Calibrated linear Playa paper so OutputPass ACESFilmic maps near #e7e9e4
  uPaper: { value: new Color("#e7e9e4").multiplyScalar(1.36) },
  uContour: { value: new Color("#55625f") },
  uThermalFog: { value: new Color("#1a0d33") },
  uSignal: { value: new Color("#c8f53a") },
  uHorizon: { value: new Color("#7e7a7a") },
  uHaze: { value: new Color("#4f5459") },
  uNoise: { value: makeNoiseTexture() },
} satisfies Record<string, IUniform>;

const CLASS: Record<string, { code: number; heat: number; cast?: boolean }> = {
  Ground: { code: 1, heat: 0.62 },
  Pad: { code: 1, heat: 0.66 },
  Gravel: { code: 1, heat: 0.6 },
  Plain: { code: 2, heat: 0.55 },
  Ridge: { code: 2, heat: 0.42 },
  Asphalt: { code: 8, heat: 0.8 },
  Marking: { code: 10, heat: 0.6 },
  Concrete: { code: 0, heat: 0.55, cast: true },
  Rebar: { code: 0, heat: 0.62, cast: true },
  Steel: { code: 0, heat: 0.5, cast: true },
  CraneYellow: { code: 0, heat: 0.52, cast: true },
  RoofMetal: { code: 9, heat: 0.36, cast: true },
  Wall: { code: 0, heat: 0.5, cast: true },
  WallWarm: { code: 0, heat: 0.53, cast: true },
  RoofTile: { code: 9, heat: 0.68, cast: true },
  RoofShingle: { code: 9, heat: 0.72, cast: true },
  RoofLeak: { code: 5, heat: 0.12 },
  Solar: { code: 3, heat: 0.5 },
  SolarHot: { code: 4, heat: 0.5 },
  SolarFrame: { code: 0, heat: 0.44, cast: true },
  Glass: { code: 11, heat: 0.28, cast: true },
  Water: { code: 7, heat: 0.14 },
  Tree: { code: 6, heat: 0.28, cast: true },
  Shrub: { code: 6, heat: 0.34, cast: true },
  Trunk: { code: 6, heat: 0.4, cast: true },
  Container: { code: 12, heat: 0.64, cast: true },
  ContainerRed: { code: 12, heat: 0.68, cast: true },
  Vehicle: { code: 12, heat: 0.72, cast: true },
  VehicleDark: { code: 12, heat: 0.82, cast: true },
  Tyre: { code: 12, heat: 0.74, cast: true },
  Dirt: { code: 1, heat: 0.6, cast: true },
  Fence: { code: 0, heat: 0.45 },
};

export const classOf = (name: string) => CLASS[name] ?? { code: 0, heat: 0.5 };

const COMMON = /* glsl */ `
uniform float uTime;
uniform vec2 uCenter;
uniform vec2 uDroneXZ;
uniform float uPingRadius;
uniform float uPingStrength;
uniform float uR1;
uniform float uR2;
uniform float uRing1;
uniform float uRing2;
uniform vec3 uSunDir;
uniform vec3 uHot;
uniform vec3 uLeak;
uniform vec3 uPaper;
uniform vec3 uContour;
uniform vec3 uThermalFog;
uniform vec3 uSignal;
uniform vec3 uHorizon;
uniform vec3 uHaze;
uniform float uHeat;
uniform float uClass;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

uniform sampler2D uNoise;
float vnoise(vec2 p) { return texture2D(uNoise, p * 0.125).g; }
float fbm(vec2 p) { return texture2D(uNoise, p * 0.125).r; }
vec3 ironbow(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.02, 0.01, 0.08);
  vec3 c1 = vec3(0.24, 0.03, 0.42);
  vec3 c2 = vec3(0.70, 0.08, 0.46);
  vec3 c3 = vec3(0.94, 0.36, 0.10);
  vec3 c4 = vec3(1.00, 0.74, 0.16);
  vec3 c5 = vec3(1.00, 0.98, 0.86);
  vec3 c = c5;
  if (t < 0.2) c = mix(c0, c1, t / 0.2);
  else if (t < 0.45) c = mix(c1, c2, (t - 0.2) / 0.25);
  else if (t < 0.65) c = mix(c2, c3, (t - 0.45) / 0.2);
  else if (t < 0.85) c = mix(c3, c4, (t - 0.65) / 0.2);
  else c = mix(c4, c5, (t - 0.85) / 0.15);
  return pow(c, vec3(2.2));
}
bool isClass(float c) { return abs(uClass - c) < 0.5; }
`;

export function makeSiteMaterial(className: string, src: Material & { color?: Color; roughness?: number; metalness?: number }) {
  const meta = classOf(className);
  const m = new MeshStandardMaterial({
    color: src.color ? src.color.clone() : new Color("#999"),
    roughness: src.roughness ?? 0.9,
    metalness: src.metalness ?? 0,
    vertexColors: className === "Ground",
    envMapIntensity: className === "Glass" || className === "Water" || className === "Solar" || className === "SolarHot" ? 1.45 : 0.5,
  });
  if (className === "Ground") m.color.set("#ffffff");
  if (/^(Concrete|Wall|WallWarm|RoofMetal|Marking)$/.test(className)) m.color.multiplyScalar(0.78);
  m.name = className;

  const heat = { value: meta.heat };
  const code = { value: meta.code };

  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, siteUniforms, { uHeat: heat, uClass: code });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWorldPos;\nvarying vec3 vWorldNormal;",
      )
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWorldNormal = normalize(mat3(modelMatrix) * objectNormal);",
      );

    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${COMMON}`)
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          float n1 = fbm(vWorldPos.xz * 0.045);
          float n2 = vnoise(vWorldPos.xz * 0.8);
          float n3 = vnoise(vWorldPos.xz * 3.1);
          if (isClass(1.0)) {
            diffuseColor.rgb *= 0.8 + 0.34 * n1 + 0.08 * n2 + 0.05 * n3;
            float track = smoothstep(0.035, 0.0, abs(fract(vWorldPos.x * 0.11 + n1 * 0.6) - 0.5) - 0.44);
            diffuseColor.rgb *= 1.0 - track * 0.07 * step(vWorldPos.z, 30.0) * step(-55.0, vWorldPos.z);
          } else if (isClass(2.0)) {
            diffuseColor.rgb *= 0.82 + 0.3 * n1;
          } else if (isClass(8.0)) {
            diffuseColor.rgb *= 0.86 + 0.2 * n2 + 0.06 * n3;
          } else if (isClass(9.0)) {
            diffuseColor.rgb *= 0.93 + 0.1 * n3;
            float ld = distance(vWorldPos, uLeak);
            diffuseColor.rgb *= mix(0.74, 1.0, smoothstep(1.2, 4.2, ld));
          } else if (isClass(0.0) || isClass(12.0)) {
            diffuseColor.rgb *= 0.93 + 0.1 * n3;
          }
        }`,
      )
      .replace(
        "#include <dithering_fragment>",
        /* glsl */ `
        {
          vec3 visualCol = gl_FragColor.rgb;
          vec3 N = normalize(vWorldNormal);
          float camDist = length(vWorldPos - cameraPosition);
          if (isClass(2.0)) {
            float far = smoothstep(450.0, 950.0, camDist);
            float rn = fbm(vWorldPos.xz * 0.01 + vWorldPos.y * 0.03);
            vec3 sil = mix(uHorizon * vec3(0.72, 0.75, 0.82), uHorizon, far * 0.75 + (rn - 0.5) * 0.12);
            float k = smoothstep(250.0, 600.0, camDist) * smoothstep(0.0, 30.0, vWorldPos.y);
            visualCol = mix(visualCol, sil, k);
          }

          vec3 col = visualCol;
          float d = distance(vWorldPos.xz, uCenter);
          float w = 1.1 + camDist * 0.006;

          // ---- interactive hold-to-ping LiDAR terrain sonar wave
          if (uPingStrength > 0.01) {
            float pd = distance(vWorldPos.xz, uDroneXZ);
            float pw = 2.6 + camDist * 0.008;
            float ring = exp(-pow((pd - uPingRadius) / pw, 2.0));
            float trail = smoothstep(uPingRadius - 32.0, uPingRadius, pd) * (1.0 - smoothstep(uPingRadius, uPingRadius + 2.0, pd));
            vec2 g = abs(fract(vWorldPos.xz * 0.35 - 0.5) - 0.5) / max(fwidth(vWorldPos.xz * 0.35), vec2(0.001));
            float grid = 1.0 - min(min(g.x, g.y), 1.0);
            col += uSignal * (ring * 1.9 + trail * grid * 0.85) * uPingStrength;
          }

          // ---- thermal (linear HDR ironbow radiometric scan)
          if (uR1 > 0.0) {
            float heat = uHeat;
            heat += (clamp(dot(N, uSunDir), 0.0, 1.0) - 0.55) * 0.2;
            heat += (fbm(vWorldPos.xz * 0.12) - 0.5) * 0.12;
            if (isClass(3.0) || isClass(4.0)) {
              vec2 c = fract(vWorldPos.xz * vec2(3.0, 2.0));
              heat -= step(0.9, max(c.x, c.y)) * 0.06;
            }
            float hotSpot = 0.0;
            if (isClass(4.0)) {
              hotSpot = 1.0 - smoothstep(0.1, 1.45, distance(vWorldPos, uHot));
              heat = mix(heat, 1.08, hotSpot);
            }
            if (isClass(9.0) || isClass(5.0)) {
              heat = mix(heat, 0.08, (1.0 - smoothstep(0.6, 3.6, distance(vWorldPos.xz, uLeak.xz))) * 0.92);
            }
            heat += sin(uTime * 1.7 + vWorldPos.x * 0.21 + vWorldPos.z * 0.17) * 0.006;
            vec3 thermalCol = ironbow(heat) * (1.0 + hotSpot * 0.95);
            thermalCol = mix(thermalCol, uThermalFog, smoothstep(220.0, 950.0, camDist));
            col = mix(col, thermalCol, 1.0 - smoothstep(uR1 - w, uR1, d));
          }

          // ---- LiDAR point-cloud wave -> calibrated Playa survey map
          if (uR2 > 0.0) {
            vec3 surveyCol = uPaper;
            if (isClass(6.0)) surveyCol = mix(uPaper, pow(vec3(0.60, 0.68, 0.52), vec3(2.2)) * 1.36, 0.6);
            else if (isClass(7.0)) surveyCol = pow(vec3(0.56, 0.73, 0.80), vec3(2.2)) * 1.36;
            else if (isClass(8.0)) surveyCol = mix(uPaper, pow(vec3(0.52, 0.55, 0.56), vec3(2.2)) * 1.36, 0.6);
            else if (isClass(10.0)) surveyCol = uPaper * 1.08;
            else if (isClass(3.0) || isClass(4.0)) surveyCol = pow(vec3(0.33, 0.40, 0.54), vec3(2.2)) * 1.36;
            else if (isClass(5.0)) surveyCol = pow(vec3(0.86, 0.36, 0.22), vec3(2.2)) * 1.36;
            else if (!isClass(1.0) && !isClass(2.0)) surveyCol = mix(uPaper, pow(vec3(0.76, 0.78, 0.75), vec3(2.2)) * 1.36, 0.7);
            float wall = 1.0 - clamp(abs(N.y), 0.0, 1.0);
            surveyCol *= 1.0 - wall * 0.34;
            if (isClass(1.0) || isClass(2.0)) {
              float hs = dot(N, normalize(vec3(-0.45, 0.8, -0.4)));
              surveyCol *= 0.84 + 0.2 * hs;
              float h1 = vWorldPos.y / 1.0;
              float l1 = 1.0 - min(abs(fract(h1 - 0.5) - 0.5) / fwidth(h1), 1.0);
              float h5 = vWorldPos.y / 5.0;
              float l5 = 1.0 - min(abs(fract(h5 - 0.5) - 0.5) / (fwidth(h5) * 1.6), 1.0);
              surveyCol = mix(surveyCol, uContour, l1 * 0.34 + l5 * 0.6);
            }
            vec2 g = vWorldPos.xz / 20.0;
            vec2 gg = abs(fract(g - 0.5) - 0.5) / fwidth(g);
            float gl = 1.0 - min(min(gg.x, gg.y), 1.0);
            surveyCol = mix(surveyCol, uContour, gl * 0.22);
            surveyCol = mix(surveyCol, uPaper, smoothstep(260.0, 1100.0, camDist));

            float band = smoothstep(uR2 - 38.0, uR2 - 4.0, d) * (1.0 - smoothstep(uR2 - 2.0, uR2 + 1.0, d));
            if (band > 0.01 && uRing2 > 0.01) {
              vec2 cell = fract(vWorldPos.xz * 0.85) - 0.5;
              float dotMask = smoothstep(0.24, 0.08, length(cell));
              surveyCol = mix(surveyCol, mix(vec3(0.03, 0.05, 0.07), uSignal * 1.7, dotMask), band * uRing2 * 0.9);
            }

            col = mix(col, surveyCol, 1.0 - smoothstep(uR2 - w, uR2, d));
          }

          // ---- HDR laser scan rings (bloom cleanly through UnrealBloomPass)
          float ring1 = exp(-pow((d - uR1) / w, 2.0)) * uRing1;
          float echo1 = exp(-pow((d - (uR1 - 7.5)) / (w * 1.4), 2.0)) * uRing1 * 0.35;
          float ring2 = exp(-pow((d - uR2) / w, 2.0)) * uRing2;
          col += uSignal * clamp(ring1 + echo1 + ring2, 0.0, 1.0) * 1.65;
          gl_FragColor.rgb = col;
        }
        #include <dithering_fragment>`,
      );
  };
  m.customProgramCacheKey = () => "site-v5-hdr";
  return { material: m, cast: !!meta.cast };
}
