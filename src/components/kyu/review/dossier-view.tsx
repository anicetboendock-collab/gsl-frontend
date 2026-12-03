"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Clock, Flag, Hand, Lock, ShieldAlert, Unlock, UserX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input, Select, Textarea, Label } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { DOSSIER_STATUS_LABELS, formatDate, formatDateTime, PIECE_LABELS, PROPOSAL_LABELS, REJECT_REASONS } from "@/lib/kyu/labels";
import type { GridPoint, GridVerdict, KyuAgent, KyuAlert, KyuGridRow, KyuReviewerDossier, KyuReviewerPiece, PieceKind } from "@/lib/kyu/types";
import { KyuConfirmModal } from "@/components/kyu/confirm-modal";
import { KyuReasonModal } from "@/components/kyu/reason-modal";
import { FormModal } from "@/components/admin/motif-modal";
import {
  MIN_DECISION_REASON,
  MIN_GRID_COMMENT,
  gridCommentMissing,
  isFraudReason,
  validateComplementRequest,
  validateRejectProposal,
  validateRevocation,
  validateUniversitySource,
} from "@/lib/kyu/forms";
import { GATE_CODES, useAgent } from "@/components/kyu/review/agent-gate";
import { ProtectedImage, ProtectedVideo } from "@/components/kyu/review/protected-media";
import { ReadRow } from "@/components/kyu/journey/common";
import { AnnexError } from "@/components/admin-programme/kit";

/**
 * Ecran de verification (spec §8) : alertes en tete avec leur explication
 * (KYU-AUT-01), chaque champ saisi a cote de l'image de la piece avec zoom
 * (REV-04), video + geste demande + photo de la piece cote a cote (REV-05),
 * grille G1-G8 (REV-06), decisions (tableau §8) et actions du superviseur.
 */

const KEY = (id: string) => ["kyu", "review", "dossier", id];

function useAct(id: string) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { recheck } = useAgent();
  return async (fn: () => Promise<unknown>, success?: string): Promise<boolean> => {
    try {
      await fn();
      if (success) push({ title: success, variant: "success" });
      await queryClient.invalidateQueries({ queryKey: KEY(id) });
      return true;
    } catch (e) {
      if (e instanceof ApiClientError && GATE_CODES.has(e.code)) recheck();
      const details = e instanceof ApiClientError && e.details ? Object.values(e.details).flat().join(", ") : "";
      push({ title: "Action refusée", description: `${errorMessage(e)}${details ? ` (${details})` : ""}`, variant: "error" });
      return false;
    }
  };
}

function Countdown({ until }: { until: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  if (!until) return <span>-</span>;
  const left = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  return (
    <span className={cn("font-mono", left < 300 && "text-danger")} data-testid="lock-countdown">
      {String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}
    </span>
  );
}

function Section({ title, point, children, grid }: { title: string; point?: GridPoint; children: ReactNode; grid?: ReactNode }) {
  return (
    <Card data-testid={point ? `section-${point}` : undefined}>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          {point && <span className="mr-2 rounded bg-primary-50 px-1.5 py-0.5 font-mono text-xs text-primary-700">{point}</span>}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {children}
        {grid}
      </CardContent>
    </Card>
  );
}

function SideBySide({ fields, media }: { fields: ReactNode; media: ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <dl className="min-w-0 divide-y divide-border">{fields}</dl>
      <div className="min-w-0 space-y-3">{media}</div>
    </div>
  );
}

function both(raw: string, norm: string) {
  return norm && norm !== raw ? (
    <>
      {raw} <span className="text-xs text-muted-foreground">({norm})</span>
    </>
  ) : (
    raw
  );
}

function PieceMedia({ d, piece }: { d: KyuReviewerDossier; piece: KyuReviewerPiece | undefined }) {
  if (!piece) return <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">Pièce absente.</p>;
  if (piece.purged) return <p className="text-sm text-muted-foreground">Pièce supprimée (durée de conservation écoulée).</p>;
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">
        {piece.label}
        {piece.academicYear ? ` · ${piece.academicYear}` : ""}
        {piece.width ? ` · ${piece.width}×${piece.height} px` : ""}
      </p>
      <ProtectedImage dossierId={d.id} pieceId={piece.id} alt={piece.label} isPdf={piece.mimeType === "application/pdf"} />
      <PieceTechnical piece={piece} />
    </div>
  );
}

/** Metadonnees techniques et indices de retouche (KYU-CAP-09). */
function PieceTechnical({ piece }: { piece: KyuReviewerPiece }) {
  const meta = Object.entries(piece.metadata ?? {}).filter(([, v]) => v !== null && v !== "" && typeof v !== "object");
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer">
        Métadonnées{piece.retouchFlags?.length ? ` · ${piece.retouchFlags.length} indice(s)` : ""} · analyse : {piece.scanStatus}
      </summary>
      {!!piece.retouchFlags?.length && (
        <ul className="mt-1 list-disc pl-4 text-warning">
          {piece.retouchFlags.map((f) => (
            <li key={f.code}>{f.message}</li>
          ))}
        </ul>
      )}
      <ul className="mt-1 space-y-0.5 break-all">
        {meta.map(([k, v]) => (
          <li key={k}>
            {k} : {String(v)}
          </li>
        ))}
        <li>SHA-256 : {piece.sha256Received}</li>
      </ul>
    </details>
  );
}

function GridEditor({ d, row, canAct }: { d: KyuReviewerDossier; row: KyuGridRow; canAct: boolean }) {
  const act = useAct(d.id);
  const [open, setOpen] = useState(false);
  const [verdict, setVerdict] = useState<GridVerdict | null>(row.verdict);
  const [comment, setComment] = useState(row.comment);
  const needsComment = gridCommentMissing(verdict, comment);
  const dirty = verdict !== row.verdict || comment !== row.comment;

  function openModal() {
    setVerdict(row.verdict);
    setComment(row.comment);
    setOpen(true);
  }

  return (
    <div className="rounded-xl border border-border bg-surface-muted/40 p-3" data-testid={`grid-${row.point}`} data-verdict={row.verdict ?? ""}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">
          Grille {row.point} : {row.label}
        </p>
        <Badge tone={row.verdict === "CONFORME" ? "success" : row.verdict === "NON_CONFORME" ? "danger" : "muted"}>
          {row.verdict === "CONFORME" ? "Conforme" : row.verdict === "NON_CONFORME" ? "Non conforme" : "À renseigner"}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">{row.expected}</p>
      {row.comment && <p className="mt-2 whitespace-pre-line break-words text-sm text-foreground">{row.comment}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{row.reviewer ? `${row.reviewer.fullName}, ${formatDateTime(row.updatedAt)}` : "Non renseigné"}</span>
        {canAct && (
          <Button type="button" size="sm" variant={row.verdict ? "outline" : "primary"} onClick={openModal}>
            {row.verdict ? "Modifier" : "Renseigner"} {row.point}
          </Button>
        )}
      </div>
      <FormModal
        open={open && canAct}
        onClose={() => setOpen(false)}
        title={`Grille ${row.point} : ${row.label}`}
        description={row.expected}
        submitLabel={`Enregistrer ${row.point}`}
        canSubmit={Boolean(verdict) && !needsComment && dirty}
        onSubmit={async () => {
          const saved = await act(
            () => apiClient.put(`/kyu/revue/dossiers/${d.id}/grille/${row.point}`, { verdict, comment: comment.trim() }),
            `Point ${row.point} enregistré`,
          );
          if (saved) setOpen(false);
        }}
      >
        <div className="flex flex-wrap gap-4 text-sm" role="radiogroup" aria-label={`Verdict ${row.point}`}>
          {(["CONFORME", "NON_CONFORME"] as const).map((v) => (
            <label key={v} className="flex items-center gap-1.5">
              <input type="radio" name={`grid-${row.point}`} value={v} checked={verdict === v} onChange={() => setVerdict(v)} className="accent-primary" />
              {v === "CONFORME" ? "Conforme" : "Non conforme"}
            </label>
          ))}
        </div>
        <Textarea
          aria-label={`Commentaire ${row.point}`}
          className="mt-3 min-h-[96px]"
          value={comment}
          placeholder={verdict === "NON_CONFORME" ? "Commentaire obligatoire : ce qui n'est pas conforme." : "Commentaire (facultatif)"}
          onChange={(e) => setComment(e.target.value)}
        />
        {needsComment && <p className="mt-1 text-xs text-danger">Un point non conforme exige un commentaire ({MIN_GRID_COMMENT} caractères au moins).</p>}
      </FormModal>
    </div>
  );
}

function AlertCard({ d, alert, canAct }: { d: KyuReviewerDossier; alert: KyuAlert; canAct: boolean }) {
  const act = useAct(d.id);
  const [decision, setDecision] = useState<"lift" | "keep" | null>(null);
  const details = Object.entries(alert.details ?? {});
  return (
    <div className={cn("rounded-xl border p-4", alert.code === "EXCLUSION" ? "bg-danger/5" : "bg-warning/10")} data-testid="alert">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold text-foreground">
          <AlertTriangle className="h-4 w-4 text-warning" /> {alert.label} <span className="text-xs font-normal text-muted-foreground">{alert.control}</span>
        </p>
        {alert.review ? (
          <Badge tone={alert.review.dismissed ? "success" : "danger"}>{alert.review.dismissed ? "Levée (sans objet)" : "Maintenue"}</Badge>
        ) : (
          <Badge tone="warning">À examiner</Badge>
        )}
      </div>
      <p className="mt-1 text-sm text-foreground">{alert.explanation}</p>
      {details.length > 0 && (
        <ul className="mt-2 space-y-0.5 break-all text-xs text-muted-foreground">
          {details.map(([k, v]) => (
            <li key={k}>
              {k} : {typeof v === "object" ? JSON.stringify(v) : String(v)}
            </li>
          ))}
        </ul>
      )}
      {alert.review && (
        <p className="mt-2 text-xs text-muted-foreground">
          Examen : « {alert.review.comment} », {alert.review.reviewer?.fullName}, {formatDateTime(alert.review.reviewedAt)}
        </p>
      )}
      {canAct && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setDecision("lift")}>
            Lever l&apos;alerte (sans objet)
          </Button>
          <Button type="button" size="sm" variant="danger" onClick={() => setDecision("keep")}>
            Maintenir l&apos;alerte
          </Button>
        </div>
      )}
      <KyuReasonModal
        open={decision !== null}
        onClose={() => setDecision(null)}
        title={decision === "lift" ? "Lever l'alerte" : "Maintenir l'alerte"}
        description={`${alert.label} : ${alert.explanation}`}
        reasonLabel="Commentaire d'examen de l'alerte"
        placeholder={decision === "lift" ? "Pourquoi cette alerte est sans objet." : "Pourquoi cette alerte reste fondée."}
        confirmLabel={decision === "lift" ? "Enregistrer la levée" : "Enregistrer le maintien"}
        danger={decision === "keep"}
        onConfirm={(reason) =>
          act(
            () => apiClient.post(`/kyu/revue/dossiers/${d.id}/alertes/${alert.id}/examen`, { comment: reason, dismissed: decision === "lift" }),
            decision === "lift" ? "Alerte levée" : "Alerte maintenue",
          )
        }
      />
    </div>
  );
}

function UniversityPanel({ d, canAct }: { d: KyuReviewerDossier; canAct: boolean }) {
  const act = useAct(d.id);
  const u = d.academic.university;
  const [decision, setDecision] = useState<"CONFIRM" | "REJECT" | null>(null);
  const [contact, setContact] = useState({ name: "", role: "", email: "", phone: "" });
  if (!u) return <p className="text-sm text-muted-foreground">Aucun établissement.</p>;
  const decide = (choice: "CONFIRM" | "REJECT", source: string) =>
    act(
      () =>
        apiClient.post(`/kyu/revue/dossiers/${d.id}/universite`, {
          decision: choice,
          source,
          registrarContacts: contact.name.trim()
            ? [{ name: contact.name.trim(), role: contact.role.trim(), ...(contact.email ? { email: contact.email.trim() } : {}), ...(contact.phone ? { phone: contact.phone.trim() } : {}) }]
            : undefined,
        }),
      choice === "CONFIRM" ? "Établissement confirmé" : "Établissement infirmé",
    );
  const fields: [string, unknown][] = [
    ["Nom", u.name],
    ["Sigle", u.acronym],
    ["Statut", u.status === "VERIFIED" ? "Vérifié" : u.status === "PENDING" ? "À vérifier" : "Rejeté"],
    ["Code officiel", u.officialCode],
    ["Année de création", u.foundedYear],
    ["Ville / province", [u.city, u.province].filter(Boolean).join(", ")],
    ["Adresse", u.address],
    ["E-mail", u.officialEmail],
    ["Site web", u.website],
    ["Téléphone", u.phone],
  ];
  return (
    <div className="space-y-3">
      {u.warning && (
        <p className="flex items-start gap-2 rounded-lg bg-danger/5 p-3 text-sm text-danger" data-testid="university-warning">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> {u.warning}
        </p>
      )}
      <dl className="divide-y divide-border">
        {fields.map(([k, v]) => (
          <ReadRow key={k} label={k} value={v ? String(v) : "-"} />
        ))}
        <ReadRow
          label="Contacts de la scolarité"
          value={u.registrarContacts?.length ? u.registrarContacts.map((c) => [c.name, c.role, c.email, c.phone].filter(Boolean).join(" · ")).join(" ; ") : "-"}
        />
      </dl>
      {u.similar?.length > 0 && (
        <div className="rounded-lg bg-warning/10 p-3 text-sm">
          <p className="font-medium">Fiches proches (risque de doublon ou d&apos;imitation)</p>
          <ul className="mt-1 list-disc pl-5 text-muted-foreground">
            {u.similar.map((s) => (
              <li key={s.id}>
                {s.name}
                {s.acronym ? ` (${s.acronym})` : ""} · {s.city}, {s.status} : {s.reasons.join(", ")}
              </li>
            ))}
          </ul>
        </div>
      )}
      {canAct && u.status === "PENDING" && (
        <div className="space-y-2 rounded-xl border border-dashed border-border p-3" data-testid="university-confirmation">
          <p className="text-sm font-medium">Confirmer la fiche à partir d&apos;une source indépendante (KYU-UNI-03)</p>
          <p className="text-xs text-muted-foreground">La source se renseigne dans la fenêtre de décision : jamais les coordonnées fournies par le demandeur.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => setDecision("CONFIRM")}>
              Confirmer l&apos;établissement
            </Button>
            <Button type="button" size="sm" variant="danger" onClick={() => setDecision("REJECT")}>
              Infirmer (fiche rejetée)
            </Button>
          </div>
        </div>
      )}
      <KyuReasonModal
        open={decision !== null}
        onClose={() => setDecision(null)}
        size="lg"
        title={decision === "CONFIRM" ? "Confirmer l'établissement" : "Infirmer la fiche de l'établissement"}
        description={u.name}
        reasonLabel="Source utilisée"
        placeholder="Liste officielle des établissements agréés (référence, date), contact au ministère de l'ESU… Jamais les coordonnées fournies par le demandeur."
        validate={validateUniversitySource}
        confirmLabel={decision === "CONFIRM" ? "Enregistrer la confirmation" : "Enregistrer l'infirmation"}
        danger={decision === "REJECT"}
        help="Obligatoire : 10 caractères au moins, issue d'une source indépendante."
        onConfirm={(source) => (decision ? decide(decision, source) : false)}
      >
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Contact de la scolarité (facultatif)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input aria-label="Contact scolarité : nom" placeholder="Contact scolarité (nom)" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} />
            <Input aria-label="Fonction" placeholder="Fonction" value={contact.role} onChange={(e) => setContact({ ...contact, role: e.target.value })} />
            <Input aria-label="E-mail du contact" placeholder="E-mail" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} />
            <Input aria-label="Téléphone du contact" placeholder="Téléphone" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} />
          </div>
        </fieldset>
      </KyuReasonModal>
    </div>
  );
}

const COMPLEMENT_KINDS: PieceKind[] = ["ID_FRONT", "ID_BACK", "VIDEO", "STUDENT_CARD_FRONT", "STUDENT_CARD_BACK", "ATTESTATION", "TRANSCRIPT"];

/** Motif codé interne (rejet, révocation), avec message d'erreur. */
function ReasonCodeSelect({ id, value, error, onChange, label }: { id: string; value: string; error?: string; onChange: (v: string) => void; label: string }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} value={value} aria-invalid={Boolean(error)} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choisir…</option>
        {REJECT_REASONS.map((r) => (
          <option key={r.code} value={r.code}>
            {r.label}
          </option>
        ))}
      </Select>
      <FieldError message={error} />
    </div>
  );
}

function DecisionPanel({ d, canAct }: { d: KyuReviewerDossier; canAct: boolean }) {
  const act = useAct(d.id);
  const router = useRouter();
  const { isSupervisor } = useAgent();
  const [dialog, setDialog] = useState<"validate" | "complement" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [fraud, setFraud] = useState(false);
  const [kinds, setKinds] = useState<PieceKind[]>([]);
  const [fieldError, setFieldError] = useState<string | undefined>();

  const missing = d.grid.filter((g) => !g.verdict).map((g) => g.point);
  const unreviewed = d.alerts.filter((a) => !a.review).length;
  const ready = missing.length === 0 && unreviewed === 0;
  const allConform = d.grid.every((g) => g.verdict === "CONFORME");
  const anyNc = d.grid.some((g) => g.verdict === "NON_CONFORME");
  const alertsLifted = d.alerts.every((a) => a.review?.dismissed);
  const uniOk = d.academic.university?.status === "VERIFIED";
  const needsCounter = d.alerts.length > 0 || isSupervisor;

  const decide = async (body: Record<string, unknown>, ok: string): Promise<boolean> => {
    const done = await act(() => apiClient.post(`/kyu/revue/dossiers/${d.id}/decision`, body), ok);
    if (done) router.push("/kyu-revue");
    return done;
  };

  function open(next: "validate" | "complement" | "reject") {
    setReason("");
    setFraud(false);
    setKinds([]);
    setFieldError(undefined);
    setDialog(next);
  }

  return (
    <Card data-testid="decision-panel">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Décision</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!ready && (
          <p className="rounded-lg bg-surface-muted p-3 text-sm text-muted-foreground" data-testid="decision-blocked">
            Décision impossible tant que la grille n&apos;est pas complète
            {missing.length ? ` (points restants : ${missing.join(", ")})` : ""}
            {unreviewed ? ` et que ${unreviewed} alerte(s) n'ont pas été examinées` : ""}.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={!canAct || !ready || !allConform || !alertsLifted || !uniOk}
            title={!uniOk ? "L'établissement doit être vérifié." : undefined}
            onClick={() => open("validate")}
          >
            {needsCounter ? "Proposer la validation (contre-validation)" : "Valider le dossier"}
          </Button>
          <Button type="button" variant="outline" disabled={!canAct} onClick={() => open("complement")}>
            Demander un complément
          </Button>
          <Button type="button" variant="danger" disabled={!canAct || !ready || !anyNc} onClick={() => open("reject")}>
            Proposer un rejet
          </Button>
        </div>
        {ready && !uniOk && <p className="text-xs text-muted-foreground">Validation impossible : l&apos;établissement n&apos;est pas vérifié (G7).</p>}
        {ready && !alertsLifted && <p className="text-xs text-muted-foreground">Validation impossible : une alerte est maintenue.</p>}
      </CardContent>

      <KyuConfirmModal
        open={dialog === "validate"}
        onClose={() => setDialog(null)}
        title={needsCounter ? "Proposer la validation ?" : "Valider le dossier ?"}
        description={
          needsCounter
            ? "La validation ne sera effective qu'après contre-validation par un superviseur différent."
            : "Le compte du demandeur sera activé."
        }
        confirmLabel="Confirmer la validation"
        onConfirm={() =>
          decide({ decision: "VALIDATE" }, needsCounter ? "Validation proposée : contre-validation par un superviseur" : "Dossier validé")
        }
      >
        <p className="text-sm text-muted-foreground">
          La grille G1 à G8 est complète et conforme. Cette décision est enregistrée à votre nom et ne peut pas être modifiée depuis cet écran.
        </p>
      </KyuConfirmModal>

      <KyuReasonModal
        open={dialog === "complement"}
        onClose={() => setDialog(null)}
        title="Demander un complément"
        description="Seules les pièces cochées redeviendront modifiables pour le demandeur."
        reasonLabel="Commentaire de la demande de complément"
        placeholder="Ce qu'il faut corriger ou fournir (commentaire interne)."
        confirmLabel="Envoyer la demande"
        beforeConfirm={() => {
          const problem = validateComplementRequest(kinds);
          setFieldError(problem);
          return !problem;
        }}
        onConfirm={(comment) => decide({ decision: "REQUEST_COMPLEMENT", pieces: kinds, comment }, "Complément demandé")}
      >
        <fieldset>
          <legend className="text-sm font-medium">Pièces attendues</legend>
          <div className="mt-2 grid gap-1 sm:grid-cols-2">
            {COMPLEMENT_KINDS.map((k) => (
              <label key={k} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="accent-primary"
                  checked={kinds.includes(k)}
                  onChange={(e) => {
                    setFieldError(undefined);
                    setKinds((ks) => (e.target.checked ? [...ks, k] : ks.filter((x) => x !== k)));
                  }}
                />
                {PIECE_LABELS[k]}
              </label>
            ))}
          </div>
          <FieldError message={fieldError} />
          <p className="mt-2 text-xs text-muted-foreground">Demandes déjà faites : {d.complementCount}. Le chronomètre SLA est suspendu pendant l&apos;attente.</p>
        </fieldset>
      </KyuReasonModal>

      <KyuReasonModal
        open={dialog === "reject"}
        onClose={() => setDialog(null)}
        title="Proposer le rejet du dossier"
        description="Le rejet ne sera effectif qu'après contre-validation par un superviseur différent."
        reasonLabel="Commentaire du rejet"
        placeholder="Commentaire (10 caractères au moins)"
        confirmLabel="Proposer le rejet"
        danger
        beforeConfirm={() => {
          const errors = validateRejectProposal({ reason, comment: "x".repeat(MIN_DECISION_REASON) });
          setFieldError(errors.reason);
          return !errors.reason;
        }}
        onConfirm={(comment) =>
          decide({ decision: "REJECT", reasonCode: reason, comment, isFraud: fraud }, "Rejet proposé : contre-validation par un superviseur")
        }
      >
        <ReasonCodeSelect
          id="reject-reason"
          label="Motif interne (jamais communiqué au demandeur)"
          value={reason}
          error={fieldError}
          onChange={(v) => {
            setReason(v);
            setFieldError(undefined);
          }}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-danger"
            checked={fraud || isFraudReason(reason)}
            disabled={isFraudReason(reason)}
            onChange={(e) => setFraud(e.target.checked)}
          />
          Fraude : inscription sur la liste d&apos;exclusion à la confirmation
        </label>
      </KyuReasonModal>
    </Card>
  );
}

type SupervisorDialog = "reassign" | "confirm" | "return" | "revoke" | "maintain" | "reopen" | null;

function SupervisorPanel({ d }: { d: KyuReviewerDossier }) {
  const act = useAct(d.id);
  const router = useRouter();
  const { agentId } = useAgent();
  const [dialog, setDialog] = useState<SupervisorDialog>(null);
  const [agent, setAgent] = useState("");
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>();
  const agents = useQuery({
    queryKey: ["kyu", "supervision", "agents"],
    queryFn: async () => (await apiClient.get<KyuAgent[]>("/kyu/supervision/agents")).data ?? [],
  });
  const approved = useMemo(() => {
    const seen = new Map<string, KyuAgent>();
    (agents.data ?? []).filter((a) => a.approved && a.status === "ACTIVE").forEach((a) => seen.set(a.userId, a));
    return [...seen.values()];
  }, [agents.data]);
  const isInstructor = d.instructor?.id === agentId;
  const done = (ok: string) => async (fn: () => Promise<unknown>) => {
    const success = await act(fn, ok);
    if (success) router.refresh();
    return success;
  };
  const openDialog = (next: SupervisorDialog) => {
    setAgent("");
    setReason("");
    setReasonError(undefined);
    setDialog(next);
  };

  return (
    <Card data-testid="supervisor-panel">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Supervision</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {d.status === "PENDING_COUNTER_VALIDATION" && d.proposal && (
          <div className="space-y-2 rounded-xl bg-warning/10 p-3" data-testid="counter-validation">
            <p className="text-sm font-medium">Contre-validation : {PROPOSAL_LABELS[d.proposal.proposal] ?? d.proposal.proposal}</p>
            <p className="text-sm text-muted-foreground">
              Instruit par {d.instructor?.fullName ?? "-"} le {formatDateTime(d.proposal.proposedAt)}
              {d.proposal.rejectReason ? ` · motif : ${REJECT_REASONS.find((r) => r.code === d.proposal!.rejectReason)?.label}` : ""}
              {d.proposal.isFraud ? " · fraude" : ""}
            </p>
            {d.proposal.rejectComment && <p className="text-sm">« {d.proposal.rejectComment} »</p>}
            {isInstructor ? (
              <p className="text-sm text-danger" data-testid="same-agent">
                Vous avez instruit ce dossier : un autre superviseur doit le contre-valider (KYU-ACT-01).
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => openDialog("confirm")}>
                  Confirmer
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => openDialog("return")}>
                  Renvoyer pour nouvel examen
                </Button>
              </div>
            )}
          </div>
        )}

        {(d.status === "SUBMITTED" || d.status === "IN_REVIEW") && (
          <div className="space-y-2" data-testid="reassign">
            <Button type="button" size="sm" variant="outline" onClick={() => openDialog("reassign")}>
              Réaffecter
            </Button>
            <AnnexError query={agents} message="La liste des agents n'a pas pu être chargée." />
          </div>
        )}

        {d.status === "VALIDATED" && (
          <div className="space-y-2 rounded-xl bg-danger/5 p-3">
            <p className="text-sm font-medium">Révocation (fraude découverte après validation)</p>
            <p className="text-xs text-muted-foreground">Le compte du demandeur sera révoqué. Le motif est tracé.</p>
            <Button type="button" size="sm" variant="danger" onClick={() => openDialog("revoke")}>
              Révoquer
            </Button>
          </div>
        )}

        {d.status === "REJECTED" && d.appeal && d.appeal.status === "PENDING" && (
          <div className="space-y-2 rounded-xl border border-border p-3" data-testid="appeal-decision">
            <p className="text-sm font-medium">Recours du {formatDate(d.appeal.filedAt)}</p>
            <blockquote className="whitespace-pre-line border-l-4 border-border pl-3 text-sm">{d.appeal.text}</blockquote>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => openDialog("maintain")}>
                Maintenir le rejet
              </Button>
              <Button type="button" size="sm" onClick={() => openDialog("reopen")}>
                Rouvrir le dossier
              </Button>
            </div>
          </div>
        )}
      </CardContent>

      <FormModal
        open={dialog === "reassign"}
        onClose={() => setDialog(null)}
        title="Réaffecter le dossier"
        description="Le dossier est confié à l'agent approuvé choisi."
        submitLabel="Réaffecter le dossier"
        canSubmit={Boolean(agent)}
        onSubmit={async () => {
          if (await done("Dossier réaffecté")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/reaffectation`, { agentId: agent }))) {
            setDialog(null);
          }
        }}
      >
        <Label htmlFor="reassign-agent">Réaffecter à un agent</Label>
        <Select id="reassign-agent" value={agent} onChange={(e) => setAgent(e.target.value)}>
          <option value="">Choisir…</option>
          {approved.map((a) => (
            <option key={a.userId} value={a.userId}>
              {a.fullName} ({a.role === "KYU_SUPERVISOR" ? "superviseur" : "vérificateur"})
            </option>
          ))}
        </Select>
        <AnnexError query={agents} message="La liste des agents n'a pas pu être chargée." />
        {!agents.isLoading && !agents.error && approved.length === 0 && <p className="mt-1 text-xs text-muted-foreground">Aucun agent approuvé disponible.</p>}
      </FormModal>
      <KyuReasonModal
        open={dialog === "confirm"}
        onClose={() => setDialog(null)}
        title="Confirmer la décision proposée"
        description="Votre contre-validation rend la décision effective."
        reasonLabel="Commentaire de contre-validation"
        confirmLabel="Confirmer la décision"
        onConfirm={(comment) => done("Décision confirmée")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/contre-validation`, { decision: "CONFIRM", comment }))}
      />
      <KyuReasonModal
        open={dialog === "return"}
        onClose={() => setDialog(null)}
        title="Renvoyer pour nouvel examen"
        description="Le dossier retourne dans la file avec votre commentaire."
        reasonLabel="Commentaire de contre-validation"
        confirmLabel="Renvoyer le dossier"
        onConfirm={(comment) => done("Dossier renvoyé pour nouvel examen")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/contre-validation`, { decision: "RETURN", comment }))}
      />
      <KyuReasonModal
        open={dialog === "revoke"}
        onClose={() => setDialog(null)}
        title="Révoquer le compte"
        description="Action grave : le compte validé est révoqué. Le motif est tracé."
        reasonLabel="Commentaire de révocation"
        confirmLabel="Confirmer la révocation"
        danger
        beforeConfirm={() => {
          const errors = validateRevocation({ reason, comment: "x".repeat(MIN_DECISION_REASON) });
          setReasonError(errors.reason);
          return !errors.reason;
        }}
        onConfirm={(comment) => done("Compte révoqué")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/revocation`, { reasonCode: reason, comment }))}
      >
        <ReasonCodeSelect
          id="revoke-reason"
          label="Motif de révocation"
          value={reason}
          error={reasonError}
          onChange={(v) => {
            setReason(v);
            setReasonError(undefined);
          }}
        />
      </KyuReasonModal>
      <KyuReasonModal
        open={dialog === "maintain"}
        onClose={() => setDialog(null)}
        title="Maintenir le rejet"
        description="Le rejet reste effectif ; le recours est clos."
        reasonLabel="Commentaire sur le recours"
        confirmLabel="Confirmer le maintien du rejet"
        onConfirm={(comment) => done("Rejet maintenu")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/recours`, { decision: "MAINTAIN", comment }))}
      />
      <KyuReasonModal
        open={dialog === "reopen"}
        onClose={() => setDialog(null)}
        title="Rouvrir le dossier"
        description="Le dossier est repris par l'agent choisi pour un nouvel examen."
        reasonLabel="Commentaire sur le recours"
        confirmLabel="Confirmer la réouverture"
        onConfirm={(comment) => done("Dossier rouvert")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/recours`, { decision: "REOPEN", comment, agentId: agent || undefined }))}
      >
        <div>
          <Label htmlFor="reopen-agent">Agent qui reprend le dossier (facultatif)</Label>
          <Select id="reopen-agent" value={agent} onChange={(e) => setAgent(e.target.value)}>
            <option value="">Aucun agent précis</option>
            {approved.map((a) => (
              <option key={a.userId} value={a.userId}>
                {a.fullName}
              </option>
            ))}
          </Select>
        </div>
      </KyuReasonModal>
    </Card>
  );
}

export function ReviewDossierView({ id }: { id: string }) {
  const router = useRouter();
  const { agentName, isSupervisor, recheck } = useAgent();
  const act = useAct(id);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [conflictReason, setConflictReason] = useState("");
  const q = useQuery({
    queryKey: KEY(id),
    queryFn: async () => (await apiClient.get<KyuReviewerDossier>(`/kyu/revue/dossiers/${id}`)).data!,
    retry: false,
  });

  useEffect(() => {
    if (q.error instanceof ApiClientError && GATE_CODES.has(q.error.code)) recheck();
  }, [q.error, recheck]);

  if (q.isLoading) return <Skeleton className="h-96 w-full" />;
  if (!q.data) {
    return (
      <EmptyState
        title="Dossier inaccessible"
        description={q.error instanceof ApiClientError ? q.error.message : "Ce dossier ne peut pas être affiché."}
        action={
          <Link href="/kyu-revue">
            <Button variant="outline">Retour à la file</Button>
          </Link>
        }
      />
    );
  }
  const d = q.data;
  const canAct = d.youHoldLock && d.status === "IN_REVIEW";
  const piece = (kind: PieceKind, slot = 1) => d.pieces.find((p) => p.kind === kind && p.slot === slot);
  const pieces = (kind: PieceKind) => d.pieces.filter((p) => p.kind === kind).sort((a, b) => a.slot - b.slot);
  const grid = (point: GridPoint) => {
    const row = d.grid.find((g) => g.point === point);
    return row ? <GridEditor key={`${row.point}-${d.reviewRound}`} d={d} row={row} canAct={canAct} /> : null;
  };
  const status = DOSSIER_STATUS_LABELS[d.status];
  const video = piece("VIDEO");
  const i = d.identity;
  const doc = d.idDocument;
  const a = d.academic;

  return (
    <div className="space-y-5" data-testid="review-dossier" data-status={d.status}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/kyu-revue" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> File de revue
          </Link>
          <h1 className="mt-1 font-display text-2xl font-bold text-foreground">Dossier {d.reference}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge tone={status.tone} data-testid="dossier-status">
              {status.label}
            </Badge>
            <span>Tour {d.reviewRound}</span>
            {d.sla.escalatedAt && (
              <Badge tone="danger">
                <Flag className="h-3 w-3" /> Escaladé
              </Badge>
            )}
            {d.sla.supervisorQueue && <Badge tone="warning">File du superviseur</Badge>}
          </div>
        </div>
        <Card className="w-full sm:w-auto">
          <CardContent className="space-y-2 pt-4 text-sm">
            <p className="flex items-center gap-2">
              <Clock className="h-4 w-4" /> Échéance SLA : {formatDateTime(d.sla.deadline)}
              {d.sla.paused && <Badge tone="muted">suspendu</Badge>}
            </p>
            <p className="text-xs text-muted-foreground">Écoulé : {(d.sla.elapsedSeconds / 3600).toFixed(1).replace(".", ",")} h · soumis le {formatDateTime(d.sla.submittedAt)}</p>
            {d.youHoldLock ? (
              <>
                <p className="flex items-center gap-2">
                  <Lock className="h-4 w-4" /> Verrou à votre nom : <Countdown until={d.lock.lockedUntil} />
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => void act(() => apiClient.post(`/kyu/revue/dossiers/${d.id}/verrou`), "Verrou prolongé")}>
                    Prolonger
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (await act(() => apiClient.delete(`/kyu/revue/dossiers/${d.id}/verrou`), "Dossier rendu à la file")) router.push("/kyu-revue");
                    }}
                  >
                    <Unlock className="h-4 w-4" /> Rendre à la file
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setConflictOpen(true)}>
                    <UserX className="h-4 w-4" /> Conflit d&apos;intérêts
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                {d.lock.lockedBy ? `Verrouillé par ${d.lock.lockedBy.fullName} jusqu'à ${formatDateTime(d.lock.lockedUntil)}` : "Non verrouillé"}. Consultation seule.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <KyuConfirmModal
        open={conflictOpen}
        onClose={() => setConflictOpen(false)}
        title="Déclarer un conflit d'intérêts ?"
        description="Le dossier retournera dans la file et vous deviendra inaccessible définitivement (KYU-ACT-02)."
        confirmLabel="Déclarer le conflit et rendre le dossier"
        danger
        onConfirm={async () => {
          const done = await act(() => apiClient.post(`/kyu/revue/dossiers/${d.id}/conflit`, { reason: conflictReason.trim() }), "Conflit d'intérêts déclaré");
          if (done) router.push("/kyu-revue");
          return done;
        }}
      >
        <p className="mb-3 text-sm text-muted-foreground">
          Vous connaissez le demandeur ou avez un intérêt personnel dans ce dossier. Cette déclaration ne peut pas être annulée.
        </p>
        <Label htmlFor="conflict-reason">Motif du conflit d&apos;intérêts (facultatif)</Label>
        <Textarea id="conflict-reason" className="min-h-[72px]" value={conflictReason} onChange={(e) => setConflictReason(e.target.value)} />
      </KyuConfirmModal>

      {d.returnedComment && (
        <p className="rounded-xl bg-warning/10 p-3 text-sm">Renvoyé pour nouvel examen : « {d.returnedComment} »</p>
      )}

      {d.alerts.length > 0 && (
        <section className="space-y-3" aria-label="Alertes automatiques" data-testid="alerts">
          <h2 className="font-display text-lg font-semibold">Alertes ({d.alerts.length})</h2>
          {d.alerts.map((al) => (
            <AlertCard key={`${al.id}-${al.review?.reviewedAt ?? ""}`} d={d} alert={al} canAct={canAct} />
          ))}
        </section>
      )}

      <Section title="Identité" point="G1" grid={grid("G1")}>
        <SideBySide
          fields={
            <>
              <ReadRow label="Nom" value={both(i.lastName, i.lastNameNorm)} />
              <ReadRow label="Postnom" value={both(i.postName, i.postNameNorm)} />
              <ReadRow label="Prénom(s)" value={both(i.firstNames, i.firstNamesNorm)} />
              <ReadRow label="Sexe" value={i.sex} />
              <ReadRow label="Date de naissance" value={formatDate(i.birthDate)} />
              <ReadRow label="Lieu de naissance" value={i.birthPlace} />
              <ReadRow label="Nationalité" value={i.nationalityLabel} />
              <ReadRow label="Résidence" value={[d.location.commune?.name ?? d.location.communeText, d.location.city?.name, d.location.province?.name].filter(Boolean).join(", ")} />
              <ReadRow label="Adresse" value={d.location.address} />
              <ReadRow label="Contact" value={`${d.contact.email} · ${d.contact.phone}${d.contact.phoneVerifiedAt ? " (vérifié)" : ""}`} />
            </>
          }
          media={<PieceMedia d={d} piece={piece("ID_FRONT")} />}
        />
      </Section>

      <Section title="Pièce d'identité" point="G2" grid={grid("G2")}>
        <SideBySide
          fields={
            <>
              <ReadRow label="Type" value={doc.typeLabel ?? doc.type} />
              <ReadRow label="Numéro" value={both(doc.number, doc.numberNorm)} />
              <ReadRow label="Délivrance" value={formatDate(doc.issueDate)} />
              <ReadRow label="Expiration" value={formatDate(doc.expiryDate)} />
              <ReadRow label="Autorité" value={doc.issuingAuthority} />
              <ReadRow label="Lieu" value={doc.issuePlace} />
            </>
          }
          media={
            <>
              <PieceMedia d={d} piece={piece("ID_FRONT")} />
              <PieceMedia d={d} piece={piece("ID_BACK")} />
            </>
          }
        />
      </Section>

      <Section title="Présence" point="G3" grid={grid("G3")}>
        <div className="grid gap-4 lg:grid-cols-3" data-testid="presence-side-by-side">
          <div className="min-w-0 space-y-1 lg:col-span-1">
            <p className="text-xs font-medium text-muted-foreground">Vidéo de présence</p>
            {video && !video.purged ? <ProtectedVideo dossierId={d.id} pieceId={video.id} agentName={agentName} /> : <p className="text-sm text-muted-foreground">Vidéo absente.</p>}
            {video && <PieceTechnical piece={video} />}
          </div>
          <div className="min-w-0 rounded-xl bg-primary-50 p-4">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary-700">
              <Hand className="h-4 w-4" /> Geste demandé
            </p>
            <p className="mt-1 font-display text-lg font-bold" data-testid="requested-gesture">
              {video?.gestureLabel ?? "-"}
            </p>
            {video?.challengeIssuedAt && <p className="mt-1 text-xs text-muted-foreground">Tiré le {formatDateTime(video.challengeIssuedAt)}</p>}
          </div>
          <PieceMedia d={d} piece={piece("ID_FRONT")} />
        </div>
      </Section>

      <Section title="Carte d'étudiant" point="G4" grid={grid("G4")}>
        <SideBySide
          fields={
            <>
              <ReadRow label="Nom" value={`${i.lastName} ${i.postName} ${i.firstNames}`} />
              <ReadRow label="Établissement" value={a.university?.name} />
              <ReadRow label="Matricule" value={a.studentNumber} />
              <ReadRow label="Année académique" value={a.academicYear} />
            </>
          }
          media={
            <>
              <PieceMedia d={d} piece={piece("STUDENT_CARD_FRONT")} />
              <PieceMedia d={d} piece={piece("STUDENT_CARD_BACK")} />
            </>
          }
        />
      </Section>

      <Section title="Attestation de fréquentation" point="G5" grid={grid("G5")}>
        <SideBySide
          fields={
            <>
              <ReadRow label="Établissement" value={a.university?.name} />
              <ReadRow label="Faculté" value={a.faculty} />
              <ReadRow label="Département" value={a.department} />
              <ReadRow label="Niveau" value={a.levelLabel ?? a.level} />
              <ReadRow label="Année" value={a.academicYear} />
            </>
          }
          media={pieces("ATTESTATION").length ? pieces("ATTESTATION").map((p) => <PieceMedia key={p.id} d={d} piece={p} />) : <PieceMedia d={d} piece={undefined} />}
        />
      </Section>

      <Section title="Relevés de cotes" point="G6" grid={grid("G6")}>
        <SideBySide
          fields={
            <>
              <ReadRow label="Niveau" value={a.levelLabel ?? a.level} />
              <ReadRow label="Relevés exigés" value={a.transcriptsRequired ?? "-"} />
              <ReadRow label="Années fournies" value={pieces("TRANSCRIPT").map((p) => p.academicYear).join(", ")} />
            </>
          }
          media={pieces("TRANSCRIPT").length ? pieces("TRANSCRIPT").map((p) => <PieceMedia key={p.id} d={d} piece={p} />) : <PieceMedia d={d} piece={undefined} />}
        />
      </Section>

      <Section title="Université" point="G7" grid={grid("G7")}>
        <UniversityPanel d={d} canAct={canAct} />
      </Section>

      <Section title="Alertes" point="G8" grid={grid("G8")}>
        <p className="text-sm text-muted-foreground">
          {d.alerts.length === 0 ? "Aucune alerte automatique." : `${d.alerts.filter((x) => x.review).length} alerte(s) examinée(s) sur ${d.alerts.length}.`}
        </p>
      </Section>

      {canAct && <DecisionPanel d={d} canAct={canAct} />}
      {isSupervisor && <SupervisorPanel d={d} />}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Historique</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-1 text-sm">
            {d.history.map((h, idx) => (
              <li key={idx} className="text-muted-foreground">
                {formatDateTime(h.at)} · {h.transition} {h.from ? `${h.from} → ` : ""}
                {h.to} {h.actor ? `· ${h.actor.fullName}` : "· système"} {h.reason ? `· ${h.reason}` : ""}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
