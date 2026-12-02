import type { FormSchema } from "@/modules/forms/dynamic-form";
import { validateStepFields } from "@/components/forms/dynamic-form-steps";

/**
 * Logique pure des candidatures (cahier des charges §4.4) : pièces requises, contrôle de complétude
 * avant « soumise », et lecture du cycle de revue. Testée dans application-review.test.ts.
 */

export interface RequiredDocument {
  name: string;
  label: string;
  required: boolean;
  attached: boolean;
}

/** Pièces demandées par le formulaire (champs fichier) : CV obligatoire, mémoire ou note de synthèse facultatifs. */
export function documentChecklist(schema: FormSchema, formData: Record<string, unknown>): RequiredDocument[] {
  return schema
    .filter((field) => field.type === "file")
    .map((field) => {
      const value = formData[field.name];
      return {
        name: field.name,
        label: field.label,
        required: field.required,
        attached: typeof value === "string" && value.length > 0,
      };
    });
}

export interface MissingItem {
  name: string;
  label: string;
  message: string;
}

export interface CompletenessReport {
  complete: boolean;
  missing: MissingItem[];
}

/**
 * Contrôle de complétude du brouillon avant soumission : tous les champs obligatoires du formulaire
 * (dont les pièces obligatoires) sont renseignés et valides. Le serveur refait la même validation.
 */
export function checkApplicationCompleteness(schema: FormSchema, formData: Record<string, unknown>): CompletenessReport {
  const errors = validateStepFields(schema, formData);
  const missing: MissingItem[] = schema
    .filter((field) => errors[field.name])
    .map((field) => ({
      name: field.name,
      label: field.label,
      message: field.type === "file" && field.required ? "Pièce obligatoire manquante." : errors[field.name]!,
    }));
  return { complete: missing.length === 0, missing };
}

export type StageState = "done" | "current" | "pending" | "failed";

export interface ReviewStage {
  id: "SUBMITTED" | "UNDER_REVIEW" | "DECISION";
  label: string;
  state: StageState;
}

const DECISION_LABELS: Record<string, string> = {
  INCOMPLETE: "Incomplète",
  VALIDATED: "Validée",
  REJECTED: "Rejetée",
};

/**
 * Cycle de revue affiché à l'étudiant et au chercheur : soumise → en revue → décision
 * (incomplète | validée | rejetée). Un brouillon n'a encore franchi aucune étape.
 */
export function reviewStages(status: string): ReviewStage[] {
  const decided = status in DECISION_LABELS;
  // Dernière étape atteinte : -1 pour un brouillon, 0 soumise, 1 en revue, 2 décision rendue.
  const reached = decided ? 2 : status === "UNDER_REVIEW" ? 1 : status === "SUBMITTED" ? 0 : -1;
  const decisionState: StageState = status === "REJECTED" ? "failed" : status === "VALIDATED" ? "done" : "current";
  const base: Array<Pick<ReviewStage, "id" | "label">> = [
    { id: "SUBMITTED", label: "Soumise" },
    { id: "UNDER_REVIEW", label: "En revue" },
    { id: "DECISION", label: decided ? DECISION_LABELS[status]! : "Décision" },
  ];
  return base.map((stage, index) => ({
    ...stage,
    state: index < reached ? "done" : index === reached ? (index === 2 ? decisionState : "current") : "pending",
  }));
}

export interface DecisionNotice {
  tone: "warning" | "success" | "danger" | "info";
  title: string;
  body: string;
}

/** Message affiché selon le statut de revue ; `null` pour un brouillon. */
export function decisionNotice(status: string, comment: string | null, score: number | null): DecisionNotice | null {
  const scoreText = score !== null ? ` Score attribué : ${score}/100.` : "";
  switch (status) {
    case "SUBMITTED":
      return {
        tone: "info",
        title: "Candidature soumise",
        body: "Elle est en attente de prise en charge par le guichet. Vous serez informé dès le début de la revue.",
      };
    case "UNDER_REVIEW":
      return { tone: "info", title: "Candidature en revue", body: "Le guichet examine votre dossier." };
    case "INCOMPLETE":
      return {
        tone: "warning",
        title: "Candidature incomplète",
        body: comment
          ? "Le guichet demande des compléments avant de poursuivre la revue. Lisez son commentaire ci-dessous."
          : "Le guichet estime que votre dossier est incomplet (aucun commentaire n'a été joint).",
      };
    case "VALIDATED":
      return { tone: "success", title: "Candidature validée", body: `Félicitations, votre candidature est retenue.${scoreText}` };
    case "REJECTED":
      return { tone: "danger", title: "Candidature rejetée", body: `Votre candidature n'a pas été retenue.${scoreText}` };
    default:
      return null;
  }
}
