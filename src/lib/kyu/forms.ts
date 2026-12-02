import type { KyuStep, PieceKind } from "@/lib/kyu/types";

/**
 * Logique pure des modales KYU (parcours du demandeur et revue). Aucun appel d'API ici :
 * ces contrôles ne font que refléter, à l'écran, ce que le serveur vérifie de toute façon.
 */

/** Motif minimal d'une décision de revue, côté interface (le serveur reste seul juge). */
export const MIN_DECISION_REASON = 10;
/** Texte minimal d'un recours du demandeur. */
export const MIN_APPEAL_LENGTH = 20;

export function validateDecisionReason(text: string, min = MIN_DECISION_REASON): string | undefined {
  const length = text.trim().length;
  if (length === 0) return "Indiquez le motif de votre décision.";
  if (length < min) return `Le motif doit comporter au moins ${min} caractères (${length} saisi${length > 1 ? "s" : ""}).`;
  return undefined;
}

export function validateAppeal(text: string): string | undefined {
  const length = text.trim().length;
  if (length === 0) return "Expliquez pourquoi votre dossier devrait être réexaminé.";
  if (length < MIN_APPEAL_LENGTH) return `Le recours doit comporter au moins ${MIN_APPEAL_LENGTH} caractères (${length} saisi${length > 1 ? "s" : ""}).`;
  return undefined;
}

export const isSixDigits = (value: string) => /^\d{6}$/.test(value);

// --- Parcours du demandeur ---------------------------------------------------------------------------------------

export const LAST_STEP = 7;

/** Étape affichée : celle de l'adresse si elle existe et n'est pas verrouillée, sinon la première étape à faire. */
export function resolveCurrentStep(requested: number, steps: Pick<KyuStep, "complete" | "locked">[]): number {
  const firstOpen = steps.findIndex((s) => !s.complete && !s.locked);
  const fallback = firstOpen === -1 ? LAST_STEP : firstOpen + 1;
  if (Number.isInteger(requested) && requested >= 1 && requested <= LAST_STEP && !steps[requested - 1]?.locked) return requested;
  return fallback;
}

const STEP_HINTS: Record<number, string> = {
  1: "Terminez la vérification de votre compte (politique de données, téléphone, application d'authentification) avant de continuer.",
  2: "Complétez les informations d'identité signalées avant de continuer.",
  3: "Photographiez le recto et le verso de votre pièce d'identité avant de continuer.",
  4: "Enregistrez votre vidéo de présence avant de continuer.",
  5: "Choisissez votre établissement et complétez votre parcours avant de continuer.",
  6: "Ajoutez la carte d'étudiant, l'attestation et les relevés de cotes avant de continuer.",
};

/**
 * Peut-on passer à l'étape suivante ? `null` si oui, sinon le message à afficher.
 * Le serveur reste maître de l'état (`complete`) : on lit seulement ce qu'il renvoie.
 */
export function stepBlockMessage(step: number, steps: Pick<KyuStep, "complete" | "issues">[]): string | null {
  const current = steps[step - 1];
  if (!current || step >= LAST_STEP || current.complete) return null;
  const detail = current.issues?.[0]?.message;
  return detail ? `${STEP_HINTS[step] ?? ""} ${detail}`.trim() : (STEP_HINTS[step] ?? "Cette étape n'est pas terminée.");
}

/** Contrôles de la soumission (déclaration sur l'honneur + code d'authentification). */
export function validateSubmission(input: { accepted: boolean; code: string }): string | undefined {
  if (!input.accepted) return "Cochez la déclaration sur l'honneur pour soumettre votre dossier.";
  if (!isSixDigits(input.code)) return "Saisissez le code à 6 chiffres de votre application d'authentification.";
  return undefined;
}

// --- Revue -------------------------------------------------------------------------------------------------------

export type FormErrors<K extends string> = Partial<Record<K, string>>;

/** Rejet proposé par un vérificateur : motif codé et commentaire d'au moins 10 caractères. */
export function validateRejectProposal(input: { reason: string; comment: string }): FormErrors<"reason" | "comment"> {
  const errors: FormErrors<"reason" | "comment"> = {};
  if (!input.reason) errors.reason = "Choisissez le motif interne du rejet.";
  const comment = validateDecisionReason(input.comment);
  if (comment) errors.comment = comment;
  return errors;
}

/** Demande de complément : au moins une pièce ; le commentaire reste facultatif. */
export function validateComplementRequest(kinds: PieceKind[]): string | undefined {
  return kinds.length ? undefined : "Choisissez au moins une pièce à redemander.";
}

/** Révocation d'un compte validé : motif codé et commentaire tracé. */
export function validateRevocation(input: { reason: string; comment: string }): FormErrors<"reason" | "comment"> {
  return validateRejectProposal(input);
}

/** Confirmation d'un établissement : la source indépendante est exigée (10 caractères au moins côté interface). */
export function validateUniversitySource(source: string): string | undefined {
  const length = source.trim().length;
  if (length === 0) return "Indiquez la source indépendante utilisée.";
  if (length < MIN_DECISION_REASON) return `La source doit comporter au moins ${MIN_DECISION_REASON} caractères (${length} saisi${length > 1 ? "s" : ""}).`;
  return undefined;
}

/** Les motifs « fraude » cochent d'office la case d'exclusion (affichage seulement ; l'envoi garde la valeur saisie). */
export function isFraudReason(reason: string): boolean {
  return reason === "DOCUMENT_FRAUD" || reason === "EXCLUSION";
}

// --- Grille G1 à G8 et paramètres d'administration --------------------------------------------------------------

/** Commentaire minimal d'un point « Non conforme » de la grille. */
export const MIN_GRID_COMMENT = 5;

export function gridCommentMissing(verdict: string | null, comment: string): boolean {
  return verdict === "NON_CONFORME" && comment.trim().length < MIN_GRID_COMMENT;
}

export type ParameterParse = { ok: true; value: unknown } | { ok: false; title: string; message: string };

/**
 * Valeur d'un paramètre KYU telle qu'elle sera envoyée : `null` si « à définir », liste lue en JSON, sinon entier
 * compris dans les bornes. Une saisie vide est refusée (elle ne devient pas zéro).
 */
export function parseKyuParameter(
  parameter: { kind: "int" | "list"; minimum: number | null; maximum: number | null },
  raw: string,
  undefinedValue: boolean,
): ParameterParse {
  if (undefinedValue) return { ok: true, value: null };
  if (parameter.kind === "list") {
    try {
      return { ok: true, value: JSON.parse(raw) as unknown };
    } catch {
      return { ok: false, title: "Liste invalide", message: 'JSON attendu : [{"code": "…", "label": "…"}]' };
    }
  }
  const value = Number(raw);
  const { minimum, maximum } = parameter;
  if (!raw.trim() || !Number.isInteger(value) || (minimum !== null && value < minimum) || (maximum !== null && value > maximum)) {
    const bounds = `${minimum !== null ? `, au moins ${minimum}` : ""}${maximum !== null ? `, au plus ${maximum}` : ""}`;
    return { ok: false, title: "Valeur invalide", message: `Entier attendu${bounds}.` };
  }
  return { ok: true, value };
}
