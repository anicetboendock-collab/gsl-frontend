"use client";

import { TcoDossierList } from "@/components/tco/dossier-list";

export default function JuryDossiersPage() {
  return (
    <TcoDossierList
      scope="jury"
      basePath="/jury/dossiers"
      statuses={["SUBMITTED"]}
      title="Dossiers à examiner"
      description="Dossiers TCO signés et soumis par leur porteur : examinez les hypothèses et leurs versions, commentez, demandez une correction ou acceptez."
      emptyTitle="Aucun dossier en attente"
      emptyDescription="Les dossiers soumis au Jury Spécial apparaissent ici."
    />
  );
}
