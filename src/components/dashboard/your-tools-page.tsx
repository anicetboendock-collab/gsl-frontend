"use client";

import { useRef } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BookA, ChevronDown, Download, ExternalLink, Wrench, X } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import type { DashboardSpace, GlossaryEntry, ToolCard, YourTools } from "@/lib/dashboard";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { MesClasseurs } from "@/components/classeurs/mes-classeurs";

// Specification GCL-CLS-2026-01-DEV : profils qui obtiennent un exemplaire numerote du classeur DTI pilote.
const CLASSEURS_SPACES: DashboardSpace[] = ["etudiant", "chercheur", "professeur", "centre-recherche"];

export function useYourTools(space: DashboardSpace) {
  return useQuery({
    queryKey: ["tableau-de-bord", space, "outils"],
    queryFn: async () => (await apiClient.get<YourTools>(`/tableau-de-bord/${space}/outils`)).data!,
    retry: false,
  });
}

const linkCls =
  "focus-ring inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-surface-muted";

/** Glossaire des sigles (affiché dans chaque tableau de bord), ouvert depuis chaque carte. */
function GlossaryDialog({ entries, dialogRef }: { entries: GlossaryEntry[]; dialogRef: React.RefObject<HTMLDialogElement | null> }) {
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="glossaire-titre"
      className="w-[min(56rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-0 text-foreground shadow-xl backdrop:bg-black/40"
      data-testid="tools-glossary"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 id="glossaire-titre" className="font-display text-lg font-bold">
          Glossaire des sigles
        </h2>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="focus-ring rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          aria-label="Fermer le glossaire"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="max-h-[70vh] overflow-auto px-5 py-4">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 pr-3">Sigle</th>
              <th scope="col" className="py-2 pr-3">Signification</th>
              <th scope="col" className="py-2 pr-3">Ce que ça mesure</th>
              <th scope="col" className="py-2">Pour qui</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border align-top">
            {entries.map((g) => (
              <tr key={g.sigle}>
                <th scope="row" className="py-2 pr-3 font-semibold text-primary-700">{g.sigle}</th>
                <td className="py-2 pr-3">{g.meaning}</td>
                <td className="py-2 pr-3">{g.measures}</td>
                <td className="py-2 text-muted-foreground">{g.audience}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </dialog>
  );
}

/** Une carte par outil, repliable : sigle en titre, signification en sous-titre, sept rubriques. */
function ToolCardItem({ card, onGlossary }: { card: ToolCard; onGlossary: () => void }) {
  return (
    <li>
      <details className="group rounded-xl border border-border bg-surface open:border-primary-200" data-testid={`tool-card-${card.code}`}>
        <summary className="focus-ring flex cursor-pointer list-none items-start gap-3 rounded-xl p-4 [&::-webkit-details-marker]:hidden">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
            <Wrench className="h-5 w-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">{card.title}</span>
              {card.isNew && <Badge tone="primary">Nouveau</Badge>}
              {!card.integrated && <Badge tone="muted">Outil en cours d&apos;intégration</Badge>}
            </span>
            {card.subtitle && <span className="mt-0.5 block text-xs text-muted-foreground [overflow-wrap:anywhere]">{card.subtitle}</span>}
            {card.status && (
              <span className="mt-1 block text-xs font-medium text-foreground" data-testid={`tool-status-${card.code}`}>
                {card.status}
              </span>
            )}
          </span>
          <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-border px-4 pb-4 pt-3">
          {card.indicativeNotice && <p className="mb-3 text-xs italic text-muted-foreground">{card.indicativeNotice}</p>}
          <dl className="space-y-3 text-sm">
            {card.rubriques.map((r) => (
              <div key={r.label} className="grid gap-1 sm:grid-cols-[13rem_1fr] sm:gap-4">
                <dt className="font-semibold text-foreground">{r.label}</dt>
                <dd className="leading-relaxed text-foreground">{r.text}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {card.href && (
              <Link href={card.href} className={linkCls}>
                {card.hrefLabel ?? "Lien direct"}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </Link>
            )}
            {card.downloads.map((d) => (
              <a key={d.href} href={d.href} download className={linkCls}>
                <Download className="h-4 w-4 shrink-0" aria-hidden />
                <span className="max-w-[18rem] truncate">{d.label}</span>
              </a>
            ))}
            {!card.integrated && <span className="text-xs text-muted-foreground">Outil en cours d&apos;intégration sur la plateforme.</span>}
            <button
              type="button"
              onClick={onGlossary}
              className="focus-ring inline-flex items-center gap-1.5 rounded text-xs font-medium text-primary-700 hover:underline"
            >
              <BookA className="h-3.5 w-3.5" aria-hidden />
              Glossaire des sigles
            </button>
          </div>
        </div>
      </details>
    </li>
  );
}

/** Rubrique « Vos outils » d'un tableau de bord (dossier des contenus v7.5, Partie C). */
export function YourToolsPage({ space }: { space: DashboardSpace }) {
  const query = useYourTools(space);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openGlossary = () => dialogRef.current?.showModal();

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (query.error || !query.data) {
    return <EmptyState title="Rubrique indisponible" description={errorMessage(query.error)} />;
  }
  const data = query.data;

  return (
    <div className="min-w-0 space-y-6" data-testid="your-tools">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="font-display text-2xl font-bold text-foreground">Vos outils</h1>
        <button type="button" onClick={openGlossary} className={linkCls}>
          <BookA className="h-4 w-4" aria-hidden /> Glossaire des sigles
        </button>
      </div>
      {data.welcome && (
        <Card className="bg-primary-50/40" data-testid="tools-welcome">
          <CardContent className="space-y-3 p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold text-foreground [overflow-wrap:anywhere]">{data.welcome.title}</h2>
            {data.welcome.paragraphs.map((p) => (
              <p key={p} className="text-sm leading-relaxed text-foreground">
                {p}
              </p>
            ))}
            <p className="text-sm leading-relaxed text-muted-foreground">{data.welcome.rule}</p>
          </CardContent>
        </Card>
      )}
      {CLASSEURS_SPACES.includes(space) && <MesClasseurs />}
      <ul className="space-y-3">
        {data.cards.map((card) => (
          <ToolCardItem key={card.code} card={card} onGlossary={openGlossary} />
        ))}
      </ul>
      <GlossaryDialog entries={data.glossary} dialogRef={dialogRef} />
    </div>
  );
}

export default YourToolsPage;
