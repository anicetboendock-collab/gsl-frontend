"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, FileIcon, GraduationCap, Lightbulb } from "lucide-react";
import { z } from "zod";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import type { FollowUpDetail, FollowUpItem } from "@/lib/followup";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, Textarea, Input, Label, FieldError } from "@/components/ui/form-fields";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { APPLICATION_STATUS_LABELS } from "@/lib/status-labels";
import { EndorsementSummary, type Endorsement } from "@/components/candidate/encadrement";

interface Application {
  id: string;
  guichetId: string;
  motivation: string | null;
  formData: Record<string, unknown> | null;
  status: string;
  score: number | null;
  decisionComment: string | null;
  submittedAt: string | null;
  guichet: { id: string; name: string; code: string };
  user: { id: string; fullName: string; email: string };
  documents?: { document: { id: string; originalName: string; mimeType: string } }[];
  problem: { id: string; title: string; company: { name: string } } | null;
  /** Accords de l'encadreur et du centre de recherche (Parcours 1). */
  endorsements?: Endorsement[];
}

const reviewSchema = z
  .object({
    decision: z.enum(["UNDER_REVIEW", "INCOMPLETE", "VALIDATED", "REJECTED"]),
    decisionComment: z.string().trim().max(3000).optional(),
    score: z
      .union([z.number().int().min(0).max(100), z.nan()])
      .optional()
      .transform((v) => (v === undefined || Number.isNaN(v) ? undefined : v)),
  })
  .superRefine((data, ctx) => {
    if (
      (data.decision === "REJECTED" || data.decision === "INCOMPLETE") &&
      (!data.decisionComment || data.decisionComment.length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["decisionComment"],
        message: "Un motif d'au moins 5 caractères est obligatoire pour cette décision.",
      });
    }
  });
type ReviewInput = z.infer<typeof reviewSchema>;

const DECISION_OPTIONS: { value: ReviewInput["decision"]; label: string }[] = [
  { value: "UNDER_REVIEW", label: "Mettre en revue" },
  { value: "INCOMPLETE", label: "Marquer incomplète" },
  { value: "VALIDATED", label: "Valider" },
  { value: "REJECTED", label: "Rejeter" },
];

export default function CandidatureDetailPage() {
  const params = useParams<{ id: string }>();
  const { push } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: application, isLoading } = useQuery({
    queryKey: ["admin", "candidatures", params.id],
    queryFn: async () => {
      const res = await apiClient.get<Application>(`/candidatures/${params.id}`);
      return res.data ?? null;
    },
  });

  // Candidature retenue : dossier de suivi du boursier (convention, livrables, bourse par livrable).
  const validated = application?.status === "VALIDATED";
  const { data: followUps } = useQuery({
    queryKey: ["admin", "suivis", "application", params.id],
    queryFn: async () => (await apiClient.get<FollowUpItem[]>(`/admin/suivis?application=${params.id}`)).data ?? [],
    enabled: validated,
  });
  const [opening, setOpening] = useState(false);
  const [decisionOpen, setDecisionOpen] = useState(false);
  async function openFollowUp() {
    setOpening(true);
    try {
      const res = await apiClient.post<FollowUpDetail>("/admin/suivis", { applicationId: params.id });
      push({ title: "Dossier de suivi ouvert", variant: "success" });
      router.push(`/admin/suivi/${res.data!.id}`);
    } catch (error) {
      push({ title: "Ouverture impossible", description: errorMessage(error), variant: "error" });
      setOpening(false);
    }
  }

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
      await apiClient.post(`/candidatures/${params.id}/review`, values);
      push({ title: "Décision enregistrée", variant: "success" });
      setDecisionOpen(false);
      queryClient.invalidateQueries({ queryKey: ["admin", "candidatures"] });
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

  if (!application) {
    return <p className="text-sm text-muted-foreground">Candidature introuvable.</p>;
  }

  const status = APPLICATION_STATUS_LABELS[application.status] ?? {
    label: application.status,
    tone: "default" as const,
  };

  const formEntries = application.formData ? Object.entries(application.formData) : [];

  return (
    <div className="max-w-3xl space-y-6">
      <Link
        href="/admin/candidatures"
        className="focus-ring inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Retour aux candidatures
      </Link>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="font-mono text-xs font-semibold text-kicker">{application.guichet.code}</span>
              <CardTitle className="mt-1">{application.guichet.name}</CardTitle>
              <CardDescription className="mt-1">
                {application.user.fullName} · {application.user.email}
              </CardDescription>
            </div>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap gap-6 text-xs text-muted-foreground">
            <span>
              Soumise le{" "}
              {application.submittedAt ? new Date(application.submittedAt).toLocaleDateString("fr-FR") : "-"}
            </span>
            {application.score !== null && <span>Score actuel : {application.score}</span>}
          </div>

          <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-surface-muted/40 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-2">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-kicker" />
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Problématique visée</p>
                {application.problem ? (
                  <p className="break-words text-sm text-foreground">
                    {application.problem.title} · {application.problem.company.name}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">Candidature libre au guichet</p>
                )}
              </div>
            </div>
            {application.problem && (
              <Link
                href={`/admin/problematiques/${application.problem.id}`}
                className="focus-ring inline-flex shrink-0 items-center gap-1 rounded text-sm font-medium text-primary hover:underline"
              >
                Ouvrir la problématique <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
          {application.problem && (
            <p className="text-xs text-muted-foreground">
              Si vous validez cette candidature, l&apos;entreprise porteuse est prévenue et voit le nom, l&apos;université,
              la filière et la lettre de motivation de l&apos;étudiant (jamais ses documents, ses coordonnées ni le score).
            </p>
          )}

          {application.motivation && (
            <div>
              <h3 className="font-sans text-sm font-semibold text-foreground">Motivation</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{application.motivation}</p>
            </div>
          )}

          {formEntries.length > 0 && (
            <div>
              <h3 className="font-sans text-sm font-semibold text-foreground">Formulaire</h3>
              <dl className="mt-2 divide-y divide-border rounded-lg border border-border">
                {formEntries.map(([key, value]) => (
                  <div key={key} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:gap-4">
                    <dt className="w-full shrink-0 text-xs font-medium text-muted-foreground sm:w-48">{key}</dt>
                    <dd className="text-sm text-foreground">{String(value)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <EndorsementSummary endorsements={application.endorsements ?? []} />

          {application.documents && application.documents.length > 0 && (
            <div>
              <h3 className="font-sans text-sm font-semibold text-foreground">Documents</h3>
              <ul className="mt-2 space-y-2">
                {application.documents.map(({ document }) => (
                  <li
                    key={document.id}
                    className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground"
                  >
                    <FileIcon className="h-4 w-4 text-muted-foreground" />
                    {document.originalName}
                    <span className="text-xs text-muted-foreground">({document.mimeType})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {application.decisionComment && (
            <div>
              <h3 className="font-sans text-sm font-semibold text-foreground">Dernier commentaire</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                {application.decisionComment}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {validated && (
        <Card data-testid="follow-up-card">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <GraduationCap className="mt-0.5 h-5 w-5 shrink-0 text-primary-700" aria-hidden />
              <div className="min-w-0">
                <p className="font-sans text-sm font-semibold text-foreground">Suivi du boursier</p>
                <p className="text-sm text-muted-foreground">
                  {followUps && followUps.length > 0
                    ? `Dossier ouvert : ${followUps[0]!.statusLabel.toLowerCase()}, ${followUps[0]!.progress.validated}/${followUps[0]!.progress.total} livrables validés.`
                    : "Candidature retenue : ouvrez le dossier de suivi (convention, bourse, plan de livrables)."}
                </p>
              </div>
            </div>
            {followUps && followUps.length > 0 ? (
              <Link
                href={`/admin/suivi/${followUps[0]!.id}`}
                className="focus-ring inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-muted"
              >
                Ouvrir le dossier de suivi <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            ) : (
              <Button onClick={() => void openFollowUp()} loading={opening} disabled={!followUps}>
                Ouvrir un dossier de suivi
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Décision</CardTitle>
            <CardDescription>Enregistrez la décision de révision pour cette candidature.</CardDescription>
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
        description="Attribuez un statut, un score éventuel et un motif de décision."
        locked={isSubmitting}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setDecisionOpen(false)} disabled={isSubmitting}>
              Annuler
            </Button>
            <Button type="submit" form="candidature-review-form" loading={isSubmitting}>
              Enregistrer la décision
            </Button>
          </>
        }
      >
        <form id="candidature-review-form" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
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
              <Label htmlFor="score">Score (0-100, optionnel)</Label>
              <Input id="score" type="number" min={0} max={100} {...register("score", { valueAsNumber: true })} />
              <FieldError message={errors.score?.message} />
            </div>
          </div>

          <div>
            <Label htmlFor="decisionComment">
              {selectedDecision === "REJECTED" || selectedDecision === "INCOMPLETE"
                ? "Motif de la décision (obligatoire)"
                : "Commentaire (optionnel)"}
            </Label>
            <Textarea id="decisionComment" rows={4} {...register("decisionComment")} />
            <FieldError message={errors.decisionComment?.message} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
