import { test, expect, type Page } from "@playwright/test";

/**
 * Note de corrections du site GCL-SITE-2026-11-COR (version 2, revue du 12 novembre 2026), sections 2, 3, 6, 7, 8 et 13.
 * Lecture seule : aucun état créé, la spec se rejoue telle quelle.
 */

const JURY_SPECIAL =
  "Le Jury Spécial est composé d'un représentant de l'Incubateur, qui le préside ; d'un représentant de l'entreprise ou de " +
  "l'institution qui a validé le sujet ; d'un universitaire indépendant de la discipline, extérieur à l'université du candidat ; " +
  "d'un expert sectoriel du guichet concerné ; et, pour le jury de sortie, d'un expert financier. L'encadreur assiste au jury sans " +
  "voix délibérative. Les membres déclarent tout conflit d'intérêts et se retirent des délibérations concernées.";

/** Texte visible de <main>, espaces normalisés (les retours à la ligne du code JSX ne comptent pas). */
async function mainText(page: Page): Promise<string> {
  return (await page.locator("main").innerText()).replace(/\s+/g, " ");
}

test.describe("2. Gouvernance", () => {
  test("2.1 organes : Conseil d'Administration et Coordination Générale, directions sous son autorité", async ({ page }) => {
    await page.goto("/gouvernance");
    const text = await mainText(page);
    expect(text).toContain(
      "Organe de l'Incubateur Génération Contenu Local. Fixe les grandes orientations du Programme, valide les décisions structurantes et le budget, contrôle la gestion et l'impact.",
    );
    expect(text).toContain(
      "Pilote le Programme au quotidien, met en œuvre les orientations du Conseil d'Administration et coordonne les directions.",
    );
    const table = page.getByRole("table", { name: "Notre organisation" });
    await expect(table.getByRole("cell", { name: "Conseil d'Administration", exact: true })).toBeVisible();
    await expect(table.getByRole("cell", { name: "Coordination Générale", exact: true })).toBeVisible();
    await expect(table.getByText("Placée sous l'autorité de la Coordination Générale.")).toHaveCount(2);
    expect(text).not.toContain("Conseil d'orientation stratégique");
    expect(text).not.toContain("Direction générale");
  });

  test("2.2 et 2.3 : composition validée du Jury Spécial, vérification et non certification", async ({ page }) => {
    await page.goto("/gouvernance");
    const text = await mainText(page);
    expect(text).toContain(JURY_SPECIAL);
    expect(text).toContain(
      "La réalité et la qualité des résultats sont vérifiées par le Comité technique de maturité, avec des experts indépendants, selon la grille GCL-TRL-2026-01.",
    );
    expect(text).not.toMatch(/certifi/i);
    expect(text).not.toContain("représentants des régulateurs");
    expect(text).not.toContain("cabinet indépendant");
  });

  test("2.2 : plus d'ancienne composition sur les pages qui citent le Jury Spécial", async ({ page }) => {
    for (const path of ["/etudiants-chercheurs", "/commande-ferme", "/universites-laboratoires"]) {
      await page.goto(path);
      const text = await mainText(page);
      expect(text, path).not.toMatch(/à l'entreprise, à des investisseurs et au Programme|aux côtés d'investisseurs et du Programme/);
      expect(text, path).not.toContain("en tant que référent scientifique de votre étudiant");
    }
  });
});

test.describe("3. Étudiants-chercheurs", () => {
  test("3.1 à 3.3 : maturité TRL, DTI, barème des bourses, niveau d'études et âge", async ({ page }) => {
    await page.goto("/etudiants-chercheurs");
    const text = await mainText(page);
    await expect(page.getByRole("heading", { level: 2, name: "La maturité de votre solution" })).toBeVisible();
    expect(text).toContain(
      "Le niveau visé à la fin de la première année est fixé par le TDR de chaque sujet ; à titre de repère : TRL 5 à 6 pour un sujet léger, 4 à 5 pour un sujet moyen, 4 pour un sujet lourd.",
    );
    expect(text).toContain("Pour les sujets industriels, vous établissez un Dossier technique d'industrialisation (DTI)");
    expect(text).toContain("Il est provisoire à la fin de la première année et complet au TRL 7, pour la fabrication du lot pilote.");
    expect(text).toContain(
      "Chaque sujet est doté d'une bourse fixée selon son niveau d'investissement : 20 000 USD (sujet léger), 30 000 USD (sujet moyen) ou 50 000 USD (sujet lourd). Elle est versée en cinq tranches de 20 %, sur validation des livrables de chaque jalon.",
    );
    expect(text).toContain(
      "Le parcours s'adresse d'abord aux étudiants de niveau master ; les doctorants et post-doctorants sont éligibles. Des sujets de niveau licence seront ouverts progressivement.",
    );
    expect(text).toContain("Condition commune : être âgé de moins de 40 ans à la date du dépôt de la candidature.");
    expect(text).toContain(JURY_SPECIAL);
    expect(text).not.toContain("TRL 5 au moins");
    expect(text).not.toContain("Bac+3");
    expect(text).not.toContain("Son montant n'est pas fixe");
  });

  test("3.4 : le guichet DSEC figure dans la liste avec sa mention", async ({ page }) => {
    await page.goto("/etudiants-chercheurs");
    const form = page.getByRole("form", { name: "Trouver un besoin d'acheteur" });
    await expect(form.locator("option", { hasText: "GCL-DSEC · Défense, sécurité et ingénierie tactique" })).toBeDisabled();
    await expect(form.getByTestId("dsec-mention")).toContainText(
      "Pour les sujets de ce guichet, contactez l'Incubateur ou le Ministère de la Défense nationale pour les dispositions particulières.",
    );
  });
});

test.describe("6. À propos", () => {
  test("Notre histoire, neutralité politique et Manifeste seul en téléchargement", async ({ page }) => {
    await page.goto("/a-propos");
    await expect(page.getByRole("heading", { level: 2, name: "Notre histoire", exact: true })).toBeVisible();
    const text = await mainText(page);
    expect(text).toContain(
      "Génération Contenu Local est né de l'expérience de YouthConnekt RDC. Les animateurs du Programme sont issus de cette initiative en faveur de la jeunesse. Lorsque YouthConnekt RDC a cessé ses activités, l'Incubateur Génération Contenu Local a été créé pour préserver et prolonger ses acquis : ses réseaux, ses méthodes et son engagement pour l'emploi des jeunes Congolais.",
    );
    expect(text).toContain(
      "Le Programme est une initiative privée d'intérêt public. Il observe une stricte neutralité politique et ne parle au nom d'aucun parti ni d'aucune autorité.",
    );
    const downloads = page.getByTestId("a-propos-telechargements");
    await expect(downloads.getByRole("link", { name: "Le Manifeste des Transformateurs et Pionniers Industriels du Congo" })).toHaveAttribute(
      "href",
      /GCL_Manifeste_Transformateurs_Pionniers_v2\.pdf$/,
    );
    await expect(downloads.getByRole("link", { name: "Signer le Manifeste" })).toHaveAttribute("href", "/manifeste#signer");
    // Note technique publique depuis le 23 novembre 2026 : ouverte par le lien « modèle économique ».
    await expect(page.getByTestId("lien-modele-economique")).toHaveAttribute("href", /GCL_Note_technique_modele_economique_v2_nov2026\.pdf$/);
  });
});

test.describe("7. Index LSO et vérification", () => {
  test("l'Index public des Licences Sociales d'Opérer est dans le menu « Le Programme » et dans le pied de page", async ({ page }) => {
    await page.goto("/");
    const menu = page.getByRole("navigation", { name: "Menu principal" });
    await menu.getByRole("button", { name: "Le Programme" }).click();
    await expect(menu.getByRole("link", { name: "Index public des Licences Sociales d'Opérer" })).toHaveAttribute("href", "/index-lso");
    await expect(page.locator("footer").getByRole("link", { name: "Index public des Licences Sociales d'Opérer" })).toHaveAttribute("href", "/index-lso");
  });

  test("« Vérifier une attestation » liste les types de documents vérifiables", async ({ page }) => {
    await page.goto("/verifier");
    const list = page.getByTestId("types-verifiables");
    for (const type of [
      "Attestation GCL des MPME",
      "Label Génération Contenu Local",
      "Attestation GCL de niveau de maturité",
      "Attestation LSO",
      "Exemplaires de classeurs",
    ]) {
      await expect(list.getByText(type, { exact: true })).toBeVisible();
    }
    // Un numéro d'attestation LSO saisi dans le formulaire mène à sa page de vérification.
    await page.getByLabel("Code de vérification").fill("gcl-lso-2028-00001");
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(page).toHaveURL(/\/lso\/verifier\/GCL-LSO-2028-00001$/);
  });
});

test.describe("8. Défauts de forme", () => {
  test("pas de numérotation doublée dans le texte des listes d'étapes", async ({ page }) => {
    for (const path of ["/a-propos", "/piliers", "/pme", "/manifeste", "/bootcamps", "/entreprises"]) {
      await page.goto(path);
      const text = await page.locator("main").evaluate((el) => (el.textContent ?? "").replace(/\s+/g, " "));
      expect(text, path).not.toMatch(/(^|\s)(\d+)\.\s*\2\./);
      expect(text, path).not.toMatch(/(^|\s)0\d\s*\d+\.\s/);
    }
  });

  test("tableaux sur téléphone : libellé de colonne séparé de la valeur", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 800 } });
    const page = await context.newPage();
    await page.goto("/gouvernance");
    const text = await page.getByRole("table", { name: "Notre organisation" }).evaluate((el) => el.textContent ?? "");
    expect(text).not.toContain("RôleFixe");
    expect(text).not.toContain("RôleOrgane");
    expect(text).toContain("Rôle : ");
    await context.close();
  });

  test("pied de page : portage une seule fois, intitulés du menu, « Gérer les cookies » avec destination", async ({ page }) => {
    await page.goto("/gouvernance");
    const portage = "Génération Contenu Local est une initiative portée par l'Incubateur Génération Contenu Local";
    // Une seule fois en bas de page : dans le pied de page, plus dans la dernière section de la page.
    await expect(page.locator("footer")).toContainText(portage);
    await expect(page.locator("main section").last()).not.toContainText(portage);

    const footer = page.locator("footer");
    await expect(footer.getByRole("link", { name: "Agenda", exact: true })).toHaveAttribute("href", "/agenda");
    await expect(footer.getByRole("link", { name: "Ressources", exact: true })).toHaveAttribute("href", "/ressources");
    await expect(footer.getByText("Agenda des événements")).toHaveCount(0);
    await expect(footer.getByText("Ressources à télécharger")).toHaveCount(0);
    const menu = page.getByRole("navigation", { name: "Menu principal" });
    await menu.getByRole("button", { name: "Événements" }).click();
    await expect(menu.getByRole("link", { name: "Agenda", exact: true })).toHaveAttribute("href", "/agenda");

    const banner = page.getByTestId("cookie-banner");
    if (await banner.isVisible()) await banner.getByRole("button", { name: "Accepter" }).click();
    await expect(banner).toHaveCount(0);
    const cookies = footer.getByRole("link", { name: "Gérer les cookies" });
    await expect(cookies).toHaveAttribute("href", "/confidentialite#cookies");
    await cookies.click();
    await expect(banner).toBeVisible();
    await expect(page).toHaveURL(/\/gouvernance$/);
  });

  test("titre de la recherche par secteur distinct de la liste des guichets", async ({ page }) => {
    await page.goto("/etudiants-chercheurs");
    const form = page.getByRole("form", { name: "Trouver un besoin d'acheteur" });
    await expect(form.getByText("Trouver un besoin d'acheteur", { exact: true })).toBeVisible();
    await expect(form.getByLabel("Secteur")).toBeVisible();
    expect(await form.textContent()).not.toContain("par secteur");
  });
});

test.describe("13. MPME", () => {
  test("aucun « PME » isolé sur les pages corrigées", async ({ page }) => {
    for (const path of ["/a-propos", "/etudiants-chercheurs", "/gouvernance", "/verifier"]) {
      await page.goto(path);
      expect(await mainText(page), path).not.toMatch(/(^|[^A-Za-z-])PME([^A-Za-z-]|$)/);
    }
  });
});
