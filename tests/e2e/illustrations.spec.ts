import { test, expect } from "@playwright/test";

/**
 * Demande du client du 19 novembre 2026 : illustrations de contexte (carte de la RDC, chaîne d'approvisionnement,
 * triade de la recherche...) dans les espaces vides des pages publiques, comme des filigranes.
 * Elles sont décoratives (aria-hidden, aucun lien ni texte lu, pointer-events none), affichées sur grand écran
 * seulement, masquées à l'impression, et n'entraînent aucun défilement horizontal sur téléphone.
 */

const PAGES: { path: string; names: string[] }[] = [
  { path: "/pme", names: ["chaine"] },
  { path: "/entreprises", names: ["chaine"] },
  { path: "/cash-flow-direct", names: ["chaine"] },
  { path: "/commande-ferme", names: ["carte-rdc"] },
  { path: "/etudiants-chercheurs", names: ["triade"] },
  { path: "/universites-laboratoires", names: ["triade"] },
  { path: "/campus-tour", names: ["triade"] },
  { path: "/guichets", names: ["carte-rdc"] },
  { path: "/agenda", names: ["carte-rdc-villes"] },
  { path: "/resultats", names: ["carte-rdc"] },
  { path: "/a-propos", names: ["carte-rdc-villes", "engrenages", "carte-rdc"] },
  { path: "/investisseurs", names: ["engrenages", "carte-rdc"] },
  { path: "/bootcamps", names: ["engrenages"] },
  { path: "/manifeste", names: ["carte-rdc"] },
  { path: "/transparence", names: ["attestation"] },
  { path: "/index-lso", names: ["attestation"] },
  { path: "/methode-contenu-local", names: ["attestation"] },
  { path: "/ressources", names: ["attestation"] },
  { path: "/verifier", names: ["attestation"] },
  { path: "/verification", names: ["attestation"] },
  { path: "/is-sante", names: ["sante"] },
  { path: "/foi-et-prosperite", names: ["communaute"] },
  { path: "/barometre", names: ["communaute"] },
  { path: "/gouvernance", names: ["carte-rdc"] },
  { path: "/carrieres", names: ["carte-rdc"] },
  { path: "/appels-d-offres", names: ["chaine"] },
  { path: "/ecoute", names: ["communaute"] },
  // Pages Elle Fournit : composants partagés entre les trois langues.
  { path: "/elle-fournit", names: ["femmes", "carte-rdc-villes"] },
  { path: "/en/elle-fournit", names: ["femmes", "carte-rdc-villes"] },
  { path: "/zh/elle-fournit", names: ["femmes", "carte-rdc-villes"] },
  { path: "/elle-fournit/partenaires", names: ["femmes"] },
  { path: "/en/elle-fournit/partners", names: ["femmes"] },
  { path: "/zh/elle-fournit/partners", names: ["femmes"] },
  // Accueil : les deux cartes « À la une » (Elle Fournit, santé mentale), puis le filigrane du bandeau bleu
  // « Nos ambitions à cinq ans ».
  { path: "/", names: ["femmes", "sante", "carte-rdc"] },
];

test.describe("illustrations décoratives des pages publiques", () => {
  for (const { path, names } of PAGES) {
    test(`${path} : illustrations présentes et décoratives (grand écran)`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(path);
      const all = page.locator("[data-illustration]");
      await expect(all).toHaveCount(names.length);
      for (const [i, name] of names.entries()) {
        const item = all.nth(i);
        await expect(item).toHaveAttribute("data-illustration", name);
        await expect(item).toHaveAttribute("aria-hidden", "true");
        await expect(item).toBeVisible();
        expect(await item.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
        // Aucun élément focalisable ni lien dans un dessin décoratif.
        await expect(item.locator("a, button, [tabindex]")).toHaveCount(0);
      }
    });

    test(`${path} : masquées sur téléphone, aucun défilement horizontal à 375 px`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(path);
      const all = page.locator("[data-illustration]");
      for (let i = 0; i < (await all.count()); i += 1) await expect(all.nth(i)).toBeHidden();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test("masquées à l'impression", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/pme");
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("[data-illustration]").first()).toBeHidden();
  });

  test("carte de la RDC : contour, noms des villes de l'agenda seulement, aucun chiffre", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/agenda");
    const map = page.locator('[data-illustration="carte-rdc-villes"]');
    await expect(map.locator("svg path").first()).toBeVisible();
    const labels = await map.locator("text").allTextContents();
    expect(labels).toEqual(["Kinshasa", "Kolwezi", "Lubumbashi"]);
    // Le dessin n'expose rien aux technologies d'assistance.
    await expect(page.getByRole("img", { name: /Kinshasa/ })).toHaveCount(0);
  });

  test("Elle Fournit : la carte du Bootcamp ne montre que Kolwezi et Kinshasa", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/elle-fournit");
    const map = page.locator('#bootcamp [data-illustration="carte-rdc-villes"]');
    await expect(map).toBeVisible();
    expect((await map.locator("text").allTextContents()).sort()).toEqual(["Kinshasa", "Kolwezi"]);
  });

  test("écoute : aucune illustration dans la section des moyens de contact", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/ecoute");
    await expect(page.locator("#comment-nous-joindre [data-illustration]")).toHaveCount(0);
  });

  test("bandeaux : squelette puis illustration animée du sujet de la page", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const [path, scene] of [
      ["/pme", "mpme"],
      ["/ressources", "documents"],
      ["/reserve-ingenieurs", "ingenieurs"],
    ] as const) {
      await page.goto(path);
      const panel = page.locator(`[data-hero-scene="${scene}"]`);
      await expect(panel).toBeAttached();
      await expect(panel.locator(".hs svg").last()).toBeVisible();
      await expect(panel.getByTestId("hero-skeleton")).toHaveCount(0);
    }
  });

  test("Elle Fournit : l'affiche trilingue remplace le panneau du bandeau", async ({ page }) => {
    await page.goto("/elle-fournit");
    const poster = page.getByTestId("ef-affiche");
    await expect(poster.locator("img")).toBeVisible();
    await expect(poster.getByRole("link").last()).toHaveAttribute("href", "/telechargements/affiches/Affiche_Elle_Fournit_2027_trilingue_A3.pdf");
    await expect(page.locator("[data-hero-scene]")).toHaveCount(0);
  });
});
