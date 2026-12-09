import Link from "next/link";
import { FileText, MapPin, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  CAHIER_RUBRIQUES,
  NATURE_LABELS,
  NIVEAU_LABELS,
  STATUT_TONES,
  VERIFICATION_LABELS,
  VERIFICATION_TONES,
  formatDate,
  formatUsd,
  type Cahier,
  type StatutVerification,
  type SujetSummary,
} from "@/lib/sujets";

/**
 * Éléments d'affichage partagés (sans état, utilisables côté serveur et côté client) : statut, carte de sujet,
 * cahier des charges complet d'une version, procédure hors ligne des sujets DSEC.
 */

export function StatutBadge({ sujet }: { sujet: Pick<SujetSummary, "statut" | "statutLabel"> }) {
  return <Badge tone={STATUT_TONES[sujet.statut]}>{sujet.statutLabel}</Badge>;
}

export function VerificationBadge({ statut }: { statut: StatutVerification }) {
  return <Badge tone={VERIFICATION_TONES[statut]}>{VERIFICATION_LABELS[statut]}</Badge>;
}

export function SujetMeta({ sujet }: { sujet: SujetSummary }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <li className="font-mono font-semibold text-kicker">{sujet.code}</li>
      {sujet.guichet && <li>{sujet.guichet.code}</li>}
      {sujet.filiereLabel && <li>{sujet.filiereLabel}</li>}
      <li className="inline-flex items-center gap-1">
        <MapPin aria-hidden className="h-3.5 w-3.5" />
        {sujet.province ?? "Toutes provinces"}
      </li>
      <li>
        {NIVEAU_LABELS[sujet.niveau]} · {formatUsd(sujet.apportUsd)}
      </li>
      <li>{NATURE_LABELS[sujet.nature]}</li>
    </ul>
  );
}

export function SujetCard({ sujet, href, children }: { sujet: SujetSummary; href: string; children?: React.ReactNode }) {
  return (
    <li className="flex h-full min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="dash-table-head flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-xs">
        <span className="font-mono font-bold tracking-wide">{sujet.code}</span>
        {sujet.guichet && <span className="font-medium text-white/90">{sujet.guichet.code}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <SujetMeta sujet={sujet} />
        <h3 className="font-display text-base font-semibold leading-snug text-foreground">
          <Link href={href} className="focus-ring rounded hover:underline">
            {sujet.titre}
          </Link>
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <StatutBadge sujet={sujet} />
          {sujet.institutionRequise && <Badge tone="warning">Validation institutionnelle requise</Badge>}
          {sujet.horsLigne && <Badge tone="muted">Procédure hors ligne</Badge>}
        </div>
        {children}
      </div>
    </li>
  );
}

/** Cahier des charges COMPLET d'une version : toutes les rubriques renseignées, numéro et empreinte. */
export function CahierView({ cahier, heading = "Cahier des charges" }: { cahier: Cahier; heading?: string }) {
  const rubriques = CAHIER_RUBRIQUES.filter((r) => String(cahier[r.key] ?? "").trim());
  return (
    <section aria-labelledby={`cahier-${cahier.id}`} className="min-w-0 rounded-lg border border-border bg-surface">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3 sm:px-6">
        <h2 id={`cahier-${cahier.id}`} className="flex items-center gap-2 font-display text-lg font-semibold">
          <FileText aria-hidden className="h-5 w-5 text-primary" />
          {heading}
        </h2>
        <p className="text-xs text-muted-foreground">
          Version {cahier.numero} du {formatDate(cahier.creeLe)} ·{" "}
          <span className="break-all font-mono" title={cahier.empreinte}>
            empreinte {cahier.empreinte.slice(0, 12)}
          </span>
        </p>
      </header>
      <dl className="divide-y divide-border">
        {rubriques.map((r) => (
          <div key={r.key} className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4 sm:px-6">
            <dt className="text-sm font-semibold text-foreground">{r.label}</dt>
            <dd className="whitespace-pre-line break-words text-sm text-foreground/90">{String(cahier[r.key])}</dd>
          </div>
        ))}
      </dl>
      {cahier.changements && cahier.numero !== "1.0" && (
        <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground sm:px-6">Changements de cette version : {cahier.changements}</p>
      )}
    </section>
  );
}

export function HorsLigne({ texte }: { texte: string }) {
  return (
    <p role="note" className="flex items-start gap-2 rounded-lg bg-warning/5 p-4 text-sm text-foreground">
      <ShieldAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
      {texte}
    </p>
  );
}

/** Texte affiché pour les sujets DSEC (identique au message de l'API). */
export const PROCEDURE_HORS_LIGNE =
  "Ce sujet relève du guichet Défense et sécurité (GCL-DSEC), à dispositions particulières : sa validation et les candidatures suivent la procédure hors ligne du guichet. Aucune réponse n'est reçue en ligne. Pour donner votre avis, prenez contact avec l'Incubateur, qui vous indiquera les modalités de la procédure.";
