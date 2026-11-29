"use client";

import { useCandidateBase } from "@/components/candidate/candidate-space";
import { TcoDossierEditor } from "@/components/tco/dossier-editor";

export default function CandidateViabilityDossierPage() {
  const base = useCandidateBase();
  return <TcoDossierEditor tool="ETU" basePath={`${base}/viabilite`} />;
}
