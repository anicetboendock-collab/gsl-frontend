"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { CheckCircle2, Circle, ClipboardCheck, Download, FileSignature, Lock, ShieldAlert } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { ACCESS_LABELS, downloadFile, formatDateTime, type MemberDossier, type MemberSession } from "@/lib/juries";
import {
  canSignMinutes,
  declaredConflicts,
  hasErrors,
  scoresSummary,
  validateAttestation,
  validateConflictNatures,
  validateScores,
  type FieldErrors,
} from "@/lib/juries-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, HelpText, Input, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";
import { ConfirmModal, Field, FormError } from "@/components/admin-programme/kit";
import { HashText } from "@/components/juries/shared";

type OnChange = (s: MemberSession) => void;

function Step({ done, title, children }: { done: boolean; title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      {done ? (
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
      ) : (
        <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {title} <span className="sr-only">{done ? "(fait)" : "(à faire)"}</span>
        </p>
        {children}
      </div>
    </li>
  );
}

/** Case à cocher avec message d'erreur relié (engagements, attestations). */
function Check({ id, checked, onChange, error, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="flex items-start gap-2 text-sm">
        <input id={id} type="checkbox" className="mt-0.5 h-4 w-4" checked={checked} aria-invalid={Boolean(error)} onChange={(e) => onChange(e.target.checked)} />
        <span>{children}</span>
      </label>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

/** Appel POST d'un membre : renvoie la session mise à jour, garde le message d'erreur pour la modale. */
function useMemberCall(onChange: OnChange) {
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function call(key: string, path: string, body: unknown, success: string, failure = "Action impossible") {
    setBusy(key);
    setError(null);
    try {
      const res = await apiClient.post<MemberSession>(path, body);
      if (res.data) onChange(res.data);
      push({ variant: "success", title: success });
      return true;
    } catch (e) {
      setError(errorMessage(e));
      push({ variant: "error", title: failure, description: errorMessage(e) });
      return false;
    } finally {
      setBusy(null);
    }
  }
  return { busy, error, call, clearError: () => setError(null) };
}

type Dialog = "ack" | "conf" | "coi" | null;

/** Préalables du membre, dans l'ordre : accusé de réception, confidentialité, conflits d'intérêts. */
export function MemberSteps({ session, onChange }: { session: MemberSession; onChange: OnChange }) {
  const id = useId();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [accept, setAccept] = useState(false);
  const [attest, setAttest] = useState(false);
  const [conflicts, setConflicts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, call, clearError } = useMemberCall(onChange);
  const me = session.me;
  const acknowledged = Boolean(me.convocation?.acknowledgedAt);
  const confidential = Boolean(me.confidentialityAt);
  const declarable = ["CONVOQUEE", "EN_EVALUATION"].includes(session.status);
  const base = `/jurys/sessions/${session.id}`;
  const uncovered = session.dossiers.filter((d) => me.coi.uncoveredDossierIds.includes(d.id));

  useEffect(() => {
    if (dialog) {
      setAccept(false);
      setAttest(false);
      setConflicts({});
      setErrors({});
      clearError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  const close = () => setDialog(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Avant d&apos;accéder aux dossiers</CardTitle>
        <CardDescription>Ces trois étapes sont obligatoires et horodatées.</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="space-y-6">
          <Step done={acknowledged} title="1. Accuser réception de la convocation">
            {me.convocation && (
              <p className="text-sm text-muted-foreground">
                Convocation n° {me.convocation.number} du {formatDateTime(me.convocation.sentAt)}
                {acknowledged && `, accusée le ${formatDateTime(me.convocation.acknowledgedAt)}`}.
              </p>
            )}
            {!acknowledged && (
              <Button className="mt-2" size="sm" onClick={() => setDialog("ack")}>
                J&apos;accuse réception
              </Button>
            )}
          </Step>
          <Step done={confidential} title="2. Signer l'engagement de confidentialité">
            <blockquote className="mt-1 rounded-lg bg-surface-muted p-3 text-sm">
              {session.confidentialityText}
              <span className="mt-1 block text-xs text-muted-foreground">Version {session.confidentialityVersion}</span>
            </blockquote>
            {confidential ? (
              <p className="mt-1 text-sm text-muted-foreground">Signé le {formatDateTime(me.confidentialityAt)}.</p>
            ) : acknowledged ? (
              <Button className="mt-2" size="sm" onClick={() => setDialog("conf")}>
                Signer l&apos;engagement
              </Button>
            ) : (
              <HelpText>Accusez d&apos;abord réception de la convocation.</HelpText>
            )}
          </Step>
          <Step done={me.coi.complete} title="3. Déclarer mes éventuels conflits d'intérêts">
            {me.coi.declaredAt && <p className="text-sm text-muted-foreground">Dernière déclaration le {formatDateTime(me.coi.declaredAt)}.</p>}
            {confidential && declarable && !me.coi.complete && (
              <Button className="mt-2" size="sm" onClick={() => setDialog("coi")}>
                Déclarer mes conflits d&apos;intérêts
              </Button>
            )}
            {!confidential && !me.coi.complete && <HelpText>Signez d&apos;abord l&apos;engagement de confidentialité.</HelpText>}
          </Step>
        </ol>
      </CardContent>

      <ConfirmModal
        open={dialog === "ack"}
        onClose={close}
        title="Accuser réception de la convocation"
        description="Votre accusé de réception est horodaté et visible du responsable des jurys."
        confirmLabel="Confirmer l'accusé de réception"
        onConfirm={async () => {
          if (await call("ack", `${base}/accuse-reception`, undefined, "Accusé de réception enregistré")) close();
        }}
      />

      <MultiStepModal
        open={dialog === "conf"}
        onClose={close}
        title="Engagement de confidentialité"
        description={`Version ${session.confidentialityVersion}. La signature est horodatée et ne peut pas être retirée.`}
        submitLabel="Confirmer la signature"
        submitting={busy === "conf"}
        onSubmit={async () => {
          if (await call("conf", `${base}/confidentialite`, { textHash: session.confidentialityHash }, "Engagement signé")) close();
        }}
        steps={[
          {
            id: "engagement",
            label: "Engagement",
            validate: () => {
              const msg = validateAttestation(accept, "la case de lecture de l'engagement");
              setErrors(msg ? { accept: msg } : {});
              return !msg;
            },
            content: (
              <div className="space-y-4">
                <blockquote className="rounded-lg bg-surface-muted p-3 text-sm">{session.confidentialityText}</blockquote>
                <Check id={`${id}-accept`} checked={accept} onChange={setAccept} error={errors.accept}>
                  J&apos;ai lu cet engagement et je m&apos;y conforme.
                </Check>
                <FormError message={error} />
              </div>
            ),
          },
        ]}
      />

      <MultiStepModal
        open={dialog === "coi"}
        onClose={close}
        title="Conflits d'intérêts"
        description="Un conflit déclaré vous retire automatiquement de l'évaluation du dossier concerné et ne peut pas être retiré."
        size="lg"
        submitLabel="Enregistrer ma déclaration"
        submitting={busy === "coi"}
        onSubmit={async () => {
          const body = { conflicts: declaredConflicts(conflicts), attestation: attest };
          if (await call("coi", `${base}/conflits`, body, "Déclaration enregistrée")) close();
        }}
        steps={[
          {
            id: "conflicts",
            label: "Dossiers concernés",
            validate: () => {
              const e = validateConflictNatures(conflicts);
              setErrors(e);
              return !hasErrors(e);
            },
            content: (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Indiquez la nature du conflit pour chaque dossier concerné ; laissez vide si vous n&apos;avez aucun lien.
                </p>
                {uncovered.length === 0 && <p className="text-sm text-muted-foreground">Aucun dossier à déclarer pour le moment.</p>}
                {uncovered.map((d) => (
                  <Field key={d.id} id={`${id}-${d.id}`} label={`${d.title} · ${d.candidateName}`} error={errors[d.id]}>
                    <Input
                      id={`${id}-${d.id}`}
                      value={conflicts[d.id] ?? ""}
                      placeholder="Nature du conflit (facultatif)"
                      aria-invalid={Boolean(errors[d.id])}
                      onChange={(e) => setConflicts({ ...conflicts, [d.id]: e.target.value })}
                    />
                  </Field>
                ))}
              </div>
            ),
          },
          {
            id: "attestation",
            label: "Attestation",
            validate: () => {
              const msg = validateAttestation(attest);
              setErrors(msg ? { attest: msg } : {});
              return !msg;
            },
            content: (
              <div className="space-y-4">
                <p className="rounded-lg bg-surface-muted p-3 text-sm">
                  {declaredConflicts(conflicts).length === 0
                    ? "Vous déclarez n'avoir aucun conflit d'intérêts avec les dossiers de cette session."
                    : `Vous déclarez ${declaredConflicts(conflicts).length} conflit(s) : vous serez retiré(e) de l'évaluation de ces dossiers.`}
                </p>
                <Check id={`${id}-attest`} checked={attest} onChange={setAttest} error={errors.attest}>
                  J&apos;atteste sur l&apos;honneur l&apos;exactitude de cette déclaration.
                </Check>
                <FormError message={error} />
              </div>
            ),
          },
        ]}
      />
    </Card>
  );
}

export function MemberDossiers({ session }: { session: MemberSession }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Dossiers de la session</CardTitle>
        <CardDescription>
          {session.dossiers.length === 0
            ? `${session.dossiersCount} dossier(s) : la liste s'affiche une fois l'engagement de confidentialité signé.`
            : "Ouvrez un dossier pour le consulter et le noter sur la grille de la session."}
        </CardDescription>
      </CardHeader>
      {session.dossiers.length > 0 && (
        <CardContent>
          <ul className="divide-y divide-border" data-testid="member-dossiers">
            {session.dossiers.map((d) => (
              <li key={d.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  {d.access === "OK" ? (
                    <Link href={`/espace-jury/dossiers/${d.id}`} className="font-medium [overflow-wrap:anywhere] hover:text-primary-700 hover:underline">
                      {d.title}
                    </Link>
                  ) : (
                    <p className="font-medium [overflow-wrap:anywhere]">{d.title}</p>
                  )}
                  <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{d.candidateName}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {d.access !== "OK" && (
                    <Badge tone={d.access === "RECUSED" ? "warning" : "muted"}>
                      <Lock className="h-3 w-3" aria-hidden /> {ACCESS_LABELS[d.access]}
                    </Badge>
                  )}
                  {d.myEvaluation && <Badge tone="success">Noté : {d.myEvaluation.total}/20</Badge>}
                  {d.decided && <Badge tone="primary">Délibéré</Badge>}
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}

export function MemberMinutes({ session, onChange }: { session: MemberSession; onChange: OnChange }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, call, clearError } = useMemberCall(onChange);
  const minutes = session.minutes;

  useEffect(() => {
    if (open) {
      setConfirm(false);
      setErrors({});
      clearError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!minutes) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Procès-verbal {minutes.number}</CardTitle>
        <CardDescription>Préparé le {formatDateTime(minutes.createdAt)}. Relisez-le avant de le signer électroniquement.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="space-y-3 text-sm">
          {minutes.content.dossiers.map((d) => (
            <li key={d.dossierId} className="rounded-lg border border-border p-3">
              <p className="font-medium [overflow-wrap:anywhere]">{d.titre}</p>
              <p className="text-muted-foreground">
                Moyenne {d.moyenne ? `${d.moyenne}/20` : "-"} · Décision : <strong className="text-foreground">{d.decisionLibelle}</strong>
              </p>
              <p className="[overflow-wrap:anywhere]">{d.motivation}</p>
              {d.retraits.length > 0 && <p className="text-xs text-warning">Retiré(s) : {d.retraits.join(", ")}</p>}
            </li>
          ))}
        </ul>
        <div>
          <p className="text-xs text-muted-foreground">Empreinte SHA-256 du procès-verbal :</p>
          <HashText value={minutes.contentHash} />
        </div>
        <p className="text-sm text-muted-foreground">
          Signatures : {minutes.signatures.length ? minutes.signatures.map((s) => `${s.signerName} (${formatDateTime(s.signedAt)})`).join(", ") : "aucune"}.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void downloadFile(`/jurys/sessions/${session.id}/pv/fichier`, `${minutes.number}.pdf`)}>
            <Download className="h-4 w-4" aria-hidden /> PDF
          </Button>
        </div>
        {minutes.mySignatureAt ? (
          <p className="text-sm text-success">Vous avez signé le {formatDateTime(minutes.mySignatureAt)}.</p>
        ) : minutes.isPreparer ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <ShieldAlert className="h-4 w-4" aria-hidden /> Vous avez préparé ce procès-verbal : vous ne pouvez pas le signer.
          </p>
        ) : (
          canSignMinutes(minutes) && (
            <Button onClick={() => setOpen(true)}>
              <FileSignature className="h-4 w-4" aria-hidden /> Signer le procès-verbal
            </Button>
          )
        )}
      </CardContent>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title={`Signer le procès-verbal ${minutes.number}`}
        description="Action irréversible : votre signature électronique est horodatée et liée à l'empreinte ci-dessous."
        submitLabel="Confirmer la signature"
        submitting={busy === "pv"}
        onSubmit={async () => {
          if (await call("pv", `/jurys/sessions/${session.id}/pv/signature`, { contentHash: minutes.contentHash }, "Procès-verbal signé", "Signature impossible")) {
            setOpen(false);
          }
        }}
        steps={[
          {
            id: "signature",
            label: "Signature",
            validate: () => {
              const msg = validateAttestation(confirm, "la case de confirmation de relecture");
              setErrors(msg ? { confirm: msg } : {});
              return !msg;
            },
            content: (
              <div className="space-y-4">
                <HashText value={minutes.contentHash} />
                <Check id={`${id}-confirm`} checked={confirm} onChange={setConfirm} error={errors.confirm}>
                  Je confirme avoir relu ce procès-verbal et le signe électroniquement.
                </Check>
                <FormError message={error} />
              </div>
            ),
          },
        ]}
      />
    </Card>
  );
}

/** Grille d'évaluation en ligne : une note par critère, définitive une fois envoyée. */
export function ScoringForm({ dossier, onScored }: { dossier: MemberDossier; onScored: (d: MemberDossier) => void }) {
  const id = useId();
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const criteria = dossier.grid.criteria;
  const summary = scoresSummary(criteria, values);

  useEffect(() => {
    if (open) {
      setValues({});
      setComment("");
      setErrors({});
      setError(null);
    }
  }, [open]);

  if (dossier.myEvaluation) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Ma note : {dossier.myEvaluation.total}/20</CardTitle>
          <CardDescription>Envoyée le {formatDateTime(dossier.myEvaluation.createdAt)} (définitive).</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1 text-sm">
            {criteria.map((c) => (
              <li key={c.code} className="flex justify-between gap-2">
                <span className="min-w-0 [overflow-wrap:anywhere]">{c.label}</span>
                <span className="tabular-nums">
                  {dossier.myEvaluation?.scores.find((s) => s.criterion === c.code)?.value ?? "-"}/{c.max}
                </span>
              </li>
            ))}
          </ul>
          {dossier.myEvaluation.comment && <p className="mt-3 text-sm text-muted-foreground">{dossier.myEvaluation.comment}</p>}
        </CardContent>
      </Card>
    );
  }
  if (!dossier.canScore) {
    return <p className="text-sm text-muted-foreground">La notation n&apos;est pas ouverte pour ce dossier (ou votre voix est consultative).</p>;
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const scores = criteria.map((c) => ({ criterion: c.code, value: Number(values[c.code]) }));
      const res = await apiClient.post<MemberDossier>(`/jurys/dossiers/${dossier.id}/notes`, { scores, comment });
      if (res.data) onScored(res.data);
      push({ variant: "success", title: "Notes enregistrées" });
      setOpen(false);
    } catch (e) {
      setError(errorMessage(e));
      push({ variant: "error", title: "Notes refusées", description: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-testid="scoring-form">
      <CardHeader>
        <CardTitle>Grille d&apos;évaluation (version {dossier.grid.version})</CardTitle>
        <CardDescription>Vos notes sont définitives une fois envoyées ; les autres membres ne les voient pas.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="space-y-1 text-sm text-muted-foreground">
          {criteria.map((c) => (
            <li key={c.code} className="[overflow-wrap:anywhere]">
              {c.label} (sur {c.max})
            </li>
          ))}
        </ul>
        <Button onClick={() => setOpen(true)}>
          <ClipboardCheck className="h-4 w-4" aria-hidden /> Noter ce dossier
        </Button>
      </CardContent>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title={`Noter : ${dossier.title}`}
        description="Action irréversible : une fois envoyées, vos notes sont définitives et ne sont visibles que du responsable des jurys."
        size="lg"
        submitLabel="Envoyer mes notes"
        submitting={busy}
        onSubmit={submit}
        steps={[
          {
            id: "scores",
            label: "Notes",
            validate: () => {
              const e = validateScores(criteria, values);
              setErrors(e);
              return !hasErrors(e);
            },
            content: (
              <div className="space-y-4">
                {criteria.map((c) => (
                  <Field key={c.code} id={`${id}-${c.code}`} label={`${c.label} (sur ${c.max})`} error={errors[c.code]}>
                    <Input
                      id={`${id}-${c.code}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={c.max}
                      className="w-full sm:w-28"
                      aria-invalid={Boolean(errors[c.code])}
                      value={values[c.code] ?? ""}
                      onChange={(e) => setValues({ ...values, [c.code]: e.target.value })}
                    />
                  </Field>
                ))}
              </div>
            ),
          },
          {
            id: "comment",
            label: "Commentaire et envoi",
            content: (
              <div className="space-y-4">
                <p className="rounded-lg bg-surface-muted p-3 text-sm">
                  Total des notes saisies : <strong>{summary.total}</strong> sur {summary.max}. La moyenne sur 20 est calculée par la plateforme.
                </p>
                <Field id={`${id}-comment`} label="Commentaire (facultatif)" help="Visible du responsable des jurys uniquement.">
                  <Textarea id={`${id}-comment`} rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
                </Field>
                <FormError message={error} />
              </div>
            ),
          },
        ]}
      />
    </Card>
  );
}
