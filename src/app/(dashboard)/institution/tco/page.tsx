"use client";

import { TcoDossierList } from "@/components/tco/dossier-list";

/** Institutions — acheteurs publics validés (rôle PUBLIC_BUYER) : calculateur TCO donneur d'ordre, pour leurs propres achats. */
export default function InstitutionTcoPage() {
  return (
    <TcoDossierList
      scope="own"
      tool="DO"
      basePath="/institution/tco"
      title="Calculateur TCO donneur d'ordre"
      description="Comparez le coût complet de possession des offres pour les achats de votre établissement public."
      emptyTitle="Aucun dossier TCO"
      emptyDescription="Créez un dossier pour comparer des offres sur leur coût complet, pas seulement leur prix."
    />
  );
}
