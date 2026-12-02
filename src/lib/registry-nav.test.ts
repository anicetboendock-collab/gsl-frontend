import { describe, expect, it } from "vitest";
import { isRegistryHref, withoutClosedRegistry } from "./registry-nav";

const items = [
  { href: "/entreprise" },
  { href: "/entreprise/propriete-reelle" },
  { href: "/entreprise/propriete-reelle/consultations" },
  { href: "/entreprise/profil" },
];

describe("withoutClosedRegistry", () => {
  it("retire les rubriques du registre quand il est fermé ou inconnu", () => {
    expect(withoutClosedRegistry(items, false).map((i) => i.href)).toEqual(["/entreprise", "/entreprise/profil"]);
    expect(withoutClosedRegistry(items, undefined)).toHaveLength(2);
  });
  it("garde tout quand le registre est ouvert", () => {
    expect(withoutClosedRegistry(items, true)).toHaveLength(4);
  });
  it("reconnaît les liens du registre", () => {
    expect(isRegistryHref("/tableau-de-bord/pme/propriete-reelle?x=1")).toBe(true);
    expect(isRegistryHref("/tableau-de-bord/pme/evaluations")).toBe(false);
  });
});
