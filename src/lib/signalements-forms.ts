/**
 * Logique pure du traitement d'un signalement (registre RUP). Contrôles d'interface seulement : le serveur reste seul
 * juge, et les valeurs envoyées sont celles saisies (ni découpe ni conversion).
 */

/** Réponse motivée minimale pour clore un signalement (contrôle côté interface). */
export const RUP_CLOSING_MIN_LENGTH = 10;

export interface RupTreatment {
  status: string;
  response: string;
  note: string;
}

export const EMPTY_RUP_TREATMENT: RupTreatment = { status: "", response: "", note: "" };

export type RupTreatmentErrors = Partial<Record<"form" | "response", string>>;

/** La clôture est définitive : plus aucun traitement n'est proposé ensuite, d'où la confirmation. */
export function isRupClosure(status: string): boolean {
  return status === "CLOSED";
}

export function validateRupTreatment(form: RupTreatment): RupTreatmentErrors {
  const errors: RupTreatmentErrors = {};
  if (!form.status && !form.response.trim() && !form.note.trim()) {
    errors.form = "Choisissez un nouveau statut, ou saisissez une réponse ou une note.";
  }
  if (isRupClosure(form.status) && form.response.trim().length < RUP_CLOSING_MIN_LENGTH) {
    errors.response = `Une réponse motivée (${RUP_CLOSING_MIN_LENGTH} caractères au moins) est requise pour clore.`;
  }
  return errors;
}
