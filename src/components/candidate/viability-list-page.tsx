"use client";

import { useCandidateBase } from "@/components/candidate/candidate-space";
import { TcoDossierList } from "@/components/tco/dossier-list";

/** Fiches de viabilite de l'etudiant ou du chercheur (calculateur ETU). */
export default function CandidateViabilityListPage() {
  const base = useCandidateBase();
  return (
    <TcoDossierList
      scope="own"
      tool="ETU"
      basePath={`${base}/viabilite`}
      title="Calculateur de viabilité"
      description="Vérifiez que votre solution peut battre le coût réel de l'importé, chiffrez votre courbe d'apprentissage, l'IVP de votre future MPME et le budget de recherche demandé."
      emptyTitle="Aucune fiche de viabilité"
      emptyDescription="Créez une fiche et rattachez-la à votre candidature : votre encadreur et votre centre de recherche pourront la commenter."
    />
  );
}
