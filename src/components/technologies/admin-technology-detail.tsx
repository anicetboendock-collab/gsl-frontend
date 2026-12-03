"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, FileText, Link2, Lock, Trash2 } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  DOCUMENT_KIND_LABELS,
  formatDate,
  formatDateTime,
  HOLDER_TYPE_LABELS,
  LICENCE_TYPE_LABELS,
  PATENT_STATUS_LABELS,
  REVIEW_DECISION_LABELS,
  SECTOR_LABELS,
  TRL_LEVELS,
  type AdminTechnology,
  type CandidateProblem,
} from "@/lib/technologies";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { ReadOnlyField, TechnologyStatusBadge } from "@/components/technologies/shared";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

const DECISIONS = [
  { value: "UNDER_REVIEW", label: "Mettre en examen" },
  { value: "CHANGES_REQUESTED", label: "Demander des compléments (retour en brouillon)" },
  { value: "REJECTED", label: "Ne pas retenir" },
  { value: "COMMENT", label: "Commentaire seul" },
];

/** Administration d'une fiche technologie : examen, appariement manuel, rapport, proposition de licence. */
export function AdminTechnologyDetail() {
  const { id } = useParams<{ id: string }>();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data: tech, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "technologie", id],
    queryFn: async () => (await apiClient.get<AdminTechnology>(`/admin/technologies/${id}`)).data ?? null,
    enabled: !!id,
  });
  const { data: candidates, isError: candidatesFailed, error: candidatesError, refetch: reloadCandidates } = useQuery({
    queryKey: ["admin", "technologie", id, "candidats"],
    queryFn: async () => (await apiClient.get<CandidateProblem[]>(`/admin/technologies/${id}/verrous-candidats`)).data ?? [],
    enabled: !!id,
  });

  const [decision, setDecision] = useState("UNDER_REVIEW");
  const [comment, setComment] = useState("");
  const [problemId, setProblemId] = useState("");
  const [rationale, setRationale] = useState("");
  const [summary, setSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const available = useMemo(() => (candidates ?? []).filter((p) => !p.alreadyMatched), [candidates]);

  async function run(label: string, action: () => Promise<unknown>, success: string, after?: () => void) {
    setBusy(label);
    try {
      await action();
      push({ title: success, variant: "success" });
      after?.();
      void queryClient.invalidateQueries({ queryKey: ["admin", "technologie", id] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "technologies"] });
    } catch (error) {
      push({ title: "Action impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(null);
    }
  }

  async function download(documentId: string) {
    try {
      const res = await apiClient.post<{ url: string }>(`/documents/${documentId}/download-link`);
      if (res.data?.url) window.open(res.data.url, "_blank", "noopener");
    } catch (error) {
      push({ title: "Téléchargement impossible", description: errorMessage(error), variant: "error" });
    }
  }

  const back = (
    <Link href="/admin/technologies" className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" />
      Retour aux technologies
    </Link>
  );
  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }
  if (isError && !tech && !isRefusal(error)) {
    return (
      <div className="space-y-6">
        {back}
        <LoadError error={error} onRetry={() => void refetch()} />
      </div>
    );
  }
  if (!tech) {
    return (
      <div className="space-y-6">
        {back}
        <EmptyState title="Fiche introuvable" />
      </div>
    );
  }

  const report = tech.matchReport;
  const reportSummary = summary ?? report?.summary ?? "";
  const closed = tech.status === "DRAFT" || tech.status === "REJECTED";

  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-6">
      {back}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold text-kicker">
            {tech.formCode}
            {tech.reference ? ` · ${tech.reference}` : ""}
          </p>
          <h1 className="mt-1 break-words font-display text-2xl font-bold text-foreground">{tech.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {tech.holder.organization ?? tech.holder.fullName} · {tech.holder.fullName} ({tech.holder.email})
            {tech.holder.holderType ? ` · ${HOLDER_TYPE_LABELS[tech.holder.holderType]}` : ""}
            {tech.holder.country ? ` · ${tech.holder.country}` : ""}
          </p>
        </div>
        <TechnologyStatusBadge status={tech.status} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Fiche technologie</CardTitle>
              <CardDescription>
                Soumise le {formatDate(tech.submittedAt) ?? "-"}
                {tech.ndaAcceptance
                  ? ` · accord de confidentialité v${tech.ndaAcceptance.version} signé par ${tech.ndaAcceptance.signatureName} le ${formatDateTime(tech.ndaAcceptance.acceptedAt)}`
                  : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <ReadOnlyField label="Description">{tech.description}</ReadOnlyField>
                </div>
                <ReadOnlyField label="Maturité">{tech.trl ? TRL_LEVELS.find((l) => l.value === tech.trl)?.label : null}</ReadOnlyField>
                <ReadOnlyField label="Filières">{tech.sectors.map((s) => SECTOR_LABELS[s] ?? s).join(", ")}</ReadOnlyField>
                <div className="sm:col-span-2">
                  <ReadOnlyField label="Preuves de maturité">{tech.maturityEvidence}</ReadOnlyField>
                </div>
                <div className="sm:col-span-2">
                  <ReadOnlyField label="Applications">{tech.applications}</ReadOnlyField>
                </div>
                <div className="sm:col-span-2">
                  <ReadOnlyField label="Références industrielles">{tech.industrialReferences}</ReadOnlyField>
                </div>
                <ReadOnlyField label="Brevet">{tech.patentStatus ? PATENT_STATUS_LABELS[tech.patentStatus] : null}</ReadOnlyField>
                <ReadOnlyField label="Titre ou numéro">{[tech.patentTitle, tech.patentNumber].filter(Boolean).join(" · ")}</ReadOnlyField>
                <ReadOnlyField label="Pays de protection">{tech.patentCountries.join(", ")}</ReadOnlyField>
                <div className="sm:col-span-2">
                  <ReadOnlyField label="Conditions de licence et de transfert envisagées">{tech.licenceConditions}</ReadOnlyField>
                </div>
                <div className="sm:col-span-2">
                  <ReadOnlyField label="Assistance technique et formation">{tech.transferSupport}</ReadOnlyField>
                </div>
              </dl>
              {tech.documents.length > 0 && (
                <ul className="mt-5 divide-y divide-border border-t border-border pt-3">
                  {tech.documents.map((link) => (
                    <li key={link.id} className="flex min-w-0 flex-wrap items-center gap-2 py-2 text-sm">
                      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 break-words">
                        {link.document.originalName}
                        <span className="block text-xs text-muted-foreground">{DOCUMENT_KIND_LABELS[link.kind] ?? link.kind}</span>
                      </span>
                      <button type="button" onClick={() => void download(link.document.id)} className="focus-ring inline-flex items-center gap-1 rounded text-xs font-medium text-primary hover:underline">
                        <Download className="h-3.5 w-3.5" /> Télécharger
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card data-testid="admin-matching">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Link2 className="h-4 w-4 text-primary" />
                Appariement avec les verrous
              </CardTitle>
              <CardDescription>
                Rapprochement manuel avec les verrous publiés. Le détenteur ne voit les verrous qu&apos;une fois le rapport publié ; un
                verrou anonyme lui apparaît comme « Entreprise confidentielle ».
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {(report?.matches ?? []).length > 0 && (
                <ul className="space-y-3">
                  {report!.matches.map((match) => (
                    <li key={match.id} className="rounded-xl border border-border p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-medium text-foreground">{match.problem.title}</p>
                          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            {match.problem.guichet.code} · {match.problem.company.name}
                            {match.problem.isAnonymous && (
                              <Badge tone="warning">
                                <Lock className="h-3 w-3" /> Anonyme
                              </Badge>
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void run("remove", () => apiClient.delete(`/admin/technologies/${id}/appariements/${match.id}`), "Rapprochement retiré")}
                          className="focus-ring inline-flex items-center gap-1 rounded text-xs font-medium text-danger hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Retirer
                        </button>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground">{match.rationale}</p>
                    </li>
                  ))}
                </ul>
              )}
              {!closed && (
                <div className="space-y-3 rounded-xl border border-dashed border-border p-4">
                  {candidatesFailed && !candidates && <LoadError error={candidatesError} onRetry={() => void reloadCandidates()} />}
                  <div>
                    <Label htmlFor="match-problem">Verrou publié</Label>
                    <Select id="match-problem" value={problemId} onChange={(e) => setProblemId(e.target.value)}>
                      <option value="">Choisir un verrou…</option>
                      {available.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.guichet.code} · {p.title} ({p.company.name}
                          {p.isAnonymous ? ", anonyme" : ""})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="match-rationale">Justification (lue par le détenteur)</Label>
                    <Textarea id="match-rationale" rows={3} value={rationale} onChange={(e) => setRationale(e.target.value)} />
                  </div>
                  <Button
                    variant="outline"
                    loading={busy === "match"}
                    disabled={!problemId || rationale.trim().length < 10}
                    onClick={() =>
                      void run(
                        "match",
                        () => apiClient.post(`/admin/technologies/${id}/appariements`, { problemId, rationale: rationale.trim() }),
                        "Verrou rapproché",
                        () => {
                          setProblemId("");
                          setRationale("");
                          void queryClient.invalidateQueries({ queryKey: ["admin", "technologie", id, "candidats"] });
                        },
                      )
                    }
                  >
                    Rapprocher ce verrou
                  </Button>
                </div>
              )}
              {!closed && (
                <div className="space-y-3">
                  <Label htmlFor="report-summary">Synthèse du rapport d&apos;appariement</Label>
                  <Textarea id="report-summary" rows={4} value={reportSummary} onChange={(e) => setSummary(e.target.value)} />
                  <HelpText>
                    {report?.publishedAt ? `Rapport publié le ${formatDateTime(report.publishedAt)} ; republier met à jour la synthèse.` : "Le rapport n'est pas encore publié."}
                  </HelpText>
                  <Button
                    loading={busy === "report"}
                    disabled={reportSummary.trim().length < 20 || (report?.matches ?? []).length === 0}
                    onClick={() =>
                      void run("report", () => apiClient.post(`/admin/technologies/${id}/rapport`, { summary: reportSummary.trim() }), "Rapport publié", () => setSummary(null))
                    }
                  >
                    Publier le rapport d&apos;appariement
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          {/* Guichet Co-Research : une technologie appariee peut fonder un binome d'innovation. */}
          {tech.status === "MATCHED" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Binôme Co-Research</CardTitle>
                <CardDescription>Associer le détenteur à un jeune chercheur ou diplômé congolais pour co-créer une MPME technologique.</CardDescription>
              </CardHeader>
              <CardContent>
                <Link href={`/admin/technologies/binomes?technologie=${tech.id}`} className="focus-ring inline-flex rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface-muted">
                  Constituer un binôme
                </Link>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Examen</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="review-decision">Décision</Label>
                <Select id="review-decision" value={decision} onChange={(e) => setDecision(e.target.value)}>
                  {DECISIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="review-comment">Commentaire (transmis au détenteur)</Label>
                <Textarea id="review-comment" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} />
              </div>
              <Button
                className="w-full justify-center"
                loading={busy === "review"}
                onClick={() =>
                  void run("review", () => apiClient.post(`/admin/technologies/${id}/revue`, { decision, comment: comment.trim() }), "Décision enregistrée", () =>
                    setComment(""),
                  )
                }
              >
                Enregistrer
              </Button>
              {tech.reviews.length > 0 && (
                <ol className="space-y-2 border-t border-border pt-3">
                  {tech.reviews.map((r) => (
                    <li key={r.id} className="text-sm">
                      <p className="text-xs text-muted-foreground">
                        {REVIEW_DECISION_LABELS[r.decision] ?? r.decision} · {formatDateTime(r.createdAt)}
                        {r.reviewerName ? ` · ${r.reviewerName}` : ""}
                      </p>
                      {r.comment && <p className="whitespace-pre-wrap break-words text-foreground">{r.comment}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Proposition de conditions de licence</CardTitle>
            </CardHeader>
            <CardContent>
              {tech.licenceProposal ? (
                <dl className="space-y-3">
                  <ReadOnlyField label="Forme">{LICENCE_TYPE_LABELS[tech.licenceProposal.licenceType] ?? tech.licenceProposal.licenceType}</ReadOnlyField>
                  <ReadOnlyField label="Territoire">{tech.licenceProposal.territory}</ReadOnlyField>
                  <ReadOnlyField label="Durée">{tech.licenceProposal.duration}</ReadOnlyField>
                  <ReadOnlyField label="Droit d'entrée">{tech.licenceProposal.upfrontFee}</ReadOnlyField>
                  <ReadOnlyField label="Redevances">{tech.licenceProposal.royalties}</ReadOnlyField>
                  <ReadOnlyField label="Assistance technique">{tech.licenceProposal.technicalAssistance}</ReadOnlyField>
                  <ReadOnlyField label="Formation">{tech.licenceProposal.training}</ReadOnlyField>
                  <ReadOnlyField label="Autres conditions">{tech.licenceProposal.otherConditions}</ReadOnlyField>
                  <p className="text-xs text-muted-foreground">
                    {tech.licenceProposal.submittedAt ? `Transmise le ${formatDateTime(tech.licenceProposal.submittedAt)}` : "Brouillon non transmis"}
                  </p>
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">Aucune proposition pour le moment.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
