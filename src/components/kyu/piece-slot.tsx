"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileText, Camera, FileUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatBytes, formatDateTime } from "@/lib/kyu/labels";
import { uploadErrorHelp, uploadPiece } from "@/lib/kyu/upload";
import type { KyuApplicantPiece, KyuConfiguration, PieceKind } from "@/lib/kyu/types";
import { DocumentCamera, ID1_ASPECT, A4_PORTRAIT_ASPECT } from "@/components/kyu/document-camera";

/** Apercu d'une piece du demandeur : lue en memoire puis affichee en `blob:` (jamais d'URL d'API dans le DOM). */
export function ApplicantPiecePreview({ piece, className }: { piece: KyuApplicantPiece; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let revoked = false;
    let objectUrl: string | null = null;
    if (piece.mimeType === "application/pdf") return;
    apiClient
      .getBlob(`/kyu/demandeur/pieces/${piece.id}/contenu`)
      .then(({ blob }) => {
        if (revoked) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => setFailed(true));
    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [piece.id, piece.mimeType]);

  if (piece.mimeType === "application/pdf") {
    return (
      <div className={cn("flex items-center gap-2 rounded-lg border border-border bg-surface-muted/50 p-3 text-sm", className)}>
        <FileText className="h-5 w-5 shrink-0 text-primary" />
        <span className="min-w-0 truncate">
          PDF{piece.pageCount ? ` · ${piece.pageCount} page${piece.pageCount > 1 ? "s" : ""}` : ""} · {formatBytes(piece.sizeBytes)}
        </span>
      </div>
    );
  }
  if (failed) return <p className={cn("text-xs text-muted-foreground", className)}>Aperçu indisponible.</p>;
  if (!url) return <div className={cn("flex h-24 items-center justify-center rounded-lg bg-surface-muted", className)}><Loader2 className="h-4 w-4 animate-spin" /></div>;
  if (piece.mimeType.startsWith("video/")) {
    return (
      <video
        src={url}
        controls
        playsInline
        controlsList="nodownload"
        disablePictureInPicture
        className={cn("w-full max-w-xs rounded-lg bg-foreground", className)}
        aria-label="Vidéo de présence enregistrée"
      />
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="Pièce enregistrée" draggable={false} className={cn("max-h-40 w-auto rounded-lg border border-border object-contain", className)} />;
}

export function UploadProgress({ ratio, phase }: { ratio: number; phase: string }) {
  const label =
    phase === "hash" ? "Préparation…" : phase === "finalize" ? "Vérification par le serveur…" : phase === "retry" ? "Connexion perdue, nouvelle tentative…" : "Envoi…";
  return (
    <div className="space-y-1" role="status" aria-live="polite">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span>{Math.round(ratio * 100)} %</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.round(ratio * 100)}%` }} />
      </div>
    </div>
  );
}

/**
 * Un emplacement de piece : apercu de la piece enregistree, capture camera
 * (toujours) et, pour l'attestation et les releves seulement, PDF (spec §6).
 */
export function PieceSlot({
  kind,
  slot = 1,
  title,
  piece,
  editable,
  config,
  allowPdf = false,
  aspect,
  academicYear,
  onUploaded,
  testId,
}: {
  kind: PieceKind;
  slot?: number;
  title: string;
  piece?: KyuApplicantPiece;
  editable: boolean;
  config: KyuConfiguration;
  allowPdf?: boolean;
  aspect?: number;
  /** Releve de cotes : annee academique obligatoire avant l'envoi. */
  academicYear?: string;
  onUploaded: () => void;
  testId?: string;
}) {
  const { push } = useToast();
  const [capturing, setCapturing] = useState(false);
  const [progress, setProgress] = useState<{ ratio: number; phase: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const needsYear = kind === "TRANSCRIPT";
  const yearOk = !needsYear || /^\d{4}-\d{4}$/.test(academicYear ?? "");

  async function send(blob: Blob, mimeType: "image/jpeg" | "application/pdf") {
    setError(null);
    setProgress({ ratio: 0, phase: "hash" });
    try {
      await uploadPiece({
        kind,
        slot,
        blob,
        mimeType,
        academicYear: needsYear ? academicYear : undefined,
        onProgress: (ratio, phase) => setProgress({ ratio, phase }),
      });
      push({ title: `${title} enregistrée`, variant: "success" });
      setCapturing(false);
      onUploaded();
    } catch (e) {
      setError(uploadErrorHelp(e));
    } finally {
      setProgress(null);
    }
  }

  async function onPdf(file: File | undefined) {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    const isPdf = String.fromCharCode(...head) === "%PDF-";
    if (!isPdf || (file.type && file.type !== "application/pdf")) {
      setError("Seuls les fichiers PDF sont acceptés pour ce document (ou une photo prise avec la caméra).");
      return;
    }
    if (file.size > config.maxFileSizeBytes) {
      setError(`Fichier trop volumineux : ${formatBytes(config.maxFileSizeBytes)} au plus.`);
      return;
    }
    await send(file, "application/pdf");
  }

  return (
    <div className="min-w-0 space-y-3 rounded-xl border border-border p-4" data-testid={testId ?? `piece-${kind}-${slot}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-foreground">{title}</p>
        {piece ? (
          <Badge tone="success">
            <CheckCircle2 className="h-3 w-3" /> Enregistrée
          </Badge>
        ) : (
          <Badge tone="muted">À fournir</Badge>
        )}
      </div>

      {piece && !capturing && (
        <div className="space-y-1">
          <ApplicantPiecePreview piece={piece} />
          <p className="text-xs text-muted-foreground">
            Envoyée le {formatDateTime(piece.uploadedAt)}
            {piece.academicYear ? ` · année ${piece.academicYear}` : ""}
          </p>
        </div>
      )}

      {editable && !capturing && !progress && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={piece ? "outline" : "primary"} size="sm" disabled={!yearOk} onClick={() => setCapturing(true)}>
            <Camera className="h-4 w-4" /> {piece ? "Reprendre la capture" : "Prendre en photo"}
          </Button>
          {allowPdf && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf"
                className="sr-only"
                id={`pdf-${kind}-${slot}`}
                onChange={(e) => void onPdf(e.target.files?.[0])}
                disabled={!yearOk}
              />
              <Button type="button" variant="outline" size="sm" disabled={!yearOk} onClick={() => fileRef.current?.click()}>
                <FileUp className="h-4 w-4" /> Joindre un PDF
              </Button>
            </>
          )}
          {needsYear && !yearOk && <p className="w-full text-xs text-muted-foreground">Indiquez d&apos;abord l&apos;année académique du relevé.</p>}
        </div>
      )}

      {editable && capturing && (
        <DocumentCamera
          busy={!!progress}
          label={title}
          aspect={aspect ?? (kind === "ATTESTATION" || kind === "TRANSCRIPT" ? A4_PORTRAIT_ASPECT : ID1_ASPECT)}
          minResolution={config.minPieceResolutionPx}
          maxBytes={config.maxFileSizeBytes}
          onAccept={(img) => send(img.blob, "image/jpeg")}
          onCancel={() => setCapturing(false)}
        />
      )}

      {progress && <UploadProgress ratio={progress.ratio} phase={progress.phase} />}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
