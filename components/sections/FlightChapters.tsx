"use client";

import { useEffect, useRef, useState } from "react";
import { company } from "@/lib/content";
import { CHAPTERS, FLIGHT_UNITS, story } from "../experience/story";
import { Callout, FlightCopy } from "../ui/Callout";
import { Arrow } from "../ui/Nav";
import ScrambleText from "../ui/ScrambleText";

/** Chamfered liquid-glass telemetry plate for 3D callouts */
function Tag({ code, title, children }: { code?: string; title: string; children?: React.ReactNode }) {
  return (
    <span className="chamfer-sm glass-hud block border border-white/15 px-3 py-1.5">
      {code && <span className="t-data mb-0.5 block text-[color:var(--color-signal)]">{code}</span>}
      <span className="block text-[0.92rem] font-semibold [font-stretch:112%] text-[color:var(--color-playa)]">{title}</span>
      {children && <span className="mt-0.5 hidden text-[0.8rem] leading-snug text-[color:var(--color-haze)] md:block">{children}</span>}
    </span>
  );
}

function Kicker({ children }: { children: React.ReactNode }) {
  return <p className="t-meta mb-4 flex items-center gap-2 text-[color:var(--color-haze)]">{children}</p>;
}

function LayerKicker({ n, label }: { n: number; label: string }) {
  return (
    <Kicker>
      <span className="t-data chamfer-sm border border-[color:var(--hud-line)] bg-[rgba(14,23,28,0.45)] px-2.5 py-0.5 text-[color:var(--color-signal)]">
        0{n} / 03
      </span>
      <ScrambleText text={label.toUpperCase()} className="t-data tracking-[0.12em]" trigger="view" />
    </Kicker>
  );
}

/** Drag across the hero & aircraft chapters to inspect the drone in 3D. */
function useDragInspect(ref: React.RefObject<HTMLElement | null>) {
  const [grabbing, setGrabbing] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let x0 = 0;
    let y0 = 0;
    let baseYaw = 0;
    let basePitch = 0;
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("a,button")) return;
      if (story.uSmooth > CHAPTERS.anatomy[1]) return;
      story.dragging = true;
      setGrabbing(true);
      x0 = e.clientX;
      y0 = e.clientY;
      baseYaw = story.dragYaw;
      basePitch = story.dragPitch;
    };
    const move = (e: PointerEvent) => {
      if (!story.dragging) return;
      story.dragYaw = Math.max(-1.25, Math.min(1.25, baseYaw + (e.clientX - x0) * 0.006));
      story.dragPitch = Math.max(-0.28, Math.min(0.28, basePitch + (e.clientY - y0) * 0.0028));
    };
    const up = () => {
      if (!story.dragging) return;
      story.dragging = false;
      setGrabbing(false);
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [ref]);

  return grabbing;
}

export default function FlightChapters() {
  const pin = useRef<HTMLDivElement>(null);
  const grabbing = useDragInspect(pin);

  const H = "t-display text-[clamp(2.05rem,min(7.4vw,10.4svh),7.4rem)]";
  const H2 = "t-title text-[clamp(1.7rem,min(4.6vw,7.4svh),4.2rem)]";
  const copyBox = "pointer-events-auto relative max-w-[min(38rem,100%)]";
  const left = "items-end px-[var(--gutter)] pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))] max-md:pt-28 md:items-center md:pt-16 md:pb-24";
  const reading = "items-end px-[var(--gutter)] pb-[max(8.75rem,calc(env(safe-area-inset-bottom)+7.5rem))] max-md:pt-28 md:items-end md:pt-20 md:pb-32";

  return (
    <section id="flight" aria-label="The flight" className="chapter" style={{ height: `${(FLIGHT_UNITS + 1) * 100}svh` }}>
      {/* scroll anchors for navigation and HUD layers */}
      <span id="top" className="absolute top-0" />
      <span id="aircraft" className="absolute" style={{ top: `${CHAPTERS.anatomy[0] * 100 + 55}svh` }} />
      <span id="propulsion" className="absolute" style={{ top: "250svh" }} />
      <span id="gnss" className="absolute" style={{ top: "320svh" }} />
      <span id="descent" className="absolute" style={{ top: "465svh" }} />
      <span id="readings" className="absolute" style={{ top: "630svh" }} />
      <span id="thermal" className="absolute" style={{ top: "795svh" }} />
      <span id="survey" className="absolute" style={{ top: "945svh" }} />

      <div
        ref={pin}
        data-cursor={grabbing ? "ORBITING" : "DRAG TO ORBIT"}
        className={`sticky top-0 h-[100svh] touch-pan-y overflow-hidden ${grabbing ? "cursor-grabbing" : "md:cursor-grab"}`}
      >
        {/* ---------------------------------------------------------- hero */}
        <FlightCopy from={-1} to={0.62} edge={0.3} className={left}>
          <div className="scrim-left" />
          <div className={copyBox}>
            <Kicker>
              <ScrambleText text={`BASE // ${company.bases.join(" · ").toUpperCase()}`} className="t-data text-[color:var(--color-signal)]" trigger="mount" />
            </Kicker>
            <h1 className={H}>Not just pretty pictures.</h1>
            <p className="t-lede mt-3 text-[color:var(--color-haze)] md:mt-5">
              {company.tagline} For construction, roofing, solar and property teams.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5 sm:gap-3 md:mt-7">
              <a href="#contact" className="btn" data-cursor="DISPATCH">
                Request a flight
                <span className="btn__icon" aria-hidden="true">
                  <Arrow />
                </span>
              </a>
              <a href="#readings" className="btn btn--ghost text-[color:var(--color-playa)]" data-cursor="EXPLORE">
                See what we capture
                <span className="btn__icon" aria-hidden="true">
                  <Arrow className="rotate-90" />
                </span>
              </a>
            </div>
          </div>
        </FlightCopy>
        <FlightCopy from={-1} to={0.28} edge={0.2} className="pointer-events-none items-end justify-center pb-6 md:justify-end md:pr-[var(--gutter)]">
          <p className="t-data hidden items-center gap-3 text-[color:var(--hud)] lg:flex">
            <span className="relative block h-8 w-px overflow-hidden bg-[color:var(--hud-line)]">
              <span className="scrollcue absolute inset-x-0 top-0 h-3 bg-[color:var(--color-signal)]" />
            </span>
            SCROLL TO FLY · HOLD SPACE TO PING
          </p>
        </FlightCopy>

        {/* ---------------------------------------------------------- aircraft */}
        <FlightCopy from={1.15} to={1.98} className={left}>
          <div className="scrim-left" />
          <div className={copyBox}>
            <Kicker>
              <span className="t-data text-[color:var(--color-signal)]">01</span>
              The aircraft
            </Kicker>
            <h2 className={H2}>Built to bring back evidence.</h2>
            <p className="t-body mt-5 text-[color:var(--color-haze)]">
              A stabilized gimbal carries a visual camera and a thermal imager, so roofs, panels and facades can be read two ways.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <a href="#propulsion" className="t-data chamfer-sm border border-[color:var(--hud-line)] bg-[rgba(14,23,28,0.45)] px-3 py-1.5 text-[color:var(--color-playa)] no-underline backdrop-blur-sm transition-colors hover:border-[color:var(--color-signal)] hover:text-[color:var(--color-signal)]">
                02 Propulsion
              </a>
              <a href="#gnss" className="t-data chamfer-sm border border-[color:var(--hud-line)] bg-[rgba(14,23,28,0.45)] px-3 py-1.5 text-[color:var(--color-playa)] no-underline backdrop-blur-sm transition-colors hover:border-[color:var(--color-signal)] hover:text-[color:var(--color-signal)]">
                03 Positioning
              </a>
              <span className="t-meta hidden pl-2 text-[color:var(--hud)] md:inline">Drag anywhere to orbit aircraft</span>
            </div>
          </div>
        </FlightCopy>
        <FlightCopy from={2.2} to={2.75} className={left}>
          <div className="scrim-left" />
          <div className={copyBox}>
            <Kicker>
              <span className="t-data text-[color:var(--color-signal)]">02</span>
              Safety first
            </Kicker>
            <h2 className={H2}>We fly when it&rsquo;s safe to fly.</h2>
            <p className="t-body mt-5 text-[color:var(--color-haze)]">
              If high winds, rain or poor visibility prevent a safe flight, we reschedule at the earliest available window, with no penalty.
            </p>
          </div>
        </FlightCopy>
        <FlightCopy from={2.95} to={3.42} className={left}>
          <div className="scrim-left" />
          <div className={copyBox}>
            <Kicker>
              <span className="t-data text-[color:var(--color-signal)]">03</span>
              Consistency
            </Kicker>
            <h2 className={H2}>Every visit comparable to the last.</h2>
            <p className="t-body mt-5 text-[color:var(--color-haze)]">
              For most commercial developments we recommend weekly or bi-weekly flights: a consistent record for stakeholders, investors and dispute protection.
            </p>
          </div>
        </FlightCopy>
        <FlightCopy from={3.65} to={4.12} className={left}>
          <div className="scrim-left" />
          <div className={copyBox}>
            <Kicker>
              <span className="t-data text-[color:var(--color-signal)]">04</span>
              Credentials
            </Kicker>
            <ul className="space-y-3">
              {company.credentials.map((c) => (
                <li key={c} className={`${H2} flex items-start gap-4`}>
                  <span className="mt-[0.32em] block h-3 w-3 shrink-0 rounded-full bg-[color:var(--color-signal)]" aria-hidden="true" />
                  {c}.
                </li>
              ))}
            </ul>
          </div>
        </FlightCopy>

        {/* ---------------------------------------------------------- descent */}
        <FlightCopy from={4.45} to={5.6} className={left}>
          <div className="scrim-left" />
          <div className={copyBox}>
            <Kicker>
              <span className="t-data text-[color:var(--color-signal)]">DESCENT // MOJAVE BASIN</span>
            </Kicker>
            <h2 className={H}>The whole site, without walking it.</h2>
            <p className="t-lede mt-6 text-[color:var(--color-haze)]">
              One flight gives investors, managers and owners a clear view of what&rsquo;s happening on the ground.
            </p>
          </div>
        </FlightCopy>

        {/* ---------------------------------------------------------- readings */}
        <FlightCopy from={6.1} to={7.32} className={reading}>
          <div className="scrim-low" />
          <div className={copyBox}>
            <LayerKicker n={1} label="Visual" />
            <h2 className={H2}>Progress you can show investors.</h2>
            <p className="t-body mt-4 text-[color:var(--color-haze)]">
              Clear, consistent imagery documents each stage, from the pre-construction baseline onward.
            </p>
          </div>
        </FlightCopy>
        <FlightCopy from={7.55} to={8.72} edge={0.14} className={reading}>
          <div className="scrim-low" />
          <div className={copyBox}>
            <LayerKicker n={2} label="Thermal" />
            <h2 className={H2}>Heat shows what the eye can&rsquo;t.</h2>
            <p className="t-body mt-4 text-[color:var(--color-haze)]">
              Thermal imaging finds malfunctioning solar cells and moisture in roofing before they become expensive problems.
            </p>
          </div>
        </FlightCopy>
        <FlightCopy from={9.12} to={10.4} edge={0.18} className={`${reading} md:pb-36`}>
          <div className="scrim-left !bg-[radial-gradient(90%_70%_at_0%_100%,rgba(231,233,228,0.88),rgba(231,233,228,0)_65%)]" />
          <div className={`${copyBox} text-[color:var(--color-ink)]`}>
            <p className="t-meta mb-4 flex items-center gap-2 text-[color:var(--color-ink-soft)]">
              <span className="t-data chamfer-sm border border-[color:var(--color-ink)]/25 px-2.5 py-0.5">03 / 03</span>
              MAPPING
            </p>
            <h2 className={H2}>Measured, not just photographed.</h2>
            <p className="t-body mt-4 text-[color:var(--color-ink-soft)]">
              3D mapping data, and Matterport ground monitoring that gives stakeholders a digital replica of the site.
            </p>
            <p className="t-meta mt-5 text-[color:var(--color-ink-soft)]">Illustrative site. Readings are simulated to show what each layer reveals.</p>
          </div>
        </FlightCopy>
      </div>

      {/* callouts live in a fixed layer above the stage */}
      <div className="pointer-events-none fixed inset-0 z-[3] overflow-hidden" aria-hidden="true">
        <Callout anchor="Drone:Anchor_Gimbal" from={1.45} to={2.02} side="right" href="#aircraft">
          <Tag code="PAYLOAD // 01" title="Dual-sensor gimbal">Visual and thermal on one stabilized mount</Tag>
        </Callout>
        <Callout anchor="Drone:Anchor_Prop" from={2.28} to={2.72} side="down" href="#propulsion">
          <Tag code="DRIVE // 02" title="Propulsion" />
        </Callout>
        <Callout anchor="Drone:Anchor_GNSS" from={2.98} to={3.4} side="right" href="#gnss">
          <Tag code="NAV // 03" title="Satellite positioning" />
        </Callout>
        <Callout anchor="Anchor_Construction" from={6.25} to={7.3} side="right">
          <Tag code="SITE // 01" title="Upper slab in progress">Compare against last week&rsquo;s flight</Tag>
        </Callout>
        <Callout anchor="Anchor_Crane" from={6.4} to={7.25} side="left">
          <Tag title="Tower crane" />
        </Callout>
        <Callout anchor="Anchor_HotPanel" from={7.92} to={8.38} side="right">
          <Tag code="ANOMALY // IR" title="Hot cell">One panel running far above its neighbours</Tag>
        </Callout>
        <Callout anchor="Anchor_RoofLeak" from={8.5} to={8.9} side="right">
          <Tag code="MOISTURE // IR" title="Cool patch">Possible trapped moisture under the roof</Tag>
        </Callout>
      </div>
    </section>
  );
}
