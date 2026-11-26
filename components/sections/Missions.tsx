"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { commercial, residential, type Media, type Service } from "@/lib/content";
import { flightAudio } from "@/lib/flightAudio";
import ScrambleText from "../ui/ScrambleText";

const SETS = { commercial, residential } as const;
type SetKey = keyof typeof SETS;

const SOLAR_STILL: Media = {
  type: "image",
  src: "/media/img/thermal-demo.webp",
  alt: "Simulated thermal view of a rooftop solar array with one overheating panel",
};

function Plate({
  media,
  simulated,
  thermalOverlay = false,
  split = 52,
  filterId,
}: {
  media: Media;
  simulated: boolean;
  thermalOverlay?: boolean;
  split?: number;
  filterId?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [prog, setProg] = useState(0);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.25 });
    io.observe(v);
    const onTime = () => {
      if (v.duration > 0) setProg(v.currentTime / v.duration);
    };
    v.addEventListener("timeupdate", onTime);
    return () => {
      io.disconnect();
      v.removeEventListener("timeupdate", onTime);
    };
  }, [media.src]);

  const showThermalSplit = thermalOverlay && media.type === "image" && !simulated;

  return (
    <div className="absolute inset-0" data-cursor={media.type === "video" ? "LIVE LOOP" : showThermalSplit ? "IR | VIS" : undefined}>
      {media.type === "video" ? (
        <>
          <video
            ref={ref}
            src={media.src}
            poster={media.poster}
            muted
            loop
            playsInline
            preload="none"
            aria-label={media.alt}
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-white/15">
            <div className="h-full origin-left bg-[color:var(--color-signal)]" style={{ transform: `scaleX(${prog.toFixed(3)})` }} />
          </div>
        </>
      ) : (
        <>
          <Image src={media.src} alt={media.alt} fill sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover" />
          {showThermalSplit && filterId && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{ clipPath: `inset(0 ${(100 - split).toFixed(1)}% 0 0)` }}
              aria-hidden="true"
            >
              <Image
                src={media.src}
                alt=""
                fill
                sizes="(min-width: 1024px) 60vw, 100vw"
                className="object-cover"
                style={{ filter: `url(#${filterId}) contrast(1.18)` }}
              />
            </div>
          )}
        </>
      )}

      {simulated && (
        <>
          <span className="t-data chamfer-sm absolute left-2.5 top-5 bg-[rgba(14,23,28,0.8)] px-2.5 py-1 text-[color:var(--color-playa)] backdrop-blur-sm sm:left-3 sm:top-6 sm:px-3">
            Simulated reading
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-[49.5%] top-[47%] -translate-x-1/2 -translate-y-1/2"
          >
            <span className="pulse-ring block h-8 w-8 rounded-full border border-[color:var(--color-signal)]" />
            <span className="absolute left-1/2 top-1/2 block h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--color-signal)]" />
          </span>
        </>
      )}
      {showThermalSplit && (
        <span className="t-data chamfer-sm pointer-events-none absolute left-2.5 top-5 bg-[rgba(14,23,28,0.82)] px-2.5 py-1 text-[color:var(--color-signal)] backdrop-blur-sm sm:left-3 sm:top-6 sm:px-3">
          Simulated thermal overlay
        </span>
      )}
    </div>
  );
}

export default function Missions() {
  const [set, setSet] = useState<SetKey>("commercial");
  const [active, setActive] = useState(0);
  const [frame, setFrame] = useState(0);
  const [wipeKey, setWipeKey] = useState(0);
  const [prev, setPrev] = useState<{ media: Media; simulated: boolean } | null>(null);
  const [thermalMode, setThermalMode] = useState(false);
  const [split, setSplit] = useState(52);
  const [draggingSplit, setDraggingSplit] = useState(false);
  const viewerRef = useRef<HTMLDivElement>(null);
  const tabsId = useId();
  const filterId = useId().replace(/:/g, "");

  const services = SETS[set];
  const svc: Service = services[Math.min(active, services.length - 1)];
  const gallery = svc.media.length ? svc.media : [SOLAR_STILL];
  const media = gallery[Math.min(frame, gallery.length - 1)];
  const simulated = svc.media.length === 0;
  const canSplit = !!(svc.thermal && media.type === "image" && !simulated);

  const keep = () => setPrev({ media, simulated });
  const choose = (i: number) => {
    if (i === active) return;
    flightAudio.playTick("pin");
    keep();
    setActive(i);
    setFrame(0);
    setThermalMode(false);
    setWipeKey((k) => k + 1);
  };
  const chooseSet = (k: SetKey) => {
    if (k === set) return;
    flightAudio.playTick("layer");
    keep();
    setSet(k);
    setActive(0);
    setFrame(0);
    setThermalMode(false);
    setWipeKey((n) => n + 1);
  };
  const chooseFrame = (i: number) => {
    if (i === frame) return;
    flightAudio.playTick("pin");
    keep();
    setFrame(i);
    setThermalMode(false);
    setWipeKey((n) => n + 1);
  };

  useEffect(() => {
    if (!draggingSplit) return;
    const onMove = (e: PointerEvent) => {
      const box = viewerRef.current?.getBoundingClientRect();
      if (!box) return;
      const pct = Math.min(92, Math.max(8, ((e.clientX - box.left) / box.width) * 100));
      setSplit(pct);
    };
    const onUp = () => setDraggingSplit(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [draggingSplit]);

  const viewer = (
    <>
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[color:var(--color-ink-soft)]">
        <p className="t-data uppercase">
          <ScrambleText text={`${set.toUpperCase()} // ${svc.title.toUpperCase()}`} trigger="always" duration={360} />
        </p>
        {canSplit && (
          <button
            type="button"
            onClick={() => {
              flightAudio.playTick("layer");
              setThermalMode((v) => !v);
            }}
            aria-pressed={thermalMode}
            data-cursor="THERMAL"
            className="t-data chamfer-sm inline-flex items-center gap-2 border border-[color:var(--color-ink)]/25 px-3 py-1.5 text-[color:var(--color-ink)] transition-colors hover:border-[color:var(--color-ink)] aria-pressed:border-[color:var(--color-ink)] aria-pressed:bg-[color:var(--color-ink)] aria-pressed:text-[color:var(--color-signal)]"
          >
            <span className={`block h-1.5 w-1.5 rounded-full ${thermalMode ? "bg-[color:var(--color-signal)]" : "bg-[color:var(--color-thermal)]"}`} />
            {thermalMode ? "Hide thermal split" : "Simulate thermal split"}
          </button>
        )}
      </div>

      {/* KPR-inspired chamfered folder cutout viewer */}
      <div
        ref={viewerRef}
        className="chamfer-folder group relative aspect-[16/10] select-none overflow-hidden bg-[color:var(--color-ink)]"
      >
        {prev && <Plate media={prev.media} simulated={prev.simulated} />}
        <div key={wipeKey} className={`absolute inset-0 ${wipeKey ? "plate-wipe" : ""}`}>
          <Plate media={media} simulated={simulated} thermalOverlay={thermalMode} split={split} filterId={filterId} />
        </div>

        {canSplit && thermalMode && (
          <div
            role="slider"
            tabIndex={0}
            data-cursor="DRAG SPLIT"
            aria-label="Thermal comparison split position"
            aria-valuemin={8}
            aria-valuemax={92}
            aria-valuenow={Math.round(split)}
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingSplit(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") setSplit((s) => Math.max(8, s - 4));
              if (e.key === "ArrowRight") setSplit((s) => Math.min(92, s + 4));
            }}
            className="touch-none absolute inset-y-0 z-10 w-10 -translate-x-1/2 cursor-ew-resize"
            style={{ left: `${split}%` }}
          >
            <span className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-[color:var(--color-signal)] shadow-[0_0_16px_rgba(200,245,58,0.8)]" />
            <span className="t-data chamfer-sm absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap bg-[color:var(--color-ink)] px-3 py-1 text-[color:var(--color-signal)] shadow-lg">
              IR | VIS
            </span>
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-6 md:grid-cols-[1fr_auto] md:items-start">
        <p className="t-body text-[color:var(--color-ink-soft)]" aria-live="polite">
          <span className="font-semibold text-[color:var(--color-ink)]">{svc.title}.</span> {svc.detail}
        </p>
        {gallery.length > 1 && (
          <ul className="flex flex-wrap gap-2" aria-label="More from this service">
            {gallery.map((m, i) => (
              <li key={m.src}>
                <button
                  onClick={() => chooseFrame(i)}
                  aria-label={`Show ${m.alt}`}
                  aria-pressed={i === frame}
                  className="chamfer-sm relative block h-12 w-16 overflow-hidden opacity-55 outline-offset-2 transition-[opacity,transform] duration-300 hover:scale-[1.04] hover:opacity-100 aria-pressed:opacity-100 aria-pressed:ring-2 aria-pressed:ring-[color:var(--color-ink)]"
                >
                  <Image src={m.type === "video" ? m.poster! : m.src} alt="" fill sizes="64px" className="object-cover" />
                  {m.type === "video" && (
                    <span className="absolute inset-0 grid place-items-center bg-black/25" aria-hidden="true">
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="white"><path d="M3 1.5v9l7.5-4.5z" /></svg>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );

  return (
    <section id="work" data-theme="paper" aria-labelledby="work-title" className="paper survey-grid relative z-[4] border-t border-[color:var(--color-ink)]/15 px-[var(--gutter)] pb-28 pt-28 md:pb-40 md:pt-36">
      <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
        <defs>
          <filter id={filterId} colorInterpolationFilters="sRGB">
            <feColorMatrix
              type="matrix"
              values="0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0"
            />
            <feComponentTransfer>
              <feFuncR type="table" tableValues="0.02 0.24 0.70 0.94 1.00 1.00" />
              <feFuncG type="table" tableValues="0.01 0.03 0.08 0.36 0.74 0.98" />
              <feFuncB type="table" tableValues="0.08 0.42 0.46 0.10 0.16 0.86" />
            </feComponentTransfer>
          </filter>
        </defs>
      </svg>

      <div className="mx-auto max-w-[1400px]">
        {/* Architectural registration strip */}
        <div className="t-data mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[color:var(--color-ink)]/12 pb-3 text-[color:var(--color-ink-soft)]">
          <ScrambleText text="04 // FIELD ARCHIVE" trigger="view" />
          <span>+ CAPTURE DELIVERABLES +</span>
        </div>

        <div className="mb-12 grid gap-8 md:mb-16 md:grid-cols-12 md:items-end">
          <h2 id="work-title" className="t-display text-[clamp(2.6rem,6.4vw,6rem)] md:col-span-7">
            Work from the field.
          </h2>
          <div className="md:col-span-5 md:pb-2">
            <p className="t-body text-[color:var(--color-ink-soft)]">
              Stills and footage from DroneFuze projects. Choose a service to see what a delivery looks like.
            </p>
            <div role="tablist" aria-label="Client type" className="mt-6 inline-flex rounded-full bg-[color:var(--color-playa-2)] p-1">
              {(Object.keys(SETS) as SetKey[]).map((k) => (
                <button
                  key={k}
                  role="tab"
                  id={`${tabsId}-${k}`}
                  aria-selected={set === k}
                  aria-controls={`${tabsId}-panel`}
                  onClick={() => chooseSet(k)}
                  className="rounded-full px-5 py-2 text-[0.92rem] font-semibold capitalize transition-colors duration-300 aria-selected:bg-[color:var(--color-ink)] aria-selected:text-[color:var(--color-playa)]"
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${set}`} className="grid gap-8 lg:grid-cols-12 lg:gap-12">
          <ul className="lg:col-span-4" aria-label="Services">
            {services.map((s, i) => {
              const on = i === active;
              return (
                <li key={s.id} className="border-t border-[color:var(--color-ink)]/15 last:border-b">
                  <button
                    onClick={() => choose(i)}
                    aria-pressed={on}
                    className="group flex w-full items-start gap-4 py-4 text-left md:py-5"
                  >
                    <span
                      aria-hidden="true"
                      className={`t-data mt-1 transition-colors ${on ? "text-[color:var(--color-ink)]" : "text-[color:var(--color-ink)]/35 group-hover:text-[color:var(--color-ink)]"}`}
                    >
                      0{i + 1}
                    </span>
                    <span className="flex-1">
                      <span className={`block text-[1.25rem] font-semibold [font-stretch:115%] tracking-[-0.01em] transition-colors md:text-[1.4rem] ${on ? "" : "text-[color:var(--color-ink)]/55 group-hover:text-[color:var(--color-ink)]"}`}>
                        {s.title}
                      </span>
                      <span
                        className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[var(--ease-flight)] ${on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                      >
                        <span className="overflow-hidden">
                          <span className="mt-1.5 block text-[0.98rem] text-[color:var(--color-ink-soft)]">{s.summary}</span>
                          {s.thermal && (
                            <span className="t-meta chamfer-sm mt-3 inline-flex items-center gap-2 border border-[color:var(--color-ink)]/20 px-2.5 py-1">
                              <span className="block h-1.5 w-1.5 rounded-full bg-[color:var(--color-thermal)]" aria-hidden="true" />
                              Thermal imaging available
                            </span>
                          )}
                        </span>
                      </span>
                    </span>
                  </button>
                  {on && <div className="pb-6 lg:hidden">{viewer}</div>}
                </li>
              );
            })}
          </ul>

          <div className="hidden lg:col-span-8 lg:block">
            {viewer}
          </div>
        </div>
      </div>
    </section>
  );
}
