import { z } from "zod";
import type { FormFieldDef, FormSchema } from "@/modules/forms/dynamic-form";

/**
 * Découpage d'un formulaire piloté par schéma en étapes de modale, et validation Zod d'une étape.
 * Fonctions pures (testées dans dynamic-form-steps.test.ts) ; l'affichage reste dans DynamicFormRenderer.
 */

export interface FormStepGroup {
  id: string;
  label: string;
  fields: FormFieldDef[];
}

/** Au-delà de ce nombre de champs, un groupe sans section explicite est coupé en plusieurs étapes. */
const MAX_FIELDS_PER_STEP = 6;

/**
 * Regroupe les champs par étape.
 * - Si des champs portent `section`, chaque section devient une étape (ordre d'apparition) ;
 *   les champs sans section forment l'étape « Informations ».
 * - Sinon : « Informations » (champs de saisie) puis « Documents » (champs fichier), et un groupe trop
 *   long est coupé en tranches de {@link MAX_FIELDS_PER_STEP} champs.
 * Aucune étape vide n'est renvoyée.
 */
export function groupFieldsIntoSteps(schema: FormSchema): FormStepGroup[] {
  const hasSections = schema.some((field) => field.section?.trim());
  const buckets = new Map<string, FormFieldDef[]>();
  const push = (label: string, field: FormFieldDef) => {
    const list = buckets.get(label);
    if (list) list.push(field);
    else buckets.set(label, [field]);
  };

  for (const field of schema) {
    if (hasSections) push(field.section?.trim() || "Informations", field);
    else push(field.type === "file" ? "Documents" : "Informations", field);
  }

  const groups: FormStepGroup[] = [];
  for (const [label, fields] of buckets) {
    if (hasSections || fields.length <= MAX_FIELDS_PER_STEP) {
      groups.push({ id: `section-${groups.length}`, label, fields });
      continue;
    }
    const parts = Math.ceil(fields.length / MAX_FIELDS_PER_STEP);
    for (let i = 0; i < parts; i += 1) {
      groups.push({
        id: `section-${groups.length}`,
        label: `${label} (${i + 1}/${parts})`,
        fields: fields.slice(i * MAX_FIELDS_PER_STEP, (i + 1) * MAX_FIELDS_PER_STEP),
      });
    }
  }
  return groups;
}

/** Schéma Zod d'un champ du formulaire dynamique (miroir de validateDynamicFormData, côté serveur). */
export function fieldZodSchema(field: FormFieldDef): z.ZodTypeAny {
  const required = "Champ obligatoire.";
  let base: z.ZodTypeAny;
  switch (field.type) {
    case "text":
    case "textarea": {
      let text = z.string({ required_error: required, invalid_type_error: required });
      if (field.maxLength) text = text.max(field.maxLength, `Maximum ${field.maxLength} caractères.`);
      base = text;
      break;
    }
    case "number":
      base = z.number({ required_error: required, invalid_type_error: "Valeur numérique attendue." });
      break;
    case "date":
      base = z.string().refine((v) => !Number.isNaN(new Date(v).getTime()), "Date invalide.");
      break;
    case "select":
      base = z.string({ required_error: required, invalid_type_error: required }).refine((v) => (field.options ?? []).includes(v), "Valeur non autorisée.");
      break;
    case "multiselect":
      base = z
        .array(z.string())
        .refine((values) => values.every((v) => (field.options ?? []).includes(v)), "Valeurs non autorisées.");
      break;
    case "checkbox":
      base = z.boolean();
      break;
    case "file":
      base = z.string({ required_error: required, invalid_type_error: required }).min(1, required);
      break;
    default:
      base = z.unknown();
  }

  if (!field.required) return base.optional();
  if (field.type === "text" || field.type === "textarea") {
    return (base as z.ZodString).refine((v) => v.trim().length > 0, required);
  }
  if (field.type === "multiselect") {
    return (base as z.ZodArray<z.ZodString>).min(1, required);
  }
  if (field.type === "checkbox") return z.literal(true, { errorMap: () => ({ message: required }) });
  return base;
}

/** Valeur considérée comme non saisie (comme côté serveur : undefined, null ou chaîne vide). */
function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

/**
 * Valide les champs d'une étape. Retourne les messages d'erreur par nom de champ (objet vide = valide).
 * Un champ facultatif vide est accepté.
 */
export function validateStepFields(fields: FormFieldDef[], values: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const value = values[field.name];
    if (isEmpty(value)) {
      if (field.required) errors[field.name] = "Champ obligatoire.";
      continue;
    }
    const result = fieldZodSchema(field).safeParse(value);
    if (!result.success) errors[field.name] = result.error.issues[0]?.message ?? "Valeur invalide.";
  }
  return errors;
}
