# DroneFuze — design & build notes

## Concept: one flight, dawn to dusk
The site is a single continuous mission on one fixed WebGL stage. Scrolling is the flight;
time of day is the narrative device.

| Scroll (units of 100svh) | Chapter | What the stage does |
|---|---|---|
| 0–1 | Lift-off | Aircraft hovers against a Mojave blue-hour sky; props spin up after the pre-flight check |
| 1–4 | Aircraft | Camera orbits to the gimbal, propulsion, positioning, full profile. Drag turns the aircraft |
| 4–6 | Descent | Aircraft turns to the site and flies in; dawn becomes day; chase camera |
| 6–7.4 | Visual | Camera enters the gimbal (lens "iris"); construction progress |
| 7.4–8.7 | Thermal | Scan ring re-renders the site in ironbow; hot solar cell, cool roof patch |
| 8.7–10 | Mapping | Climb to near-nadir; site becomes a hillshaded contour map on Playa paper |
| — | Work → FAQ | Opaque sections on the same survey paper; the stage stops rendering |
| — | Contact | Stage returns at dusk; the same aircraft hovers beside the form |

## Tokens
- Basalt `#161C20` · Slate `#2B3640` · Haze `#B9C6C9` · Playa `#E7E9E4` · Ink `#0E171C`
- Signal `#C8F53A` (from the logo) is reserved for live/active state only.
- Ironbow ramp appears only in the thermal layer.
- Type: Archivo variable. Display at `font-stretch:125%`, heavy; body at normal width.
  IBM Plex Mono only for genuine telemetry/coordinates.

## Content rules
All business facts live in `lib/content.ts` (sourced from the previous site's copy, FAQ and
sitemap). Do not add certifications, clients, specs or statistics that aren't there.
The 3D site is illustrative and is labelled as such; the Solar case file uses a rendered
thermal still labelled "Simulated reading" because no genuine solar photo was supplied.
Media excluded on purpose: stock/AI-looking stills, `solar_coverr.mp4`, `yt_drone_clip.mp4`,
and clips/photos showing third-party brand signage.

## Architecture
- `components/experience/story.ts` — mutable flight state shared by DOM and WebGL (no per-frame React renders).
- `components/experience/flightPath.ts` — drone waypoints, camera keys, time of day, layer reveal. Change choreography here.
- `components/experience/siteMaterial.ts` — PBR + thermal + survey in one patched material; per-class heat values.
- `components/ui/FlightController.tsx` — Lenis + ScrollTrigger → `story.u` and stage mode (`flight | hidden | contact`).
- `components/ui/Hud.tsx`, `Callout.tsx` — telemetry, layer chips, waypoint rail, 3D-anchored labels, fading copy.

## Performance
- Rendering pauses while opaque sections cover the stage (`frameloop: never`).
- Thermal/survey shader work only runs once its scan has started (uniform branch).
- Noise is a baked 256² tileable texture, not per-pixel hashing.
- Shadow map refreshes only when the sun moves, plus a low-rate tick for the crane/truck.
- `PerformanceMonitor` scales DPR between 0.6 and native. On an AMD Vega 3 iGPU at 1440×900 it settles at 0.65 and holds ~60 fps median.

## Asset pipeline (Blender 5.2, headless)
```
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python blender/build_drone.py -- public/models/drone.glb [preview.png] [width]
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python blender/build_site.py -- public/models/site.glb [preview.png] [width]
```
Node names (`Prop_*`, `Gimbal_Yaw`, `Gimbal_Pitch`, `Crane_Slew`, `Truck`, `Anchor_*`) and
site material names are contracts with the web code.

Web media in `public/media` was generated from `public/images` and `public/videos`
(WebP ≤2000 px; 720p H.264 silent loops with posters). Originals are untouched.
