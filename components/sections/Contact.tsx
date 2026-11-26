"use client";

import { useState, type FormEvent } from "react";
import { company, serviceOptions } from "@/lib/content";
import { Arrow } from "../ui/Nav";
import ScrambleText from "../ui/ScrambleText";

type Errors = Partial<Record<"name" | "email" | "message", string>>;

const field =
  "w-full rounded-md border border-white/15 bg-[rgba(14,23,28,0.62)] backdrop-blur-sm px-3.5 py-3 text-[1rem] text-[color:var(--color-playa)] placeholder:text-white/35 transition-colors focus:border-[color:var(--color-signal)] focus:outline-none aria-[invalid=true]:border-[#ff8a65]";

export default function Contact() {
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState(false);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = (k: string) => String(fd.get(k) ?? "").trim();
    const next: Errors = {};
    if (!v("name")) next.name = "Add your name so we know who to reply to.";
    if (!/^\S+@\S+\.\S+$/.test(v("email"))) next.email = "Enter an email address like name@company.com.";
    if (v("message").length < 10) next.message = "Tell us a little about the site and what you need.";
    setErrors(next);
    if (Object.keys(next).length) {
      const first = e.currentTarget.querySelector<HTMLElement>(`[name="${Object.keys(next)[0]}"]`);
      first?.focus();
      return;
    }
    const lines = [`Name: ${v("name")}`, `Email: ${v("email")}`, `Service: ${v("service")}`];
    if (v("location")) lines.push(`Site location: ${v("location")}`);
    const body = [...lines, "", v("message")].join("\n");
    const href = `mailto:${company.email}?subject=${encodeURIComponent(`Flight request: ${v("service")}`)}&body=${encodeURIComponent(body)}`;
    window.location.href = href;
    setSent(true);
  };

  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p id={`err-${k}`} className="t-meta mt-1.5 text-[#ffb199]">
        {errors[k]}
      </p>
    ) : null;

  return (
    <section id="contact" aria-labelledby="contact-title" className="relative z-[4] min-h-[100svh] px-[var(--gutter)] pb-24 pt-24 sm:pt-32 md:pb-32 md:pt-40">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(14,23,28,0.84)_0%,rgba(14,23,28,0.56)_44%,rgba(14,23,28,0)_72%)] max-md:bg-[linear-gradient(180deg,rgba(14,23,28,0)_0%,rgba(14,23,28,0.7)_28%,rgba(14,23,28,0.92)_100%)]" aria-hidden="true" />
      <div className="relative mx-auto max-w-[1400px] max-md:pt-[26svh] [@media(max-width:767px)_and_(max-height:520px)]:pt-4">
        <div className="max-w-[34rem]">
          <p className="t-data mb-4 flex items-center gap-2 text-[color:var(--color-signal)]">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[color:var(--color-signal)]" />
            <ScrambleText text="MISSION DISPATCH // LAS VEGAS & HAWAII" trigger="view" />
          </p>
          <h2 id="contact-title" className="t-display text-[clamp(2.8rem,6.6vw,6.2rem)]">
            Request a flight.
          </h2>
          <p className="t-lede mt-5 text-[color:var(--color-haze)]">Tell us about the site. We&rsquo;ll reply with a plan and a quote.</p>

          {sent ? (
            <div role="status" className="chamfer-lg glass-hud mt-10 border border-white/15 p-6">
              <p className="text-[1.15rem] font-semibold">Your email app should now be open with the request filled in.</p>
              <p className="t-body mt-2 text-[color:var(--color-haze)]">
                Press send there to reach us. If nothing opened, email{" "}
                <a className="link-underline text-[color:var(--color-playa)] no-underline" href={`mailto:${company.email}`}>
                  {company.email}
                </a>{" "}
                or call{" "}
                <a className="link-underline text-[color:var(--color-playa)] no-underline" href={company.phoneHref}>
                  {company.phone}
                </a>
                .
              </p>
              <button type="button" onClick={() => setSent(false)} className="link-underline t-meta mt-5 text-[color:var(--color-signal)]">
                Edit the request
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="mt-10 grid gap-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="c-name" className="t-meta mb-1.5 block text-[color:var(--color-haze)]">Name</label>
                  <input id="c-name" name="name" autoComplete="name" className={field} aria-invalid={!!errors.name} aria-describedby={errors.name ? "err-name" : undefined} />
                  {err("name")}
                </div>
                <div>
                  <label htmlFor="c-email" className="t-meta mb-1.5 block text-[color:var(--color-haze)]">Email</label>
                  <input id="c-email" name="email" type="email" autoComplete="email" className={field} aria-invalid={!!errors.email} aria-describedby={errors.email ? "err-email" : undefined} />
                  {err("email")}
                </div>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="c-service" className="t-meta mb-1.5 block text-[color:var(--color-haze)]">Service</label>
                  <select id="c-service" name="service" className={`${field} appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 12 12%22><path d=%22M2 4l4 4 4-4%22 fill=%22none%22 stroke=%22%23b9c6c9%22 stroke-width=%221.5%22/></svg>')] bg-[right_0.9rem_center] bg-no-repeat pr-9 [&>option]:bg-[color:var(--color-basalt)]`}>
                    {serviceOptions.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="c-location" className="t-meta mb-1.5 block text-[color:var(--color-haze)]">
                    Site location <span className="opacity-60">(optional)</span>
                  </label>
                  <input id="c-location" name="location" autoComplete="address-level2" placeholder="City or address" className={field} />
                </div>
              </div>
              <div>
                <label htmlFor="c-message" className="t-meta mb-1.5 block text-[color:var(--color-haze)]">What do you need captured?</label>
                <textarea id="c-message" name="message" rows={4} className={`${field} resize-y`} aria-invalid={!!errors.message} aria-describedby={errors.message ? "err-message" : undefined} />
                {err("message")}
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-2">
                <button type="submit" className="btn" data-cursor="TRANSMIT">
                  Send request
                  <span className="btn__icon" aria-hidden="true">
                    <Arrow />
                  </span>
                </button>
                <p className="t-meta text-[color:var(--hud)]">Opens your email app with the details filled in.</p>
              </div>
            </form>
          )}

          <div className="mt-12 flex flex-wrap gap-x-10 gap-y-4 border-t border-white/10 pt-6">
            <a href={company.phoneHref} className="group no-underline">
              <span className="t-meta block text-[color:var(--color-haze)]">Call</span>
              <span className="link-underline text-[1.1rem] font-semibold">{company.phone}</span>
            </a>
            <a href={`mailto:${company.email}`} className="group no-underline">
              <span className="t-meta block text-[color:var(--color-haze)]">Email</span>
              <span className="link-underline text-[1.1rem] font-semibold">{company.email}</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
