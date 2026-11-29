"use client";

import { Skeleton } from "@/components/ui/misc";
import { PageHeader, EntityLoadError } from "@/components/arbitrage/badges";
import {
  BeneficialOwnersCard,
  CreateEntityCard,
  EntityProfileCard,
  RseCard,
} from "@/components/arbitrage/entity-panels";
import { useOwnEntity } from "@/components/arbitrage/queries";
import { FicheCallout } from "@/components/registration/fiche-callout";

export default function DonneurOrdreProfilPage() {
  const { entity, isLoading, error } = useOwnEntity("PRINCIPAL");
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (error) return <EntityLoadError error={error} />;
  if (!entity) return <CreateEntityCard kind="PRINCIPAL" />;
  return (
    <div className="space-y-8">
      <PageHeader
        title="Profil de l'entité"
        description="Identification, bénéficiaires effectifs et dotation RSE."
      />
      {/* Fiche d'enregistrement FE-GCL-DONNEUR-ORDRES-2026. */}
      <FicheCallout />
      <EntityProfileCard entity={entity} />
      <BeneficialOwnersCard entity={entity} canEdit />
      <RseCard entity={entity} canEdit />
    </div>
  );
}
