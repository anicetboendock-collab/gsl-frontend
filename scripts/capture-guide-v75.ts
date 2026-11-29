/**
 * Captures du guide utilisateur pour le dossier developpeur v7.5 (commit 3b252db), hors Registre de la propriete
 * reelle (scripts/capture-guide-registre.ts) et Foi et Prosperite (scripts/capture-guide-dcl.ts) :
 * - site public : MPME, A propos, Ressources en 8 rubriques, Cash-Flow Direct (depot ferme jusqu'au 30 juin 2027),
 *   section Cash-Flow Direct des Investisseurs et son formulaire, Contact « Besoin de parler ? » ;
 * - tableaux de bord : presentation et bienvenue, « Mes documents » et l'encadre « A quoi sert ce document ? »,
 *   « Vos outils » et glossaire, bouton et fenetre « Signaler », ecran d'acceptation des politiques et case de
 *   l'inscription ;
 * - ecoute et soutien : demande d'une etudiante, tableau de bord de l'equipe d'ecoute, statistiques du coordonnateur ;
 * - registres du RUP : Cellule Ethique et Equite, Cellule anticorruption, Incubateur ;
 * - profils : espace Particulier, espace Parrain et administration (invitation, College, frais), type d'institution
 *   (autorite / acheteur public).
 *
 *   E2E_BASE_URL=http://localhost:3000 npx tsx scripts/capture-guide-v75.ts [public espaces ecoute rup profils politiques]
 *
 * Comptes a double authentification : secrets TOTP de demonstration (backend/core/demo/v75_seed.py,
 * finance_seed.py pour le coordonnateur). Ecritures, toutes verifiees d'abord en base (re-executable) :
 * - une demande de soutien de Grace Kalala, prise en charge par l'equipe d'ecoute (statut, note d'entretien) ;
 * - un signalement anonyme de harcelement et un signalement nominatif de corruption, traites par chaque cellule ;
 * - une invitation de parrain fictive (« (démonstration) ») ;
 * - un compte fictif cree AVANT l'entree en vigueur des politiques (date de creation anterieure au
 *   1er novembre 2026, comme un compte existant), qui accepte les politiques par l'ecran obligatoire.
 */
import { chromium, type Browser, type Page } from "@playwright/test";
import { ADMIN, ACCOUNTS, BASE_URL, DEMO_PASSWORD, OUT_DIR, captured, djangoShell, goto, loadTestIds, newContext, sessionFor, shoot } from "./guide-capture-lib";

const MFA = {
  ecoute: { email: "ecoute.equipe@gcl.demo.cd", secret: "GCLDEMOECOUTESOUTIENAAAAAAAAAAAA" },
  ethique: { email: "cellule.ethique@gcl.demo.cd", secret: "GCLDEMOCELLULEETHIQUEAAAAAAAAAAA" },
  anticorruption: { email: "cellule.anticorruption@gcl.demo.cd", secret: "GCLDEMOCELLULEANTICORRUPTIONAAAA" },
  coordination: { email: "coordination@gcl.demo.cd", secret: "GCLDEMOCOORDINATIONAAAAAAAAAAAAA" },
};
const GRACE = ACCOUNTS.student;
const SME = ACCOUNTS.sme;
const PRINCIPAL = ACCOUNTS.principal;
const PARTICULIER = "particulier@gcl.demo.cd";
const PARRAIN = "parrain@gcl.demo.cd";
const BUYER = "acheteur.public@gcl.demo.cd";
const AUTHORITY = "institution@ministere.demo.cd";
const LEGACY = { email: "joseph.mutombo@ancien-compte.demo.cd", name: "Joseph Mutombo (démonstration)" };

const SUPPORT_MESSAGE = "Je n'arrive plus à dormir depuis la préparation de ma soutenance ; j'aimerais en parler (démonstration).";
const HARASSMENT = "Remarques déplacées répétées d'un membre du laboratoire lors des séances de travail du soir (démonstration).";
const CORRUPTION = "Un intermédiaire propose d'accélérer l'Attestation GCL contre une somme en espèces (démonstration).";

function py(code: string): string {
  const out = djangoShell(code);
  const line = out.split("\n").find((l) => l.startsWith("OUT="));
  return line ? line.slice(4).trim() : "";
}

/** Demandes de soutien et signalements : contenus chiffres, compares apres dechiffrement (lecture seule). */
function supportRequested(): boolean {
  return (
    py(
      `from ecoute.models import SupportRequest\nfrom core.crypto import decrypt_text\n` +
        `ok = any(${JSON.stringify(SUPPORT_MESSAGE)} in (decrypt_text(r.message_encrypted) if getattr(r, "message_encrypted", None) else "") for r in SupportRequest.objects.all())\n` +
        `print("OUT=" + ("1" if ok else ""))`,
    ) === "1"
  );
}

function reported(text: string): boolean {
  return (
    py(
      `from doleances.models import Report\nfrom core.crypto import decrypt_text\n` +
        `ok = any(${JSON.stringify(text)} in (decrypt_text(r.description_encrypted) if getattr(r, "description_encrypted", None) else "") for r in Report.objects.all())\n` +
        `print("OUT=" + ("1" if ok else ""))`,
    ) === "1"
  );
}

// --- Site public ----------------------------------------------------------------------------------------

async function publicPages(browser: Browser) {
  console.log("\n== Site public (dossier v7.5) ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/a-propos");
  await shoot(page, "v75-01-a-propos", { fullPage: true, maxHeight: 2200 });
  await goto(page, "/pme");
  await shoot(page, "v75-02-mpme", { fullPage: true, maxHeight: 1500 });
  await goto(page, "/ressources");
  await shoot(page, "v75-03-ressources", { fullPage: true, maxHeight: 2200 });
  await goto(page, "/cash-flow-direct");
  await shoot(page, "v75-04-cash-flow-direct", { fullPage: true, maxHeight: 1600 });
  const actions = page.getByText("Soumettre une facture (à partir du 30 juin 2027)").first();
  await shoot(page, "v75-05-cash-flow-direct-acces", { element: actions.locator("xpath=ancestor::section[1]") });
  await goto(page, "/investisseurs");
  await shoot(page, "v75-06-investisseurs-cash-flow-direct", { element: page.locator("#cash-flow-direct") });
  await goto(page, "/formulaires/cash-flow-direct-investisseurs");
  await shoot(page, "v75-07-formulaire-cash-flow-direct", { element: page.getByRole("dialog") });
  await goto(page, "/contact");
  await shoot(page, "v75-08-contact-besoin-de-parler", { element: page.locator("#besoin-de-parler") });
  await shoot(page, "v75-09-pied-de-page-ecoute", { element: page.locator("footer").first() });
  await goto(page, "/inscription");
  await shoot(page, "v75-10-inscription-politiques", { element: page.locator("form").first() });
  await context.close();
}

// --- Tableaux de bord -----------------------------------------------------------------------------------

async function espaces(browser: Browser) {
  console.log("\n== Tableaux de bord : presentation, outils, documents, Signaler ==");
  {
    const { context, page } = await sessionFor(browser, SME);
    await goto(page, "/tableau-de-bord/pme");
    await shoot(page, "v75-11-mpme-accueil", { fullPage: true, maxHeight: 1900 });
    await goto(page, "/tableau-de-bord/pme/outils");
    await shoot(page, "v75-12-vos-outils", { fullPage: true, maxHeight: 2000 });
    const card = page.locator("[data-testid^='tool-card-']").first();
    await card.locator("summary").first().click().catch(() => {});
    await shoot(page, "v75-13-vos-outils-carte", { element: card });
    // Le glossaire est une fenetre (<dialog>) ouverte par « Glossaire des sigles ».
    await page.getByRole("button", { name: "Glossaire des sigles" }).first().click();
    await page.getByTestId("tools-glossary").waitFor({ state: "visible" });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT_DIR}/v75-14-glossaire.png` });
    captured.push("v75-14-glossaire");
    console.log("  captured: v75-14-glossaire");
    await page.keyboard.press("Escape");
    await goto(page, "/tableau-de-bord/pme/documents");
    const box = page.getByText("À quoi sert ce document ?").first().locator("xpath=ancestor::*[contains(@class,'rounded')][1]");
    await shoot(page, "v75-15-mes-documents-a-quoi-sert", { element: box });
    await page.getByRole("button", { name: "Signaler" }).first().click();
    await page.getByRole("dialog").waitFor();
    await shoot(page, "v75-16-signaler-fenetre", { element: page.getByRole("dialog").locator("> div") });
    await page.getByRole("tab", { name: "Suivre mes signalements" }).click();
    await shoot(page, "v75-17-signaler-suivi", { element: page.getByRole("dialog").locator("> div") });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, PRINCIPAL);
    await goto(page, "/tableau-de-bord/donneur-ordre/documents");
    await shoot(page, "v75-18-do-mes-documents", { fullPage: true, maxHeight: 2000 });
    await context.close();
  }
}

// --- Ecoute et soutien ----------------------------------------------------------------------------------

async function ecoute(browser: Browser) {
  console.log("\n== Ecoute et soutien ==");
  {
    const { context, page } = await sessionFor(browser, GRACE);
    await goto(page, "/etudiant");
    await shoot(page, "v75-20-etudiant-accueil-ecoute", { fullPage: true, maxHeight: 1700 });
    await goto(page, "/etudiant/ecoute");
    await shoot(page, "v75-21-ecoute-rubrique", { fullPage: true, maxHeight: 2000 });
    if (!supportRequested()) {
      await page.getByRole("button", { name: "Demander un soutien" }).click();
      await page.locator("#ecoute-contact").fill("+243 81 234 5678");
      await page.locator("#ecoute-time").selectOption({ index: 2 }).catch(() => {});
      await page.locator("#ecoute-message").fill(SUPPORT_MESSAGE);
      await shoot(page, "v75-22-ecoute-demande", { fullPage: true, maxHeight: 2200 });
      await page.getByRole("button", { name: "Envoyer ma demande" }).click();
      await page.getByText("Demande transmise à l'équipe d'écoute").first().waitFor({ timeout: 20_000 });
      await shoot(page, "v75-23-ecoute-demande-transmise", { fullPage: true, maxHeight: 1600 });
    }
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, MFA.ecoute.email, DEMO_PASSWORD, MFA.ecoute.secret);
    await goto(page, "/espace-ecoute");
    await shoot(page, "v75-24-equipe-ecoute", { fullPage: true, maxHeight: 1800 });
    await page.getByRole("link", { name: /^ECO-/ }).first().click();
    await page.waitForURL(/\/espace-ecoute\/demandes\//);
    await goto(page, new URL(page.url()).pathname);
    const status = page.locator("#ecoute-status");
    if ((await status.inputValue().catch(() => "")) === "NEW") {
      await status.selectOption("IN_PROGRESS").catch(() => {});
      await page.waitForTimeout(1500);
      await page.locator("#ecoute-assign").selectOption({ index: 1 }).catch(() => {});
      await page.waitForTimeout(1500);
      await page.locator("#ecoute-theme").selectOption({ index: 1 }).catch(() => {});
      await page.waitForTimeout(1500);
      const note = page.getByRole("textbox", { name: "Contenu" }).first();
      if (await note.isVisible().catch(() => false)) {
        await note.fill("Premier entretien téléphonique : stress lié à la soutenance ; rappel proposé dans une semaine (démonstration).");
        await page.getByRole("button", { name: "Ajouter au dossier (chiffré)" }).click();
        await page.waitForTimeout(2000);
      }
    }
    await shoot(page, "v75-25-equipe-dossier", { fullPage: true, maxHeight: 2200 });
    await goto(page, "/espace-ecoute/annuaire");
    await shoot(page, "v75-26-equipe-annuaire", { fullPage: true, maxHeight: 1500 });
    await goto(page, "/espace-ecoute/ateliers");
    await shoot(page, "v75-27-equipe-ateliers", { fullPage: true, maxHeight: 1500 });
    await goto(page, "/espace-ecoute/statistiques");
    await shoot(page, "v75-28-equipe-statistiques", { fullPage: true, maxHeight: 1600 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, MFA.coordination.email, DEMO_PASSWORD, MFA.coordination.secret);
    await goto(page, "/coordination/ecoute");
    await shoot(page, "v75-29-coordination-ecoute", { fullPage: true, maxHeight: 1600 });
    await context.close();
  }
}

// --- RUP : Signaler et registres ------------------------------------------------------------------------

async function report(page: Page, category: string, mode: string, text: string, shot: string) {
  await page.getByRole("button", { name: "Signaler" }).first().click();
  await page.locator("#rup-category").selectOption(category);
  await page.getByLabel(mode, { exact: true }).check();
  await page.locator("#rup-description").fill(text);
  await shoot(page, `${shot}-saisie`, { element: page.getByRole("dialog").locator("> div") });
  await page.getByRole("button", { name: "Envoyer le signalement" }).click();
  await page.getByText(/Votre signalement a été transmis à/).waitFor({ timeout: 20_000 });
  await shoot(page, `${shot}-transmis`, { element: page.getByRole("dialog").locator("> div") });
  await page.getByRole("button", { name: "Fermer" }).click();
}

async function treat(page: Page, home: string, shotList: string, shotDetail: string, response: string) {
  await goto(page, home);
  await shoot(page, shotList, { fullPage: true, maxHeight: 1600 });
  const row = page.locator("main button").filter({ hasText: /RUP-/ }).first();
  await row.click();
  await page.waitForTimeout(1500);
  const status = page.getByRole("combobox", { name: "Nouveau statut" });
  if (await status.isVisible().catch(() => false)) {
    await status.selectOption("ACKNOWLEDGED");
    await page.getByRole("textbox", { name: "Réponse à l'auteur" }).fill(response);
    await page.getByRole("textbox", { name: "Note interne" }).fill("Accusé de réception envoyé dans le délai de 48 heures (démonstration).");
  }
  await shoot(page, shotDetail, { fullPage: true, maxHeight: 2000 });
}

async function rup(browser: Browser) {
  console.log("\n== Signaler (RUP) et registres des cellules ==");
  {
    const { context, page } = await sessionFor(browser, GRACE);
    await goto(page, "/etudiant");
    if (!reported(HARASSMENT)) await report(page, "HARASSMENT", "Anonyme", HARASSMENT, "v75-30-signalement-harcelement");
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, SME);
    await goto(page, "/tableau-de-bord/pme");
    if (!reported(CORRUPTION)) await report(page, "CORRUPTION", "Nominatif", CORRUPTION, "v75-31-signalement-corruption");
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, MFA.ethique.email, DEMO_PASSWORD, MFA.ethique.secret);
    await treat(page, "/cellule-ethique", "v75-32-cellule-ethique", "v75-33-cellule-ethique-dossier", "Votre signalement est pris en charge par la Cellule Éthique et Équité (démonstration).");
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, MFA.anticorruption.email, DEMO_PASSWORD, MFA.anticorruption.secret);
    await treat(page, "/cellule-anticorruption", "v75-34-cellule-anticorruption", "v75-35-cellule-anticorruption-dossier", "Votre signalement est instruit par la Cellule anticorruption (démonstration).");
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(page, "/admin/signalements");
    await shoot(page, "v75-36-admin-signalements", { fullPage: true, maxHeight: 1600 });
    await context.close();
  }
}

// --- Profils : Particulier, Parrain, institutions -------------------------------------------------------

async function profils(browser: Browser) {
  console.log("\n== Particulier, Parrain, institutions ==");
  {
    const { context, page } = await sessionFor(browser, PARTICULIER);
    for (const [path, name, h] of [
      ["/particulier", "v75-40-particulier-accueil", 1900],
      ["/particulier/fiche", "v75-41-particulier-fiche", 2200],
      ["/particulier/dons", "v75-42-particulier-dons", 1500],
      ["/particulier/idee", "v75-43-particulier-idee", 1500],
      ["/particulier/mentorat", "v75-44-particulier-mentorat", 1500],
    ] as const) {
      await goto(page, path);
      await shoot(page, name, { fullPage: true, maxHeight: h });
    }
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, PARRAIN);
    for (const [path, name] of [
      ["/parrain", "v75-50-parrain-accueil"],
      ["/parrain/college", "v75-51-parrain-college"],
      ["/parrain/declarations", "v75-52-parrain-declarations"],
      ["/parrain/engagement", "v75-53-parrain-engagement"],
      ["/parrain/frais", "v75-54-parrain-frais"],
      ["/parrain/documents", "v75-55-parrain-documents"],
    ] as const) {
      await goto(page, path);
      await shoot(page, name, { fullPage: true, maxHeight: 1900 });
    }
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
    await goto(page, "/admin/parrains");
    const invited = py(
      `from research.models import PlatformInvitation\nprint("OUT=" + ("1" if PlatformInvitation.objects.filter(email="therese.ngalula@college.demo.cd").exists() else ""))`,
    );
    if (invited !== "1") {
      await page.locator("#parrain-title").fill("Docteure");
      await page.locator("#parrain-fullName").fill("Thérèse Ngalula (démonstration)");
      await page.locator("#parrain-email").fill("therese.ngalula@college.demo.cd");
      await page.locator("#parrain-designationDate").fill("2026-10-28");
      await page.locator("#parrain-startDate").fill("2026-11-01");
      await page.locator("#parrain-endDate").fill("2029-10-31");
      await page.locator("#parrain-fronts").fill("Santé, Femmes entrepreneures");
      await shoot(page, "v75-56-admin-parrain-invitation", { fullPage: true, maxHeight: 2200 });
      await page.getByRole("button", { name: /Inviter|Envoyer l'invitation/ }).first().click();
      await page.getByText("Invitation envoyée").first().waitFor({ timeout: 20_000 });
      await goto(page, "/admin/parrains");
    }
    await shoot(page, "v75-57-admin-parrains", { fullPage: true, maxHeight: 2200 });
    await goto(page, "/admin/particuliers");
    await shoot(page, "v75-58-admin-particuliers", { fullPage: true, maxHeight: 1600 });
    await goto(page, "/admin/institutions");
    await shoot(page, "v75-59-admin-institutions-type", { fullPage: true, maxHeight: 2000 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, BUYER);
    await goto(page, "/institution");
    await shoot(page, "v75-60-acheteur-public-accueil", { fullPage: true, maxHeight: 1900 });
    await goto(page, "/institution/tco");
    await shoot(page, "v75-61-acheteur-public-tco", { fullPage: true, maxHeight: 1500 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, AUTHORITY);
    await goto(page, "/institution");
    await shoot(page, "v75-62-autorite-accueil", { fullPage: true, maxHeight: 1900 });
    await context.close();
  }
}

// --- Politiques : compte existant -----------------------------------------------------------------------

async function politiques(browser: Browser) {
  console.log("\n== Acceptation des politiques (compte cree avant le 1er novembre 2026) ==");
  // Compte d'entreprise fictif cree par le service habituel, puis date de creation ramenee au 15 octobre 2026 :
  // il se comporte comme un compte ouvert avant l'entree en vigueur des politiques (aucune acceptation enregistree).
  py(
    `import datetime\nfrom django.utils import timezone\nfrom accounts.models import User\nfrom core.demo.runtime import ensure_user, demo_password\n` +
      `u, created = ensure_user(${JSON.stringify(LEGACY.email)}, ${JSON.stringify(LEGACY.name)}, "COMPANY", demo_password())\n` +
      `if created: User.objects.filter(id=u.id).update(created_at=timezone.make_aware(datetime.datetime(2026, 10, 15, 9, 0)))\n` +
      `print("OUT=ok")`,
  );
  const accepted =
    py(`from politiques.models import PolicyAcceptance\nprint("OUT=" + ("1" if PolicyAcceptance.objects.filter(user__email=${JSON.stringify(LEGACY.email)}).exists() else ""))`) === "1";
  const { context, page } = await sessionFor(browser, LEGACY.email);
  await goto(page, "/entreprise");
  if (!accepted) {
    await shoot(page, "v75-65-politiques-ecran", { fullPage: true, maxHeight: 1500 });
    await page.locator("#policy-accept").check();
    await page.locator("#policy-adult").check();
    await shoot(page, "v75-66-politiques-cochees", { fullPage: true, maxHeight: 1500 });
    await page.getByRole("button", { name: "J'accepte et je continue" }).click();
    await page.waitForTimeout(3000);
    await shoot(page, "v75-67-politiques-acceptees", { fullPage: true, maxHeight: 1700 });
  }
  await context.close();
}

async function main() {
  const groups = process.argv.slice(2);
  const want = (g: string) => groups.length === 0 || groups.includes(g);
  console.log(`Captures dossier v7.5 sur ${BASE_URL}`);
  loadTestIds();
  const browser = await chromium.launch();
  try {
    if (want("public")) await publicPages(browser);
    if (want("espaces")) await espaces(browser);
    if (want("ecoute")) await ecoute(browser);
    if (want("rup")) await rup(browser);
    if (want("profils")) await profils(browser);
    if (want("politiques")) await politiques(browser);
  } finally {
    await browser.close();
  }
  console.log("\nTerminé.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
