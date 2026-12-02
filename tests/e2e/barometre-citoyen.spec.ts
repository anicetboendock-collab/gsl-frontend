import { test, expect } from "@playwright/test";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";

/**
 * Note GCL-SITE-2026-11-BAR (14 novembre 2026) : rubrique « Baromètre citoyen de l'acceptabilité » (accueil et trois
 * entrées), formulaire « Faire entendre votre voix » (ancien « Déposer une doléance »), suivi par code, redirections
 * 301 des anciennes adresses /doleances, lien vers le canal d'alerte éthique. Rejouable : chaque passage crée son propre
 * signalement (code unique) et son propre compte du Programme.
 */

const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const CATEGORIES = [
  "Emploi local",
  "Salaires et conditions de travail",
  "Sous-traitance et achats locaux",
  "Prête-nom",
  "Engagements envers la communauté",
  "Environnement et santé",
  "Terres et ressources",
  "Sécurité et respect des personnes",
  "Bonne pratique à saluer",
  "Autre",
];

test.describe("Baromètre citoyen de l'acceptabilité (GCL-SITE-2026-11-BAR)", () => {
  test("accueil de la rubrique : textes de la note, trois façons d'agir, encadrés publics", async ({ page }) => {
    await page.goto("/barometre");
    await expect(page.getByRole("heading", { level: 1, name: "Baromètre citoyen de l'acceptabilité" })).toBeVisible();
    await expect(page.getByText("Les entreprises s'installent près de chez vous, en ville comme en campagne. Votre avis compte.")).toBeVisible();
    for (const h2 of ["Votre voix pèse", "Ce que votre voix change", "Trois façons d'agir", "Ne restez pas silencieux", "Des règles claires", "Questions fréquentes"]) {
      await expect(page.getByRole("heading", { level: 2, name: h2 })).toBeVisible();
    }
    const ways = page.getByTestId("trois-facons");
    await expect(ways.getByRole("link", { name: /Faire entendre votre voix/ })).toHaveAttribute("href", "/barometre/faire-entendre-votre-voix");
    await expect(ways.getByRole("link", { name: /Donner votre avis/ })).toHaveAttribute("href", "/barometre/donner-votre-avis");
    await expect(ways.getByRole("link", { name: /Les résultats/ })).toHaveAttribute("href", "/barometre/resultats");
    await expect(page.getByRole("heading", { name: "Corruption ou peur de représailles ?" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Gratuit, toujours" })).toBeVisible();
    await expect(page.locator("main").getByRole("link", { name: "+243 82 999 0005" })).toHaveAttribute("href", "tel:+243829990005");
    // Encadrés gris de la note jamais publiés ; jamais « régulateur » pour désigner le Programme.
    const body = (await page.locator("main").textContent()) ?? "";
    expect(body).not.toContain("Instructions pour le développeur");
    expect(body).not.toContain("Note pour l'intégration");
    expect(body.toLowerCase()).not.toContain("régulateur");
    expect(body).not.toContain("doléance");
  });

  test("menu principal et pied de page mènent à la rubrique", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("footer").getByRole("link", { name: "Baromètre citoyen de l'acceptabilité" })).toHaveAttribute("href", "/barometre");
    await expect(page.locator("footer").getByRole("link", { name: "Déposer une doléance" })).toHaveCount(0);
    const sitemap = await (await page.request.get("/sitemap.xml")).text();
    for (const path of ["/barometre", "/barometre/faire-entendre-votre-voix", "/barometre/donner-votre-avis", "/barometre/resultats"]) {
      expect(sitemap).toContain(`${path}</loc>`);
    }
  });

  test("anciennes adresses : redirection 301, la chaîne de requête est conservée", async ({ request }) => {
    const form = await request.get("/doleances", { maxRedirects: 0 });
    expect(form.status()).toBe(301);
    expect(form.headers()["location"]).toContain("/barometre/faire-entendre-votre-voix");
    const tracking = await request.get("/doleances/suivi?code=DOL-ABCD-EFGH", { maxRedirects: 0 });
    expect(tracking.status()).toBe(301);
    expect(tracking.headers()["location"]).toContain("/barometre/suivi?code=DOL-ABCD-EFGH");
  });

  test("formulaire : textes de la section 3, dix catégories, canal d'alerte éthique qui fonctionne", async ({ page, request }) => {
    await page.goto("/barometre/faire-entendre-votre-voix");
    await expect(page.getByText("Baromètre citoyen", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Faire entendre votre voix" })).toBeVisible();
    await expect(
      page.getByText(
        "Sans créer de compte, gratuitement. Vous recevez un code de suivi. Le Programme transmet votre message à l'entreprise concernée, lui demande une réponse et suit le dossier. Les réponses des entreprises comptent dans leur Licence sociale d'opérer.",
      ),
    ).toBeVisible();
    await expect(page.getByText("Entreprise ou site concerné", { exact: true })).toBeVisible();
    await expect(page.getByText("Province, ville ou territoire, commune, quartier, chefferie ou village", { exact: true })).toBeVisible();
    // Étape « Les faits » : présente dans la modale, visible une fois l'étape atteinte.
    await expect(
      page.getByText("Que s'est-il passé ? Décrivez les faits : quoi, où, quand, qui est touché. Joignez une photo si vous le pouvez."),
    ).toHaveCount(1);
    const options = (await page.locator("#g-category option").allTextContents()).slice(1);
    expect(options).toEqual(CATEGORIES);
    const main = (await page.locator("main").textContent()) ?? "";
    // Seule mention admise : l'encadré « Ce que le Programme est, et ce qu'il n'est pas » (« ni un régulateur »).
    expect(main).not.toContain("sous le contrôle du régulateur");
    expect(main.replace("ni un régulateur", "").toLowerCase()).not.toContain("régulateur");
    expect(main).not.toContain("Concession concernée");
    expect(main).not.toContain("Suivre ma doléance");

    const aside = page.getByTestId("barometre-aside");
    await expect(aside).toContainText("Vos coordonnées sont facultatives et chiffrées : elles ne sont jamais affichées, ni à l'entreprise ni publiquement.");
    await expect(aside.getByRole("link", { name: "Suivre mon dossier" })).toHaveAttribute("href", "/barometre/suivi");
    const ethics = aside.getByTestId("alerte-ethique");
    const href = (await ethics.getAttribute("href"))!;
    expect(href).toBeTruthy();
    if (href.startsWith("/")) {
      // Canal confidentiel existant tant que le portail isolé n'est pas en ligne : la page répond et l'objet est présélectionné.
      expect((await request.get(href.split("#")[0]!)).status()).toBe(200);
      await ethics.click();
      await expect(page).toHaveURL(/\/contact\?objet=manquement/);
      // Le formulaire s'ouvre en modale avec l'objet présélectionné.
      await expect(page.getByRole("dialog", { name: "Écrivez-nous" })).toBeVisible();
      await expect(page.locator("#contact-subject")).toHaveValue("MANQUEMENT");
    } else {
      expect((await request.get(href)).ok()).toBe(true);
    }
  });

  test("dépôt sans compte (entreprise hors liste, photo), suivi en quatre étapes, traitement par le Programme", async ({ page, browser }) => {
    test.setTimeout(120_000);
    const site = `Supermarché E2E ${Date.now()}`;
    await page.goto("/barometre/faire-entendre-votre-voix");
    // Le formulaire s'ouvre en modale à 3 étapes (Le site / Les faits / Photo et contact).
    const dialog = page.getByRole("dialog", { name: "Faire entendre votre voix" });
    await expect(dialog).toBeVisible();
    const select = page.locator("select#g-entity");
    if (await select.count()) {
      await select.selectOption({ label: "Autre entreprise ou site" });
      await page.locator("#g-other-entity").fill(site);
    } else {
      await page.locator("#g-entity").fill(site);
    }
    await page.locator("#g-chefferie").fill("Haut-Katanga, Lubumbashi, commune Kampemba, quartier Bel-Air");
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await page.locator("#g-category").selectOption({ label: "Sous-traitance et achats locaux" });
    await page.locator("#g-description").fill("Le supermarché importe des légumes que les maraîchers du quartier produisent toute l'année.");
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await page.locator("#g-photo").setInputFiles({ name: "etal.png", mimeType: "image/png", buffer: PNG_1PX });
    await dialog.getByRole("button", { name: "Envoyer le signalement" }).click();
    const code = (await page.getByTestId("tracking-code").textContent({ timeout: 30_000 }))!.trim();
    expect(code).toMatch(/^DOL-/);

    await dialog.getByRole("link", { name: "Suivre mon dossier" }).click();
    await expect(page).toHaveURL(/\/barometre\/suivi\?code=/);
    const steps = page.getByTestId("suivi-etapes");
    await expect(steps).toContainText("Réception", { timeout: 15_000 });
    for (const step of ["Transmission", "Réponse de l'entreprise", "Clôture"]) await expect(steps).toContainText(step);
    await expect(page.getByText(site)).toBeVisible();

    // Le Programme voit le signalement hors liste, sa photo, et le clôt avec une réponse.
    // L'administration du Programme a son propre écran (/admin/barometre).
    const [account] = createArbitrageAccounts(["ADMIN"], "barometre");
    const programme = await sessionFor(browser, account!);
    await programme.page.goto("/admin/barometre");
    const item = programme.page.locator("li", { hasText: code });
    await expect(item).toBeVisible({ timeout: 15_000 });
    await expect(item.getByTestId("grievance-photo")).toBeVisible();
    await item.getByRole("button", { name: "Traiter" }).click();
    // « Traiter » ouvre une modale (portail : hors de l'élément de liste).
    const treatDialog = programme.page.getByRole("dialog");
    await treatDialog.getByLabel("Nouveau statut").selectOption("RESOLVED");
    await treatDialog.getByLabel("Réponse au citoyen").fill("L'enseigne s'engage à référencer trois maraîchers du quartier.");
    await treatDialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(item.getByText("Clôturé : résolu", { exact: true })).toBeVisible({ timeout: 15_000 });
    await programme.context.close();

    // Ancienne adresse de suivi : le code continue de fonctionner.
    await page.goto(`/doleances/suivi?code=${encodeURIComponent(code)}`);
    await expect(page).toHaveURL(/\/barometre\/suivi\?code=/);
    await expect(page.getByText("L'enseigne s'engage à référencer trois maraîchers du quartier.")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("suivi-etapes").locator("[data-done]")).toHaveCount(4);
  });

  test("Donner votre avis et Les résultats : messages d'attente et moyen réel d'être prévenu", async ({ page }) => {
    await page.goto("/barometre/donner-votre-avis");
    await expect(page.getByRole("heading", { level: 1, name: "Donner votre avis" })).toBeVisible();
    await expect(page.getByTestId("enquete-bientot")).toHaveText(
      "La première enquête du Baromètre sera bientôt ouverte. Inscrivez-vous pour être prévenu.",
    );
    // Le formulaire d'inscription s'ouvre en modale depuis le bouton « Être prévenu de l'ouverture ».
    await page.getByTestId("newsletter-open").click();
    const dialog = page.getByRole("dialog", { name: "Recevoir nos messages" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId("newsletter-form")).toBeVisible();
    await dialog.getByRole("button", { name: "Annuler" }).click();
    await expect(dialog).toBeHidden();
    await page.goto("/barometre/resultats");
    await expect(page.getByRole("heading", { level: 2, name: "Ce qui est publié" })).toBeVisible();
    await expect(page.getByTestId("resultats-bientot")).toHaveText(
      "Les premiers résultats du Baromètre seront publiés ici. La première édition de l'Index des Licences Sociales d'Opérer sera dévoilée le 30 juin 2028.",
    );
  });
});
