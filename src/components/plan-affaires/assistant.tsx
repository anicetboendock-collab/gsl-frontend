"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Handshake,
  Info,
  Lightbulb,
  Paperclip,
  RotateCcw,
  Send,
  Share2,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { compute, fmtMoney, type FormulaInputs } from "@/lib/plan-affaires/formulas";
import {
  ASSISTANT_PATH,
  calcTemplates,
  DEPOSIT_PATH,
  FORMULA_KEYS,
  formatDateFr,
  formulaParams,
  isVisible,
  PLAN_API,
  proposedMilestones,
  useDefinition,
  useDraft,
  usePlan,
  type Answers,
  type Definition,
  type DraftEnvelope,
  type PlanState,
  type QuestionDef,
} from "@/lib/plan-affaires/api";
import { UI_FR as UI } from "@/lib/plan-affaires/texts.fr";
import { FieldInput, type FieldContext } from "@/components/plan-affaires/question-fields";
import { CashTable, PlanPreview } from "@/components/plan-affaires/plan-preview";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

const AUTOSAVE_DELAY_MS = 1200;
const REVIEW = "relecture";
type SaveState = "idle" | "saving" | "saved" | "error";
type Slot = { step: number; question: QuestionDef | null };

/** Section(s) du plan alimentée(s) par chaque étape : remarques de l'analyste affichées au bon endroit. */
const STEP_SECTIONS: Record<number, string[]> = { 1: ["1", "2"], 2: ["3"], 3: ["3"], 4: ["4"], 5: ["6", "fiche"], 6: ["7", "fiche"], 7: ["5"], 8: ["8", "9"] };

function draftKey() {
  return ["plan-affaires", "brouillon"];
}

async function downloadPdf(plan: PlanState, push: ReturnType<typeof useToast>["push"]) {
  try {
    const { blob, headers } = await apiClient.getBlob(`${PLAN_API}/${plan.id}/pdf`);
    const name = /filename="([^"]+)"/.exec(headers.get("content-disposition") ?? "")?.[1] ?? "plan-affaires.pdf";
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    push({ variant: "error", title: "Téléchargement impossible", description: errorMessage(error) });
  }
}

async function sharePdf(plan: PlanState, push: ReturnType<typeof useToast>["push"]) {
  try {
    const { blob } = await apiClient.getBlob(`${PLAN_API}/${plan.id}/pdf`);
    const file = new File([blob], "plan-affaires.pdf", { type: "application/pdf" });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: UI.pageTitle });
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) push({ variant: "error", title: "Partage impossible", description: errorMessage(error) });
  }
}

/** Assistant plan d'affaires du fidèle : une question à la fois, sauvegarde automatique, aperçu, PDF. */
export function PlanAssistant() {
  const definition = useDefinition();
  const draft = useDraft();
  if (definition.isLoading || draft.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }
  if (!definition.data || !draft.data) {
    return (
      <LoadError
        error={definition.error ?? draft.error}
        onRetry={() => {
          void definition.refetch();
          void draft.refetch();
        }}
      />
    );
  }
  const def = definition.data;
  const env = draft.data;
  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl space-y-5" data-testid="plan-affaires">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-kicker">{UI.pageSubtitle}</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-foreground">{UI.pageTitle}</h1>
      </div>
      {env.plan ? <Editor key={env.plan.id} def={def} initial={env.plan} /> : <StartOrLatest def={def} env={env} />}
    </div>
  );
}

function StartOrLatest({ def, env }: { def: Definition; env: DraftEnvelope }) {
  const latest = usePlan(env.latestPlanId);
  if (env.latestPlanId && latest.isLoading) return <Spinner />;
  if (latest.isError && !latest.data && !isRefusal(latest.error)) return <LoadError error={latest.error} onRetry={() => void latest.refetch()} />;
  if (latest.data && latest.data.status !== "DRAFT") return <FinishedPlan def={def} plan={latest.data} />;
  return <StartScreen def={def} />;
}

function StartScreen({ def }: { def: Definition }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const tx = def.assistantTexts;
  async function start() {
    setBusy(true);
    try {
      const first = def.questionnaire.steps[0]!.questions[0]!.id;
      const res = await apiClient.patch<DraftEnvelope>(`${PLAN_API}/brouillon`, { answers: {}, step: 1, question: first, language: def.language });
      queryClient.setQueryData(draftKey(), res.data);
    } catch (error) {
      push({ variant: "error", title: "Impossible de commencer", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-3 p-5 text-sm text-foreground">
          <p>{tx["assistant.intro"]}</p>
          <p>{tx["assistant.duration"]}</p>
          <p className="text-muted-foreground">{UI.startIntro}</p>
          <Button size="lg" onClick={() => void start()} loading={busy} className="w-full sm:w-auto" data-testid="plan-start">
            {UI.start}
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-2 p-5 text-sm">
          <p className="font-semibold">{tx["amount.decision"]}</p>
          <p>{tx["amount.apport"]}</p>
        </CardContent>
      </Card>
      <AccompanimentRules def={def} />
    </div>
  );
}

function AccompanimentRules({ def }: { def: Definition }) {
  const tx = def.assistantTexts;
  return (
    <details className="rounded-2xl border border-border bg-surface p-4 text-sm">
      <summary className="cursor-pointer font-semibold text-primary-700">{UI.accompTitle}</summary>
      <p className="mt-2">{tx["accomp.intro"]}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {[1, 2, 3, 4, 5].map((i) => (
          <li key={i}>{tx[`accomp.rule${i}`]}</li>
        ))}
      </ul>
    </details>
  );
}

function pickFormulaInputs(answers: Answers): FormulaInputs {
  const out: Record<string, unknown> = {};
  for (const key of FORMULA_KEYS) out[key] = answers[key];
  out.devise = (answers.devise as string) || "USD";
  return out as FormulaInputs;
}

function Editor({ def, initial }: { def: Definition; initial: PlanState }) {
  const { push } = useToast();
  const [server, setServer] = useState<PlanState>(initial);
  const [answers, setAnswers] = useState<Answers>(initial.answers);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [showRequired, setShowRequired] = useState(false);
  const [open, setOpen] = useState(true);
  const topRef = useRef<HTMLDivElement>(null);
  const answersRef = useRef(answers);
  const dirty = useRef<Set<string>>(new Set());
  const timer = useRef<number | null>(null);
  const positionRef = useRef<{ step: number; question: string } | null>(null);

  const slots: Slot[] = useMemo(
    () => [...def.questionnaire.steps.flatMap((s) => s.questions.map((q) => ({ step: s.step, question: q }))), { step: 9, question: null }],
    [def],
  );
  const initialIndex = Math.max(
    0,
    initial.currentQuestion === REVIEW ? slots.length - 1 : slots.findIndex((s) => s.question?.id === initial.currentQuestion),
  );
  const [index, setIndex] = useState(initialIndex);
  const slot = slots[index]!;
  const currency = (answers.devise as string) || "USD";
  const computed = useMemo(() => compute(pickFormulaInputs(answers), formulaParams(def, currency), calcTemplates(def)), [answers, def, currency]);

  const flush = useCallback(async () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    const keys = [...dirty.current];
    const position = positionRef.current;
    if (!keys.length && !position) return;
    dirty.current = new Set();
    positionRef.current = null;
    const payload: Record<string, unknown> = { answers: Object.fromEntries(keys.map((k) => [k, answersRef.current[k] ?? null])) };
    if (position) Object.assign(payload, position);
    setSaveState("saving");
    try {
      const res = await apiClient.patch<DraftEnvelope>(`${PLAN_API}/brouillon`, payload);
      const plan = res.data?.plan;
      if (plan) {
        setServer(plan);
        // Réponses ajoutées par le serveur (listes types du métier) ; les saisies en cours priment.
        setAnswers((prev) => {
          const next: Answers = { ...plan.answers };
          for (const k of dirty.current) next[k] = prev[k];
          answersRef.current = next;
          return next;
        });
      }
      setSaveState("saved");
    } catch (error) {
      keys.forEach((k) => dirty.current.add(k));
      if (position && !positionRef.current) positionRef.current = position;
      setSaveState("error");
      if (error instanceof ApiClientError && error.status === 400) push({ variant: "error", title: "Réponse refusée", description: error.message });
    }
  }, [push]);

  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      void flush();
    };
  }, [flush]);

  const set = useCallback(
    (key: string, value: unknown) => {
      setAnswers((prev) => {
        const next = { ...prev, [key]: value };
        answersRef.current = next;
        return next;
      });
      dirty.current.add(key);
      setSaveState("idle");
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
    },
    [flush],
  );

  function goTo(next: number) {
    const target = slots[next]!;
    positionRef.current = { step: target.step, question: target.question?.id ?? REVIEW };
    setShowRequired(false);
    setIndex(next);
    void flush();
  }

  // Chaque nouvelle question s'affiche depuis le haut de la fenêtre.
  useEffect(() => {
    topRef.current?.scrollIntoView?.({ block: "start" });
  }, [index]);

  function goToQuestion(id: string) {
    const i = slots.findIndex((s) => s.question?.id === id);
    if (i >= 0) goTo(i);
  }

  const ctx: FieldContext = { def, answers, computed, currency, set, disabled: !server.editable };
  const stepDef = def.questionnaire.steps.find((s) => s.step === slot.step);
  const questionsInStep = stepDef?.questions ?? [];
  const positionInStep = slot.question ? questionsInStep.findIndex((q) => q.id === slot.question!.id) + 1 : 0;
  const remarks = server.reviews.at(-1)?.remarks ?? {};

  const footer = (
    <>
      <Button variant="outline" disabled={index === 0} onClick={() => goTo(index - 1)}>
        <ArrowLeft className="h-4 w-4" aria-hidden /> {UI.previous}
      </Button>
      {index < slots.length - 1 && (
        <Button
          onClick={() => {
            const q = slot.question;
            if (q?.required && !requiredAnswered(q, answers) && !showRequired) {
              setShowRequired(true);
              return;
            }
            goTo(index + 1);
          }}
          data-testid="plan-next"
        >
          {index === slots.length - 2 ? UI.toReview : UI.next} <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      )}
    </>
  );

  return (
    <>
      <Card>
        <CardContent className="space-y-3 p-5 text-sm">
          <ProgressHeader plan={server} step={slot.step} saveState={saveState} />
          <p className="text-muted-foreground">{UI.editorHelp}</p>
          <Button size="lg" onClick={() => setOpen(true)} className="w-full sm:w-auto" data-testid="plan-open">
            {UI.openEditor}
          </Button>
        </CardContent>
      </Card>
      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          void flush();
        }}
        size="lg"
        title={UI.pageTitle}
        footer={footer}
      >
        <div ref={topRef} className="min-w-0 space-y-4" data-testid="plan-affaires-editor">
          <AccompanimentPanel def={def} plan={server} onChange={(env) => env.plan && setServer(env.plan)} beforeChange={flush} />
          {Object.keys(remarks).length > 0 && slot.question === null && <Remarks remarks={remarks} />}
          <ProgressHeader plan={server} step={slot.step} saveState={saveState} testId="plan-save-state" />

          {slot.question && stepDef ? (
            <Card>
              <CardContent className="space-y-5 p-4 sm:p-6">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-kicker">
                    {UI.stepOf(slot.step, 8)} · {stepDef.title}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {UI.objective} : {stepDef.objective}
                  </p>
                  <p className="text-xs text-muted-foreground">{UI.questionOf(positionInStep, questionsInStep.length)}</p>
                </div>
                <StepRemarks remarks={remarks} step={slot.step} />
                <QuestionView question={slot.question} ctx={ctx} plan={server} def={def} showRequired={showRequired} onPlan={setServer} flush={flush} />
                <details className="rounded-xl bg-surface-muted p-3 text-xs text-muted-foreground">
                  <summary className="cursor-pointer font-medium text-foreground">{UI.controls}</summary>
                  <ul className="mt-2 list-disc space-y-1 pl-4">
                    {stepDef.controls.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                  <p className="mt-2">
                    {UI.feeds} : {stepDef.feeds}
                  </p>
                </details>
              </CardContent>
            </Card>
          ) : (
            <ReviewScreen def={def} plan={server} answers={answers} onCorrect={goToQuestion} flush={flush} />
          )}
        </div>
      </Modal>
    </>
  );
}

function requiredAnswered(q: QuestionDef, answers: Answers): boolean {
  const empty = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
  if (q.id === "produits") return ((answers.produits as { nom?: string }[]) ?? []).some((p) => p.nom);
  if (q.id === "prix_vente") return ((answers.produits as { nom?: string; prix_vente?: number | null }[]) ?? []).filter((p) => p.nom).every((p) => p.prix_vente != null);
  if (q.id === "ventes_mois") return ((answers.produits as { nom?: string; ventes_debut?: number | null }[]) ?? []).filter((p) => p.nom).every((p) => p.ventes_debut != null);
  if (q.id === "risques" || q.id === "solutions")
    return ((answers.risques as { libelle?: string; type?: string; solution?: string }[]) ?? []).filter((r) => (r.libelle || r.type !== "AUTRE") && r.solution).length >= 2;
  if (q.id === "emplois") return answers.emplois_total !== null && answers.emplois_total !== undefined;
  return q.fields.some((f) => isVisible(f, answers) && !empty(answers[f.key]));
}

function ProgressHeader({ plan, step, saveState, testId }: { plan: PlanState; step: number; saveState: SaveState; testId?: string }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium text-foreground">{plan.progress.percent} %</span>
        <span
          className={cn("text-xs", saveState === "error" ? "text-flame-700" : "text-muted-foreground")}
          aria-live="polite"
          data-testid={testId}
        >
          {saveState === "saving" ? UI.saving : saveState === "saved" ? UI.saved : saveState === "error" ? UI.saveError : ""}
        </span>
      </div>
      <div className="grid grid-cols-9 gap-1" aria-label={`${plan.progress.percent} %`} role="progressbar" aria-valuenow={plan.progress.percent} aria-valuemin={0} aria-valuemax={100}>
        {[...plan.progress.steps, { step: 9, answered: plan.progress.engagementsDone ? 1 : 0, total: 1, remaining: [] }].map((s) => (
          <div
            key={s.step}
            title={UI.stepOf(Math.min(s.step, 8), 8)}
            className={cn(
              "h-2 rounded-full",
              s.answered >= s.total ? "bg-primary" : s.answered > 0 ? "bg-accent-400" : "bg-surface-muted",
              s.step === step && "ring-2 ring-primary-300 ring-offset-1",
            )}
          />
        ))}
      </div>
    </div>
  );
}

function Remarks({ remarks }: { remarks: Record<string, string> }) {
  return (
    <Card>
      <CardContent className="space-y-2 p-4 text-sm">
        <p className="font-semibold">{UI.reviewTitle}</p>
        {Object.entries(remarks).map(([section, text]) => (
          <p key={section}>
            <span className="font-medium">{UI.reviewSection(section)} : </span>
            {text}
          </p>
        ))}
      </CardContent>
    </Card>
  );
}

function StepRemarks({ remarks, step }: { remarks: Record<string, string>; step: number }) {
  const relevant = Object.entries(remarks).filter(([k]) => STEP_SECTIONS[step]?.includes(k));
  if (!relevant.length) return null;
  return (
    <div className="rounded-xl bg-accent-50 p-3 text-sm">
      <p className="font-semibold">{UI.reviewTitle}</p>
      {relevant.map(([k, text]) => (
        <p key={k}>
          {UI.reviewSection(k)} : {text}
        </p>
      ))}
    </div>
  );
}

function QuestionView({
  question,
  ctx,
  plan,
  def,
  showRequired,
  onPlan,
  flush,
}: {
  question: QuestionDef;
  ctx: FieldContext;
  plan: PlanState;
  def: Definition;
  showRequired: boolean;
  onPlan: (p: PlanState) => void;
  flush: () => Promise<void>;
}) {
  const proposed = proposedMilestones(ctx.answers.date_demarrage as string | undefined, def.questionnaire.milestones);
  const serverWarnings = plan.warnings.filter((w) => w.question === question.id && (w.code === "PIECE_COMMANDE" || w.code === "EMPLOIS_DETAIL"));
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h2 className="font-display text-xl font-semibold leading-snug text-foreground">
          {question.label}
          {question.required && <span className="text-flame-700"> *</span>}
        </h2>
        <Badge tone="muted">
          {UI.answerType} : {question.answerType}
        </Badge>
        <div className="flex gap-2 rounded-xl bg-primary-50 p-3 text-sm text-primary-900">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden />
          <p>
            <span className="sr-only">{UI.help} : </span>
            {question.help}
          </p>
        </div>
      </div>
      {question.fields.map((f, i) => (
        <div key={`${f.key}-${f.part ?? i}`} className="space-y-2">
          <FieldInput field={f} ctx={ctx} proposedMilestones={proposed} />
          {f.rewordable && def.rewordingEnabled && isVisible(f, ctx.answers) && <Rewording field={f.key} plan={plan} onPlan={onPlan} flush={flush} />}
        </div>
      ))}
      {showRequired && <p className="text-sm font-medium text-flame-700">{UI.required}</p>}
      <Calculator question={question} ctx={ctx} def={def} />
      {question.attachment && (question.attachment === "DEVIS" || ctx.answers.promesses === true) && (
        <Attachments slot={question.attachment} plan={plan} onPlan={onPlan} disabled={ctx.disabled} />
      )}
      {serverWarnings.map((w) => (
        <Notice key={w.code} text={w.message} />
      ))}
    </div>
  );
}

function Notice({ text, tone = "warning" }: { text: string; tone?: "warning" | "info" | "ok" }) {
  const Icon = tone === "ok" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-xl border p-3 text-sm",
        tone === "warning" && "bg-flame-50 text-flame-800",
        tone === "info" && "bg-primary-50 text-primary-900",
        tone === "ok" && "bg-accent-50 text-foreground",
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>{text}</span>
    </p>
  );
}

/** Résultat des calculettes affiché sous la question, avec sa phrase d'explication (section 3). */
function Calculator({ question, ctx, def }: { question: QuestionDef; ctx: FieldContext; def: Definition }) {
  const c = ctx.computed;
  const tx = def.assistantTexts;
  const cur = ctx.currency;
  const step5 = ["materiel", "stock", "frais", "fonds_roulement", "apport"].includes(question.id);
  const step6 = ["charges", "remuneration_porteur", "saisonnalite"].includes(question.id);
  const band = c.fourchette.statut;
  return (
    <div className="space-y-3">
      {question.id === "materiel" && c.besoin.materiel_deja_possede > 0 && <Notice tone="info" text={UI.ownedEquipment(fmtMoney(c.besoin.materiel_deja_possede, cur))} />}
      {question.id === "fonds_roulement" && (
        <div className="space-y-2 rounded-xl border border-border p-3 text-sm">
          <p>
            {UI.proposedWorkingCapital} : <strong>{fmtMoney(c.besoin.fonds_roulement_propose, cur)}</strong>
          </p>
          {!ctx.disabled && c.besoin.fonds_roulement_modifie && (
            <Button size="sm" variant="outline" type="button" onClick={() => ctx.set("fonds_roulement", null)}>
              <RotateCcw className="h-4 w-4" aria-hidden /> {UI.useProposal}
            </Button>
          )}
        </div>
      )}
      {step5 && (
        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-surface-muted p-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">{UI.totalNeed}</dt>
            <dd className="font-semibold">{fmtMoney(c.besoin.total, cur)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{UI.requested}</dt>
            <dd className="font-semibold">{fmtMoney(c.besoin.montant_demande, cur)}</dd>
          </div>
        </dl>
      )}
      {step5 && band === "DANS_FOURCHETTE" && <Notice tone="ok" text={UI.inRange} />}
      {step5 && band === "EN_DESSOUS" && <Notice text={tx["amount.below"] ?? ""} />}
      {step5 && band === "AU_DESSUS" && <Notice text={tx["amount.above"] ?? ""} />}
      {step5 && band === "TAUX_MANQUANT" && <Notice text={tx["alert.taux_manquant"] ?? ""} />}
      {question.id === "apport" && c.besoin.apport > 0 && <Notice tone="ok" text={tx["amount.apport"] ?? ""} />}
      {step6 && (
        <p className="text-sm">
          {UI.fixedCosts} : <strong>{fmtMoney(c.charges_fixes, cur)}</strong>
        </p>
      )}
      {step6 && c.phrase_seuil && <p className="rounded-xl bg-primary-50 p-3 text-sm text-primary-900">{c.phrase_seuil}</p>}
      {step6 && c.alertes.map((a) => <Notice key={a.code} text={a.text} />)}
      {question.id === "saisonnalite" && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-primary-700">{UI.cashTitle}</summary>
          <div className="mt-2">
            <CashTable months={c.tresorerie} currency={cur} />
            <p className="mt-1 text-xs text-muted-foreground">{tx["calc.tresorerie_rouge"]}</p>
          </div>
        </details>
      )}
    </div>
  );
}

function Attachments({ slot, plan, onPlan, disabled }: { slot: "COMMANDE" | "DEVIS"; plan: PlanState; onPlan: (p: PlanState) => void; disabled?: boolean }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const mine = plan.attachments.filter((a) => a.slot === slot);
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.append("file", file);
        form.append("confidentiality", "CONFIDENTIAL");
        const uploaded = await apiClient.upload<{ id: string }>("/documents", form);
        const res = await apiClient.post<DraftEnvelope>(`${PLAN_API}/brouillon/pieces`, { documentId: uploaded.data!.id, slot });
        if (res.data?.plan) onPlan(res.data.plan);
      }
    } catch (error) {
      push({ variant: "error", title: "Pièce non jointe", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    try {
      const res = await apiClient.delete<DraftEnvelope>(`${PLAN_API}/brouillon/pieces/${id}`);
      if (res.data?.plan) onPlan(res.data.plan);
    } catch (error) {
      push({ variant: "error", title: "Pièce non retirée", description: errorMessage(error) });
    }
  }
  return (
    <div className="space-y-2 rounded-xl border border-dashed border-border p-3 text-sm">
      <p className="font-medium">
        {UI.attachTitle} : {slot === "COMMANDE" ? UI.attachCommande : UI.attachDevis}
      </p>
      {mine.map((a) => (
        <div key={a.id} className="flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <Paperclip className="h-4 w-4 shrink-0" aria-hidden /> {a.name}
          </span>
          {!disabled && (
            <Button size="sm" variant="ghost" type="button" onClick={() => void remove(a.id)}>
              {UI.remove}
            </Button>
          )}
        </div>
      ))}
      {!disabled && (
        <label className="focus-ring inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 font-medium text-primary-700 hover:bg-primary-50">
          {busy ? <Spinner className="h-4 w-4" /> : <Paperclip className="h-4 w-4" aria-hidden />}
          {UI.attachButton}
          <input type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png" multiple onChange={(e) => void upload(e.target.files)} />
        </label>
      )}
    </div>
  );
}

/** Aide automatique à la rédaction (section 8.1) : chaque reformulation est vue et approuvée par le fidèle. */
function Rewording({ field, plan, onPlan, flush }: { field: string; plan: PlanState; onPlan: (p: PlanState) => void; flush: () => Promise<void> }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const pending = plan.rewordings.filter((r) => r.field === field && r.status === "PROPOSEE");
  const approved = plan.approvedReformulations[field];
  async function ask() {
    setBusy(true);
    try {
      await flush();
      const res = await apiClient.post<DraftEnvelope>(`${PLAN_API}/brouillon/reformulations`, { field });
      if (res.data?.plan) onPlan(res.data.plan);
    } catch (error) {
      push({ variant: "warning", title: UI.rewordAsk, description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  async function decide(id: string, accepted: boolean) {
    try {
      const res = await apiClient.post<DraftEnvelope>(`${PLAN_API}/brouillon/reformulations/${id}/decision`, { accepted });
      if (res.data?.plan) onPlan(res.data.plan);
    } catch (error) {
      push({ variant: "error", title: UI.rewordTitle, description: errorMessage(error) });
    }
  }
  return (
    <div className="space-y-2">
      {approved && <Notice tone="ok" text={`${UI.rewordApproved} : ${approved.text}`} />}
      {pending.map((r) => (
        <div key={r.id} className="space-y-2 rounded-xl bg-primary-50 p-3 text-sm">
          <p className="font-medium">{UI.rewordTitle}</p>
          <p>{r.proposal}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" type="button" onClick={() => void decide(r.id, true)}>
              {UI.rewordAccept}
            </Button>
            <Button size="sm" variant="outline" type="button" onClick={() => void decide(r.id, false)}>
              {UI.rewordRefuse}
            </Button>
          </div>
        </div>
      ))}
      {!pending.length && plan.editable && (
        <Button size="sm" variant="ghost" type="button" loading={busy} onClick={() => void ask()}>
          <Sparkles className="h-4 w-4" aria-hidden /> {UI.rewordAsk}
        </Button>
      )}
    </div>
  );
}

function AccompanimentPanel({
  def,
  plan,
  onChange,
  beforeChange,
}: {
  def: Definition;
  plan: PlanState;
  onChange: (env: DraftEnvelope) => void;
  beforeChange: () => Promise<void>;
}) {
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ accompanistName: "", quality: "AMBASSADEUR", contact: "", isRelative: false, freeHelpAcknowledged: false });
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const session = plan.accompaniment;
  const tx = def.assistantTexts;
  if (!plan.editable) return null;

  async function start() {
    setBusy(true);
    try {
      await beforeChange();
      const res = await apiClient.post<DraftEnvelope>(`${PLAN_API}/brouillon/accompagnement`, form);
      if (res.data) onChange(res.data);
      setOpen(false);
    } catch (error) {
      push({ variant: "error", title: UI.accompTitle, description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  async function end() {
    setBusy(true);
    try {
      await beforeChange();
      const res = await apiClient.post<DraftEnvelope>(`${PLAN_API}/brouillon/accompagnement/fin`, { approved });
      if (res.data) onChange(res.data);
      setApproved(false);
    } catch (error) {
      push({ variant: "error", title: UI.accompTitle, description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  if (session) {
    return (
      <Card data-testid="plan-accompaniment">
        <CardContent className="space-y-3 p-4 text-sm">
          <p className="flex items-center gap-2 font-semibold text-primary-700">
            <Handshake className="h-4 w-4" aria-hidden /> {UI.accompActive(session.accompanistName)}
          </p>
          <p className="text-muted-foreground">{tx["accomp.rule3"]}</p>
          <p className="text-muted-foreground">{tx["accomp.rule4"]}</p>
          <p>{UI.accompChanged(session.answersChanged)}</p>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-primary" checked={approved} onChange={(e) => setApproved(e.target.checked)} />
            <span>{UI.accompApprove}</span>
          </label>
          <Button size="sm" disabled={!approved} loading={busy} onClick={() => void end()}>
            {UI.accompEnd}
          </Button>
        </CardContent>
      </Card>
    );
  }
  if (!open) {
    return (
      <div className="flex justify-end">
        <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
          <Handshake className="h-4 w-4" aria-hidden /> {UI.accompStart}
        </Button>
      </div>
    );
  }
  return (
    <Card>
      <CardContent className="space-y-3 p-4 text-sm">
        <p className="font-semibold">{UI.accompTitle}</p>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          {[1, 2, 4, 5].map((i) => (
            <li key={i}>{tx[`accomp.rule${i}`]}</li>
          ))}
        </ul>
        <div>
          <Label htmlFor="accomp-name">{UI.accompName}</Label>
          <Input id="accomp-name" value={form.accompanistName} maxLength={200} onChange={(e) => setForm({ ...form, accompanistName: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="accomp-quality">{UI.accompQuality}</Label>
          <Select id="accomp-quality" value={form.quality} onChange={(e) => setForm({ ...form, quality: e.target.value })}>
            <option value="AMBASSADEUR">{tx["accomp.quality.AMBASSADEUR"]}</option>
            <option value="VOLONTAIRE">{tx["accomp.quality.VOLONTAIRE"]}</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="accomp-contact">            {UI.accompContact}
          </Label>
          <Input id="accomp-contact" value={form.contact} maxLength={200} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
        </div>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 accent-primary"
            checked={form.isRelative}
            onChange={(e) => setForm({ ...form, isRelative: e.target.checked })}
          />
          <span>{UI.accompRelative}</span>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 accent-primary"
            checked={form.freeHelpAcknowledged}
            onChange={(e) => setForm({ ...form, freeHelpAcknowledged: e.target.checked })}
          />
          <span>{UI.accompFree}</span>
        </label>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={!form.accompanistName.trim() || !form.freeHelpAcknowledged} loading={busy} onClick={() => void start()}>
            {UI.accompBegin}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
            {UI.cancel}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** Relecture : ce qui manque, aperçu du plan, engagements, puis finalisation (section 2, « Avant de déposer »). */
function ReviewScreen({
  def,
  plan,
  answers,
  onCorrect,
  flush,
}: {
  def: Definition;
  plan: PlanState;
  answers: Answers;
  onCorrect: (questionId: string) => void;
  flush: () => Promise<void>;
}) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const final = def.questionnaire.final;
  const [engagements, setEngagements] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(final.engagements.map((e) => [e.key, plan.engagements[e.key] === true])),
  );
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const allEngaged = final.engagements.every((e) => engagements[e.key]);
  const missing = plan.missing.filter((m) => m.question !== "engagements");

  async function finalize() {
    setBusy(true);
    try {
      await flush();
      await apiClient.post<PlanState>(`${PLAN_API}/brouillon/finaliser`, { engagements });
      await queryClient.invalidateQueries({ queryKey: ["plan-affaires"] });
      push({ variant: "success", title: UI.finalized });
    } catch (error) {
      push({ variant: "error", title: UI.finalize, description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4" data-testid="plan-review">
      {missing.length > 0 && (
        <Card>
          <CardContent className="space-y-2 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-flame-800">
              <AlertTriangle className="h-4 w-4" aria-hidden /> {UI.missingTitle}
            </p>
            <ul className="space-y-2">
              {missing.map((m, i) => (
                <li key={`${m.question}-${m.field ?? i}`} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {UI.stepOf(m.step, 8)} · {m.message}
                  </span>
                  <Button size="sm" variant="outline" type="button" onClick={() => onCorrect(m.question)}>
                    {UI.correct}
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {plan.warnings.length > 0 && (
        <div className="space-y-2">
          {plan.warnings.map((w, i) => (
            <Notice key={`${w.code ?? w.question}-${i}`} text={w.message} />
          ))}
        </div>
      )}

      {plan.document && (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 font-display text-lg font-semibold">
                <FileText className="h-5 w-5 text-primary-700" aria-hidden /> {UI.previewTitle}
              </p>
              <Button size="sm" variant="outline" type="button" onClick={() => void flush().then(() => downloadPdf(plan, push))}>
                <Download className="h-4 w-4" aria-hidden /> {UI.downloadDraftPdf}
              </Button>
            </div>
            <PlanPreview document={plan.document} onCorrect={onCorrect} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-3 p-4 text-sm sm:p-6">
          <p className="flex items-center gap-2 font-semibold">
            <ClipboardCheck className="h-4 w-4 text-primary-700" aria-hidden /> {final.title}
          </p>
          {final.items.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              {final.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
          <p className="pt-1 font-medium">{UI.engagementsTitle}</p>
          {final.engagements.map((e) => (
            <label key={e.key} className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 accent-primary"
                checked={engagements[e.key] === true}
                disabled={!plan.editable}
                onChange={(ev) => setEngagements({ ...engagements, [e.key]: ev.target.checked })}
                data-testid={`plan-engagement-${e.key}`}
              />
              <span>{e.label}</span>
            </label>
          ))}
          <Notice tone="info" text={final.noGuarantee} />
          <Button
            size="lg"
            className="w-full sm:w-auto"
            disabled={!plan.editable || !allEngaged || missing.length > 0}
            loading={busy}
            onClick={() => setConfirming(true)}
            data-testid="plan-finalize"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden /> {UI.finalize}
          </Button>
          {confirming && (
            <div role="alert" className="space-y-2 rounded-xl border border-flame-700/40 bg-flame-50 p-3 text-flame-800">
              <p>{UI.finalizeConfirmText}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" loading={busy} disabled={!allEngaged || missing.length > 0} onClick={() => void finalize()} data-testid="plan-finalize-confirm">
                  {UI.finalizeConfirm}
                </Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>
                  {UI.cancel}
                </Button>
              </div>
            </div>
          )}
          {!answers.nom_projet && <p className="text-xs text-muted-foreground">{UI.required}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

/** Plan finalisé (ou à retravailler) : PDF, partage, dépôt du projet, nouvelle version. */
function FinishedPlan({ def, plan }: { def: Definition; plan: PlanState }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);
  const remarks = plan.reviews.at(-1)?.remarks ?? {};
  const toRework = plan.status === "A_RETRAVAILLER";

  async function newVersion() {
    setBusy(true);
    try {
      const res = await apiClient.post<DraftEnvelope>(`${PLAN_API}/${plan.id}/nouvelle-version`, {});
      if (res.data) queryClient.setQueryData(draftKey(), res.data);
      await queryClient.invalidateQueries({ queryKey: ["plan-affaires"] });
    } catch (error) {
      push({ variant: "error", title: UI.newVersion, description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4" data-testid="plan-finished">
      <Card>
        <CardContent className="space-y-3 p-4 text-sm sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={toRework ? "warning" : "success"}>{UI.statusLabels[plan.status] ?? plan.status}</Badge>
            <span className="text-muted-foreground">
              {UI.version(plan.version)}
              {plan.finalizedAt ? ` · ${formatDateFr(plan.finalizedAt)}` : ""}
            </span>
          </div>
          {/* Meme reference que l'en-tete du PDF (« Plan AE20326E ») ; l'empreinte reprend celle du pied de page du PDF. */}
          <p className="text-xs text-muted-foreground" data-testid="plan-reference">
            {UI.planReference} : <span className="font-mono">{plan.reference}</span>
            {plan.contentHash && (
              <>
                {" "}
                · {UI.planFingerprint} <span className="font-mono">{plan.contentHash.slice(0, 16)}</span>
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void downloadPdf(plan, push)} data-testid="plan-download">
              <Download className="h-4 w-4" aria-hidden /> {UI.downloadPdf}
            </Button>
            {canShare && (
              <Button variant="outline" onClick={() => void sharePdf(plan, push)}>
                <Share2 className="h-4 w-4" aria-hidden /> {UI.share}
              </Button>
            )}
            {plan.status === "FINALISE" && !plan.linkedProjectRef && (
              <Link
                href={`${DEPOSIT_PATH}?plan=${encodeURIComponent(plan.id)}`}
                className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent-400"
                data-testid="plan-deposit"
              >
                <Send className="h-4 w-4" aria-hidden /> {UI.deposit}
              </Link>
            )}
            <Button variant="ghost" loading={busy} onClick={() => void newVersion()}>
              <RotateCcw className="h-4 w-4" aria-hidden /> {UI.newVersion}
            </Button>
          </div>
        </CardContent>
      </Card>
      {Object.keys(remarks).length > 0 && <Remarks remarks={remarks} />}
      {plan.document && (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-6">
            <p className="flex items-center gap-2 font-display text-lg font-semibold">
              <FileText className="h-5 w-5 text-primary-700" aria-hidden /> {UI.previewTitle}
            </p>
            <PlanPreview document={plan.document} />
          </CardContent>
        </Card>
      )}
      <AccompanimentRules def={def} />
      <p className="text-xs text-muted-foreground">
        <Link href={ASSISTANT_PATH} className="text-primary-700 underline">
          {UI.myPlans}
        </Link>
      </p>
    </div>
  );
}
