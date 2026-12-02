"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, Textarea, Label, FieldError } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { AnonymousBadge } from "@/components/problems/anonymity";
import { ConfidentialityBadge, ProblemStatusBadge } from "@/components/problems/confidentiality";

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

const reviewSchema = z
  .object({
    decision: z.enum(["UNDER_REVIEW", "PUBLISHED", "REJECTED", "CLOSED"]),
    comment: z.string().trim().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "REJECTED" && (!data.comment || data.comment.length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["comment"],
        message: "Un motif d'au moins 5 caractères est obligatoire en cas de rejet.",
      });
    }
  });
type ReviewInput = z.infer<typeof reviewSchema>;

const DECISION_OPTIONS: { value: ReviewInput["decision"]; label: string }[] = [
  { value: "UNDER_REVIEW", label: "Mettre en revue" },
  { value: "PUBLISHED", label: "Publier" },
  { value: "REJECTED", label: "Rejeter" },
  { value: "CLOSED", label: "Clôturer" },
];

export default function ProblematiqueDetailPage() {
  const params = useParams<{ id: string }>();
  const { push } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [decisionOpen, setDecisionOpen] = useState(false);

  const { data: problem, isLoading } = useQuery({
    queryKey: ["admin", "problematiques", params.id],
    queryFn: async () => {
      const res = await apiClient.get<Problem>(`/problematiques/${params.id}`);
      return res.data ?? null;
    },
  });

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ReviewInput>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { decision: "UNDER_REVIEW" },
  });
  const selectedDecision = watch("decision");

  async function onSubmit(values: ReviewInput) {
    try {
      await apiClient.post(`/problematiques/${params.id}/review`, values);
      push({ title: "Décision enregistrée", variant: "success" });
      setDecisionOpen(false);
      queryClient.invalidateQueries({ queryKey: ["admin", "problematiques"] });
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        push({ title: "Décision impossible", description: error.message, variant: "error" });
      }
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
              <ConfidentialityBadge value={problem.confidentiality} />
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
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Décision</CardTitle>
            <CardDescription>Enregistrez la décision de révision pour cette problématique.</CardDescription>
          </div>
          <Button type="button" onClick={() => setDecisionOpen(true)}>
            Enregistrer une décision
          </Button>
        </CardHeader>
      </Card>

      <Modal
        open={decisionOpen}
        onClose={() => setDecisionOpen(false)}
        title="Décision de révision"
        description="Choisissez le statut de révision et précisez un motif si nécessaire."
        locked={isSubmitting}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setDecisionOpen(false)} disabled={isSubmitting}>
              Annuler
            </Button>
            <Button type="submit" form="problematique-review-form" loading={isSubmitting}>
              Enregistrer la décision
            </Button>
          </>
        }
      >
        <form id="problematique-review-form" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <div>
            <Label htmlFor="decision">Décision</Label>
            <Select id="decision" {...register("decision")}>
              {DECISION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            <FieldError message={errors.decision?.message} />
          </div>

          <div>
            <Label htmlFor="comment">
              {selectedDecision === "REJECTED" ? "Motif du rejet (obligatoire)" : "Commentaire (optionnel)"}
            </Label>
            <Textarea id="comment" rows={4} {...register("comment")} />
            <FieldError message={errors.comment?.message} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
