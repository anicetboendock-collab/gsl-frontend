"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import {
  MIN_MOTIF_LENGTH,
  applicationReviewSchema,
  motifError,
  motifRequired,
  parseScore,
  problemReviewSchema,
  reviewOptions,
  scoreError,
  type ReviewKind,
} from "@/lib/review-decision";

/**
 * Décision de revue d'une candidature ou d'une problématique, en modale.
 * Les valeurs envoyées gardent le format de l'API existante :
 * candidature `{ decision, decisionComment, score? }`, problématique `{ decision, comment }`.
 */
export function ReviewDecisionModal({
  kind,
  open,
  onClose,
  onSubmit,
  currentScore,
}: {
  kind: ReviewKind;
  open: boolean;
  onClose: () => void;
  onSubmit: (values: Record<string, unknown>) => Promise<void>;
  currentScore?: number | null;
}) {
  const options = reviewOptions(kind);
  const [decision, setDecision] = useState("UNDER_REVIEW");
  const [motif, setMotif] = useState("");
  const [score, setScore] = useState("");
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setDecision("UNDER_REVIEW");
      setMotif("");
      setScore(currentScore != null ? String(currentScore) : "");
      setTouched(false);
    }
  }, [open, currentScore]);

  const motifMsg = touched ? motifError(kind, decision, motif) : null;
  const scoreMsg = touched && kind === "application" ? scoreError(score) : null;
  const required = motifRequired(kind, decision);
  const hint = options.find((o) => o.value === decision)?.hint;
  const motifField = kind === "application" ? "decisionComment" : "comment";

  async function submit() {
    setTouched(true);
    if (motifError(kind, decision, motif) || (kind === "application" && scoreError(score))) return;
    const trimmed = motif.trim();
    const values =
      kind === "application"
        ? applicationReviewSchema.parse({ decision, decisionComment: trimmed, score: parseScore(score) })
        : problemReviewSchema.parse({ decision, comment: trimmed });
    setSubmitting(true);
    try {
      await onSubmit(values);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={submitting}
      title={kind === "application" ? "Décision sur la candidature" : "Décision sur la problématique"}
      description="La décision et son motif sont enregistrés et visibles de l'administration."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting} className="text-muted-foreground">
            Annuler
          </Button>
          <Button type="button" onClick={() => void submit()} loading={submitting}>
            Enregistrer la décision
          </Button>
        </>
      }
    >
      <form
        className="space-y-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className={kind === "application" ? "grid gap-5 sm:grid-cols-2" : undefined}>
          <div>
            <Label htmlFor="decision">Décision</Label>
            <Select id="decision" value={decision} onChange={(e) => setDecision(e.target.value)}>
              {options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
          </div>
          {kind === "application" && (
            <div>
              <Label htmlFor="score">Score (0-100, optionnel)</Label>
              <Input
                id="score"
                type="number"
                min={0}
                max={100}
                value={score}
                onChange={(e) => setScore(e.target.value)}
                aria-invalid={scoreMsg ? true : undefined}
                aria-describedby={scoreMsg ? "score-error" : undefined}
              />
              <FieldError id="score-error" message={scoreMsg ?? undefined} />
            </div>
          )}
        </div>
        <div>
          <Label htmlFor={motifField}>
            {required ? `Motif de la décision (obligatoire, ${MIN_MOTIF_LENGTH} caractères minimum)` : "Commentaire (optionnel)"}
          </Label>
          <Textarea
            id={motifField}
            rows={4}
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            aria-invalid={motifMsg ? true : undefined}
            aria-describedby={motifMsg ? "motif-error" : undefined}
          />
          <FieldError id="motif-error" message={motifMsg ?? undefined} />
        </div>
      </form>
    </Modal>
  );
}
