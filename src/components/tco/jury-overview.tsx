"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { QueryState } from "@/components/admin-programme/kit";
import { ApiClientError } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { AccessDenied } from "@/components/tco/access";
import { useTcoDossiers } from "@/components/tco/queries";
import { DOSSIER_STATUS_LABELS, formatDateTime, TOOL_SHORT_LABELS, type DossierStatus, type TcoTool } from "@/lib/tco";

function Stat({ label, value, href, tone }: { label: string; value: number; href?: string; tone?: string }) {
  const inner = (
    <Card className="h-full transition-shadow hover:shadow-md">
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={`mt-1 font-display text-3xl font-bold tabular-nums ${tone ?? "text-foreground"}`}>{value}</p>
      </CardContent>
    </Card>
  );
  return href ? (
    <Link href={href} className="focus-ring block rounded-2xl">
      {inner}
    </Link>
  ) : (
    inner
  );
}

/** Synthese des dossiers soumis au Jury Special (espace Jury et administration). */
export function TcoReviewOverview({
  title,
  description,
  dossierBase,
  pendingHref,
  doneHref,
  children,
}: {
  title: string;
  description: string;
  dossierBase: string;
  pendingHref?: string;
  doneHref?: string;
  children?: ReactNode;
}) {
  const { data, isLoading, error, refetch } = useTcoDossiers("jury");
  if (error instanceof ApiClientError && error.status === 403) {
    return <AccessDenied title="Accès refusé" description="Cet espace est réservé aux membres du Jury Spécial et à l'administration." />;
  }
  const list = data ?? [];
  const count = (s: DossierStatus) => list.filter((d) => d.status === s).length;
  const byTool = (Object.keys(TOOL_SHORT_LABELS) as TcoTool[]).map((t) => ({ tool: t, n: list.filter((d) => d.tool === t).length }));
  const pending = list.filter((d) => d.status === "SUBMITTED").slice(0, 6);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {error ? (
        // Jamais de compteurs à zéro quand la liste n'a pas pu être lue.
        <QueryState isLoading={false} error={error} onRetry={() => void refetch()} isEmpty={false} emptyTitle="">
          {null}
        </QueryState>
      ) : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3" data-testid="tco-overview-counts">
          <Stat label="À examiner" value={count("SUBMITTED")} href={pendingHref} tone="text-primary-700" />
          <Stat label="Correction demandée" value={count("CHANGES_REQUESTED")} href={doneHref} tone="text-warning" />
          <Stat label="Acceptés" value={count("ACCEPTED")} href={doneHref} tone="text-success" />
        </div>
      )}
      {children}
      <div className={error ? "hidden" : "grid gap-4 lg:grid-cols-3"}>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>En attente d&apos;examen</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : pending.length === 0 ? (
              <EmptyState title="Aucun dossier en attente" />
            ) : (
              <ul className="divide-y divide-border">
                {pending.map((d) => (
                  <li key={d.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <Link href={`${dossierBase}/${d.id}`} className="font-medium text-foreground hover:text-primary-700 hover:underline [overflow-wrap:anywhere]">
                        {d.title}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {TOOL_SHORT_LABELS[d.tool]} · {d.tabLabel} · {d.ownerName} · soumis le {formatDateTime(d.submittedAt)}
                      </p>
                    </div>
                    <Badge tone={DOSSIER_STATUS_LABELS[d.status].tone} className="self-start sm:self-auto">
                      v{d.latestVersionNumber}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            {pendingHref && (
              <Link href={pendingHref} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary-700 hover:underline">
                Tous les dossiers à examiner <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Par outil</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-2 text-sm">
              {byTool.map(({ tool, n }) => (
                <div key={tool} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{TOOL_SHORT_LABELS[tool]}</dt>
                  <dd className="font-semibold tabular-nums text-foreground">{n}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function JuryOverview() {
  return (
    <TcoReviewOverview
      title="Jury Spécial"
      description="Examen des dossiers TCO et des fiches de viabilité soumis par les donneurs d'ordre, les MPME et les étudiants-chercheurs."
      dossierBase="/jury/dossiers"
      pendingHref="/jury/dossiers"
      doneHref="/jury/examines"
    />
  );
}
