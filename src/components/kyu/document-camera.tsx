"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Camera, CameraOff, RotateCcw, Check, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { analyzeCapture, DEFAULT_QUALITY_THRESHOLDS, type QualityReport, type Region } from "@/lib/kyu/image-quality";

/**
 * Capture d'une piece par la camera, et uniquement par elle (KYU-CAP-01) :
 * `getUserMedia` + `<canvas>`, jamais de `<input type="file">` ni d'attribut
 * `capture` (qui ouvrirait aussi la galerie sur certains telephones).
 *
 * - cadre de positionnement aux proportions de la piece (KYU-CAP-02 ; carte ID-1 85,6 x 54 mm) ;
 * - controle de nettete, luminosite et reflets dans le cadre avant d'accepter la photo (KYU-CAP-03) ;
 * - resolution minimale sur le grand cote, sinon message recommandant un telephone (KYU-CAP-04) ;
 * - JPEG qualite 0,85 ; reprises illimitees (KYU-CAP-05).
 */

export const ID1_ASPECT = 85.6 / 54;
export const A4_PORTRAIT_ASPECT = 210 / 297;

type State =
  | { name: "idle" }
  | { name: "starting" }
  | { name: "live"; width: number; height: number }
  | { name: "rejected"; report: QualityReport }
  | { name: "review"; blob: Blob; url: string; width: number; height: number }
  | { name: "error"; message: string; lowResolution?: boolean };

export interface CapturedImage {
  blob: Blob;
  width: number;
  height: number;
}

const JPEG_QUALITY = 0.85;

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Compression JPEG impossible."))), "image/jpeg", JPEG_QUALITY),
  );
}

/** Region du cadre (en pixels de la video) : cadre centre occupant 84 % du cote limitant. */
export function frameRegion(videoW: number, videoH: number, aspect: number, fill = 0.84): Region {
  let width = videoW * fill;
  let height = width / aspect;
  if (height > videoH * fill) {
    height = videoH * fill;
    width = height * aspect;
  }
  return { x: (videoW - width) / 2, y: (videoH - height) / 2, width, height };
}

export function DocumentCamera({
  label,
  aspect = ID1_ASPECT,
  facingMode = "environment",
  minResolution,
  maxBytes,
  onAccept,
  onCancel,
  busy,
}: {
  label: string;
  aspect?: number;
  facingMode?: "environment" | "user";
  minResolution: number;
  maxBytes: number;
  onAccept: (image: CapturedImage) => void | Promise<void>;
  onCancel?: () => void;
  busy?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<State>({ name: "idle" });
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  useEffect(() => {
    return () => {
      if (state.name === "review") URL.revokeObjectURL(state.url);
    };
  }, [state]);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState({
        name: "error",
        message:
          "Ce navigateur ne permet pas d'utiliser la caméra. Ouvrez la plateforme sur un téléphone récent (Chrome, Safari ou Firefox), en HTTPS.",
      });
      return;
    }
    setState({ name: "starting" });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: facingMode }, width: { ideal: 4096 }, height: { ideal: 2160 } },
      });
      streamRef.current = stream;
      const settings = stream.getVideoTracks()[0]?.getSettings() ?? {};
      const width = settings.width ?? 0;
      const height = settings.height ?? 0;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }
      const w = width || video?.videoWidth || 0;
      const h = height || video?.videoHeight || 0;
      if (Math.max(w, h) < minResolution) {
        stop();
        setState({
          name: "error",
          lowResolution: true,
          message: `La caméra de cet appareil fournit ${w} × ${h} pixels, en dessous du minimum de ${minResolution} pixels exigé sur le grand côté. Utilisez de préférence un téléphone : sa caméra arrière atteint cette résolution.`,
        });
        return;
      }
      setDims({ w, h });
      setState({ name: "live", width: w, height: h });
    } catch (error) {
      stop();
      const name = error instanceof DOMException ? error.name : "";
      setState({
        name: "error",
        message:
          name === "NotAllowedError"
            ? "L'accès à la caméra a été refusé. Autorisez la caméra pour ce site dans les réglages du navigateur, puis réessayez."
            : name === "NotFoundError" || name === "OverconstrainedError"
              ? "Aucune caméra utilisable n'a été trouvée sur cet appareil. Utilisez un téléphone avec une caméra arrière."
              : "La caméra n'a pas pu démarrer. Fermez les autres applications qui l'utilisent puis réessayez.",
      });
    }
  }

  async function shoot() {
    const video = videoRef.current;
    if (!video || state.name !== "live") return;
    const w = video.videoWidth || state.width;
    const h = video.videoHeight || state.height;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);

    const report = analyzeCapture(canvas, frameRegion(w, h, aspect), DEFAULT_QUALITY_THRESHOLDS);
    if (!report.ok) {
      setState({ name: "rejected", report });
      return;
    }
    let blob = await canvasToJpeg(canvas);
    // Au-dela de la taille maximale : reduction progressive, sans descendre sous la resolution minimale.
    let scaled = canvas;
    while (blob.size > maxBytes) {
      const factor = 0.85;
      const nw = Math.round(scaled.width * factor);
      const nh = Math.round(scaled.height * factor);
      if (Math.max(nw, nh) < minResolution) break;
      const next = document.createElement("canvas");
      next.width = nw;
      next.height = nh;
      next.getContext("2d")!.drawImage(scaled, 0, 0, nw, nh);
      scaled = next;
      blob = await canvasToJpeg(scaled);
    }
    if (blob.size > maxBytes) {
      setState({ name: "error", message: "La photo dépasse la taille maximale autorisée. Reprenez-la sur un fond uni." });
      return;
    }
    stop();
    setState({ name: "review", blob, url: URL.createObjectURL(blob), width: scaled.width, height: scaled.height });
  }

  function retake() {
    if (state.name === "review") URL.revokeObjectURL(state.url);
    if (streamRef.current && state.name === "rejected") {
      setState({ name: "live", width: videoRef.current?.videoWidth ?? 0, height: videoRef.current?.videoHeight ?? 0 });
      return;
    }
    void start();
  }

  const live = state.name === "live" || state.name === "rejected" || state.name === "starting";
  const videoAspect = dims && dims.h ? dims.w / dims.h : 4 / 3;
  const widthLimited = aspect >= videoAspect;

  return (
    <div className="space-y-3" data-testid="camera-capture" data-state={state.name}>
      <div
        className={cn(
          "relative overflow-hidden rounded-xl bg-foreground/90",
          state.name === "idle" || state.name === "error" ? "hidden" : "block",
        )}
        style={{ aspectRatio: state.name === "review" ? `${state.width} / ${state.height}` : `${videoAspect}` }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={cn("h-full w-full object-contain", live ? "block" : "hidden")}
          aria-label={`Aperçu de la caméra : ${label}`}
        />
        {live && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
            <div
              className="rounded-xl border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
              style={{
                aspectRatio: `${aspect}`,
                width: widthLimited ? "84%" : "auto",
                height: widthLimited ? "auto" : "84%",
              }}
            />
          </div>
        )}
        {state.name === "review" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={state.url} alt={`Photo prise : ${label}`} className="h-full w-full object-contain" />
        )}
      </div>

      {state.name === "idle" && (
        <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-border bg-surface-muted/40 p-4">
          <p className="text-sm text-muted-foreground">
            Placez la pièce à plat, bien éclairée, dans le cadre affiché. La photo est prise par la caméra de l&apos;appareil : aucun fichier
            de la galerie n&apos;est accepté.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void start()}>
              <Camera className="h-4 w-4" /> Activer la caméra
            </Button>
            {onCancel && (
              <Button type="button" variant="ghost" onClick={onCancel}>
                Annuler
              </Button>
            )}
          </div>
        </div>
      )}

      {state.name === "error" && (
        <div role="alert" className="rounded-xl bg-danger/5 p-4 text-sm text-danger">
          <p className="flex items-start gap-2">
            {state.lowResolution ? <Smartphone className="mt-0.5 h-4 w-4 shrink-0" /> : <CameraOff className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{state.message}</span>
          </p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void start()}>
            Réessayer
          </Button>
        </div>
      )}

      {state.name === "rejected" && (
        <div role="alert" data-testid="quality-rejected" className="rounded-xl bg-warning/10 p-4 text-sm">
          <p className="flex items-center gap-2 font-medium text-foreground">
            <AlertTriangle className="h-4 w-4 text-warning" /> Photo refusée : elle ne serait pas lisible par le vérificateur.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            {state.report.problems.map((p) => (
              <li key={p.code}>{p.message}</li>
            ))}
          </ul>
        </div>
      )}

      {(state.name === "live" || state.name === "rejected") && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void shoot()}>
            <Camera className="h-4 w-4" /> Prendre la photo
          </Button>
          {onCancel && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                stop();
                onCancel();
              }}
            >
              Annuler
            </Button>
          )}
        </div>
      )}

      {state.name === "review" && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            loading={busy}
            onClick={() => void onAccept({ blob: state.blob, width: state.width, height: state.height })}
          >
            <Check className="h-4 w-4" /> Utiliser cette photo
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={retake}>
            <RotateCcw className="h-4 w-4" /> Reprendre
          </Button>
        </div>
      )}
    </div>
  );
}
