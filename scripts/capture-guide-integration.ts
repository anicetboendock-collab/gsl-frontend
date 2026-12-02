/**
 * Captures du guide utilisateur pour l'integration du 6 novembre 2026 (commit 714c07f) : fichiers in-NN-*.png,
 * decrits par scripts/guide-content-integration.ts.
 *
 *   DATABASE_URL=postgres://gcl@localhost:5433/gcl_guide DEMO_FEATURES_ENABLED=true E2E_BASE_URL=http://localhost:3000 \
 *     npx tsx scripts/capture-guide-integration.ts [manifeste admin public verification documents ressources messagerie matching]
 *
 * Groupes, dans l'ordre de la chaine (sans argument : tous) :
 * - manifeste : une signature d'organisation fictive « (démonstration) » deposee par le formulaire public de /manifeste,
 *   puis confirmee par le lien du courriel. Le lien part par courriel et seule l'empreinte du jeton est gardee : un
 *   nouveau jeton est emis en base (equivalent du lien recu), comme pour les invitations des parcours ;
 * - admin : l'administration valide la signature de l'organisation (verification d'identite cochee et consignee), valide
 *   la signature MPME de demonstration (Attestation GCL rapprochee automatiquement) et refuse, avec un motif, la
 *   signature citoyenne de demonstration ;
 * - public : page A propos (telechargements directs), menu « Participer », haut de /manifeste (compteur), serments et
 *   signataires publies ;
 * - verification : /verification?ref= (document connu, numero inconnu, saisie manuelle), /verifier/<numero> ;
 * - documents : « Documents du Programme » (partenaire, investisseur) et espace « Economiste en chef du projet »
 *   (double authentification, secret TOTP de demonstration de backend/core/demo/internal_accounts.py) ;
 * - ressources : mediatheque /ressources (recherche, filtres, fiches) ;
 * - messagerie : Grace Kalala et le Prof. Albert Mbaya (conversation du seed) : liste, fil, piece jointe (PDF fictif
 *   genere par le script), accuse de lecture, badge ; le professeur signale un message (donnees personnelles d'un tiers,
 *   fictives) ; le responsable du suivi du Memoire-projet le lit et le marque examine ;
 * - matching : champs « Domaine de compétence » des fiches (brouillons du seed, rien n'est enregistre), suggestions de
 *   l'etudiante, « Recommandé pour vous », etudiants suggeres au professeur et « Signaler ma disponibilité ».
 *
 * Re-executable : chaque ecriture verifie d'abord l'etat en base ; une ecriture deja faite n'est pas rejouee et sa
 * capture « pendant la saisie » est conservee.
 */
import { chromium, type Browser, type Locator, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ACCOUNTS,
  ADMIN,
  OUT_DIR,
  ROOT,
  captured,
  djangoShell,
  goto,
  loadTestIds,
  newContext,
  sessionFor,
  settle,
  shoot,
  shootRegion,
} from "./guide-capture-lib";

const GRACE = ACCOUNTS.student;
const PROFESSOR = ACCOUNTS.professor;
const STUDENT_DRAFT = "sarah.kayembe@etu.unikin.ac.cd";
const PROFESSOR_DRAFT = ACCOUNTS.professorUnilu;
// Etudiante inscrite au parcours KYU (scripts/capture-guide-kyu.ts), avec son propre mot de passe.
const SEEKER = { email: "merveille.tshibola@etu-ispl.demo.cd", password: "Lufira!2026#Merveille" };
const SEEKING_PROBLEM = "Prévision des crues et protection de la prise d'eau";
const OFFICER = { email: "suivi.memoire@gcl.demo.cd", secret: "GCLDEMOSUIVIMEMOIREPROJETAAAAAAA" };
const ECONOMIST = { email: "economiste@gcl.demo.cd", secret: "GCLDEMOECONOMISTEENCHEFAAAAAAAAA" };
const SCRATCH = join(ROOT, "test-results", "guide-integration");
mkdirSync(SCRATCH, { recursive: true });

const ORG_SIGNATORY = {
  fullName: "Clarisse Mbuyi Ntumba (démonstration)",
  quality: "Directrice du centre (démonstration)",
  category: "UNIVERSITE",
  organisation: "Centre de recherche en métallurgie de Kasulo (démonstration)",
  province: "Lualaba",
  email: "direction@crm-kasulo.demo.cd",
  phone: "+243 810 000 111",
  note: "Statuts du centre et lettre de mandat de la directrice reçus par courriel ; identité confirmée par téléphone (démonstration).",
};
const MPME_DEMO = "Gérance de l'Atelier Mécanique Tshikala";
const MPME_NOTE = "Attestation GCL en cours de validité, rapprochée par le courriel du compte MPME ; mandat du gérant vérifié (démonstration).";
const CITIZEN_DEMO = "Signataire citoyen";
const REJECT_REASON = "Nom incomplet et qualité impossible à vérifier : merci de déposer une nouvelle signature avec vos nom et prénom complets (démonstration).";

const ATTACHMENT_NAME = "Plan_de_travail_Grace_Kalala_demonstration.pdf";
const ATTACHMENT_TEXT = "Bonjour Professeur, voici mon plan de travail pour la phase de cadrage (J2), avec le calendrier des essais (démonstration).";
const DATA_TEXT =
  "Pour les essais sur site, vous pouvez appeler directement le chef de chantier, M. Kasongo, sur son numéro personnel : +243 899 000 123 (démonstration).";
const REPLY_TEXT = "Merci Grace, plan bien reçu. Je l'annote et je vous le renvoie avant notre réunion de mardi (démonstration).";
const REPORT_REASON = "Numéro personnel d'un tiers transmis sans son accord : je préfère que l'Incubateur le sache (démonstration).";
const REVIEW_NOTE = "Rappel des règles de protection des données adressé à l'étudiante ; aucune autre suite (démonstration).";

function py(code: string): string {
  const out = djangoShell(code);
  const line = out.split("\n").find((l) => l.startsWith("OUT="));
  return line ? line.slice(4).trim() : "";
}

function signatureStatus(fullName: string): string {
  return py(
    `from manifeste.models import ManifestoSignature\n` +
      `s = ManifestoSignature.objects.filter(full_name=${JSON.stringify(fullName)}).exclude(status="REJECTED").first() or ManifestoSignature.objects.filter(full_name=${JSON.stringify(fullName)}).first()\n` +
      `print("OUT=" + (s.status if s else ""))`,
  );
}

/** Lien de confirmation recu par courriel : un nouveau jeton (seule son empreinte est gardee en base). */
function confirmationToken(fullName: string): string {
  return py(
    `from manifeste.models import ManifestoSignature\nfrom manifeste.services import _issue_token\n` +
      `s = ManifestoSignature.objects.get(full_name=${JSON.stringify(fullName)}, status="PENDING_EMAIL")\n` +
      `print("OUT=" + _issue_token(s))`,
  );
}

/** Carte d'une signature de /admin/manifeste (contenu de la carte, boutons compris). */
function signatureCard(page: Page, fullName: string): Locator {
  return page.locator("h2", { hasText: fullName }).first().locator("xpath=ancestor::div[contains(@class,'p-5')][1]");
}

async function tab(page: Page, label: string) {
  await page.getByRole("tablist", { name: "Statut des signatures" }).getByRole("tab", { name: new RegExp(`^${label}`) }).click().catch(async () => {
    await page.getByRole("tablist", { name: "Statut des signatures" }).getByText(label).first().click();
  });
  await settle(page);
}

// --- Manifeste : signature d'une organisation ------------------------------------------------------------------------

async function manifeste(browser: Browser) {
  console.log("\n== Manifeste : signature et confirmation ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  if (!signatureStatus(ORG_SIGNATORY.fullName)) {
    await goto(page, "/manifeste#signer");
    // L'ancre #signer deplie directement le formulaire ; sinon, le bouton l'ouvre.
    const open = page.locator("#signer").getByRole("button", { name: "Signer le Manifeste" });
    if (await open.count()) await open.click();
    await page.getByLabel("Nom et prénom").waitFor({ state: "visible" });
    await page.getByLabel("Nom et prénom").fill(ORG_SIGNATORY.fullName);
    await page.getByLabel("Qualité ou fonction").fill(ORG_SIGNATORY.quality);
    await page.getByLabel("Catégorie").selectOption(ORG_SIGNATORY.category);
    await page.getByLabel("Organisation").fill(ORG_SIGNATORY.organisation);
    await page.getByLabel("Province").selectOption({ label: ORG_SIGNATORY.province });
    await page.getByLabel("Courriel").fill(ORG_SIGNATORY.email);
    await page.getByLabel("Téléphone").fill(ORG_SIGNATORY.phone);
    await page.getByLabel("J'accepte de tenir les quatre serments du Manifeste").check();
    await page.getByLabel("J'accepte que mon nom et ma qualité soient publiés").check();
    await page.getByLabel(/J'accepte la/).check();
    await shoot(page, "in-05-manifeste-formulaire", { element: page.locator("#signer") });
    await page.getByRole("button", { name: "Envoyer ma signature" }).click();
    await page.getByTestId("form-success").waitFor({ state: "visible", timeout: 60_000 });
    await shoot(page, "in-06-manifeste-envoye", { element: page.locator("#signer") });
  }
  if (signatureStatus(ORG_SIGNATORY.fullName) === "PENDING_EMAIL") {
    const token = confirmationToken(ORG_SIGNATORY.fullName);
    await goto(page, `/manifeste/confirmation?jeton=${token}`);
    await shoot(page, "in-07-manifeste-confirmation");
    await page.getByRole("button", { name: "Confirmer ma signature" }).click();
    await page.getByText("Signature confirmée").first().waitFor({ state: "visible", timeout: 20_000 });
    await shoot(page, "in-08-manifeste-confirmee");
  }
  await context.close();
}

// --- Administration : validation et refus ----------------------------------------------------------------------------

async function admin(browser: Browser) {
  console.log("\n== Administration : signatures du Manifeste ==");
  const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
  await goto(page, "/admin/manifeste");
  await tab(page, "À valider");
  if (signatureStatus(ORG_SIGNATORY.fullName) === "CONFIRMED") {
    await shoot(page, "in-09-admin-manifeste-a-valider", { fullPage: true, maxHeight: 2000 });
    const org = signatureCard(page, ORG_SIGNATORY.fullName);
    await org.getByRole("checkbox").check();
    await org.getByLabel(/Note de vérification/).fill(ORG_SIGNATORY.note);
    await shoot(page, "in-10-admin-manifeste-organisation", { element: org });
    await org.getByRole("button", { name: "Valider et publier" }).click();
    await page.getByText("Signature validée").first().waitFor({ state: "visible", timeout: 20_000 });
    await settle(page);
  }
  if (signatureStatus(MPME_DEMO) === "CONFIRMED") {
    const mpme = signatureCard(page, MPME_DEMO);
    await shoot(page, "in-11-admin-manifeste-mpme-attestation", { element: mpme });
    await mpme.getByRole("checkbox").check();
    await mpme.getByLabel(/Note de vérification/).fill(MPME_NOTE);
    await mpme.getByRole("button", { name: "Valider et publier" }).click();
    await page.getByText("Signature validée").first().waitFor({ state: "visible", timeout: 20_000 });
    await settle(page);
  }
  if (signatureStatus(CITIZEN_DEMO) === "CONFIRMED") {
    const citizen = signatureCard(page, CITIZEN_DEMO);
    await citizen.getByRole("button", { name: "Refuser" }).click();
    await citizen.getByLabel("Motif du refus").fill(REJECT_REASON);
    await shoot(page, "in-12-admin-manifeste-refus", { element: citizen });
    await citizen.getByRole("button", { name: "Refuser" }).first().click();
    await page.getByText("Signature refusée").first().waitFor({ state: "visible", timeout: 20_000 });
  }
  await goto(page, "/admin/manifeste");
  await tab(page, "Publiées");
  await shoot(page, "in-13-admin-manifeste-publiees", { fullPage: true, maxHeight: 1800 });
  await tab(page, "Refusées");
  await shoot(page, "in-13b-admin-manifeste-refusees", { fullPage: true, maxHeight: 1400 });
  await context.close();
}

// --- Site public ---------------------------------------------------------------------------------------------------

async function publicPages(browser: Browser) {
  console.log("\n== Site public : À propos, menu, Manifeste ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/a-propos");
  const downloads = page.getByTestId("a-propos-telechargements");
  await shoot(page, "in-01-a-propos-telechargements", { element: downloads.locator("xpath=ancestor::section[1]") });
  await goto(page, "/");
  await page.getByRole("button", { name: "Participer" }).click();
  await page.getByRole("link", { name: "Signer le Manifeste" }).first().waitFor({ state: "visible" });
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(OUT_DIR, "in-02-menu-participer.png"), clip: { x: 0, y: 0, width: 1280, height: 560 } });
  captured.push("in-02-menu-participer");
  console.log("  captured: in-02-menu-participer");
  await goto(page, "/manifeste");
  await shoot(page, "in-03-manifeste-haut");
  // Element plus haut que la fenetre : le bandeau de navigation (collant) ne doit pas le recouvrir.
  await page.addStyleTag({ content: "header { position: static !important; }" });
  await shoot(page, "in-04-manifeste-serments", { element: page.getByTestId("manifeste-serments") });
  await shoot(page, "in-14-manifeste-signataires", { element: page.locator("#signataires") });
  await context.close();
}

// --- Verification des documents de reference ----------------------------------------------------------------------

async function verification(browser: Browser) {
  console.log("\n== Vérification des documents de référence ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  await goto(page, "/verification?ref=GCL-NT-2026-01");
  await shoot(page, "in-15-verification-note", { fullPage: true, maxHeight: 1500 });
  await goto(page, "/verification?ref=GCL-XX-2026-99", { allowError: true });
  await shoot(page, "in-16-verification-inconnu", { fullPage: true, maxHeight: 1100 });
  await goto(page, "/verification");
  await page.getByLabel("Numéro du document").fill("gcl-man-2026-01");
  await shoot(page, "in-17-verification-saisie", { fullPage: true, maxHeight: 1100 });
  await page.getByRole("button", { name: "Vérifier" }).click();
  await page.getByTestId("reference-result").waitFor({ state: "visible", timeout: 20_000 });
  await shoot(page, "in-18-verification-manifeste", { element: page.getByTestId("reference-result") });
  await goto(page, "/verifier");
  await page.getByLabel("Code de vérification").fill("GCL-NT-2026-01");
  await shoot(page, "in-19-verifier-numero", { fullPage: true, maxHeight: 1100 });
  await context.close();
}

// --- Documents du Programme et Economiste en chef -------------------------------------------------------------------

async function documents(browser: Browser) {
  console.log("\n== Documents du Programme, Économiste en chef ==");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.partner);
    await goto(page, "/partenaire/documents-programme");
    await shoot(page, "in-20-partenaire-documents-programme");
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.investor);
    await goto(page, "/investisseur/documents-programme");
    await shoot(page, "in-21-investisseur-documents-programme");
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, ECONOMIST.email, undefined, ECONOMIST.secret);
    await goto(page, "/economiste-en-chef");
    await shoot(page, "in-22-economiste-en-chef");
    await context.close();
  }
}

// --- Ressources ----------------------------------------------------------------------------------------------------

async function ressources(browser: Browser) {
  console.log("\n== Ressources : médiathèque ==");
  const context = await newContext(browser);
  const page = await context.newPage();
  // Capture a partir du cadre de recherche (le haut de la page est decrit au chapitre du site public).
  const fromSearch = async (name: string) => {
    await settle(page);
    const panel = page.getByText("Rechercher un document", { exact: true }).first();
    await panel.evaluate((el) => {
      const top = el.getBoundingClientRect().top + window.scrollY - 110;
      window.scrollTo(0, top);
    });
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(OUT_DIR, `${name}.png`) });
    captured.push(name);
    console.log("  captured:", name);
  };
  await goto(page, "/ressources");
  await fromSearch("in-24-ressources-mediatheque");
  const filters = page.getByRole("group", { name: "Filtrer par rubrique" });
  await filters.getByRole("button", { name: /Étudiants et chercheurs/ }).first().click();
  await fromSearch("in-25-ressources-filtre");
  await goto(page, "/ressources");
  await page.getByPlaceholder("Titre, référence ou mot du résumé").fill("manifeste");
  await fromSearch("in-26-ressources-recherche");
  await shoot(page, "in-27-ressources-fiche", { element: page.locator("main article").first() });
  await context.close();
}

// --- Messagerie ----------------------------------------------------------------------------------------------------

function conversationState(): { hasAttachment: boolean; hasData: boolean; hasReply: boolean; reported: string; reviewed: boolean } {
  const out = py(
    `import json\nfrom messagerie.models import Message, MessageReport\nfrom core.crypto import decrypt_text\n` +
      `msgs = list(Message.objects.filter(conversation__candidate__email=${JSON.stringify(GRACE)}, conversation__professor__email=${JSON.stringify(PROFESSOR)}))\n` +
      `bodies = [decrypt_text(m.body_encrypted) for m in msgs]\n` +
      `rep = MessageReport.objects.filter(message__conversation__candidate__email=${JSON.stringify(GRACE)}).first()\n` +
      `print("OUT=" + json.dumps({"hasAttachment": any(m.attachment_id for m in msgs), "hasData": any(${JSON.stringify(DATA_TEXT)} in b for b in bodies), ` +
      `"hasReply": any(${JSON.stringify(REPLY_TEXT)} in b for b in bodies), "reported": rep.category if rep else "", "reviewed": bool(rep and rep.status == "REVIEWED")}))`,
  );
  return JSON.parse(out);
}

async function attachmentPdf(): Promise<string> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const p = pdf.addPage([595, 842]);
  p.drawText("Plan de travail : phase de cadrage (J2)", { x: 60, y: 770, size: 16, font: bold });
  const lines = [
    "Mémoire-projet d'entreprise : Grace Kalala (démonstration)",
    "Encadreur : Prof. Albert Mbaya",
    "",
    "1. Revue de littérature et visite du site",
    "2. Grille TCO préparée dès le cadrage",
    "3. Calendrier des essais et des livrables",
    "",
    "Document fictif produit pour le guide utilisateur GCL.",
  ];
  lines.forEach((l, i) => p.drawText(l, { x: 60, y: 730 - i * 20, size: 11, font }));
  const path = join(SCRATCH, ATTACHMENT_NAME);
  writeFileSync(path, await pdf.save());
  return path;
}

async function openThread(page: Page, base: string, name: RegExp) {
  await goto(page, `${base}/messages`);
  await page.getByTestId("conversation-list").getByRole("link", { name }).first().click();
  await page.waitForURL(new RegExp(`${base}/messages/[0-9a-f-]{36}$`));
  await settle(page);
  await page.waitForTimeout(1500);
}

const threadLog = (page: Page) => page.getByRole("log", { name: "Messages de la conversation" });

async function sendMessage(page: Page, text: string, file?: string, shotName?: string) {
  if (file) {
    await page.locator('input[type="file"]').first().setInputFiles(file);
    await page.getByText(ATTACHMENT_NAME).first().waitFor({ state: "visible", timeout: 20_000 });
  }
  await page.getByLabel("Votre message").fill(text);
  if (shotName) await shoot(page, shotName, { element: page.locator("form").filter({ has: page.getByLabel("Votre message") }).first() });
  await page.getByRole("button", { name: "Envoyer le message" }).click();
  await threadLog(page).getByText(text.slice(0, 40)).first().waitFor({ state: "visible", timeout: 20_000 });
  await page.waitForTimeout(1200);
}

async function messagerie(browser: Browser) {
  console.log("\n== Messagerie d'encadrement ==");
  let state = conversationState();
  const grace = await sessionFor(browser, GRACE);
  {
    const page = grace.page;
    await goto(page, "/etudiant");
    if (!state.hasAttachment) {
      // Badge du menu : le dernier message du professeur (seed) n'est pas encore lu.
      await shoot(page, "in-30-etudiant-badge", { element: page.locator("aside").first() });
    }
    await goto(page, "/etudiant/messages");
    await shoot(page, "in-31-etudiant-messages-liste");
    await openThread(page, "/etudiant", /Prof\. Albert Mbaya/);
    if (!state.hasAttachment) await shoot(page, "in-32-etudiant-fil");
    if (!state.hasAttachment) await sendMessage(page, ATTACHMENT_TEXT, await attachmentPdf(), "in-33-etudiant-piece-jointe");
    if (!state.hasData) await sendMessage(page, DATA_TEXT);
  }
  state = conversationState();
  const prof = await sessionFor(browser, PROFESSOR);
  {
    const page = prof.page;
    await goto(page, "/professeur");
    await openThread(page, "/professeur", /Grace Kalala/);
    if (!state.hasReply) {
      await shoot(page, "in-34-professeur-fil");
      await sendMessage(page, REPLY_TEXT);
    }
    if (!state.reported) {
      const target = threadLog(page).locator("li, div").filter({ hasText: DATA_TEXT.slice(0, 50) }).last();
      await target.hover().catch(() => {});
      await page.getByRole("button", { name: /Signaler ce message de Grace Kalala/ }).last().click({ force: true });
      await page.locator("#report-category").selectOption("DATA");
      await page.locator("#report-reason").fill(REPORT_REASON);
      const dialog = page.getByRole("dialog");
      await shoot(page, "in-37-signaler-message", { element: dialog.locator("> div").first() });
      await page.getByRole("button", { name: "Envoyer le signalement" }).click();
      await dialog.getByText(/Code de suivi|code de suivi/).first().waitFor({ state: "visible", timeout: 20_000 });
      await shoot(page, "in-38-signalement-envoye", { element: dialog.locator("> div").first() });
      await dialog.getByRole("button", { name: "Fermer" }).last().click();
    }
    await prof.context.close();
  }
  {
    // Accuse de lecture : l'etudiante voit « Lu » sous ses messages et la reponse du professeur.
    const page = grace.page;
    await openThread(page, "/etudiant", /Prof\. Albert Mbaya/);
    // Bas du fil : derniers messages, accuse « Lu » et reponse du professeur.
    await threadLog(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await page.waitForTimeout(800);
    await shoot(page, "in-35-etudiant-lu");
    await grace.context.close();
  }
  // Espace chercheur : un chercheur dont un professeur referent a accepte l'encadrement, sinon l'ecran vide.
  const researcher =
    py(
      `from messagerie.models import Conversation\n` +
        `c = Conversation.objects.filter(candidate__roles__role="RESEARCHER").select_related("candidate").first()\n` +
        `print("OUT=" + (c.candidate.email if c else ""))`,
    ) || ACCOUNTS.researcher;
  {
    // Chercheuse inscrite au parcours 8 (scripts/capture-guide-scenarios.ts) : son propre mot de passe.
    const password = researcher === "sylvie.mujinga@recherche.demo.cd" ? "Mujinga!2026#Recherche" : undefined;
    const { context, page } = await sessionFor(browser, researcher, password);
    await goto(page, "/chercheur/messages");
    await shoot(page, "in-36-chercheur-messages");
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, OFFICER.email, undefined, OFFICER.secret);
    await goto(page, "/suivi-memoire/messages-signales");
    await shoot(page, "in-39-suivi-messages-signales");
    await page.getByRole("button", { name: "Lire" }).first().click();
    await page.getByText("Message signalé").first().waitFor({ state: "visible", timeout: 20_000 });
    const card = page.locator("main li").first();
    if (!conversationState().reviewed) {
      await card.getByRole("textbox").fill(REVIEW_NOTE);
      await shoot(page, "in-40-suivi-message-lu", { element: card });
      await card.getByRole("button", { name: "Marquer comme examiné" }).click();
      await page.getByText("Signalement marqué comme examiné").first().waitFor({ state: "visible", timeout: 20_000 });
    }
    await context.close();
  }
}

// --- Matching ------------------------------------------------------------------------------------------------------

async function domainFields(browser: Browser, email: string, base: string, principal: string, secondary: string, name: string) {
  const { context, page } = await sessionFor(browser, email);
  await goto(page, `${base}/fiche-enregistrement`);
  // La fiche s'ouvre en modale a etapes : on avance (« Suivant ») jusqu'a l'etape qui porte le domaine principal.
  for (let i = 0; i < 20 && !(await page.locator("legend", { hasText: principal }).first().isVisible()); i++) {
    await page.getByRole("dialog").getByRole("button", { name: "Suivant" }).click();
    await page.waitForTimeout(500);
  }
  // Libelles suivis de la marque « * » des champs obligatoires : recherche par la legende du groupe de choix.
  const from = page.locator("legend", { hasText: principal }).first();
  const to = page.locator("legend", { hasText: secondary }).first().locator("xpath=ancestor::fieldset[1]");
  await shootRegion(page, name, from, to, 16);
  await context.close();
}

async function matching(browser: Browser) {
  console.log("\n== Matching et domaines de compétence ==");
  await domainFields(browser, STUDENT_DRAFT, "/etudiant", "Domaine de compétence principal", "Autres domaines de compétence (facultatif)", "in-41-fiche-domaines-etudiant");
  await domainFields(browser, PROFESSOR_DRAFT, "/professeur", "Domaine principal", "Autres domaines d'expertise (facultatif)", "in-42-fiche-domaines-encadreur");
  {
    const { context, page } = await sessionFor(browser, GRACE);
    await goto(page, "/etudiant");
    await shoot(page, "in-43-etudiant-suggestions", { element: page.getByTestId("matching-panel") });
    await goto(page, "/etudiant/problematiques");
    await shoot(page, "in-44-etudiant-recommande", { element: page.getByTestId("recommended-problems") });
    await context.close();
  }
  // Une candidate qui cherche un encadreur : Merveille Tshibola (parcours KYU, domaine Energie, sans professeur referent)
  // propose son memoire sur la problematique de Virunga Energie et garde sa candidature en brouillon, sans encadreur.
  const problemId = py(
    `from problems.models import Problem\nfrom applications.models import Application\n` +
      `p = Problem.objects.filter(title__startswith=${JSON.stringify(SEEKING_PROBLEM)}).first()\n` +
      `has = Application.objects.filter(user__email=${JSON.stringify(SEEKER.email)}, problem=p).exists() if p else True\n` +
      `print("OUT=" + ("" if has else str(p.id)))`,
  );
  if (problemId) {
    // Double authentification activee pendant le parcours KYU : secret lu en base, comme scripts/capture-guide-kyu.ts.
    const secret = py(
      `from accounts.models import User\nfrom core.crypto import decrypt_text\nu = User.objects.get(email=${JSON.stringify(SEEKER.email)})\n` +
        `print("OUT=" + (decrypt_text(u.mfa_secret_encrypted) if u.mfa_secret_encrypted else ""))`,
    );
    const { context, page } = await sessionFor(browser, SEEKER.email, SEEKER.password, secret || undefined);
    await goto(page, `/etudiant/problematiques/${problemId}`);
    await page.getByRole("link", { name: "Proposer mon mémoire sur cette problématique" }).click();
    await page.getByTestId("problem-summary").waitFor({ timeout: 20_000 });
    await page.getByRole("button", { name: "Créer ma candidature" }).click();
    await page.waitForURL(/\/etudiant\/candidatures\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await context.close();
  }
  {
    const { context, page } = await sessionFor(browser, PROFESSOR);
    await goto(page, "/professeur");
    const panel = page.getByTestId("professor-matching-panel");
    await shoot(page, "in-45-professeur-suggestions", { element: panel });
    const button = panel.getByRole("button", { name: "Signaler ma disponibilité" }).first();
    if (await button.count()) {
      await button.click();
      await panel.getByRole("button", { name: "Disponibilité signalée" }).first().waitFor({ state: "visible", timeout: 20_000 });
      await settle(page);
      await shoot(page, "in-46-professeur-disponibilite", { element: panel });
    } else {
      console.warn("  aucun candidat suggéré sans disponibilité signalée : in-46 conservée");
    }
    await goto(page, "/professeur/problematiques");
    await shoot(page, "in-47-professeur-recommande", { fullPage: true, maxHeight: 1500 });
    await context.close();
  }
}

const GROUPS: Record<string, (browser: Browser) => Promise<void>> = {
  manifeste,
  admin,
  public: publicPages,
  verification,
  documents,
  ressources,
  messagerie,
  matching,
};

async function main() {
  const wanted = process.argv.slice(2);
  const names = wanted.length ? wanted : Object.keys(GROUPS);
  loadTestIds();
  const browser = await chromium.launch();
  try {
    for (const name of names) {
      const run = GROUPS[name];
      if (!run) throw new Error(`Groupe inconnu : ${name}`);
      await run(browser);
    }
  } finally {
    await browser.close();
  }
  console.log(`\nTerminé : ${captured.length} captures dans`, OUT_DIR);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
