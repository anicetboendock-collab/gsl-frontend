import { expect, test } from "@playwright/test";
import { createArbitrageAccounts, sessionFor } from "../support/arbitrage-accounts";
import { newIsolatedSession } from "../support/context";
import { registerAndLogin } from "../support/auth";

/**
 * Page « Carrières et engagement » (note GCL-SITE-2026-11-CAR du 18 novembre 2026) : menu « Participer » et pied de page
 * (« Le Programme »), texte de la note, offres en cours (publications CARRIERES de la page « Appels d'offres »), lien
 * depuis /appels-d-offres, formulaire de candidature public (consentement obligatoire, pièces PDF), espace réservé à
 * l'équipe de recrutement (/admin/carrieres).
 *
 * Rejouable : chaque candidature porte un nom unique ; les candidatures déposées restent dans l'espace de recrutement.
 */

/** PDF minimal d'une page, avec table de références exacte (relu et reconstruit par l'API). */
function pdf(text: string): Buffer {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    "",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const stream = `BT /F1 12 Tf 72 760 Td (${text.replace(/[()\\]/g, "")}) Tj ET`;
  objects[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(out.length);
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

test("menu « Participer » et pied de page « Le Programme » mènent à /carrieres", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  await expect(footer.getByRole("link", { name: "Carrières et engagement", exact: true })).toHaveAttribute("href", "/carrieres");
  const header = page.locator("header").first();
  // Menu de bureau et menu mobile : le lien figure dans les deux.
  expect(await header.locator("a[href='/carrieres']").count()).toBeGreaterThanOrEqual(1);
});

test("page publique : texte de la note, adresses cliquables, offres en cours, aucun montant", async ({ page }) => {
  await page.goto("/carrieres");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Carrières et engagement");
  await expect(main).toContainText("Rejoindre les bâtisseurs du contenu local — Emplois · Stages · Volontariat");
  await expect(main).toContainText("« Le Congo se construira avec ses propres talents. Venez en être. »");
  await expect(main).toContainText("Candidatures spontanées ouvertes");
  await expect(main).toContainText("L'Incubateur Génération Contenu Local (IGCL-ASBL) conduit l'ensemble des recrutements");
  for (const title of [
    "Pourquoi nous rejoindre",
    "Volet 1 — Emplois",
    "Volet 2 — Stages",
    "Volet 3 — Le Corps des Pionniers GCL (volontariat)",
    "Formulaire de candidature",
    "Nos engagements envers les candidats",
  ]) {
    await expect(main.getByRole("heading", { level: 2, name: title })).toBeVisible();
  }
  await expect(main).toContainText("Les stages ne donnent pas lieu à une indemnité.");
  await expect(main).toContainText("Le destin industriel du Congo ne sera pas importé.");
  await expect(main.locator("a[href='mailto:carriere@generationcontenulocal.cd']").first()).toBeVisible();
  await expect(main.locator("a[href='mailto:protection.donnees@generationcontenulocal.cd']")).toBeVisible();
  await expect(main.locator("a[href='tel:+243829990005']")).toHaveText("+243 82 999 0005");
  await expect(main.getByRole("link", { name: "Signaler une sollicitation suspecte" })).toHaveAttribute("href", "/transparence/signaler");
  await expect(main.getByRole("link", { name: "Transparence et équité" })).toHaveAttribute("href", "/transparence");
  // Règles de vocabulaire : ni « PME » seul, ni « certification », ni montant (salaire, indemnité chiffrée).
  const text = (await main.textContent()) ?? "";
  expect(text).not.toMatch(/(?<!M)PME\b/);
  expect(text).not.toMatch(/certification/i);
  expect(text).not.toMatch(/\b\d[\d  .]*\s?(USD|\$|FC|CDF|francs)/i);
  // Offres en cours : publications CARRIERES (offre des Pionniers chargée au déploiement) ou message prévu.
  const offres = page.locator("#offres-en-cours");
  const empty = offres.getByTestId("offres-vide");
  if (await empty.count()) {
    await expect(empty).toHaveText("Aucune offre publiée pour le moment. Les candidatures spontanées sont ouvertes.");
  } else {
    const first = offres.locator("[data-reference]").first();
    await expect(first).toContainText("Entité");
    await expect(first).toContainText("Date limite");
    await expect(first.getByRole("link", { name: "Postuler à cette offre" })).toHaveAttribute("href", /\/carrieres\?offre=.+#formulaire-de-candidature/);
  }
});

test("/appels-d-offres garde sa partie A et renvoie vers /carrieres pour postuler", async ({ page }) => {
  await page.goto("/appels-d-offres");
  const jobs = page.locator("#jobs-carrieres-stages");
  await expect(jobs).toContainText("Rejoindre les bâtisseurs du contenu local");
  await expect(jobs.getByTestId("lien-carrieres").getByRole("link", { name: "Carrières et engagement" })).toHaveAttribute("href", "/carrieres");
});

test("candidature : consentement et pièces obligatoires, envoi, puis examen par l'équipe de recrutement", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const marker = `Pionnier${Date.now()}`;
  await page.goto("/carrieres#formulaire-de-candidature");
  const form = page.getByTestId("candidature-form");
  await expect(form.getByRole("link", { name: "parcours étudiant de la plateforme" })).toBeVisible();

  // Envoi à vide : erreurs, rien n'est envoyé.
  await form.getByRole("button", { name: "Envoyer ma candidature" }).click();
  await expect(form.getByRole("alert")).toContainText("Choisissez votre voie.");
  await expect(form.getByRole("alert")).toContainText("CV à jour : pièce obligatoire.");
  await expect(form.getByRole("alert")).toContainText("Cochez la case de consentement");

  await form.getByLabel("Emploi — candidature spontanée").check();
  await form.getByLabel("Nom", { exact: true }).fill(marker);
  await form.getByLabel("Prénom").fill("Grâce");
  await form.getByLabel("Téléphone", { exact: true }).fill("+243 81 234 5678");
  await form.getByLabel("Adresse électronique").fill(`${marker.toLowerCase()}@example.cd`);
  await form.getByLabel("Ville").fill("Kisangani");
  await form.getByLabel("Province").selectOption("Tshopo");
  await form.getByLabel("Zone", { exact: true }).selectOption({ label: "Zone Orientale" });
  await form.getByLabel("Domaine de compétence principal").selectOption({ label: "Chimie" });
  await form.getByLabel("Disponibilité").selectOption({ label: "Plein temps" });
  await form.getByLabel("CV à jour").setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: pdf("CV E2E") });
  await form.getByLabel("Lettre de motivation").setInputFiles({ name: "lettre.pdf", mimeType: "application/pdf", buffer: pdf("Lettre E2E") });

  // Case de consentement : texte exact de la note, jamais pré-cochée, obligatoire.
  const consent = form.locator("#consent");
  await expect(consent).not.toBeChecked();
  await expect(form.locator("label[for='consent']")).toContainText(
    "J'accepte que mes données soient traitées par l'Incubateur Génération Contenu Local pour ma candidature et conservées douze mois dans le vivier de talents. Contact : protection.donnees@generationcontenulocal.cd",
  );
  await form.getByRole("button", { name: "Envoyer ma candidature" }).click();
  await expect(form.getByRole("alert")).toContainText("Cochez la case de consentement");
  await consent.check();
  await form.getByRole("button", { name: "Envoyer ma candidature" }).click();
  await expect(page.getByTestId("form-success")).toContainText("aucun accusé de réception ne vous est envoyé", { timeout: 30_000 });
  const reference = (await page.getByTestId("form-success").locator(".font-mono").textContent())?.trim();
  expect(reference).toMatch(/^CAR-\d{4}-[0-9A-F]{6}$/);

  // Espace réservé : invisible d'un autre compte.
  const other = await newIsolatedSession(browser);
  await registerAndLogin(other.page, "STUDENT", "car-autre");
  expect((await other.page.request.get("/api/v1/admin/carrieres/candidatures")).status()).toBe(403);
  await other.context.close();

  const [account] = createArbitrageAccounts(["ADMIN"], "carrieres");
  const admin = await sessionFor(browser, account!);
  await admin.page.goto("/admin/carrieres");
  await admin.page.getByLabel("Voie").selectOption({ label: "Emploi — candidature spontanée" });
  const card = admin.page.getByTestId("candidature-card").filter({ hasText: reference! });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await card.getByRole("button").first().click();
  await expect(card).toContainText(marker);
  await expect(card).toContainText("Zone Orientale");
  await expect(card.getByRole("button", { name: "CV" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Lettre de motivation" })).toBeVisible();
  await card.getByLabel("Statut").selectOption({ label: "En cours d'examen" });
  await expect(admin.page.getByText("Statut enregistré")).toBeVisible();
  await admin.context.close();
});
