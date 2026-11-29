import { describe, expect, it } from "vitest";
import { sceneForPath } from "./hero-visual";

describe("illustration du bandeau selon la page", () => {
  it("choisit le sujet de la page", () => {
    expect(sceneForPath("/pme")).toBe("mpme");
    expect(sceneForPath("/etudiants-chercheurs")).toBe("recherche");
    expect(sceneForPath("/agenda/cap-contenu-local-2027")).toBe("agenda");
    expect(sceneForPath("/reserve-ingenieurs")).toBe("ingenieurs");
    expect(sceneForPath("/foi-et-prosperite/projets")).toBe("communaute");
  });
  it("ignore le préfixe de langue et sépare Elle Fournit de l'agenda", () => {
    expect(sceneForPath("/en/guichet-brevets")).toBe("technologie");
    expect(sceneForPath("/en/elle-fournit/buyers")).toBe("fournisseuses");
    expect(sceneForPath("/agenda/elle-fournit-2027")).toBe("fournisseuses");
  });
  it("prend la carte de la RDC par défaut, sans confondre les préfixes", () => {
    expect(sceneForPath("/")).toBe("territoire");
    expect(sceneForPath("/pmexyz")).toBe("territoire");
  });
});
