import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import {
  CLASS_LABELS,
  CONTESTATION_STATUS_LABELS,
  EVALUATION_STATUS_LABELS,
  GATE_LABELS,
  OPINION_LABELS,
  OUTCOME_LABELS,
  CAMPAIGN_STATUS_LABELS,
} from "@/lib/arbitrage";

type Tone =
  | "default"
  | "primary"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "muted";

function MappedBadge({
  map,
  value,
}: {
  map: Record<string, { label: string; tone: Tone }>;
  value: string;
}) {
  const entry = map[value] ?? { label: value || "–", tone: "default" as const };
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
}

export function EvaluationStatusBadge({ status }: { status: string }) {
  return <MappedBadge map={EVALUATION_STATUS_LABELS} value={status} />;
}

export function OutcomeBadge({ outcome }: { outcome: string }) {
  return <MappedBadge map={OUTCOME_LABELS} value={outcome} />;
}

export function GateBadge({ gate }: { gate: string }) {
  return <MappedBadge map={GATE_LABELS} value={gate} />;
}

export function OpinionBadge({ opinion }: { opinion: string }) {
  return <MappedBadge map={OPINION_LABELS} value={opinion} />;
}

export function ContestationBadge({ status }: { status: string }) {
  return <MappedBadge map={CONTESTATION_STATUS_LABELS} value={status} />;
}

export function CampaignStatusBadge({ status }: { status: string }) {
  return <MappedBadge map={CAMPAIGN_STATUS_LABELS} value={status} />;
}

/** Pastille de classe A/B/C/D ; `size="lg"` pour les cartes de synthese. */
export function ClassBadge({
  value,
  size = "sm",
}: {
  value: string | null | undefined;
  size?: "sm" | "lg";
}) {
  if (!value) return <Badge tone="muted">Non classé</Badge>;
  const entry = CLASS_LABELS[value] ?? {
    label: `Classe ${value}`,
    tone: "default" as const,
    description: "",
  };
  if (size === "lg") {
    const colors: Record<string, string> = {
      success: "bg-success/10 text-success border-success/30",
      primary: "bg-[var(--dash-soft)] text-[var(--dash-soft-fg)] border-[var(--dash-soft-border)]",
      warning: "bg-warning/10 text-warning border-warning/30",
      danger: "bg-danger/10 text-danger border-danger/30",
      default: "bg-surface-muted text-foreground border-border",
    };
    return (
      <span
        className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl border font-display text-2xl font-bold ${colors[entry.tone] ?? colors.default}`}
        title={entry.description}
        aria-label={entry.label}
      >
        {value}
      </span>
    );
  }
  return (
    <Badge tone={entry.tone} title={entry.description}>
      {entry.label}
    </Badge>
  );
}

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value?: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <Card className="dash-card-accent h-full">
      <CardContent className="flex h-full items-center gap-4 p-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] text-[var(--dash-soft-fg)]">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-display text-2xl font-bold tabular-nums text-foreground">
            {value ?? "–"}
          </p>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          {hint && (
            <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

/** Empreinte SHA-256 tronquee, lisible, avec la valeur complete au survol. */
export function HashText({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="text-muted-foreground">–</span>;
  return (
    <code
      className="break-all rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
      title={value}
    >
      {value}
    </code>
  );
}

/** Echec de chargement de l'entite : ne jamais proposer de la redeclarer sur une simple erreur reseau. */
export function EntityLoadError({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : "Erreur inconnue.";
  return (
    <EmptyState
      title="Impossible de charger votre entité"
      description={`${message} Vos données ne sont pas perdues ; réessayez dans un instant.`}
      action={
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Réessayer
        </Button>
      }
    />
  );
}
