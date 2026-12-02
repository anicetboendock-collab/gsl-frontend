/**
 * Logique pure des formulaires en modale des calculateurs TCO et du Jury Spécial : validation Zod
 * côté interface. Aucun appel d'API ici et aucune valeur envoyée n'est transformée : les contrôles
 * réels restent ceux de l'API.
 */

import { z } from "zod";
import type { TcoParameterRange } from "@/lib/tco";

/** Motif minimal d'une demande de correction du Jury Spécial (même seuil que l'API). */
export const MIN_CORRECTION_REASON = 10;
export const MIN_PARAMS_NOTE = 5;

export type TcoDecision = "REQUEST_CHANGES" | "ACCEPT";

function firstError(result: z.SafeParseReturnType<unknown, unknown>): string | undefined {
  return result.success ? undefined : result.error.issues[0]?.message;
}

const titleSchema = z
  .string()
  .trim()
  .min(2, "Intitulé : 2 caractères au moins.")
  .max(200, "Intitulé : 200 caractères au plus.");

export function validateDossierTitle(title: string): string | undefined {
  return firstError(titleSchema.safeParse(title));
}

const commentSchema = z
  .string()
  .trim()
  .min(2, "Commentaire : 2 caractères au moins.")
  .max(4000, "Commentaire : 4000 caractères au plus.");

export function validateComment(body: string): string | undefined {
  return firstError(commentSchema.safeParse(body));
}

const correctionSchema = z
  .string()
  .trim()
  .min(MIN_CORRECTION_REASON, `Le motif d'une demande de correction doit comporter au moins ${MIN_CORRECTION_REASON} caractères.`)
  .max(4000, "Motif : 4000 caractères au plus.");

const observationsSchema = z.string().trim().max(4000, "Observations : 4000 caractères au plus.");

/** Correction : motif obligatoire ; acceptation : observations facultatives. */
export function validateDecision(decision: TcoDecision, comment: string): string | undefined {
  return firstError((decision === "REQUEST_CHANGES" ? correctionSchema : observationsSchema).safeParse(comment));
}

// --- Vérification publique --------------------------------------------------------------------

/** Empreinte telle que collée (espaces et majuscules tolérés). */
export function cleanFingerprint(value: string): string {
  return value.replace(/\s/g, "").toLowerCase();
}

const fingerprintSchema = z.string().regex(/^[0-9a-f]{64}$/, "L'empreinte SHA-256 compte 64 caractères hexadécimaux (0 à 9, a à f).");

export function validateFingerprint(value: string): string | undefined {
  return firstError(fingerprintSchema.safeParse(cleanFingerprint(value)));
}

// --- Administration : paramètres de référence et taux de change --------------------------------

const DECIMAL = /^-?\d+([.,]\d+)?$/;

/** Nombre lisible sans perte par `parseNumber` (virgule décimale acceptée, pas de texte parasite). */
export function isReadableNumber(value: unknown): boolean {
  if (typeof value === "number") return Number.isFinite(value);
  return typeof value === "string" && DECIMAL.test(value.trim());
}

const toNumber = (value: unknown) => Number(String(value).trim().replace(",", "."));

/** Erreurs d'une liste de fourchettes (libellé, bornes lisibles, borne basse inférieure ou égale à la haute). */
export function validateRanges(items: TcoParameterRange[]): string[] {
  const errors: string[] = [];
  for (const item of items) {
    if (!item.label.trim()) errors.push(`${item.key} : le libellé est obligatoire.`);
    if (!isReadableNumber(item.lo) || !isReadableNumber(item.hi)) errors.push(`${item.key} : les deux bornes doivent être des nombres.`);
    else if (toNumber(item.lo) > toNumber(item.hi)) errors.push(`${item.key} : la borne basse dépasse la borne haute.`);
  }
  return errors;
}

export function validateReferenceValues(
  scalars: { label: string; value: unknown }[],
  discount: { lo: unknown; hi: unknown },
): string[] {
  const errors = scalars.filter((s) => !isReadableNumber(s.value)).map((s) => `${s.label} : saisissez un nombre.`);
  if (!isReadableNumber(discount.lo) || !isReadableNumber(discount.hi)) errors.push("Décote de risque ETU : les deux bornes doivent être des nombres.");
  else if (toNumber(discount.lo) > toNumber(discount.hi)) errors.push("Décote de risque ETU : la borne basse dépasse la borne haute.");
  return errors;
}

export function validateParamsNote(note: string): string | undefined {
  return firstError(z.string().trim().min(MIN_PARAMS_NOTE, `Motif : ${MIN_PARAMS_NOTE} caractères au moins.`).max(1000).safeParse(note));
}

/** `today` et `date` au format AAAA-MM-JJ ; les espaces de milliers du taux sont tolérés. */
export function validateExchangeRate(form: { date: string; rate: string }, today: string): { date?: string; rate?: string } {
  const errors: { date?: string; rate?: string } = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) errors.date = "Date du taux : champ obligatoire.";
  else if (form.date > today) errors.date = "La date du taux ne peut pas être dans le futur.";
  const rate = form.rate.replace(/\s/g, "");
  if (!isReadableNumber(rate) || toNumber(rate) < 1) errors.rate = "Saisissez un nombre de francs congolais pour 1 USD (1 au moins).";
  return errors;
}
