"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, ClipboardCheck, FileText, Lock, Save, Send, ShieldCheck } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select, Textarea, HelpText, FieldError } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { countFilled, sumScores, validateAuditReport, validateScores } from "@/lib/arbitrage-forms";
import {
  GRID_LABELS,
  classify,
  formatDate,
  formatScore,
  toNumber,
  type EvaluationDetail,
  type EvidenceRef,
  type Grid,
} from "@/lib/arbitrage";
import { ClassBadge, ContestationBadge, EvaluationStatusBadge, HashText, OpinionBadge } from "./badges";
import { EvidenceUpload } from "./evidence-upload";
import { FormDialog } from "./form-dialog";
import { ReasonForm } from "./reason-form";
import { errorMessage, useEvaluation, useGrid, useThresholds } from "./queries";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

export type WorkspaceMode = "owner" | "regulator" | "auditor";

interface Draft {
  score: string;
  comment: string;
  evidence: EvidenceRef[];
}

const OPEN_STATUSES = ["SUBMITTED", "VALIDATED", "CONTESTED"];

/**
 * Espace de travail d'une evaluation, pilote par la grille publiee : piliers
 * puis criteres (libelle, bareme, points maximum, preuve attendue, organe de
 * controle), note, commentaire et pieces justificatives par critere.
 *
 * Non-repudiation (MoU) : une evaluation soumise est en lecture seule ; toute
 * correction passe par une revision motivee qui cree une nouvelle evaluation,
 * l'originale restant intacte et tracee.
 */
export function EvaluationWorkspace({
  evaluationId,
  mode,
  backHref,
  evaluationHref,
}: {
  evaluationId: string;
  mode: WorkspaceMode;
  backHref: string;
  evaluationHref: (id: string) => string;
}) {
  const { data: evaluation, isLoading, error, refetch } = useEvaluation(evaluationId);
  const { data: grid, isLoading: gridLoading, error: gridError, refetch: reloadGrid } = useGrid(evaluation?.gridCode, evaluation?.gridVersion);
  const { data: thresholds } = useThresholds();

  if (isLoading || gridLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (!evaluation && error && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (evaluation && !grid && gridError) return <LoadError error={gridError} onRetry={() => void reloadGrid()} />;
  if (!evaluation || !grid) {
    return (
      <EmptyState
        title="Évaluation introuvable"
        description={error ? errorMessage(error) : "Cette évaluation n'existe pas ou n'est pas dans votre périmètre."}
        action={
          <Link href={backHref}>
            <Button variant="outline">Retour</Button>
          </Link>
        }
      />
    );
  }

  const canEdit =
    evaluation.status === "DRAFT" &&
    evaluation.gridCode !== "IAC" &&
    (mode === "regulator" || (mode === "owner" && evaluation.gridCode !== "IIAC"));

  return (
    <div className="space-y-6">
      <div>
        <Link href={backHref} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
          <ArrowLeft className="h-4 w-4" /> Retour
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-bold text-foreground">
            {GRID_LABELS[evaluation.gridCode]?.short ?? evaluation.gridCode} · {evaluation.period}
          </h1>
          <EvaluationStatusBadge status={evaluation.status} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {grid.title}, grille v{evaluation.gridVersion}, total sur {formatScore(grid.maxTotal)} points.
        </p>
      </div>

      {evaluation.revisionOfId && (
        <Card>
          <CardContent className="p-5 text-sm">
            <p className="font-medium text-foreground">Révision motivée</p>
            <p className="mt-1 text-muted-foreground">{evaluation.revisionReason}</p>
            <Link href={evaluationHref(evaluation.revisionOfId)} className="mt-2 inline-block text-primary hover:underline">
              Voir l&apos;évaluation d&apos;origine (conservée intacte)
            </Link>
          </CardContent>
        </Card>
      )}

      {canEdit ? (
        <ScoringForm evaluation={evaluation} grid={grid} />
      ) : (
        <>
          <SummaryCard evaluation={evaluation} grid={grid} thresholds={thresholds?.active} />
          <ReadOnlyScores evaluation={evaluation} grid={grid} />
        </>
      )}

      <ActionsPanel evaluation={evaluation} mode={mode} evaluationHref={evaluationHref} />
      <HistoryPanel evaluation={evaluation} mode={mode} />
    </div>
  );
}

// --- Saisie ---------------------------------------------------------------------------

function ScoringForm({ evaluation, grid }: { evaluation: EvaluationDetail; grid: Grid }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [recapError, setRecapError] = useState<string>();

  // Initialise la saisie une seule fois par evaluation : un rafraichissement
  // en arriere-plan (retour sur l'onglet) ne doit jamais effacer une saisie
  // non encore enregistree.
  useEffect(() => {
    const initial: Record<string, Draft> = {};
    for (const s of evaluation.scores) {
      initial[s.ref] = { score: s.score, comment: s.comment, evidence: s.evidence };
    }
    setDrafts(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evaluation.id]);

  const criteria = useMemo(() => grid.pillars.flatMap((p) => p.criteria), [grid]);
  const filled = countFilled(criteria, drafts);
  const pillarTotals = useMemo(
    () => Object.fromEntries(grid.pillars.map((p) => [p.code, sumScores(p.criteria, drafts)])),
    [grid, drafts],
  );
  const total = Object.values(pillarTotals).reduce((a, b) => a + b, 0);

  function update(ref: string, patch: Partial<Draft>) {
    setDrafts((prev) => ({
      ...prev,
      [ref]: { score: "", comment: "", evidence: [], ...prev[ref], ...patch },
    }));
  }

  function validateLocal(): boolean {
    const next = validateScores(criteria, drafts);
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function save(silent = false): Promise<boolean> {
    if (!validateLocal()) {
      push({ title: "Notes hors barème", description: "Corrigez les champs signalés.", variant: "error" });
      return false;
    }
    const scores = Object.fromEntries(
      Object.entries(drafts)
        .filter(([, d]) => d.score !== "")
        .map(([ref, d]) => [ref, { score: d.score, comment: d.comment, evidence: d.evidence.map((e) => e.id) }]),
    );
    if (Object.keys(scores).length === 0) {
      push({ title: "Aucune note saisie", variant: "warning" });
      return false;
    }
    setSaving(true);
    try {
      const res = await apiClient.patch<EvaluationDetail>(`/arbitrage/evaluations/${evaluation.id}`, { scores });
      if (res.data) queryClient.setQueryData(["arbitrage", "evaluations", evaluation.id], res.data);
      if (!silent) push({ title: "Brouillon enregistré", variant: "success" });
      return true;
    } catch (error) {
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function submit() {
    setSubmitting(true);
    try {
      if (!(await save(true))) return;
      const res = await apiClient.post<EvaluationDetail>(`/arbitrage/evaluations/${evaluation.id}/soumettre`);
      if (res.data) queryClient.setQueryData(["arbitrage", "evaluations", evaluation.id], res.data);
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "entites"] });
      setOpen(false);
      push({
        title: "Évaluation soumise",
        description: `Total ${formatScore(res.data?.totalScore)} / ${formatScore(grid.maxTotal)} : la note est désormais scellée.`,
        variant: "success",
      });
    } catch (error) {
      push({ title: "Soumission impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  /** Étape « pilier » : seules les notes de ce pilier sont contrôlées (champ vide accepté : brouillon). */
  function validatePillar(pillar: Grid["pillars"][number]): boolean {
    const mine = validateScores(pillar.criteria, drafts);
    setErrors((prev) => {
      const next = { ...prev };
      for (const c of pillar.criteria) delete next[c.ref];
      return { ...next, ...mine };
    });
    return Object.keys(mine).length === 0;
  }

  /** Dernière étape : barème respecté partout, tous les critères notés, soumission définitive confirmée. */
  function validateRecap(): boolean {
    const all = validateScores(criteria, drafts);
    setErrors(all);
    let message: string | undefined;
    if (Object.keys(all).length > 0) message = "Des notes sont hors barème : revenez sur les étapes signalées.";
    else if (filled < criteria.length) message = `${criteria.length - filled} critère(s) sans note : toutes les notes sont requises pour soumettre.`;
    else if (!confirmed) message = "Cochez la case pour confirmer la soumission définitive.";
    setRecapError(message);
    return !message;
  }

  const minimums = Object.entries(grid.pillarMinimums ?? {});

  const steps: ModalStep[] = [
    ...grid.pillars.map((pillar) => ({
      id: `pilier-${pillar.id}`,
      label: pillar.code,
      validate: () => validatePillar(pillar),
      content: (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-muted/60 p-3">
            <div>
              <p className="font-display text-base font-semibold text-heading">
                {pillar.code} · {pillar.title}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatScore(pillarTotals[pillar.code])} / {formatScore(pillar.maxPoints)} pts · total provisoire{" "}
                {formatScore(total)} / {formatScore(grid.maxTotal)} · {filled} / {criteria.length} critères notés
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => save()} loading={saving && !submitting} disabled={submitting}>
              <Save className="h-4 w-4" /> Enregistrer le brouillon
            </Button>
          </div>
          <div className="divide-y divide-border">
            {pillar.criteria.map((c) => {
              const d = drafts[c.ref] ?? { score: "", comment: "", evidence: [] };
              return (
                <div key={c.id} className="grid gap-4 py-5 first:pt-0 md:grid-cols-[1fr_180px]">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-kicker">{c.ref}</span>
                      {c.isLock && (
                        <Badge tone="danger" title="Une note nulle disqualifie la grille entière.">
                          <Lock className="h-3 w-3" /> Critère verrou
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 font-medium text-foreground">{c.label}</p>
                    <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">Barème : </span>
                      {c.scale}
                    </p>
                    {c.proof && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">Preuve attendue : </span>
                        {c.proof}
                      </p>
                    )}
                    {c.controlBody && <p className="mt-1 text-xs text-muted-foreground">Organe de contrôle : {c.controlBody}</p>}
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor={`comment-${c.ref}`} className="text-xs">
                          Commentaire
                        </Label>
                        <Textarea
                          id={`comment-${c.ref}`}
                          className="min-h-[64px]"
                          value={d.comment}
                          maxLength={2000}
                          onChange={(e) => update(c.ref, { comment: e.target.value })}
                        />
                      </div>
                      <div>
                        <p className="mb-1.5 text-xs font-medium text-foreground">Pièces justificatives</p>
                        <EvidenceUpload value={d.evidence} onChange={(evidence) => update(c.ref, { evidence })} />
                      </div>
                    </div>
                  </div>
                  <div>
                    <Label htmlFor={`score-${c.ref}`}>Note (max {formatScore(c.maxPoints)})</Label>
                    <Input
                      id={`score-${c.ref}`}
                      aria-label={`Note ${c.ref}`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={toNumber(c.maxPoints) ?? undefined}
                      step="0.01"
                      value={d.score}
                      aria-invalid={errors[c.ref] ? true : undefined}
                      onChange={(e) => update(c.ref, { score: e.target.value })}
                    />
                    <FieldError message={errors[c.ref]} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ),
    })),
    {
      id: "recapitulatif",
      label: "Récapitulatif",
      validate: validateRecap,
      content: (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {grid.pillars.map((p) => (
              <Badge key={p.code} tone="default">
                {p.code} : {formatScore(pillarTotals[p.code])} / {formatScore(p.maxPoints)}
              </Badge>
            ))}
          </div>
          <p className="text-2xl font-bold text-foreground" data-testid="modal-total">
            {formatScore(total)} <span className="text-sm font-normal text-muted-foreground">/ {formatScore(grid.maxTotal)}</span>
          </p>
          <p className="text-sm text-muted-foreground">
            {filled} critère(s) noté(s) sur {criteria.length}.
          </p>
          {minimums.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Règle de grille : {minimums.map(([code, min]) => `pilier ${code} ≥ ${formatScore(min)} points`).join(", ")} (en deçà, la
              grille est disqualifiée).
            </p>
          )}
          <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm text-foreground">
            <strong>Soumission définitive.</strong> Une fois soumise, la note est scellée (empreinte SHA-256) et ne peut plus être
            modifiée : toute correction ultérieure passera par une révision motivée, tracée dans le journal d&apos;audit.
          </div>
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 accent-primary"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            Je confirme la soumission définitive de cette évaluation.
          </label>
          <FieldError message={recapError} />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Card className="sticky top-2 z-10">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-6">
            <div>
              <p className="text-xs text-muted-foreground">Total provisoire</p>
              <p className="text-2xl font-bold text-foreground" data-testid="running-total">
                {formatScore(total)} <span className="text-sm font-normal text-muted-foreground">/ {formatScore(grid.maxTotal)}</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Critères notés</p>
              <p className="text-lg font-semibold text-foreground">
                {filled} / {criteria.length}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => save()} loading={saving && !submitting}>
              <Save className="h-4 w-4" /> Enregistrer le brouillon
            </Button>
            <Button onClick={() => setOpen(true)}>
              <Send className="h-4 w-4" /> Saisir l&apos;évaluation
            </Button>
          </div>
        </CardContent>
      </Card>

      {minimums.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Règle de grille : {minimums.map(([code, min]) => `pilier ${code} ≥ ${formatScore(min)} points`).join(", ")} (en deçà, la grille est
          disqualifiée).
        </p>
      )}

      {grid.pillars.map((pillar) => (
        <Card key={pillar.id}>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>
                  {pillar.code} · {pillar.title}
                </CardTitle>
                <CardDescription>{pillar.criteria.length} critère(s)</CardDescription>
              </div>
              <Badge tone="primary">
                {formatScore(pillarTotals[pillar.code])} / {formatScore(pillar.maxPoints)} pts
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border text-sm">
              {pillar.criteria.map((c) => {
                const value = drafts[c.ref]?.score ?? "";
                return (
                  <li key={c.id} className="flex items-start justify-between gap-4 py-2.5">
                    <span className="min-w-0">
                      <span className="font-mono text-xs font-semibold text-kicker">{c.ref}</span>{" "}
                      {c.isLock && <Lock className="inline h-3 w-3 text-danger" aria-label="Critère verrou" />}
                      <span className="block text-foreground">{c.label}</span>
                    </span>
                    {value === "" ? (
                      <Badge tone="muted">Non noté</Badge>
                    ) : (
                      <span className="shrink-0 font-medium">
                        {formatScore(value)} / {formatScore(c.maxPoints)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ))}

      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title={`Auto-évaluation ${GRID_LABELS[evaluation.gridCode]?.short ?? evaluation.gridCode} · ${evaluation.period}`}
        description="Un pilier par étape. Vos notes sont conservées en naviguant ; enregistrez le brouillon quand vous le souhaitez."
        icon={<ClipboardCheck />}
        submitLabel="Soumettre"
        submitting={submitting}
        onSubmit={submit}
        steps={steps}
      />
    </div>
  );
}

// --- Lecture seule ---------------------------------------------------------------------

function SummaryCard({
  evaluation,
  grid,
  thresholds,
}: {
  evaluation: EvaluationDetail;
  grid: Grid;
  thresholds?: { classAMin: string; classBMin: string; classCMin: string };
}) {
  const total = toNumber(evaluation.totalScore);
  const cls = evaluation.classification || classify(total, thresholds);
  return (
    <Card>
      <CardContent className="grid gap-6 p-5 lg:grid-cols-[auto_1fr]">
        <div className="flex items-center gap-4">
          <ClassBadge value={evaluation.isDisqualified ? "D" : cls} size="lg" />
          <div>
            <p className="text-3xl font-bold text-foreground" data-testid="evaluation-total">
              {formatScore(evaluation.totalScore)}
              <span className="text-base font-normal text-muted-foreground"> / {formatScore(grid.maxTotal)}</span>
            </p>
            <p className="text-xs text-muted-foreground">Score total</p>
          </div>
        </div>
        <div className="space-y-3 text-sm">
          {evaluation.isDisqualified && (
            <div className="rounded-lg bg-danger/10 p-3 text-danger">
              <p className="flex items-center gap-2 font-medium">
                <Lock className="h-4 w-4" /> Grille disqualifiée
              </p>
              <ul className="mt-1 list-disc pl-5">
                {evaluation.lockReasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {grid.pillars.map((p) => (
              <Badge key={p.code} tone="default">
                {p.code} : {formatScore(evaluation.pillarScores?.[p.code])} / {formatScore(p.maxPoints)}
              </Badge>
            ))}
          </div>
          <dl className="grid gap-2 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Soumise le</dt>
              <dd>{formatDate(evaluation.submittedAt, true)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Validée le</dt>
              <dd>{formatDate(evaluation.validatedAt, true)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Somme de contrôle (SUMPRODUCT)</dt>
              <dd>{formatScore(evaluation.sumproductChecksum)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted-foreground">Empreinte de la note scellée</dt>
              <dd>
                <HashText value={evaluation.contentHash} />
              </dd>
            </div>
          </dl>
        </div>
      </CardContent>
    </Card>
  );
}

function ReadOnlyScores({ evaluation, grid }: { evaluation: EvaluationDetail; grid: Grid }) {
  const { push } = useToast();
  const byRef = Object.fromEntries(evaluation.scores.map((s) => [s.ref, s]));

  async function download(id: string) {
    try {
      const res = await apiClient.post<{ url: string }>(`/documents/${id}/download-link`);
      if (res.data?.url) window.location.assign(res.data.url);
    } catch (error) {
      push({ title: "Téléchargement impossible", description: errorMessage(error), variant: "error" });
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notes par critère</CardTitle>
        <CardDescription>
          {evaluation.status === "DRAFT"
            ? "Brouillon en cours de saisie."
            : "Notes scellées à la soumission : lecture seule (non-répudiation)."}
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm table-stack">
          <thead className="text-xs uppercase text-muted-foreground">
            <tr className="border-b border-border">
              <th className="py-2 pr-3">Critère</th>
              <th className="py-2 pr-3">Note</th>
              <th className="py-2 pr-3">Commentaire</th>
              <th className="py-2">Preuves</th>
            </tr>
          </thead>
          <tbody>
            {grid.pillars.flatMap((p) =>
              p.criteria.map((c) => {
                const s = byRef[c.ref];
                return (
                  <tr key={c.id} className="border-b border-border/60 align-top">
                    <td data-primary className="py-2.5 pr-3">
                      <span className="font-mono text-xs font-semibold text-kicker">{c.ref}</span>
                      {c.isLock && <Lock className="ml-1 inline h-3 w-3 text-danger" aria-label="Critère verrou" />}
                      <p className="text-foreground">{c.label}</p>
                    </td>
                    <td data-label="Note" className="whitespace-nowrap py-2.5 pr-3 font-medium">
                      {s ? formatScore(s.score) : "–"} / {formatScore(c.maxPoints)}
                    </td>
                    <td data-label="Commentaire" className="py-2.5 pr-3 text-muted-foreground">{s?.comment || "–"}</td>
                    <td data-label="Preuves" className="py-2.5">
                      {s?.evidence.length ? (
                        <ul className="space-y-1">
                          {s.evidence.map((e) => (
                            <li key={e.id}>
                              <button
                                type="button"
                                onClick={() => download(e.id)}
                                className="focus-ring inline-flex items-center gap-1 rounded text-primary hover:underline"
                              >
                                <FileText className="h-3.5 w-3.5" /> {e.originalName}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-muted-foreground">–</span>
                      )}
                    </td>
                  </tr>
                );
              }),
            )}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

// --- Actions selon le role --------------------------------------------------------------

function ActionsPanel({
  evaluation,
  mode,
  evaluationHref,
}: {
  evaluation: EvaluationDetail;
  mode: WorkspaceMode;
  evaluationHref: (id: string) => string;
}) {
  const { push } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [validating, setValidating] = useState(false);
  const openContestation = evaluation.contestations.some((c) => c.status === "OPEN");

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["arbitrage"] });
  }

  async function revise(reason: string) {
    try {
      const res = await apiClient.post<EvaluationDetail>(`/arbitrage/evaluations/${evaluation.id}/reviser`, { reason });
      push({ title: "Révision créée", description: "Une nouvelle évaluation en brouillon reprend les notes.", variant: "success" });
      await refresh();
      if (res.data) router.push(evaluationHref(res.data.id));
    } catch (error) {
      push({ title: "Révision impossible", description: errorMessage(error), variant: "error" });
      throw error;
    }
  }

  async function contest(reason: string) {
    try {
      await apiClient.post(`/arbitrage/evaluations/${evaluation.id}/contester`, { reason });
      push({ title: "Contestation enregistrée", description: "Le Programme statuera sur votre demande.", variant: "success" });
      await refresh();
    } catch (error) {
      push({ title: "Contestation impossible", description: errorMessage(error), variant: "error" });
      throw error;
    }
  }

  async function triggerAudit(reason: string) {
    try {
      await apiClient.post(`/arbitrage/evaluations/${evaluation.id}/audit`, { reason });
      push({ title: "Audit déclenché", description: "L'évaluation passe en audit ; l'entité est notifiée.", variant: "success" });
      await refresh();
    } catch (error) {
      push({ title: "Déclenchement impossible", description: errorMessage(error), variant: "error" });
      throw error;
    }
  }

  async function validate() {
    setValidating(true);
    try {
      await apiClient.post(`/arbitrage/evaluations/${evaluation.id}/valider`);
      push({ title: "Évaluation validée", variant: "success" });
      await refresh();
    } catch (error) {
      push({ title: "Validation impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setValidating(false);
    }
  }

  const canRevise =
    OPEN_STATUSES.includes(evaluation.status) &&
    evaluation.gridCode !== "IAC" &&
    (mode === "regulator" || (mode === "owner" && evaluation.gridCode !== "IIAC"));
  const canContest = mode !== "auditor" && ["SUBMITTED", "VALIDATED"].includes(evaluation.status);
  const canValidate = mode === "regulator" && ["SUBMITTED", "UNDER_AUDIT"].includes(evaluation.status);
  // Declenchement manuel d'audit (MoU tableau 13), reserve au regulateur.
  const canTriggerAudit = mode === "regulator" && ["SUBMITTED", "VALIDATED"].includes(evaluation.status);

  if (!canRevise && !canContest && !canValidate && !canTriggerAudit && mode !== "auditor") return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Actions</CardTitle>
        <CardDescription>
          {mode === "auditor"
            ? "Avis d'audit signé dans le cadre de votre mission."
            : "Les corrections passent par une révision motivée ; la note soumise reste intacte."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-start gap-3">
        {canValidate && (
          <Button onClick={validate} loading={validating} disabled={openContestation}>
            <CheckCircle2 className="h-4 w-4" /> Valider l&apos;évaluation
          </Button>
        )}
        {canValidate && openContestation && (
          <p className="w-full text-sm text-warning">Une contestation ouverte doit être tranchée avant la validation.</p>
        )}
        {canRevise && (
          <ReasonForm
            trigger="Réviser (motif obligatoire)"
            title="Réviser l'évaluation"
            label="Motif de la révision"
            help="10 caractères au moins. Le motif est conservé dans le journal d'audit."
            submitLabel="Créer la révision"
            onSubmit={revise}
          />
        )}
        {canTriggerAudit && (
          <ReasonForm
            trigger="Déclencher un audit"
            title="Déclencher un audit"
            label="Motif du déclenchement d'audit"
            help="10 caractères au moins. L'évaluation passe en audit, l'entité est notifiée et le motif est journalisé."
            submitLabel="Déclencher l'audit"
            onSubmit={triggerAudit}
          />
        )}
        {canContest && (
          <ReasonForm
            trigger="Contester"
            title="Contester l'évaluation"
            label="Motif de la contestation"
            help="Exposez précisément les critères contestés et les éléments à l'appui."
            submitLabel="Envoyer la contestation"
            onSubmit={contest}
          />
        )}
        {mode === "auditor" && <CertificationForm evaluation={evaluation} />}
      </CardContent>
    </Card>
  );
}

function CertificationForm({ evaluation }: { evaluation: EvaluationDetail }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [opinion, setOpinion] = useState("CONFORME");
  const [report, setReport] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (evaluation.status === "DRAFT") {
    return <p className="text-sm text-muted-foreground">Une évaluation en brouillon ne peut pas recevoir d&apos;avis d&apos;audit.</p>;
  }

  async function submit() {
    const message = validateAuditReport(report);
    if (message) {
      setError(message);
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      await apiClient.post(`/arbitrage/evaluations/${evaluation.id}/avis-audit`, { opinion, report: report.trim() });
      push({ title: "Avis d'audit signé", description: "Votre avis est scellé et horodaté.", variant: "success" });
      setReport("");
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["arbitrage"] });
    } catch (e) {
      push({ title: "Avis d'audit impossible", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <ShieldCheck className="h-4 w-4" /> Rédiger l&apos;avis d&apos;audit
      </Button>
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Avis d'audit"
        description="L'avis est signé, scellé (empreinte SHA-256) et horodaté ; il ne pourra plus être modifié."
        size="lg"
        icon={<ShieldCheck />}
        submitLabel="Signer l'avis d'audit"
        submitting={busy}
        onSubmit={submit}
      >
        <div className="max-w-sm">
          <Label htmlFor="opinion">Avis</Label>
          <Select id="opinion" value={opinion} onChange={(e) => setOpinion(e.target.value)}>
            <option value="CONFORME">Conforme</option>
            <option value="CONFORME_AVEC_RESERVES">Conforme avec réserves</option>
            <option value="NON_CONFORME">Non conforme</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="report">Rapport d&apos;audit</Label>
          <Textarea
            id="report"
            className="min-h-[160px]"
            value={report}
            maxLength={20000}
            aria-invalid={error ? true : undefined}
            onChange={(e) => setReport(e.target.value)}
          />
          <HelpText>Pièces examinées, constats, réserves éventuelles (20 caractères au moins).</HelpText>
          <FieldError message={error} />
        </div>
      </FormDialog>
    </>
  );
}

// --- Contestations et certifications ---------------------------------------------------

function HistoryPanel({ evaluation, mode }: { evaluation: EvaluationDetail; mode: WorkspaceMode }) {
  if (evaluation.contestations.length === 0 && evaluation.certifications.length === 0) return null;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Contestations</CardTitle>
        </CardHeader>
        <CardContent>
          {evaluation.contestations.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune contestation.</p>
          ) : (
            <ul className="space-y-4">
              {evaluation.contestations.map((c) => (
                <li key={c.id} className="rounded-xl border border-border p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <ContestationBadge status={c.status} />
                    <span className="text-xs text-muted-foreground">{formatDate(c.createdAt, true)}</span>
                  </div>
                  <p className="mt-2 text-foreground">{c.reason}</p>
                  {c.resolution && (
                    <p className="mt-2 text-muted-foreground">
                      <span className="font-medium text-foreground">Décision : </span>
                      {c.resolution}
                    </p>
                  )}
                  {mode === "regulator" && c.status === "OPEN" && <ResolveContestation contestationId={c.id} />}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Avis d&apos;auditeurs</CardTitle>
        </CardHeader>
        <CardContent>
          {evaluation.certifications.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun avis d&apos;audit.</p>
          ) : (
            <ul className="space-y-4">
              {evaluation.certifications.map((c) => (
                <li key={c.id} className="rounded-xl border border-border p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <OpinionBadge opinion={c.opinion} />
                    <span className="text-xs text-muted-foreground">{formatDate(c.signedAt, true)}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-foreground">{c.report}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Empreinte : <HashText value={c.signedHash} />
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function ResolveContestation({ contestationId, onDone }: { contestationId: string; onDone?: () => void }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [accepted, setAccepted] = useState(false);

  async function resolve(resolution: string) {
    try {
      await apiClient.post(`/arbitrage/contestations/${contestationId}/trancher`, { accepted, resolution });
      push({
        title: accepted ? "Contestation acceptée" : "Contestation rejetée",
        description: accepted
          ? "L'évaluation reste contestée jusqu'à une révision motivée."
          : "L'évaluation revient au statut « soumise ».",
        variant: "success",
      });
      await queryClient.invalidateQueries({ queryKey: ["arbitrage"] });
      onDone?.();
    } catch (error) {
      push({ title: "Décision impossible", description: errorMessage(error), variant: "error" });
      throw error;
    }
  }

  return (
    <div className="mt-3">
      <ReasonForm
        trigger="Trancher"
        title="Trancher la contestation"
        label="Motivation de la décision"
        minLength={5}
        submitLabel="Enregistrer la décision"
        onSubmit={resolve}
        extra={
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            Contestation fondée (acceptée)
          </label>
        }
      />
    </div>
  );
}
