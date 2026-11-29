"use client";

import { ProgrammeDocumentsPage } from "@/components/dashboard/programme-documents";

/** Rubrique « Documents du Programme » des partenaires financiers (bailleurs) : modèle de simulation économique. */
export default function PartenaireDocumentsProgrammePage() {
  return (
    <ProgrammeDocumentsPage
      title="Documents du Programme"
      endpoint="/documents-du-programme"
      budget
      intro={
        <p>
          Documents réservés aux donateurs, partenaires et autorités du Programme : budget prévisionnel et sa répartition, Protocole de
          transparence financière, Note technique GCL-NT-2026-01 et son modèle de simulation économique, Synthèse du Plan stratégique.
          Les documents qui contiennent des montants du budget sont accessibles aux comptes validés par la Coordination Générale.
        </p>
      }
    />
  );
}
