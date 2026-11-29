"use client";

import { EndorsementRequestList } from "@/components/supervision/endorsement-requests";

export default function ProfesseurEncadrementsPage() {
  return (
    <EndorsementRequestList
      basePath="/professeur/encadrements"
      title="Demandes d'encadrement"
      description="Les étudiants et chercheurs qui vous désignent comme encadreur de leur mémoire. Acceptez ou déclinez chaque demande : la candidature ne peut être soumise qu'après votre accord."
    />
  );
}
