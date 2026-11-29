import { describe, expect, it } from "vitest";
import {
  capContenuLocalAvec,
  capContenuLocalPresentation,
  elleFournitAvec,
  elleFournitPresentation,
  elleFournitWindow,
  listProgrammedEvents,
  PARTENAIRES_CONFIRMES,
} from "@/lib/agenda-programme";

const closed = { capContenuLocalArsp: false, capContenuLocalArmp: false, elleFournitArmp: false };
const all = { capContenuLocalArsp: true, capContenuLocalArmp: true, elleFournitArmp: true };

describe("agenda programmé (note GCL-SITE-2026-11-TRA, section 6)", () => {
  it("interrupteurs des partenaires fermés par défaut", () => {
    expect(PARTENAIRES_CONFIRMES).toEqual(closed);
  });

  it("Cap Contenu Local : texte exact avec ou sans les noms de l'ARSP et de l'ARMP", () => {
    expect(capContenuLocalPresentation(closed)).toContain("réunit décideurs publics et entreprises. Une journée");
    expect(capContenuLocalPresentation(closed)).not.toMatch(/ARSP|ARMP/);
    expect(capContenuLocalAvec(closed)).toBe("");
    expect(capContenuLocalPresentation(all)).toContain(
      "réunit décideurs publics et entreprises autour de l'Autorité de Régulation de la Sous-traitance dans le Secteur Privé (ARSP) et de l'Autorité de Régulation des Marchés Publics (ARMP). Une journée",
    );
    expect(capContenuLocalAvec(all)).toBe("avec l'ARSP et l'ARMP");
    expect(capContenuLocalPresentation({ ...closed, capContenuLocalArmp: true })).toContain(
      "entreprises autour de l'Autorité de Régulation des Marchés Publics (ARMP). Une",
    );
  });

  it("Elle Fournit : l'ARSP toujours citée, l'ARMP seulement après confirmation", () => {
    const [text] = elleFournitPresentation(closed);
    expect(text).toContain("le Programme Génération Contenu Local et l'Autorité de Régulation de la Sous-traitance dans le Secteur Privé (ARSP) réunissent");
    expect(text).not.toContain("ARMP");
    expect(elleFournitAvec(closed)).toBe("avec l'ARSP");
    expect(elleFournitPresentation(all)[0]).toContain("(ARSP) et l'Autorité de Régulation des Marchés Publics (ARMP) réunissent");
  });

  it("fenêtre de candidature Elle Fournit, heure de Kinshasa", () => {
    expect(elleFournitWindow(new Date("2026-11-19T22:59:59Z"))).toBe("avant");
    expect(elleFournitWindow(new Date("2026-11-19T23:00:00Z"))).toBe("ouvert");
    expect(elleFournitWindow(new Date("2027-02-05T22:59:59Z"))).toBe("ouvert");
    expect(elleFournitWindow(new Date("2027-02-05T23:00:00Z"))).toBe("clos");
  });

  it("liste : cinq rendez-vous à venir, filtres, bascule dans les archives", () => {
    const now = new Date("2026-11-13T12:00:00+01:00");
    const upcoming = listProgrammedEvents({ periode: "a-venir", now });
    expect(upcoming.events.map((e) => e.key)).toEqual([
      "cap-contenu-local-2027",
      "elle-fournit-2027-kolwezi",
      "foi-et-prosperite-levees-de-fonds-2027",
      "elle-fournit-2027-kinshasa",
      "foi-et-prosperite-cloture-candidatures-conference-2027",
      "foi-et-prosperite-cloture-designations-bon-berger-2027",
      "conference-foi-et-prosperite-2027",
      "conference-financement-participatif-recherche-sante-2028",
      "local-content-share-award-2028",
    ]);
    expect(upcoming.events.map((e) => e.name).join(" ")).not.toMatch(/forum|19 décembre/i);
    expect(listProgrammedEvents({ periode: "a-venir", city: "kolwezi", now }).events).toHaveLength(1);
    expect(listProgrammedEvents({ periode: "a-venir", audience: "ETUDIANTS", now }).events.map((e) => e.key)).toEqual([
      "conference-financement-participatif-recherche-sante-2028",
      "local-content-share-award-2028",
    ]);
    const later = new Date("2027-04-01T00:00:00+01:00");
    expect(listProgrammedEvents({ periode: "passes", now: later }).events.map((e) => e.key)).toEqual([
      "elle-fournit-2027-kinshasa",
      "elle-fournit-2027-kolwezi",
      "cap-contenu-local-2027",
    ]);
  });

  it("Foi et Prospérité (note GCL-SITE-2026-11-COR, section 5) : sans ville vide dans le filtre, sans lancement officiel", () => {
    const now = new Date("2026-11-13T12:00:00+01:00");
    const fp = listProgrammedEvents({ periode: "a-venir", now }).events.filter((e) => e.typeLabel === "Foi et Prospérité");
    expect(fp.map((e) => [e.dateLabel, e.place])).toEqual([
      ["Selon le tableau des levées de fonds 2027 (mars, juin, septembre et décembre)", "Communautés partenaires"],
      ["30 juillet 2027", "En ligne"],
      ["30 juillet 2027", "Espace du fidèle sur la plateforme"],
      ["Du 22 au 25 novembre 2027", "Kinshasa (salle à préciser)"],
    ]);
    expect(listProgrammedEvents({ periode: "a-venir", now }).cities).not.toContain("");
    expect(fp.map((e) => `${e.name} ${e.detail ?? ""}`).join(" ")).not.toMatch(/lancement/i);
    // Clôture des désignations : 30 juillet 2027 à 23 h 59, heure de Kinshasa.
    const designations = fp.find((e) => e.key === "foi-et-prosperite-cloture-designations-bon-berger-2027");
    expect(designations?.endDate.toISOString()).toBe("2027-07-30T22:59:00.000Z");
  });
});
