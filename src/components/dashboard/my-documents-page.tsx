"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, BookOpen, Download, ExternalLink, FileText, FolderOpen, HelpCircle, Lock, Mail, Upload, Wrench } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  formatBytes,
  formatDate,
  OFFICIAL_STATUS_TONE,
  PIECE_STATUS_TONE,
  type ConsultItem,
  type DashboardSpace,
  type MyDocuments,
  type OfficialDocument,
  type RequiredPiece,
} from "@/lib/dashboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { TelechargementProtege } from "@/components/documentaire/telechargement";
import { formatVerificationCode, scanNotice } from "@/lib/documents-ui";

export function useMyDocuments(space: DashboardSpace) {
  return useQuery({
    queryKey: ["tableau-de-bord", space, "documents"],
    queryFn: async () => (await apiClient.get<MyDocuments>(`/tableau-de-bord/${space}/documents`)).data!,
    retry: false,
  });
}

const linkCls =
  "focus-ring inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-surface-muted";

function ComingSoon() {
  return <Badge tone="muted">À paraître</Badge>;
}

/** Encadré « À quoi sert ce document ? » (dossier v7.5, tableaux de bord MPME et donneurs d'ordre). */
function PurposeBox({ texts }: { texts?: string[] | null }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!texts || texts.length === 0) return null;
  return (
    <div className="mt-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id}
        className="focus-ring inline-flex items-center gap-1 rounded text-xs font-medium text-primary-700 hover:underline"
        data-testid="purpose-toggle"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden />
        À quoi sert ce document ?
      </button>
      {open && (
        <div id={id} className="mt-1.5 space-y-1 rounded-lg bg-primary-50/50 p-3 text-xs leading-relaxed text-foreground" data-testid="purpose-box">
          {texts.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
      )}
    </div>
  );
}

function ConsultRow({ item }: { item: ConsultItem }) {
  const icon = item.kind === "tool" ? Wrench : item.kind === "template" ? FileText : BookOpen;
  const Icon = icon;
  let action: React.ReactNode = <ComingSoon />;
  if (item.status === "ON_REQUEST") {
    action = (
      <Link href={item.href ?? "/contact"} className={linkCls}>
        <Mail className="h-3.5 w-3.5" aria-hidden />
        Sur demande
      </Link>
    );
  } else if (item.status === "AVAILABLE" && item.links && item.links.length > 0 && !item.href) {
    action = (
      <div className="flex flex-col gap-1.5 sm:items-end">
        {item.links.map((l) => (
          <a key={l.href} href={l.href} download className={linkCls} aria-label={`Télécharger : ${l.label}`}>
            <Download className="h-4 w-4" aria-hidden />
            <span className="max-w-[16rem] truncate">{l.label}</span>
          </a>
        ))}
      </div>
    );
  } else if (item.status === "AVAILABLE" && item.href) {
    if (item.kind === "tool" || item.kind === "link") {
      action = (
        <Link href={item.href} className={linkCls}>
          {item.kind === "tool" ? "Ouvrir l'outil" : "Consulter"}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </Link>
      );
    } else {
      action = (
        <a href={item.href} download className={linkCls} aria-label={`Télécharger : ${item.title}`}>
          <Download className="h-4 w-4" aria-hidden />
          {item.kind === "template" ? "Télécharger (.docx)" : "Télécharger"}
        </a>
      );
    }
  }
  return (
    <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between" data-testid={`consult-${item.code}`}>
      <div className="flex min-w-0 items-start gap-3">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">{item.title}</p>
          {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
          {item.version && <p className="text-xs text-muted-foreground">Version {item.version}</p>}
          {item.status === "ON_REQUEST" && (
            <p className="text-xs text-muted-foreground">Remis par l&apos;Incubateur sur demande.</p>
          )}
          <PurposeBox texts={item.purpose} />
          {item.companion && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {item.companion.title} :
              {item.companion.status === "AVAILABLE" && item.companion.href ? (
                <a href={item.companion.href} download className="font-medium text-primary-700 hover:underline">
                  Télécharger
                </a>
              ) : (
                <ComingSoon />
              )}
            </p>
          )}
        </div>
      </div>
      <div className="sm:shrink-0">{action}</div>
    </li>
  );
}

/** Dépôt d'une pièce en modale : choix du fichier (contrôle de taille), puis « Déposer ». */
function PieceDepositModal({
  piece,
  space,
  open,
  onClose,
  onChanged,
}: {
  piece: RequiredPiece;
  space: DashboardSpace;
  open: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const inputId = `piece-file-${piece.code}`;

  function close() {
    setFile(null);
    setError("");
    onClose();
  }

  function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0] ?? null;
    setError("");
    if (chosen && chosen.size > piece.maxBytes) {
      setFile(null);
      e.target.value = "";
      setError(`Fichier trop volumineux : ${piece.maxSizeLabel} au plus pour cette pièce.`);
      return;
    }
    setFile(chosen);
  }

  async function submit() {
    if (!file) {
      setError("Choisissez le fichier à déposer.");
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("confidentiality", "CONFIDENTIAL");
      const uploaded = await apiClient.upload<{ id: string }>("/documents", form);
      await apiClient.post(`/tableau-de-bord/${space}/pieces/${piece.code}`, { documentId: uploaded.data!.id });
      toast.push({ variant: "success", title: "Pièce déposée", description: "Elle est en vérification par l'équipe du Programme." });
      setFile(null);
      onClose();
      await onChanged();
    } catch (err) {
      toast.push({ variant: "error", title: "Dépôt impossible", description: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      locked={busy}
      icon={<Upload />}
      title={piece.status === "TO_SUBMIT" ? "Déposer une pièce" : "Déposer à nouveau"}
      description={piece.label}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={close} disabled={busy} className="text-muted-foreground">
            Annuler
          </Button>
          <Button type="button" onClick={() => void submit()} loading={busy} className="sm:min-w-32">
            Déposer
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <label htmlFor={inputId} className="block text-sm font-medium text-foreground">
          Fichier ({piece.formatsLabel}, {piece.maxSizeLabel} maximum)
        </label>
        <input
          id={inputId}
          type="file"
          accept={piece.formats.join(",")}
          onChange={choose}
          disabled={busy}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-erreur` : undefined}
          className="block w-full text-sm text-foreground file:mr-3 file:rounded-lg file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-medium"
        />
        {error && (
          <p id={`${inputId}-erreur`} role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        {piece.status === "CORRECTION" && piece.reason && <p className="text-sm text-danger">Motif de la demande de correction : {piece.reason}</p>}
        {piece.hint && <p className="text-xs text-muted-foreground">{piece.hint}</p>}
        <p className="text-xs text-muted-foreground" data-testid="piece-scan-notice">
          {scanNotice(null).hint} Votre fichier sera relu par l&apos;équipe du Programme.
        </p>
      </div>
    </Modal>
  );
}

function PieceRow({ piece, space, onChanged }: { piece: RequiredPiece; space: DashboardSpace; onChanged: () => Promise<void> }) {
  const [depositOpen, setDepositOpen] = useState(false);

  return (
    <li className="flex flex-col gap-3 py-3 lg:flex-row lg:items-start lg:justify-between" data-testid={`piece-${piece.code}`}>
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">
          {piece.label}
          {piece.optional && <span className="ml-1 text-xs font-normal text-muted-foreground">(facultatif)</span>}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Badge tone={PIECE_STATUS_TONE[piece.status]} data-testid={`piece-status-${piece.code}`}>
            {piece.reuseLabel && piece.status === "PROVIDED" ? piece.reuseLabel : piece.statusLabel}
          </Badge>
          {piece.document && (
            <span className="min-w-0 truncate text-xs text-muted-foreground">
              {piece.document.originalName} · {formatBytes(piece.document.sizeBytes)} · déposé le {formatDate(piece.submittedAt)}
            </span>
          )}
          {piece.document && (
            <Badge tone={scanNotice(piece.document.scanStatus).tone} title={scanNotice(piece.document.scanStatus).hint} data-testid={`piece-scan-${piece.code}`}>
              {scanNotice(piece.document.scanStatus).label}
            </Badge>
          )}
        </div>
        {piece.status === "CORRECTION" && piece.reason && (
          <p className="mt-1 text-sm text-danger" data-testid={`piece-reason-${piece.code}`}>
            Motif : {piece.reason}
          </p>
        )}
        {piece.hint && piece.status === "TO_SUBMIT" && <p className="mt-1 text-xs text-muted-foreground">{piece.hint}</p>}
        {piece.download && (
          <a href={piece.download.href} download className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline">
            <Download className="h-3.5 w-3.5" aria-hidden /> {piece.download.label}
          </a>
        )}
        <PurposeBox texts={piece.purpose} />
        {piece.lockedReason && (
          <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5" aria-hidden /> {piece.lockedReason}
          </p>
        )}
      </div>
      {piece.canUpload && (
        <div className="flex flex-col gap-1 lg:items-end">
          <Button type="button" size="sm" variant={piece.status === "TO_SUBMIT" || piece.status === "CORRECTION" ? "primary" : "outline"} onClick={() => setDepositOpen(true)}>
            <Upload className="h-4 w-4" aria-hidden />
            {piece.status === "TO_SUBMIT" ? "Déposer" : "Déposer à nouveau"}
          </Button>
          <PieceDepositModal piece={piece} space={space} open={depositOpen} onClose={() => setDepositOpen(false)} onChanged={onChanged} />
          <span className="text-xs text-muted-foreground">
            {piece.formatsLabel} · {piece.maxSizeLabel} maximum
          </span>
        </div>
      )}
    </li>
  );
}

function OfficialRow({ doc }: { doc: OfficialDocument }) {
  return (
    <li className="rounded-xl border border-border p-4" data-testid={`official-${doc.number}`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">{doc.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            N° {doc.number} · délivré le {formatDate(doc.issuedAt)} · {doc.validUntil ? `valable jusqu'au ${formatDate(doc.validUntil)}` : "sans limite de durée"}
          </p>
          <p className="mt-1 text-sm text-foreground [overflow-wrap:anywhere]">{doc.object}</p>
          {doc.status === "REVOKED" && doc.revocationReason && <p className="mt-1 text-xs text-danger">Révoqué : {doc.revocationReason}</p>}
          <p className="mt-1 text-xs text-muted-foreground">
            Code de vérification : <code className="font-mono text-foreground">{formatVerificationCode(doc.verificationCode)}</code>
          </p>
        </div>
        <Badge tone={OFFICIAL_STATUS_TONE[doc.status]} className="self-start" data-testid="official-status">
          {doc.statusLabel}
        </Badge>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <TelechargementProtege href={`/api/v1/documents-officiels/${doc.id}/pdf`} label="Télécharger le PDF" fallbackName={`${doc.number}.pdf`} />
        {doc.hasAttachment && (
          <TelechargementProtege
            href={`/api/v1/documents-officiels/${doc.id}/piece-jointe`}
            label="Pièce signée"
            fallbackName={`${doc.number}-signe.pdf`}
            icon={<FileText className="h-4 w-4" aria-hidden />}
          />
        )}
        <Link href={`/verifier/${encodeURIComponent(doc.verificationCode)}`} className={linkCls}>
          <BadgeCheck className="h-4 w-4" aria-hidden /> Vérifier
        </Link>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Toute personne peut contrôler ce document sur la page de vérification avec son code, sans connexion.
      </p>
    </li>
  );
}

/** Espace « Mes documents » d'un tableau de bord : A consulter, A deposer, Mes documents officiels. */
export function MyDocumentsPage({ space }: { space: DashboardSpace }) {
  const query = useMyDocuments(space);
  const queryClient = useQueryClient();
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["tableau-de-bord", space] });
  };

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (query.error || !query.data) {
    return (
      <EmptyState
        title="Vos documents ne peuvent pas être affichés"
        description={errorMessage(query.error, "Le chargement a échoué.")}
        action={
          <Button type="button" variant="outline" onClick={() => void query.refetch()} loading={query.isFetching}>
            Réessayer
          </Button>
        }
      />
    );
  }
  const data = query.data;
  const issued = data.official.sections.some((s) => s.documents.length > 0) || data.official.others.length > 0;

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Mes documents</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Les documents que le Programme met à votre disposition, les pièces à fournir et les documents officiels délivrés par l&apos;Incubateur.
        </p>
      </div>

      {data.onceMessage && (
        <div className="flex flex-col gap-2 rounded-xl bg-primary-50/40 p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="documents-once-message">
          <p className="font-display text-base font-semibold text-heading">{data.onceMessage}</p>
          {data.purposeSheet && (
            <a href={data.purposeSheet.href} download className={linkCls}>
              <Download className="h-4 w-4" aria-hidden /> {data.purposeSheet.label}
            </a>
          )}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>À consulter</CardTitle>
        </CardHeader>
        <CardContent>
          {data.consult.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun document à consulter pour le moment.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.consult.map((item) => (
                <ConsultRow key={item.code} item={item} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>À déposer</CardTitle>
          <CardDescription>
            PDF pour les pièces administratives, Word ou PDF pour les travaux. Chaque pièce est vérifiée par l&apos;équipe du Programme.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.pieces.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune pièce n&apos;est demandée pour votre profil.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.pieces.map((piece) => (
                <PieceRow key={piece.code} piece={piece} space={space} onChanged={refresh} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {data.studentWorks && (
        <Card id="travaux-etudiants">
          <CardHeader>
            <CardTitle>Travaux de vos étudiants</CardTitle>
            <CardDescription>Plans de recherche, rapports, mémoires et livrables déposés par les étudiants que vous suivez.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.studentWorks.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun travail déposé pour le moment.</p>
            ) : (
              <ul className="divide-y divide-border" data-testid="student-works">
                {data.studentWorks.map((w) => (
                  <li key={w.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        {w.pieceLabel} · {w.studentName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {w.fileName} · déposé le {formatDate(w.submittedAt)} · {w.statusLabel}
                      </p>
                      <p className="text-xs text-muted-foreground">{scanNotice(null).label} : {scanNotice(null).hint}</p>
                    </div>
                    <TelechargementProtege href={w.href} label="Télécharger" fallbackName={w.fileName} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Mes documents officiels</CardTitle>
          <CardDescription>
            Délivrés par l&apos;Incubateur Génération Contenu Local, numérotés, datés et non modifiables. Chacun porte un code et un QR code
            vérifiables sur la page publique{" "}
            <Link href="/verifier" className="font-medium text-primary-700 hover:underline">
              « Vérifier une attestation »
            </Link>
            .
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {data.official.sections.map((section) => (
            <div key={section.kind}>
              <h3 className="text-sm font-semibold text-foreground">{section.label}</h3>
              <PurposeBox texts={section.purpose} />
              {section.documents.length === 0 ? (
                <p className="mt-1 text-sm text-muted-foreground">Pas encore délivré.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {section.documents.map((doc) => (
                    <OfficialRow key={doc.id} doc={doc} />
                  ))}
                </ul>
              )}
            </div>
          ))}
          {data.official.others.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-foreground">Autres documents officiels</h3>
              <ul className="mt-2 space-y-2">
                {data.official.others.map((doc) => (
                  <OfficialRow key={doc.id} doc={doc} />
                ))}
              </ul>
            </div>
          )}
          {!issued && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <FolderOpen className="h-4 w-4" aria-hidden /> Vos documents officiels apparaîtront ici dès leur délivrance.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default MyDocumentsPage;
