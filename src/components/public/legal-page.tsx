import type { ReactNode } from "react";
import { LEGAL_LAST_UPDATED } from "@/lib/legal";
import { PatternStrip } from "@/components/public/illustrations";
import { Kicker } from "@/components/public/ui";

/** Mise en page commune des quatre pages legales (fiche B11) : lecture longue, sections numerotees. */
export function LegalPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <article>
      <header className="bg-background">
        <div className="container pb-12 pt-12 sm:pb-16 sm:pt-16">
          <div className="max-w-4xl">
            <h1 className="font-display text-display-lg font-bold text-heading">{title}</h1>
            <p className="mt-5 text-sm font-medium uppercase tracking-[0.12em] text-muted-foreground">
              Dernière mise à jour : {LEGAL_LAST_UPDATED}
            </p>
          </div>
        </div>
        <PatternStrip className="text-mark" />
      </header>
      <div className="container py-12 sm:py-16">
        <div className="max-w-[70ch]">
          {intro && <div className="space-y-4 text-[1.0625rem] leading-[1.75] text-foreground/90">{intro}</div>}
          <div className="mt-10 space-y-14">{children}</div>
        </div>
      </div>
    </article>
  );
}

export function LegalSection({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className={id ? "scroll-mt-24" : undefined}>
      <Kicker className="mb-3" />
      <h2 className="font-display text-display-sm font-bold text-foreground">{title}</h2>
      <div className="mt-5 space-y-4 text-[1.0625rem] leading-[1.75] text-foreground/90">{children}</div>
    </section>
  );
}
