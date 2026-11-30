"use client";

import { useId, useState } from "react";
import { Send, Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  OPINION_ROLE_LABELS,
  RECOMMENDATIONS,
  type Deliverable,
  type FollowUpDetail,
  type Recommendation,
} from "@/lib/followup";
import {
  validateDepositFile,
  validateOpinionScores,
  validateOpinionVerdict,
} from "@/lib/followup-logic";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  HelpText,
  Label,
  Select,
  Textarea,
} from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";

/**
 * Dépôt d'une version par le boursier, en modale : téléversement (POST /documents) puis rattachement
 * au livrable. `defaultOpen` ouvre la modale d'emblée (livrable à corriger ou prochain livrable).
 */
export function DepositForm({
  deliverable,
  onDone,
  defaultOpen = false,
}: {
  deliverable: Deliverable;
  onDone: (detail: FollowUpDetail) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const { push } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const label = deliverable.versions.length
    ? "Déposer une nouvelle version"
    : "Déposer ce livrable";

  function close() {
    if (busy) return;
    setOpen(false);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = validateDepositFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file!);
      form.append("confidentiality", "CONFIDENTIAL");
      const uploaded = await apiClient.upload<{ id: string }>(
        "/documents",
        form,
      );
      const res = await apiClient.post<FollowUpDetail>(
        `/suivis/livrables/${deliverable.id}/depots`,
        {
          documentId: uploaded.data!.id,
          note: note.trim(),
        },
      );
      push({
        variant: "success",
        title: "Livrable déposé",
        description: "Votre encadreur et le Programme sont prévenus.",
      });
      setFile(null);
      setNote("");
      setOpen(false);
      onDone(res.data!);
    } catch (err) {
      setError(errorMessage(err));
      push({
        variant: "error",
        title: "Dépôt impossible",
        description: errorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  }

  const formId = `${id}-deposit`;
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
        data-testid={`deposit-open-${deliverable.order}`}
      >
        <Upload className="h-4 w-4" aria-hidden /> {label}
      </Button>
      <Modal
        open={open}
        onClose={close}
        locked={busy}
        title={label}
        description={`Livrable ${deliverable.order} : ${deliverable.title}`}
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={close}
              disabled={busy}
              className="text-muted-foreground"
            >
              Annuler
            </Button>
            <Button type="submit" form={formId} loading={busy} disabled={!file}>
              <Upload className="h-4 w-4" aria-hidden /> Déposer
            </Button>
          </>
        }
      >
        <form
          id={formId}
          onSubmit={submit}
          className="space-y-4"
          data-testid={`deposit-form-${deliverable.order}`}
          noValidate
        >
          <div>
            <Label htmlFor={`${id}-file`}>Fichier (PDF, Word…)</Label>
            <input
              id={`${id}-file`}
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,application/pdf"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={`${id}-file-help`}
              className="block w-full min-w-0 text-sm"
            />
            <HelpText id={`${id}-file-help`}>
              50 Mo au plus. Le fichier est vérifié (type réel) avant
              d&apos;être transmis aux évaluateurs ; aucune analyse antivirus
              n&apos;est garantie pour le moment.
            </HelpText>
            <FieldError message={error ?? undefined} />
          </div>
          <div>
            <Label htmlFor={`${id}-note`}>
              Note aux évaluateurs (facultatif)
            </Label>
            <Textarea
              id={`${id}-note`}
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={3000}
              className="min-h-[72px]"
            />
          </div>
        </form>
      </Modal>
    </>
  );
}

/**
 * Avis d'un évaluateur (encadreur, tuteur industriel, laboratoire), en modale à deux étapes :
 * 1. notes de la grille du dossier ; 2. commentaire et recommandation.
 */
export function OpinionForm({
  followUp,
  deliverable,
  onDone,
}: {
  followUp: FollowUpDetail;
  deliverable: Deliverable;
  onDone: (detail: FollowUpDetail) => void;
}) {
  const id = useId();
  const { push } = useToast();
  const criteria = followUp.grid.criteria;
  const [open, setOpen] = useState(false);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [comment, setComment] = useState("");
  const [recommendation, setRecommendation] = useState<Recommendation | "">("");
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [verdictError, setVerdictError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const role = followUp.viewer.opinionRole;
  const version =
    deliverable.versions[deliverable.versions.length - 1]?.number ?? 1;

  async function submit() {
    setBusy(true);
    setVerdictError(null);
    try {
      const res = await apiClient.post<FollowUpDetail>(
        `/suivis/livrables/${deliverable.id}/avis`,
        {
          scores: Object.fromEntries(
            criteria.map((c) => [c.code, Number(scores[c.code])]),
          ),
          comment: comment.trim(),
          recommendation,
        },
      );
      push({
        variant: "success",
        title: "Avis enregistré",
        description: "Le Programme en tiendra compte pour sa décision.",
      });
      setOpen(false);
      setScores({});
      setComment("");
      setRecommendation("");
      onDone(res.data!);
    } catch (error) {
      setVerdictError(errorMessage(error));
      push({
        variant: "error",
        title: "Avis impossible",
        description: errorMessage(error),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="accent"
        onClick={() => setOpen(true)}
        data-testid={`opinion-open-${deliverable.order}`}
      >
        <Send className="h-4 w-4" aria-hidden /> Donner mon avis
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={`Votre avis${role ? ` (${OPINION_ROLE_LABELS[role].toLowerCase()})` : ""}`}
        description={`Livrable ${deliverable.order} : ${deliverable.title} · version ${version}`}
        submitLabel="Envoyer mon avis"
        submitting={busy}
        onSubmit={submit}
        steps={[
          {
            id: "notes",
            label: "Notes",
            validate: () => {
              const problem = validateOpinionScores(criteria, scores);
              setScoreError(problem);
              return problem === null;
            },
            content: (
              <div
                data-testid={`opinion-form-${deliverable.order}`}
                className="space-y-3"
              >
                <fieldset className="grid gap-3 sm:grid-cols-2">
                  <legend className="mb-2 text-sm text-muted-foreground">
                    Grille d&apos;évaluation (version {followUp.grid.version})
                  </legend>
                  {criteria.map((c) => (
                    <div key={c.code} className="min-w-0">
                      <Label htmlFor={`${id}-${c.code}`}>
                        {c.label} (sur {c.max})
                      </Label>
                      <Select
                        id={`${id}-${c.code}`}
                        value={scores[c.code] ?? ""}
                        onChange={(e) => {
                          setScores({ ...scores, [c.code]: e.target.value });
                          setScoreError(null);
                        }}
                      >
                        <option value="">Note…</option>
                        {Array.from({ length: c.max + 1 }, (_, n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </Select>
                    </div>
                  ))}
                </fieldset>
                <FieldError message={scoreError ?? undefined} />
              </div>
            ),
          },
          {
            id: "avis",
            label: "Avis",
            validate: () => {
              const problem = validateOpinionVerdict(comment, recommendation);
              setVerdictError(problem);
              return problem === null;
            },
            content: (
              <div className="space-y-3">
                <div>
                  <Label htmlFor={`${id}-comment`}>Commentaire</Label>
                  <Textarea
                    id={`${id}-comment`}
                    rows={4}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    maxLength={5000}
                  />
                </div>
                <div className="sm:max-w-xs">
                  <Label htmlFor={`${id}-recommendation`}>Recommandation</Label>
                  <Select
                    id={`${id}-recommendation`}
                    value={recommendation}
                    onChange={(e) =>
                      setRecommendation(e.target.value as Recommendation)
                    }
                  >
                    <option value="">Choisir…</option>
                    {RECOMMENDATIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <FieldError message={verdictError ?? undefined} />
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
