import { z } from "zod";
import { ValidationError } from "@/lib/http-errors";

/**
 * Formulaires dynamiques par guichet (section 13.1 / 18 du cahier des charges).
 * Un guichet stocke sa definition de formulaire en JSON (Guichet.applicationFormSchema)
 * ; l'admin peut la modifier sans deploiement de code (10. Modularite : "ajout d'un
 * guichet ne doit pas necessiter de refonte generale").
 */
export type FormFieldType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "select"
  | "multiselect"
  | "checkbox"
  | "file";

/** Definition d'un champ du formulaire dynamique ; `name` sert de cle dans les donnees soumises (Record<string, unknown>). */
export interface FormFieldDef {
  name: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options?: string[]; // pour select / multiselect
  maxLength?: number;
  helpText?: string;
  /** Profils de candidat concernes (etudiant, chercheur) ; absent : tous. */
  profiles?: ApplicantProfile[];
  /** Étape de la modale à laquelle appartient le champ (facultatif ; sans section, découpage automatique). */
  section?: string;
}

export type ApplicantProfile = "STUDENT" | "RESEARCHER";

export type FormSchema = FormFieldDef[];

/** Schema Zod miroir de FormFieldDef, utilise pour valider la definition du formulaire elle-meme (cote admin de guichet). */
export const formFieldDefSchema: z.ZodType<FormFieldDef> = z.object({
  name: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/),
  label: z.string().min(1).max(200),
  type: z.enum(["text", "textarea", "number", "date", "select", "multiselect", "checkbox", "file"]),
  required: z.boolean(),
  options: z.array(z.string()).optional(),
  maxLength: z.number().int().positive().max(10000).optional(),
  helpText: z.string().max(500).optional(),
  profiles: z.array(z.enum(["STUDENT", "RESEARCHER"])).optional(),
  section: z.string().min(1).max(60).optional(),
});

export const formSchemaSchema = z.array(formFieldDefSchema).max(50);

/**
 * Schema applique quand un guichet n'a pas defini `applicationFormSchema` en base (miroir de
 * backend/applications/dynamic_form.py). L'etudiant et le chercheur ne fournissent pas les memes
 * informations : `profiles` restreint un champ a l'un d'eux. Le detail d'une candidature renvoie
 * deja le formulaire filtre (`formSchema`) ; ce schema ne sert que de repli.
 */
export const DEFAULT_APPLICATION_FORM_SCHEMA: FormSchema = [
  { name: "university", label: "Université", type: "text", required: true, maxLength: 200, profiles: ["STUDENT"] },
  { name: "faculty", label: "Faculté", type: "text", required: true, maxLength: 150, profiles: ["STUDENT"] },
  { name: "program", label: "Filière", type: "text", required: true, maxLength: 150, profiles: ["STUDENT"] },
  {
    name: "level",
    label: "Niveau",
    type: "select",
    required: true,
    options: ["LICENCE", "MASTER", "DOCTORAT"],
    profiles: ["STUDENT"],
  },
  {
    name: "institution",
    label: "Institution de rattachement",
    type: "text",
    required: true,
    maxLength: 200,
    profiles: ["RESEARCHER"],
  },
  {
    name: "grade",
    label: "Grade ou fonction",
    type: "select",
    required: true,
    options: ["Assistant", "Chef de travaux", "Professeur", "Chercheur", "Chercheur indépendant", "Autre"],
    profiles: ["RESEARCHER"],
  },
  {
    name: "highest_degree",
    label: "Diplôme le plus élevé",
    type: "select",
    required: true,
    options: ["Master", "DEA", "Doctorat", "Post-doctorat", "Autre"],
    profiles: ["RESEARCHER"],
  },
  {
    name: "research_domains",
    label: "Domaines de recherche",
    type: "textarea",
    required: true,
    maxLength: 500,
    profiles: ["RESEARCHER"],
  },
  { name: "orcid", label: "Identifiant ORCID (facultatif)", type: "text", required: false, maxLength: 19, profiles: ["RESEARCHER"] },
  { name: "skills", label: "Compétences (séparées par des virgules)", type: "textarea", required: false, maxLength: 1000 },
  { name: "experience", label: "Expérience pertinente", type: "textarea", required: false, maxLength: 2000 },
  { name: "cv", label: "CV (PDF)", type: "file", required: true },
  { name: "memoire", label: "Mémoire, article ou note de synthèse (PDF)", type: "file", required: false },
];

/** Champs applicables au profil du candidat. */
export function fieldsForProfile(schema: FormSchema, profile?: ApplicantProfile | null): FormSchema {
  if (!profile) return schema;
  return schema.filter((field) => !field.profiles || field.profiles.includes(profile));
}

/**
 * GEN-02 : validation stricte cote serveur des donnees soumises pour un
 * formulaire dynamique, contre le schema declare du guichet - independante
 * de toute validation deja faite cote client. Retourne les donnees nettoyees
 * (valeurs typees/trimees) plutot que les donnees brutes en entree.
 * @throws {ValidationError} si un champ requis est absent ou si une valeur ne
 * respecte pas le type/les options declares - le detail par champ est joint
 * a l'erreur.
 */
export function validateDynamicFormData(
  schema: FormSchema,
  data: Record<string, unknown>,
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const field of schema) {
    const raw = data[field.name];
    const isEmpty = raw === undefined || raw === null || raw === "";

    if (field.required && isEmpty) {
      errors[field.name] = "Champ obligatoire.";
      continue;
    }
    if (isEmpty) continue;

    switch (field.type) {
      case "text":
      case "textarea": {
        if (typeof raw !== "string") {
          errors[field.name] = "Valeur texte attendue.";
          break;
        }
        if (field.maxLength && raw.length > field.maxLength) {
          errors[field.name] = `Maximum ${field.maxLength} caracteres.`;
          break;
        }
        cleaned[field.name] = raw.trim();
        break;
      }
      case "number": {
        const num = Number(raw);
        if (Number.isNaN(num)) {
          errors[field.name] = "Valeur numerique attendue.";
          break;
        }
        cleaned[field.name] = num;
        break;
      }
      case "date": {
        const date = new Date(raw as string);
        if (Number.isNaN(date.getTime())) {
          errors[field.name] = "Date invalide.";
          break;
        }
        cleaned[field.name] = date.toISOString();
        break;
      }
      case "select": {
        if (typeof raw !== "string" || !(field.options ?? []).includes(raw)) {
          errors[field.name] = "Valeur non autorisee.";
          break;
        }
        cleaned[field.name] = raw;
        break;
      }
      case "multiselect": {
        if (!Array.isArray(raw) || !raw.every((v) => typeof v === "string" && (field.options ?? []).includes(v))) {
          errors[field.name] = "Valeurs non autorisees.";
          break;
        }
        cleaned[field.name] = raw;
        break;
      }
      case "checkbox": {
        cleaned[field.name] = Boolean(raw);
        break;
      }
      case "file": {
        // Les fichiers sont uploades separement (POST /api/v1/documents) puis references
        // ici par documentId (UUID) - jamais de contenu binaire dans le JSON du formulaire.
        if (typeof raw !== "string" || !/^[0-9a-f-]{36}$/i.test(raw)) {
          errors[field.name] = "Reference de document invalide.";
          break;
        }
        cleaned[field.name] = raw;
        break;
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new ValidationError("Le formulaire contient des erreurs.", errors);
  }
  return cleaned;
}
