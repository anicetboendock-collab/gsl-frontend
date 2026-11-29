"use client";

import { TcoDossierList } from "@/components/tco/dossier-list";

export default function PmeTcoPage() {
  return (
    <TcoDossierList
      scope="own"
      tool="PME"
      basePath="/tableau-de-bord/pme/tco"
      title="Argumentaire TCO"
      description="Démontrez à votre client que votre offre locale coûte moins cher sur la durée qu'une offre importée, version après version."
      emptyTitle="Aucun argumentaire TCO"
      emptyDescription="Créez un dossier pour chiffrer votre avantage face à l'importation."
    />
  );
}
