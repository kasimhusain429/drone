"use client";

import { useEffect, useRef, useState } from "react";
import { flightAudio } from "@/lib/flightAudio";
import { CHAPTERS, FLIGHT_UNITS, fades, range, story, window1 } from "../experience/story";

const WAYPOINTS = [
  { label: "Lift-off", u: 0, href: "#top" },
  { label: "Aircraft", u: CHAPTERS.anatomy[0], href: "#aircraft" },
  { label: "Descent", u: CHAPTERS.descent[0], href: "#descent" },
  { label: "Visual", u: CHAPTERS.visual[0], href: "#readings" },
  { label: "Thermal", u: CHAPTERS.thermal[0], href: "#thermal" },
  { label: "Mapping", u: CHAPTERS.survey[0], href: "#survey" },
];

const LAYERS = [
  { label: "Visual", href: "#readings" },
  { label: "Thermal", href: "#thermal" },
  { label: "Survey", href: "#survey" },
];

export default function Hud() {
  const root = useRef<HTMLDivElement>(null);
  const alt = useRef<HTMLSpanElement>(null);
  const hdg = useRef<HTMLSpanElement>(null);
  const spd = useRef<HTMLSpanElement>(null);
  const pitchEl = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const horizonBar = useRef<HTMLSpanElement>(null);
  const layerEls = useRef<(HTMLAnchorElement | null)[]>([]);
  const wpEls = useRef<(HTMLAnchorElement | null)[]>([]);
  const reticle = useRef<HTMLDivElement>(null);
  const layersBox = useRef<HTMLDivElement>(null);
  const thermalLegend = useRef<HTMLDivElement>(null);
  const surveyLegend = useRef<HTMLDivElement>(null);
  const iris = useRef<HTMLDivElement>(null);
  const [audioOn, setAudioOn] = useState(false);
  const [pinging, setPinging] = useState(false);

  const toggleSound = () => {
    const next = flightAudio.toggle();
    setAudioOn(next);
  };

  useEffect(() => {
    const onAudio = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setAudioOn(!!detail);
    };
    window.addEventListener("flight-audio", onAudio);
    return () => window.removeEventListener("flight-audio", onAudio);
  }, []);

  // Spacebar hold-to-ping interaction (when not typing in a form control)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || tag === "A") return;
      if (story.mode === "flight" || story.mode === "contact") {
        e.preventDefault();
        story.pingHolding = true;
        setPinging(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        story.pingHolding = false;
        setPinging(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = { alt: "", hdg: "", spd: "", pitch: "", layer: -1, wp: -1, inPov: false };
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const u = story.uSmooth;
      const tel = story.telemetry;
      const a = tel.alt.toFixed(1);
      const h = String(Math.round(tel.hdg)).padStart(3, "0");
      const s = tel.spd.toFixed(1);
      const p = ((tel.pitch * 180) / Math.PI).toFixed(0);
      if (a !== last.alt && alt.current) alt.current.textContent = a;
      if (h !== last.hdg && hdg.current) hdg.current.textContent = h;
      if (s !== last.spd && spd.current) spd.current.textContent = s;
      if (p !== last.pitch && pitchEl.current) pitchEl.current.textContent = p;
      last = { ...last, alt: a, hdg: h, spd: s, pitch: p };

      if (bar.current) bar.current.style.transform = `scaleY(${Math.min(1, Math.max(0, u / FLIGHT_UNITS)).toFixed(4)})`;

      if (horizonBar.current) {
        const rollDeg = (tel.roll * 180) / Math.PI;
        const pitchPx = Math.max(-18, Math.min(18, -tel.pitch * 60));
        horizonBar.current.style.transform = `translate(-50%, ${pitchPx.toFixed(1)}px) rotate(${rollDeg.toFixed(1)}deg)`;
      }

      const wp = WAYPOINTS.reduce((acc, w, i) => (u >= w.u - 0.05 ? i : acc), 0);
      if (wp !== last.wp) {
        wpEls.current.forEach((el, i) => el?.toggleAttribute("data-active", i === wp));
        last.wp = wp;
      }

      if (tel.layer !== last.layer) {
        if (root.current) root.current.dataset.layer = String(tel.layer);
        document.documentElement.dataset.layer = String(tel.layer);
        window.dispatchEvent(new Event("stage-layer"));
        layerEls.current.forEach((el, i) => el?.toggleAttribute("data-active", i === tel.layer));
        if (last.layer !== -1 && story.mode === "flight") flightAudio.playTick("layer");
        last.layer = tel.layer;
      }

      const inPovNow = u >= 5.93;
      if (inPovNow !== last.inPov) {
        if (story.mode === "flight" && story.launched) flightAudio.playTick("iris");
        last.inPov = inPovNow;
      }

      const pov = story.mode === "flight" ? window1(u, 6.0, 10.6, 0.15) : 0;
      if (reticle.current) reticle.current.style.opacity = pov.toFixed(3);
      if (layersBox.current) {
        layersBox.current.style.opacity = pov.toFixed(3);
        layersBox.current.style.pointerEvents = pov > 0.2 ? "auto" : "none";
      }

      if (thermalLegend.current) {
        const th = story.mode === "flight" ? window1(u, 7.6, 8.68, 0.16) : 0;
        thermalLegend.current.style.opacity = th.toFixed(3);
      }
      if (surveyLegend.current) {
        const sv = story.mode === "flight" ? window1(u, 9.0, 10.6, 0.18) : 0;
        surveyLegend.current.style.opacity = sv.toFixed(3);
      }

      if (iris.current) {
        const k = story.mode === "flight" ? 1 - Math.abs(range(u, 5.78, 6.06) * 2 - 1) : 0;
        iris.current.style.opacity = (k * 0.94).toFixed(3);
        iris.current.style.transform = `scale(${(1.22 - k * 0.22).toFixed(3)})`;
      }

      for (const f of fades) {
        const o = window1(u, f.from, f.to, f.edge);
        const vis = story.mode === "flight" ? o : 0;
        f.el.style.opacity = vis.toFixed(3);
        f.el.style.transform = `translate3d(0, ${((1 - o) * (u < f.from ? 22 : -22)).toFixed(1)}px, 0)`;
        f.el.style.visibility = vis > 0.01 ? "visible" : "hidden";
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={root} className="hud hud-root" aria-hidden="false">
      {/* KPR / Lusion-inspired architectural hairline perimeter frame */}
      <div className="pointer-events-none fixed inset-3 hidden border border-[color:var(--hud-line)]/60 md:inset-5 md:block" aria-hidden="true">
        <span className="absolute -left-[4px] -top-[4px] font-mono text-[10px] leading-none text-[color:var(--hud)]">+</span>
        <span className="absolute -right-[4px] -top-[4px] font-mono text-[10px] leading-none text-[color:var(--hud)]">+</span>
        <span className="absolute -bottom-[4px] -left-[4px] font-mono text-[10px] leading-none text-[color:var(--hud)]">+</span>
        <span className="absolute -bottom-[4px] -right-[4px] font-mono text-[10px] leading-none text-[color:var(--hud)]">+</span>
      </div>

      {/* optical lens iris */}
      <div
        ref={iris}
        className="pointer-events-none absolute inset-0 opacity-0 will-change-[opacity,transform]"
        style={{
          background:
            "radial-gradient(circle at 50% 50%, transparent 0 12%, rgba(200,245,58,0.12) 13%, #0e171c 40%)",
        }}
      />

      {/* gimbal reticle + attitude horizon */}
      <div ref={reticle} className="pointer-events-none absolute inset-0 opacity-0" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[min(46vh,46vw)] w-[min(68vh,80vw)] -translate-x-1/2 -translate-y-1/2">
          {[
            "left-0 top-0 border-l border-t",
            "right-0 top-0 border-r border-t",
            "left-0 bottom-0 border-l border-b",
            "right-0 bottom-0 border-r border-b",
          ].map((c) => (
            <span key={c} className={`absolute h-5 w-5 border-[color:var(--hud)] ${c}`} />
          ))}
          <span className="absolute left-1/2 top-1/2 h-px w-4 -translate-x-1/2 bg-[color:var(--hud)]" />
          <span className="absolute left-1/2 top-1/2 h-4 w-px -translate-y-1/2 bg-[color:var(--hud)]" />
          <span
            ref={horizonBar}
            className="absolute left-1/2 top-1/2 h-px w-16 bg-[color:var(--color-signal)]/75 transition-none"
            style={{ transform: "translate(-50%, 0px) rotate(0deg)" }}
          />
        </div>
      </div>

      {/* live telemetry + audio toggle + interactive hold-to-ping button */}
      <div className="absolute left-[var(--gutter)] right-[var(--gutter)] flex flex-wrap items-center gap-2 max-md:top-[4.75rem] md:bottom-6 md:right-auto md:max-w-[calc(100vw-24rem)]">
        <dl className="t-data hidden min-h-[36px] items-center gap-x-3.5 rounded-full border border-[color:var(--hud-line)] bg-[rgba(14,23,28,0.56)] px-3.5 py-1.5 backdrop-blur-md md:inline-flex [[data-layer='2']_&]:bg-[rgba(231,233,228,0.88)]">
          <div className="flex items-center gap-1.5">
            <dt className="opacity-60">ALT</dt>
            <dd className="tabular-nums">
              <span ref={alt}>0.0</span>m
            </dd>
          </div>
          <span className="h-3 w-px bg-[color:var(--hud-line)]" aria-hidden="true" />
          <div className="flex items-center gap-1.5">
            <dt className="opacity-60">HDG</dt>
            <dd className="tabular-nums">
              <span ref={hdg}>000</span>°
            </dd>
          </div>
          <span className="hidden h-3 w-px bg-[color:var(--hud-line)] lg:block" aria-hidden="true" />
          <div className="hidden items-center gap-1.5 lg:flex">
            <dt className="opacity-60">SPD</dt>
            <dd className="tabular-nums">
              <span ref={spd}>0.0</span>m/s
            </dd>
          </div>
          <span className="hidden h-3 w-px bg-[color:var(--hud-line)] lg:block" aria-hidden="true" />
          <div className="hidden items-center gap-1.5 lg:flex">
            <dt className="opacity-60">PITCH</dt>
            <dd className="tabular-nums">
              <span ref={pitchEl}>0</span>°
            </dd>
          </div>
        </dl>

        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={audioOn}
          data-cursor="AUDIO"
          className="pointer-events-auto inline-flex min-h-[32px] items-center gap-2 rounded-full border border-[color:var(--hud-line)] bg-[rgba(14,23,28,0.52)] px-2.5 py-1 text-[color:var(--hud)] backdrop-blur-md transition-colors hover:border-[color:var(--color-signal)] hover:text-[color:var(--color-playa)] aria-pressed:border-[color:var(--color-signal)] aria-pressed:text-[color:var(--color-signal)] md:min-h-[36px] md:px-3 md:py-1.5 [[data-layer='2']_&]:bg-[rgba(231,233,228,0.88)] [[data-layer='2']_&]:hover:text-[color:var(--color-ink)]"
        >
          <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
            <span className={`block w-[2px] rounded-full bg-current ${audioOn ? "eq-bar-1 h-3" : "h-1"}`} />
            <span className={`block w-[2px] rounded-full bg-current ${audioOn ? "eq-bar-2 h-3" : "h-2"}`} />
            <span className={`block w-[2px] rounded-full bg-current ${audioOn ? "eq-bar-3 h-3" : "h-1.5"}`} />
          </span>
          <span className="t-data">{audioOn ? "Sound on" : "Sound off"}</span>
        </button>

        {/* Interactive hold-to-ping LiDAR sonar */}
        <button
          type="button"
          data-cursor="HOLD // SCAN"
          onPointerDown={() => {
            story.pingHolding = true;
            setPinging(true);
          }}
          onPointerUp={() => {
            story.pingHolding = false;
            setPinging(false);
          }}
          onPointerLeave={() => {
            story.pingHolding = false;
            setPinging(false);
          }}
          onPointerCancel={() => {
            story.pingHolding = false;
            setPinging(false);
          }}
          aria-pressed={pinging}
          className="pointer-events-auto inline-flex min-h-[32px] select-none items-center gap-2 rounded-full border border-[color:var(--hud-line)] bg-[rgba(14,23,28,0.52)] px-2.5 py-1 text-[color:var(--hud)] backdrop-blur-md transition-colors hover:border-[color:var(--color-signal)] hover:text-[color:var(--color-playa)] aria-pressed:border-[color:var(--color-signal)] aria-pressed:bg-[color:var(--color-signal)] aria-pressed:text-[color:var(--color-ink)] md:min-h-[36px] md:px-3 md:py-1.5 [[data-layer='2']_&]:bg-[rgba(231,233,228,0.88)] [[data-layer='2']_&]:hover:text-[color:var(--color-ink)]"
        >
          <span className={`block h-2 w-2 rounded-full ${pinging ? "bg-[color:var(--color-ink)]" : "bg-[color:var(--color-signal)]"}`} />
          <span className="t-data">{pinging ? "Scanning..." : "Hold to ping"}</span>
        </button>
      </div>

      {/* interactive sensor layers + contextual thermal / survey legend */}
      <div ref={layersBox} className="absolute bottom-4 right-[var(--gutter)] flex flex-col items-end gap-1.5 opacity-0 md:bottom-6 md:gap-2.5">
        <div className="relative h-6 w-full">
          <div ref={thermalLegend} className="absolute right-0 top-0 flex items-center gap-2 opacity-0 transition-opacity">
            <span className="t-data opacity-75">COOL</span>
            <span className="ironbow-ramp block h-1.5 w-24 rounded-full border border-white/20" />
            <span className="t-data text-[color:var(--color-thermal)]">HOT</span>
          </div>
          <div ref={surveyLegend} className="t-data absolute right-0 top-0 flex items-center gap-2 opacity-0">
            <span className="inline-block h-px w-8 bg-current opacity-60" />
            <span>20m GRID · 1m/5m CONTOUR</span>
          </div>
        </div>
        <div>
          <p className="t-data mb-1.5 text-right opacity-60">Sensor layer</p>
          <ol className="flex gap-1">
            {LAYERS.map((l, i) => (
              <li key={l.label}>
                <a
                  ref={(el) => {
                    layerEls.current[i] = el;
                  }}
                  href={l.href}
                  data-cursor="SWITCH"
                  className="t-data inline-block rounded-full border border-[color:var(--hud-line)] bg-[rgba(14,23,28,0.42)] px-3 py-1.5 no-underline backdrop-blur-md transition-colors duration-150 hover:border-[color:var(--color-signal)] data-[active]:border-[color:var(--color-signal)] data-[active]:bg-[color:var(--color-signal)] data-[active]:text-[color:var(--color-ink)] [[data-layer='2']_&]:bg-[rgba(231,233,228,0.88)]"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* waypoint rail */}
      <nav aria-label="Flight chapters" className="pointer-events-auto absolute right-[var(--gutter)] top-1/2 hidden -translate-y-1/2 md:block">
        <div className="absolute right-[5px] top-1 bottom-1 w-px bg-[color:var(--hud-line)]">
          <div ref={bar} className="h-full w-px origin-top bg-[color:var(--color-signal)]" style={{ transform: "scaleY(0)" }} />
        </div>
        <ol className="relative flex flex-col gap-6">
          {WAYPOINTS.map((w, i) => (
            <li key={w.label}>
              <a
                ref={(el) => {
                  wpEls.current[i] = el;
                }}
                href={w.href}
                data-cursor="FLY TO"
                className="group flex items-center justify-end gap-3 text-[0.78rem] text-[color:var(--hud)] no-underline data-[active]:text-[color:var(--color-playa)] [[data-layer='2']_&]:data-[active]:text-[color:var(--color-ink)]"
              >
                <span className="opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-data-[active]:opacity-100">{w.label}</span>
                <span className="relative block h-[11px] w-[11px] rounded-full border border-[color:var(--hud)] bg-[color:var(--color-basalt)] transition-colors group-data-[active]:border-[color:var(--color-signal)] group-data-[active]:bg-[color:var(--color-signal)]" />
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
