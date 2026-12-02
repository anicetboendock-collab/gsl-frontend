import { describe, expect, it } from "vitest";
import { elleFournitStepErrors, engineerStepErrors, firstPartnerErrorStep, partnerStepErrors } from "./dossier-steps";

const TODAY = "2026-12-02";

describe("contrôles de format par étape", () => {
  it("un brouillon vide ne bloque aucune étape", () => {
    for (let step = 1; step <= 8; step++) {
      expect(elleFournitStepErrors(step, {}, TODAY)).toEqual([]);
      expect(engineerStepErrors(step, {}, TODAY)).toEqual([]);
    }
  });

  it("Elle Fournit : courriel, date, effectifs et parts", () => {
    expect(elleFournitStepErrors(2, { email: "x@", date_naissance: "2030-01-01" }, TODAY)).toHaveLength(2);
    expect(elleFournitStepErrors(3, { employes_total: "3", employes_femmes: "4" }, TODAY)).toHaveLength(1);
    expect(elleFournitStepErrors(3, { employes_total: 3, employes_femmes: 2 }, TODAY)).toEqual([]);
    expect(elleFournitStepErrors(4, { part_capital_femmes: "120", part_votes_femmes: "51.5" }, TODAY)).toHaveLength(1);
  });

  it("Réserve : année du diplôme et courriel de la PME", () => {
    expect(engineerStepErrors(2, { diplome_annee: "18" }, TODAY)).toHaveLength(1);
    expect(engineerStepErrors(2, { diplome_annee: 2020 }, TODAY)).toEqual([]);
    expect(engineerStepErrors(6, { pme_email: "pme.cd" }, TODAY)).toHaveLength(1);
  });
});

describe("formulaire partenaire en trois étapes", () => {
  const errors = { "ef-email": "x", "ef-consent": "y" };
  it("répartit les erreurs par étape", () => {
    expect(partnerStepErrors(0, errors)).toEqual({});
    expect(partnerStepErrors(1, errors)).toEqual({ "ef-email": "x" });
    expect(firstPartnerErrorStep(errors)).toBe(1);
    expect(firstPartnerErrorStep({})).toBe(0);
  });
});
