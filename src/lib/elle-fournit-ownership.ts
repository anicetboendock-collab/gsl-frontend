/**
 * Déclaration de propriété effective GCL-EF-FORM-2026-01 (espace participante, démonstration sans API) : contrôles par
 * étape et règle d'éligibilité des 51 %. Logique pure, couverte par `elle-fournit-ownership.test.ts`.
 */
import { z } from "zod";
import { formErrors, requiredText, type FormErrors } from "@/lib/parrain-forms";

export const CHECKLIST_PIECES = [
  "Statuts à jour et, le cas échéant, leurs modifications",
  "Extrait récent du RCCM",
  "Procès-verbal de nomination de la dirigeante",
  "Registre des associés ou liste certifiée des associés",
  "Attestation bancaire indiquant les signataires du compte",
  "Pièce d'identité de chaque associée et de la dirigeante",
  "Preuve des apports au capital (relevé, acte notarié)",
  "Pacte d'associés, procurations ou conventions de gestion, s'ils existent",
];

export const EMPTY_OWNERSHIP = {
  companyName: "",
  legalForm: "",
  rccm: "",
  nif: "",
  womenCapitalPct: "",
  womenVotesPct: "",
  hasPortage: "",
  directorName: "",
  directorSince: "",
  directorTime: "",
  generalProxy: "",
  decisionsControl: "",
  sharesPremises: "",
  pieces: [] as string[],
  honourSigned: false,
  zeroChildLabor: false,
};

export type OwnershipDraft = typeof EMPTY_OWNERSHIP;
export type OwnershipStep = "identification" | "propriete" | "direction" | "declaration";

const percent = () =>
  requiredText().refine((v) => Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 100, "Pourcentage de 0 à 100.");
const checked = () => z.literal(true, { errorMap: () => ({ message: "Cette case est obligatoire." }) });

const SCHEMAS: Record<OwnershipStep, z.ZodTypeAny> = {
  identification: z.object({ companyName: requiredText(), legalForm: requiredText() }),
  propriete: z.object({ womenCapitalPct: percent(), womenVotesPct: percent(), hasPortage: requiredText() }),
  direction: z.object({ directorName: requiredText() }),
  declaration: z.object({ honourSigned: checked(), zeroChildLabor: checked() }),
};

export function ownershipStepErrors(step: OwnershipStep, draft: OwnershipDraft): FormErrors {
  return formErrors(SCHEMAS[step], draft);
}

/** Catégorie A : au moins 51 % du capital et des droits de vote, sans portage. */
export function isOwnershipEligible(draft: Pick<OwnershipDraft, "womenCapitalPct" | "womenVotesPct" | "hasPortage">): boolean {
  return Number(draft.womenCapitalPct) >= 51 && Number(draft.womenVotesPct) >= 51 && draft.hasPortage === "Non";
}
