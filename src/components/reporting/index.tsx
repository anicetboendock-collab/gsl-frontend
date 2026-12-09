"use client";

/**
 * Composants de reporting réutilisables (cahier des charges §4.8).
 * Utilisés par le tableau de bord administrateur ; l'espace partenaire / institution peut les
 * consommer tels quels. Ils n'appellent aucune API : l'appelant fournit les données déjà chargées.
 *
 * - `IndicatorCard`   : carte d'un indicateur (icône, valeur, libellé, indication facultative).
 *                       `value` indéfini = chargement (« – »). `format` par défaut : nombre français.
 * - `BreakdownChart`  : répartition en barres horizontales (ex. par guichet). Chaque barre écrit sa
 *                       valeur et sa part en toutes lettres ; un tableau équivalent est dépliable.
 *                       Valeur `null` = masquée par le serveur, affichée « < 3 ».
 * - `StatusBar`       : barre de statuts segmentée avec légende accessible (valeur + part écrites,
 *                       pas de couleur seule : chaque segment a une trame distincte).
 * - `ReportState`     : état de chargement / erreur / vide / contenu autour d'un bloc de reporting.
 *
 * Exemple :
 *   <ReportState isLoading={q.isLoading} isError={q.isError} isEmpty={rows.length === 0}
 *                emptyTitle="Aucune donnée">
 *     <BreakdownChart title="Projets par guichet" unit="projet(s)" items={rows} />
 *   </ReportState>
 */
import type { ComponentType, ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import {
  barWidth,
  computeBreakdown,
  formatNumber,
  maxValue,
  type BreakdownInput,
} from "@/lib/reporting";

export type { BreakdownInput } from "@/lib/reporting";

/* ------------------------------------------------------------------ IndicatorCard */

export function IndicatorCard({
  icon: Icon,
  label,
  value,
  format = formatNumber,
  hint,
  tone = "primary",
  testId,
}: {
  icon?: ComponentType<{ className?: string }>;
  label: string;
  /** `undefined` = en cours de chargement ; `null` = non disponible. */
  value?: number | null;
  format?: (value: number) => string;
  hint?: string;
  tone?: "primary" | "success" | "accent";
  testId?: string;
}) {
  const toneClass =
    tone === "success"
      ? "border border-success/25 bg-success/10 text-success"
      : tone === "accent"
        ? "border border-accent-200 bg-accent-100 text-accent-foreground"
        : "border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] text-[var(--dash-soft-fg)]";
  const shown = value == null ? "–" : format(value);
  return (
    <Card className="dash-card-accent h-full" data-testid={testId}>
      <CardContent className="flex h-full flex-wrap items-center gap-4 p-5">
        {Icon && (
          <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", toneClass)} aria-hidden>
            <Icon className="h-5 w-5" />
          </div>
        )}
        <div className="min-w-min flex-1">
          <p className={cn("whitespace-nowrap font-display font-bold tabular-nums text-foreground", shown.length > 9 ? "text-lg" : "text-2xl")} aria-busy={value === undefined}>
            {shown}
          </p>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ BreakdownChart */

export function BreakdownChart({
  title,
  unit,
  items,
  testId,
  maskedText = "< 3",
}: {
  /** Titre de la répartition, repris comme légende du tableau. */
  title: string;
  /** Unité écrite après la valeur, ex. « projet(s) ». */
  unit?: string;
  items: BreakdownInput[];
  testId?: string;
  maskedText?: string;
}) {
  const rows = computeBreakdown(items);
  const max = maxValue(rows);
  const text = (value: number | null) => (value == null ? maskedText : formatNumber(value));
  return (
    <div data-testid={testId}>
      <ul className="space-y-3" aria-label={title}>
        {rows.map((row) => (
          <li key={row.key} className="min-w-0" title={`${row.label} : ${text(row.value)}${unit ? ` ${unit}` : ""}`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 text-foreground [overflow-wrap:anywhere]">{row.label}</span>
              <span className="shrink-0 font-semibold tabular-nums text-foreground" data-testid="breakdown-value">
                {text(row.value)}
                {unit ? <span className="font-normal text-muted-foreground"> {unit}</span> : null}
                {row.value != null && <span className="font-normal text-muted-foreground"> · {row.percent} %</span>}
              </span>
            </div>
            <div className="mt-1 h-2.5 w-full rounded-full bg-surface-muted" aria-hidden>
              <div className="h-2.5 rounded-full bg-primary transition-[width] duration-300" style={{ width: `${barWidth(row.value, max)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <details className="mt-4 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-medium text-[var(--dash-soft-fg)]">Afficher sous forme de tableau</summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="py-1 pr-3 font-medium">Élément</th>
              <th scope="col" className="py-1 pr-3 text-right font-medium">Valeur</th>
              <th scope="col" className="py-1 text-right font-medium">Part</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-b border-border/50">
                <th scope="row" className="py-1 pr-3 font-normal text-foreground">{row.label}</th>
                <td className="py-1 pr-3 text-right tabular-nums">{text(row.value)}</td>
                <td className="py-1 text-right tabular-nums">{row.value == null ? "–" : `${row.percent} %`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

/* ------------------------------------------------------------------ StatusBar */

// Chaque segment combine une teinte et une trame : l'information ne repose pas sur la seule couleur.
const SEGMENT_STYLES = [
  { className: "bg-primary", pattern: "none" },
  { className: "bg-accent-600", pattern: "repeating-linear-gradient(45deg, rgba(0,0,0,.35) 0 3px, transparent 3px 6px)" },
  { className: "bg-success", pattern: "repeating-linear-gradient(90deg, rgba(255,255,255,.5) 0 3px, transparent 3px 6px)" },
  { className: "bg-danger", pattern: "repeating-linear-gradient(135deg, rgba(255,255,255,.5) 0 2px, transparent 2px 5px)" },
  { className: "bg-foreground/60", pattern: "radial-gradient(rgba(255,255,255,.6) 1.5px, transparent 1.5px) 0 0/6px 6px" },
] as const;

export function StatusBar({
  title,
  items,
  testId,
}: {
  title: string;
  items: BreakdownInput[];
  testId?: string;
}) {
  const rows = computeBreakdown(items.filter((i) => i.value != null));
  const total = rows.reduce((s, r) => s + (r.value ?? 0), 0);
  return (
    <div data-testid={testId}>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-muted" role="img" aria-label={`${title} : ${rows.map((r) => `${r.label} ${formatNumber(r.value)}`).join(", ")}`}>
        {rows.map((row, i) => {
          const style = SEGMENT_STYLES[i % SEGMENT_STYLES.length]!;
          return (
            <div
              key={row.key}
              className={style.className}
              style={{ width: `${total > 0 ? ((row.value ?? 0) / total) * 100 : 0}%`, backgroundImage: style.pattern }}
            />
          );
        })}
      </div>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-1.5 text-xs" aria-label={`Légende : ${title}`}>
        {rows.map((row, i) => {
          const style = SEGMENT_STYLES[i % SEGMENT_STYLES.length]!;
          return (
            <li key={row.key} className="flex items-center gap-2">
              <span
                className={cn("inline-block h-3 w-3 shrink-0 rounded-sm", style.className)}
                style={{ backgroundImage: style.pattern }}
                aria-hidden
              />
              <span className="min-w-0 text-foreground [overflow-wrap:anywhere]">{row.label}</span>
              <span className="ml-auto shrink-0 font-semibold tabular-nums text-foreground">
                {formatNumber(row.value)} · {row.percent} %
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ ReportState */

export function ReportState({
  isLoading,
  isError,
  isEmpty,
  emptyTitle = "Aucune donnée disponible",
  emptyDescription,
  errorText = "Les indicateurs n'ont pas pu être chargés. Réessayez plus tard.",
  children,
}: {
  isLoading?: boolean;
  isError?: boolean;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  errorText?: string;
  children: ReactNode;
}) {
  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (isError) {
    return (
      <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
        {errorText}
      </p>
    );
  }
  if (isEmpty) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return <>{children}</>;
}
