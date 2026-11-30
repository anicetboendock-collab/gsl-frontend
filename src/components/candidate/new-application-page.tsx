"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCandidateBase } from "@/components/candidate/candidate-space";
import { CandidateApplications } from "@/components/candidate/applications-page";

/**
 * Ancienne page « Nouvelle candidature » : le formulaire est désormais une modale. L'adresse reste
 * valide (anciens liens, `?problematique=<id>`) : elle affiche la liste des candidatures avec la
 * modale ouverte ; la fermer ramène sur la liste.
 */
export default function NouvelleCandidaturePage() {
  return (
    <Suspense>
      <NouvelleCandidature />
    </Suspense>
  );
}

function NouvelleCandidature() {
  const base = useCandidateBase();
  const router = useRouter();
  const problemId = useSearchParams().get("problematique");
  return (
    <CandidateApplications
      autoOpenNew
      problemId={problemId}
      onNewClosed={() => router.replace(`${base}/candidatures`)}
    />
  );
}
