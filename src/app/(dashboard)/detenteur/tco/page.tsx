"use client";

import { TcoDossierList } from "@/components/tco/dossier-list";

/** Detenteur de technologie : simulation d'une production locale sous licence face a l'importation (calculateur du donneur d'ordre). */
export default function DetenteurTcoPage() {
  return (
    <TcoDossierList
      scope="own"
      tool="DO"
      basePath="/detenteur/tco"
      title="Calculateur TCO"
      description="Vérifiez, avec le Programme, qu'une production locale sous licence serait compétitive face à l'importation : comparez le coût complet de l'offre produite au Congo et de l'offre importée."
      emptyTitle="Aucune simulation"
      emptyDescription="Créez un dossier pour simuler le coût complet d'une production locale de votre technologie."
    />
  );
}
