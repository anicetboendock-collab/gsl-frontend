"use client";

import { Check, Globe, KeyRound, Lock, ShieldAlert, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import {
  CONFIDENTIALITY_LEVELS,
  confidentialityInfo,
  confidentialityLabel,
  decisionReason,
  lifecycleSteps,
  statusExplanation,
  type ConfidentialityLevel,
} from "@/lib/problems";
import { PROBLEM_STATUS_LABELS } from "@/lib/status-labels";

const LEVEL_ICONS = { PUBLIC: Globe, RESTRICTED: KeyRound, CONFIDENTIAL: Lock } as const;

/** Badge « Confidentialité : … » (liste et détail). */
export function ConfidentialityBadge({ value }: { value: string }) {
  const info = confidentialityInfo(value);
  const Icon = LEVEL_ICONS[value as ConfidentialityLevel] ?? Lock;
  return (
    <Badge tone={info?.tone ?? "default"} data-testid="confidentiality-badge">
      <Icon className="h-3 w-3" aria-hidden />
      {confidentialityLabel(value)}
    </Badge>
  );
}

/** Badge du statut de revue / publication. */
export function ProblemStatusBadge({ status }: { status: string }) {
  const info = PROBLEM_STATUS_LABELS[status] ?? { label: status, tone: "default" as const };
  return (
    <Badge tone={info.tone} data-testid="problem-status-badge">
      {info.label}
    </Badge>
  );
}

/** Explication du niveau choisi, affichée sous la liste déroulante du formulaire de dépôt. */
export function ConfidentialityExplainer({ value }: { value: string }) {
  const info = confidentialityInfo(value);
  if (!info) return null;
  return (
    <div className="mt-2 rounded-xl border border-border bg-surface-muted/50 p-3 text-sm" data-testid="confidentiality-explainer" aria-live="polite">
      <p className="font-medium text-foreground">{info.summary}</p>
      <p className="mt-1 text-muted-foreground">
        <span className="font-medium text-foreground">Qui peut la lire : </span>
        {info.audience}
      </p>
    </div>
  );
}

/** Mémo des trois niveaux (page de détail et aide). */
export function ConfidentialityGuide() {
  return (
    <ul className="grid gap-2 sm:grid-cols-3" data-testid="confidentiality-guide">
      {CONFIDENTIALITY_LEVELS.map((level) => {
        const Icon = LEVEL_ICONS[level.value];
        return (
          <li key={level.value} className="rounded-xl border border-border p-3 text-xs">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Icon className="h-4 w-4 text-primary" aria-hidden />
              {level.label}
            </p>
            <p className="mt-1 text-muted-foreground">{level.summary}</p>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Cycle de revue et de publication : étapes, explication du statut, motif de la décision
 * (si l'API le renvoie) et visibilité résultant de la confidentialité.
 */
export function ProblemLifecycle({
  problem,
}: {
  problem: { status: string; confidentiality: string; isAnonymous?: boolean } & Record<string, unknown>;
}) {
  const steps = lifecycleSteps(problem.status);
  const reason = decisionReason(problem);
  return (
    <Card data-testid="problem-lifecycle">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="h-4 w-4 text-primary" />
          Revue et publication
        </CardTitle>
        <CardDescription>{statusExplanation(problem.status, problem.confidentiality, !!problem.isAnonymous)}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ol className="flex flex-wrap items-center gap-2" aria-label="Étapes de la revue">
          {steps.map((step, index) => (
            <li key={step.key} className="flex items-center gap-2" aria-current={step.state === "current" ? "step" : undefined}>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                  step.state === "done" && "border-success/40 bg-success/10 text-foreground",
                  step.state === "current" && "border-primary bg-primary-50 text-primary-700",
                  step.state === "failed" && "border-danger/40 bg-danger/10 text-danger",
                  step.state === "todo" && "border-border text-muted-foreground",
                )}
              >
                {step.state === "done" && <Check className="h-3 w-3" aria-hidden />}
                {step.state === "failed" && <X className="h-3 w-3" aria-hidden />}
                {step.label}
              </span>
              {index < steps.length - 1 && <span className="text-muted-foreground" aria-hidden>→</span>}
            </li>
          ))}
        </ol>
        {problem.status === "REJECTED" && (
          <div className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm" data-testid="rejection-reason">
            <p className="font-medium text-danger">Motif du rejet</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-foreground">
              {reason ?? "Aucun motif n'a été communiqué. Contactez l'équipe du programme pour le connaître."}
            </p>
          </div>
        )}
        {problem.status !== "REJECTED" && reason && (
          <p className="whitespace-pre-wrap break-words rounded-xl bg-surface-muted/60 p-3 text-sm text-foreground">
            <span className="font-medium">Commentaire de l&apos;administration : </span>
            {reason}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
