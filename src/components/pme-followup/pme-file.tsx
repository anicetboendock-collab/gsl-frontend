"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Circle, Mail, Phone, ShieldCheck } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import {
  ACTION_AREAS,
  ACTION_STATUS_LABELS,
  CLOSABLE_STEPS,
  REFERRAL_STATUS_LABELS,
  STEP_LABELS,
  TRAINING_STATUS_LABELS,
  formatAmount,
  type ActionStatus,
  type AttestationDossier,
  type ClosableStep,
  type PmeDetail,
  type ReferralStatus,
  type TrainingStatus,
} from "@/lib/pme-followup";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { AlertBadges, ClassBadge, FileLink, FilePicker, ModalSection, SubmitRow, today, useAction } from "@/components/pme-followup/shared";
import { DossierCard } from "@/components/pme-followup/dossiers";
import { AnnexError, LoadError, isRefusal } from "@/components/admin-programme/kit";

type OnChange = (detail: PmeDetail) => void;

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle id={id} className="text-lg">
            {title}
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent className="space-y-4">{children}</CardContent>
      </Card>
    </section>
  );
}

/** Formulaire ouvert en modale depuis un bouton (voir `ModalSection`). */
function Details({ summary, children }: { summary: string; children: ReactNode }) {
  return <ModalSection summary={summary}>{children}</ModalSection>;
}

// --- Etapes, pieces et clotures -----------------------------------------------------------------------------

function PieceForm({ pme, onChange }: { pme: PmeDetail; onChange: OnChange }) {
  const id = useId();
  const open = CLOSABLE_STEPS.filter((s) => !pme.steps.find((r) => r.code === s)?.completedAt);
  const [step, setStep] = useState<ClosableStep>(open[0] ?? "DIAGNOSTIC");
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [key, setKey] = useState(0);
  const { busy, run } = useAction<PmeDetail>(onChange);
  if (!open.length) return null;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await run(
          () => apiClient.post<PmeDetail>(`/suivi-pme/pme/${pme.id}/pieces`, { step, documentId, note: note.trim() }),
          "Pièce versée au dossier",
          "Un responsable qui n'a pas déposé cette pièce validera la clôture.",
        );
        if (ok) {
          setDocumentId(null);
          setNote("");
          setKey((k) => k + 1);
        }
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <Label htmlFor={`${id}-step`}>Étape</Label>
          <Select id={`${id}-step`} value={step} onChange={(e) => setStep(e.target.value as ClosableStep)}>
            {open.map((s) => (
              <option key={s} value={s}>
                {STEP_LABELS[s]}
              </option>
            ))}
          </Select>
        </div>
        <FilePicker key={key} label="Pièce justificative" onUploaded={(value) => setDocumentId(value)} required />
      </div>
      <div>
        <Label htmlFor={`${id}-note`}>Note (facultatif)</Label>
        <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={3000} />
      </div>
      <SubmitRow busy={busy} disabled={!documentId}>
        Verser la pièce
      </SubmitRow>
    </form>
  );
}

function ClosureForm({ pme, step, onChange }: { pme: PmeDetail; step: ClosableStep; onChange: OnChange }) {
  const id = useId();
  const [outcome, setOutcome] = useState<"VALIDEE" | "REJETEE">("VALIDEE");
  const [motivation, setMotivation] = useState("");
  const { busy, run } = useAction<PmeDetail>(onChange);
  const invalid = outcome === "REJETEE" && motivation.trim().length < 5;
  return (
    <form
      className="space-y-3 rounded-xl bg-primary-50/40 p-3"
      data-testid={`closure-form-${step}`}
      onSubmit={async (e) => {
        e.preventDefault();
        await run(
          () => apiClient.post<PmeDetail>(`/suivi-pme/pme/${pme.id}/clotures`, { step, outcome, motivation: motivation.trim() }),
          outcome === "VALIDEE" ? "Étape clôturée" : "Clôture refusée",
          "La MPME est prévenue.",
        );
        setMotivation("");
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <Label htmlFor={`${id}-outcome`}>Décision sur pièces</Label>
          <Select id={`${id}-outcome`} value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
            <option value="VALIDEE">Valider la clôture</option>
            <option value="REJETEE">Refuser : pièces à compléter</option>
          </Select>
        </div>
        <div className="min-w-0">
          <Label htmlFor={`${id}-motivation`}>Motivation{outcome === "REJETEE" ? "" : " (facultatif)"}</Label>
          <Input id={`${id}-motivation`} value={motivation} onChange={(e) => setMotivation(e.target.value)} maxLength={5000} />
        </div>
      </div>
      <SubmitRow busy={busy} disabled={invalid}>
        Enregistrer
      </SubmitRow>
    </form>
  );
}

function StepsSection({ pme, onChange }: { pme: PmeDetail; onChange: OnChange }) {
  return (
    <Section id="pme-steps" title="Parcours et clôtures d'étape" description="La clôture du diagnostic, de la mise à niveau et des formations se valide sur pièces.">
      <ol className="space-y-3">
        {pme.steps.map((step) => {
          const pieces = pme.pieces.filter((p) => p.step === step.code);
          return (
            <li key={step.code} className="rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
                  {step.completedAt ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden /> : <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
                  {step.label}
                </p>
                <span className="text-xs text-muted-foreground">{step.completedAt ? `Franchie le ${formatDate(step.completedAt)}` : "Non franchie"}</span>
              </div>
              {step.closable && (
                <div className="mt-2 space-y-2 pl-6">
                  {pieces.length ? (
                    <ul className="space-y-1 text-sm">
                      {pieces.map((p) => (
                        <li key={p.id} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                          <FileLink file={p.file} />
                          <span className="text-xs text-muted-foreground">
                            {p.uploadedByPme ? "déposée par la MPME" : `déposée par ${p.depositedBy}`}, {formatDate(p.depositedAt)}
                          </span>
                          {p.mine && <Badge tone="muted">Votre dépôt</Badge>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted-foreground">Aucune pièce versée.</p>
                  )}
                  {step.lastClosure && (
                    <p className="text-xs text-muted-foreground">
                      {step.lastClosure.outcomeLabel} par {step.lastClosure.validatedBy} le {formatDate(step.lastClosure.createdAt)} : {step.lastClosure.motivation}
                    </p>
                  )}
                  {!step.completedAt && pme.viewer.canManage && pieces.length > 0 && !step.canValidate && (
                    <p className="text-xs text-warning">Vous avez déposé une pièce de cette étape : un autre responsable doit statuer (séparation des tâches).</p>
                  )}
                  {step.canValidate && (
                    <ModalSection summary="Statuer sur la clôture" title={`Clôture : ${step.label}`} description="Décision sur pièces ; la MPME en est prévenue.">
                      <ClosureForm pme={pme} step={step.code as ClosableStep} onChange={onChange} />
                    </ModalSection>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {pme.viewer.canManage && (
        <Details summary="Verser une pièce au dossier d'une étape">
          <PieceForm pme={pme} onChange={onChange} />
        </Details>
      )}
    </Section>
  );
}

// --- Diagnostics -------------------------------------------------------------------------------------------------

function DiagnosticsSection({ pme }: { pme: PmeDetail }) {
  return (
    <Section id="pme-diagnostics" title="Historique des diagnostics IVP-MPME" description="Évolution du score et de la classe (diagnostics validés).">
      {pme.diagnostics.length ? (
        <table className="table-stack w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">Période</th>
              <th scope="col" className="py-2 pr-3 font-medium">Score</th>
              <th scope="col" className="py-2 pr-3 font-medium">Classe</th>
              <th scope="col" className="py-2 font-medium">Validé le</th>
            </tr>
          </thead>
          <tbody>
            {pme.diagnostics.map((d) => (
              <tr key={d.id} className="border-b border-border last:border-0">
                <td data-primary className="py-2 pr-3 font-medium">{d.period}</td>
                <td data-label="Score" className="py-2 pr-3">
                  <span className="tabular-nums">{d.score ?? "-"}/100</span>
                  <span className="ml-2 inline-block h-1.5 w-20 rounded-full bg-surface-muted align-middle" aria-hidden>
                    <span className="block h-1.5 rounded-full bg-primary" style={{ width: `${Math.min(100, Number(d.score ?? 0))}%` }} />
                  </span>
                </td>
                <td data-label="Classe" className="py-2 pr-3"><ClassBadge value={d.classification} /></td>
                <td data-label="Validé le" className="py-2">{formatDate(d.validatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-muted-foreground">Aucun diagnostic IVP-MPME validé pour cette MPME.</p>
      )}
    </Section>
  );
}

// --- Plan de mise a niveau --------------------------------------------------------------------------------------

function ActionRow({ action, pme, onChange }: { action: NonNullable<PmeDetail["plan"]>["actions"][number]; pme: PmeDetail; onChange: OnChange }) {
  const id = useId();
  const [status, setStatus] = useState<ActionStatus>(action.status);
  const [note, setNote] = useState("");
  const { busy, run } = useAction<PmeDetail>(onChange);
  const locked = !!pme.steps.find((s) => s.code === "MISE_A_NIVEAU")?.completedAt;
  return (
    <tr className="border-b border-border last:border-0">
      <td data-primary className="py-2 pr-3">
        <p className="font-medium text-foreground">{action.title}</p>
        <p className="text-xs text-muted-foreground">{action.areaLabel}{action.note ? ` · ${action.note}` : ""}</p>
        {action.proof && <FileLink file={action.proof} />}
      </td>
      <td data-label="Échéance" className={`py-2 pr-3 ${action.isLate ? "font-medium text-danger" : ""}`}>
        {formatDate(action.dueDate)}
        {action.isLate && <span className="sr-only"> (en retard)</span>}
      </td>
      <td data-label="Statut" className="py-2 pr-3">
        {pme.viewer.canManage && !locked ? (
          <form
            className="flex flex-col items-end gap-1 sm:items-start"
            onSubmit={async (e) => {
              e.preventDefault();
              await run(
                () => apiClient.patch<PmeDetail>(`/suivi-pme/actions/${action.id}`, { status, ...(note.trim() ? { note: note.trim() } : {}) }),
                "Action mise à jour",
              );
            }}
          >
            <Label htmlFor={`${id}-status`} className="sr-only">
              Statut de « {action.title} »
            </Label>
            <Select id={`${id}-status`} value={status} onChange={(e) => setStatus(e.target.value as ActionStatus)} className="h-8 text-xs">
              {Object.entries(ACTION_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            {status === "ABANDONNEE" && (
              <>
                <Label htmlFor={`${id}-note`} className="sr-only">
                  Motif de l&apos;abandon
                </Label>
                <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Motif de l'abandon" className="h-8 text-xs" />
              </>
            )}
            {status !== action.status && (
              <button type="submit" disabled={busy || (status === "ABANDONNEE" && note.trim().length < 5)} className="focus-ring rounded text-xs font-medium text-primary-700 hover:underline disabled:opacity-50">
                Enregistrer
              </button>
            )}
          </form>
        ) : (
          <Badge tone={action.status === "REALISEE" ? "success" : action.isLate ? "danger" : "muted"}>{action.statusLabel}</Badge>
        )}
      </td>
    </tr>
  );
}

function PlanSection({ pme, onChange }: { pme: PmeDetail; onChange: OnChange }) {
  const id = useId();
  const plan = pme.plan;
  const locked = !!pme.steps.find((s) => s.code === "MISE_A_NIVEAU")?.completedAt;
  const [summary, setSummary] = useState(plan?.summary ?? "");
  const [targetClass, setTargetClass] = useState(plan?.targetClass ?? "");
  const [title, setTitle] = useState("");
  const [area, setArea] = useState("AUTRE");
  const [dueDate, setDueDate] = useState("");
  const planAction = useAction<PmeDetail>(onChange);
  const addAction = useAction<PmeDetail>(onChange);
  return (
    <Section
      id="pme-plan"
      title="Plan de mise à niveau"
      description={plan ? `Établi le ${formatDate(plan.establishedOn)} · ${pme.upgrade.done} action(s) réalisée(s), ${pme.upgrade.remaining} restante(s)${pme.upgrade.overdue ? `, ${pme.upgrade.overdue} en retard` : ""}.` : "Aucun plan établi."}
    >
      {plan?.summary && <p className="text-sm text-foreground">{plan.summary}</p>}
      {plan?.actions.length ? (
        <table className="table-stack w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">Action</th>
              <th scope="col" className="py-2 pr-3 font-medium">Échéance</th>
              <th scope="col" className="py-2 font-medium">Statut</th>
            </tr>
          </thead>
          <tbody>
            {plan.actions.map((action) => (
              <ActionRow key={`${action.id}-${action.status}`} action={action} pme={pme} onChange={onChange} />
            ))}
          </tbody>
        </table>
      ) : null}
      {pme.viewer.canManage && !locked && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Details summary={plan ? "Modifier le plan" : "Établir le plan"}>
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                await planAction.run(() => apiClient.put<PmeDetail>(`/suivi-pme/pme/${pme.id}/plan`, { summary: summary.trim(), targetClass }), "Plan enregistré");
              }}
            >
              <div>
                <Label htmlFor={`${id}-summary`}>Synthèse du plan</Label>
                <Textarea id={`${id}-summary`} rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={5000} />
              </div>
              <div>
                <Label htmlFor={`${id}-target`}>Classe visée</Label>
                <Select id={`${id}-target`} value={targetClass} onChange={(e) => setTargetClass(e.target.value)}>
                  <option value="">Non précisée</option>
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                </Select>
              </div>
              <SubmitRow busy={planAction.busy}>Enregistrer le plan</SubmitRow>
            </form>
          </Details>
          {plan && (
            <Details summary="Ajouter une action">
              <form
                className="space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await addAction.run(
                    () => apiClient.post<PmeDetail>(`/suivi-pme/pme/${pme.id}/plan/actions`, { title: title.trim(), area, dueDate }),
                    "Action ajoutée",
                  );
                  if (ok) {
                    setTitle("");
                    setDueDate("");
                  }
                }}
              >
                <div>
                  <Label htmlFor={`${id}-title`}>Intitulé</Label>
                  <Input id={`${id}-title`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={220} required />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <Label htmlFor={`${id}-area`}>Domaine</Label>
                    <Select id={`${id}-area`} value={area} onChange={(e) => setArea(e.target.value)}>
                      {Object.entries(ACTION_AREAS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="min-w-0">
                    <Label htmlFor={`${id}-due`}>Échéance</Label>
                    <Input id={`${id}-due`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
                  </div>
                </div>
                <SubmitRow busy={addAction.busy} disabled={!title.trim() || !dueDate}>
                  Ajouter
                </SubmitRow>
              </form>
            </Details>
          )}
        </div>
      )}
    </Section>
  );
}

// --- Formations -------------------------------------------------------------------------------------------------

function TrainingsSection({ pme, onChange }: { pme: PmeDetail; onChange: OnChange }) {
  const id = useId();
  const locked = !!pme.steps.find((s) => s.code === "FORMATION")?.completedAt;
  const [form, setForm] = useState({ title: "", provider: "", startDate: today(), status: "INSCRITE" as TrainingStatus });
  const add = useAction<PmeDetail>(onChange);
  const update = useAction<PmeDetail>(onChange);
  return (
    <Section id="pme-trainings" title="Formations suivies">
      {pme.trainings.length ? (
        <ul className="divide-y divide-border">
          {pme.trainings.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{t.title}</p>
                <p className="text-xs text-muted-foreground">
                  {[t.provider, `du ${formatDate(t.startDate)}`, t.endDate ? `au ${formatDate(t.endDate)}` : null, t.hours ? `${t.hours} h` : null].filter(Boolean).join(" · ")}
                </p>
                {t.certificate && <FileLink file={t.certificate} />}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge tone={t.status === "SUIVIE" ? "success" : t.status === "ABANDONNEE" ? "danger" : "muted"}>{t.statusLabel}</Badge>
                {pme.viewer.canManage && !locked && t.status === "INSCRITE" && (
                  <button
                    type="button"
                    disabled={update.busy}
                    onClick={() => update.run(() => apiClient.patch<PmeDetail>(`/suivi-pme/formations/${t.id}`, { status: "SUIVIE", endDate: today() }), "Formation marquée comme suivie")}
                    className="focus-ring rounded text-xs font-medium text-primary-700 hover:underline"
                  >
                    Marquer suivie<span className="sr-only"> : {t.title}</span>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Aucune formation enregistrée.</p>
      )}
      {pme.viewer.canManage && !locked && (
        <Details summary="Enregistrer une formation">
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await add.run(() => apiClient.post<PmeDetail>(`/suivi-pme/pme/${pme.id}/formations`, { ...form, title: form.title.trim() }), "Formation enregistrée");
              if (ok) setForm((f) => ({ ...f, title: "", provider: "" }));
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <Label htmlFor={`${id}-title`}>Intitulé</Label>
                <Input id={`${id}-title`} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={220} />
              </div>
              <div className="min-w-0">
                <Label htmlFor={`${id}-provider`}>Organisme</Label>
                <Input id={`${id}-provider`} value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} maxLength={200} />
              </div>
              <div className="min-w-0">
                <Label htmlFor={`${id}-start`}>Début</Label>
                <Input id={`${id}-start`} type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
              </div>
              <div className="min-w-0">
                <Label htmlFor={`${id}-status`}>Statut</Label>
                <Select id={`${id}-status`} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as TrainingStatus })}>
                  {Object.entries(TRAINING_STATUS_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <SubmitRow busy={add.busy} disabled={!form.title.trim()}>
              Enregistrer
            </SubmitRow>
          </form>
        </Details>
      )}
    </Section>
  );
}

// --- Attestation GCL -----------------------------------------------------------------------------------------------

function AttestationSection({ pme, onChange, onDossier }: { pme: PmeDetail; onChange: OnChange; onDossier: () => void }) {
  const id = useId();
  const [summary, setSummary] = useState("");
  const prepare = useAction<AttestationDossier>(() => onDossier());
  const open = pme.attestationDossiers.some((d) => d.status === "PREPARE" || d.status === "SOUMIS");
  const a = pme.attestation;
  return (
    <Section
      id="pme-attestation"
      title="Attestation GCL"
      description="Valable deux ans, avec un suivi annuel. Les dossiers sont soumis à la décision de l'Incubateur."
    >
      {a ? (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <ShieldCheck className="h-4 w-4 text-success" aria-hidden />
          <span>
            N° {a.number}, délivrée le {formatDate(a.issuedAt)}, échéance le <strong>{formatDate(a.validUntil)}</strong>
          </span>
          <Badge tone={a.status === "VALID" ? (a.daysLeft !== null && a.daysLeft <= 90 ? "warning" : "success") : "danger"}>
            {a.statusLabel}
            {a.status === "VALID" && a.daysLeft !== null ? ` · ${a.daysLeft} j` : ""}
          </Badge>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Aucune Attestation GCL délivrée.</p>
      )}
      {pme.attestationDossiers.map((dossier) => (
        <DossierCard key={dossier.id} dossier={dossier} canManage={pme.viewer.canManage} onChanged={() => onDossier()} />
      ))}
      {pme.viewer.canManage && !open && (
        <Details summary="Préparer un dossier d'Attestation GCL">
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await prepare.run(
                () => apiClient.post<AttestationDossier>(`/suivi-pme/pme/${pme.id}/attestations`, { summary: summary.trim() }),
                "Dossier en préparation",
                "Versez-y les pièces puis soumettez-le à l'Incubateur.",
              );
              if (ok) setSummary("");
            }}
          >
            <div>
              <Label htmlFor={`${id}-summary`}>Note de synthèse pour l&apos;Incubateur</Label>
              <Textarea id={`${id}-summary`} rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={5000} />
              <HelpText>Préalables : diagnostic, mise à niveau et formations clôturés ; dernier diagnostic de la classe requise.</HelpText>
            </div>
            <SubmitRow busy={prepare.busy}>Préparer le dossier</SubmitRow>
          </form>
        </Details>
      )}
      <AnnualReviews pme={pme} onChange={onChange} />
    </Section>
  );
}

function AnnualReviews({ pme, onChange }: { pme: PmeDetail; onChange: OnChange }) {
  const id = useId();
  const [form, setForm] = useState({ year: new Date().getFullYear(), reviewDate: today(), summary: "", recommendations: "" });
  const add = useAction<PmeDetail>(onChange);
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">Suivi annuel</h3>
      {pme.annualReviews.length ? (
        <ul className="space-y-1 text-sm">
          {pme.annualReviews.map((r) => (
            <li key={r.id}>
              <strong>{r.year}</strong> ({formatDate(r.reviewDate)}) : {r.summary}
              {r.recommendations && <span className="text-muted-foreground"> · {r.recommendations}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Aucun suivi annuel enregistré.</p>
      )}
      {pme.viewer.canManage && pme.attestation && (
        <Details summary="Enregistrer le suivi annuel">
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await add.run(() => apiClient.post<PmeDetail>(`/suivi-pme/pme/${pme.id}/suivis-annuels`, form), "Suivi annuel enregistré", "Le rapport est rangé dans les documents de la MPME.");
              if (ok) setForm((f) => ({ ...f, summary: "", recommendations: "" }));
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <Label htmlFor={`${id}-year`}>Année</Label>
                <Input id={`${id}-year`} type="number" min={2000} max={2100} value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) })} required />
              </div>
              <div className="min-w-0">
                <Label htmlFor={`${id}-date`}>Date du suivi</Label>
                <Input id={`${id}-date`} type="date" value={form.reviewDate} onChange={(e) => setForm({ ...form, reviewDate: e.target.value })} required />
              </div>
            </div>
            <div>
              <Label htmlFor={`${id}-summary`}>Constats</Label>
              <Textarea id={`${id}-summary`} rows={2} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} required maxLength={5000} />
            </div>
            <div>
              <Label htmlFor={`${id}-reco`}>Recommandations (facultatif)</Label>
              <Textarea id={`${id}-reco`} rows={2} value={form.recommendations} onChange={(e) => setForm({ ...form, recommendations: e.target.value })} maxLength={5000} />
            </div>
            <SubmitRow busy={add.busy} disabled={form.summary.trim().length < 5}>
              Enregistrer
            </SubmitRow>
          </form>
        </Details>
      )}
    </div>
  );
}

// --- Referencement, contrats, emplois ------------------------------------------------------------------------------

function MarketSection({ pme, onChange }: { pme: PmeDetail; onChange: OnChange }) {
  const id = useId();
  const principals = useQuery({
    queryKey: ["suivi-pme", "donneurs-ordre"],
    enabled: pme.viewer.canManage,
    queryFn: async () => (await apiClient.get<{ id: string; name: string }[]>("/suivi-pme/donneurs-ordre")).data ?? [],
  });
  const [principalId, setPrincipalId] = useState("");
  const [contract, setContract] = useState({ title: "", signedOn: today(), referralId: "", principalName: "", amount: "", currency: "USD" });
  const [jobs, setJobs] = useState({ year: new Date().getFullYear(), jobsCount: 0 });
  const refer = useAction<PmeDetail>(onChange);
  const status = useAction<PmeDetail>(onChange);
  const sign = useAction<PmeDetail>(onChange);
  const declare = useAction<PmeDetail>(onChange);
  return (
    <Section id="pme-market" title="Référencement, contrats et emplois">
      <div className="grid min-w-0 gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-2">
          <h3 className="text-sm font-semibold text-foreground">Référencements</h3>
          {pme.referrals.length ? (
            <ul className="space-y-2 text-sm">
              {pme.referrals.map((r) => (
                <li key={r.id} className="min-w-0">
                  <p className="font-medium">{r.principalName}</p>
                  <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {formatDate(r.referredOn)}
                    {pme.viewer.canManage ? (
                      <>
                        <Label htmlFor={`${id}-ref-${r.id}`} className="sr-only">
                          Statut du référencement auprès de {r.principalName}
                        </Label>
                        <Select
                          id={`${id}-ref-${r.id}`}
                          value={r.status}
                          className="h-7 w-auto text-xs"
                          disabled={status.busy}
                          onChange={(e) => status.run(() => apiClient.patch<PmeDetail>(`/suivi-pme/referencements/${r.id}`, { status: e.target.value as ReferralStatus }), "Référencement mis à jour")}
                        >
                          {Object.entries(REFERRAL_STATUS_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </Select>
                      </>
                    ) : (
                      <Badge tone="muted">{r.statusLabel}</Badge>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Aucun référencement.</p>
          )}
          {pme.viewer.canManage && (
            <ModalSection summary="Référencer auprès d'un donneur d'ordre" title="Référencement">
            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await refer.run(() => apiClient.post<PmeDetail>(`/suivi-pme/pme/${pme.id}/referencements`, { principalId }), "Dossier de référencement transmis");
                if (ok) setPrincipalId("");
              }}
            >
              <Label htmlFor={`${id}-principal`}>Référencer auprès de</Label>
              <Select id={`${id}-principal`} value={principalId} onChange={(e) => setPrincipalId(e.target.value)} required>
                <option value="">Choisir un donneur d&apos;ordre</option>
                {principals.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <AnnexError query={principals} message="La liste des donneurs d'ordre n'a pas pu être chargée." />
              <SubmitRow busy={refer.busy} disabled={!principalId}>
                Référencer
              </SubmitRow>
            </form>
            </ModalSection>
          )}
        </div>

        <div className="min-w-0 space-y-2">
          <h3 className="text-sm font-semibold text-foreground">Contrats de sous-traitance</h3>
          {pme.contracts.length ? (
            <ul className="space-y-2 text-sm">
              {pme.contracts.map((c) => (
                <li key={c.id} className="min-w-0">
                  <p className="font-medium">{c.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.principalName} · {formatDate(c.signedOn)}
                    {c.amount ? ` · ${formatAmount(c.amount, c.currency)}` : ""}
                  </p>
                  {c.proof && <FileLink file={c.proof} />}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Aucun contrat déclaré.</p>
          )}
          {pme.viewer.canManage && (
            <Details summary="Déclarer un contrat signé">
              <form
                className="space-y-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const body = {
                    title: contract.title.trim(),
                    signedOn: contract.signedOn,
                    ...(contract.referralId ? { referralId: contract.referralId } : { principalName: contract.principalName.trim() }),
                    ...(contract.amount ? { amount: contract.amount, currency: contract.currency } : {}),
                  };
                  const ok = await sign.run(() => apiClient.post<PmeDetail>(`/suivi-pme/pme/${pme.id}/contrats`, body), "Contrat déclaré");
                  if (ok) setContract((c) => ({ ...c, title: "", amount: "" }));
                }}
              >
                <div>
                  <Label htmlFor={`${id}-ctitle`}>Objet du contrat</Label>
                  <Input id={`${id}-ctitle`} value={contract.title} onChange={(e) => setContract({ ...contract, title: e.target.value })} required maxLength={220} />
                </div>
                <div>
                  <Label htmlFor={`${id}-cref`}>Donneur d&apos;ordre</Label>
                  <Select id={`${id}-cref`} value={contract.referralId} onChange={(e) => setContract({ ...contract, referralId: e.target.value })}>
                    <option value="">Hors référencement (saisir le nom)</option>
                    {pme.referrals.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.principalName}
                      </option>
                    ))}
                  </Select>
                </div>
                {!contract.referralId && (
                  <div>
                    <Label htmlFor={`${id}-cname`}>Nom du donneur d&apos;ordre</Label>
                    <Input id={`${id}-cname`} value={contract.principalName} onChange={(e) => setContract({ ...contract, principalName: e.target.value })} maxLength={200} required />
                  </div>
                )}
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  <div className="min-w-0">
                    <Label htmlFor={`${id}-csigned`}>Signé le</Label>
                    <Input id={`${id}-csigned`} type="date" max={today()} value={contract.signedOn} onChange={(e) => setContract({ ...contract, signedOn: e.target.value })} required />
                  </div>
                  <div className="min-w-0">
                    <Label htmlFor={`${id}-camount`}>Montant (facultatif)</Label>
                    <div className="flex gap-1">
                      <Input id={`${id}-camount`} inputMode="decimal" value={contract.amount} onChange={(e) => setContract({ ...contract, amount: e.target.value })} />
                      <Label htmlFor={`${id}-ccur`} className="sr-only">
                        Devise
                      </Label>
                      <Select id={`${id}-ccur`} className="w-24" value={contract.currency} onChange={(e) => setContract({ ...contract, currency: e.target.value })}>
                        <option value="USD">USD</option>
                        <option value="CDF">CDF</option>
                      </Select>
                    </div>
                  </div>
                </div>
                <SubmitRow busy={sign.busy} disabled={!contract.title.trim()}>
                  Déclarer
                </SubmitRow>
              </form>
            </Details>
          )}
        </div>

        <div className="min-w-0 space-y-2">
          <h3 className="text-sm font-semibold text-foreground">Emplois déclarés</h3>
          {pme.jobs.length ? (
            <ul className="space-y-1 text-sm">
              {pme.jobs.map((j) => (
                <li key={j.year}>
                  <strong>{j.year}</strong> : {j.jobsCount} emploi(s){j.note ? ` · ${j.note}` : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Aucune déclaration.</p>
          )}
          {pme.viewer.canManage && (
            <ModalSection summary="Déclarer les emplois" title="Emplois déclarés">
            <form
              className="grid grid-cols-2 gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                await declare.run(() => apiClient.put<PmeDetail>(`/suivi-pme/pme/${pme.id}/emplois`, jobs), "Emplois déclarés");
              }}
            >
              <div className="min-w-0">
                <Label htmlFor={`${id}-jyear`}>Année</Label>
                <Input id={`${id}-jyear`} type="number" min={2000} max={2100} value={jobs.year} onChange={(e) => setJobs({ ...jobs, year: Number(e.target.value) })} />
              </div>
              <div className="min-w-0">
                <Label htmlFor={`${id}-jcount`}>Emplois</Label>
                <Input id={`${id}-jcount`} type="number" min={0} value={jobs.jobsCount} onChange={(e) => setJobs({ ...jobs, jobsCount: Number(e.target.value) })} />
              </div>
              <div className="col-span-2">
                <SubmitRow busy={declare.busy}>Déclarer</SubmitRow>
              </div>
            </form>
            </ModalSection>
          )}
        </div>
      </div>
    </Section>
  );
}

// --- Documents et historique ------------------------------------------------------------------------------------

function DocumentsSection({ pme }: { pme: PmeDetail }) {
  return (
    <Section id="pme-documents" title="Documents" description="Pièces déposées par la MPME dans son espace et documents officiels délivrés.">
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="mb-2 text-sm font-semibold text-foreground">Pièces de la MPME</h3>
          {pme.documents.pmePieces.length ? (
            <ul className="space-y-2 text-sm">
              {pme.documents.pmePieces.map((p) => (
                <li key={p.code} className="min-w-0">
                  <p className="font-medium">{p.label}</p>
                  <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <FileLink file={p.file} /> {formatDate(p.submittedAt)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Aucune pièce déposée.</p>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="mb-2 text-sm font-semibold text-foreground">Documents officiels</h3>
          {pme.documents.official.length ? (
            <ul className="space-y-2 text-sm">
              {pme.documents.official.map((d) => (
                <li key={d.id} className="min-w-0">
                  <p className="font-medium">{d.label}</p>
                  <p className="text-xs text-muted-foreground">
                    N° {d.number} · {formatDate(d.issuedAt)}
                    {d.validUntil ? ` · échéance ${formatDate(d.validUntil)}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Aucun document officiel.</p>
          )}
        </div>
      </div>
    </Section>
  );
}

function HistorySection({ pme }: { pme: PmeDetail }) {
  return (
    <Section id="pme-history" title="Historique" description="Chaque action est horodatée et inscrite au journal d'audit.">
      {pme.events.length ? (
        <ol className="space-y-2 text-sm">
          {pme.events.map((e) => (
            <li key={e.id} className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
              <time dateTime={e.createdAt} className="shrink-0 text-xs tabular-nums text-muted-foreground sm:w-40">
                {new Date(e.createdAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
              </time>
              <span className="min-w-0">
                {e.summary}
                {e.actor && <span className="text-muted-foreground"> · {e.actor}</span>}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">Aucune action enregistrée.</p>
      )}
    </Section>
  );
}

/** Fiche d'une MPME suivie : parcours, diagnostics, mise à niveau, formations, attestation, marchés, documents. */
export function PmeFile({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const key = ["suivi-pme", "pme-detail", id];
  const query = useQuery({ queryKey: key, queryFn: async () => (await apiClient.get<PmeDetail>(`/suivi-pme/pme/${id}`)).data! });
  const onChange: OnChange = (detail) => {
    queryClient.setQueryData(key, detail);
    void queryClient.invalidateQueries({ queryKey: ["suivi-pme", "indicateurs"] });
  };
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["suivi-pme"] });

  if (query.isLoading) return <Skeleton className="h-96" />;
  // Une panne se réessaie ; seul un refus de l'API veut dire « introuvable ».
  if (query.isError && !query.data && !isRefusal(query.error)) return <LoadError error={query.error} onRetry={() => void query.refetch()} />;
  if (query.isError || !query.data) {
    return <EmptyState title="MPME introuvable" description="Cette fiche n'existe pas ou n'est pas accessible." action={<Link href="/suivi-pme/pme" className="text-primary-700 underline">Retour à la liste</Link>} />;
  }
  const pme = query.data;
  return (
    <div className="min-w-0 space-y-6">
      <div className="space-y-3">
        <Link href="/suivi-pme/pme" className="focus-ring inline-flex items-center gap-1 rounded text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> MPME suivies
        </Link>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold text-foreground">{pme.entity.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {[pme.entity.sector, pme.entity.territory, pme.entity.rccm ? `RCCM ${pme.entity.rccm}` : null].filter(Boolean).join(" · ") || "-"}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <ClassBadge value={pme.classification} />
              {pme.score && <span className="text-sm tabular-nums text-muted-foreground">{pme.score}/100</span>}
              <Badge tone="primary">Étape atteinte : {pme.step.label}</Badge>
              {pme.nextStep && <Badge tone="muted">Prochaine : {pme.nextStep.label}</Badge>}
            </div>
          </div>
          {pme.manager && (
            <Card className="min-w-0 lg:max-w-xs">
              <CardContent className="space-y-1 p-4 text-sm">
                <p className="font-medium text-foreground">{pme.manager.fullName}</p>
                <p className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <a href={`mailto:${pme.manager.email}`} className="min-w-0 truncate hover:underline">
                    {pme.manager.email}
                  </a>
                </p>
                {pme.manager.phone && (
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <Phone className="h-3.5 w-3.5" aria-hidden /> {pme.manager.phone}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">Dirigeant : données personnelles, usage limité au suivi.</p>
              </CardContent>
            </Card>
          )}
        </div>
        {pme.alerts.length > 0 && (
          <div role="status" className="space-y-1 rounded-xl bg-warning/10 p-3 text-sm">
            <AlertBadges alerts={pme.alerts} />
            <ul className="list-inside list-disc text-foreground">
              {pme.alerts.map((a) => (
                <li key={a.kind}>{a.message}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <StepsSection pme={pme} onChange={onChange} />
      <DiagnosticsSection pme={pme} />
      <PlanSection key={`plan-${pme.plan?.id ?? "none"}`} pme={pme} onChange={onChange} />
      <TrainingsSection pme={pme} onChange={onChange} />
      <AttestationSection pme={pme} onChange={onChange} onDossier={refresh} />
      <MarketSection pme={pme} onChange={onChange} />
      <DocumentsSection pme={pme} />
      <HistorySection pme={pme} />
    </div>
  );
}
