"use client";

import { useParams } from "next/navigation";
import { EvaluationWorkspace } from "@/components/arbitrage/evaluation-workspace";
import { useEvaluation } from "@/components/arbitrage/queries";

export default function RegulateurEvaluationPage() {
  const { id } = useParams<{ id: string }>();
  const { data } = useEvaluation(id);
  return (
    <EvaluationWorkspace
      evaluationId={id}
      mode="regulator"
      backHref={data ? `/tableau-de-bord/regulateur/entites/${data.entityId}` : "/tableau-de-bord/regulateur/entites"}
      evaluationHref={(next) => `/tableau-de-bord/regulateur/evaluations/${next}`}
    />
  );
}
