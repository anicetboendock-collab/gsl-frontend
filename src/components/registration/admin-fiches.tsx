"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Gavel, History, Pencil, Settings2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { FormModal } from "@/components/admin/motif-modal";
import { QueryState, LoadError, isRefusal } from "@/components/admin-programme/kit";
import { KyuConfirmModal } from "@/components/kyu/confirm-modal";
import { useToast } from "@/components/ui/toast";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  CANDIDATE_STATUS_LABELS,
  contextOf,
  FICHE_KIND_LABELS,
  FICHE_STATUS_META,
  formatDateTime,
  type AdminFicheDetail,
  type AdminFicheItem,
  type Answers,
  type FicheKind,
  type FicheStatus,
  type RegistrationParameter,
} from "@/lib/registration";
import { FicheField, FicheNote } from "@/components/registration/fiche-fields";
import { FicheAnswers } from "@/components/registration/fiche-summary";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

const BASE = "/admin/fiches-enregistrement";

function StatusBadge({ status }: { status: FicheStatus }) {
  const meta = FICHE_STATUS_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

/** File des fiches d'enregistrement soumises (Cadre réservé à GCL). */
export function AdminFicheList() {
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const params = new URLSearchParams();
  if (kind) params.set("fiche", kind);
  if (status) params.set("statut", status);
  if (query.trim()) params.set("q", query.trim());
  const qs = params.toString();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "fiches-enregistrement", qs],
    queryFn: async () => (await apiClient.get<AdminFicheItem[]>(`/admin/fiches-enregistrement${qs ? `?${qs}` : ""}`)).data ?? [],
  });

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Fiches d&apos;enregistrement</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Fiches FE-GCL-ETUDIANT-2026, FE-GCL-ENCADREUR-2026, FE-GCL-LABORATOIRE-2026 et FE-GCL-DONNEUR-ORDRES-2026 soumises : examen et
          décision du Cadre réservé à GCL.
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-4 p-4 sm:grid-cols-3">
          <div className="min-w-0">
            <Label htmlFor="fiche-filter-kind">Fiche</Label>
            <Select id="fiche-filter-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Toutes les fiches</option>
              {(Object.keys(FICHE_KIND_LABELS) as FicheKind[]).map((k) => (
                <option key={k} value={k}>
                  {FICHE_KIND_LABELS[k]}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="fiche-filter-status">Statut</Label>
            <Select id="fiche-filter-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Toutes (hors brouillons)</option>
              {(Object.keys(FICHE_STATUS_META) as FicheStatus[])
                .filter((s) => s !== "NOT_STARTED")
                .map((s) => (
                  <option key={s} value={s}>
                    {FICHE_STATUS_META[s].label}
                  </option>
                ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="fiche-filter-q">Recherche</Label>
            <Input id="fiche-filter-q" type="search" value={query} placeholder="N° de dossier, nom, e-mail" onChange={(e) => setQuery(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <QueryState
        isLoading={isLoading}
        error={data ? null : error}
        onRetry={() => void refetch()}
        isEmpty={!data?.length}
        emptyTitle="Aucune fiche"
        emptyDescription="Aucune fiche d'enregistrement ne correspond à ces filtres."
      >
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="table-stack w-full min-w-[820px] text-left text-sm" data-testid="admin-fiches-table">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-3 font-medium">N° de dossier</th>
                  <th className="px-5 py-3 font-medium">Candidat ou structure</th>
                  <th className="px-5 py-3 font-medium">Fiche</th>
                  <th className="px-5 py-3 font-medium">Domaine</th>
                  <th className="px-5 py-3 font-medium">Soumise le</th>
                  <th className="px-5 py-3 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(data ?? []).map((fiche) => {
                  const href = `${BASE}/${fiche.id}`;
                  return (
                    <tr key={fiche.id} className="transition-colors hover:bg-surface-muted/60">
                      <td data-label="N° de dossier" className="px-5 py-4 font-mono text-xs">
                        <Link href={href} className="focus-ring rounded">
                          {fiche.reference ?? "-"}
                        </Link>
                      </td>
                      <td data-primary className="px-5 py-4">
                        <Link href={href} className="focus-ring block rounded">
                          <span className="font-medium text-foreground">{fiche.displayName}</span>
                          <span className="block break-all text-xs text-muted-foreground">{fiche.email}</span>
                        </Link>
                      </td>
                      <td data-label="Fiche" className="px-5 py-4">
                        <span className="block font-mono text-xs">{fiche.formCode}</span>
                        {fiche.candidateStatus && <span className="text-xs text-muted-foreground">{CANDIDATE_STATUS_LABELS[fiche.candidateStatus]}</span>}
                        {fiche.applicationType === "RESUBMISSION" && <span className="block text-xs text-muted-foreground">Resoumission</span>}
                      </td>
                      <td data-label="Domaine" className="px-5 py-4">
                        {fiche.domainLabel ?? "-"}
                      </td>
                      <td data-label="Soumise le" className="px-5 py-4">
                        {formatDateTime(fiche.submittedAt)}
                      </td>
                      <td data-label="Statut" className="px-5 py-4">
                        <StatusBadge status={fiche.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </QueryState>

      <ParametersCard />
    </div>
  );
}

/** Textes « à confirmer » des fiches : valeur par defaut tant que la direction ne les a pas arretes. */
function ParametersCard() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "fiches-enregistrement", "parametres"],
    queryFn: async () => (await apiClient.get<RegistrationParameter[]>("/admin/fiches-enregistrement/parametres")).data ?? [],
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Settings2 className="h-4 w-4 text-primary" aria-hidden="true" />
          Valeurs à arrêter par la direction
        </CardTitle>
        <CardDescription>Textes affichés aux candidats dans les sections dont la base n&apos;est pas encore arbitrée.</CardDescription>
      </CardHeader>
      <CardContent>
        <QueryState
          isLoading={isLoading}
          error={data ? null : error}
          onRetry={() => void refetch()}
          isEmpty={!data?.length}
          emptyTitle="Aucune valeur à arrêter"
          skeletonCount={2}
        >
          <div className="divide-y divide-border">
            {(data ?? []).map((param) => (
              <ParameterItem key={param.key} param={param} />
            ))}
          </div>
        </QueryState>
      </CardContent>
    </Card>
  );
}

function ParameterItem({ param }: { param: RegistrationParameter }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(param.value);
  const [dialog, setDialog] = useState<"edit" | "reset" | null>(null);
  const id = `fiche-param-${param.key}`;

  async function save(value: string): Promise<boolean> {
    try {
      const res = await apiClient.put<RegistrationParameter[]>("/admin/fiches-enregistrement/parametres", { parameter: param.key, value });
      if (res.data) queryClient.setQueryData(["admin", "fiches-enregistrement", "parametres"], res.data);
      push({ title: "Paramètre enregistré", variant: "success" });
      setDialog(null);
      return true;
    } catch (error) {
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
      return false;
    }
  }

  return (
    <div className="min-w-0 space-y-2 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium text-foreground">{param.label}</p>
        {param.isDefault ? <Badge tone="warning">Valeur par défaut, à confirmer</Badge> : <Badge tone="success">Arrêtée</Badge>}
      </div>
      <p className="whitespace-pre-line break-words rounded-lg bg-surface-muted/60 p-3 text-sm text-foreground">{param.value || "-"}</p>
      <HelpText>{param.note}</HelpText>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          aria-label={`Modifier : ${param.label}`}
          onClick={() => {
            setDraft(param.value);
            setDialog("edit");
          }}
        >
          <Pencil className="h-4 w-4" aria-hidden="true" /> Modifier
        </Button>
        {!param.isDefault && (
          <Button size="sm" variant="ghost" onClick={() => setDialog("reset")}>
            Revenir à la valeur par défaut
          </Button>
        )}
      </div>
      <FormModal
        open={dialog === "edit"}
        onClose={() => setDialog(null)}
        title="Modifier le texte"
        description="Ce texte est affiché aux candidats."
        submitLabel="Enregistrer"
        canSubmit={draft.trim() !== param.value}
        onSubmit={async () => {
          await save(draft);
        }}
      >
        <Label htmlFor={id}>{param.label}</Label>
        <Textarea id={id} rows={5} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <HelpText>{param.note}</HelpText>
      </FormModal>
      <KyuConfirmModal
        open={dialog === "reset"}
        onClose={() => setDialog(null)}
        title="Revenir à la valeur par défaut ?"
        description={param.label}
        confirmLabel="Confirmer le retour à la valeur par défaut"
        onConfirm={() => save("")}
      >
        <p className="whitespace-pre-line break-words text-sm text-muted-foreground">
          Le texte arrêté sera remplacé par : « {param.default} »
        </p>
      </KyuConfirmModal>
    </div>
  );
}

/** Detail d'une fiche : toutes les reponses et pieces, puis le Cadre réservé à GCL (decision). */
export function AdminFicheDetailPage({ id }: { id: string }) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "fiche-enregistrement", id],
    queryFn: async () => (await apiClient.get<AdminFicheDetail>(`/admin/fiches-enregistrement/${id}`)).data ?? null,
  });
  const back = (
    <Link href={BASE} className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Retour aux fiches
    </Link>
  );
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (isError && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (isError || !data) {
    return (
      <div className="space-y-6">
        {back}
        <EmptyState title="Fiche introuvable" description="Cette fiche n'existe pas ou a été supprimée." />
      </div>
    );
  }
  const { definition, fiche } = data;
  const ctx = contextOf(fiche);
  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-6" data-testid="admin-fiche-detail">
      {back}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold text-kicker">
            {definition.formCode} · dossier n° {fiche.reference ?? "-"}
          </p>
          <h1 className="mt-1 break-words font-display text-2xl font-bold text-foreground">{fiche.user.fullName}</h1>
          <p className="mt-1 break-all text-sm text-muted-foreground">{fiche.user.email}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Soumise le {formatDateTime(fiche.submittedAt)}
            {fiche.candidateStatus ? ` · ${CANDIDATE_STATUS_LABELS[fiche.candidateStatus]}` : ""}
            {fiche.applicationType === "RESUBMISSION" ? ` · resoumission du dossier ${fiche.previousReference ?? "-"}` : ""}
            {fiche.kyuReference ? ` · identité vérifiée par le KYU (${fiche.kyuReference})` : ""}
          </p>
        </div>
        <StatusBadge status={fiche.status} />
      </div>

      <DecisionForm data={data} />

      <div className="space-y-2">
        <h2 className="font-display text-lg font-semibold text-foreground">Réponses du candidat</h2>
        <FicheAnswers definition={definition} fiche={fiche} ctx={ctx} />
      </div>
    </div>
  );
}

function DecisionForm({ data }: { data: AdminFicheDetail }) {
  const { reviewDefinition, fiche } = data;
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState(fiche.review.decision ?? "");
  const [answers, setAnswers] = useState<Answers>(fiche.review.reviewAnswers ?? {});
  const [followUp, setFollowUp] = useState(fiche.review.followUp);
  const [message, setMessage] = useState(fiche.review.applicantMessage);
  const [source, setSource] = useState(fiche.source ?? "");
  const [sourcePrecision, setSourcePrecision] = useState(fiche.sourcePrecision ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const locked = fiche.status === "DRAFT";
  const checkDecision = () => {
    if (!decision) {
      setError("Choisissez la recevabilité.");
      return false;
    }
    setError(null);
    return true;
  };

  async function save() {
    if (!decision) {
      setError("Choisissez la recevabilité.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const res = await apiClient.post<AdminFicheDetail>(`/admin/fiches-enregistrement/${fiche.id}/decision`, {
        decision,
        reviewAnswers: answers,
        followUp,
        applicantMessage: message,
        ...(reviewDefinition.sourceOptions.length ? { source: source || null, sourcePrecision } : {}),
      });
      if (res.data) queryClient.setQueryData(["admin", "fiche-enregistrement", fiche.id], res.data);
      void queryClient.invalidateQueries({ queryKey: ["admin", "fiches-enregistrement"] });
      push({ title: "Décision enregistrée", description: "Le candidat en est informé.", variant: "success" });
      setOpen(false);
    } catch (err) {
      push({ title: "Décision impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  const sourceOption = reviewDefinition.sourceOptions.find((o) => o.value === source);
  return (
    <Card data-testid="fiche-review">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Gavel className="h-4 w-4 text-primary" aria-hidden="true" />
          Cadre réservé à GCL (usage interne)
        </CardTitle>
        <CardDescription>
          Jamais visible du candidat, sauf la recevabilité, le message ci-dessous et le statut dans le parcours. Chaque enregistrement est
          journalisé ; une nouvelle décision ou un nouveau message est notifié au candidat.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {locked && <FicheNote text="Fiche en brouillon : la décision sera possible après sa soumission." />}
        <p className="text-sm text-foreground" data-testid="fiche-review-current">
          Recevabilité actuelle :{" "}
          <span className="font-medium">
            {reviewDefinition.decisions.find((d) => d.value === fiche.review.decision)?.label ?? "Pas encore décidée"}
          </span>
        </p>
        <Button type="button" onClick={() => { setError(null); setOpen(true); }} disabled={locked} data-testid="fiche-review-open">
          <Pencil className="h-4 w-4" aria-hidden="true" /> Examiner et décider
        </Button>
        <MultiStepModal
          open={open}
          onClose={() => setOpen(false)}
          size="lg"
          title="Cadre réservé à GCL"
          description="Recevabilité, cadre interne, puis suite donnée et message au candidat. Chaque enregistrement est journalisé."
          submitLabel="Enregistrer la décision"
          submitting={saving}
          onSubmit={save}
          steps={[
            {
              id: "recevabilite",
              label: "Recevabilité",
              validate: checkDecision,
              content: (
                <div className="space-y-5">
        <fieldset className="min-w-0" disabled={locked}>
          <legend className="mb-2 text-sm font-medium text-foreground">Recevabilité</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup">
            {reviewDefinition.decisions.map((d) => (
              <label key={d.value} htmlFor={`decision-${d.value}`} className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm">
                <input
                  id={`decision-${d.value}`}
                  type="radio"
                  name="fiche-decision"
                  className="h-4 w-4 accent-primary"
                  checked={decision === d.value}
                  onChange={() => setDecision(d.value)}
                />
                {d.label}
              </label>
            ))}
          </div>
          {error && <FieldError message={error} />}
        </fieldset>

        {reviewDefinition.sourceOptions.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor="review-source">Source de la candidature</Label>
              <Select id="review-source" value={source} disabled={locked} onChange={(e) => setSource(e.target.value)}>
                <option value="">Non renseignée</option>
                {reviewDefinition.sourceOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
            {sourceOption?.precision && (
              <div className="min-w-0">
                <Label htmlFor="review-source-precision">Préciser la source</Label>
                <Input id="review-source-precision" value={sourcePrecision} disabled={locked} onChange={(e) => setSourcePrecision(e.target.value)} />
              </div>
            )}
          </div>
        )}

                </div>
              ),
            },
            {
              id: "cadre",
              label: "Cadre interne",
              content: (
        <div className="grid gap-5 lg:grid-cols-2">
          {reviewDefinition.fields.map((field) => (
            <FicheField
              key={field.name}
              field={field}
              ctx={answers}
              idPrefix="review-"
              readonly={locked}
              onChange={(name, value) => setAnswers((a) => ({ ...a, [name]: value }))}
            />
          ))}
        </div>

              ),
            },
            {
              id: "suite",
              label: "Suite et message",
              content: (
                <div className="space-y-5">
        <div>
          <Label htmlFor="review-follow-up">Suite donnée</Label>
          <Textarea id="review-follow-up" rows={3} value={followUp} maxLength={5000} disabled={locked} onChange={(e) => setFollowUp(e.target.value)} />
          <HelpText>Interne au Programme.</HelpText>
        </div>
        <div>
          <Label htmlFor="review-message">Message au candidat (facultatif)</Label>
          <Textarea id="review-message" rows={3} value={message} maxLength={3000} disabled={locked} onChange={(e) => setMessage(e.target.value)} />
          <HelpText>
            {COURRIEL_BRANCHE
              ? "Joint à la notification de la décision (application et e-mail) et affiché sur sa fiche."
              : "Joint à la notification de la décision dans la plateforme (aucun courriel ne part) et affiché sur sa fiche."}
          </HelpText>
        </div>
                </div>
              ),
            },
          ]}
        />

        {fiche.history.length > 0 && (
          <div className="border-t border-border pt-4">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-foreground">
              <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Historique des décisions
            </p>
            <ol className="space-y-2 text-sm">
              {fiche.history.map((h) => (
                <li key={h.id} className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(h.createdAt)} · {h.reviewer ?? "-"} · {h.notified ? "candidat notifié" : "sans notification"}
                  </p>
                  <p className="font-medium text-foreground">{h.decisionLabel}</p>
                  {h.followUp && <p className="whitespace-pre-line break-words text-muted-foreground">Suite donnée : {h.followUp}</p>}
                  {h.applicantMessage && <p className="whitespace-pre-line break-words text-muted-foreground">Message : {h.applicantMessage}</p>}
                </li>
              ))}
            </ol>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
