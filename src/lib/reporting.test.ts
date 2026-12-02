import { describe, expect, it } from "vitest";
import { barWidth, computeBreakdown, formatPercent, ratioPercent, maxValue } from "./reporting";

describe("computeBreakdown", () => {
  it("trie par valeur décroissante et fait totaliser 100 %", () => {
    const rows = computeBreakdown([
      { key: "a", label: "A", value: 1 },
      { key: "b", label: "B", value: 1 },
      { key: "c", label: "C", value: 1 },
    ]);
    expect(rows.reduce((s, r) => s + r.percent, 0)).toBe(100);
  });

  it("place les valeurs masquées en dernier avec 0 %", () => {
    const rows = computeBreakdown([
      { key: "m", label: "M", value: null },
      { key: "x", label: "X", value: 4 },
    ]);
    expect(rows.map((r) => r.key)).toEqual(["x", "m"]);
    expect(rows[0]?.percent).toBe(100);
    expect(rows[1]?.percent).toBe(0);
  });

  it("renvoie 0 % partout si le total est nul", () => {
    const rows = computeBreakdown([{ key: "a", label: "A", value: 0 }]);
    expect(rows[0]?.percent).toBe(0);
  });
});

describe("ratioPercent / formatPercent / barWidth", () => {
  it("calcule une part ou null", () => {
    expect(ratioPercent(1, 4)).toBe(25);
    expect(ratioPercent(1, 0)).toBeNull();
    expect(ratioPercent(null, 4)).toBeNull();
  });
  it("formate un pourcentage", () => {
    expect(formatPercent(41.6)).toBe("42 %");
    expect(formatPercent(null)).toBe("–");
  });
  it("borne la largeur de barre", () => {
    expect(barWidth(5, 10)).toBe(50);
    expect(barWidth(null, 10)).toBe(0);
    expect(maxValue([{ value: null }])).toBe(1);
  });
});
