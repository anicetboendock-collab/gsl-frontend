"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Building2, FileText, GraduationCap, Inbox, Lightbulb } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { ENDORSEMENT_STATUS_LABELS } from "@/lib/status-labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import {
  countByStatus,
  filterRequests,
  validateDecision,
  type EndorsementDecision,
  type RequestFilter,
} from "@/components/supervision/endorsement-logic";
import { Modal } from "@/components/ui/modal";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/misc";
import { Reveal, RevealGroup, RevealItem } from "@/components/motion/reveal";
import { useToast } from "@/components/ui/toast";
import { IdentityAccessPanel } from "@/components/problems/identity-access";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/**
 * Demandes d'encadrement recues (GET /encadrements) : un professeur y voit les memoires qu'on lui
 * demande d'encadrer, un centre de recherche ceux qu'on lui demande d'accueillir. Resume limite au
 * necessaire (jamais les coordonnees du candidat).
 */
export interface EndorsementRequest {
  id: string;
  kind: "SUPERVISOR" | "RESEARCH_CENTER";
  status: string;
  comment: string | null;
  decidedAt: string | null;
  createdAt: string;
  researchCenter: { id: string; name: string; acronym: string | null } | null;
  application: {
    id: string;
    status: string;
    applicantProfile: "STUDENT" | "RESEARCHER";
    motivation: string | null;
    createdAt: string;
    submittedAt: string | null;
    guichet: { id: string; name: string; code: string };
    problem: { id: string; title: string; isAnonymous?: boolean; company: { name: string } } | null;
    candidate: { fullName: string; profileType: "STUDENT" | "RESEARCHER"; fields: { label: string; value: string }[] };
    documents: { label: string; name: string }[];
  };
  otherEndorsements: { kind: "SUPERVISOR" | "RESEARCH_CENTER"; status: string; name: string | null }[];
}

const PROFILE_LABEL = { STUDENT: "Étudiant", RESEARCHER: "Chercheur" } as const;
const KIND_LABEL = { SUPERVISOR: "Encadreur", RESEARCH_CENTER: "Centre de recherche" } as const;

function StatusBadge({ status }: { status: string }) {
  const meta = ENDORSEMENT_STATUS_LABELS[status] ?? { label: status, tone: "default" as const };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function useEndorsementRequests(status = "") {
  return useQuery({
    queryKey: ["encadrements", status],
    queryFn: async () =>
      (await apiClient.get<EndorsementRequest[]>(`/encadrements${status ? `?status=${status}` : ""}`)).data ?? [],
  });
}

export function EndorsementRequestList({ basePath, title, description }: { basePath: string; title: string; description: string }) {
  const [filter, setFilter] = useState<RequestFilter>("PENDING");
  const [search, setSearch] = useState("");
  // Toutes les demandes sont chargées une fois : compteurs et filtre se calculent côté client.
  const { data: all, isLoading, isError, refetch, isFetching } = useEndorsementRequests("");
  const counts = countByStatus(all ?? []);
  const data = filterRequests(all ?? [], filter, search);
  const emptyTitle = search.trim() !== "" ? "Aucun résultat" : filter === "PENDING" ? "Aucune demande en attente" : "Aucune demande";

  return (
    <div className="min-w-0 space-y-6">
      <Reveal>
        <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>
      </Reveal>
      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <Label htmlFor="request-status">Afficher</Label>
          <Select id="request-status" value={filter} onChange={(e) => setFilter(e.target.value as RequestFilter)}>
            <option value="PENDING">En attente de réponse ({counts.PENDING})</option>
            <option value="ACCEPTED">Acceptées ({counts.ACCEPTED})</option>
            <option value="DECLINED">Refusées ({counts.DECLINED})</option>
            <option value="ALL">Toutes ({counts.ALL})</option>
          </Select>
        </div>
        <div className="min-w-0">
          <Label htmlFor="request-search">Rechercher</Label>
          <Input
            id="request-search"
            type="search"
            placeholder="Candidat, sujet ou guichet"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      {isLoading ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : isError ? (
        <EmptyState
          title="Impossible de charger les demandes"
          description="Une erreur est survenue. Vérifiez votre connexion puis réessayez."
          action={
            <Button variant="outline" onClick={() => void refetch()} loading={isFetching}>
              Réessayer
            </Button>
          }
        />
      ) : data.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description="Les candidats qui vous désignent dans leur candidature apparaîtront ici. Aucun courriel n'est envoyé automatiquement : consultez cette liste régulièrement."
        />
      ) : (
        <RevealGroup className="grid gap-4">
          {data.map((request) => (
            <RevealItem key={request.id}>
              <Link href={`${basePath}/${request.id}`} className="focus-ring block rounded-2xl" data-testid="endorsement-request">
                <Card className="transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md">
                  <CardContent className="flex min-w-0 flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
                        <span className="min-w-0 break-words">{request.application.candidate.fullName}</span>
                        <Badge tone="muted">{PROFILE_LABEL[request.application.candidate.profileType]}</Badge>
                        <Badge tone="default">{KIND_LABEL[request.kind]}</Badge>
                      </p>
                      <p className="mt-1 flex min-w-0 items-center gap-1.5 text-sm text-foreground">
                        <Lightbulb className="h-3.5 w-3.5 shrink-0 text-kicker" />
                        <span className="min-w-0 truncate">
                          {request.application.problem
                            ? `${request.application.problem.title} · ${request.application.problem.company.name}`
                            : `Candidature libre · ${request.application.guichet.name}`}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {request.researchCenter ? `Pour ${request.researchCenter.name} · ` : ""}
                        Reçue le {new Date(request.createdAt).toLocaleDateString("fr-FR")}
                        {request.decidedAt ? ` · répondue le ${new Date(request.decidedAt).toLocaleDateString("fr-FR")}` : ""}
                      </p>
                    </div>
                    <StatusBadge status={request.status} />
                  </CardContent>
                </Card>
              </Link>
            </RevealItem>
          ))}
        </RevealGroup>
      )}
    </div>
  );
}

export function EndorsementRequestDetail({ id, basePath }: { id: string; basePath: string }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [comment, setComment] = useState("");
  const [deciding, setDeciding] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [replyOpen, setReplyOpen] = useState(false);
  const { data: request, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["encadrement", id],
    queryFn: async () => (await apiClient.get<EndorsementRequest>(`/encadrements/${id}`)).data ?? null,
    enabled: !!id,
  });

  async function decide(decision: EndorsementDecision) {
    const problem = validateDecision(decision, comment);
    setReasonError(problem);
    if (problem) return;
    setDeciding(decision);
    try {
      await apiClient.post(`/encadrements/${id}/decision`, { decision, comment: comment.trim() });
      push({
        title: "Réponse enregistrée",
        description:
          decision === "ACCEPTED"
            ? "Votre accord apparaît dans le suivi du candidat (aucun courriel n'est envoyé automatiquement)."
            : "Votre refus et son motif apparaissent dans le suivi du candidat (aucun courriel n'est envoyé automatiquement).",
        variant: "success",
      });
      setReplyOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["encadrement", id] });
      void queryClient.invalidateQueries({ queryKey: ["encadrements"] });
    } catch (error) {
      push({ title: "Réponse impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setDeciding(null);
    }
  }

  const backLink = (
    <Link
      href={basePath}
      className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" />
      Retour aux demandes
    </Link>
  );

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }
  if (isError && !request && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (isError || !request) {
    return (
      <div className="space-y-6">
        {backLink}
        <EmptyState title="Demande introuvable" description="Elle ne vous est pas adressée ou n'existe plus." />
      </div>
    );
  }

  const { application } = request;
  const canDecide = request.status === "PENDING" && application.status === "DRAFT";

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6">
      {backLink}
      <Reveal>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {request.kind === "SUPERVISOR"
                ? "Demande d'encadrement"
                : `Demande d'accueil${request.researchCenter ? ` · ${request.researchCenter.name}` : ""}`}
            </p>
            <h1 className="mt-1 break-words font-display text-2xl font-bold text-foreground">
              {application.candidate.fullName}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {PROFILE_LABEL[application.candidate.profileType]} · guichet {application.guichet.code} · {application.guichet.name}
            </p>
          </div>
          <StatusBadge status={request.status} />
        </div>
      </Reveal>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lightbulb className="h-4 w-4 text-kicker" />
            Sujet du mémoire
          </CardTitle>
          <CardDescription className="break-words">
            {application.problem
              ? `${application.problem.title} · ${application.problem.company.name}`
              : "Candidature libre au guichet, sans problématique d'entreprise précise."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {application.motivation && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Motivation</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{application.motivation}</p>
            </div>
          )}
          {application.candidate.fields.length > 0 && (
            <dl className="grid gap-3 sm:grid-cols-2">
              {application.candidate.fields.map((field) => (
                <div key={field.label} className="min-w-0">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{field.label}</dt>
                  <dd className="mt-1 break-words text-sm text-foreground">{field.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {application.documents.length > 0 && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Pièces jointes</p>
              <ul className="mt-2 space-y-1.5">
                {application.documents.map((doc) => (
                  <li key={doc.label} className="flex min-w-0 items-center gap-2 text-sm text-foreground">
                    <FileText className="h-4 w-4 shrink-0 text-primary" />
                    <span className="min-w-0 break-words">
                      {doc.label} : {doc.name}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* Verrou anonyme : identite communiquee au seul encadreur / centre d'un candidat retenu, sous engagement. */}
          {application.problem?.isAnonymous && <IdentityAccessPanel problemId={application.problem.id} />}
          {request.otherEndorsements.length > 0 && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Autre accord demandé</p>
              <ul className="mt-2 space-y-1.5">
                {request.otherEndorsements.map((other) => (
                  <li key={other.kind} className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-foreground">
                    {other.kind === "SUPERVISOR" ? (
                      <GraduationCap className="h-4 w-4 shrink-0 text-primary" />
                    ) : (
                      <Building2 className="h-4 w-4 shrink-0 text-primary" />
                    )}
                    <span className="min-w-0 break-words">
                      {KIND_LABEL[other.kind]} : {other.name ?? "invité, pas encore inscrit"}
                    </span>
                    <StatusBadge status={other.status} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <Card data-testid="endorsement-decision">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Inbox className="h-4 w-4 text-primary" />
            Votre réponse
          </CardTitle>
          <CardDescription>
            {request.kind === "SUPERVISOR"
              ? "Acceptez-vous d'encadrer ce mémoire pour ce sujet ? Le candidat ne pourra soumettre sa candidature qu'après votre accord."
              : "Votre centre accepte-t-il d'accueillir ce travail ? Le candidat ne pourra soumettre sa candidature qu'après votre accord."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {canDecide ? (
            <>
              <Button onClick={() => setReplyOpen(true)}>Répondre à la demande</Button>
              <Modal
                open={replyOpen}
                onClose={() => {
                  setReplyOpen(false);
                  setReasonError(null);
                }}
                locked={deciding !== null}
                size="md"
                icon={<Inbox />}
                title="Votre réponse"
                description={
                  request.kind === "SUPERVISOR"
                    ? "Acceptez-vous d'encadrer ce mémoire pour ce sujet ?"
                    : "Votre centre accepte-t-il d'accueillir ce travail ?"
                }
                footer={
                  <>
                    <Button variant="ghost" onClick={() => setReplyOpen(false)} disabled={deciding !== null}>
                      Annuler
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => decide("DECLINED")}
                      loading={deciding === "DECLINED"}
                      disabled={deciding !== null}
                    >
                      Décliner
                    </Button>
                    <Button onClick={() => decide("ACCEPTED")} loading={deciding === "ACCEPTED"} disabled={deciding !== null}>
                      Accepter
                    </Button>
                  </>
                }
              >
                <Label htmlFor="endorsement-comment">Message pour le candidat (obligatoire en cas de refus : indiquez le motif)</Label>
                <Textarea
                  id="endorsement-comment"
                  rows={4}
                  maxLength={2000}
                  value={comment}
                  aria-invalid={reasonError ? true : undefined}
                  aria-describedby={reasonError ? "endorsement-comment-error" : undefined}
                  onChange={(e) => {
                    setComment(e.target.value);
                    if (reasonError) setReasonError(null);
                  }}
                />
                {reasonError && (
                  <p id="endorsement-comment-error" role="alert" className="mt-1 text-sm text-danger">
                    {reasonError}
                  </p>
                )}
              </Modal>
            </>
          ) : (
            <div className="space-y-2 text-sm text-foreground">
              <p>
                {request.status === "PENDING"
                  ? "La candidature a été soumise : cette demande n'est plus modifiable."
                  : `Réponse donnée le ${request.decidedAt ? new Date(request.decidedAt).toLocaleDateString("fr-FR") : "-"}.`}
              </p>
              {request.comment && (
                <p className="whitespace-pre-wrap break-words text-muted-foreground">
                  {request.status === "DECLINED" ? "Motif : " : ""}« {request.comment} »
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
