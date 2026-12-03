"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { DecisionsTable, EntityProfileCard, EvaluationsTable } from "@/components/arbitrage/entity-panels";
import { errorMessage, useEntity } from "@/components/arbitrage/queries";
import { formatScore } from "@/lib/arbitrage";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

export default function AuditeurEntitePage() {
  const { id } = useParams<{ id: string }>();
  const { data: entity, isLoading, error, refetch } = useEntity(id);
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!entity && error && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!entity) {
    return (
      <EmptyState
        title="Entité hors mission"
        description={error ? errorMessage(error) : "Aucune invitation active ne couvre cette entité."}
        action={
          <Link href="/tableau-de-bord/auditeur" className="text-primary hover:underline">
            Retour aux missions
          </Link>
        }
      />
    );
  }
  return (
    <div className="space-y-8">
      <div>
        <Link href="/tableau-de-bord/auditeur" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
          <ArrowLeft className="h-4 w-4" /> Missions
        </Link>
        <h1 className="mt-2 font-display text-2xl font-bold text-foreground">{entity.name}</h1>
      </div>
      <EntityProfileCard entity={entity} />
      <Card>
        <CardHeader>
          <CardTitle>Évaluations et pièces probantes</CardTitle>
          <CardDescription>Ouvrez une évaluation pour consulter les notes, télécharger les preuves et signer votre avis d&apos;audit.</CardDescription>
        </CardHeader>
        <CardContent>
          <EvaluationsTable evaluations={entity.evaluations} hrefFor={(e) => `/tableau-de-bord/auditeur/evaluations/${e}`} />
        </CardContent>
      </Card>
      {entity.beneficialOwners.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Bénéficiaires effectifs déclarés</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border text-sm">
              {entity.beneficialOwners.map((b) => (
                <li key={b.id} className="flex items-center justify-between py-2">
                  <span>
                    {b.fullName} ({b.nationality}) {b.isPep && <Badge tone="warning">PPE</Badge>}
                  </span>
                  <span>{formatScore(b.sharePercent)} %</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {entity.decisions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Décisions LSO</CardTitle>
          </CardHeader>
          <CardContent>
            <DecisionsTable decisions={entity.decisions} hrefFor={(d) => {
                // Seule une attestation publiee a une page de verification publique ; sinon, l'index.
                const number = entity.decisions.find((x) => x.id === d)?.attestationNumber;
                return number ? `/lso/verifier/${number}` : "/index-lso";
              }} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
