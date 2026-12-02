import { expect, test, type Page } from "@playwright/test";
import { loginViaUi } from "../support/auth";
import { DEMO_PASSWORD, loginInternalOfficer } from "../support/internal";

/**
 * Foi et Prospérité : espace du fidèle et assistant plan d'affaires (document de conception, version 2).
 * Le fidèle de démonstration (`seed_demo`) a un projet en étude ; l'assistant se lance depuis son menu.
 */
const FIDELE = "fidele.dcl@gcl.demo.cd";
const TRESORIER = "tresorier.dcl@gcl.demo.cd";
const PASTEUR = "pasteur.dcl@gcl.demo.cd";
// Comptes internes FICTIFS (backend/core/demo/dcl_seed.py, DEMO_TOTP_SECRETS) : double authentification obligatoire.
const OFFICER = { email: "equipe.dcl@gcl.demo.cd", secret: "GCLDEMOFOIETPROSPERITEAAAAAAAAAA" };
const JURY = { email: "jury.dcl@gcl.demo.cd", secret: "GCLDEMOJURYFOIPROSPERITEAAAAAAAA" };

/** Jour de Kinshasa (AAAA-MM-JJ), fuseau de référence du module. */
const todayKinshasa = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kinshasa", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** Tableau de bord de la Paroisse de démonstration Saint-Paul, depuis « Mes communautés ». */
async function paroisseHref(page: Page): Promise<string> {
  await page.goto("/foi-et-prosperite/communaute");
  const link = page.locator("main").getByRole("link", { name: /Saint-Paul/ }).first();
  await expect(link).toBeVisible();
  return (await link.getAttribute("href"))!;
}

/** Levée de fonds du trimestre (Dimanche du Contenu Local) : dernier dimanche de mars, juin, septembre ou décembre. */
function leveeDimanche(code: string): string {
  const [annee, t] = code.split("T").map(Number);
  const d = new Date(Date.UTC(annee!, 3 * t!, 0));
  while (d.getUTCDay() !== 0) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

test("page publique Foi et Prospérité : trois sous-entrées", async ({ page }) => {
  await page.goto("/foi-et-prosperite");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  for (const label of ["Dimanche du Contenu Local", "Vendredi du Contenu Local", "Sabbat du Contenu Local"]) {
    await expect(page.locator("main").getByText(label).first()).toBeVisible();
  }
});

test("assistant plan d'affaires : démarrage, sauvegarde automatique et reprise", async ({ page }) => {
  await loginViaUi(page, FIDELE, DEMO_PASSWORD, "/foi-et-prosperite/espace");
  await page.getByRole("link", { name: "Préparer mon plan d'affaires" }).first().click();
  await expect(page).toHaveURL(/\/foi-et-prosperite\/espace\/plan-affaires$/);
  const assistant = page.getByTestId("plan-affaires");
  await expect(assistant.getByRole("heading", { name: "Mon plan d'affaires" })).toBeVisible();

  // Démarrage (ou reprise d'un brouillon laissé par un passage précédent) : les questions s'ouvrent en modale.
  const start = page.getByTestId("plan-start");
  if (await start.isVisible().catch(() => false)) await start.click();
  const editor = page.getByTestId("plan-affaires-editor");
  await expect(editor.getByText(/Étape \d sur 8/).first()).toBeVisible();

  // Première réponse texte de la question affichée : enregistrée sans clic, puis retrouvée après rechargement.
  const answer = `Réponse E2E ${Date.now()}`;
  const field = editor.getByRole("textbox").first();
  await field.fill(answer);
  await expect(page.getByTestId("plan-save-state")).toHaveText("Réponse enregistrée", { timeout: 15_000 });
  await page.reload();
  await expect(page.getByTestId("plan-affaires-editor").getByRole("textbox").first()).toHaveValue(answer);
});

test("libellés selon la tradition : mosquée et Église adventiste, jamais « votre Église » au Vendredi", async ({ page }) => {
  const cases = [
    { slug: "vendredi-du-contenu-local", expected: "Le code de votre mosquée" },
    { slug: "sabbat-du-contenu-local", expected: "Le code de votre Église adventiste" },
    { slug: "dimanche-du-contenu-local", expected: "Le code de votre Église ne vous sera demandé" },
  ];
  for (const { slug, expected } of cases) {
    for (const path of [`/foi-et-prosperite/${slug}`, `/foi-et-prosperite/${slug}/inscription`]) {
      await page.goto(path);
      const main = page.locator("main");
      await expect(main.getByText(expected).first()).toBeVisible();
      if (slug !== "dimanche-du-contenu-local") await expect(main.getByText("Le code de votre Église ne vous sera demandé")).toHaveCount(0);
    }
  }
  await page.goto("/foi-et-prosperite/vendredi-du-contenu-local");
  await expect(page.locator("main").getByText(/récompense l'imam dont la mosquée/)).toBeVisible();
});

test("inscription du fidèle : case des politiques non pré-cochée, comme /auth/register", async ({ page }) => {
  await page.goto("/foi-et-prosperite/dimanche-du-contenu-local/inscription");
  // Formulaire en modale à étapes : la case se trouve à la dernière étape (aucun envoi n'est fait ici).
  const dialog = page.getByRole("dialog", { name: /Inscription du fidèle/ });
  const next = dialog.getByRole("button", { name: "Suivant" });
  await dialog.locator("#dcl-nonpart").fill("Communauté de test");
  await next.click();
  for (const [id, value] of [["nom", "Test"], ["an", "1990"], ["depuis", "2015"], ["commune", "Gombe"], ["ville", "Kinshasa"]]) {
    await dialog.locator(`#dcl-${id}`).fill(value!);
  }
  await next.click();
  await dialog.locator("#dcl-fidele-tel").fill("+243810000000");
  await dialog.locator("#dcl-fidele-code").fill("123456");
  await dialog.locator("#dcl-email").fill("e2e.fidele@exemple.cd");
  await dialog.locator("#dcl-pwd").fill("MotDePasse-2027!");
  await next.click();
  const policies = page.locator("#acceptPolicies");
  await expect(policies).toBeVisible();
  await expect(policies).not.toBeChecked();
  await expect(page.getByRole("link", { name: /Politique anticorruption/ })).toBeVisible();
  await page.goto("/foi-et-prosperite/dimanche-du-contenu-local/inscrire-ma-communaute");
  await expect(page.locator("#acceptPolicies")).not.toBeChecked();
});

test("frise du projet : une étape non franchie n'est jamais marquée faite", async ({ page }) => {
  await loginViaUi(page, FIDELE, DEMO_PASSWORD, "/foi-et-prosperite/espace");
  const frise = page.getByRole("list", { name: "Frise des statuts" }).first();
  await expect(frise).toBeVisible();
  const states = await frise.locator("li").evaluateAll((items) => items.map((li) => li.getAttribute("data-state")));
  const current = states.indexOf("current");
  expect(current).toBeGreaterThanOrEqual(0);
  // Avant l'étape courante : faite ou non requise ; après : à venir.
  expect(states.slice(0, current).every((st) => st === "done" || st === "skipped")).toBe(true);
  expect(states.slice(current + 1).every((st) => st === "todo")).toBe(true);
  // Le projet de démonstration est en étude : la structuration n'est pas encore faite.
  await expect(frise.locator("li", { hasText: "Structuration" })).not.toHaveAttribute("data-state", "done");
});

test("PV de comptage : seules les levées de fonds passées ou du jour sont proposées", async ({ page }) => {
  await loginViaUi(page, TRESORIER, DEMO_PASSWORD);
  await page.goto(`${await paroisseHref(page)}/collectes`);
  await page.locator("main").getByRole("button", { name: "Saisir le PV", exact: true }).click();
  const select = page.locator("#pv-dim");
  await expect(select).toBeVisible();
  const labels = await select.locator("option:not([value=''])").allInnerTexts();
  // Le seed cree la derniere levee passee du Dimanche du Contenu Local : elle est proposee.
  expect(labels.length).toBeGreaterThan(0);
  for (const label of labels) {
    const code = /\((\d{4}T[1-4])\)/.exec(label)?.[1];
    expect(code, label).toBeTruthy();
    expect(leveeDimanche(code!) <= todayKinshasa(), label).toBe(true);
  }
});

test("tranches : pas de bouton « Signer » une fois les deux signatures réunies", async ({ page }) => {
  await loginViaUi(page, PASTEUR, DEMO_PASSWORD);
  await page.goto(await paroisseHref(page));
  const block = page.locator("div.rounded-2xl").filter({ has: page.locator("h3", { hasText: /^Tranches$/ }) }).last();
  await expect(block).toBeVisible();
  for (const item of await block.locator("li").all()) {
    const text = await item.innerText();
    if (!/Pasteur : à signer/.test(text) && !/Trésorier : à signer/.test(text)) {
      await expect(item.getByRole("button", { name: "Signer", exact: true })).toHaveCount(0);
    }
  }
});

test("Prix du Bon Berger (jury, double authentification) : départage en français, dates formatées", async ({ page }) => {
  await loginInternalOfficer(page, JURY.email, JURY.secret);
  await page.goto("/foi-et-prosperite/jury");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const main = page.locator("main");
  await expect(main.getByText(/Date d.arrêt des chiffres/)).toBeVisible();
  await expect(main.getByText(/projetsValides|dateAtteinteTotal|projetsFinances|emploisDeclares|partFemmes/)).toHaveCount(0);
  await expect(main.getByText(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)).toHaveCount(0);
});

test("projet en back-office GCL : le bouton des emplois tient dans sa carte", async ({ page }) => {
  await loginInternalOfficer(page, OFFICER.email, OFFICER.secret);
  await page.goto("/foi-et-prosperite/gcl/projets");
  // La file s'ouvre sur « Soumis » ; le projet de démonstration est « En étude » : tous les statuts.
  await page.getByRole("combobox", { name: "Statut" }).selectOption("");
  const link = page.locator("a[href^='/foi-et-prosperite/gcl/projets/']").first();
  await expect(link).toBeVisible();
  await page.goto((await link.getAttribute("href"))!);
  for (const width of [1280, 820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const form = page.getByTestId("emplois-form");
    await expect(form).toBeVisible();
    const button = form.getByRole("button", { name: "Déclarer les emplois" });
    const [box, formBox] = [await button.boundingBox(), await form.boundingBox()];
    expect(box && formBox).toBeTruthy();
    expect(box!.x + box!.width).toBeLessThanOrEqual(formBox!.x + formBox!.width + 1);
    // Libelle sur une ligne, sans debordement du bouton.
    expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
});
