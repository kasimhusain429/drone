import Image from "next/image";
import { company } from "@/lib/content";

export default function Footer() {
  return (
    <footer className="relative z-[4] border-t border-white/10 bg-[color:var(--color-basalt)] px-[var(--gutter)] pb-10 pt-16">
      <div className="mx-auto grid max-w-[1400px] gap-10 md:grid-cols-12">
        <div className="md:col-span-5">
          <div className="flex items-center gap-3">
            <Image src="/Logo-2.png" alt="" width={36} height={36} className="h-9 w-9" />
            <span className="text-[1.35rem] font-bold [font-stretch:120%]">{company.name}</span>
          </div>
          <p className="t-body mt-4 max-w-[30ch] text-[color:var(--color-haze)]">{company.tagline}</p>
        </div>
        <div className="md:col-span-3">
          <p className="t-meta text-[color:var(--hud)]">Credentials</p>
          <ul className="mt-3 space-y-1.5">
            {company.credentials.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
        <div className="md:col-span-4">
          <p className="t-meta text-[color:var(--hud)]">Contact</p>
          <ul className="mt-3 space-y-1.5">
            <li>
              <a className="link-underline no-underline" href={company.phoneHref}>{company.phone}</a>
            </li>
            <li>
              <a className="link-underline no-underline" href={`mailto:${company.email}`}>{company.email}</a>
            </li>
            <li className="flex gap-5 pt-2">
              <a className="link-underline no-underline" href={company.social.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
              <a className="link-underline no-underline" href={company.social.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>
            </li>
          </ul>
        </div>
      </div>
      <div className="t-meta mx-auto mt-14 flex max-w-[1400px] flex-wrap justify-between gap-4 border-t border-white/10 pt-6 text-[color:var(--hud)]">
        <p>© 2026 {company.name}. Aerial and ground video.</p>
        <p>Central operations in {company.bases.join(" and ")}.</p>
      </div>
    </footer>
  );
}
