import { describe, expect, it } from "vitest";
import { computeApplicationStats, mostRecent, pluralize } from "./candidate-stats";

const mk = (id: string, status: string, createdAt: string) => ({ id, status, createdAt });

describe("indicateurs candidat", () => {
  it("compte par statut", () => {
    const s = computeApplicationStats([
      mk("1", "SUBMITTED", "2026-01-01"),
      mk("2", "UNDER_REVIEW", "2026-01-02"),
      mk("3", "INCOMPLETE", "2026-01-03"),
      mk("4", "VALIDATED", "2026-01-04"),
      mk("5", "REJECTED", "2026-01-05"),
      mk("6", "DRAFT", "2026-01-06"),
    ]);
    expect(s).toMatchObject({ total: 6, inReview: 2, validated: 1, rejected: 1, drafts: 1 });
    expect(s.incomplete.map((a) => a.id)).toEqual(["3"]);
  });
  it("gère l'absence de données", () => {
    expect(computeApplicationStats(undefined).total).toBe(0);
  });
  it("trie du plus récent au plus ancien et limite", () => {
    const r = mostRecent([mk("a", "X", "2026-01-01"), mk("b", "X", "2026-03-01"), mk("c", "X", "2026-02-01")], 2);
    expect(r.map((x) => x.id)).toEqual(["b", "c"]);
  });
  it("accorde le pluriel", () => {
    expect(pluralize(1, "demande")).toBe("1 demande");
    expect(pluralize(0, "demande")).toBe("0 demande");
    expect(pluralize(2, "demande")).toBe("2 demandes");
  });
});
