import { describe, expect, it } from "vitest";
import {
  canSignMinutes,
  declaredConflicts,
  hasErrors,
  scoresSummary,
  validateAttestation,
  validateCancellation,
  validateCertification,
  validateConflictNatures,
  validateDeliberation,
  validateDossierChoice,
  validateReportPeriod,
  validateScores,
  validateSessionForm,
  validateTargets,
  validateWithdrawal,
} from "@/lib/juries-forms";

const criteria = [
  { code: "A", label: "Impact", max: 5 },
  { code: "B", label: "Faisabilité", max: 10 },
];

describe("session", () => {
  const ok = { title: "Jury E2E", scheduledAt: "2027-03-15T09:00", mode: "PRESENTIEL" as const, place: "", videoLink: "" };
  it("accepte une session complète", () => expect(hasErrors(validateSessionForm(ok))).toBe(false));
  it("exige un intitulé et une date", () => {
    const e = validateSessionForm({ ...ok, title: " ", scheduledAt: "" });
    expect(e.title).toBeDefined();
    expect(e.scheduledAt).toBeDefined();
  });
  it("refuse une fin antérieure au début", () => {
    expect(validateSessionForm({ ...ok, endsAt: "2027-03-15T08:00" }).endsAt).toMatch(/postérieure/);
  });
  it("refuse un lien de visio qui n'est pas http(s)", () => {
    expect(validateSessionForm({ ...ok, mode: "VISIO", videoLink: "javascript:alert(1)" }).videoLink).toBeDefined();
    expect(validateSessionForm({ ...ok, mode: "VISIO", videoLink: "https://meet.example/x" }).videoLink).toBeUndefined();
  });
});

describe("motifs", () => {
  it("annulation : 10 caractères au moins", () => {
    expect(validateCancellation("Motif assez long")).toBeUndefined();
    expect(validateCancellation("court")).toMatch(/10/);
    expect(validateCancellation("   ")).toBeDefined();
  });
  it("retrait : motif exigé seulement après convocation", () => {
    expect(validateWithdrawal("", false)).toBeUndefined();
    expect(validateWithdrawal("", true)).toBeDefined();
    expect(validateWithdrawal("Indisponible ce jour", true)).toBeUndefined();
  });
});

describe("dossiers", () => {
  it("bootcamp : libellé libre, sinon un dossier choisi", () => {
    expect(validateDossierChoice("BOOTCAMP_NMVF", { choice: "", title: "" })).toBeDefined();
    expect(validateDossierChoice("BOOTCAMP_NMVF", { choice: "", title: "Awa" })).toBeUndefined();
    expect(validateDossierChoice("JURY_SPECIAL", { choice: "", title: "x" })).toBeDefined();
    expect(validateDossierChoice("JURY_SPECIAL", { choice: "id", title: "" })).toBeUndefined();
  });
});

describe("délibération", () => {
  const form = { outcome: "ACCEPTE", motivation: "Dossier solide et complet", votesFor: "3", votesAgainst: "", abstentions: "0" };
  it("accepte une décision motivée", () => expect(hasErrors(validateDeliberation(form))).toBe(false));
  it("exige une motivation de 10 caractères", () => expect(validateDeliberation({ ...form, motivation: "ok" }).motivation).toBeDefined());
  it("refuse des voix non entières", () => expect(validateDeliberation({ ...form, votesFor: "-1" }).votesFor).toBeDefined());
  it("signale le quorum non atteint", () => expect(validateDeliberation(form, { evaluations: 1, quorum: 3 }).quorum).toMatch(/Quorum/));
});

describe("notation", () => {
  it("exige une note par critère, dans la limite du maximum", () => {
    expect(hasErrors(validateScores(criteria, { A: "5", B: "10" }))).toBe(false);
    const e = validateScores(criteria, { A: "6", B: "" });
    expect(e.A).toMatch(/Maximum 5/);
    expect(e.B).toBeDefined();
    expect(validateScores(criteria, { A: "1.5", B: "2" }).A).toBeDefined();
  });
  it("totalise les notes saisies", () => expect(scoresSummary(criteria, { A: "4", B: "" })).toEqual({ total: 4, max: 15 }));
});

describe("conflits d'intérêts", () => {
  it("ne garde que les conflits renseignés", () => {
    expect(declaredConflicts({ d1: "Ancien collègue", d2: "  ", d3: "" })).toEqual([{ dossierId: "d1", nature: "Ancien collègue" }]);
  });
  it("refuse une nature trop courte", () => expect(validateConflictNatures({ d1: "ab" }).d1).toBeDefined());
  it("exige l'attestation", () => {
    expect(validateAttestation(false)).toBeDefined();
    expect(validateAttestation(true)).toBeUndefined();
  });
});

describe("certification, rapports, cibles", () => {
  it("certification : cabinet obligatoire, PDF de 10 Mo au plus", () => {
    expect(validateCertification({ firm: "", dueDate: "" }, null).firm).toBeDefined();
    expect(validateCertification({ firm: "X", dueDate: "2027-01-01" }, { type: "image/png", size: 10 }).file).toBeDefined();
    expect(validateCertification({ firm: "X", dueDate: "" }, { type: "application/pdf", size: 11 * 1024 * 1024 }).file).toBeDefined();
    expect(hasErrors(validateCertification({ firm: "X", dueDate: "" }, { type: "application/pdf", size: 1000 }))).toBe(false);
  });
  it("période de rapport ordonnée", () => {
    expect(validateReportPeriod({ periodStart: "2027-02-01", periodEnd: "2027-01-01" }).periodEnd).toBeDefined();
    expect(hasErrors(validateReportPeriod({ periodStart: "2027-01-01", periodEnd: "2027-02-01" }))).toBe(false);
  });
  it("cibles : positives, vides tolérées", () => {
    expect(hasErrors(validateTargets({ a: "", b: "12" }))).toBe(false);
    expect(validateTargets({ a: "-3" }).a).toBeDefined();
    expect(validateTargets({ a: "abc" }).a).toBeDefined();
  });
});

describe("signature du procès-verbal", () => {
  it("jamais pour son préparateur ni deux fois", () => {
    expect(canSignMinutes({ canSign: true, isPreparer: false, mySignatureAt: null })).toBe(true);
    expect(canSignMinutes({ canSign: true, isPreparer: true, mySignatureAt: null })).toBe(false);
    expect(canSignMinutes({ canSign: true, isPreparer: false, mySignatureAt: "2027-01-01" })).toBe(false);
    expect(canSignMinutes({ canSign: false, isPreparer: false, mySignatureAt: null })).toBe(false);
  });
});
