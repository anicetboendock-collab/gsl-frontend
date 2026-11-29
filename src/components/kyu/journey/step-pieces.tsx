"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { currentAcademicYear } from "@/lib/kyu/labels";
import { uploadErrorHelp, uploadPiece } from "@/lib/kyu/upload";
import type { KyuApplicantDossier, KyuApplicantPiece, KyuConfiguration, PieceKind } from "@/lib/kyu/types";
import { IssueList, StepIntro } from "@/components/kyu/journey/common";
import { ApplicantPiecePreview, PieceSlot, UploadProgress } from "@/components/kyu/piece-slot";
import { PresenceVideo } from "@/components/kyu/presence-video";

export function findPiece(dossier: KyuApplicantDossier, kind: PieceKind, slot = 1): KyuApplicantPiece | undefined {
  return dossier.pieces.find((p) => p.kind === kind && p.slot === slot);
}

const canEdit = (dossier: KyuApplicantDossier, kind: PieceKind) => dossier.editablePieces.includes(kind);

/** Etape 3 : recto et verso de la piece d'identite, camera seule (KYU-CAP-01). */
export function StepIdDocument({ dossier, config, onUploaded }: { dossier: KyuApplicantDossier; config: KyuConfiguration; onUploaded: () => void }) {
  return (
    <div className="space-y-5">
      <StepIntro title="Étape 3 : Photo de la pièce d'identité">
        Photographiez le recto puis le verso de la pièce déclarée à l&apos;étape 2, avec la caméra arrière, sans flash, la pièce posée à plat
        sur un fond uni. Une photo floue, sombre ou avec reflets est refusée sur l&apos;appareil : vous pouvez recommencer autant de fois
        que nécessaire.
      </StepIntro>
      <IssueList issues={dossier.steps[2]?.issues ?? []} />
      <div className="grid gap-4 lg:grid-cols-2">
        <PieceSlot kind="ID_FRONT" title="Recto de la pièce" piece={findPiece(dossier, "ID_FRONT")} editable={canEdit(dossier, "ID_FRONT")} config={config} onUploaded={onUploaded} />
        <PieceSlot kind="ID_BACK" title="Verso de la pièce" piece={findPiece(dossier, "ID_BACK")} editable={canEdit(dossier, "ID_BACK")} config={config} onUploaded={onUploaded} />
      </div>
    </div>
  );
}

/** Etape 4 : video de presence avec le geste tire par le serveur (KYU-VID-01 a 06). */
export function VideoSlot({ dossier, config, onUploaded }: { dossier: KyuApplicantDossier; config: KyuConfiguration; onUploaded: () => void }) {
  const { push } = useToast();
  const piece = findPiece(dossier, "VIDEO");
  const editable = canEdit(dossier, "VIDEO");
  const [recording, setRecording] = useState(!piece);
  const [progress, setProgress] = useState<{ ratio: number; phase: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="min-w-0 space-y-3 rounded-xl border border-border p-4" data-testid="piece-VIDEO-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-foreground">Vidéo de présence</p>
        {piece ? <Badge tone="success">Enregistrée</Badge> : <Badge tone="muted">À fournir</Badge>}
      </div>
      {piece && !recording && (
        <div className="space-y-2">
          <ApplicantPiecePreview piece={piece} />
          {piece.gestureLabel && <p className="text-xs text-muted-foreground">Geste demandé : {piece.gestureLabel}</p>}
          {editable && (
            <Button type="button" size="sm" variant="outline" onClick={() => setRecording(true)}>
              Recommencer la vidéo
            </Button>
          )}
        </div>
      )}
      {editable && recording && (
        <PresenceVideo
          durationSeconds={config.videoDurationSeconds}
          maxBytes={config.maxFileSizeBytes}
          busy={!!progress}
          onAccept={async (video) => {
            setError(null);
            setProgress({ ratio: 0, phase: "hash" });
            try {
              await uploadPiece({
                kind: "VIDEO",
                blob: video.blob,
                mimeType: video.mimeType,
                challengeId: video.challengeId,
                declaredDurationMs: video.durationMs,
                declaredHasAudio: video.hasAudio,
                onProgress: (ratio, phase) => setProgress({ ratio, phase }),
              });
              push({ title: "Vidéo enregistrée", variant: "success" });
              setRecording(false);
              onUploaded();
            } catch (e) {
              setError(uploadErrorHelp(e));
            } finally {
              setProgress(null);
            }
          }}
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

export function StepPresence({ dossier, config, onUploaded }: { dossier: KyuApplicantDossier; config: KyuConfiguration; onUploaded: () => void }) {
  return (
    <div className="space-y-5">
      <StepIntro title="Étape 4 : Vidéo de présence">
        Une vidéo de {config.videoDurationSeconds} secondes avec la caméra frontale prouve que vous êtes bien la personne de la pièce
        d&apos;identité. Un geste vous est demandé au hasard ; il change à chaque tentative.
      </StepIntro>
      <IssueList issues={dossier.steps[3]?.issues ?? []} />
      <VideoSlot dossier={dossier} config={config} onUploaded={onUploaded} />
    </div>
  );
}

function previousYear(year: string, back: number): string {
  const start = Number(year.slice(0, 4)) - back;
  return `${start}-${start + 1}`;
}

/** Releves de cotes : un document par annee anterieure du cycle, avec son annee academique. */
export function TranscriptSlots({ dossier, config, onUploaded }: { dossier: KyuApplicantDossier; config: KyuConfiguration; onUploaded: () => void }) {
  const required = dossier.academic.transcriptsRequired;
  const base = dossier.academic.academicYear || currentAcademicYear();
  const [years, setYears] = useState<Record<number, string>>({});
  if (!required) {
    return (
      <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground" data-testid="transcripts-need-level">
        Choisissez d&apos;abord votre niveau (année terminale) à l&apos;étape 5 : il détermine le nombre de relevés de cotes à fournir.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Votre niveau exige {required} relevé{required > 1 ? "s" : ""} de cotes : un par année antérieure du cycle (photo ou PDF).
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: required }, (_, i) => i + 1).map((slot) => {
          const piece = findPiece(dossier, "TRANSCRIPT", slot);
          const year = years[slot] ?? piece?.academicYear ?? previousYear(base, slot);
          return (
            <div key={slot} className="min-w-0 space-y-2">
              <label className="block text-sm font-medium text-foreground" htmlFor={`transcript-year-${slot}`}>
                Année académique du relevé n° {slot}
              </label>
              <Input
                id={`transcript-year-${slot}`}
                value={year}
                maxLength={9}
                placeholder="AAAA-AAAA"
                disabled={!canEdit(dossier, "TRANSCRIPT")}
                onChange={(e) => setYears((y) => ({ ...y, [slot]: e.target.value }))}
              />
              <PieceSlot
                kind="TRANSCRIPT"
                slot={slot}
                title={`Relevé de cotes n° ${slot}`}
                piece={piece}
                editable={canEdit(dossier, "TRANSCRIPT")}
                config={config}
                allowPdf
                academicYear={year}
                onUploaded={onUploaded}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AttestationSlots({ dossier, config, onUploaded }: { dossier: KyuApplicantDossier; config: KyuConfiguration; onUploaded: () => void }) {
  const page2 = findPiece(dossier, "ATTESTATION", 2);
  const [showPage2, setShowPage2] = useState(!!page2);
  const max = config.pieceKinds.ATTESTATION?.maxSlots ?? 2;
  return (
    <div className="space-y-3">
      <div className="grid gap-4 lg:grid-cols-2">
        <PieceSlot
          kind="ATTESTATION"
          slot={1}
          title="Attestation de fréquentation (page 1)"
          piece={findPiece(dossier, "ATTESTATION", 1)}
          editable={canEdit(dossier, "ATTESTATION")}
          config={config}
          allowPdf
          onUploaded={onUploaded}
        />
        {showPage2 && max > 1 && (
          <PieceSlot
            kind="ATTESTATION"
            slot={2}
            title="Attestation de fréquentation (page 2)"
            piece={page2}
            editable={canEdit(dossier, "ATTESTATION")}
            config={config}
            allowPdf
            onUploaded={onUploaded}
          />
        )}
      </div>
      {!showPage2 && max > 1 && canEdit(dossier, "ATTESTATION") && (
        <Button type="button" variant="ghost" size="sm" onClick={() => setShowPage2(true)}>
          <Plus className="h-4 w-4" /> Ajouter une deuxième page (photo)
        </Button>
      )}
    </div>
  );
}

/** Etape 6 : carte d'etudiant (camera seule), attestation et releves (camera ou PDF). */
export function StepLegitimacy({ dossier, config, onUploaded }: { dossier: KyuApplicantDossier; config: KyuConfiguration; onUploaded: () => void }) {
  return (
    <div className="space-y-6">
      <StepIntro title="Étape 6 : Légitimité étudiante">
        Carte d&apos;étudiant (recto et verso, par la caméra), attestation de fréquentation de l&apos;année en cours mentionnant l&apos;année
        terminale, et relevés de cotes des années antérieures du cycle.
      </StepIntro>
      <IssueList issues={dossier.steps[5]?.issues ?? []} />
      <section className="space-y-3" data-testid="student-card-section">
        <h3 className="font-semibold text-foreground">Carte d&apos;étudiant</h3>
        <div className="grid gap-4 lg:grid-cols-2">
          <PieceSlot
            kind="STUDENT_CARD_FRONT"
            title="Recto de la carte"
            piece={findPiece(dossier, "STUDENT_CARD_FRONT")}
            editable={canEdit(dossier, "STUDENT_CARD_FRONT")}
            config={config}
            onUploaded={onUploaded}
          />
          <PieceSlot
            kind="STUDENT_CARD_BACK"
            title="Verso de la carte"
            piece={findPiece(dossier, "STUDENT_CARD_BACK")}
            editable={canEdit(dossier, "STUDENT_CARD_BACK")}
            config={config}
            onUploaded={onUploaded}
          />
        </div>
      </section>
      <section className="space-y-3">
        <h3 className="font-semibold text-foreground">Attestation de fréquentation</h3>
        <AttestationSlots dossier={dossier} config={config} onUploaded={onUploaded} />
      </section>
      <section className="space-y-3">
        <h3 className="font-semibold text-foreground">Relevés de cotes</h3>
        <TranscriptSlots dossier={dossier} config={config} onUploaded={onUploaded} />
      </section>
    </div>
  );
}
