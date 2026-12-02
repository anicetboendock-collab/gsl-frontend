"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Clock, Flag, Hand, Lock, ShieldAlert, Unlock, UserX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea, Label } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { DOSSIER_STATUS_LABELS, formatDate, formatDateTime, PIECE_LABELS, PROPOSAL_LABELS, REJECT_REASONS } from "@/lib/kyu/labels";
import type { GridPoint, GridVerdict, KyuAgent, KyuAlert, KyuGridRow, KyuReviewerDossier, KyuReviewerPiece, PieceKind } from "@/lib/kyu/types";
import { GATE_CODES, useAgent } from "@/components/kyu/review/agent-gate";
import { ProtectedImage, ProtectedVideo } from "@/components/kyu/review/protected-media";
import { ReadRow } from "@/components/kyu/journey/common";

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
  const [verdict, setVerdict] = useState<GridVerdict | null>(row.verdict);
  const [comment, setComment] = useState(row.comment);
  const [busy, setBusy] = useState(false);
  const needsComment = verdict === "NON_CONFORME" && comment.trim().length < 5;
  const dirty = verdict !== row.verdict || comment !== row.comment;

  return (
    <div className="rounded-xl border border-border bg-surface-muted/40 p-3" data-testid={`grid-${row.point}`} data-verdict={row.verdict ?? ""}>
      <p className="text-sm font-medium text-foreground">
        Grille {row.point} : {row.label}
      </p>
      <p className="text-xs text-muted-foreground">{row.expected}</p>
      <div className="mt-2 flex flex-wrap gap-4 text-sm" role="radiogroup" aria-label={`Verdict ${row.point}`}>
        {(["CONFORME", "NON_CONFORME"] as const).map((v) => (
          <label key={v} className="flex items-center gap-1.5">
            <input type="radio" name={`grid-${row.point}`} value={v} disabled={!canAct} checked={verdict === v} onChange={() => setVerdict(v)} className="accent-primary" />
            {v === "CONFORME" ? "Conforme" : "Non conforme"}
          </label>
        ))}
      </div>
      <Textarea
        aria-label={`Commentaire ${row.point}`}
        className="mt-2 min-h-[56px]"
        value={comment}
        disabled={!canAct}
        placeholder={verdict === "NON_CONFORME" ? "Commentaire obligatoire : ce qui n'est pas conforme." : "Commentaire (facultatif)"}
        onChange={(e) => setComment(e.target.value)}
      />
      {needsComment && <p className="mt-1 text-xs text-danger">Un point non conforme exige un commentaire (5 caractères au moins).</p>}
      {canAct && (
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">{row.reviewer ? `${row.reviewer.fullName}, ${formatDateTime(row.updatedAt)}` : "Non renseigné"}</span>
          <Button
            type="button"
            size="sm"
            loading={busy}
            disabled={!verdict || needsComment || !dirty}
            onClick={async () => {
              setBusy(true);
              await act(() => apiClient.put(`/kyu/revue/dossiers/${d.id}/grille/${row.point}`, { verdict, comment: comment.trim() }), `Point ${row.point} enregistré`);
              setBusy(false);
            }}
          >
            Enregistrer {row.point}
          </Button>
        </div>
      )}
    </div>
  );
}

function AlertCard({ d, alert, canAct }: { d: KyuReviewerDossier; alert: KyuAlert; canAct: boolean }) {
  const act = useAct(d.id);
  const [comment, setComment] = useState(alert.review?.comment ?? "");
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
        <div className="mt-3 space-y-2">
          <Textarea aria-label="Commentaire d'examen de l'alerte" className="min-h-[56px]" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Commentaire d'examen (5 caractères au moins)" />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={comment.trim().length < 5}
              onClick={() => void act(() => apiClient.post(`/kyu/revue/dossiers/${d.id}/alertes/${alert.id}/examen`, { comment: comment.trim(), dismissed: true }), "Alerte levée")}
            >
              Lever l&apos;alerte (sans objet)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={comment.trim().length < 5}
              onClick={() => void act(() => apiClient.post(`/kyu/revue/dossiers/${d.id}/alertes/${alert.id}/examen`, { comment: comment.trim(), dismissed: false }), "Alerte maintenue")}
            >
              Maintenir l&apos;alerte
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function UniversityPanel({ d, canAct }: { d: KyuReviewerDossier; canAct: boolean }) {
  const act = useAct(d.id);
  const u = d.academic.university;
  const [source, setSource] = useState("");
  const [contact, setContact] = useState({ name: "", role: "", email: "", phone: "" });
  if (!u) return <p className="text-sm text-muted-foreground">Aucun établissement.</p>;
  const decide = (decision: "CONFIRM" | "REJECT") =>
    act(
      () =>
        apiClient.post(`/kyu/revue/dossiers/${d.id}/universite`, {
          decision,
          source: source.trim(),
          registrarContacts: contact.name.trim()
            ? [{ name: contact.name.trim(), role: contact.role.trim(), ...(contact.email ? { email: contact.email.trim() } : {}), ...(contact.phone ? { phone: contact.phone.trim() } : {}) }]
            : undefined,
        }),
      decision === "CONFIRM" ? "Établissement confirmé" : "Établissement infirmé",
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
          <Label htmlFor="uni-source">Source utilisée</Label>
          <Textarea
            id="uni-source"
            className="min-h-[56px]"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="Liste officielle des établissements agréés (référence, date), contact au ministère de l'ESU… Jamais les coordonnées fournies par le demandeur."
          />
          <div className="grid gap-2 sm:grid-cols-4">
            <Input aria-label="Contact scolarité : nom" placeholder="Contact scolarité (nom)" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} />
            <Input aria-label="Fonction" placeholder="Fonction" value={contact.role} onChange={(e) => setContact({ ...contact, role: e.target.value })} />
            <Input aria-label="E-mail du contact" placeholder="E-mail" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} />
            <Input aria-label="Téléphone du contact" placeholder="Téléphone" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={source.trim().length < 5} onClick={() => void decide("CONFIRM")}>
              Confirmer l&apos;établissement
            </Button>
            <Button type="button" size="sm" variant="danger" disabled={source.trim().length < 5} onClick={() => void decide("REJECT")}>
              Infirmer (fiche rejetée)
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const COMPLEMENT_KINDS: PieceKind[] = ["ID_FRONT", "ID_BACK", "VIDEO", "STUDENT_CARD_FRONT", "STUDENT_CARD_BACK", "ATTESTATION", "TRANSCRIPT"];

function DecisionPanel({ d, canAct }: { d: KyuReviewerDossier; canAct: boolean }) {
  const act = useAct(d.id);
  const router = useRouter();
  const { isSupervisor } = useAgent();
  const [mode, setMode] = useState<"none" | "reject" | "complement">("none");
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [fraud, setFraud] = useState(false);
  const [kinds, setKinds] = useState<PieceKind[]>([]);

  const missing = d.grid.filter((g) => !g.verdict).map((g) => g.point);
  const unreviewed = d.alerts.filter((a) => !a.review).length;
  const ready = missing.length === 0 && unreviewed === 0;
  const allConform = d.grid.every((g) => g.verdict === "CONFORME");
  const anyNc = d.grid.some((g) => g.verdict === "NON_CONFORME");
  const alertsLifted = d.alerts.every((a) => a.review?.dismissed);
  const uniOk = d.academic.university?.status === "VERIFIED";
  const needsCounter = d.alerts.length > 0 || isSupervisor;

  const decide = async (body: Record<string, unknown>, ok: string) => {
    if (await act(() => apiClient.post(`/kyu/revue/dossiers/${d.id}/decision`, body), ok)) router.push("/kyu-revue");
  };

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
        {ready && !allConform && !anyNc && null}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={!canAct || !ready || !allConform || !alertsLifted || !uniOk}
            title={!uniOk ? "L'établissement doit être vérifié." : undefined}
            onClick={() => void decide({ decision: "VALIDATE" }, needsCounter ? "Validation proposée : contre-validation par un superviseur" : "Dossier validé")}
          >
            {needsCounter ? "Proposer la validation (contre-validation)" : "Valider le dossier"}
          </Button>
          <Button type="button" variant="outline" disabled={!canAct} onClick={() => setMode(mode === "complement" ? "none" : "complement")}>
            Demander un complément
          </Button>
          <Button type="button" variant="danger" disabled={!canAct || !ready || !anyNc} onClick={() => setMode(mode === "reject" ? "none" : "reject")}>
            Proposer un rejet
          </Button>
        </div>
        {ready && !uniOk && <p className="text-xs text-muted-foreground">Validation impossible : l&apos;établissement n&apos;est pas vérifié (G7).</p>}
        {ready && !alertsLifted && <p className="text-xs text-muted-foreground">Validation impossible : une alerte est maintenue.</p>}

        <Modal
          open={mode === "complement" && canAct}
          onClose={() => setMode("none")}
          title="Demander un complément"
          description="Pièces attendues (seules celles-ci redeviendront modifiables)."
          size="md"
          footer={
            <>
              <Button type="button" variant="outline" onClick={() => setMode("none")}>
                Annuler
              </Button>
              <Button type="button" disabled={!kinds.length} onClick={() => void decide({ decision: "REQUEST_COMPLEMENT", pieces: kinds, comment: comment.trim() }, "Complément demandé")}>
                Envoyer la demande
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <div className="grid gap-1 sm:grid-cols-2">
              {COMPLEMENT_KINDS.map((k) => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={kinds.includes(k)}
                    onChange={(e) => setKinds((ks) => (e.target.checked ? [...ks, k] : ks.filter((x) => x !== k)))}
                  />
                  {PIECE_LABELS[k]}
                </label>
              ))}
            </div>
            <Textarea aria-label="Commentaire de la demande de complément" className="min-h-[56px]" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Commentaire interne (facultatif)" />
            <p className="text-xs text-muted-foreground">Demandes déjà faites : {d.complementCount}. Le chronomètre SLA est suspendu pendant l&apos;attente.</p>
          </div>
        </Modal>

        <Modal
          open={mode === "reject" && canAct}
          onClose={() => setMode("none")}
          title="Proposer un rejet"
          description="Motif interne (jamais communiqué au demandeur)."
          size="md"
          footer={
            <>
              <Button type="button" variant="outline" onClick={() => setMode("none")}>
                Annuler
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={!reason || comment.trim().length < 10}
                onClick={() => void decide({ decision: "REJECT", reasonCode: reason, comment: comment.trim(), isFraud: fraud }, "Rejet proposé : contre-validation par un superviseur")}
              >
                Proposer le rejet
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <div>
              <Label htmlFor="reject-reason">Motif interne (jamais communiqué au demandeur)</Label>
              <Select id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="">Choisir…</option>
                {REJECT_REASONS.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </div>
            <Textarea aria-label="Commentaire du rejet" className="min-h-[72px]" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Commentaire (10 caractères au moins)" />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-danger" checked={fraud || reason === "DOCUMENT_FRAUD" || reason === "EXCLUSION"} disabled={reason === "DOCUMENT_FRAUD" || reason === "EXCLUSION"} onChange={(e) => setFraud(e.target.checked)} />
              Fraude : inscription sur la liste d&apos;exclusion à la confirmation
            </label>
            <p className="text-xs text-muted-foreground">Le rejet ne sera effectif qu&apos;après contre-validation par un superviseur différent.</p>
          </div>
        </Modal>
      </CardContent>
    </Card>
  );
}

function SupervisorPanel({ d }: { d: KyuReviewerDossier }) {
  const act = useAct(d.id);
  const router = useRouter();
  const { agentId } = useAgent();
  const [comment, setComment] = useState("");
  const [agent, setAgent] = useState("");
  const [reason, setReason] = useState("");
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
    if (await act(fn, ok)) router.refresh();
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
              <>
                <Textarea aria-label="Commentaire de contre-validation" className="min-h-[56px]" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Commentaire (obligatoire pour un renvoi)" />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" onClick={() => void done("Décision confirmée")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/contre-validation`, { decision: "CONFIRM", comment: comment.trim() }))}>
                    Confirmer
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={comment.trim().length < 5}
                    onClick={() => void done("Dossier renvoyé pour nouvel examen")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/contre-validation`, { decision: "RETURN", comment: comment.trim() }))}
                  >
                    Renvoyer pour nouvel examen
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {(d.status === "SUBMITTED" || d.status === "IN_REVIEW") && (
          <div className="space-y-2" data-testid="reassign">
            <Label htmlFor="reassign-agent">Réaffecter à un agent</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select id="reassign-agent" value={agent} onChange={(e) => setAgent(e.target.value)}>
                <option value="">Choisir…</option>
                {approved.map((a) => (
                  <option key={a.userId} value={a.userId}>
                    {a.fullName} ({a.role === "KYU_SUPERVISOR" ? "superviseur" : "vérificateur"})
                  </option>
                ))}
              </Select>
              <Button type="button" variant="outline" disabled={!agent} onClick={() => void done("Dossier réaffecté")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/reaffectation`, { agentId: agent }))}>
                Réaffecter
              </Button>
            </div>
          </div>
        )}

        {d.status === "VALIDATED" && (
          <div className="space-y-2 rounded-xl bg-danger/5 p-3">
            <p className="text-sm font-medium">Révocation (fraude découverte après validation)</p>
            <Select aria-label="Motif de révocation" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Motif…</option>
              {REJECT_REASONS.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </Select>
            <Textarea aria-label="Commentaire de révocation" className="min-h-[56px]" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Motif tracé (10 caractères au moins)" />
            <Button type="button" size="sm" variant="danger" disabled={!reason || comment.trim().length < 10} onClick={() => void done("Compte révoqué")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/revocation`, { reasonCode: reason, comment: comment.trim() }))}>
              Révoquer
            </Button>
          </div>
        )}

        {d.status === "REJECTED" && d.appeal && d.appeal.status === "PENDING" && (
          <div className="space-y-2 rounded-xl border border-border p-3" data-testid="appeal-decision">
            <p className="text-sm font-medium">Recours du {formatDate(d.appeal.filedAt)}</p>
            <blockquote className="whitespace-pre-line border-l-4 border-border pl-3 text-sm">{d.appeal.text}</blockquote>
            <Textarea aria-label="Commentaire sur le recours" className="min-h-[56px]" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Motivation (10 caractères au moins)" />
            <Select aria-label="Agent qui reprend le dossier" value={agent} onChange={(e) => setAgent(e.target.value)}>
              <option value="">Réouverture : agent qui reprend le dossier…</option>
              {approved.map((a) => (
                <option key={a.userId} value={a.userId}>
                  {a.fullName}
                </option>
              ))}
            </Select>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" disabled={comment.trim().length < 10} onClick={() => void done("Rejet maintenu")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/recours`, { decision: "MAINTAIN", comment: comment.trim() }))}>
                Maintenir le rejet
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={comment.trim().length < 10}
                onClick={() => void done("Dossier rouvert")(() => apiClient.post(`/kyu/supervision/dossiers/${d.id}/recours`, { decision: "REOPEN", comment: comment.trim(), agentId: agent || undefined }))}
              >
                Rouvrir le dossier
              </Button>
            </div>
          </div>
        )}
      </CardContent>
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
    return row ? <GridEditor key={`${row.point}-${row.updatedAt}-${d.reviewRound}`} d={d} row={row} canAct={canAct} /> : null;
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
                  <Button type="button" size="sm" variant="ghost" onClick={() => setConflictOpen((x) => !x)}>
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

      <Modal
        open={conflictOpen}
        onClose={() => setConflictOpen(false)}
        title="Déclarer un conflit d'intérêts"
        size="sm"
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setConflictOpen(false)}>
              Annuler
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={async () => {
                if (await act(() => apiClient.post(`/kyu/revue/dossiers/${d.id}/conflit`, { reason: conflictReason.trim() }), "Conflit d'intérêts déclaré")) router.push("/kyu-revue");
              }}
            >
              Déclarer le conflit et rendre le dossier
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm">
            Vous connaissez le demandeur ou avez un intérêt personnel dans ce dossier : il retournera dans la file et vous deviendra inaccessible
            définitivement (KYU-ACT-02).
          </p>
          <Textarea aria-label="Motif du conflit d'intérêts" className="min-h-[56px]" value={conflictReason} onChange={(e) => setConflictReason(e.target.value)} placeholder="Motif (facultatif)" />
        </div>
      </Modal>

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
