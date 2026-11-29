"use client";

import { ProgrammeDocumentsPage } from "@/components/dashboard/programme-documents";

/** Version INTERNE du modèle de simulation économique : jamais affichée dans un autre tableau de bord ni sur le site public. */
export default function EconomisteEnChefPage() {
  return (
    <ProgrammeDocumentsPage
      title="Économiste en chef du projet"
      endpoint="/economiste/documents"
      intro={
        <p>
          Version interne du modèle de simulation économique (annexe chiffrée de la Note technique GCL-NT-2026-01). Document confidentiel :
          réservé à l&apos;Économiste en chef du projet et à l&apos;administration, ne pas diffuser. La version destinée aux bailleurs est
          publiée dans leur rubrique « Documents du Programme ».
        </p>
      }
    />
  );
}
