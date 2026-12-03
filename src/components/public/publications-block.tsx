import Link from "next/link";
import { Download } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  APPELS_OFFRES_PATH,
  STATUTS,
  TYPES,
  formatDay,
  formatDeadline,
  formatSize,
  type Publication,
  type Rubrique,
} from "@/lib/appels-offres";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/**
 * Bloc de publications d'une sous-rubrique de la page « Appels d'offres » : « Offres en cours » (A) ou « Appels en
 * cours » (B). Filtre par type de publication et par statut (formulaire GET, sans JavaScript) ; une fiche par
 * publication : référence, objet, type, dates (heure de Kinshasa), dossier, réponses aux questions, résultat.
 */

const STATUT_TONES: Record<string, string> = {
  EN_COURS: "bg-malachite-tint text-malachite",
  CLOTURE: "bg-surface-muted text-muted-foreground",
  ATTRIBUE: "bg-primary/10 text-primary",
};

export interface BlockFilters {
  type: string;
  statut: string;
}

export function PublicationsBlock({
  rubrique,
  anchor,
  items,
  filters,
  otherParams,
  emptyMessage,
  paramPrefix,
}: {
  rubrique: Rubrique;
  anchor: string;
  /** `null` : publications illisibles (API injoignable). */
  items: Publication[] | null;
  filters: BlockFilters;
  /** Filtres de l'autre bloc, conservés lors d'un nouveau filtrage. */
  otherParams: Record<string, string>;
  emptyMessage: string;
  paramPrefix: "a" | "b";
}) {
  const defaultView = !filters.type && filters.statut === "EN_COURS";
  const idPrefix = `filtre-${paramPrefix}`;
  return (
    <div className="max-w-4xl" data-testid={`publications-${rubrique.toLowerCase()}`}>
      <form
        method="get"
        action={`${APPELS_OFFRES_PATH}#${anchor}`}
        className="flex flex-wrap items-end gap-4 rounded-lg border border-border bg-surface p-4"
        aria-label="Filtrer les publications"
      >
        {Object.entries(otherParams).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <div className="min-w-0">
          <label htmlFor={`${idPrefix}-type`} className="block text-sm font-medium text-foreground">
            Type de publication
          </label>
          <select
            id={`${idPrefix}-type`}
            name={`${paramPrefix}_type`}
            defaultValue={filters.type}
            className="focus-ring mt-1 h-11 rounded-md border border-border bg-background px-3 text-sm"
          >
            <option value="">Tous les types</option>
            {TYPES[rubrique].map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor={`${idPrefix}-statut`} className="block text-sm font-medium text-foreground">
            Statut
          </label>
          <select
            id={`${idPrefix}-statut`}
            name={`${paramPrefix}_statut`}
            defaultValue={filters.statut}
            className="focus-ring mt-1 h-11 rounded-md border border-border bg-background px-3 text-sm"
          >
            {STATUTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
            <option value="TOUS">Tous les statuts</option>
          </select>
        </div>
        <button
          type="submit"
          className="focus-ring inline-flex min-h-11 items-center rounded-md bg-cta px-5 text-[0.9375rem] font-semibold text-cta-foreground hover:bg-cta-hover"
        >
          Filtrer
        </button>
      </form>

      {!items ? (
        <ServiceUnavailable className="mt-6">Les publications sont momentanément indisponibles.</ServiceUnavailable>
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-border p-6 text-base text-foreground/90" data-testid="publications-vide">
          {defaultView ? emptyMessage : "Aucune publication ne correspond à ces critères."}
        </p>
      ) : (
        <ul className="mt-6 space-y-5">
          {items.map((p) => (
            <li key={p.id}>
              <PublicationCard publication={p} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-[0.9375rem] font-medium text-foreground [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function PublicationCard({ publication: p }: { publication: Publication }) {
  const achats = p.rubrique === "ACHATS";
  return (
    <article
      className="relative overflow-hidden rounded-lg border border-border bg-surface p-6"
      data-reference={p.reference}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-kicker">{p.typeLabel}</span>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUT_TONES[p.statut])} data-statut={p.statut}>
          {p.statutLabel}
        </span>
      </div>
      <h4 className="mt-3 font-display text-lg font-bold leading-snug text-foreground">{p.objet}</h4>
      {p.description && <p className="mt-2 whitespace-pre-line text-[0.9375rem] leading-relaxed text-muted-foreground">{p.description}</p>}
      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        <Fact label="Référence">{p.reference}</Fact>
        <Fact label="Date de publication">{formatDay(p.datePublication)}</Fact>
        {/* Note GCL-SITE-2026-11-CAR : entité, service et zone de rattachement des offres (rubrique A). */}
        {!achats && p.entiteLabel && <Fact label="Entité">{p.entiteLabel}</Fact>}
        {!achats && p.service && <Fact label="Service">{p.service}</Fact>}
        {!achats && p.zoneLabel && <Fact label="Zone">{p.zoneLabel}</Fact>}
        {achats && p.dateLimiteQuestions && <Fact label="Date limite des questions">{formatDeadline(p.dateLimiteQuestions)}</Fact>}
        {p.dateLimiteDepot && <Fact label={achats ? "Date et heure limites de dépôt" : "Clôture"}>{formatDeadline(p.dateLimiteDepot)}</Fact>}
      </dl>
      {!achats && p.statut === "EN_COURS" && (
        <Link
          href={`/carrieres?offre=${p.id}#formulaire-de-candidature`}
          className="focus-ring mr-3 mt-5 inline-flex min-h-11 items-center rounded-md bg-cta px-5 py-2.5 text-[0.9375rem] font-semibold text-cta-foreground hover:bg-cta-hover"
        >
          Postuler sur la page Carrières
        </Link>
      )}
      {p.dossier && (
        <a
          href={p.dossier.url}
          download
          className="focus-ring mt-5 inline-flex min-h-11 items-center gap-2 rounded-md border border-foreground/25 px-5 py-2.5 text-[0.9375rem] font-semibold text-foreground hover:border-foreground/60 hover:bg-foreground/[0.04]"
        >
          <Download aria-hidden className="h-4 w-4" />
          {p.dossier.libelle}
          <span className="text-sm font-normal text-muted-foreground">({formatSize(p.dossier.tailleOctets)})</span>
        </a>
      )}
      {p.questions.length > 0 && (
        <details className="mt-5 rounded-md border border-border p-4">
          <summary className="cursor-pointer text-[0.9375rem] font-semibold text-heading">
            Réponses aux questions ({p.questions.length})
          </summary>
          <dl className="mt-3 space-y-4">
            {p.questions.map((q) => (
              <div key={q.id}>
                <dt className="font-medium text-foreground">{q.question}</dt>
                <dd className="mt-1 whitespace-pre-line text-muted-foreground">{q.reponse}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {p.resultatAttribution && (
        <div className="mt-5 rounded-md bg-primary/[0.06] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Résultat d&apos;attribution</p>
          <p className="mt-1 whitespace-pre-line text-[0.9375rem] text-foreground">{p.resultatAttribution}</p>
        </div>
      )}
    </article>
  );
}
