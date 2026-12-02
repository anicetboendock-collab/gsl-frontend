"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { ConfidentialityBadge, ProblemStatusBadge } from "@/components/problems/confidentiality";
import { ReviewDecisionModal } from "@/components/admin/review-decision-modal";
import { AnonymousBadge } from "@/components/problems/anonymity";

interface Problem {
  id: string;
  title: string;
  description: string;
  challenge: string;
  status: string;
  confidentiality: string;
  /** Publie sans le nom de l'entreprise : l'administration voit le nom reel, le public « Entreprise confidentielle ». */
  isAnonymous?: boolean;
  budgetIndicative: number | null;
  deadline: string | null;
  createdAt: string;
  guichet: { id: string; name: string; code: string };
  company: { name: string };
}

export default function ProblematiqueDetailPage() {
  const params = useParams<{ id: string }>();
  const { push } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: problem, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "problematiques", params.id],
    queryFn: async () => {
      const res = await apiClient.get<Problem>(`/problematiques/${params.id}`);
      return res.data ?? null;
    },
  });

  const [deciding, setDeciding] = useState(false);

  async function onSubmit(values: Record<string, unknown>) {
    try {
      await apiClient.post(`/problematiques/${params.id}/review`, values);
      push({ title: "Décision enregistrée", variant: "success" });
      queryClient.invalidateQueries({ queryKey: ["admin", "problematiques"] });
      setDeciding(false);
      router.refresh();
    } catch (error) {
      push({ title: "Décision impossible", description: errorMessage(error), variant: "error" });
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-3xl space-y-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="max-w-3xl space-y-3 rounded-xl border border-danger/40 bg-surface p-5 text-sm">
        <p className="font-medium text-foreground">Impossible de charger la problématique.</p>
        <Button variant="outline" onClick={() => void refetch()}>
          Réessayer
        </Button>
      </div>
    );
  }

  if (!problem) {
    return <p className="text-sm text-muted-foreground">Problématique introuvable.</p>;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Link
        href="/admin/problematiques"
        className="focus-ring inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Retour aux problématiques
      </Link>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="font-mono text-xs font-semibold text-kicker">{problem.guichet.code}</span>
              <CardTitle className="mt-1">{problem.title}</CardTitle>
              <CardDescription className="mt-1">
                {problem.company?.name ?? "-"} · {problem.guichet.name}
              </CardDescription>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <ProblemStatusBadge status={problem.status} />
              {problem.isAnonymous && <AnonymousBadge />}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap gap-6 text-xs text-muted-foreground">
            <span>Soumise le {new Date(problem.createdAt).toLocaleDateString("fr-FR")}</span>
            {problem.deadline && <span>Échéance : {new Date(problem.deadline).toLocaleDateString("fr-FR")}</span>}
            {problem.budgetIndicative != null && (
              <span>Budget indicatif : {problem.budgetIndicative.toLocaleString("fr-FR")} USD</span>
            )}
            <span className="inline-flex items-center gap-1.5">
              Confidentialité : <ConfidentialityBadge value={problem.confidentiality} />
            </span>
          </div>

          <div>
            <h3 className="font-sans text-sm font-semibold text-foreground">Description</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{problem.description}</p>
          </div>

          <div>
            <h3 className="font-sans text-sm font-semibold text-foreground">Défi</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{problem.challenge}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Décision</CardTitle>
          <CardDescription>Enregistrez la décision de révision pour cette problématique.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Publier, rejeter ou clôturer exige un motif d&apos;au moins 10 caractères.
          </p>
          <Button onClick={() => setDeciding(true)} data-testid="decision-open">
            Prendre une décision
          </Button>
          <ReviewDecisionModal kind="problem" open={deciding} onClose={() => setDeciding(false)} onSubmit={onSubmit} />
        </CardContent>
      </Card>
    </div>
  );
}
