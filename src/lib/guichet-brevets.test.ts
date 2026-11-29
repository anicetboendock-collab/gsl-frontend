import { describe, expect, it } from "vitest";
import { canalParam, normalizeCanal, withCanal } from "@/lib/canal-public";
import { LETTRE_PME_FILES, RESERVE_DOCUMENTS, guichetDocuments, reserveBannerVisible } from "@/lib/guichet-brevets";

describe("bandeau d'accueil de la Réserve (note GCL-SITE-2026-11-RIT, heure de Kinshasa)", () => {
  it("s'affiche du 30 novembre 2026 à 0 h au 31 janvier 2027 inclus", () => {
    expect(reserveBannerVisible(new Date("2026-11-29T22:59:59Z"))).toBe(false);
    expect(reserveBannerVisible(new Date("2026-11-29T23:00:00Z"))).toBe(true);
    expect(reserveBannerVisible(new Date("2027-01-31T22:59:59Z"))).toBe(true);
    expect(reserveBannerVisible(new Date("2027-01-31T23:00:00Z"))).toBe(false);
  });
});

describe("paramètre ?canal=", () => {
  it("normalise les codes de la note et propage le canal", () => {
    for (const code of ["NC-RIT", "AP-RIT", "LT-RIT", "DEV-RIT", "PB-FR", "PBC-FR", "PB-EN", "PBC-EN", "SY-AR", "SY-ZH", "TT-FR"]) {
      expect(normalizeCanal(code.toLowerCase())).toBe(code);
    }
    expect(canalParam(["ap-rit", "x"])).toBe("AP-RIT");
    expect(canalParam("pas un code!")).toBeNull();
    expect(withCanal("/reserve-ingenieurs/candidature", "ap-rit")).toBe("/reserve-ingenieurs/candidature?canal=AP-RIT");
    expect(withCanal("/inscription?profil=detenteur", "PB-FR")).toBe("/inscription?profil=detenteur&canal=PB-FR");
    expect(withCanal("/inscription?profil=detenteur", null)).toBe("/inscription?profil=detenteur");
  });
});

describe("documents publiés (annexe B)", () => {
  it("quatre onglets et les fichiers d'origine", () => {
    const docs = guichetDocuments("fr");
    expect(Object.keys(docs)).toEqual(["fr", "en", "ar", "zh"]);
    expect(docs.fr.map((d) => d.files[0]?.file)).toEqual([
      "Pack_Bienvenue_Detenteurs_Technologies_Brevets_GCL.pdf",
      "Pack_Bienvenue_Brevets_GCL_Version_Courte.pdf",
    ]);
    expect(docs.ar[0]?.files[0]?.file).toBe("Pack_Bienvenue_Synthese_Arabe_GCL.pdf");
    expect(RESERVE_DOCUMENTS.lettre.file.endsWith(".docx")).toBe(true);
    expect(LETTRE_PME_FILES.pdf.file.endsWith(".pdf")).toBe(true);
  });
});
