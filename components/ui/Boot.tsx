"use client";

import { useProgress } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import { flightAudio } from "@/lib/flightAudio";
import { story } from "../experience/story";
import ScrambleText from "./ScrambleText";

const CHECKS = [
  { at: 10, code: "01", label: "Airframe" },
  { at: 45, code: "02", label: "Site model" },
  { at: 80, code: "03", label: "Sky and light" },
  { at: 100, code: "04", label: "Clear to fly" },
];

const GLYPH_WAVE = ["---===+++", "=+=--==++", "++==--=+=", "///000///", "===+++---"];

/**
 * Igloo + KPR-inspired Pre-flight Initialization:
 * Displays real loading progress, ASCII glyph stream, optional audio unlock reticle,
 * and splits open like hangar shutter blades on launch.
 */
export default function Boot() {
  const { progress, active } = useProgress();
  const [shown, setShown] = useState(0);
  const [done, setDone] = useState(false);
  const [gone, setGone] = useState(false);
  const [audioWanted, setAudioWanted] = useState(false);
  const [glyphIdx, setGlyphIdx] = useState(0);
  const shownRef = useRef(0);

  useEffect(() => {
    if (done) return;
    const id = window.setInterval(() => setGlyphIdx((n) => (n + 1) % GLYPH_WAVE.length), 140);
    return () => clearInterval(id);
  }, [done]);

  useEffect(() => {
    let raf = 0;
    const step = () => {
      const target = progress;
      shownRef.current += (target - shownRef.current) * 0.14;
      if (Math.abs(target - shownRef.current) < 0.3) shownRef.current = target;
      setShown(shownRef.current);
      if (shownRef.current < target) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [progress]);

  useEffect(() => {
    const launch = () => {
      if (story.launched) return;
      story.launched = true;
      window.dispatchEvent(new Event("launched"));
      setDone(true);
      setTimeout(() => setGone(true), 1250);
    };
    if (progress >= 100 && !active) {
      const t = setTimeout(launch, 420);
      return () => clearTimeout(t);
    }
    const fallback = setTimeout(launch, 14000);
    return () => clearTimeout(fallback);
  }, [progress, active]);

  if (gone) return null;

  const pct = Math.min(100, Math.round(shown));

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-50 overflow-hidden ${done ? "pointer-events-none" : ""}`}
    >
      {/* Top & bottom shutter curtains */}
      <div
        className={`absolute inset-x-0 top-0 h-1/2 bg-[color:var(--color-basalt)] transition-transform duration-[1100ms] ease-[var(--ease-flight)] ${
          done ? "-translate-y-full" : "translate-y-0"
        }`}
      />
      <div
        className={`absolute inset-x-0 bottom-0 h-1/2 bg-[color:var(--color-basalt)] transition-transform duration-[1100ms] ease-[var(--ease-flight)] ${
          done ? "translate-y-full" : "translate-y-0"
        }`}
      />

      {/* Center horizon progress hairline */}
      <div
        className={`absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/10 transition-opacity duration-500 ${
          done ? "opacity-0" : "opacity-100"
        }`}
      >
        <div
          className="h-full origin-left bg-[color:var(--color-signal)] transition-transform duration-150"
          style={{ transform: `scaleX(${(pct / 100).toFixed(3)})` }}
        />
      </div>

      {/* Main responsive stacked layout: glyph/audio center + bottom checklist & counter */}
      <div className="relative flex h-full w-full flex-col justify-between px-[var(--gutter)] pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
        <div
          className={`flex flex-1 flex-col items-center justify-center gap-3 py-2 transition-[opacity,transform] duration-500 ease-[var(--ease-flight)] ${
            done ? "scale-95 opacity-0" : "opacity-100"
          }`}
        >
          <span className="t-data tracking-[0.22em] text-[color:var(--color-haze)] opacity-75">
            {GLYPH_WAVE[glyphIdx]}
          </span>
          <button
            type="button"
            onClick={() => {
              const on = flightAudio.toggle();
              setAudioWanted(on);
            }}
            className="pointer-events-auto group relative grid h-12 w-12 place-items-center rounded-full border border-white/25 bg-[rgba(14,23,28,0.55)] backdrop-blur-md transition-colors hover:border-[color:var(--color-signal)] sm:h-14 sm:w-14"
            aria-label={audioWanted ? "Disable sound" : "Click to enable sound"}
          >
            <span className="flex h-4 items-end gap-[3px]" aria-hidden="true">
              <span className={`block w-[2px] rounded-full bg-[color:var(--color-signal)] ${audioWanted ? "eq-bar-1 h-4" : "h-1.5 opacity-60"}`} />
              <span className={`block w-[2px] rounded-full bg-[color:var(--color-signal)] ${audioWanted ? "eq-bar-2 h-4" : "h-3 opacity-60"}`} />
              <span className={`block w-[2px] rounded-full bg-[color:var(--color-signal)] ${audioWanted ? "eq-bar-3 h-4" : "h-2 opacity-60"}`} />
            </span>
          </button>
          <span className="t-data text-center text-[0.68rem] tracking-[0.14em] text-[color:var(--color-haze)]">
            {audioWanted ? "AUDIO ARMED" : "CLICK TO ENABLE SOUND"}
          </span>
        </div>

        {/* Telemetry checklist + percentage */}
        <div
          className={`flex w-full flex-col gap-4 transition-[opacity,transform] duration-500 ease-[var(--ease-flight)] sm:gap-8 md:flex-row md:items-end md:justify-between ${
            done ? "scale-[0.985] opacity-0" : "opacity-100"
          }`}
        >
          <div>
            <p className="t-data mb-2.5 flex items-center gap-2.5 text-[color:var(--color-haze)] sm:mb-4">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[color:var(--color-signal)]" />
              <ScrambleText text="PRE-FLIGHT CHECK // 36.17° N 115.14° W" trigger="mount" duration={700} />
            </p>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1 sm:block sm:space-y-1.5">
              {CHECKS.map((c) => {
                const ok = shown >= c.at - 0.5;
                return (
                  <li key={c.label} className={`flex items-center gap-2.5 text-[0.88rem] transition-opacity duration-500 sm:gap-3 sm:text-[0.95rem] ${ok ? "opacity-100" : "opacity-35"}`}>
                    <span className="t-data text-[color:var(--hud)] opacity-60">{c.code}</span>
                    <span
                      className={`block h-2 w-2 rounded-full transition-colors duration-500 ${ok ? "bg-[color:var(--color-signal)] shadow-[0_0_8px_rgba(200,245,58,0.65)]" : "border border-[color:var(--hud)]"}`}
                    />
                    {c.label}
                  </li>
                );
              })}
            </ul>
          </div>
          <p className="t-display text-[clamp(3.2rem,min(15vw,18svh),13rem)] tabular-nums text-[color:var(--color-playa)]" aria-label={`${pct} percent loaded`}>
            {String(pct).padStart(2, "0")}
            <span className="align-top text-[0.35em] text-[color:var(--color-haze)]">%</span>
          </p>
        </div>
      </div>
    </div>
  );
}
