/**
 * Saisies de l'espace Particuliers (fiche FE-GCL-PARTICULIER-2026, enfant, idée, mentorat) : contrôles par étape de
 * modale. Logique pure (couverte par `particulier-forms.test.ts`). Les corps envoyés à `/particulier/*` ne changent pas.
 */
import { z } from "zod";
import { formErrors, minText, requiredText, type FormErrors } from "@/lib/parrain-forms";
import type { ParticulierFiche } from "@/lib/particuliers";

export type FicheForm = Required<Omit<ParticulierFiche, "formCode" | "completed" | "reference" | "email">> & { acceptTerms: boolean };

export const EMPTY_FICHE: FicheForm = {
  fullName: "", sex: "", ageRange: "", nationality: "", residence: "", phone: "", preferredLanguage: "", usages: [],
  faithCommunity: "", worshipPlace: "", ideaSectorProvince: "", ideaDescription: "", ideaStage: "", mentorDomains: "",
  mentorExperience: "", mentorAvailabilityLanguages: "", mentorCompanyLink: "", childName: "", childAgeSchool: "",
  childRelationship: "", namePublication: "", newsletter: false, acceptTerms: false,
};

/** Saisie de départ : la fiche enregistrée. La case des conditions n'est cochée que si la fiche a déjà été validée avec elle. */
export function ficheToForm(fiche: ParticulierFiche): FicheForm {
  return {
    ...EMPTY_FICHE,
    ...Object.fromEntries(Object.entries(fiche).filter(([k, v]) => k in EMPTY_FICHE && v !== undefined && v !== null)),
    acceptTerms: fiche.completed,
  };
}

const USAGES_WITH_DETAILS = ["FOI_PROSPERITE", "PORTEUR_IDEE", "MENTOR", "PARENT"];

export type FicheStepId = "identite" | "contact" | "usages" | "details" | "consentements";

/** Étapes de la fiche : la rubrique 4 n'apparaît que si un usage coché la demande. */
export function ficheSteps(usages: string[]): FicheStepId[] {
  const details = usages.some((u) => USAGES_WITH_DETAILS.includes(u));
  return ["identite", "contact", "usages", ...(details ? (["details"] as const) : []), "consentements"];
}

const chosen = () => z.string().min(1, "Choisissez une réponse.");
const accepted = (message: string) => z.literal(true, { errorMap: () => ({ message }) });

const FICHE_SCHEMAS: Record<FicheStepId, z.ZodTypeAny> = {
  identite: z.object({ sex: chosen(), ageRange: chosen() }),
  contact: z.object({ preferredLanguage: chosen() }),
  usages: z.object({ usages: z.array(z.string()).min(1, "Choisissez au moins un usage.") }),
  details: z.object({}),
  consentements: z.object({ acceptTerms: accepted("Cette acceptation est obligatoire.") }),
};

export function ficheStepErrors(step: FicheStepId, form: FicheForm): FormErrors {
  return formErrors(FICHE_SCHEMAS[step], form);
}

/** Première étape incomplète (contrôle final avant envoi), ou null. */
export function firstInvalidFicheStep(form: FicheForm): FicheStepId | null {
  return ficheSteps(form.usages).find((s) => Object.keys(ficheStepErrors(s, form)).length > 0) ?? null;
}

export const childSchema = z.object({ childName: requiredText(), childAgeSchool: requiredText(), childRelationship: requiredText() });

export const childAuthorizationSchema = z.object({ authorize: accepted("Cochez l'autorisation écrite pour signer.") });

export const ideaSchema = z.object({ sectorProvince: requiredText(), stage: requiredText(), description: minText(10) });

export const mentorSkillsSchema = z.object({
  domains: requiredText(),
  experience: requiredText(),
  availabilityLanguages: requiredText(),
  companyLink: z.string(),
});

export const mentorEngagementsSchema = z.object({
  confidentialityEngagement: accepted("Cet engagement est obligatoire."),
  noFeeEngagement: accepted("Cet engagement est obligatoire."),
});
