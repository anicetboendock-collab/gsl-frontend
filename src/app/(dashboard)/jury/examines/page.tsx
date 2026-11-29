"use client";

import { TcoDossierList } from "@/components/tco/dossier-list";

export default function JuryExaminesPage() {
  return (
    <TcoDossierList
      scope="jury"
      basePath="/jury/dossiers"
      statuses={["CHANGES_REQUESTED", "ACCEPTED"]}
      title="Dossiers examinés"
      description="Dossiers pour lesquels le Jury Spécial a demandé une correction ou qu'il a acceptés."
      emptyTitle="Aucun dossier examiné"
    />
  );
}
