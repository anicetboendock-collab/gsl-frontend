import { describe, expect, it } from "vitest";
import {
  buildResearcherPayload,
  isOrcidInvalid,
  isYearsInvalid,
  parseDomains,
  validateResearcherStep,
  type ResearcherFormValues,
} from "./researcher-profile-logic";

const base: ResearcherFormValues = {
  institution: " UNIKIN ",
  grade: "",
  highestDegree: "MASTER",
  domains: "Hydrogéologie, , minerais ",
  orcid: "",
  years: "",
  bio: "  ",
};

describe("profil chercheur", () => {
  it("valide le format ORCID", () => {
    expect(isOrcidInvalid("")).toBe(false);
    expect(isOrcidInvalid("0000-0002-1825-0097")).toBe(false);
    expect(isOrcidInvalid("0000-0002-1825-009X")).toBe(false);
    expect(isOrcidInvalid("1234")).toBe(true);
  });
  it("découpe les domaines", () => {
    expect(parseDomains("a, ,b ,")).toEqual(["a", "b"]);
  });
  it("valide les années d'expérience", () => {
    expect(isYearsInvalid("")).toBe(false);
    expect(isYearsInvalid("12")).toBe(false);
    expect(isYearsInvalid("71")).toBe(true);
    expect(isYearsInvalid("2.5")).toBe(true);
    expect(isYearsInvalid("-1")).toBe(true);
  });
  it("signale les erreurs par étape", () => {
    expect(validateResearcherStep("parcours", { ...base, orcid: "x", years: "99" })).toEqual({
      orcid: expect.any(String),
      years: expect.any(String),
    });
    expect(validateResearcherStep("affiliation", { ...base, orcid: "x" })).toEqual({});
    const many = Array.from({ length: 16 }, (_, i) => `d${i}`).join(",");
    expect(validateResearcherStep("presentation", { ...base, domains: many }).domains).toBeDefined();
  });
  it("construit la charge utile avec null pour les champs vides", () => {
    expect(buildResearcherPayload(base, null)).toEqual({
      institution: "UNIKIN",
      researchCenterId: null,
      grade: null,
      highestDegree: "MASTER",
      researchDomains: ["Hydrogéologie", "minerais"],
      orcid: null,
      yearsOfExperience: null,
      bio: null,
    });
    expect(buildResearcherPayload({ ...base, years: "0" }, "c1").yearsOfExperience).toBe(0);
  });
});
