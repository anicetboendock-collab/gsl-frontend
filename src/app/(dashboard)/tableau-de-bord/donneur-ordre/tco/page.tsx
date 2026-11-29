"use client";

import { TcoDossierList } from "@/components/tco/dossier-list";

export default function DonneurOrdreTcoPage() {
  return (
    <div className="space-y-10">
      <TcoDossierList
        scope="own"
        tool="DO"
        basePath="/tableau-de-bord/donneur-ordre/tco"
        title="Calculateur TCO"
        description="Comparez le coût complet de possession des offres (équipement, intrant, service), enregistrez vos hypothèses en versions et soumettez-les au Jury Spécial."
        emptyTitle="Aucun dossier TCO"
        emptyDescription="Créez un dossier pour comparer des offres sur leur coût complet, pas seulement leur prix."
      />
      {/* Une entreprise donneuse d'ordre ne voit les resultats d'une MPME que si celle-ci les lui partage. */}
      <TcoDossierList
        scope="shared"
        basePath="/tableau-de-bord/donneur-ordre/tco"
        heading="h2"
        title="Argumentaires partagés par des MPME"
        description="Les argumentaires TCO que des MPME ont choisi de vous partager : consultez-les et commentez-les."
        emptyTitle="Aucun argumentaire partagé"
        emptyDescription="Une MPME peut partager son argumentaire TCO avec vous depuis son espace."
      />
    </div>
  );
}
