"use client";

import { ProgrammeDocumentsPage } from "@/components/dashboard/programme-documents";

/** Rubrique Elle Fournit des donneurs d'ordre (note GCL-SITE-2026-11-EF, 8.2) : calculateur TCO, bibliothèque protégée. */
export default function DonneurOrdreElleFournitPage() {
  return (
    <ProgrammeDocumentsPage
      title="Elle Fournit"
      endpoint="/donneur-ordre/elle-fournit/documents"
      intro={
        <p>
          Calculateur TCO Elle Fournit (classeur GCL-EF-CL-2026-03) : comparez le coût total d&apos;un fournisseur actuel et d&apos;une
          fournisseuse Elle Fournit, et estimez les points gagnés à l&apos;Indice Genre du Contenu Local. Réservé aux donneurs d&apos;ordre.
        </p>
      }
    />
  );
}
