"use client";

import { useEffect, useRef } from "react";

/**
 * Lusion / KPR-inspired desktop reticle cursor that reacts to `[data-cursor]` targets
 * without React re-renders per mousemove. Hidden on touch devices and reduced motion.
 */
export default function Cursor() {
  const wrap = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const w = wrap.current;
    const r = ring.current;
    const l = labelRef.current;
    if (!w || !r || !l) return;

    let tx = -100;
    let ty = -100;
    let x = -100;
    let y = -100;
    let activeLabel = "";
    let interactive = false;
    let down = false;
    let visible = false;
    let raf = 0;

    const updateContext = (target: EventTarget | null) => {
      const el = target instanceof HTMLElement ? target : null;
      const custom = el?.closest<HTMLElement>("[data-cursor]");
      const linkBtn = el?.closest<HTMLElement>("a,button,[role='slider'],[role='tab']");
      const nextLabel = custom?.dataset.cursor ?? "";
      const nextInteractive = !!(custom || linkBtn);

      if (nextLabel !== activeLabel) {
        activeLabel = nextLabel;
        l.textContent = nextLabel;
        l.style.opacity = nextLabel ? "1" : "0";
      }
      if (nextInteractive !== interactive) {
        interactive = nextInteractive;
        r.dataset.active = nextInteractive ? "true" : "false";
      }
    };

    const onMove = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      if (!visible) {
        x = tx;
        y = ty;
        visible = true;
        w.style.opacity = "1";
      }
      updateContext(e.target);
    };

    const onDown = () => {
      down = true;
      r.dataset.down = "true";
    };
    const onUp = () => {
      down = false;
      r.dataset.down = "false";
    };
    const onLeave = () => {
      visible = false;
      w.style.opacity = "0";
    };

    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!visible) return;
      x += (tx - x) * 0.22;
      y += (ty - y) * 0.22;
      const scale = down ? 0.84 : interactive ? 1.38 : 1;
      w.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      r.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return (
    <div
      ref={wrap}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[60] hidden opacity-0 transition-opacity duration-300 [@media(hover:hover)_and_(pointer:fine)]:block"
    >
      <div
        ref={ring}
        data-active="false"
        data-down="false"
        className="relative h-7 w-7 rounded-full border border-[rgba(200,245,58,0.65)] transition-[border-color,background-color] duration-200 data-[active=true]:border-[color:var(--color-signal)] data-[active=true]:bg-[rgba(200,245,58,0.08)]"
        style={{ transform: "translate(-50%, -50%)" }}
      >
        <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--color-signal)]" />
      </div>
      <span
        ref={labelRef}
        className="t-data absolute left-6 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-[rgba(14,23,28,0.82)] px-2.5 py-0.5 text-[0.65rem] text-[color:var(--color-signal)] opacity-0 backdrop-blur-sm transition-opacity duration-200"
      />
    </div>
  );
}
