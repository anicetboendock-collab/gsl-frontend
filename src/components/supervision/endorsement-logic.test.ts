import { describe, expect, it } from "vitest";
import {
  countByStatus,
  endorsementProgress,
  filterRequests,
  progressSentence,
  validateDecision,
} from "./endorsement-logic";

describe("validateDecision", () => {
  it("exige un choix", () => {
    expect(validateDecision(null, "")).toMatch(/Choisissez/);
  });
  it("accepte sans message", () => {
    expect(validateDecision("ACCEPTED", "")).toBeNull();
  });
  it("exige un motif pour un refus", () => {
    expect(validateDecision("DECLINED", "  court ")).toMatch(/motif/);
    expect(validateDecision("DECLINED", "Hors de mon domaine de recherche.")).toBeNull();
  });
  it("refuse un message trop long", () => {
    expect(validateDecision("ACCEPTED", "x".repeat(2001))).toMatch(/2000/);
  });
});

describe("endorsementProgress", () => {
  const req = { supervisorRequired: true, researchCenterRequired: true };
  it("compte les accords et les manques", () => {
    const p = endorsementProgress([{ kind: "SUPERVISOR", status: "ACCEPTED" }], req);
    expect(p).toMatchObject({ required: 2, accepted: 1, complete: false, missing: ["RESEARCH_CENTER"] });
  });
  it("signale un refus à remplacer", () => {
    const p = endorsementProgress(
      [
        { kind: "SUPERVISOR", status: "DECLINED" },
        { kind: "RESEARCH_CENTER", status: "PENDING" },
      ],
      req,
    );
    expect(p.declined).toBe(1);
    expect(p.missing).toEqual(["SUPERVISOR"]);
    expect(progressSentence(p)).toContain("1 refus à remplacer");
  });
  it("ignore les demandes annulées", () => {
    const p = endorsementProgress([{ kind: "SUPERVISOR", status: "CANCELLED" }], { supervisorRequired: true, researchCenterRequired: false });
    expect(p.missing).toEqual(["SUPERVISOR"]);
  });
  it("encadreur facultatif : le centre seul suffit", () => {
    const p = endorsementProgress([{ kind: "RESEARCH_CENTER", status: "ACCEPTED" }], { supervisorRequired: false, researchCenterRequired: true });
    expect(p.complete).toBe(true);
    expect(progressSentence(p)).toMatch(/Tous les accords/);
  });
});

const mk = (name: string, status: string, createdAt: string, title: string | null = null) => ({
  status,
  createdAt,
  application: { candidate: { fullName: name }, problem: title ? { title } : null, guichet: { name: "Guichet Mines" } },
});

describe("filtrage des demandes", () => {
  const list = [
    mk("Élodie Kabeya", "PENDING", "2026-11-01"),
    mk("Jean Mbuyi", "ACCEPTED", "2026-11-05", "Traitement des eaux"),
    mk("Jeanne Tshala", "DECLINED", "2026-11-03"),
  ];
  it("compte par état", () => {
    expect(countByStatus(list)).toEqual({ PENDING: 1, ACCEPTED: 1, DECLINED: 1, ALL: 3 });
  });
  it("filtre par état et trie du plus récent", () => {
    expect(filterRequests(list, "ALL", "").map((r) => r.application.candidate.fullName)[0]).toBe("Jean Mbuyi");
    expect(filterRequests(list, "PENDING", "")).toHaveLength(1);
  });
  it("cherche sans tenir compte des accents ni de la casse", () => {
    expect(filterRequests(list, "ALL", "elodie")).toHaveLength(1);
    expect(filterRequests(list, "ALL", "EAUX")).toHaveLength(1);
    expect(filterRequests(list, "ALL", "jean")).toHaveLength(2);
  });
});
