"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef, useState } from "react";
import { operations } from "@/lib/content";
import ScrambleText from "../ui/ScrambleText";

/** The job as a flight path: the line draws as you read, the aircraft lights up each leg. */
export default function Operations() {
  const root = useRef<HTMLElement>(null);
  const path = useRef<SVGPathElement>(null);
  const craft = useRef<SVGGElement>(null);
  const [activeLeg, setActiveLeg] = useState(0);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const p = path.current;
    const c = craft.current;
    if (!p || !c || !root.current) return;
    const len = p.getTotalLength();
    p.style.strokeDasharray = `${len}`;
    p.style.strokeDashoffset = `${len}`;
    const state = { t: 0 };
    const place = () => {
      const at = p.getPointAtLength(state.t * len);
      const ahead = p.getPointAtLength(Math.min(len, state.t * len + 1));
      const ang = (Math.atan2(ahead.y - at.y, ahead.x - at.x) * 180) / Math.PI;
      c.setAttribute("transform", `translate(${at.x} ${at.y}) rotate(${ang + 90})`);
      p.style.strokeDashoffset = `${len * (1 - state.t)}`;
      const leg = state.t < 0.25 ? 0 : state.t < 0.55 ? 1 : state.t < 0.84 ? 2 : 3;
      setActiveLeg((prev) => (prev === leg ? prev : leg));
    };
    place();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      state.t = 1;
      place();
      return;
    }
    const tw = gsap.to(state, {
      t: 1,
      ease: "none",
      onUpdate: place,
      scrollTrigger: { trigger: root.current, start: "top 72%", end: "bottom 75%", scrub: 0.55 },
    });
    return () => {
      tw.scrollTrigger?.kill();
      tw.kill();
    };
  }, []);

  return (
    <section ref={root} id="process" data-theme="paper" aria-labelledby="process-title" className="paper relative z-[4] overflow-hidden border-t border-[color:var(--color-ink)]/12 px-[var(--gutter)] py-28 md:py-40">
      <div className="mx-auto max-w-[1400px]">
        <div className="t-data mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[color:var(--color-ink)]/12 pb-3 text-[color:var(--color-ink-soft)]">
          <ScrambleText text="05 // FLIGHT PROTOCOL" trigger="view" />
          <span>+ 4 MISSION PHASES +</span>
        </div>

        <div className="grid gap-6 md:grid-cols-12">
          <h2 id="process-title" className="t-display text-[clamp(2.6rem,6.4vw,6rem)] md:col-span-8">
            From brief to delivery.
          </h2>
          <p className="t-body self-end text-[color:var(--color-ink-soft)] md:col-span-4">
            Every job runs the same four legs, so you always know what happens next and when the files land.
          </p>
        </div>

        <div className="relative mt-16 md:mt-24">
          <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="absolute inset-x-0 top-0 hidden h-[120px] w-full md:block" aria-hidden="true">
            <path d="M8 60 C 150 10, 260 110, 400 60 S 650 10, 800 60 S 1050 110, 1192 60" fill="none" stroke="rgba(14,23,28,0.14)" strokeWidth="1.5" strokeDasharray="4 6" />
            <path ref={path} d="M8 60 C 150 10, 260 110, 400 60 S 650 10, 800 60 S 1050 110, 1192 60" fill="none" stroke="#0e171c" strokeWidth="1.6" />
            <g ref={craft}>
              <g transform="translate(-11 -11)">
                <circle cx="4" cy="4" r="3.5" fill="none" stroke="#0e171c" strokeWidth="1.2" />
                <circle cx="18" cy="4" r="3.5" fill="none" stroke="#0e171c" strokeWidth="1.2" />
                <circle cx="4" cy="18" r="3.5" fill="none" stroke="#0e171c" strokeWidth="1.2" />
                <circle cx="18" cy="18" r="3.5" fill="none" stroke="#0e171c" strokeWidth="1.2" />
                <path d="M6.5 6.5 L15.5 15.5 M15.5 6.5 L6.5 15.5" stroke="#0e171c" strokeWidth="1.6" />
                <rect x="8" y="7.5" width="6" height="7" rx="2" fill="#c8f53a" stroke="#0e171c" strokeWidth="1.2" />
              </g>
            </g>
          </svg>

          <ol className="relative grid gap-12 md:grid-cols-4 md:gap-8 md:pt-[150px]">
            {operations.map((o, i) => {
              const reached = i <= activeLeg;
              const current = i === activeLeg;
              return (
                <li
                  key={o.step}
                  className={`relative pl-12 transition-[opacity,transform] duration-500 ease-[var(--ease-flight)] md:pl-0 ${
                    reached ? "translate-y-0 opacity-100" : "md:translate-y-2 md:opacity-45"
                  }`}
                >
                  <span className="absolute left-[11px] top-2 bottom-[-3rem] w-px bg-[color:var(--color-ink)]/15 last:hidden md:hidden" aria-hidden="true" />
                  <span
                    className={`t-data chamfer-sm absolute left-0 top-0 grid h-7 w-7 place-items-center border transition-colors duration-300 md:static md:mb-6 md:inline-grid ${
                      current
                        ? "border-[color:var(--color-ink)] bg-[color:var(--color-signal)] font-semibold text-[color:var(--color-ink)]"
                        : reached
                          ? "border-[color:var(--color-ink)] bg-[color:var(--color-ink)] text-[color:var(--color-playa)]"
                          : "border-[color:var(--color-ink)]/30 bg-transparent text-[color:var(--color-ink)]"
                    }`}
                  >
                    0{i + 1}
                  </span>
                  <p className="t-title text-[clamp(1.9rem,2.6vw,2.6rem)]">{o.step}</p>
                  <p className="mt-3 text-[1.05rem] font-semibold">{o.title}</p>
                  <p className="t-body mt-2 text-[color:var(--color-ink-soft)]">{o.body}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
