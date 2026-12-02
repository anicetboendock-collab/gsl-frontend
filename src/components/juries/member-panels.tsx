"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { CheckCircle2, Circle, Download, FileSignature, Lock, ShieldAlert } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { ACCESS_LABELS, downloadFile, formatDateTime, type MemberDossier, type MemberSession } from "@/lib/juries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { HashText } from "@/components/juries/shared";

type OnChange = (s: MemberSession) => void;

function Step({ done, title, children }: { done: boolean; title: string; children?: React.ReactNode }) {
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

/** Préalables du membre, dans l'ordre : accusé de réception, confidentialité, conflits d'intérêts. */
export function MemberSteps({ session, onChange }: { session: MemberSession; onChange: OnChange }) {
  const id = useId();
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [accept, setAccept] = useState(false);
  const [attest, setAttest] = useState(false);
  const [conflicts, setConflicts] = useState<Record<string, string>>({});
  const [coiOpen, setCoiOpen] = useState(false);
  const me = session.me;
  const acknowledged = Boolean(me.convocation?.acknowledgedAt);
  const confidential = Boolean(me.confidentialityAt);
  const declarable = ["CONVOQUEE", "EN_EVALUATION"].includes(session.status);
  const base = `/jurys/sessions/${session.id}`;

  async function call(key: string, path: string, body: unknown, success: string) {
    setBusy(key);
    try {
      const res = await apiClient.post<MemberSession>(path, body);
      if (res.data) onChange(res.data);
      push({ variant: "success", title: success });
    } catch (error) {
      push({ variant: "error", title: "Action impossible", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  async function declare(e: FormEvent) {
    e.preventDefault();
    const rows = Object.entries(conflicts)
      .filter(([, nature]) => nature.trim())
      .map(([dossierId, nature]) => ({ dossierId, nature }));
    await call("coi", `${base}/conflits`, { conflicts: rows, attestation: attest }, "Déclaration enregistrée");
    setAttest(false);
    setCoiOpen(false);
  }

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
              <Button className="mt-2" size="sm" loading={busy === "ack"} onClick={() => void call("ack", `${base}/accuse-reception`, undefined, "Accusé de réception enregistré")}>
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
            ) : (
              acknowledged && (
                <div className="mt-2 space-y-2">
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-0.5 h-4 w-4" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
                    J&apos;ai lu cet engagement et je m&apos;y conforme.
                  </label>
                  <Button
                    size="sm"
                    disabled={!accept}
                    loading={busy === "conf"}
                    onClick={() => void call("conf", `${base}/confidentialite`, { textHash: session.confidentialityHash }, "Engagement signé")}
                  >
                    Signer l&apos;engagement
                  </Button>
                </div>
              )
            )}
          </Step>
          <Step done={me.coi.complete} title="3. Déclarer mes éventuels conflits d'intérêts">
            {me.coi.declaredAt && <p className="text-sm text-muted-foreground">Dernière déclaration le {formatDateTime(me.coi.declaredAt)}.</p>}
            {confidential && declarable && !me.coi.complete && (
              <>
                <Button type="button" size="sm" className="mt-2" onClick={() => setCoiOpen(true)}>
                  Déclarer mes conflits d&apos;intérêts
                </Button>
                <Modal
                  open={coiOpen}
                  onClose={() => setCoiOpen(false)}
                  title="Déclaration de conflits d'intérêts"
                  description="Indiquez la nature du conflit pour chaque dossier concerné ; laissez vide si vous n'avez aucun lien."
                  size="lg"
                  locked={busy === "coi"}
                  footer={
                    <>
                      <Button type="button" variant="outline" onClick={() => setCoiOpen(false)} disabled={busy === "coi"}>
                        Annuler
                      </Button>
                      <Button type="submit" form="member-coi-form" disabled={!attest} loading={busy === "coi"}>
                        Enregistrer ma déclaration
                      </Button>
                    </>
                  }
                >
                  <form id="member-coi-form" onSubmit={declare} className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      Un conflit déclaré vous retire automatiquement de l&apos;évaluation de ce dossier et ne peut pas être retiré.
                    </p>
                    {session.dossiers
                      .filter((d) => me.coi.uncoveredDossierIds.includes(d.id))
                      .map((d) => (
                        <div key={d.id} className="min-w-0">
                          <Label htmlFor={`${id}-${d.id}`}>
                            {d.title} · {d.candidateName}
                          </Label>
                          <Input
                            id={`${id}-${d.id}`}
                            value={conflicts[d.id] ?? ""}
                            placeholder="Nature du conflit (facultatif)"
                            onChange={(e) => setConflicts({ ...conflicts, [d.id]: e.target.value })}
                          />
                        </div>
                      ))}
                    <label className="flex items-start gap-2 text-sm">
                      <input type="checkbox" className="mt-0.5 h-4 w-4" checked={attest} onChange={(e) => setAttest(e.target.checked)} />
                      J&apos;atteste sur l&apos;honneur l&apos;exactitude de cette déclaration.
                    </label>
                  </form>
                </Modal>
              </>
            )}
          </Step>
        </ol>
      </CardContent>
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
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const minutes = session.minutes;
  if (!minutes) return null;

  async function sign() {
    if (!minutes) return;
    setBusy(true);
    try {
      const res = await apiClient.post<MemberSession>(`/jurys/sessions/${session.id}/pv/signature`, { contentHash: minutes.contentHash });
      if (res.data) onChange(res.data);
      push({ variant: "success", title: "Procès-verbal signé" });
    } catch (error) {
      push({ variant: "error", title: "Signature impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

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
          minutes.canSign && (
            <div className="space-y-2">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
                Je confirme avoir relu ce procès-verbal et le signe électroniquement.
              </label>
              <Button onClick={() => void sign()} disabled={!confirm} loading={busy}>
                <FileSignature className="h-4 w-4" aria-hidden /> Signer le procès-verbal
              </Button>
            </div>
          )
        )}
      </CardContent>
    </Card>
  );
}

/** Grille d'évaluation en ligne : une note par critère, définitive une fois envoyée. */
export function ScoringForm({ dossier, onScored }: { dossier: MemberDossier; onScored: (d: MemberDossier) => void }) {
  const id = useId();
  const { push } = useToast();
  const [values, setValues] = useState<Record<string, string>>({});
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [scoringOpen, setScoringOpen] = useState(false);
  const criteria = dossier.grid.criteria;
  const complete = criteria.every((c) => values[c.code] !== undefined && values[c.code] !== "");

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

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const scores = criteria.map((c) => ({ criterion: c.code, value: Number(values[c.code]) }));
      const res = await apiClient.post<MemberDossier>(`/jurys/dossiers/${dossier.id}/notes`, { scores, comment });
      if (res.data) onScored(res.data);
      push({ variant: "success", title: "Notes enregistrées" });
      setScoringOpen(false);
    } catch (error) {
      push({ variant: "error", title: "Notes refusées", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Grille d&apos;évaluation (version {dossier.grid.version})</CardTitle>
          <CardDescription>Vos notes sont définitives une fois envoyées ; les autres membres ne les voient pas.</CardDescription>
        </div>
        <Button type="button" onClick={() => setScoringOpen(true)}>
          Noter le dossier
        </Button>
      </CardHeader>

      <Modal
        open={scoringOpen}
        onClose={() => setScoringOpen(false)}
        title={`Grille d'évaluation (version ${dossier.grid.version})`}
        description="Vos notes sont définitives une fois envoyées ; les autres membres ne les voient pas."
        size="lg"
        locked={busy}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setScoringOpen(false)} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" form="member-scoring-form" disabled={!complete} loading={busy}>
              Envoyer mes notes
            </Button>
          </>
        }
      >
        <form id="member-scoring-form" onSubmit={submit} className="space-y-4" data-testid="scoring-form">
          {criteria.map((c) => (
            <div key={c.code} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <Label htmlFor={`${id}-${c.code}`} className="min-w-0 [overflow-wrap:anywhere]">
                {c.label} (sur {c.max})
              </Label>
              <Input
                id={`${id}-${c.code}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={c.max}
                required
                className="w-full sm:w-28"
                value={values[c.code] ?? ""}
                onChange={(e) => setValues({ ...values, [c.code]: e.target.value })}
              />
            </div>
          ))}
          <div>
            <Label htmlFor={`${id}-comment`}>Commentaire (facultatif)</Label>
            <Textarea id={`${id}-comment`} rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
            <HelpText>Visible du responsable des jurys uniquement.</HelpText>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
