"use client";

import { useParams } from "next/navigation";
import { EvaluationWorkspace } from "@/components/arbitrage/evaluation-workspace";
import { useEvaluation } from "@/components/arbitrage/queries";

export default function AuditeurEvaluationPage() {
  const { id } = useParams<{ id: string }>();
  const { data } = useEvaluation(id);
  return (
    <EvaluationWorkspace
      evaluationId={id}
      mode="auditor"
      backHref={data ? `/tableau-de-bord/auditeur/entites/${data.entityId}` : "/tableau-de-bord/auditeur"}
      evaluationHref={(next) => `/tableau-de-bord/auditeur/evaluations/${next}`}
    />
  );
}
