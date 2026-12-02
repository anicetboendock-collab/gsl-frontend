import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Habillage « féminin » des pages publiques Elle Fournit (design seulement : aucune logique, aucun texte).
 * Remplace, pour ces pages, les composants de présentation de "@/components/public/ui" avec la même interface.
 *
 * Palette : Blush #fff4f8 · Petal #fde4ee · Rose #d6336c · Berry #a61e55 · Plum #3d1b32 · Lilac #f3e8fd · Or #f0c000
 * Titres : police `font-display` du site.
 */

export const EF_LINK =
  "font-semibold text-[#d6336c] underline underline-offset-4 hover:text-[#a61e55]";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a61e55]";

/* ----------------------------------------------------------------------------------------------- */

export function H3({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h3 className={cn("font-display text-[1.2rem] font-bold leading-snug text-[#a61e55] [text-wrap:balance]", className)}>
      {children}
    </h3>
  );
}

export function Prose({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("max-w-[65ch] space-y-5 text-[1.0625rem] leading-[1.75] text-[#3d1b32]/90 [text-wrap:pretty]", className)}>
      {children}
    </div>
  );
}

export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("max-w-[65ch] text-sm italic leading-relaxed text-[#7a4a64]", className)}>{children}</p>;
}

export function Callout({ children, tone = "primary", className }: { children: ReactNode; tone?: "primary" | "muted"; className?: string }) {
  return (
    <div
      className={cn(
        "max-w-3xl rounded-3xl border p-6 text-[1.0625rem] leading-relaxed text-[#3d1b32]",
        tone === "primary" ? "border-[#f3a6c2] bg-[#fde4ee]" : "border-[#e0d0f7] bg-[#f6efff]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function CtaRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-3", className)}>{children}</div>;
}

const CTA_VARIANTS = {
  primary:
    "bg-[#d6336c] text-white shadow-[0_6px_18px_rgba(214,51,108,0.28)] hover:bg-[#a61e55]",
  accent: "bg-[#8a3fb8] text-white shadow-[0_6px_18px_rgba(138,63,184,0.25)] hover:bg-[#6f2f98]",
  outline: "border border-[#d6336c]/40 bg-white/70 text-[#a61e55] hover:bg-white",
  ghost: "text-[#a61e55] underline underline-offset-4 hover:text-[#d6336c]",
} as const;

export function CtaLink({
  href,
  children,
  variant = "primary",
  arrow,
  className,
}: {
  href: string;
  children: ReactNode;
  variant?: keyof typeof CTA_VARIANTS;
  arrow?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-2.5 text-[0.9375rem] font-semibold transition-colors",
        FOCUS,
        CTA_VARIANTS[variant],
        className,
      )}
    >
      {children}
      {arrow && <ArrowRight aria-hidden className="h-4 w-4" />}
    </Link>
  );
}

/* ----------------------------------------------------------------------------------------------- */

const SCALLOP =
  "[mask-image:url('data:image/svg+xml,%3Csvg_xmlns=%27http://www.w3.org/2000/svg%27_width=%2724%27_height=%2714%27_viewBox=%270_0_24_14%27%3E%3Cpath_d=%27M0_11_6_3_12_11_18_3_24_11%27_fill=%27none%27_stroke=%27%23000%27_stroke-width=%272.2%27/%3E%3Cpath_d=%27M12_1.8_14.2_4_12_6.2_9.8_4Z%27/%3E%3C/svg%3E')] [mask-repeat:repeat-x] [mask-size:24px_14px]";

export function PageHero({
  title,
  lead,
  intro,
  art,
  children,
}: {
  title: string;
  lead?: string;
  intro?: ReactNode;
  art?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-[#fff4f8] via-[#ffe9f1] to-[#f3e8fd]">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full bg-[#f7a8c6]/30 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-[360px] w-[360px] rounded-full bg-[#d9c4f5]/40 blur-3xl" />
      <div className="container relative grid gap-12 pb-24 pt-16 lg:grid-cols-12 lg:gap-14 lg:pt-20">
        <div className={cn("min-w-0", art ? "lg:col-span-7" : "lg:col-span-10")}>
          <h1 className="font-display text-[2.75rem] font-bold leading-[1.1] tracking-tight text-[#d6336c] [text-wrap:balance] md:text-[3.5rem]">
            {title}
          </h1>
          {lead && (
            <p className="mt-6 max-w-2xl font-display text-[1.35rem] font-semibold leading-snug text-[#3d1b32] [text-wrap:pretty] md:text-[1.6rem]">
              {lead}
            </p>
          )}
          {intro && <div className="mt-6 max-w-2xl space-y-4 text-[1.0625rem] leading-[1.75] text-[#3d1b32]/90 [&_strong]:text-[#a61e55]">{intro}</div>}
          {children && <div className="mt-9">{children}</div>}
        </div>
        {art && <div className="min-w-0 lg:col-span-5">{art}</div>}
      </div>
      <div aria-hidden className={cn("h-3.5 w-full bg-[#f48fb1]", SCALLOP)} />
    </section>
  );
}

export function Section({
  id,
  title,
  muted,
  illustration,
  children,
}: {
  id: string;
  title: string;
  muted?: boolean;
  illustration?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titre`}
      className={cn("relative scroll-mt-24 overflow-clip py-20 md:py-24", muted ? "bg-[#fde4ee]" : "bg-[#fff4f8]")}
    >
      <div className="container grid gap-10 md:grid-cols-12 md:gap-12">
        <div className="md:col-span-4">
          <div className="md:sticky md:top-28">
            <h2
              id={`${id}-titre`}
              className="font-display text-[1.75rem] font-bold leading-tight tracking-tight text-[#a61e55] [text-wrap:balance]"
            >
              {title}
            </h2>
            {illustration && (
              <div aria-hidden className="pointer-events-none mt-10 w-full max-w-64 select-none opacity-85">
                {illustration}
              </div>
            )}
          </div>
        </div>
        <div className="min-w-0 md:col-span-8">{children}</div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------------------------------------- */

export function BulletList({ items, className }: { items: ReactNode[]; className?: string }) {
  return (
    <ul className={cn("max-w-[65ch] space-y-3.5 text-[1.0625rem] leading-[1.7] text-[#3d1b32]/90", className)}>
      {items.map((item, i) => (
        <li
          key={i}
          className="flex gap-3 before:shrink-0 before:text-[1.1rem] before:leading-[1.55] before:text-[#d6336c] before:content-['✿']"
        >
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function Steps({
  steps,
  columns = 2,
  numbered = true,
}: {
  steps: { title: string; text: string }[];
  columns?: 2 | 3;
  numbered?: boolean;
}) {
  return (
    <ol className={cn("grid gap-5", columns === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2")}>
      {steps.map((step, i) => (
        <li
          key={step.title}
          className="min-w-0 rounded-3xl border border-[#f3c4d7] bg-white/80 p-6 shadow-[0_6px_20px_rgba(214,51,108,0.08)]"
        >
          {numbered ? (
            <span
              aria-hidden
              className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#d6336c] text-[0.95rem] font-bold text-white"
            >
              {i + 1}
            </span>
          ) : (
            <span aria-hidden className="mb-2 block text-[1.1rem] leading-none text-[#d6336c]">
              ✿
            </span>
          )}
          <h3 className="font-display text-[1.2rem] font-bold leading-snug text-[#3d1b32] [text-wrap:balance]">{step.title}</h3>
          {step.text && <p className="mt-2.5 leading-relaxed text-[#3d1b32]/80 [text-wrap:pretty]">{step.text}</p>}
        </li>
      ))}
    </ol>
  );
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <dl className="max-w-4xl space-y-4">
      {items.map((item) => (
        <div
          key={item.q}
          className="grid gap-3 rounded-3xl border border-[#f3c4d7] bg-white/80 p-6 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-8"
        >
          <dt>
            <h3 className="font-display text-[1.1rem] font-bold leading-7 text-[#3d1b32] [text-wrap:balance]">{item.q}</h3>
          </dt>
          <dd className="leading-relaxed text-[#3d1b32]/80">{item.a}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DataTable({
  caption,
  headers,
  rows,
}: {
  caption: string;
  headers: string[];
  rows: string[][];
}) {
  return (
    <div className="max-w-4xl overflow-x-auto rounded-3xl border border-[#f3c4d7] bg-white/90 shadow-[0_6px_20px_rgba(214,51,108,0.08)]">
      <table className="w-full min-w-[520px] text-left text-[0.95rem]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="bg-[#fde4ee] text-[#a61e55]">
            {headers.map((h) => (
              <th key={h} scope="col" className="px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-[#f3c4d7]/70 align-top text-[#3d1b32]/90">
              {row.map((cell, j) => (
                <td key={j} className={cn("px-4 py-3", j === 0 && "font-medium text-[#3d1b32]")}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}