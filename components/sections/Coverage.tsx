"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef, useState } from "react";
import { company } from "@/lib/content";
import ScrambleText from "../ui/ScrambleText";

const LON0 = -164;
const LON1 = -106;
const LAT0 = 14;
const LAT1 = 42;
const W = 1000;
const H = (W * (LAT1 - LAT0)) / (LON1 - LON0);
const x = (lon: number) => ((lon - LON0) / (LON1 - LON0)) * W;
const y = (lat: number) => ((LAT1 - lat) / (LAT1 - LAT0)) * H;

const VEGAS = { lon: -115.14, lat: 36.17 };
const ISLANDS = [
  [-159.5, 22.07, 4],
  [-158.0, 21.47, 4.5],
  [-157.0, 21.13, 3],
  [-156.33, 20.8, 5],
  [-155.5, 19.6, 8],
] as const;
const HAWAII = { lon: -157.2, lat: 20.9 };

export default function Coverage() {
  const root = useRef<HTMLElement>(null);
  const arcRef = useRef<SVGPathElement>(null);
  const markerRef = useRef<SVGCircleElement>(null);
  const [hoverBase, setHoverBase] = useState<"Las Vegas" | "Hawaii" | null>(null);

  const vx = x(VEGAS.lon);
  const vy = y(VEGAS.lat);
  const hx = x(HAWAII.lon);
  const hy = y(HAWAII.lat);
  const mx = (vx + hx) / 2;
  const my = Math.min(vy, hy) - 120;

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const arc = arcRef.current;
    const marker = markerRef.current;
    if (!arc || !marker || !root.current) return;
    const len = arc.getTotalLength();
    arc.style.strokeDasharray = `${len}`;
    arc.style.strokeDashoffset = `${len}`;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      arc.style.strokeDashoffset = "0";
      const pt = arc.getPointAtLength(len * 0.5);
      marker.setAttribute("cx", `${pt.x}`);
      marker.setAttribute("cy", `${pt.y}`);
      return;
    }

    const drawTw = gsap.to(arc, {
      strokeDashoffset: 0,
      duration: 1.5,
      ease: "power3.out",
      scrollTrigger: { trigger: root.current, start: "top 68%", once: true },
    });

    const flight = { t: 0 };
    const placeMarker = () => {
      const pt = arc.getPointAtLength(flight.t * len);
      marker.setAttribute("cx", `${pt.x.toFixed(1)}`);
      marker.setAttribute("cy", `${pt.y.toFixed(1)}`);
    };
    placeMarker();
    const loopTw = gsap.to(flight, {
      t: 1,
      duration: 5.5,
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut",
      onUpdate: placeMarker,
    });

    return () => {
      drawTw.scrollTrigger?.kill();
      drawTw.kill();
      loopTw.kill();
    };
  }, []);

  return (
    <section ref={root} id="coverage" aria-labelledby="coverage-title" className="relative z-[4] overflow-hidden bg-[color:var(--color-basalt)] px-[var(--gutter)] py-28 md:py-40">
      <div className="mx-auto max-w-[1400px]">
        <div className="t-data mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-white/10 pb-3 text-[color:var(--hud)]">
          <ScrambleText text="06 // OPERATING BASES" trigger="view" />
          <span>+ PACIFIC · MOJAVE +</span>
        </div>

        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-4">
            <h2 id="coverage-title" className="t-display text-[clamp(2.6rem,5.6vw,5.2rem)]">
              Two bases. Wider reach.
            </h2>
            <p className="t-body mt-6 text-[color:var(--color-haze)]">
              Our central operations are in {company.bases.join(" and ")}. We handle commercial projects, construction monitoring and real estate in these regions, and can travel for specialized assignments.
            </p>
            <dl className="mt-10 grid grid-cols-1 gap-5 border-t border-white/10 pt-6 min-[360px]:grid-cols-2 sm:gap-6">
              <div
                onPointerEnter={() => setHoverBase("Las Vegas")}
                onPointerLeave={() => setHoverBase(null)}
                data-cursor="LOCATE"
                className="rounded-md transition-colors"
              >
                <dt className="t-meta text-[color:var(--color-haze)]">Base 01</dt>
                <dd className={`mt-1 text-[1.15rem] font-semibold [font-stretch:112%] transition-colors ${hoverBase === "Las Vegas" ? "text-[color:var(--color-signal)]" : ""}`}>
                  Las Vegas
                </dd>
                <dd className="t-data mt-1 text-[color:var(--hud)]">36.17° N 115.14° W</dd>
              </div>
              <div
                onPointerEnter={() => setHoverBase("Hawaii")}
                onPointerLeave={() => setHoverBase(null)}
                data-cursor="LOCATE"
                className="rounded-md transition-colors"
              >
                <dt className="t-meta text-[color:var(--color-haze)]">Base 02</dt>
                <dd className={`mt-1 text-[1.15rem] font-semibold [font-stretch:112%] transition-colors ${hoverBase === "Hawaii" ? "text-[color:var(--color-signal)]" : ""}`}>
                  Hawaii
                </dd>
                <dd className="t-data mt-1 text-[color:var(--hud)]">Hawaiian Islands</dd>
              </div>
            </dl>
          </div>

          <figure className="lg:col-span-8">
            <svg viewBox={`-64 -20 ${W + 84} ${H + 48}`} className="h-auto w-full" role="img" aria-label="Chart showing DroneFuze bases in Las Vegas and Hawaii">
              {Array.from({ length: (LON1 - LON0) / 4 + 1 }, (_, i) => LON0 + i * 4).map((lon) => (
                <g key={`lon${lon}`}>
                  <line x1={x(lon)} x2={x(lon)} y1={0} y2={H} stroke="rgba(231,233,228,0.08)" />
                  {lon % 12 === 0 && (
                    <text x={x(lon)} y={H + 16} fill="rgba(231,233,228,0.4)" fontSize="11" textAnchor="middle" fontFamily="var(--font-plex-mono)">
                      {Math.abs(lon)}°W
                    </text>
                  )}
                </g>
              ))}
              {Array.from({ length: (LAT1 - LAT0) / 4 + 1 }, (_, i) => LAT0 + i * 4).map((lat) => (
                <g key={`lat${lat}`}>
                  <line x1={0} x2={W} y1={y(lat)} y2={y(lat)} stroke="rgba(231,233,228,0.08)" />
                  <text x={-8} y={y(lat) + 4} fill="rgba(231,233,228,0.4)" fontSize="11" textAnchor="end" fontFamily="var(--font-plex-mono)">
                    {lat}°N
                  </text>
                </g>
              ))}

              <text x={x(-150)} y={y(28)} fill="rgba(231,233,228,0.28)" fontSize="13" letterSpacing="6" textAnchor="middle" fontFamily="var(--font-plex-mono)">
                NORTH PACIFIC
              </text>

              <path d={`M${hx} ${hy} Q ${mx} ${my} ${vx} ${vy}`} fill="none" stroke="rgba(200,245,58,0.18)" strokeWidth="1.2" strokeDasharray="3 8" strokeLinecap="round" />
              <path ref={arcRef} d={`M${hx} ${hy} Q ${mx} ${my} ${vx} ${vy}`} fill="none" stroke="rgba(200,245,58,0.7)" strokeWidth="1.6" strokeLinecap="round" />
              <circle ref={markerRef} cx={hx} cy={hy} r="3.5" fill="#c8f53a" />

              {ISLANDS.map(([lon, lat, r]) => (
                <circle key={lon} cx={x(lon)} cy={y(lat)} r={r} fill="rgba(231,233,228,0.75)" />
              ))}

              {[
                { cx: vx, cy: vy, label: "Las Vegas" as const, anchor: "end" as const, dx: -22 },
                { cx: hx, cy: hy, label: "Hawaii" as const, anchor: "start" as const, dx: 30 },
              ].map((b) => {
                const hot = hoverBase === b.label;
                return (
                  <g key={b.label}>
                    <circle cx={b.cx} cy={b.cy} r={hot ? 68 : 60} fill="none" stroke={hot ? "rgba(200,245,58,0.38)" : "rgba(231,233,228,0.1)"} className="transition-all duration-300" />
                    <circle cx={b.cx} cy={b.cy} r="34" fill="none" stroke={hot ? "rgba(200,245,58,0.45)" : "rgba(231,233,228,0.16)"} />
                    <circle cx={b.cx} cy={b.cy} r="14" fill="none" stroke="rgba(200,245,58,0.65)" className="pulse-ring" />
                    <circle cx={b.cx} cy={b.cy} r="5" fill="#c8f53a" />
                    <text x={b.cx + b.dx} y={b.cy - 14} fill={hot ? "#c8f53a" : "#e7e9e4"} fontSize="20" fontWeight="650" textAnchor={b.anchor} style={{ fontStretch: "115%" }}>
                      {b.label}
                    </text>
                  </g>
                );
              })}
            </svg>
            <figcaption className="t-meta mt-4 text-[color:var(--hud)]">Bases shown on an equirectangular chart. Travel available for specialized assignments.</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
