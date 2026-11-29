"use client";

import { useParams } from "next/navigation";
import { EvaluationWorkspace } from "@/components/arbitrage/evaluation-workspace";

export default function PmeEvaluationPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <EvaluationWorkspace
      evaluationId={id}
      mode="owner"
      backHref="/tableau-de-bord/pme/evaluations"
      evaluationHref={(next) => `/tableau-de-bord/pme/evaluations/${next}`}
    />
  );
}
