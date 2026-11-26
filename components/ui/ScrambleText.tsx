"use client";

import { useEffect, useRef, useState } from "react";

const GLYPHS = "01/+-#<>[]*";

/**
 * Igloo / KPR-inspired monospace glyph decode reveal.
 * Renders clean semantic text on SSR and respects prefers-reduced-motion.
 */
export default function ScrambleText({
  text,
  className = "",
  trigger = "view",
  delay = 0,
  duration = 520,
}: {
  text: string;
  className?: string;
  trigger?: "mount" | "view" | "always";
  delay?: number;
  duration?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(text);
  const ran = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    let timer = 0;

    const run = () => {
      if (ran.current && trigger !== "always") return;
      ran.current = true;
      const start = performance.now() + delay;
      const len = text.length;

      const step = (now: number) => {
        if (now < start) {
          raf = requestAnimationFrame(step);
          return;
        }
        const p = Math.min(1, (now - start) / duration);
        const locked = Math.floor(p * len);
        let out = "";
        for (let i = 0; i < len; i++) {
          const ch = text[i];
          if (i < locked || ch === " " || ch === "\n") {
            out += ch;
          } else {
            const idx = Math.floor((now * 0.04 + i * 3.7) % GLYPHS.length);
            out += GLYPHS[idx];
          }
        }
        setShown(out);
        if (p < 1) raf = requestAnimationFrame(step);
        else setShown(text);
      };
      raf = requestAnimationFrame(step);
    };

    if (trigger === "mount" || trigger === "always") {
      timer = window.setTimeout(run, 16);
    } else {
      const io = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            run();
            io.disconnect();
          }
        },
        { threshold: 0.2 },
      );
      io.observe(el);
      return () => {
        io.disconnect();
        cancelAnimationFrame(raf);
        clearTimeout(timer);
      };
    }

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [text, trigger, delay, duration]);

  return (
    <span ref={ref} className={className} aria-label={text}>
      {shown}
    </span>
  );
}
