"use client";

import { useParams } from "next/navigation";
import { EvaluationWorkspace } from "@/components/arbitrage/evaluation-workspace";

export default function DonneurOrdreEvaluationPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <EvaluationWorkspace
      evaluationId={id}
      mode="owner"
      backHref="/tableau-de-bord/donneur-ordre/evaluations"
      evaluationHref={(next) => `/tableau-de-bord/donneur-ordre/evaluations/${next}`}
    />
  );
}
