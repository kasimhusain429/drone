"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useId, useRef, useState } from "react";
import { company, faqs } from "@/lib/content";
import { flightAudio } from "@/lib/flightAudio";
import ScrambleText from "../ui/ScrambleText";

export default function Briefing() {
  const [open, setOpen] = useState<number | null>(0);
  const root = useRef<HTMLElement>(null);
  const base = useId();

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    if (!root.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.from("[data-faq-row]", {
        y: 20,
        opacity: 0,
        duration: 0.65,
        stagger: 0.07,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: root.current, start: "top 72%", once: true },
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} id="faq" data-theme="paper" aria-labelledby="faq-title" className="paper relative z-[4] px-[var(--gutter)] py-28 md:py-40">
      <div className="mx-auto max-w-[1400px]">
        <div className="t-data mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[color:var(--color-ink)]/12 pb-3 text-[color:var(--color-ink-soft)]">
          <ScrambleText text="07 // PRE-FLIGHT BRIEFING" trigger="view" />
          <span>+ OPERATIONS FAQ +</span>
        </div>

        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-32">
              <h2 id="faq-title" className="t-display text-[clamp(2.6rem,5.6vw,5.2rem)]">
                Before you book.
              </h2>
              <p className="t-body mt-6 text-[color:var(--color-ink-soft)]">
                The questions clients ask most. Anything else, call{" "}
                <a href={company.phoneHref} className="link-underline font-semibold text-[color:var(--color-ink)] no-underline">
                  {company.phone}
                </a>
                .
              </p>
            </div>
          </div>
          <ul className="lg:col-span-7">
            {faqs.map((f, i) => {
              const isOpen = open === i;
              return (
                <li key={f.q} data-faq-row className="border-t border-[color:var(--color-ink)]/15 last:border-b">
                  <h3>
                    <button
                      id={`${base}-q${i}`}
                      aria-expanded={isOpen}
                      aria-controls={`${base}-a${i}`}
                      onClick={() => {
                        flightAudio.playTick("pin");
                        setOpen(isOpen ? null : i);
                      }}
                      className="flex w-full items-center justify-between gap-6 py-6 text-left text-[1.15rem] font-semibold [font-stretch:108%] md:text-[1.3rem]"
                    >
                      {f.q}
                      <span
                        aria-hidden="true"
                        className={`relative block h-8 w-8 shrink-0 rounded-full border border-[color:var(--color-ink)]/25 transition-colors duration-300 ${isOpen ? "bg-[color:var(--color-ink)]" : ""}`}
                      >
                        <span className={`absolute left-1/2 top-1/2 h-px w-3 -translate-x-1/2 -translate-y-1/2 ${isOpen ? "bg-[color:var(--color-playa)]" : "bg-[color:var(--color-ink)]"}`} />
                        <span
                          className={`absolute left-1/2 top-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 transition-transform duration-500 ease-[var(--ease-flight)] ${isOpen ? "scale-y-0 bg-[color:var(--color-playa)]" : "bg-[color:var(--color-ink)]"}`}
                        />
                      </span>
                    </button>
                  </h3>
                  <div
                    id={`${base}-a${i}`}
                    role="region"
                    aria-labelledby={`${base}-q${i}`}
                    className={`grid transition-[grid-template-rows] duration-500 ease-[var(--ease-flight)] ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                  >
                    <div className="overflow-hidden">
                      <p className="t-body pb-7 pr-12 text-[color:var(--color-ink-soft)]">{f.a}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
