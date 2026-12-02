import { describe, expect, it } from "vitest";
import { EMPTY_OWNERSHIP, isOwnershipEligible, ownershipStepErrors } from "./elle-fournit-ownership";

describe("déclaration de propriété effective", () => {
  it("rien n'est pré-rempli ni pré-coché", () => {
    expect(EMPTY_OWNERSHIP.honourSigned).toBe(false);
    expect(EMPTY_OWNERSHIP.zeroChildLabor).toBe(false);
    expect(Object.keys(ownershipStepErrors("declaration", EMPTY_OWNERSHIP))).toHaveLength(2);
  });

  it("pourcentages de 0 à 100", () => {
    const draft = { ...EMPTY_OWNERSHIP, womenCapitalPct: "120", womenVotesPct: "60", hasPortage: "Non" };
    expect(Object.keys(ownershipStepErrors("propriete", draft))).toEqual(["womenCapitalPct"]);
  });

  it("éligibilité : 51 % sans portage", () => {
    expect(isOwnershipEligible({ womenCapitalPct: "51", womenVotesPct: "80", hasPortage: "Non" })).toBe(true);
    expect(isOwnershipEligible({ womenCapitalPct: "50", womenVotesPct: "80", hasPortage: "Non" })).toBe(false);
    expect(isOwnershipEligible({ womenCapitalPct: "80", womenVotesPct: "80", hasPortage: "Oui" })).toBe(false);
  });
});
