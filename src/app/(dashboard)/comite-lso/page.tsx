"use client";

import Link from "next/link";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/arbitrage/badges";
import { errorMessage, useLsoDecisions } from "@/components/arbitrage/queries";
import { LSO_STAGE_LABELS, formatDateFr, type LsoStage } from "@/lib/arbitrage";

const FILTERS: { value: LsoStage | ""; label: string }[] = [
  { value: "", label: "Tous" },
  { value: "DRAFT", label: "Brouillons" },
  { value: "NOTIFIED", label: "En contradiction" },
  { value: "DECIDED", label: "Décisions rendues" },
];

/** File de travail du Comité d'évaluation LSO du Programme (specification GCL-LSO-2026-01-DEV, section 8). */
export default function ComiteLsoPage() {
  const [stage, setStage] = useState<LsoStage | "">("");
  const { data = [], isLoading, isError, error, refetch } = useLsoDecisions(stage || undefined);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dossiers LSO"
        description="Saisie des dossiers par site, notification du projet de décision, contradiction de 30 jours, décision motivée et validation du Comité. La publication de l&apos;index n&apos;ouvre pas avant le 30 juin 2028 : une décision validée reste interne."
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par étape">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setStage(f.value)}
            aria-pressed={stage === f.value}
            className={`focus-ring rounded-full border px-3 py-1 text-sm ${stage === f.value ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"}`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError ? (
        <EmptyState
          title="Dossiers indisponibles"
          description={errorMessage(error)}
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              Réessayer
            </Button>
          }
        />
      ) : data.length === 0 ? (
        <EmptyState title="Aucun dossier" description="Les décisions rendues par le moteur apparaissent ici, à l'état brouillon." />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="table-stack w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-3">Entreprise</th>
                  <th className="px-4 py-3">Site</th>
                  <th className="px-4 py-3">Classe</th>
                  <th className="px-4 py-3">Étape</th>
                  <th className="px-4 py-3">Projet notifié</th>
                  <th className="px-4 py-3">Attestation</th>
                </tr>
              </thead>
              <tbody>
                {data.map((d) => (
                  <tr key={d.id} className="border-b border-border/60 last:border-0">
                    <td data-primary className="px-4 py-3 font-medium">
                      <Link href={`/comite-lso/decisions/${d.id}`} className="text-foreground hover:text-primary hover:underline">
                        {d.entityName}
                      </Link>
                    </td>
                    <td data-label="Site" className="px-4 py-3">{d.site || "–"}</td>
                    <td data-label="Classe" className="px-4 py-3">{d.classification}</td>
                    <td data-label="Étape" className="px-4 py-3">
                      <Badge tone={LSO_STAGE_LABELS[d.stage].tone}>{LSO_STAGE_LABELS[d.stage].label}</Badge>
                    </td>
                    <td data-label="Projet notifié" className="px-4 py-3">{formatDateFr(d.projectNotifiedOn)}</td>
                    <td data-label="Attestation" className="px-4 py-3 font-mono text-xs">{d.attestationNumber ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
