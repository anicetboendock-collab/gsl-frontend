"use client";

import { EndorsementRequestList } from "@/components/supervision/endorsement-requests";

export default function CentreDemandesPage() {
  return (
    <EndorsementRequestList
      basePath="/centre-recherche/demandes"
      title="Demandes d'accueil"
      description="Les étudiants et chercheurs qui souhaitent que votre centre accueille leur mémoire. Acceptez ou déclinez chaque demande : la candidature ne peut être soumise qu'après votre accord."
    />
  );
}
