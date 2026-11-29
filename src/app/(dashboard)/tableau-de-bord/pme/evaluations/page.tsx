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

const BASE = "/tableau-de-bord/pme/evaluations";

export default function PmeEvaluationsPage() {
  const { entity, isLoading, error } = useOwnEntity("SME");
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (error) return <EntityLoadError error={error} />;
  if (!entity) return <CreateEntityCard kind="SME" />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Auto-évaluations"
        description="IVP (Indice de Valeur Partagée) et SIC (score international complémentaire). Une note soumise est scellée : toute correction passe par une révision motivée."
      />
      <Card>
        <CardHeader>
          <CardTitle>Démarrer une évaluation</CardTitle>
          <CardDescription>
            Une seule évaluation en cours par grille et par période.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StartEvaluation
            entityId={entity.id}
            grids={["IVP", "SIC"]}
            hrefFor={(id) => `${BASE}/${id}`}
            disabled={entity.isBlocked}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Mes évaluations</CardTitle>
          <CardDescription>
            Y compris les grilles renseignées par le Programme (IIAC).
          </CardDescription>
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
