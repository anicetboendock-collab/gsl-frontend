"use client";

import { TcoDossierEditor } from "@/components/tco/dossier-editor";
import { TcoDossierList } from "@/components/tco/dossier-list";

/** Encadrement (encadreur, centre de recherche) : fiches de viabilite des memoires encadres, en lecture et commentaire. */
export function SupervisedViabilityList({ basePath }: { basePath: string }) {
  return (
    <TcoDossierList
      scope="supervised"
      basePath={basePath}
      title="Dossiers de viabilité"
      description="Fiches de viabilité rattachées aux mémoires que vous encadrez : consultez les hypothèses et leurs versions, et commentez-les."
      emptyTitle="Aucune fiche de viabilité"
      emptyDescription="Les fiches apparaissent ici dès qu'un candidat que vous encadrez en rattache une à sa candidature."
    />
  );
}

export function SupervisedViabilityDossier({ basePath }: { basePath: string }) {
  return <TcoDossierEditor basePath={basePath} />;
}
