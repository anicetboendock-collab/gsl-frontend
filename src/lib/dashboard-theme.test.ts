import { describe, expect, it } from "vitest";
import { DASHBOARD_THEME_CLASS, resolveDashboardTheme } from "./dashboard-theme";

describe("resolveDashboardTheme", () => {
  it("attribue la famille bleue GCL aux espaces académiques, guichets, MPME et partenaires", () => {
    for (const path of ["/etudiant", "/chercheur", "/professeur", "/centre-recherche", "/tableau-de-bord/pme", "/detenteur", "/partenaire"]) {
      expect(resolveDashboardTheme(path)).toBe("blue");
    }
  });

  it("attribue l'émeraude aux donneurs d'ordre, entreprises et institutions", () => {
    for (const path of ["/tableau-de-bord/donneur-ordre", "/tableau-de-bord/donneur-ordre/sujets", "/entreprise", "/institution", "/tableau-de-bord/regulateur", "/comite-lso"]) {
      expect(resolveDashboardTheme(path)).toBe("emerald");
    }
  });

  it("attribue l'or souverain à l'administration, la finance, l'audit et le registre", () => {
    for (const path of ["/admin", "/admin/sujets/suivi", "/finances", "/validation-depenses", "/audit-financier", "/coordination", "/registre", "/foi-et-prosperite/gcl"]) {
      expect(resolveDashboardTheme(path)).toBe("gold");
    }
  });

  it("attribue le thème vigilance aux cellules éthique, anticorruption et écoute", () => {
    for (const path of ["/cellule-ethique", "/cellule-anticorruption", "/espace-ecoute"]) {
      expect(resolveDashboardTheme(path)).toBe("vigilance");
    }
  });

  it("attribue le thème féminin Elle Fournit à l'espace participante", () => {
    expect(resolveDashboardTheme("/elle-fournit-espace")).toBe("elle-fournit");
    expect(resolveDashboardTheme("/elle-fournit-espace/academie")).toBe("elle-fournit");
    expect(DASHBOARD_THEME_CLASS["elle-fournit"]).toBe("dash-theme-elle-fournit");
  });
});
