"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { flightAudio } from "@/lib/flightAudio";
import { callouts, fades, story, type StageMode } from "../experience/story";

type Side = "left" | "right" | "up" | "down";

/** A label pinned to a 3D anchor. The camera rig moves it every frame. */
export function Callout({
  anchor,
  from,
  to,
  side = "left",
  mode,
  href,
  children,
}: {
  anchor: string;
  from: number;
  to: number;
  side?: Side;
  mode?: StageMode;
  href?: string;
  children: ReactNode;
}) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return;
    const reg = { el: el.current, anchor, from, to, mode };
    callouts.add(reg);
    return () => {
      callouts.delete(reg);
    };
  }, [anchor, from, to, mode]);

  const enter = () => {
    story.focusAnchor = anchor;
  };
  const leave = () => {
    if (story.focusAnchor === anchor) story.focusAnchor = null;
  };

  return (
    <div ref={el} className="callout" data-side={side} data-pref={side} style={{ visibility: "hidden" }}>
      <span className="absolute -left-[5px] -top-[5px] block h-[10px] w-[10px] rounded-full border-[1.5px] border-[color:var(--color-signal)] shadow-[0_0_0_5px_rgba(200,245,58,0.14)]" />
      <span className="callout__line" />
      {href ? (
        <a
          href={href}
          data-cursor="INSPECT"
          onPointerEnter={enter}
          onPointerLeave={leave}
          onClick={() => flightAudio.playTick("pin")}
          className="callout__label pointer-events-auto block no-underline transition-transform duration-300 hover:scale-[1.03]"
        >
          {children}
        </a>
      ) : (
        <div className="callout__label">{children}</div>
      )}
    </div>
  );
}

/** Copy that fades with the flight instead of scrolling past. */
export function FlightCopy({
  from,
  to,
  edge = 0.22,
  className = "",
  children,
  id,
}: {
  from: number;
  to: number;
  edge?: number;
  className?: string;
  children: ReactNode;
  id?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return;
    const reg = { el: el.current, from, to, edge };
    fades.add(reg);
    return () => {
      fades.delete(reg);
    };
  }, [from, to, edge]);
  return (
    <div ref={el} id={id} className={`pointer-events-none absolute inset-0 flex ${className}`} style={{ opacity: 0, visibility: "hidden" }}>
      {children}
    </div>
  );
}
