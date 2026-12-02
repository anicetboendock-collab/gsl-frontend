import { describe, expect, it } from "vitest";
import {
  accountSchema,
  attestationErrors,
  avisBody,
  avisBudgetErrors,
  avisDecisionErrors,
  changedConditions,
  cycleEntries,
  cycleInvalidMonths,
  designationErrors,
  donationSchema,
  fideleCommunitySchema,
  fideleProfileSchema,
  isAmount,
  jobsErrors,
  parseParam,
  parseRoles,
  phoneSchema,
  pvErrors,
  pvLines,
  surveyErrors,
  zodErrors,
  type AvisDraft,
} from "@/lib/dcl-forms";

const AVIS: AvisDraft = { viabilite: "", marche: "", conformiteLoi: "", absencePreteNom: true, decision: "VALIDE", commentaire: "", montantCibleUsd: "1500.50" };

describe("montants", () => {
  it("exige le point décimal, refuse la virgule, le négatif et le texte", () => {
    expect(isAmount("12,5")).toBe(false);
    expect(isAmount("12.5")).toBe(true);
    expect(isAmount("1 500.25")).toBe(false);
    expect(isAmount("-1")).toBe(false);
    expect(isAmount("abc")).toBe(false);
    expect(isAmount("0", { positive: true })).toBe(false);
  });
});

describe("inscriptions", () => {
  it("exige une communauté, partenaire ou nommée", () => {
    expect(zodErrors(fideleCommunitySchema, { egliseId: "", egliseNonPartenaire: " " })).toHaveProperty("egliseNonPartenaire");
    expect(zodErrors(fideleCommunitySchema, { egliseId: "e1", egliseNonPartenaire: "" })).toEqual({});
  });

  it("contrôle la fiche, la précision « Autre » et les années", () => {
    const errors = zodErrors(fideleProfileSchema, {
      nom: "Ilunga",
      anneeNaissance: "90",
      membreDepuisAnnee: "2010",
      commune: "Gombe",
      ville: "Kinshasa",
      responsabilite: "AUTRE",
      responsabiliteAutre: "",
    });
    expect(Object.keys(errors)).toEqual(expect.arrayContaining(["anneeNaissance"]));
  });

  it("contrôle le téléphone, le code et le mot de passe", () => {
    expect(zodErrors(phoneSchema, { telephone: "+243810000000", codeSms: "123456" })).toEqual({});
    expect(zodErrors(phoneSchema, { telephone: "123", codeSms: "ab" })).toHaveProperty("codeSms");
    expect(zodErrors(accountSchema, { email: "a@b.cd", password: "court" })).toHaveProperty("password");
    expect(zodErrors(accountSchema, { email: "a@b.cd", password: "MotDePasse-2027" })).toEqual({});
  });
});

describe("désignation, collectes, rôles", () => {
  it("exige le responsable et les trois réponses", () => {
    expect(Object.keys(designationErrors("", ["a", " ", "c"]))).toEqual(["responsableId", "q1"]);
    expect(designationErrors("r1", ["a", "b", "c"])).toEqual({});
  });

  it("construit les lignes du PV et signale une saisie vide ou fautive", () => {
    const amounts = { p1: { USD: "10.5", CDF: "" }, p2: { USD: "", CDF: "2000" } };
    expect(pvErrors("d1", amounts)).toEqual({});
    expect(pvLines(amounts)).toEqual([
      { projetId: "p1", devise: "USD", montant: "10.5" },
      { projetId: "p2", devise: "CDF", montant: "2000" },
    ]);
    expect(pvErrors("", {})).toHaveProperty("lignes");
    expect(pvErrors("d1", { p1: { USD: "x", CDF: "" } })).toHaveProperty("lignes");
  });

  it("refuse un don sans montant positif", () => {
    expect(zodErrors(donationSchema, { projetId: "p", montant: "0" })).toHaveProperty("montant");
  });

  it("signale les lignes de rôles fautives", () => {
    expect(parseRoles("a@b.cd;tresorier\n\nfaux;PASTEUR\nc@d.cd;CHEF")).toEqual({
      roles: [{ email: "a@b.cd", role: "TRESORIER" }],
      invalid: [3, 4],
    });
  });
});

describe("équipe GCL", () => {
  it("exige un retour motivé de 10 caractères pour « À retravailler »", () => {
    expect(avisDecisionErrors({ ...AVIS, decision: "A_RETRAVAILLER", commentaire: "court" })).toHaveProperty("commentaire");
    expect(avisDecisionErrors(AVIS)).toEqual({});
  });

  it("contrôle le budget et met en forme le corps de l'avis", () => {
    const tranches = [
      { rang: 1, montantUsd: "100", jalonRequis: "", beneficiairePaiement: "Porteur" },
      { rang: 2, montantUsd: "50", jalonRequis: "", beneficiairePaiement: "Fournisseur" },
    ];
    expect(avisBudgetErrors([{ libelle: "Four", montantUsd: "" }], tranches)).toHaveProperty("postes");
    expect(avisBudgetErrors([], tranches)).toHaveProperty("tranches");
    const body = avisBody(AVIS, [{ libelle: "", montantUsd: "" }], tranches);
    expect(body.montantCibleUsd).toBe("1500.50");
    expect(body.postesBudget).toEqual([]);
    expect(body.tranches[0]?.jalonRequis).toBeNull();
  });

  it("exige l'Attestation au jalon M12 et un commentaire", () => {
    expect(Object.keys(attestationErrors("M12", "", ""))).toEqual(["attestationGclId", "commentaire"]);
    expect(attestationErrors("M3", "", "Pièces vérifiées")).toEqual({});
  });

  it("contrôle les emplois, la maturité et le cycle", () => {
    expect(jobsErrors("2027-03-31", "3")).toEqual({});
    expect(jobsErrors("", "-1")).toHaveProperty("emplois");
    expect(changedConditions([{ code: "A", remplie: false }, { code: "B", remplie: true }], { A: true, B: true })).toEqual([{ code: "A", remplie: true }]);
    expect(cycleInvalidMonths({ 1: "13", 2: "3", 3: "" })).toEqual([1]);
    expect(cycleEntries({ 2: "3", 3: "" }, "T", 2027)).toEqual([{ tradition: "T", annee: 2027, mois: 2, moisCycle: 3 }]);
  });

  it("lit les paramètres et refuse un JSON invalide", () => {
    expect(parseParam("int", "5")).toEqual({ ok: true, value: 5 });
    expect(parseParam("int", "5,2").ok).toBe(false);
    expect(parseParam("json", "{").ok).toBe(false);
    expect(parseParam("bool", "false")).toEqual({ ok: true, value: false });
  });

  it("contrôle un sondage", () => {
    expect(surveyErrors("e", "10", "11")).toHaveProperty("nonConfirmes");
    expect(surveyErrors("e", "10", "")).toEqual({});
  });
});
