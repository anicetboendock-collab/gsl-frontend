import type { ReactNode } from "react";

/** Mise en page commune des formulaires publics : un seul H1, intro, formulaire dans une carte. */
export function FormPage({
  title,
  intro,
  badge,
  aside,
  children,
}: {
  title: string;
  intro?: ReactNode;
  badge?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <section className="border-b border-border bg-surface-muted/40">
        <div className="container py-12 sm:py-16">
          <div className="max-w-3xl">
            {badge && (
              <span className="mb-3 inline-flex items-center rounded-full bg-success/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-success">
                {badge}
              </span>
            )}
            <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{title}</h1>
            {intro && <div className="mt-4 space-y-3 text-base leading-relaxed text-muted-foreground">{intro}</div>}
          </div>
        </div>
      </section>
      <section className="py-10 sm:py-14">
        <div className={aside ? "container grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]" : "container max-w-3xl"}>
          <div className="min-w-0 rounded-2xl border border-border bg-surface p-5 sm:p-8">{children}</div>
          {aside && <aside className="min-w-0 space-y-4 text-sm leading-relaxed text-muted-foreground">{aside}</aside>}
        </div>
      </section>
    </>
  );
}

export const FREE_NOTICE =
  "L'inscription, le Parcours MPME, le Campus Tour et les bootcamps sont gratuits. Personne n'est autorisé à vous demander de l'argent au nom du Programme.";
