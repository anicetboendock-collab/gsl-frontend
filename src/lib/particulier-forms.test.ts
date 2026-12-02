import { describe, expect, it } from "vitest";
import { formErrors } from "./parrain-forms";
import {
  EMPTY_FICHE,
  childAuthorizationSchema,
  ficheStepErrors,
  ficheSteps,
  ficheToForm,
  firstInvalidFicheStep,
  mentorEngagementsSchema,
} from "./particulier-forms";

describe("fiche FE-GCL-PARTICULIER-2026", () => {
  it("aucune case n'est pré-cochée pour une fiche vierge", () => {
    const form = ficheToForm({ formCode: "FE", completed: false, email: "a@b.cd" });
    expect(form.acceptTerms).toBe(false);
    expect(form.newsletter).toBe(false);
    expect(form).not.toHaveProperty("email");
  });

  it("reprend les réponses enregistrées sans les champs hors fiche", () => {
    const form = ficheToForm({ formCode: "FE", completed: true, email: "a@b.cd", reference: "P-1", fullName: "Ada", usages: ["MENTOR"] });
    expect(form.fullName).toBe("Ada");
    expect(form.acceptTerms).toBe(true);
    expect(form).not.toHaveProperty("reference");
  });

  it("la rubrique 4 dépend des usages", () => {
    expect(ficheSteps(["DONATEUR"])).not.toContain("details");
    expect(ficheSteps(["DONATEUR", "PARENT"])).toContain("details");
  });

  it("valide chaque étape", () => {
    expect(Object.keys(ficheStepErrors("identite", EMPTY_FICHE)).sort()).toEqual(["ageRange", "sex"]);
    expect(ficheStepErrors("usages", EMPTY_FICHE)).toHaveProperty("usages");
    expect(ficheStepErrors("consentements", EMPTY_FICHE)).toHaveProperty("acceptTerms");
    const ok = { ...EMPTY_FICHE, sex: "FEMME", ageRange: "18_35", preferredLanguage: "FR", usages: ["DONATEUR"], acceptTerms: true };
    expect(firstInvalidFicheStep(ok)).toBeNull();
    expect(firstInvalidFicheStep({ ...ok, preferredLanguage: "" })).toBe("contact");
  });
});

describe("signatures", () => {
  it("l'autorisation et les engagements doivent être cochés", () => {
    expect(formErrors(childAuthorizationSchema, { authorize: false })).toHaveProperty("authorize");
    expect(formErrors(mentorEngagementsSchema, { confidentialityEngagement: true, noFeeEngagement: false })).toHaveProperty("noFeeEngagement");
  });
});
