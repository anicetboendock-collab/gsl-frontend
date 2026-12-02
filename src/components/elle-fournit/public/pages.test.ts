import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ElleFournitBuyersPage, ElleFournitHomePage, ElleFournitIndexPage, ElleFournitPartnersPage } from "./pages";
import { ElleFournitHomeBanner } from "../home-banner";
import { EF_TEXTS } from "./texts";
import { EF_LANGS, EF_PATHS, normalizeCanal, withCanal, type EfLang } from "@/lib/elle-fournit-public";

/**
 * Pages publiques Elle Fournit (note GCL-SITE-2026-11-EF) : rendu serveur des quatre pages dans les trois langues, sans
 * montant, sans partenaire non confirmé, sans l'adresse interne ellefournit@ ; ?canal= transmis au bouton de candidature ;
 * bandeau d'accueil limité à la période de candidature (heure de Kinshasa).
 */
const render = (lang: EfLang) => ({
  accueil: renderToStaticMarkup(createElement(ElleFournitHomePage, { lang, canal: "aff" })),
  partenaires: renderToStaticMarkup(createElement(ElleFournitPartnersPage, { lang })),
  acheteurs: renderToStaticMarkup(createElement(ElleFournitBuyersPage, { lang })),
  indice: renderToStaticMarkup(createElement(ElleFournitIndexPage, { lang })),
});

const decode = (html: string) => html.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

describe("pages publiques Elle Fournit", () => {
  for (const lang of EF_LANGS) {
    it(`${lang} : contenu, langue, contacts, aucune donnée interdite`, () => {
      const pages = render(lang);
      for (const html of Object.values(pages)) {
        expect(html).toContain(`lang="${lang === "zh" ? "zh-Hans" : lang}"`);
        expect(html).not.toMatch(/ellefournit@/i);
        expect(html).not.toMatch(/ARMP/);
        expect(html).not.toMatch(/\bUSD\b|\$\s?\d|\d\s?\$|FC\b/);
        // Sélecteur FR / EN / 中文 vers les trois versions.
        for (const other of EF_LANGS) expect(html).toContain(`hrefLang="${other === "zh" ? "zh-Hans" : other}"`);
      }
      const home = decode(pages.accueil);
      expect(home).toContain("https://wa.me/243829990005");
      expect(home).toContain("tel:+243829990005");
      expect(home).toContain("@generationcontenulocal");
      // Cellule d'écoute : lien WhatsApp simple, sans paramètre de suivi.
      expect(home).toContain('href="https://wa.me/243999900057"');
      expect(home).not.toMatch(/wa\.me\/243999900057\?/);
      expect(home).toContain('href="/elle-fournit/candidature?canal=AFF"');
      expect(home).toContain(`href="${EF_PATHS[lang].acheteurs}"`);
      expect(home).toContain("ARSP");
    });
  }

  it("français : texte exact des annexes A et B", () => {
    const pages = render("fr");
    const home = decode(pages.accueil);
    for (const text of [
      "Femmes au cœur des chaînes d'approvisionnement, pour une participation inclusive, équitable et responsable",
      "Un projet de Génération Contenu Local",
      "Je dépose ma candidature",
      "Je suis acheteur",
      "La femme n'est pas seulement bénéficiaire de l'économie : elle en est fournisseur.",
      "Votre parcours en huit étapes",
      "Participation gratuite pour les entreprises sélectionnées.",
      "Kolwezi (Lualaba) : du 8 au 12 mars 2027",
      "Les acheteurs participent au Bootcamp sur invitation.",
      "Première édition publique : le 30 juin 2028, au Local Content Share Award, à Kinshasa.",
      "Uniquement en ligne, sur cette plateforme, avant le 5 février 2027.",
      "Cellule d'écoute (santé mentale, gratuit et confidentiel)",
    ]) {
      expect(home).toContain(text);
    }
    // Bloc 8 « L'écoute » et bloc 10, numéro de la cellule rendu en lien WhatsApp (balises retirées pour comparer le texte).
    const plain = home.replace(/<[^>]+>/g, "");
    for (const text of [
      "L'écoute. Les participantes ont accès gratuitement à la cellule d'écoute du Programme : psychologues, assistants sociaux et conseillers spirituels, au 0999 900 057 sur WhatsApp, 24 h sur 24, en toute confidentialité.",
      "Cellule d'écoute (santé mentale, gratuit et confidentiel) : 0999 900 057, sur WhatsApp, 24 h sur 24",
      "Téléphone et WhatsApp : +243 829 990 005 · Réseaux sociaux : @generationcontenulocal",
    ]) {
      expect(plain).toContain(text);
    }
    const partners = decode(pages.partenaires);
    expect(partners).toContain("Investissez dans les femmes qui fournissent l'économie congolaise");
    expect(partners).toContain("Notre équipe vous contacte sous sept jours et vous envoie le dossier de partenariat.");
    // Formulaire en modale : la page porte le bouton qui l'ouvre.
    expect(partners).toContain('data-testid="ef-open-partner-form"');
    const buyers = decode(pages.acheteurs);
    expect(buyers).toContain("Je suis acheteur, je veux participer");
    expect(buyers).toContain("Participer à l'Indice Genre du Contenu Local");
  });

  it("Indice : pondérations et seuils du classeur GCL-EF-CL-2026-01", () => {
    const points = EF_TEXTS.fr.index.components.map((c) => c.points);
    expect(points).toEqual([25, 15, 10, 10, 10, 10, 10, 10]);
    expect(points.reduce((a, b) => a + b, 0)).toBe(100);
    for (const lang of EF_LANGS) {
      expect(EF_TEXTS[lang].index.components.map((c) => c.points)).toEqual(points);
      expect(EF_TEXTS[lang].index.classes.map(([c]) => c)).toEqual(["A", "B", "C", "D"]);
    }
    const html = decode(render("fr").indice);
    expect(html).toContain("75 et plus");
    expect(html).toContain("Moins de 40");
  });

  it("?canal= : format et transmission", () => {
    expect(normalizeCanal(" aff ")).toBe("AFF");
    expect(normalizeCanal("pas un code!")).toBeNull();
    expect(withCanal("/elle-fournit/candidature", "aff")).toBe("/elle-fournit/candidature?canal=AFF");
    expect(withCanal("/elle-fournit/acheteurs#formulaire", "AFF")).toBe("/elle-fournit/acheteurs?canal=AFF#formulaire");
    expect(withCanal("/elle-fournit/candidature", null)).toBe("/elle-fournit/candidature");
  });

  it("bandeau d'accueil : période de candidature seulement (heure de Kinshasa)", () => {
    const at = (iso: string) => renderToStaticMarkup(createElement(ElleFournitHomeBanner, { now: new Date(iso) }));
    expect(at("2026-11-19T23:59:59+01:00")).toBe("");
    expect(at("2026-11-20T00:00:00+01:00")).toContain('href="/elle-fournit"');
    expect(at("2027-02-05T23:59:00+01:00")).toContain("Elle Fournit 2027");
    expect(at("2027-02-06T00:00:00+01:00")).toBe("");
  });
});
