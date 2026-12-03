import { describe, expect, it } from "vitest";
import {
  invitationBody,
  invitationErrors,
  isInvitationRefused,
  isLabNameMissing,
  kyuRegisterBody,
  registerBody,
  roleFromProfileParam,
  withNext,
  type InvitationValues,
} from "./registration-logic";
import { registerSchema } from "@/modules/auth/schemas";
import { ApiClientError } from "@/lib/api-client";

const base = {
  email: "jean@exemple.cd",
  password: "Ch4ng3-M0i-Svp!",
  fullName: "Jean Mokili",
  acceptTerms: true as const,
  acceptPolicies: true as const,
};

describe("lecture d'une invitation en echec", () => {
  it("ne declare l'invitation invalide que sur un refus de l'API", () => {
    for (const status of [400, 404, 409, 410]) expect(isInvitationRefused(new ApiClientError(status, "X", "x"))).toBe(true);
    for (const status of [408, 429, 500, 502, 503]) expect(isInvitationRefused(new ApiClientError(status, "X", "x"))).toBe(false);
    expect(isInvitationRefused(new TypeError("reseau"))).toBe(false);
  });
});

describe("profil et retour demande", () => {
  it("preselectionne le profil de ?profil=, « Étudiant » par defaut", () => {
    expect(roleFromProfileParam("detenteur")).toBe("TECH_HOLDER");
    expect(roleFromProfileParam(" Laboratoire ")).toBe("RESEARCH_CENTER");
    expect(roleFromProfileParam("inconnu")).toBe("STUDENT");
    expect(roleFromProfileParam(null)).toBe("STUDENT");
  });

  it("ne conserve ?next= que pour une adresse interne", () => {
    expect(withNext("/connexion", "/candidatures/elle-fournit-2027")).toBe("/connexion?next=%2Fcandidatures%2Felle-fournit-2027");
    expect(withNext("/inscription", "//pirate.example")).toBe("/inscription");
    expect(withNext("/inscription", "https://pirate.example")).toBe("/inscription");
    expect(withNext("/connexion", null)).toBe("/connexion");
  });
});

describe("corps de POST /auth/register", () => {
  it("n'envoie ni telephone vide ni champs d'organisation d'un autre profil", () => {
    const values = registerSchema.parse({ ...base, role: "COMPANY", phone: "", organization: "Reste d'un autre profil" });
    expect(registerBody(values)).toEqual({ ...base, role: "COMPANY" });
  });

  it("envoie les champs du detenteur de technologie", () => {
    const values = registerSchema.parse({
      ...base,
      role: "TECH_HOLDER",
      phone: "+51987654321",
      organization: " Procédés ",
      organizationAcronym: "PA",
      holderType: "INVENTOR",
      country: " Pérou ",
    });
    expect(registerBody(values)).toEqual({
      ...base,
      role: "TECH_HOLDER",
      phone: "+51987654321",
      organization: "Procédés",
      holderType: "INVENTOR",
      country: "Pérou",
    });
  });

  it("envoie le nom et le sigle du laboratoire, dont le nom est exige", () => {
    const values = registerSchema.parse({ ...base, role: "RESEARCH_CENTER", organization: "LHE", organizationAcronym: " L ", country: "RDC" });
    expect(registerBody(values)).toEqual({ ...base, role: "RESEARCH_CENTER", organization: "LHE", organizationAcronym: "L" });
    expect(isLabNameMissing("RESEARCH_CENTER", " a ")).toBe(true);
    expect(isLabNameMissing("RESEARCH_CENTER", "LHE")).toBe(false);
    expect(isLabNameMissing("COMPANY", "")).toBe(false);
  });
});

describe("inscription sur invitation", () => {
  const values: InvitationValues = {
    fullName: " Dr. Responsable ",
    organization: " Ministère ",
    email: " Contact@Exemple.cd ",
    phone: "  ",
    password: "Ch4ng3-M0i-Svp!",
    acceptTerms: true,
    acceptPolicies: true,
  };

  it("controle chaque etape", () => {
    const empty: InvitationValues = { fullName: "", organization: "", email: " ", phone: "", password: "court", acceptTerms: false, acceptPolicies: false };
    expect(Object.keys(invitationErrors("identite", empty, true))).toEqual(["organization", "fullName", "email"]);
    expect(Object.keys(invitationErrors("identite", empty, false))).toEqual(["fullName", "email"]);
    expect(Object.keys(invitationErrors("securite", empty, false))).toEqual(["password", "acceptTerms", "acceptPolicies"]);
    expect(invitationErrors("identite", values, true)).toEqual({});
    expect(invitationErrors("securite", values, true)).toEqual({});
  });

  it("construit le corps de la requete, institution seulement pour son invitation", () => {
    const expected = {
      email: "contact@exemple.cd",
      password: values.password,
      fullName: "Dr. Responsable",
      invitationToken: "jeton",
      acceptTerms: true,
      acceptPolicies: true,
    };
    expect(invitationBody(values, "jeton", false)).toEqual(expected);
    expect(invitationBody(values, "jeton", true)).toEqual({ ...expected, organization: "Ministère" });
  });
});

describe("corps de POST /kyu/inscription", () => {
  it("normalise le telephone et transmet les consentements", () => {
    expect(kyuRegisterBody({ email: "a@b.cd", phone: "0812345678", password: "x" })).toEqual({
      email: "a@b.cd",
      phone: "+243812345678",
      password: "x",
      acceptDataPolicy: true,
      acceptTerms: true,
      acceptPolicies: true,
    });
  });
});
