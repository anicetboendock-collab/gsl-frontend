"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Building2, CheckCircle2, Circle, FileText, Info, Lightbulb, Pencil, Send, XCircle } from "lucide-react";
import { useCandidateBase } from "@/components/candidate/candidate-space";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HelpText, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { Reveal } from "@/components/motion/reveal";
import { DynamicFormRenderer } from "@/components/forms/dynamic-form-renderer";
import { groupFieldsIntoSteps, validateStepFields } from "@/components/forms/dynamic-form-steps";
import {
  DEFAULT_APPLICATION_FORM_SCHEMA,
  fieldsForProfile,
  type ApplicantProfile,
  type FormSchema,
} from "@/modules/forms/dynamic-form";
import {
  EncadrementSection,
  EndorsementSummary,
  endorsementPayload,
  type CenterChoice,
  type Endorsement,
  type EndorsementRequirements,
  type SupervisorChoice,
} from "@/components/candidate/encadrement";
import {
  checkApplicationCompleteness,
  decisionNotice,
  documentChecklist,
  reviewStages,
  type DecisionNotice,
  type ReviewStage,
} from "@/components/candidate/application-review";
import { APPLICATION_STATUS_LABELS } from "@/lib/status-labels";
import { usePublishedProblems } from "@/components/problems/problem-views";

interface Guichet {
  id: string;
  name: string;
  code: string;
  slug: string;
  applicationFormSchema: FormSchema | null;
}

interface ApplicationDocument {
  document: { id: string; originalName: string; mimeType: string };
}

interface ApplicationDetail {
  id: string;
  guichetId: string;
  motivation: string | null;
  formData: Record<string, unknown> | null;
  status: string;
  score: number | null;
  decisionComment: string | null;
  submittedAt: string | null;
  createdAt: string;
  problemId: string | null;
  problem: { id: string; title: string; company: { name: string } } | null;
  guichet: Guichet;
  documents: ApplicationDocument[];
  applicantProfile?: ApplicantProfile;
  /** Formulaire du guichet reduit aux champs du profil du candidat (etudiant ou chercheur). */
  formSchema?: FormSchema;
  endorsements?: Endorsement[];
  endorsementRequirements?: EndorsementRequirements;
}

/** Problematique a laquelle la candidature repond (ou mention « candidature libre »). */
function LinkedProblemCard({ problem }: { problem: ApplicationDetail["problem"] }) {
  const base = useCandidateBase();
  return (
    <Card data-testid="linked-problem">
      <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-kicker" />
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Problématique visée</p>
            {problem ? (
              <>
                <p className="mt-1 break-words text-sm font-semibold text-foreground">{problem.title}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                  {problem.company.name}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                Candidature libre au guichet, sans problématique d&apos;entreprise précise.
              </p>
            )}
          </div>
        </div>
        {problem && (
          <Link
            href={`${base}/problematiques/${problem.id}`}
            className="focus-ring inline-flex shrink-0 items-center gap-1 rounded text-sm font-medium text-primary hover:underline"
          >
            Voir la problématique <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </CardContent>
    </Card>
  );
}

/** Cycle de revue : soumise → en revue → décision (incomplète | validée | rejetée). */
function ReviewTimeline({ stages }: { stages: ReviewStage[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-2" aria-label="Cycle de revue" data-testid="review-timeline">
      {stages.map((stage, index) => {
        const Icon = stage.state === "done" ? CheckCircle2 : stage.state === "failed" ? XCircle : Circle;
        return (
          <li
            key={stage.id}
            aria-current={stage.state === "current" ? "step" : undefined}
            className={cn(
              "flex items-center gap-1.5 text-sm",
              stage.state === "pending" && "text-muted-foreground",
              stage.state === "current" && "font-semibold text-foreground",
              stage.state === "done" && "text-success",
              stage.state === "failed" && "font-semibold text-danger",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {stage.label}
            {index < stages.length - 1 && <ArrowRight className="ml-1 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}

const NOTICE_STYLES: Record<DecisionNotice["tone"], string> = {
  info: "bg-primary-50 border-primary-200",
  warning: "bg-warning/10 border-warning/30",
  success: "bg-success/10 border-success/30",
  danger: "bg-danger/10 border-danger/30",
};

/** Décision du guichet : message selon le statut, score et commentaire (visibles du candidat, étudiant ou chercheur). */
function DecisionPanel({ notice, score, comment }: { notice: DecisionNotice; score: number | null; comment: string | null }) {
  const Icon = notice.tone === "warning" ? AlertTriangle : notice.tone === "danger" ? XCircle : notice.tone === "success" ? CheckCircle2 : Info;
  return (
    <div
      className={cn("rounded-xl border p-4 text-sm", NOTICE_STYLES[notice.tone])}
      role={notice.tone === "warning" || notice.tone === "danger" ? "alert" : "status"}
      data-testid="decision-panel"
    >
      <p className="flex items-center gap-2 font-medium text-foreground">
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {notice.title}
      </p>
      <p className="mt-1 text-muted-foreground">{notice.body}</p>
      {score !== null && (
        <p className="mt-3 text-foreground">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Score : </span>
          <span data-testid="decision-score">{score}/100</span>
        </p>
      )}
      {comment && (
        <div className="mt-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Commentaire du guichet</p>
          <p className="mt-1 whitespace-pre-wrap text-foreground" data-testid="decision-comment">
            {comment}
          </p>
        </div>
      )}
    </div>
  );
}

export default function CandidateApplicationDetailPage() {
  return (
    <Suspense>
      <CandidateApplicationDetail />
    </Suspense>
  );
}

function CandidateApplicationDetail() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const pathname = usePathname();
  const openRequested = useSearchParams().get("completer") === "1";
  const autoOpened = useRef(false);
  const [editOpen, setEditOpen] = useState(false);
  const { push } = useToast();
  const queryClient = useQueryClient();

  const { data: application, isLoading, isError, refetch } = useQuery({
    queryKey: ["application", id],
    queryFn: async () => {
      const res = await apiClient.get<ApplicationDetail>(`/candidatures/${id}`);
      return res.data ?? null;
    },
  });

  const [motivation, setMotivation] = useState("");
  const [formData, setFormData] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [problemId, setProblemId] = useState("");
  const [supervisorChoice, setSupervisorChoice] = useState<SupervisorChoice | undefined>(undefined);
  const [centerChoice, setCenterChoice] = useState<CenterChoice | undefined>(undefined);
  const { data: guichetProblems } = usePublishedProblems(application?.guichetId);

  useEffect(() => {
    if (application && !hydrated) {
      setMotivation(application.motivation ?? "");
      setFormData(application.formData ?? {});
      setProblemId(application.problemId ?? "");
      setHydrated(true);
    }
  }, [application, hydrated]);

  // Brouillon tout juste créé (?completer=1) : la modale de saisie s'ouvre d'elle-même, puis l'adresse est nettoyée.
  useEffect(() => {
    if (application?.status === "DRAFT" && hydrated && openRequested && !autoOpened.current) {
      autoOpened.current = true;
      setEditOpen(true);
      router.replace(pathname, { scroll: false });
    }
  }, [application?.status, hydrated, openRequested, pathname, router]);

  if (isError || (!isLoading && !application)) {
    return (
      <EmptyState
        title="Candidature introuvable"
        description="Elle n'existe pas, ne vous appartient pas, ou le chargement a échoué."
        action={
          <Button variant="outline" onClick={() => refetch()}>
            Réessayer
          </Button>
        }
      />
    );
  }
  if (isLoading || !application) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner />
      </div>
    );
  }

  const schema: FormSchema =
    application.formSchema ??
    fieldsForProfile(application.guichet.applicationFormSchema ?? DEFAULT_APPLICATION_FORM_SCHEMA, application.applicantProfile);
  const endorsements = application.endorsements ?? [];
  const requirements = application.endorsementRequirements ?? null;
  const hasUnsavedChoice = supervisorChoice !== undefined || centerChoice !== undefined;
  const currentData = hydrated ? formData : (application.formData ?? {});
  const completeness = checkApplicationCompleteness(schema, currentData);
  const documents = documentChecklist(schema, currentData);
  const notice = decisionNotice(application.status, application.decisionComment, application.score);
  const hasUnsavedText =
    hydrated &&
    (motivation !== (application.motivation ?? "") || JSON.stringify(formData) !== JSON.stringify(application.formData ?? {}));
  const canSubmit = !!requirements?.ready && !hasUnsavedChoice && completeness.complete;
  const statusMeta = APPLICATION_STATUS_LABELS[application.status] ?? {
    label: application.status,
    tone: "default" as const,
  };
  const isDraft = application.status === "DRAFT";

  // La problematique n'est renvoyee que si elle a change : une problematique close depuis ne bloque pas l'enregistrement.
  function draftPayload() {
    const changed = (application?.problemId ?? "") !== problemId;
    return {
      motivation,
      formData,
      ...(changed ? { problemId: problemId || null } : {}),
      ...endorsementPayload(supervisorChoice, centerChoice),
    };
  }

  function afterSave() {
    setSupervisorChoice(undefined);
    setCenterChoice(undefined);
    queryClient.invalidateQueries({ queryKey: ["application", id] });
  }

  async function handleSaveDraft() {
    setSaving(true);
    try {
      await apiClient.patch(`/candidatures/${id}`, draftPayload());
      push({
        title: "Brouillon enregistré",
        description: hasUnsavedChoice ? "Les demandes d'encadrement ont été envoyées." : undefined,
        variant: "success",
      });
      afterSave();
      setEditOpen(false);
    } catch (error) {
      push({
        title: "Échec de l'enregistrement",
        description: error instanceof ApiClientError ? error.message : "Réessayez.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitApplication() {
    setSubmitting(true);
    setErrors({});
    try {
      // On enregistre d'abord le brouillon pour s'assurer que motivation/formData
      // sont a jour cote serveur avant la validation de soumission.
      await apiClient.patch(`/candidatures/${id}`, draftPayload());
      afterSave();

      const documentIds = schema
        .filter((field) => field.type === "file")
        .map((field) => formData[field.name])
        .filter((value): value is string => typeof value === "string");

      await apiClient.post(`/candidatures/${id}/submit`, { documentIds });
      push({ title: "Candidature soumise", description: "Votre candidature a bien été transmise.", variant: "success" });
      setHydrated(false);
      queryClient.invalidateQueries({ queryKey: ["application", id] });
      queryClient.invalidateQueries({ queryKey: ["applications", "own"] });
    } catch (error) {
      if (error instanceof ApiClientError && error.code === "VALIDATION_ERROR") {
        const issues = (error.issues as Record<string, string>) ?? {};
        setErrors(issues);
        push({
          title: "Formulaire incomplet",
          description: "Corrigez les champs signalés avant de soumettre.",
          variant: "error",
        });
      } else {
        push({
          title: "Échec de la soumission",
          description: error instanceof ApiClientError ? error.message : "Réessayez.",
          variant: "error",
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  // --- Modale de saisie : une étape par groupe de champs du formulaire dynamique ---------------------------------
  const fieldGroups = groupFieldsIntoSteps(schema);

  function clearErrors(names: string[]) {
    setErrors((prev) => {
      const next = { ...prev };
      for (const name of names) delete next[name];
      return next;
    });
  }

  const editSteps: ModalStep[] = [
    {
      id: "candidature",
      label: "Votre candidature",
      content: (
        <div className="space-y-6">
          <div>
            <Label htmlFor="problemId">Problématique d&apos;entreprise visée (facultatif)</Label>
            <Select id="problemId" value={problemId} onChange={(e) => setProblemId(e.target.value)}>
              <option value="">Aucune : candidature libre au guichet</option>
              {application.problem && !guichetProblems?.some((p) => p.id === application.problem?.id) && (
                <option value={application.problem.id}>
                  {application.problem.title} · {application.problem.company.name}
                </option>
              )}
              {(guichetProblems ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} · {p.company.name}
                </option>
              ))}
            </Select>
            <HelpText>
              Problématiques publiées dans ce guichet. En choisissant l&apos;une d&apos;elles, vous indiquez que votre
              mémoire ou votre projet y répond ; l&apos;entreprise verra votre profil si votre candidature est validée.
            </HelpText>
            {errors.problemId && <p className="mt-1 text-sm text-danger">{errors.problemId}</p>}
          </div>

          <div>
            <Label htmlFor="motivation">Lettre de motivation</Label>
            <Textarea
              id="motivation"
              value={motivation}
              onChange={(e) => setMotivation(e.target.value)}
              rows={6}
              placeholder={
                problemId
                  ? "Expliquez en quoi votre mémoire répond à cette problématique..."
                  : "Expliquez votre motivation pour ce guichet..."
              }
            />
            {errors.motivation && <p className="mt-1 text-sm text-danger">{errors.motivation}</p>}
          </div>
        </div>
      ),
    },
    ...fieldGroups.map<ModalStep>((group) => ({
      id: group.id,
      label: group.label,
      // Validation Zod des champs de l'étape avant de passer à la suivante (le brouillon reste, lui, enregistrable).
      validate: () => {
        const stepErrors = validateStepFields(group.fields, formData);
        clearErrors(group.fields.map((f) => f.name));
        if (Object.keys(stepErrors).length > 0) {
          setErrors((prev) => ({ ...prev, ...stepErrors }));
          return false;
        }
        return true;
      },
      content: (
        <DynamicFormRenderer
          schema={group.fields}
          values={formData}
          onChange={(name, value) => setFormData((prev) => ({ ...prev, [name]: value }))}
          errors={errors}
        />
      ),
    })),
    {
      id: "encadrement",
      label: "Encadrement",
      content: (
        <EncadrementSection
          endorsements={endorsements}
          requirements={requirements}
          editable
          supervisorChoice={supervisorChoice}
          centerChoice={centerChoice}
          onSupervisorChange={setSupervisorChoice}
          onCenterChange={setCenterChoice}
        />
      ),
    },
  ];

  // Erreurs renvoyées par le serveur à la soumission : rappelées sur la page.
  const labelOf = (name: string) =>
    name === "motivation"
      ? "Lettre de motivation"
      : name === "problemId"
        ? "Problématique"
        : (schema.find((f) => f.name === name)?.label ?? name);
  const issueEntries = Object.entries(errors);

  return (
    <div>
      <Reveal>
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <span className="font-mono text-xs font-semibold text-kicker">{application.guichet.code}</span>
            <h1 className="mt-1 font-display text-2xl font-bold text-foreground">{application.guichet.name}</h1>
          </div>
          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
        </div>
      </Reveal>

      {!isDraft && (
        <Reveal delay={0.02} className="mt-6 space-y-4">
          <ReviewTimeline stages={reviewStages(application.status)} />
          {notice && <DecisionPanel notice={notice} score={application.score} comment={application.decisionComment} />}
        </Reveal>
      )}

      <Reveal delay={0.03} className="mt-6">
        <LinkedProblemCard problem={application.problem} />
      </Reveal>

      <Reveal delay={0.05} className="mt-8 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{isDraft ? "Ma candidature (brouillon)" : "Résumé de la candidature"}</CardTitle>
            {isDraft && (
              <CardDescription>
                Complétez votre candidature dans la fenêtre de saisie, étape par étape, puis soumettez-la. Vous pouvez
                enregistrer un brouillon à tout moment.
              </CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-5">
            {application.motivation && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Lettre de motivation</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{application.motivation}</p>
              </div>
            )}

            {schema.map((field) => {
              const value = application.formData?.[field.name];
              if (value === undefined || value === null || value === "") return null;
              if (field.type === "file") return null;
              return (
                <div key={field.name}>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{field.label}</p>
                  <p className="mt-1 text-sm text-foreground">{Array.isArray(value) ? value.join(", ") : String(value)}</p>
                </div>
              );
            })}

            <EndorsementSummary endorsements={endorsements} />

            {(application.documents?.length ?? 0) > 0 && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Documents joints</p>
                <ul className="mt-2 space-y-1.5">
                  {(application.documents ?? []).map((d) => (
                    <li key={d.document.id} className="flex items-center gap-2 text-sm text-foreground">
                      <FileText className="h-4 w-4 text-primary" />
                      {d.document.originalName}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {isDraft && (
              <>
                {issueEntries.length > 0 && (
                  <div className="rounded-xl bg-danger/10 p-4 text-sm text-foreground" role="alert" data-testid="submit-errors">
                    <p className="font-medium">Formulaire incomplet : corrigez les champs signalés.</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
                      {issueEntries.map(([name, message]) => (
                        <li key={name}>
                          {labelOf(name)} : {message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div data-testid="documents-checklist">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Pièces du dossier</p>
                  <ul className="mt-2 space-y-1.5">
                    {documents.map((doc) => (
                      <li key={doc.name} className="flex flex-wrap items-center gap-2 text-sm text-foreground" data-testid={`document-${doc.name}`}>
                        {doc.attached ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                        ) : (
                          <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        )}
                        <span className="min-w-0">{doc.label}</span>
                        <Badge tone={doc.attached ? "success" : doc.required ? "warning" : "muted"}>
                          {doc.attached ? "Joint" : doc.required ? "Obligatoire" : "Facultatif"}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>

                {hasUnsavedText && (
                  <p className="text-sm text-muted-foreground" role="status" data-testid="unsaved-changes">
                    Des modifications ne sont pas encore enregistrées : ouvrez la fenêtre de saisie et enregistrez le brouillon.
                  </p>
                )}

                {!completeness.complete && (
                  <div className="rounded-xl bg-warning/10 p-4 text-sm text-foreground" data-testid="submit-incomplete" role="status">
                    <p className="font-medium">Dossier incomplet : à compléter avant la soumission.</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
                      {completeness.missing.map((item) => (
                        <li key={item.name}>
                          {item.label} : {item.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {(!requirements?.ready || hasUnsavedChoice) && (
                  <div className="rounded-xl bg-warning/10 p-4 text-sm text-foreground" data-testid="submit-blocked" role="status">
                    <p className="font-medium">Soumission possible après l&apos;accord de votre encadrement.</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
                      {hasUnsavedChoice && <li>Enregistrez le brouillon pour envoyer vos demandes.</li>}
                      {(requirements?.missing ?? []).map((message) => (
                        <li key={message}>{message}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row">
                  <Button variant="outline" onClick={() => setEditOpen(true)} className="inline-flex items-center gap-2">
                    <Pencil className="h-4 w-4" />
                    Compléter ma candidature
                  </Button>
                  <Button
                    onClick={handleSubmitApplication}
                    loading={submitting}
                    disabled={!canSubmit}
                    className="inline-flex items-center gap-2"
                  >
                    <Send className="h-4 w-4" />
                    Soumettre ma candidature
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </Reveal>

      {isDraft && (
        <MultiStepModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          size="lg"
          icon={<Pencil />}
          title="Compléter ma candidature"
          description={`Guichet ${application.guichet.code} · ${application.guichet.name}`}
          steps={editSteps}
          submitLabel="Enregistrer le brouillon"
          submitting={saving}
          onSubmit={handleSaveDraft}
        />
      )}
    </div>
  );
}
