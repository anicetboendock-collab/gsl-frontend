import { test, expect, type Page } from "@playwright/test";
import { createArbitrageAccounts, djangoShell, sessionFor } from "../support/arbitrage-accounts";
import { uniqueEmail } from "../support/pdf";

/**
 * Fiches d'enregistrement Contributeur santé (FE-GCL-CONTRIBUTEUR-SANTE-2026, sans paiement) et
 * Partenaire/Sponsor (FE-GCL-PARTENAIRE-2026) : parcours en plusieurs etapes, declarations obligatoires,
 * brouillon de session, coordonnees bancaires chiffrees, puis cadre reserve a GCL dans l'administration.
 * La preuve de travail ALTCHA est resolue par le navigateur.
 */

const BANK_AT_REST = `
import os
from contact.models import PartnerApplication
p = PartnerApplication.objects.get(reference=os.environ["E2E_REF"])
print("E2E_CLEAR=" + ("oui" if "6789" in p.payment_details_encrypted else "non"))
`;

function readLine(output: string, prefix: string): string {
  const line = output.split("\n").find((l) => l.startsWith(prefix));
  if (!line) throw new Error(`Sortie inattendue :\n${output}`);
  return line.slice(prefix.length).trim();
}

// Les fiches s'ouvrent en modale d'emblée : les boutons sont ceux de la boîte de dialogue.
const dialog = (page: Page) => page.getByRole("dialog");
const next = (page: Page) => dialog(page).getByRole("button", { name: "Suivant" }).click();

test("contributeur santé : fiche sans paiement, déclarations obligatoires, décision de GCL", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  const name = `Contributrice E2E ${stamp}`;

  // « Je contribue » de /is-sante mene a la fiche.
  await page.goto("/is-sante");
  await page.getByRole("link", { name: "Je contribue" }).first().click();
  await expect(page).toHaveURL(/\/formulaires\/contribution-sante$/);
  await expect(page.getByRole("heading", { level: 1, name: "Fiche d'enregistrement contributeur" })).toBeVisible();
  await expect(page.getByText("Confidentialité et utilisation des données")).toBeVisible();
  // Aucun paiement : ni mode de versement, ni reference de transaction, ni encadre interne.
  await expect(page.getByText("Mode de versement")).toHaveCount(0);
  await expect(page.getByText("Référence de transaction")).toHaveCount(0);
  await expect(page.getByText("ENCADRÉ DE VÉRIFICATION")).toHaveCount(0);
  await expect(dialog(page)).toBeVisible();
  await expect(page.getByRole("radio", { name: "Portail en ligne" })).toBeChecked();

  // Etape 1 : erreurs accessibles puis saisie.
  await next(page);
  await expect(dialog(page).getByRole("alert").filter({ hasText: "à corriger" })).toBeVisible();
  await page.getByRole("radio", { name: "Membre de la diaspora congolaise" }).check();
  await page.locator("#contrib-fullName").fill(name);
  await page.locator("#contrib-country").fill("Belgique");
  await page.locator("#contrib-city").fill("Bruxelles");
  await page.locator("#contrib-email").fill(uniqueEmail("sante"));
  await next(page);

  // Etape 2 : montant (aucun seuil fixe : sections 4 et 5 facultatives).
  await page.locator("#contrib-amount").fill("150");
  await page.locator("#contrib-currency").selectOption("USD");
  await page.getByRole("radio", { name: /Engagement récurrent/ }).check();
  await page.locator("#contrib-periodicity").fill("Mensuelle");
  await next(page);
  await expect(page.getByText("Peut être demandé par GCL").first()).toBeVisible();

  // Le brouillon survit a un rechargement de l'onglet : la modale se rouvre a la premiere etape, reponses restaurees.
  await page.reload();
  await expect(dialog(page)).toBeVisible();
  await expect(page.getByText("Vos réponses enregistrées dans cet onglet ont été restaurées.")).toBeVisible();
  await next(page);
  await next(page);
  await next(page);

  await page.getByRole("radio", { name: "Lutte antipaludique" }).check();
  await next(page);
  for (const legend of [/rapport périodique/, /attestation de don/, /liste publique/]) {
    await page.getByRole("group", { name: legend }).getByRole("radio", { name: /^Oui/ }).check();
  }
  await next(page);

  // Declarations : jamais pre-cochees, toutes obligatoires.
  const declarations = page.getByRole("group", { name: "Cochez chacune des déclarations" }).getByRole("checkbox");
  await expect(declarations).toHaveCount(3);
  for (const box of await declarations.all()) await expect(box).not.toBeChecked();
  await page.locator("#contrib-signatureName").fill(name);
  await page.getByRole("checkbox", { name: /J'accepte les Conditions d'utilisation/ }).check();
  await dialog(page).getByRole("button", { name: "Enregistrer ma contribution" }).click();
  await expect(page.getByText("Toutes les déclarations doivent être cochées.").first()).toBeVisible();
  for (const box of await declarations.all()) await box.check();
  await dialog(page).getByRole("button", { name: "Enregistrer ma contribution" }).click();
  const success = page.getByTestId("form-success");
  await expect(success).toContainText("Votre contribution est enregistrée", { timeout: 60_000 });
  const reference = (await success.locator(".font-mono").innerText()).trim();
  expect(reference).toMatch(/^FE-SANTE-\d{4}-\d{6}$/);

  // Administration : cadre reserve a GCL.
  const [account] = createArbitrageAccounts(["ADMIN"], "sante");
  const admin = await sessionFor(browser, account!);
  await admin.page.goto("/admin/contributeurs-sante");
  await admin.page.locator("#f-q").fill(reference);
  await admin.page.getByRole("button", { name: new RegExp(reference) }).click();
  await expect(admin.page.getByText("Cadre réservé à GCL (usage interne)")).toBeVisible();
  // Le cadre réservé à GCL se remplit dans une modale à deux étapes.
  await admin.page.getByRole("button", { name: "Modifier la décision" }).click();
  const decision = admin.page.getByRole("dialog", { name: "Cadre réservé à GCL" });
  await decision.getByRole("combobox", { name: "Recevabilité" }).selectOption("RECEVABLE");
  await decision.getByRole("combobox", { name: "Palier appliqué" }).selectOption("LEGER");
  await decision.getByRole("combobox", { name: "Vérification origine des fonds" }).selectOption("SANS_OBJET");
  await decision.getByRole("button", { name: "Suivant" }).click();
  await decision.getByRole("button", { name: "Enregistrer la décision" }).click();
  await expect(admin.page.getByText("Cadre réservé à GCL enregistré")).toBeVisible({ timeout: 10_000 });
  await admin.page.getByRole("button", { name: "Émettre l'attestation de don" }).click();
  // L'émission est définitive : confirmation en modale.
  await admin.page.getByRole("dialog", { name: "Émettre l'attestation de don" }).getByRole("button", { name: "Émettre l'attestation" }).click();
  await expect(admin.page.getByText("Attestation de don émise").first()).toBeVisible({ timeout: 10_000 });
  await admin.context.close();
});

test("partenaire et sponsor : soutien financier, coordonnées chiffrées, décision", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  const name = `Fondation E2E ${stamp}`;

  await page.goto("/transparence");
  // « Faire un don » ouvre la fiche Contributeur ; aucun montant du budget sur la page publique (note TRA).
  await expect(page.getByRole("link", { name: "Faire un don" })).toHaveAttribute("href", "/formulaires/contribution-sante");
  await expect(page.getByText("est réparti comme suit :")).toHaveCount(0);
  await expect(page.getByText("est estimé à")).toHaveCount(0);
  await page.getByRole("link", { name: "Devenir partenaire" }).first().click();
  await expect(page).toHaveURL(/\/formulaires\/partenaire-sponsor$/);
  await expect(dialog(page)).toBeVisible();
  await expect(page.getByText("ENCADRÉ DE VÉRIFICATION")).toHaveCount(0);
  await expect(page.getByText("Incubateur GCL ASBL, GCL Group SAS")).toHaveCount(0);

  await page.getByRole("radio", { name: "Candidature spontanée" }).check();
  await page.getByRole("radio", { name: "Fondation ou organisation philanthropique" }).check();
  await page.locator("#partner-fullName").fill(name);
  await page.locator("#partner-email").fill(uniqueEmail("partenaire"));
  await next(page);
  await page.getByRole("radio", { name: /^Soutien financier/ }).check();
  await page.getByRole("radio", { name: /^Sponsor ponctuel/ }).check();
  await page.locator("#partner-engagementDuration").fill("Un an");
  await next(page);
  await page.locator("#partner-supportAmount").fill("20000");
  await page.locator("#partner-supportCurrency").selectOption("USD");
  await page.getByRole("radio", { name: "Ponctuelle" }).check();
  await page.getByRole("checkbox", { name: /Visibilité institutionnelle/ }).check();
  await next(page);
  await page.getByRole("checkbox", { name: /n'avoir fait l'objet d'aucune condamnation/ }).check();
  for (const legend of [/intérêt financier direct/, /fonction publique/]) {
    await page.getByRole("group", { name: legend }).getByRole("radio", { name: "Non" }).check();
  }
  await next(page);
  await page.getByRole("radio", { name: "Virement bancaire" }).check();
  await page.locator("#partner-accountNumber").fill("CD05 0001 2345 6789 0123");
  await page.locator("#partner-bankNameCountry").fill("Rawbank, République démocratique du Congo");
  await next(page);
  for (const box of await page.getByRole("group", { name: "Cochez chacune des déclarations" }).getByRole("checkbox").all()) await box.check();
  await page.locator("#partner-signatureName").fill(name);
  await page.getByRole("checkbox", { name: /J'accepte les Conditions d'utilisation/ }).check();
  await dialog(page).getByRole("button", { name: "Envoyer ma candidature" }).click();
  const success = page.getByTestId("form-success");
  await expect(success).toContainText("Votre candidature est enregistrée", { timeout: 60_000 });
  const reference = (await success.locator(".font-mono").innerText()).trim();
  expect(reference).toMatch(/^FE-PART-\d{4}-\d{6}$/);

  // Coordonnees bancaires : jamais en clair en base, jamais dans le brouillon de session.
  expect(readLine(djangoShell(BANK_AT_REST, { E2E_REF: reference }), "E2E_CLEAR=")).toBe("non");
  const draft = await page.evaluate(() => window.sessionStorage.getItem("gcl:fiche-partenaire-sponsor"));
  expect(draft ?? "").not.toContain("6789");

  const [account] = createArbitrageAccounts(["ADMIN"], "partenaire");
  const admin = await sessionFor(browser, account!);
  await admin.page.goto("/admin/partenaires-sponsors");
  await admin.page.locator("#p-q").fill(reference);
  await admin.page.getByRole("button", { name: new RegExp(reference) }).click();
  await expect(admin.page.getByText("compte •••• 0123")).toBeVisible();
  await admin.page.getByRole("button", { name: /Afficher \(consultation journalisée\)/ }).click();
  await expect(admin.page.getByText("CD05 0001 2345 6789 0123")).toBeVisible();
  // Décision en modale à deux étapes : examen, puis motif obligatoire.
  await admin.page.getByRole("button", { name: "Saisir la décision" }).click();
  const decision = admin.page.getByRole("dialog");
  await decision.getByLabel("Recevabilité").selectOption("RECEVABLE");
  await decision.getByLabel("Niveau d'engagement confirmé").selectOption("SPONSOR");
  await decision.getByLabel("Vérification réputationnelle").selectOption("FAVORABLE");
  await decision.getByLabel("Conflit d'intérêts jugé bloquant").selectOption("false");
  await decision.getByRole("button", { name: "Suivant" }).click();
  await decision.getByLabel(/Motif de la décision/).fill("Dossier complet, aucun conflit d'intérêts déclaré.");
  await decision.getByRole("button", { name: "Enregistrer la décision" }).click();
  await expect(admin.page.getByText("Cadre réservé à GCL enregistré")).toBeVisible({ timeout: 10_000 });
  await admin.context.close();
});
