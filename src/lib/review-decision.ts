import { z } from "zod";

/** Longueur minimale du motif d'une décision de revue (contrôle côté interface). */
export const MIN_MOTIF_LENGTH = 10;

export type ReviewKind = "application" | "problem";

export interface ReviewOption {
  value: string;
  label: string;
  /** Une décision qui tranche (validée, rejetée, incomplète…) exige un motif. */
  needsMotif: boolean;
  hint?: string;
}

export const APPLICATION_REVIEW_OPTIONS: ReviewOption[] = [
  { value: "UNDER_REVIEW", label: "Mettre en revue", needsMotif: false, hint: "Le dossier reste en cours d'examen." },
  { value: "INCOMPLETE", label: "Marquer incomplète", needsMotif: true, hint: "Le candidat est invité à compléter son dossier." },
  { value: "VALIDATED", label: "Valider", needsMotif: true, hint: "La candidature est retenue." },
  { value: "REJECTED", label: "Rejeter", needsMotif: true, hint: "La candidature n'est pas retenue." },
];

export const PROBLEM_REVIEW_OPTIONS: ReviewOption[] = [
  { value: "UNDER_REVIEW", label: "Mettre en revue", needsMotif: false, hint: "La problématique reste en cours d'examen." },
  { value: "PUBLISHED", label: "Publier", needsMotif: true, hint: "Elle devient visible selon son niveau de confidentialité." },
  { value: "REJECTED", label: "Rejeter", needsMotif: true, hint: "Elle n'est pas publiée." },
  { value: "CLOSED", label: "Clôturer", needsMotif: true, hint: "Elle n'accepte plus de candidatures." },
];

export function reviewOptions(kind: ReviewKind): ReviewOption[] {
  return kind === "application" ? APPLICATION_REVIEW_OPTIONS : PROBLEM_REVIEW_OPTIONS;
}

/** Vrai si la décision choisie exige un motif d'au moins `MIN_MOTIF_LENGTH` caractères. */
export function motifRequired(kind: ReviewKind, decision: string): boolean {
  return reviewOptions(kind).find((o) => o.value === decision)?.needsMotif ?? false;
}

/** Message d'erreur du motif, ou `null` s'il est acceptable pour cette décision. */
export function motifError(kind: ReviewKind, decision: string, motif: string): string | null {
  const text = motif.trim();
  if (text.length > 3000) return "Le motif ne peut pas dépasser 3 000 caractères.";
  if (motifRequired(kind, decision) && text.length < MIN_MOTIF_LENGTH) {
    return `Indiquez le motif de la décision (au moins ${MIN_MOTIF_LENGTH} caractères).`;
  }
  return null;
}

/** Score 0-100 entier ; champ vide = pas de score. Retourne `undefined` si vide, `NaN` si invalide. */
export function parseScore(raw: string): number | undefined {
  const text = raw.trim();
  if (text === "") return undefined;
  if (!/^\d{1,3}$/.test(text)) return Number.NaN;
  const n = Number(text);
  return n >= 0 && n <= 100 ? n : Number.NaN;
}

export function scoreError(raw: string): string | null {
  const score = parseScore(raw);
  return score !== undefined && Number.isNaN(score) ? "Le score est un entier entre 0 et 100." : null;
}

export const applicationReviewSchema = z
  .object({
    decision: z.enum(["UNDER_REVIEW", "INCOMPLETE", "VALIDATED", "REJECTED"]),
    decisionComment: z.string().trim().max(3000).optional(),
    score: z.number().int().min(0).max(100).optional(),
  })
  .superRefine((v, ctx) => {
    const err = motifError("application", v.decision, v.decisionComment ?? "");
    if (err) ctx.addIssue({ code: "custom", path: ["decisionComment"], message: err });
  });
export type ApplicationReviewInput = z.infer<typeof applicationReviewSchema>;

export const problemReviewSchema = z
  .object({
    decision: z.enum(["UNDER_REVIEW", "PUBLISHED", "REJECTED", "CLOSED"]),
    comment: z.string().trim().max(2000).optional(),
  })
  .superRefine((v, ctx) => {
    const err = motifError("problem", v.decision, v.comment ?? "");
    if (err) ctx.addIssue({ code: "custom", path: ["comment"], message: err });
  });
export type ProblemReviewInput = z.infer<typeof problemReviewSchema>;
