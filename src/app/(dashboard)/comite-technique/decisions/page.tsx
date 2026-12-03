"use client";

import Link from "next/link";
import { Download } from "lucide-react";
import { errorMessage } from "@/lib/api-client";
import { AdminHeading } from "@/components/public-forms/admin-kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { dateFr, telecharger, useDecisions } from "@/components/sujets-comite/api";
import { LoadError } from "@/components/admin-programme/kit";

const TONES = { VALIDE_PROGRAMME: "accent", NON_CONFIRME: "danger", AJOURNE: "muted" } as const;

/** Décisions du comité technique et leurs procès-verbaux (contenu figé, empreinte SHA-256). */
export default function DecisionsComitePage() {
  const { data, isLoading, error, refetch } = useDecisions();
  const { push } = useToast();
  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Décisions et procès-verbaux">
        Chaque décision est motivée, rattachée à la version du cahier examinée et enregistrée au journal d&apos;audit.
      </AdminHeading>
      {isLoading && <Skeleton className="h-48" />}
      {error && !data && <LoadError error={error} onRetry={() => void refetch()} />}
      {data && data.length === 0 && <EmptyState title="Aucune décision" description="Le comité n'a encore rendu aucune décision." />}
      {data && data.length > 0 && (
        <ul className="space-y-3" data-testid="decisions-comite">
          {data.map((d) => (
            <li key={d.id} className="flex min-w-0 flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-surface p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{d.numero}</span>
                  <Badge tone={TONES[d.decision]}>{d.decisionLabel}</Badge>
                  <span className="text-xs text-muted-foreground">{dateFr(d.creeLe)}</span>
                </div>
                <Link href={`/comite-technique/sujets/${encodeURIComponent(d.sujet)}`} className="mt-1 block break-words font-medium text-primary-700">
                  {d.sujet} : {d.titre}
                </Link>
                <p className="mt-1 break-words text-sm text-muted-foreground">{d.motif}</p>
                <p className="mt-1 text-xs text-muted-foreground">Membres : {d.membres.map((m) => m.nom).join(", ")}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => telecharger(`/comite-technique/decisions/${d.id}/pv`, `PV-${d.numero}.pdf`).catch((e) => push({ variant: "error", title: errorMessage(e) }))}
              >
                <Download className="h-4 w-4" aria-hidden /> Procès-verbal
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
