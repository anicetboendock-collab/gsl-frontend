/**
 * Saisies de l'espace Parrain (déclarations, engagement, frais) : contrôles avant envoi, repris des contraintes de
 * l'interface. Logique pure (couverte par `parrain-forms.test.ts`) ; le serveur reste seul juge. Le format des corps
 * envoyés à `/parrain/*` ne change pas.
 */
import { z } from "zod";

export type FormErrors = Record<string, string>;

/** Erreurs d'un schéma, une par champ. Objet vide si la saisie est acceptable. */
export function formErrors(schema: z.ZodTypeAny, value: unknown): FormErrors {
  const result = schema.safeParse(value);
  if (result.success) return {};
  const errors: FormErrors = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
}

export const REQUIRED_MESSAGE = "Ce champ est obligatoire.";

export const requiredText = () => z.string().trim().min(1, REQUIRED_MESSAGE);
export const minText = (min: number) => z.string().trim().min(min, `${min} caractères au moins.`);

export const declarationSchema = z.object({ interests: minText(5), conflict: z.string() });

export const engagementSchema = z.object({ front: requiredText(), period: requiredText(), actions: minText(10) });

export const expenseSchema = z.object({
  spentOn: requiredText(),
  nature: requiredText(),
  amount: requiredText().refine((v) => Number.isFinite(Number(v)) && Number(v) >= 0, "Montant invalide (nombre positif)."),
  currency: z.enum(["USD", "CDF"]),
});

export const EXPENSE_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png"];

/** Justificatif facultatif : PDF ou image (JPEG, PNG). Un type inconnu du navigateur est laissé au serveur. */
export function expenseFileError(file: { type: string } | null): string | undefined {
  if (!file || !file.type) return undefined;
  return EXPENSE_FILE_TYPES.includes(file.type) ? undefined : "Justificatif : PDF ou image (JPEG, PNG) uniquement.";
}
