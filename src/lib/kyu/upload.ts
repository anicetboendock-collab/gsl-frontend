"use client";

import { apiClient, ApiClientError } from "@/lib/api-client";
import type { KyuApplicantPiece, KyuUploadStatus, PieceKind } from "@/lib/kyu/types";

/**
 * Televersement resumable des pieces KYU (contrat §5, KYU-CAP-06).
 *
 * 1. SHA-256 du fichier complet calcule sur l'appareil (WebCrypto) ;
 * 2. ouverture (`POST /kyu/demandeur/televersements`) ;
 * 3. envoi des morceaux de `chunkSize` (512 Kio), chacun avec son empreinte
 *    `X-Chunk-Sha256`, en reessayant avec un delai croissant ; apres une
 *    coupure, l'etat du serveur (`receivedChunks`) dit ce qui reste a envoyer ;
 * 4. finalisation : le serveur verifie empreinte, type reel, resolution,
 *    duree de la video et antivirus.
 */

export async function sha256Hex(data: Blob | ArrayBuffer): Promise<string> {
  const buffer = data instanceof Blob ? await data.arrayBuffer() : data;
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export interface UploadRequest {
  kind: PieceKind;
  blob: Blob;
  mimeType: "image/jpeg" | "application/pdf" | "video/mp4" | "video/webm";
  slot?: number;
  academicYear?: string;
  challengeId?: string;
  declaredDurationMs?: number;
  declaredHasAudio?: boolean;
  /** Avancement 0-1. */
  onProgress?: (ratio: number, phase: "hash" | "upload" | "finalize" | "retry") => void;
  signal?: AbortSignal;
}

const MAX_ATTEMPTS = 6;

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("Envoi annulé.", "AbortError"));
    });
  });
}

/** Attend le retour du reseau si le navigateur se sait hors ligne. */
function waitOnline(signal?: AbortSignal) {
  if (typeof navigator === "undefined" || navigator.onLine) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const done = () => {
      window.removeEventListener("online", done);
      resolve();
    };
    window.addEventListener("online", done);
    signal?.addEventListener("abort", () => reject(new DOMException("Envoi annulé.", "AbortError")));
  });
}

/** Erreur definitive (4xx metier) : inutile de reessayer. */
function isFatal(error: unknown): boolean {
  return error instanceof ApiClientError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429;
}

async function withRetry<T>(fn: () => Promise<T>, onRetry: () => void, signal?: AbortSignal): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (error) {
      if (signal?.aborted || isFatal(error) || ++attempt >= MAX_ATTEMPTS) throw error;
      onRetry();
      await waitOnline(signal);
      // 1 s, 2 s, 4 s, 8 s, 16 s (+ alea) : laisse le reseau mobile revenir sans saturer le serveur.
      // 429 (limite de requetes par minute, API-03) : attendre au moins 15 s que la fenetre glisse.
      const rateLimited = error instanceof ApiClientError && error.status === 429;
      await sleep(Math.max(1000 * 2 ** (attempt - 1), rateLimited ? 15_000 : 0) + Math.random() * 300, signal);
    }
  }
}

export async function uploadPiece(req: UploadRequest): Promise<KyuApplicantPiece> {
  const { blob, onProgress, signal } = req;
  onProgress?.(0, "hash");
  const sha256 = await sha256Hex(blob);

  const init = await withRetry(() => apiClient.post<KyuUploadStatus>("/kyu/demandeur/televersements", {
    kind: req.kind,
    slot: req.slot,
    academicYear: req.academicYear,
    sizeBytes: blob.size,
    sha256,
    mimeType: req.mimeType,
    challengeId: req.challengeId,
    declaredDurationMs: req.declaredDurationMs,
    declaredHasAudio: req.declaredHasAudio,
  }), () => onProgress?.(0, "retry"), signal);
  const status = init.data!;
  const { uploadId, chunkSize, totalChunks } = status;
  const received = new Set(status.receivedChunks);
  const report = () => onProgress?.(received.size / totalChunks, "upload");
  report();

  const refreshReceived = async () => {
    const res = await apiClient.get<KyuUploadStatus>(`/kyu/demandeur/televersements/${uploadId}`);
    res.data?.receivedChunks.forEach((i) => received.add(i));
  };

  for (let pass = 0; pass < 3 && received.size < totalChunks; pass++) {
    for (let index = 0; index < totalChunks; index++) {
      if (received.has(index)) continue;
      const chunk = blob.slice(index * chunkSize, Math.min(blob.size, (index + 1) * chunkSize));
      const chunkHash = await sha256Hex(chunk);
      await withRetry(
        async () => {
          await apiClient.putBinary(`/kyu/demandeur/televersements/${uploadId}/morceaux/${index}`, chunk, { "X-Chunk-Sha256": chunkHash }, signal);
        },
        () => {
          onProgress?.(received.size / totalChunks, "retry");
          // Reprise : le serveur a peut-etre recu le morceau avant la coupure.
          void refreshReceived().catch(() => undefined);
        },
        signal,
      );
      received.add(index);
      report();
    }
    await withRetry(refreshReceived, () => onProgress?.(received.size / totalChunks, "retry"), signal);
  }

  onProgress?.(1, "finalize");
  const piece = await withRetry(
    () => apiClient.post<KyuApplicantPiece>(`/kyu/demandeur/televersements/${uploadId}/finalisation`),
    () => onProgress?.(1, "retry"),
    signal,
  );
  return piece.data!;
}

/** Messages d'aide pour les refus du serveur a la finalisation (contrat §5). */
export function uploadErrorHelp(error: unknown): string {
  if (!(error instanceof ApiClientError)) return "L'envoi a échoué. Vérifiez votre connexion puis réessayez : il reprendra où il s'est arrêté.";
  switch (error.code) {
    case "KYU_RESOLUTION_TOO_LOW":
      return "Résolution insuffisante. Utilisez un téléphone dont la caméra arrière atteint la résolution demandée.";
    case "KYU_VIDEO_INVALID":
      return "La vidéo n'a pas pu être acceptée (durée ou piste audio). Recommencez l'enregistrement.";
    case "KYU_FILE_QUARANTINED":
      return "Le fichier a été bloqué par l'analyse antivirus. Recommencez la capture.";
    case "KYU_CHALLENGE_INVALID":
      return "Le geste demandé a expiré ou a déjà servi. Recommencez avec un nouveau geste.";
    case "PAYLOAD_TOO_LARGE":
      return "Fichier trop volumineux (3 Mo au plus).";
    case "KYU_FILE_TYPE_NOT_ALLOWED":
    case "KYU_FILE_TYPE_MISMATCH":
      return "Type de fichier refusé pour cette pièce.";
    default:
      return error.message;
  }
}
