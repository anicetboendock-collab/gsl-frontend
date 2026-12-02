import { describe, expect, it } from "vitest";
import {
  PARENTAL_AUTH_STATUS_LABELS,
  documentConfidentialityLabel,
  hasErrors,
  parseFronts,
  statusInfo,
  validateAppelStep,
  validateCenter,
  validateEventStep,
  validateInstitutionInvite,
  validateParrainMandate,
  validatePartnerDecision,
  validateReason,
  validateTeamFiche,
} from "./admin-programme";

describe("validateReason", () => {
  it("refuse un motif vide ou trop court", () => {
    expect(validateReason("")).toMatch(/motif/i);
    expect(validateReason("   court ")).toMatch(/au moins 10/);
  });
  it("accepte un motif suffisant", () => {
    expect(validateReason("Pièces incomplètes, à refaire")).toBeUndefined();
  });
});

describe("validateInstitutionInvite", () => {
  it("exige nom, contact et e-mail valide", () => {
    const errors = validateInstitutionInvite({ organizationName: "", contactName: "A", email: "x" });
    expect(Object.keys(errors).sort()).toEqual(["contactName", "email", "organizationName"]);
    expect(hasErrors(validateInstitutionInvite({ organizationName: "Ministère", contactName: "Jean", email: "j@exemple.cd" }))).toBe(false);
  });
});

describe("validateParrainMandate", () => {
  const base = { title: "", fullName: "", email: "", designationDate: "2026-01-01", startDate: "2026-02-01", endDate: "2027-02-01", fronts: "" };
  it("accepte un mandat cohérent", () => expect(hasErrors(validateParrainMandate(base))).toBe(false));
  it("refuse une fin antérieure au début", () => {
    expect(validateParrainMandate({ ...base, endDate: "2026-01-15" }).endDate).toMatch(/précède/);
  });
});

describe("validateCenter", () => {
  it("exige les deux champs du responsable ou aucun", () => {
    expect(validateCenter({ name: "Centre X", responsibleName: "Ann", responsibleEmail: "" }).responsibleEmail).toBeDefined();
    expect(validateCenter({ name: "Centre X", responsibleName: "", responsibleEmail: "a@b.cd" }).responsibleName).toBeDefined();
    expect(hasErrors(validateCenter({ name: "Centre X", responsibleName: "", responsibleEmail: "" }))).toBe(false);
  });
});

describe("validateTeamFiche", () => {
  it("exige la date quand l'accord écrit est coché", () => {
    expect(validateTeamFiche({ fonction: "Directeur", accordEcritRecu: true, accordEcritDate: "" }).accordEcritDate).toBeDefined();
    expect(hasErrors(validateTeamFiche({ fonction: "Directeur", accordEcritRecu: false, accordEcritDate: "" }))).toBe(false);
  });
});

describe("validateEventStep", () => {
  it("refuse la publication sans date de début", () => {
    expect(validateEventStep("publication", { name: "Forum", start: "", end: "", isPublished: true }).isPublished).toBeDefined();
    expect(hasErrors(validateEventStep("publication", { name: "Forum", start: "2026-12-01T09:00", end: "", isPublished: true }))).toBe(false);
  });
});

describe("validateAppelStep", () => {
  it("contrôle la référence, l'objet et l'ordre des dates d'un achat", () => {
    expect(
      Object.keys(validateAppelStep("publication", { reference: "A", objet: "", dateLimiteQuestions: "", dateLimiteDepot: "", rubrique: "ACHATS" })),
    ).toEqual(["reference", "objet"]);
    const dates = { reference: "REF-1", objet: "Objet valide", dateLimiteQuestions: "2099-01-20T10:00", dateLimiteDepot: "2099-01-10T10:00", rubrique: "ACHATS" };
    expect(validateAppelStep("calendrier", dates).dateLimiteDepot).toBeDefined();
  });
});

describe("validatePartnerDecision", () => {
  it("exige la recevabilité et un motif (suite donnée)", () => {
    const errors = validatePartnerDecision({ admissibility: "", followUp: "", reputationCheck: "", reputationReserves: "" });
    expect(errors.admissibility).toBeDefined();
    expect(errors.followUp).toBeDefined();
  });
  it("exige les réserves quand elles sont annoncées", () => {
    expect(
      validatePartnerDecision({ admissibility: "RECEVABLE", followUp: "Dossier complet et conforme", reputationCheck: "RESERVES", reputationReserves: "" })
        .reputationReserves,
    ).toBeDefined();
  });
});

describe("libellés de statut", () => {
  it("affiche les statuts en clair et jamais une valeur brute inconnue", () => {
    expect(statusInfo(PARENTAL_AUTH_STATUS_LABELS, "VALIDATED").label).toBe("Validée");
    expect(statusInfo(PARENTAL_AUTH_STATUS_LABELS, "XYZ").label).toBe("Statut non reconnu");
    expect(documentConfidentialityLabel("INTERNAL")).toBe("Interne au Programme");
    expect(documentConfidentialityLabel("PUBLIC")).not.toBe("PUBLIC");
  });
});

describe("parseFronts", () => {
  it("découpe et nettoie la liste", () => expect(parseFronts(" a, ,b ,")).toEqual(["a", "b"]));
});
