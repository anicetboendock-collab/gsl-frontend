"use client";

import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useTcoTools } from "@/components/tco/queries";
import { ApiClientError, errorMessage } from "@/lib/api-client";
import type { TcoTool } from "@/lib/tco";

export function AccessDenied({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-muted/50 px-6 py-16 text-center" data-testid="tco-forbidden">
      <Lock className="h-8 w-8 text-muted-foreground" aria-hidden />
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Erreur 403</p>
      <h1 className="mt-1 font-display text-lg font-semibold text-foreground">{title}</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

/**
 * Garde d'affichage : l'outil doit figurer parmi ceux que l'API autorise a l'appelant
 * (`GET /tco/outils`). Le controle reel reste celui de l'API (403 sur le calcul et la creation).
 */
export function TcoAccessGuard({ tool, children }: { tool: TcoTool; children: ReactNode }) {
  const { data, isLoading, error, refetch } = useTcoTools();
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  // Une panne n'est pas un refus d'accès : on le dit et on propose de réessayer.
  if (error && !(error instanceof ApiClientError && error.status === 403)) {
    return (
      <EmptyState
        title="Calculateur indisponible"
        description={errorMessage(error)}
        action={
          <Button type="button" variant="outline" onClick={() => void refetch()}>
            Réessayer
          </Button>
        }
      />
    );
  }
  const tools = Array.isArray(data) ? data : [];
  if (!tools.some((t) => t.tool === tool)) {
    const label = { DO: "au calculateur TCO des donneurs d'ordre", PME: "à l'argumentaire TCO des MPME", ETU: "au calculateur de viabilité" }[tool];
    return <AccessDenied title="Accès refusé" description={`Votre compte n'a pas accès ${label}.`} />;
  }
  return <>{children}</>;
}
