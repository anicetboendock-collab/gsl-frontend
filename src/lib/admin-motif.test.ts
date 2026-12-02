import { describe, expect, it } from "vitest";
import { appendMotifToNotes, motifError, MOTIF_MAX_LENGTH } from "./admin-motif";

describe("motifError", () => {
  it("refuse un motif vide ou trop court", () => {
    expect(motifError("")).toMatch(/Indiquez/);
    expect(motifError("   ")).toMatch(/Indiquez/);
    expect(motifError("court")).toMatch(/au moins 10/);
  });
  it("accepte un motif suffisant, en ignorant les espaces autour", () => {
    expect(motifError("Dossier incomplet")).toBeNull();
    expect(motifError("  12345  ", 5)).toBeNull();
  });
  it("refuse un motif trop long", () => {
    expect(motifError("a".repeat(MOTIF_MAX_LENGTH + 1))).toMatch(/dépasser/);
  });
});

describe("appendMotifToNotes", () => {
  const date = new Date("2026-12-02T10:00:00Z");
  it("crée la note quand il n'y en a pas", () => {
    expect(appendMotifToNotes("", "Clôture", " Traité par courriel ", date)).toBe("[2026-12-02] Clôture : Traité par courriel");
  });
  it("conserve les notes existantes", () => {
    expect(appendMotifToNotes("Appel le 1er\n", "Refus", "Hors périmètre", date)).toBe(
      "Appel le 1er\n[2026-12-02] Refus : Hors périmètre",
    );
  });
});
