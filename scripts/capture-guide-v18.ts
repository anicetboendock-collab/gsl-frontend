/**
 * Captures du guide utilisateur pour les fonctions du dossier des contenus v1.8 (commit 8ed91a5) :
 * bandeau cookies, formulaires publics et leur suivi par l'administration, agenda des evenements,
 * « Mes documents » et verification publique des documents officiels, messages de bienvenue,
 * outils des calculateurs TCO (mention « Outil indicatif », duplication, comparaison, partage),
 * verrou anonyme, espace du detenteur de technologie et parcours 12 (un detenteur, de
 * l'inscription au rapport d'appariement).
 *
 *   E2E_BASE_URL=http://localhost:3000 npx tsx scripts/capture-guide-v18.ts
 *
 * Re-executable sans doublon : chaque ecriture (message de contact, demande, abonnement,
 * evenement, compte et fiche du parcours 12) verifie d'abord en base si elle existe deja. Une
 * ecriture deja faite n'est pas rejouee ; seule sa capture « pendant la saisie » est conservee.
 * Donnees creees : fictives, contenu realiste, signalees « (démonstration) ».
 */
import { chromium, type Browser, type Page } from "@playwright/test";
import { join } from "node:path";
import {
  ACCOUNTS,
  ADMIN,
  BASE_URL,
  OUT_DIR,
  captured,
  djangoShell,
  goto,
  installTestDataFilter,
  loadTestIds,
  newContext,
  sessionFor,
  settle,
  shoot,
} from "./guide-capture-lib";

const DEMO_HOLDER = "detenteur@technologie.demo.cd";

const DATA = {
  contact: {
    fullName: "Patience Ilunga",
    organization: "Chaudronnerie Ilunga SARL (démonstration)",
    function: "Gérante",
    email: "p.ilunga@chaudronnerie-ilunga.demo.cd",
    phone: "+243 997 000 518",
    message:
      "Notre atelier de Likasi fabrique des goulottes et des cuves en acier pour les concentrateurs. Nous souhaitons " +
      "suivre le Parcours PME et savoir quels documents préparer pour le diagnostic IVP-PME.",
  },
  pack: { fullName: "Jean-Marie Kabeya", company: "Lualaba Copper Processing SA (démonstration)", email: "achats@lualaba-copper.demo.cd" },
  newsletter: "abonne.agenda@lecteur.demo.cd",
  invitation: {
    fullName: "Clarisse Mbuyi",
    institution: "Fédération des entreprises du Lualaba (démonstration)",
    function: "Chargée des achats locaux",
    email: "c.mbuyi@fec-lualaba.demo.cd",
    motive: "Présenter aux PME du Lualaba les besoins d'achat des entreprises minières de la province.",
  },
  events: [
    {
      name: "Lancement officiel de Génération Contenu Local",
      type: "LANCEMENT",
      start: "2026-11-20T09:00",
      end: "2026-11-20T13:00",
      city: "Kinshasa",
      location: "Kinshasa (lieu communiqué aux invités)",
      audiences: ["Étudiants", "PME", "Entreprises"],
      audienceLabel: "Sur invitation",
      description:
        "Présentation du Programme, des 12 guichets sectoriels et du Guichet international aux entreprises donneuses d'ordre, " +
        "aux universités et aux PME. Événement de démonstration.",
      programme: "09:00 Accueil\n09:30 Présentation du Programme\n10:30 Table ronde : la loi sur la sous-traitance et vos achats\n12:00 Échanges",
    },
    {
      name: "Campus Tour : étape de Lubumbashi",
      type: "CAMPUS_TOUR",
      start: "2026-12-03T10:00",
      end: "2026-12-03T16:00",
      city: "Lubumbashi",
      location: "Université de Lubumbashi, auditoire central",
      audiences: ["Étudiants"],
      audienceLabel: "Étudiants en année terminale et chercheurs",
      description:
        "Présentation des problématiques industrielles publiées, ateliers de rédaction d'un mémoire-projet et rencontre avec " +
        "les encadreurs. Événement de démonstration.",
      programme: "10:00 Présentation du Parcours Mémoire-Projet\n11:30 Ateliers par guichet\n14:00 Rencontres avec les encadreurs",
    },
    {
      name: "Journée fournisseurs du Lualaba",
      type: "JOURNEE_FOURNISSEURS",
      start: "2027-01-21T08:30",
      end: "2027-01-21T17:00",
      city: "Kolwezi",
      location: "Kolwezi (lieu communiqué aux inscrits)",
      audiences: ["PME", "Entreprises"],
      audienceLabel: "PME sous-traitantes et acheteurs des entreprises minières",
      description:
        "Rencontres entre acheteurs des concessions et PME congolaises : besoins d'achat, référencement et Parcours PME. " +
        "Événement de démonstration.",
      programme: "08:30 Accueil\n09:00 Besoins d'achat des concessions\n11:00 Rendez-vous d'affaires\n15:00 Parcours PME et diagnostic IVP-PME",
    },
  ],
  holder: {
    email: "r.salinas@quimica-verde.demo.cd",
    password: "Salinas!2026#Andes",
    fullName: "Rosa Salinas",
    phone: "+56 9 8765 4321",
    organization: "Química Verde Andina SpA (démonstration)",
    country: "Chili",
    technology: {
      title: "Collecteurs de flottation biosourcés pour minerais de cuivre-cobalt",
      description:
        "Famille de collecteurs de flottation formulés à partir d'huiles végétales modifiées, en remplacement des xanthates " +
        "importés. Fabrication possible sur place à partir d'huile de palme raffinée, avec un atelier de saponification.",
      trl: "8",
      maturityEvidence: "Essais en usine pilote sur deux concentrateurs de cuivre chiliens (2024-2026), rendement de récupération équivalent.",
      applications: "Flottation des minerais oxydés et sulfurés de cuivre et de cobalt ; réduction des réactifs dangereux.",
      references: "Deux concentrateurs de cuivre au Chili (essais pilotes), références de démonstration.",
      licence: "Licence non exclusive pour la RDC, redevance par tonne de collecteur produite localement.",
    },
    rationale:
      "Les collecteurs biosourcés peuvent être fabriqués localement et répondent au verrou du réactif de flottation du concentrateur de Kolwezi.",
    report:
      "Votre technologie correspond à un verrou publié dans le guichet Chaîne de valeur minière : la formulation locale d'un réactif " +
      "de flottation. Le Programme vous propose une présentation à l'entreprise porteuse, sous accord de confidentialité.",
  },
};

function py<T>(code: string): T {
  const out = djangoShell(`import json\n${code}\nprint("JSON=" + json.dumps(result, default=str))`);
  const line = out.split("\n").find((l) => l.startsWith("JSON="));
  if (!line) throw new Error(`Sortie inattendue :\n${out}`);
  return JSON.parse(line.slice(5)) as T;
}

const q = {
  contact: () => py<boolean>(`from contact.models import ContactMessage\nresult = ContactMessage.objects.filter(email=${JSON.stringify(DATA.contact.email)}).exists()`),
  pack: () => py<boolean>(`from contact.models import FormSubmission\nresult = FormSubmission.objects.filter(email=${JSON.stringify(DATA.pack.email)}).exists()`),
  newsletter: () => py<boolean>(`from contact.models import NewsletterSubscription\nresult = NewsletterSubscription.objects.filter(email=${JSON.stringify(DATA.newsletter)}).exists()`),
  invitation: () =>
    py<boolean>(`from contact.models import EventInvitationRequest\nresult = EventInvitationRequest.objects.filter(email=${JSON.stringify(DATA.invitation.email)}).exists()`),
  event: (name: string) => py<string | null>(`from projects.models import Event\ne = Event.objects.filter(name=${JSON.stringify(name)}).first()\nresult = str(e.id) if e else None`),
  official: () =>
    py<Record<string, string>>(
      `from documents.models import OfficialDocument\nresult = {d.kind + ("_REVOKED" if hasattr(d, "revocation") else ""): d.verification_code for d in OfficialDocument.objects.filter(holder__email__in=["${ACCOUNTS.sme}", "${ACCOUNTS.researcher}"])}`,
    ),
  holder: () =>
    py<{ user: boolean; nda: boolean; tech: string | null; status: string | null; match: boolean; published: boolean }>(
      `from accounts.models import User\nfrom technologies.models import NdaAcceptance, Technology\n` +
        `u = User.objects.filter(email=${JSON.stringify(DATA.holder.email)}).first()\n` +
        `t = Technology.objects.filter(owner=u).first() if u else None\n` +
        `result = {"user": bool(u), "nda": bool(u) and NdaAcceptance.objects.filter(user=u).exists(), "tech": str(t.id) if t else None, ` +
        `"status": t.status if t else None, "match": bool(t) and t.matches.exists(), "published": bool(t) and t.match_published_at is not None}`,
    ),
  demoTechnology: () =>
    py<string | null>(`from technologies.models import Technology\nt = Technology.objects.filter(owner__email="${DEMO_HOLDER}").first()\nresult = str(t.id) if t else None`),
};

function header(title: string) {
  console.log(`\n== ${title} ==`);
}

/** Les formulaires publics s'ouvrent en modale : la case de consentement se cherche dans le dialogue. */
async function consent(page: Page) {
  await page.getByRole("dialog").getByRole("checkbox", { name: /J'accepte/ }).first().check();
}

/** Bouton « Suivant » du dialogue ouvert (formulaires à étapes). */
async function nextStep(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: "Suivant" }).click();
}

// --- Visiteur : bandeau cookies, verification, formulaires ---------------------------------------

async function publicVisitor(browser: Browser) {
  header("Bandeau cookies (premiere visite, sans choix enregistre)");
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: "fr-FR", reducedMotion: "reduce" });
    await installTestDataFilter(context);
    const page = await context.newPage();
    await page.goto(`${BASE_URL}/`, { waitUntil: "load" });
    await page.getByTestId("cookie-banner").waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(OUT_DIR, "89-bandeau-cookies.png") });
    captured.push("89-bandeau-cookies");
    console.log("  captured: 89-bandeau-cookies");
    await context.close();
  }

  const context = await newContext(browser);
  const page = await context.newPage();

  header("Verification publique des documents officiels");
  const codes = q.official();
  await goto(page, "/verifier");
  await shoot(page, "90-verifier");
  const valid = codes.ATTESTATION_GCL;
  const revoked = codes.CERTIFICAT_BOOTCAMP_REVOKED;
  if (valid) {
    await goto(page, `/verifier/${encodeURIComponent(valid)}`);
    await shoot(page, "104-verifier-valide");
  }
  if (revoked) {
    await goto(page, `/verifier/${encodeURIComponent(revoked)}`);
    await shoot(page, "105-verifier-revoque");
  }

  header("Formulaire de contact");
  await goto(page, "/contact?objet=pme");
  const c = DATA.contact;
  await page.fill("#contact-fullName", c.fullName);
  await page.fill("#contact-organization", c.organization);
  await page.fill("#contact-function", c.function);
  await page.fill("#contact-email", c.email);
  await page.fill("#contact-phone", c.phone);
  await nextStep(page);
  await page.fill("#contact-message", c.message);
  await shoot(page, "87-contact-formulaire", { element: page.getByRole("dialog") });
  await nextStep(page);
  await consent(page);
  if (!q.contact()) {
    await page.getByRole("dialog").getByRole("button", { name: "Envoyer mon message" }).click();
    await page.getByTestId("form-success").waitFor({ timeout: 90_000 });
    await shoot(page, "92-contact-envoye", { element: page.getByTestId("form-success") });
  }

  header("Pack Maturite 2027");
  await goto(page, "/formulaires/pack-maturite");
  await page.fill("#pack-maturite-fullName", DATA.pack.fullName);
  await page.fill("#pack-maturite-company", DATA.pack.company);
  await page.fill("#pack-maturite-email", DATA.pack.email);
  await consent(page);
  await shoot(page, "93-formulaire-pack-maturite", { element: page.getByRole("dialog") });
  if (!q.pack()) {
    await page.getByRole("dialog").getByRole("button", { name: "Recevoir le Pack Maturité 2027" }).click();
    await page.getByTestId("form-success").waitFor({ timeout: 90_000 });
  }

  header("Lettre d'information (agenda)");
  await goto(page, "/formulaires/newsletter?liste=agenda");
  await page.fill("#newsletter-email", DATA.newsletter);
  await consent(page);
  if (!q.newsletter()) {
    await page.getByRole("dialog").getByRole("button", { name: "M'inscrire" }).click();
    await page.getByTestId("form-success").waitFor({ timeout: 90_000 });
    await shoot(page, "94-newsletter-verifiez", { element: page.getByRole("dialog") });
  }
  await context.close();
}

// --- Administration : agenda, suivi des formulaires, documents, technologies -------------------

async function adminSide(browser: Browser) {
  header("Administration : agenda des evenements");
  const { context, page } = await sessionFor(browser, ADMIN.email, ADMIN.password);
  for (const [i, ev] of DATA.events.entries()) {
    if (q.event(ev.name)) continue;
    await goto(page, "/admin/evenements");
    await page.getByRole("button", { name: "Nouvel événement" }).click();
    await page.fill("#ev-name", ev.name);
    await page.selectOption("#ev-type", ev.type);
    await page.selectOption("#ev-status", "PLANNED");
    await page.fill("#ev-start", ev.start);
    await page.fill("#ev-end", ev.end);
    await page.fill("#ev-city", ev.city);
    await page.fill("#ev-location", ev.location);
    // Dossier v7.5 : le public « PME » est libelle « MPME ».
    for (const a of ev.audiences) await page.getByRole("checkbox", { name: a === "PME" ? "MPME" : a, exact: true }).check();
    await page.fill("#ev-audience-label", ev.audienceLabel);
    await page.fill("#ev-description", ev.description);
    await page.fill("#ev-programme", ev.programme);
    await page.getByRole("checkbox", { name: /Publier dans l'agenda public/ }).check();
    if (i === 0) await shoot(page, "101-admin-evenement-nouveau", { fullPage: true, maxHeight: 2000 });
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await page.waitForTimeout(2500);
  }
  await goto(page, "/admin/evenements");
  await shoot(page, "101b-admin-evenements", { fullPage: true, maxHeight: 1400 });
  await context.close();

  // Demande d'invitation depuis l'agenda public (visiteur), une fois l'evenement publie.
  const launchId = q.event(DATA.events[0]!.name);
  {
    const visitor = await newContext(browser);
    const p = await visitor.newPage();
    await goto(p, "/agenda");
    await shoot(p, "85-agenda", { fullPage: true, maxHeight: 1600 });
    if (launchId) {
      await goto(p, `/agenda/${launchId}`);
      await shoot(p, "85b-agenda-evenement", { fullPage: true, maxHeight: 1400 });
      await goto(p, `/formulaires/demande-invitation?evenement=${launchId}`);
      const inv = DATA.invitation;
      await p.fill("#invitation-fullName", inv.fullName);
      await p.fill("#invitation-institution", inv.institution);
      await p.fill("#invitation-function", inv.function);
      await p.fill("#invitation-email", inv.email);
      await p.fill("#invitation-motive", inv.motive);
      await consent(p);
      await shoot(p, "95-demande-invitation", { element: p.getByRole("dialog") });
      if (!q.invitation()) {
        await p.getByRole("dialog").getByRole("button", { name: "Demander une invitation" }).click();
        await p.getByTestId("form-success").waitFor({ timeout: 90_000 });
      }
    }
    await visitor.close();
  }

  header("Administration : suivi des formulaires publics");
  const admin = await sessionFor(browser, ADMIN.email, ADMIN.password);
  const a = admin.page;
  await goto(a, "/admin/messages");
  const item = a.getByTestId("messages-list").getByRole("button", { name: new RegExp(DATA.contact.fullName) }).first();
  if (await item.count()) {
    await item.click();
    await a.getByTestId("message-detail").waitFor({ timeout: 15_000 });
  }
  await shoot(a, "96-admin-messages", { fullPage: true, maxHeight: 1500 });
  await goto(a, "/admin/formulaires");
  await shoot(a, "97-admin-formulaires", { fullPage: true, maxHeight: 1400 });
  await goto(a, "/admin/formulaires/pack-maturite");
  await shoot(a, "97b-admin-pack-maturite");
  await goto(a, "/admin/abonnements");
  await shoot(a, "98-admin-abonnements");
  await goto(a, launchId ? `/admin/invitations?evenement=${launchId}` : "/admin/invitations");
  await shoot(a, "99-admin-invitations", { fullPage: true, maxHeight: 1300 });
  await goto(a, "/admin/routage");
  await shoot(a, "100-admin-routage", { fullPage: true, maxHeight: 1700 });

  header("Administration : documents");
  await goto(a, "/admin/documents-deposes");
  await shoot(a, "106-admin-documents-deposes", { fullPage: true, maxHeight: 1400 });
  await goto(a, "/admin/documents-officiels");
  await shoot(a, "107-admin-documents-officiels", { fullPage: true, maxHeight: 1600 });
  await goto(a, "/admin/bibliotheque");
  await shoot(a, "108-admin-bibliotheque", { fullPage: true, maxHeight: 1600 });

  header("Administration : technologies");
  await goto(a, "/admin/technologies");
  await shoot(a, "116-admin-technologies");
  await goto(a, "/admin/accords-confidentialite");
  await shoot(a, "116b-admin-accord-confidentialite", { fullPage: true, maxHeight: 1400 });
  await admin.context.close();
}

// --- Espaces : bienvenue, mes documents, TCO, verrou anonyme, detenteur de demonstration -------

async function spaces(browser: Browser) {
  header("PME : bienvenue, mes documents, outils TCO");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.sme);
    await goto(page, "/tableau-de-bord/pme");
    const replay = page.getByTestId("welcome-replay");
    if (await replay.count()) {
      await replay.click();
      await page.waitForTimeout(800);
    }
    const welcome = page.getByTestId("welcome-first");
    if (await welcome.count()) await shoot(page, "109-pme-bienvenue", { element: welcome });
    await goto(page, "/tableau-de-bord/pme/documents");
    await shoot(page, "102-pme-mes-documents", { fullPage: true, maxHeight: 2000 });
    await goto(page, "/tableau-de-bord/pme/tco");
    await shoot(page, "113a-pme-tco-liste");
    const dossier = await page.locator('a[href^="/tableau-de-bord/pme/tco/"]').first().getAttribute("href");
    if (dossier) {
      await goto(page, dossier);
      await shoot(page, "110-tco-outil-indicatif");
      const duplicate = page.getByRole("button", { name: "Dupliquer" }).first();
      if (await duplicate.count()) {
        await duplicate.click();
        await page.waitForTimeout(600);
        await shoot(page, "111-tco-dupliquer", { element: page.getByRole("dialog") });
        await page.getByRole("dialog").getByRole("button", { name: "Annuler" }).click();
      }
      const compare = page.getByRole("tab", { name: "Comparer deux versions" });
      if (await compare.count()) {
        await compare.click();
        await page.getByTestId("tco-compare").waitFor({ timeout: 15_000 }).catch(() => {});
        await shoot(page, "112-tco-comparer", { fullPage: true, maxHeight: 1600 });
      }
      const share = page.getByRole("tab", { name: /^Partage/ });
      if (await share.count()) {
        await share.click();
        await page.getByTestId("tco-share").waitFor({ timeout: 15_000 }).catch(() => {});
        await shoot(page, "113-pme-tco-partage", { fullPage: true, maxHeight: 1400 });
      }
    }
    await context.close();
  }

  header("Chercheur : mes documents");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.researcher);
    await goto(page, "/chercheur/documents");
    await shoot(page, "103-chercheur-mes-documents", { fullPage: true, maxHeight: 2000 });
    await context.close();
  }

  header("Donneur d'ordre : argumentaires partages");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.principal);
    await goto(page, "/tableau-de-bord/donneur-ordre/tco");
    await shoot(page, "114-do-tco-partages", { fullPage: true, maxHeight: 1500 });
    // Comparaison de deux versions : dossier du parcours 8 (plusieurs versions enregistrees).
    const s9 = page.locator('a[href^="/tableau-de-bord/donneur-ordre/tco/"]', { hasText: "Pompe de process 250 kW" }).first();
    const s9Href = (await s9.count()) ? await s9.getAttribute("href") : null;
    if (s9Href) {
      await goto(page, s9Href);
      const compare = page.getByRole("tab", { name: "Comparer deux versions" });
      if (await compare.count()) {
        await compare.click();
        await page.getByTestId("tco-compare").waitFor({ timeout: 15_000 }).catch(() => {});
        await page.waitForTimeout(1500);
        await shoot(page, "112-tco-comparer", { fullPage: true, maxHeight: 1700 });
      }
    }
    await context.close();
  }

  header("Entreprise : verrou anonyme");
  {
    const { context, page } = await sessionFor(browser, ACCOUNTS.company);
    await goto(page, "/entreprise/problematiques/nouvelle");
    // Modale à étapes : on remplit l'étape « Le besoin » (valeurs minimales, jamais envoyées) pour atteindre la case d'anonymat.
    await page.locator("#guichetId").selectOption({ index: 1 });
    await page.fill("#title", "Capture du verrou anonyme");
    await page.fill("#description", "Description de démonstration pour la capture d'écran.");
    await page.fill("#challenge", "Défi de démonstration pour la capture d'écran.");
    await page.getByRole("button", { name: "Suivant" }).click();
    await page.getByRole("button", { name: "Suivant" }).click();
    const box = page.locator("#isAnonymous");
    if (await box.count()) {
      await box.check();
      const block = box.locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");
      await shoot(page, "117-entreprise-verrou-anonyme", { element: block });
    }
    await goto(page, "/entreprise");
    await shoot(page, "118-entreprise-tableau-de-bord", { fullPage: true, maxHeight: 1600 });
    await goto(page, "/entreprise/problematiques");
    await shoot(page, "118b-entreprise-problematiques", { fullPage: true, maxHeight: 1600 });
    await context.close();
  }

  header("Detenteur de demonstration");
  {
    const { context, page } = await sessionFor(browser, DEMO_HOLDER);
    await goto(page, "/detenteur");
    await shoot(page, "115-detenteur-vue-ensemble", { fullPage: true, maxHeight: 1600 });
    const tech = q.demoTechnology();
    if (tech) {
      await goto(page, `/detenteur/technologie/${tech}`);
      await shoot(page, "115b-detenteur-fiche", { fullPage: true, maxHeight: 1800 });
      await goto(page, `/detenteur/technologie/${tech}/rapport`);
      await shoot(page, "115c-detenteur-rapport", { fullPage: true, maxHeight: 1800 });
    }
    await goto(page, "/detenteur/verrous");
    await shoot(page, "115d-detenteur-verrous", { fullPage: true, maxHeight: 1500 });
    await context.close();
  }
}

// --- Parcours 12 : un detenteur de technologie, de l'inscription au rapport d'appariement -------

async function holderJourney(browser: Browser) {
  header("Parcours 12 : un détenteur de technologie");
  const h = DATA.holder;
  let state = q.holder();
  if (!state.user) {
    const context = await newContext(browser);
    const page = await context.newPage();
    await goto(page, "/inscription?profil=detenteur");
    await page.fill("#fullName", h.fullName);
    await page.fill("#email", h.email);
    await page.fill("#phone", h.phone);
    await page.fill("#organization", h.organization);
    await page.selectOption("#holderType", "INDUSTRIAL_COMPANY");
    await page.fill("#country", h.country);
    await page.fill("#password", h.password);
    await page.check("#acceptTerms");
    await page.check("#acceptPolicies"); // Dossier v7.5 : politiques anticorruption et tolerance zero.
    await shoot(page, "s13-01-inscription", { fullPage: true, maxHeight: 1500 });
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await page.getByText("Vérifiez votre boîte mail").waitFor({ timeout: 90_000 });
    await context.close();
    state = q.holder();
  }
  const holder = await sessionFor(browser, h.email, h.password);
  const p = holder.page;
  if (!state.nda) {
    await goto(p, "/detenteur");
    const welcome = p.getByTestId("welcome-first");
    if (await welcome.count()) await shoot(p, "s13-02-bienvenue", { element: welcome });
    await goto(p, "/detenteur/technologie");
    await p.getByTestId("nda-required").waitFor({ timeout: 15_000 });
    await shoot(p, "s13-03-accord-requis");
    await p.getByRole("button", { name: "Lire et signer l'accord" }).click();
    await p.getByTestId("nda-text").waitFor({ timeout: 15_000 });
    await p.fill("#signatureName", h.fullName);
    await p.check("#ndaAccept");
    await shoot(p, "s13-04-accord-signature", { fullPage: true, maxHeight: 2200 });
    await p.getByRole("button", { name: "Signer l'accord" }).click();
    await p.getByTestId("nda-accepted").waitFor({ timeout: 15_000 });
    await shoot(p, "s13-05-accord-signe");
  }
  state = q.holder();
  if (!state.tech || state.status === "DRAFT") {
    const t = h.technology;
    if (!state.tech) {
      await goto(p, "/detenteur/technologie");
      await p.getByRole("button", { name: "Présenter ma technologie" }).first().click();
      await p.waitForURL(/\/detenteur\/technologie\/[0-9a-f-]{36}$/i, { timeout: 20_000 });
    } else {
      await goto(p, `/detenteur/technologie/${state.tech}`);
    }
    await settle(p);
    await p.fill("#title", t.title);
    await p.fill("#description", t.description);
    await p.selectOption("#trl", t.trl);
    await p.fill("#maturityEvidence", t.maturityEvidence);
    await p.fill("#applications", t.applications);
    await p.locator("#sector-MINES_METALLURGIE").check();
    await p.fill("#industrialReferences", t.references);
    await p.selectOption("#patentStatus", "PENDING");
    await p.fill("#patentTitle", "Collecteurs de flottation dérivés d'esters d'huiles végétales");
    await p.fill("#patentNumber", "CL-2025-001842 (démonstration)");
    await p.fill("#patentCountries", "Chili, Pérou");
    await p.fill("#licenceConditions", t.licence);
    await p.getByTestId("autosave-status").filter({ hasText: "Brouillon enregistré à" }).waitFor({ timeout: 20_000 });
    await p.waitForTimeout(4000);
    await shoot(p, "s13-06-fiche-saisie", { fullPage: true, maxHeight: 2200 });
    await p.reload();
    await settle(p);
    await p.getByRole("button", { name: "Soumettre la fiche" }).click();
    await p.getByText("Fiche soumise").first().waitFor({ timeout: 20_000 });
    await p.waitForTimeout(1500);
    await shoot(p, "s13-07-fiche-soumise");
  }
  await holder.context.close();

  state = q.holder();
  const techId = state.tech!;
  if (!state.published) {
    const admin = await sessionFor(browser, ADMIN.email, ADMIN.password);
    const a = admin.page;
    await goto(a, "/admin/technologies");
    await shoot(a, "s13-08-admin-technologies");
    await goto(a, `/admin/technologies/${techId}`);
    if (state.status === "SUBMITTED") {
      await a.selectOption("#review-decision", "UNDER_REVIEW");
      await a.fill("#review-comment", "Fiche complète : examen technique engagé avec le guichet Chaîne de valeur minière.");
      await a.getByRole("button", { name: "Enregistrer", exact: true }).click();
      await a.getByText("Décision enregistrée").first().waitFor({ timeout: 15_000 });
    }
    if (!state.match) {
      const option = a.locator("#match-problem option", { hasText: /flottation/i }).first();
      const value = (await option.count()) ? await option.getAttribute("value") : null;
      if (value) await a.selectOption("#match-problem", value);
      else await a.selectOption("#match-problem", { index: 1 });
      await a.fill("#match-rationale", h.rationale);
      await a.getByRole("button", { name: "Rapprocher ce verrou" }).click();
      await a.getByText("Verrou rapproché").first().waitFor({ timeout: 15_000 });
    }
    await a.fill("#report-summary", h.report);
    await shoot(a, "s13-09-admin-rapprochement", { fullPage: true, maxHeight: 2200 });
    await a.getByRole("button", { name: "Publier le rapport d'appariement" }).click();
    await a.getByText("Rapport publié").first().waitFor({ timeout: 15_000 });
    await admin.context.close();
  }

  const back = await sessionFor(browser, h.email, h.password);
  await goto(back.page, `/detenteur/technologie/${techId}`);
  await shoot(back.page, "s13-10-rapport-disponible");
  await goto(back.page, `/detenteur/technologie/${techId}/rapport`);
  await shoot(back.page, "s13-11-rapport", { fullPage: true, maxHeight: 1800 });
  await goto(back.page, "/detenteur");
  await shoot(back.page, "s13-12-vue-ensemble");
  await back.context.close();
}

async function main() {
  const wanted = new Set(process.argv.slice(2));
  const run = (k: string) => wanted.size === 0 || wanted.has(k);
  loadTestIds();
  const browser = await chromium.launch();
  try {
    if (run("public")) await publicVisitor(browser);
    if (run("admin")) await adminSide(browser);
    if (run("spaces")) await spaces(browser);
    if (run("holder")) await holderJourney(browser);
  } finally {
    await browser.close();
  }
  console.log(`\nTerminé : ${captured.length} captures`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
