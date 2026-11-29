"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { PageHeader, EntityLoadError } from "@/components/arbitrage/badges";
import {
  CreateEntityCard,
  EvaluationsTable,
  StartEvaluation,
} from "@/components/arbitrage/entity-panels";
import { useOwnEntity } from "@/components/arbitrage/queries";

const BASE = "/tableau-de-bord/donneur-ordre/evaluations";

export default function DonneurOrdreEvaluationsPage() {
  const { entity, isLoading, error } = useOwnEntity("PRINCIPAL");
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (error) return <EntityLoadError error={error} />;
  if (!entity) return <CreateEntityCard kind="PRINCIPAL" />;
  return (
    <div className="space-y-8">
      <PageHeader
        title="Évaluations"
        description="Vous renseignez le PCL (et le SIC). L'IIAC est évalué par le Programme ou un auditeur invité, jamais par l'entité ; l'IAC est calculé à partir de la collecte citoyenne."
      />
      <Card>
        <CardHeader>
          <CardTitle>Démarrer une auto-évaluation</CardTitle>
          <CardDescription>
            Une note soumise est scellée ; toute correction passe par une
            révision motivée.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StartEvaluation
            entityId={entity.id}
            grids={["PCL", "SIC"]}
            hrefFor={(id) => `${BASE}/${id}`}
            disabled={entity.isBlocked}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Toutes les évaluations de l&apos;entité</CardTitle>
        </CardHeader>
        <CardContent>
          <EvaluationsTable
            evaluations={entity.evaluations}
            hrefFor={(id) => `${BASE}/${id}`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
