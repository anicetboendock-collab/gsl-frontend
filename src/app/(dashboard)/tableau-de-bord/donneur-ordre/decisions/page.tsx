"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { PageHeader, EntityLoadError } from "@/components/arbitrage/badges";
import {
  CreateEntityCard,
  DecisionsTable,
} from "@/components/arbitrage/entity-panels";
import { useOwnEntity } from "@/components/arbitrage/queries";

export default function DonneurOrdreDecisionsPage() {
  const { entity, isLoading, error } = useOwnEntity("PRINCIPAL");
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (error) return <EntityLoadError error={error} />;
  if (!entity) return <CreateEntityCard kind="PRINCIPAL" />;
  return (
    <div className="space-y-8">
      <PageHeader
        title="Décisions LSO"
        description="Chaque décision conserve les versions de grilles et de seuils qui l'ont produite. Vous disposez de 30 jours de contradiction avant toute publication dans l'index public."
      />
      <Card>
        <CardContent className="pt-5">
          <DecisionsTable
            decisions={entity.decisions}
            hrefFor={(id) => `/tableau-de-bord/donneur-ordre/decisions/${id}`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
