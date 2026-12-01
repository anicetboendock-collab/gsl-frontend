/**
 * Validation (Zod) des saisies de l'espace financier : engagement, validation / rejet, paiement,
 * contre-passation, recette, réaffectation, accès. Logique pure, sans réseau : les montants restent
 * des chaînes décimales (jamais de flottants pour calculer) et le serveur garde le dernier mot.
 */

import { z } from "zod";

export type FieldErrors = Record<string, string>;

/** Convertit les erreurs Zod en `{ champ: message }` (première erreur par champ). */
export function zodErrors(schema: z.ZodTypeAny, values: unknown): FieldErrors {
  const result = schema.safeParse(values);
  if (result.success) return {};
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!(key in errors)) errors[key] = issue.message;
  }
  return errors;
}

// --- Montants ----------------------------------------------------------------------------------

/** Accepte « 1 234,50 » ou « 1234.5 » et renvoie « 1234.50 » ; chaîne vide si illisible. */
export function normalizeAmount(raw: string): string {
  const cleaned = raw.replace(/[\s  ]/g, "").replace(",", ".");
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(cleaned)) return "";
  const [int = "0", dec = ""] = cleaned.split(".");
  return `${int.replace(/^0+(?=\d)/, "")}.${dec.padEnd(2, "0")}`;
}

/**
 * Montant tel qu'il est envoyé à l'API : même format qu'avant la mise en modale (la virgule devient un point,
 * rien d'autre n'est modifié). Le contrat de l'API ne change pas ; `normalizeAmount` ne sert qu'à valider et à afficher.
 */
export function payloadAmount(raw: string): string {
  return raw.replace(",", ".");
}

export function isPositiveAmount(raw: string): boolean {
  const n = normalizeAmount(raw);
  return n !== "" && Number(n) > 0;
}

const amountField = z
  .string()
  .refine((v) => normalizeAmount(v) !== "", "Montant invalide (chiffres, deux décimales au plus).")
  .refine((v) => normalizeAmount(v) === "" || Number(normalizeAmount(v)) > 0, "Le montant doit être supérieur à zéro.");

const MIN_REASON = 10;
const reasonField = (what: string) => z.string().trim().min(MIN_REASON, `${what} (${MIN_REASON} caractères au moins).`).max(1000, "1 000 caractères au plus.");

/** Date « AAAA-MM-JJ » valide et non future (une saisie d'opération ne se date pas dans l'avenir). */
export function isPastOrToday(value: string, today: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, day] = value.split("-").map(Number) as [number, number, number];
  const d = new Date(y, m - 1, day);
  if (d.getFullYear() !== y || d.getMonth() !== m - 1 || d.getDate() !== day) return false;
  const end = new Date(today);
  end.setHours(23, 59, 59, 999);
  return d.getTime() <= end.getTime();
}

const pastDate = z.string().refine((v) => isPastOrToday(v), "Date invalide ou située dans le futur.");

// --- Engagement (3 étapes) ---------------------------------------------------------------------

export const commitImputationSchema = z.object({
  budgetLineId: z.string().min(1, "Choisissez la ligne budgétaire à imputer."),
});

export const commitExpenseSchema = z.object({
  label: z.string().trim().min(3, "Indiquez l'objet de la dépense (3 caractères au moins).").max(240, "240 caractères au plus."),
  amount: amountField,
});

export const commitBeneficiarySchema = z.object({
  beneficiary: z.string().max(200, "200 caractères au plus."),
  offers: z.string().regex(/^\d{0,3}$/, "Nombre entier attendu."),
});

// --- Validation / rejet ------------------------------------------------------------------------

export type ConflictDeclaration = "" | "none" | "interest";

export function validateDecision(input: { decision: "APPROVE" | "REJECT"; declared: ConflictDeclaration; statement: string; comment: string }): FieldErrors {
  const errors: FieldErrors = {};
  if (!input.declared) errors.declared = "La déclaration de conflit d'intérêts est obligatoire.";
  if (input.declared === "interest" && input.statement.trim().length < 5) errors.statement = "Décrivez la nature de l'intérêt.";
  if (input.decision === "REJECT" && input.comment.trim().length < MIN_REASON) {
    errors.comment = `Un rejet doit être motivé (${MIN_REASON} caractères au moins).`;
  }
  return errors;
}

// --- Paiement et contre-passation (saisies, aucun mouvement d'argent) -------------------------

export const paymentSchema = z.object({
  paidOn: pastDate,
  accountId: z.string().min(1, "Choisissez le compte utilisé."),
  reference: z.string().max(120, "120 caractères au plus."),
});

export const reversalSchema = z.object({ reason: reasonField("Motif de la contre-passation obligatoire") });

// --- Recettes ----------------------------------------------------------------------------------

export const receiptWhereSchema = z.object({
  conventionId: z.string().min(1, "Choisissez la convention."),
  accountId: z.string().min(1, "Choisissez le compte crédité."),
  receivedOn: pastDate,
});

export const receiptWhatSchema = z.object({
  amount: amountField,
  label: z.string().trim().min(3, "Libellé obligatoire (3 caractères au moins).").max(240, "240 caractères au plus."),
  payerReference: z.string().max(120, "120 caractères au plus."),
});

export const PIECE_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

export function validatePieceFile(file: File | null, required = true): string | undefined {
  if (!file) return required ? "Joignez une pièce (PDF ou image)." : undefined;
  if (!PIECE_TYPES.includes(file.type)) return "Format non accepté : PDF, JPEG ou PNG.";
  if (file.size === 0) return "Le fichier est vide.";
  return undefined;
}

export function validateImportFile(file: File | null): string | undefined {
  if (!file) return "Choisissez un fichier CSV ou Excel.";
  if (!/\.(csv|xlsx)$/i.test(file.name)) return "Format non accepté : .csv ou .xlsx.";
  if (file.size > IMPORT_MAX_BYTES) return "Fichier trop volumineux (5 Mo au plus).";
  if (file.size === 0) return "Le fichier est vide.";
  return undefined;
}

// --- Conventions, réaffectation, accès ---------------------------------------------------------

export const reallocationSchema = z
  .object({
    fromLineId: z.string().min(1, "Choisissez la ligne d'origine."),
    toLineId: z.string().min(1, "Choisissez la ligne de destination."),
    amount: amountField,
    reason: reasonField("Motif obligatoire"),
  })
  .refine((v) => !v.fromLineId || v.fromLineId !== v.toLineId, { path: ["toLineId"], message: "Les deux lignes doivent être différentes." });

export const auditWindowSchema = z
  .object({
    userId: z.string().min(1, "Choisissez l'auditeur."),
    validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date de début obligatoire."),
    validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date de fin obligatoire."),
  })
  .refine((v) => !v.validFrom || !v.validUntil || v.validFrom <= v.validUntil, { path: ["validUntil"], message: "La fin doit suivre le début." });

export const thresholdSchema = z.string().refine((v) => /^\d{1,12}(\.\d{1,4})?$/.test(v.trim()), "Nombre positif attendu.");

// --- Journal d'audit ---------------------------------------------------------------------------

export function isRefusedAction(action: string): boolean {
  return action.startsWith("refused.");
}

export function shortHash(hash: string, size = 12): string {
  return hash.length > size ? `${hash.slice(0, size)}…` : hash;
}

/** Texte lisible du résultat d'une vérification de chaîne d'empreintes. */
export function describeIntegrity(result: { intact: boolean; brokenAtSequence: number | null; entriesCount: number }): string {
  return result.intact
    ? `Chaîne intacte : ${result.entriesCount} écritures vérifiées.`
    : `Altération détectée : première écriture incohérente n° ${result.brokenAtSequence ?? "?"}.`;
}

// --- Circuit de validation (affichage) ---------------------------------------------------------

export type CircuitState = "done" | "current" | "todo" | "rejected";
export interface CircuitStep {
  key: "engagement" | "validation" | "second" | "paiement";
  label: string;
  state: CircuitState;
}

/**
 * Frise du circuit d'une dépense : engagement, validation, seconde signature (au-delà du seuil de
 * double signature), saisie du paiement. Reflète le statut renvoyé par le serveur, ne le décide pas.
 */
export function circuitSteps(status: string, needsSecondSignature: boolean): CircuitStep[] {
  const rejected = status === "REJETEE";
  const afterFirst = ["A_CONTRESIGNER", "VALIDEE", "PAYEE", "CONTREPASSEE"].includes(status);
  const afterSecond = ["VALIDEE", "PAYEE", "CONTREPASSEE"].includes(status);
  const paid = ["PAYEE", "CONTREPASSEE"].includes(status);
  const steps: CircuitStep[] = [
    { key: "engagement", label: "Engagement", state: "done" },
    { key: "validation", label: "Validation", state: rejected ? "rejected" : afterFirst ? "done" : "current" },
  ];
  if (needsSecondSignature || status === "A_CONTRESIGNER") {
    steps.push({ key: "second", label: "Seconde signature", state: afterSecond ? "done" : status === "A_CONTRESIGNER" ? "current" : "todo" });
  }
  steps.push({ key: "paiement", label: "Paiement saisi", state: paid ? "done" : status === "VALIDEE" ? "current" : "todo" });
  return steps;
}
