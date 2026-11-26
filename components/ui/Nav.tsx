"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { company } from "@/lib/content";
import { story } from "../experience/story";

const LINKS = [
  { href: "#aircraft", label: "Aircraft" },
  { href: "#readings", label: "Readings" },
  { href: "#work", label: "Work" },
  { href: "#process", label: "Process" },
  { href: "#faq", label: "FAQ" },
];

export default function Nav() {
  const [open, setOpen] = useState(false);
  const [onPaper, setOnPaper] = useState(false);
  const [onSurvey, setOnSurvey] = useState(false);
  const [solid, setSolid] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const flight = document.getElementById("flight");
    const paperEls = [...document.querySelectorAll<HTMLElement>("[data-theme='paper']")];
    const sync = () => {
      setSolid(!!flight && window.scrollY > flight.offsetHeight - window.innerHeight * 0.98);
      const y = 32;
      setOnPaper(
        paperEls.some((el) => {
          const r = el.getBoundingClientRect();
          return r.top <= y && r.bottom >= y;
        }),
      );
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync, { passive: true });
    window.addEventListener("launched", sync);
    const io = new IntersectionObserver(sync, { threshold: [0, 0.01, 0.99, 1], rootMargin: "0px 0px -95% 0px" });
    paperEls.forEach((el) => io.observe(el));
    return () => {
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("launched", sync);
      io.disconnect();
    };
  }, []);

  useEffect(() => {
    const syncLayer = () => setOnSurvey(story.mode === "flight" && story.telemetry.layer === 2);
    syncLayer();
    window.addEventListener("stage-layer", syncLayer);
    window.addEventListener("stage-mode", syncLayer);
    return () => {
      window.removeEventListener("stage-layer", syncLayer);
      window.removeEventListener("stage-mode", syncLayer);
    };
  }, []);

  // Mission scroll progress hairline along header bottom edge
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${story.pageProgress.toFixed(4)})`;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (open) window.__lenis?.stop();
    else window.__lenis?.start();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const lightSurface = onPaper || onSurvey;
  const ink = lightSurface && !open;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-[color,background-color,backdrop-filter] duration-200 ${ink ? "text-[color:var(--color-ink)]" : "text-[color:var(--color-playa)]"} ${(solid || lightSurface) && !open ? (lightSurface ? "bg-[rgba(231,233,228,0.88)] backdrop-blur-md" : "bg-[rgba(22,28,32,0.82)] backdrop-blur-md") : ""
        }`}
    >
      <div className="flex items-center justify-between px-[var(--gutter)] py-3 md:py-5">
        <a href="#top" className="flex items-center gap-2.5 no-underline" aria-label="DroneFuze, back to top">
          <Image src="/Logo-2.png" alt="" width={28} height={28} priority className="h-7 w-7" />
          <span className="text-[1.05rem] font-bold [font-stretch:120%] tracking-[-0.01em]">{company.name}</span>
        </a>

        <nav aria-label="Main" className="hidden items-center gap-8 lg:flex">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="link-underline text-[0.9rem] no-underline opacity-80 transition-opacity hover:opacity-100">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <a href="#contact" className={`btn hidden !py-2.5 !text-[0.85rem] sm:inline-flex ${ink ? "[--btn-bg:var(--color-ink)] [--btn-fg:var(--color-playa)]" : ""}`}>
            Request a flight
            <span className="btn__icon !h-6 !w-6" aria-hidden="true">
              <Arrow />
            </span>
          </a>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="menu"
            className="grid h-11 w-11 place-items-center rounded-full border border-current/30 lg:hidden"
          >
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
            <span className="relative block h-3 w-5" aria-hidden="true">
              <span className={`absolute left-0 h-px w-5 bg-current transition-transform duration-500 ${open ? "top-1.5 rotate-45" : "top-0"}`} />
              <span className={`absolute left-0 h-px w-5 bg-current transition-transform duration-500 ${open ? "top-1.5 -rotate-45" : "top-3"}`} />
            </span>
          </button>
        </div>
      </div>

      {/* Mission scroll progress hairline */}
      <div className={`pointer-events-none h-[1.5px] w-full ${ink ? "bg-black/5" : "bg-white/5"}`}>
        <div
          ref={progressRef}
          className={`h-full origin-left transition-colors duration-500 ${ink ? "bg-[color:var(--color-ink)]" : "bg-[color:var(--color-signal)]"}`}
          style={{ transform: "scaleX(0)" }}
        />
      </div>

      <div
        id="menu"
        className={`fixed inset-0 -z-10 flex flex-col justify-between overflow-y-auto bg-[color:var(--color-basalt)] px-[var(--gutter)] pb-8 pt-24 transition-[opacity,visibility] duration-500 sm:justify-end sm:pb-10 lg:hidden ${open ? "visible opacity-100" : "invisible opacity-0"
          }`}
      >
        <nav aria-label="Mobile">
          <ul className="space-y-1">
            {[...LINKS, { href: "#contact", label: "Contact" }].map((l, i) => (
              <li
                key={l.href}
                style={{ transitionDelay: open ? `${80 + i * 45}ms` : "0ms" }}
                className={`transition-[opacity,transform] duration-700 ease-[var(--ease-flight)] ${open ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
              >
                <a href={l.href} onClick={() => setOpen(false)} className="t-display block py-1.5 text-[clamp(1.75rem,min(9.5vw,7.2svh),3.8rem)] text-[color:var(--color-playa)] no-underline">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="t-meta mt-10 flex flex-wrap gap-x-6 gap-y-2 text-[color:var(--color-haze)]">
          <a href={company.phoneHref} className="no-underline">{company.phone}</a>
          <a href={`mailto:${company.email}`} className="no-underline">{company.email}</a>
        </div>
      </div>
    </header>
  );
}

export function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true" className={className}>
      <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
