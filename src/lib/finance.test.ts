import { describe, expect, it } from "vitest";
import { ApiClientError } from "./api-client";
import { financeError, isMfaRequired, queryString } from "./finance";

describe("accès financiers", () => {
  it("ne demande la double authentification que sur le code prévu", () => {
    expect(isMfaRequired(new ApiClientError(403, "MFA_REQUIRED", "x"))).toBe(true);
    expect(isMfaRequired(new ApiClientError(403, "FORBIDDEN", "x"))).toBe(false);
    expect(isMfaRequired({ code: "MFA_REQUIRED" })).toBe(false);
  });

  it("n'affiche que les messages de l'API", () => {
    expect(financeError(new ApiClientError(409, "X", "Seuil dépassé."))).toBe("Seuil dépassé.");
    expect(financeError(new Error("trace interne"))).toBe("Une erreur est survenue.");
  });

  it("construit la requête sans les filtres vides", () => {
    expect(queryString({})).toBe("");
    expect(queryString({ a: "1", b: "", c: null, d: undefined, e: "x&y" })).toBe("?a=1&e=x%26y");
  });
});
