import { describe, expect, it } from "vitest";
import { declarationSchema, engagementSchema, expenseFileError, expenseSchema, formErrors } from "./parrain-forms";

describe("saisies de l'espace Parrain", () => {
  it("déclaration : intérêts obligatoires, conflit facultatif", () => {
    expect(formErrors(declarationSchema, { interests: "  abc ", conflict: "" })).toHaveProperty("interests");
    expect(formErrors(declarationSchema, { interests: "Administrateur", conflict: "" })).toEqual({});
  });

  it("engagement : front, période et actions d'au moins 10 caractères", () => {
    expect(Object.keys(formErrors(engagementSchema, { front: "", period: "", actions: "court" })).sort()).toEqual(["actions", "front", "period"]);
    expect(formErrors(engagementSchema, { front: "Autre", period: "T4 2026", actions: "Deux rencontres tenues." })).toEqual({});
  });

  it("frais : montant positif, devise connue", () => {
    const base = { spentOn: "2026-12-01", nature: "Taxi", amount: "12.50", currency: "USD" };
    expect(formErrors(expenseSchema, base)).toEqual({});
    expect(formErrors(expenseSchema, { ...base, amount: "-1" })).toHaveProperty("amount");
    expect(formErrors(expenseSchema, { ...base, amount: "" })).toHaveProperty("amount");
    expect(formErrors(expenseSchema, { ...base, currency: "EUR" })).toHaveProperty("currency");
  });

  it("justificatif : PDF ou image seulement", () => {
    expect(expenseFileError(null)).toBeUndefined();
    expect(expenseFileError({ type: "application/pdf" })).toBeUndefined();
    expect(expenseFileError({ type: "text/html" })).toBeDefined();
  });
});
