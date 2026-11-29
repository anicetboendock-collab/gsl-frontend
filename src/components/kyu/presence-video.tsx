"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Hand, RotateCcw, Video, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiClient, errorMessage } from "@/lib/api-client";
import type { KyuVideoChallenge } from "@/lib/kyu/types";

/**
 * Video de presence (KYU-VID-01 a 06) :
 * - le geste est tire par le serveur et affiche AVANT l'enregistrement ; un
 *   nouveau geste est tire a chaque tentative ;
 * - camera frontale, `MediaRecorder` video seule (`audio: false`), 1280 x 720,
 *   30 i/s, environ 1,5 Mbit/s ; arret automatique a la duree configuree ;
 * - apercu avant validation ; aucun fichier existant ne peut etre choisi.
 */

const MIME_CANDIDATES = ["video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm", "video/mp4;codecs=avc1", "video/mp4"];
const BITRATE = 1_500_000;

export interface RecordedVideo {
  blob: Blob;
  mimeType: "video/webm" | "video/mp4";
  durationMs: number;
  hasAudio: boolean;
  challengeId: string;
}

type State =
  | { name: "idle" }
  | { name: "preparing" }
  | { name: "ready"; challenge: KyuVideoChallenge }
  | { name: "recording"; challenge: KyuVideoChallenge; remaining: number }
  | { name: "review"; challenge: KyuVideoChallenge; video: RecordedVideo; url: string }
  | { name: "error"; message: string };

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
}

export function PresenceVideo({
  durationSeconds,
  maxBytes,
  onAccept,
  busy,
}: {
  durationSeconds: number;
  maxBytes: number;
  onAccept: (video: RecordedVideo) => void | Promise<void>;
  busy?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timers = useRef<number[]>([]);
  const [state, setState] = useState<State>({ name: "idle" });

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(
    () => () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      stopCamera();
    },
    [stopCamera],
  );

  useEffect(() => {
    return () => {
      if (state.name === "review") URL.revokeObjectURL(state.url);
    };
  }, [state]);

  async function prepare() {
    if (!navigator.mediaDevices?.getUserMedia || !pickMime()) {
      setState({
        name: "error",
        message: "Ce navigateur ne permet pas d'enregistrer la vidéo. Utilisez un téléphone récent (Chrome, Safari ou Firefox).",
      });
      return;
    }
    setState({ name: "preparing" });
    try {
      // KYU-VID-06 : un nouveau geste a chaque tentative.
      const challenge = (await apiClient.post<KyuVideoChallenge>("/kyu/demandeur/video/defi")).data!;
      if (!streamRef.current) {
        streamRef.current = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "user" }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        });
      }
      const video = videoRef.current;
      if (video) {
        video.srcObject = streamRef.current;
        video.muted = true;
        await video.play().catch(() => undefined);
      }
      setState({ name: "ready", challenge });
    } catch (error) {
      stopCamera();
      const name = error instanceof DOMException ? error.name : "";
      setState({
        name: "error",
        message:
          name === "NotAllowedError"
            ? "L'accès à la caméra a été refusé. Autorisez la caméra pour ce site, puis réessayez."
            : name
              ? "La caméra frontale n'a pas pu démarrer sur cet appareil."
              : errorMessage(error),
      });
    }
  }

  function record(challenge: KyuVideoChallenge) {
    const stream = streamRef.current;
    const mime = pickMime();
    if (!stream || !mime) return;
    // Defense : aucune piste audio ne doit partir avec la video (KYU-VID-03).
    stream.getAudioTracks().forEach((t) => {
      t.stop();
      stream.removeTrack(t);
    });
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: BITRATE });
    const chunks: Blob[] = [];
    let startedAt = 0;
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstart = () => {
      startedAt = performance.now();
    };
    recorder.onstop = () => {
      const durationMs = Math.round(performance.now() - startedAt);
      const baseType = mime.startsWith("video/mp4") ? "video/mp4" : "video/webm";
      const blob = new Blob(chunks, { type: baseType });
      if (blob.size > maxBytes) {
        setState({ name: "error", message: "La vidéo dépasse la taille maximale autorisée. Recommencez l'enregistrement." });
        return;
      }
      setState({
        name: "review",
        challenge,
        url: URL.createObjectURL(blob),
        video: { blob, mimeType: baseType, durationMs, hasAudio: stream.getAudioTracks().length > 0, challengeId: challenge.challengeId },
      });
      stopCamera();
    };
    recorder.start(250);
    const total = durationSeconds;
    setState({ name: "recording", challenge, remaining: total });
    for (let s = 1; s < total; s++) {
      timers.current.push(window.setTimeout(() => setState((prev) => (prev.name === "recording" ? { ...prev, remaining: total - s } : prev)), s * 1000));
    }
    // KYU-VID-02 : arret automatique a DUREE_VIDEO.
    timers.current.push(
      window.setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, total * 1000),
    );
  }

  function retry() {
    if (state.name === "review") URL.revokeObjectURL(state.url);
    void prepare();
  }

  const cameraVisible = state.name === "ready" || state.name === "recording" || state.name === "preparing";

  return (
    <div
      className="space-y-3"
      data-testid="presence-video"
      data-state={state.name}
      data-duration-ms={state.name === "review" ? state.video.durationMs : undefined}
      data-audio-tracks={state.name === "review" ? (state.video.hasAudio ? 1 : 0) : undefined}
    >
      {(state.name === "ready" || state.name === "recording" || state.name === "review") && (
        <div className="flex items-center gap-3 rounded-xl bg-primary-50 p-4" data-testid="gesture">
          <Hand className="h-8 w-8 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary-700">Geste demandé</p>
            <p className="font-display text-lg font-bold text-foreground">{state.challenge.gestureLabel}</p>
          </div>
        </div>
      )}

      <div className={cameraVisible || state.name === "review" ? "relative mx-auto max-w-md overflow-hidden rounded-xl bg-foreground/90" : "hidden"}>
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={cameraVisible ? "block aspect-video w-full -scale-x-100 object-cover" : "hidden"}
          aria-label="Aperçu de la caméra frontale"
        />
        {state.name === "recording" && (
          <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-danger px-3 py-1 text-sm font-semibold text-white" role="status">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> Enregistrement… {state.remaining} s
          </div>
        )}
        {state.name === "review" && (
          <video
            src={state.url}
            controls
            playsInline
            controlsList="nodownload noremoteplayback"
            disablePictureInPicture
            className="block aspect-video w-full"
            aria-label="Aperçu de la vidéo enregistrée"
          />
        )}
      </div>

      {state.name === "idle" && (
        <div className="rounded-xl border border-dashed border-border bg-surface-muted/40 p-4 text-sm text-muted-foreground">
          <p>
            Un geste vous sera indiqué juste avant l&apos;enregistrement. Placez votre visage dans l&apos;image, bien éclairé, sans
            lunettes de soleil ni couvre-chef. L&apos;enregistrement dure {durationSeconds} secondes et s&apos;arrête seul ; aucun son
            n&apos;est enregistré.
          </p>
          <Button type="button" className="mt-3" onClick={() => void prepare()}>
            <Video className="h-4 w-4" /> Activer la caméra frontale
          </Button>
        </div>
      )}

      {state.name === "ready" && (
        <Button type="button" onClick={() => record(state.challenge)}>
          <Video className="h-4 w-4" /> Démarrer l&apos;enregistrement ({durationSeconds} s)
        </Button>
      )}

      {state.name === "review" && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Vérifiez que votre visage est visible et que le geste est bien exécuté. Durée : {(state.video.durationMs / 1000).toFixed(1).replace(".", ",")} s,
            sans son.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" loading={busy} onClick={() => void onAccept(state.video)}>
              <Check className="h-4 w-4" /> Valider cette vidéo
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={retry}>
              <RotateCcw className="h-4 w-4" /> Recommencer (nouveau geste)
            </Button>
          </div>
        </div>
      )}

      {state.name === "error" && (
        <div role="alert" className="rounded-xl bg-danger/5 p-4 text-sm text-danger">
          <p className="flex items-start gap-2">
            <VideoOff className="mt-0.5 h-4 w-4 shrink-0" />
            {state.message}
          </p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void prepare()}>
            Réessayer
          </Button>
        </div>
      )}
    </div>
  );
}
