"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect } from "react";
import { FLIGHT_UNITS, setStageMode, story } from "../experience/story";

declare global {
  interface Window {
    __lenis?: Lenis;
  }
}

/** Smooth scroll + deterministic scroll→flight & stage-mode sync. Renders nothing. */
export default function FlightController() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    story.reducedMotion = reduced;
    if (process.env.NODE_ENV !== "production") (window as unknown as { __story: typeof story }).__story = story;
    document.documentElement.dataset.stage = story.mode;

    const flightEl = document.getElementById("flight");
    const workEl = document.getElementById("work");
    const contactEl = document.getElementById("contact");

    const syncState = () => {
      const vh = window.innerHeight || 1;
      const docMax = Math.max(1, document.documentElement.scrollHeight - vh);
      story.pageProgress = Math.min(1, Math.max(0, window.scrollY / docMax));

      if (flightEl) {
        const rect = flightEl.getBoundingClientRect();
        const span = Math.max(1, flightEl.offsetHeight - vh);
        const p = Math.min(1, Math.max(0, -rect.top / span));
        story.u = p * FLIGHT_UNITS;
      }

      if (contactEl && workEl) {
        const contactTop = contactEl.getBoundingClientRect().top;
        const workTop = workEl.getBoundingClientRect().top;
        if (contactTop < vh) {
          setStageMode("contact");
          story.contact = Math.min(1, Math.max(0, (vh - contactTop) / Math.max(1, contactEl.offsetHeight)));
        } else if (workTop <= 1) {
          setStageMode("hidden");
        } else {
          setStageMode("flight");
        }
      }
    };

    let lenis: Lenis | undefined;
    let tick: ((t: number) => void) | undefined;
    if (!reduced) {
      lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, touchMultiplier: 1.3 });
      lenis.on("scroll", (e: { velocity?: number }) => {
        story.scrollVel = e.velocity ?? 0;
        syncState();
        ScrollTrigger.update();
      });
      tick = (t: number) => lenis!.raf(t * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      window.__lenis = lenis;
      if (!story.launched) lenis.stop();
    } else {
      window.addEventListener("scroll", syncState, { passive: true });
    }

    syncState();
    story.uSmooth = story.u;
    story.initialized = true;

    const onLaunch = () => {
      lenis?.start();
      syncState();
    };
    window.addEventListener("launched", onLaunch);

    // Keep native scrollbar drags or hash jumps synced too
    const onNativeScroll = () => syncState();
    window.addEventListener("scroll", onNativeScroll, { passive: true });

    // In-page links fly instead of jumping
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute("href")!;
      const el = id.length > 1 ? document.querySelector<HTMLElement>(id) : null;
      if (!el) return;
      e.preventDefault();
      const offset = Number(a.dataset.offset ?? 0);
      if (lenis) lenis.scrollTo(el, { offset, duration: 2.0, easing: (t) => 1 - Math.pow(1 - t, 4) });
      else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + offset });
      history.replaceState(null, "", id);
    };
    document.addEventListener("click", onClick);

    const onPointer = (e: PointerEvent) => {
      story.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      story.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    const ro = new ResizeObserver(() => {
      syncState();
      ScrollTrigger.refresh();
    });
    ro.observe(document.body);

    return () => {
      if (tick) gsap.ticker.remove(tick);
      lenis?.destroy();
      window.removeEventListener("scroll", syncState);
      window.removeEventListener("scroll", onNativeScroll);
      window.removeEventListener("launched", onLaunch);
      document.removeEventListener("click", onClick);
      window.removeEventListener("pointermove", onPointer);
      ro.disconnect();
    };
  }, []);

  return null;
}
