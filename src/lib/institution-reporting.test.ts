import { describe, expect, it } from "vitest";
import { aggregateItems, guichetLabel, projectsByGuichet } from "@/lib/institution-reporting";

describe("aggregateItems", () => {
  it("garde masquée une case masquée, même si une valeur arrive", () => {
    expect(aggregateItems([{ label: "Kinshasa", value: 2, masked: true }])).toEqual([{ key: "Kinshasa", label: "Kinshasa", value: null }]);
  });
  it("compte zéro pour une case non masquée sans valeur", () => {
    expect(aggregateItems([{ label: "A", value: null, masked: false }])[0]?.value).toBe(0);
  });
  it("traduit le libellé sans changer la clé", () => {
    const items = aggregateItems([{ label: "GCL-MIN", value: 4, masked: false }], guichetLabel([{ code: "GCL-MIN", name: "Mines" }]));
    expect(items).toEqual([{ key: "GCL-MIN", label: "GCL-MIN Mines", value: 4 }]);
  });
});

describe("guichetLabel", () => {
  it("rend le code seul s'il est inconnu", () => {
    expect(guichetLabel([])("GCL-X")).toBe("GCL-X");
  });
});

describe("projectsByGuichet", () => {
  it("écarte les lignes sans guichet et accepte l'absence de données", () => {
    expect(projectsByGuichet([{ projectsCount: 3 }, { guichet: { id: "g1", code: "C", name: "Mines" }, projectsCount: 7 }])).toEqual([
      { key: "g1", label: "Mines", value: 7 },
    ]);
    expect(projectsByGuichet(undefined)).toEqual([]);
  });
});
