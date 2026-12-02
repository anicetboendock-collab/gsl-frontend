import { describe, expect, it } from "vitest";
import { EMPTY_RUP_TREATMENT, isRupClosure, validateRupTreatment } from "@/lib/signalements-forms";

describe("validateRupTreatment", () => {
  it("refuse un traitement vide", () => {
    expect(validateRupTreatment(EMPTY_RUP_TREATMENT).form).toBeDefined();
    expect(validateRupTreatment({ status: "", response: "  ", note: " " }).form).toBeDefined();
  });

  it("accepte un statut, une réponse ou une note seuls", () => {
    expect(validateRupTreatment({ ...EMPTY_RUP_TREATMENT, status: "ACKNOWLEDGED" })).toEqual({});
    expect(validateRupTreatment({ ...EMPTY_RUP_TREATMENT, response: "Bien reçu." })).toEqual({});
    expect(validateRupTreatment({ ...EMPTY_RUP_TREATMENT, note: "À suivre" })).toEqual({});
  });

  it("exige une réponse de 10 caractères au moins pour clore", () => {
    expect(validateRupTreatment({ status: "CLOSED", response: "", note: "note" }).response).toBeDefined();
    expect(validateRupTreatment({ status: "CLOSED", response: "   court   ", note: "" }).response).toBeDefined();
    expect(validateRupTreatment({ status: "CLOSED", response: "Faits examinés et traités.", note: "" })).toEqual({});
  });
});

describe("isRupClosure", () => {
  it("ne demande une confirmation que pour la clôture", () => {
    expect(isRupClosure("CLOSED")).toBe(true);
    expect(isRupClosure("IN_PROGRESS")).toBe(false);
    expect(isRupClosure("")).toBe(false);
  });
});
