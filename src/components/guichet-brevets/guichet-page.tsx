import Link from "next/link";
import { withCanal } from "@/lib/canal-public";
import {
  DEPOT_TECHNOLOGIE_PATH,
  EMAIL_BREVETS,
  GUICHET_BREVETS_EN_PATH,
  GUICHET_BREVETS_PATH,
  NOTE_TRANSFERT,
  RESERVE_PATH,
  guichetDocuments,
  type GuichetLang,
} from "@/lib/guichet-brevets";
import { CtaLink, CtaRow, H3, Note, PageHero, Prose, Section, Steps } from "@/components/public/ui";
import { PageCanalRecorder } from "./canal-recorder";
import { DocumentRow, GuichetDocumentTabs } from "./document-tabs";

/**
 * Page du Guichet Brevets Clé en Main (note GCL-SITE-2026-11-RIT, chapitre 2.1), en français (/guichet-brevets) et en
 * anglais (/en/guichet-brevets), avec un sélecteur de langue (convention de /guichet-international). Textes repris de la
 * note et des versions courtes du Pack Bienvenue (GCL-GBC-2026-01) et du Welcome Pack (GCL-GBC-2026-01-EN), et de la note
 * « Le transfert de technologie expliqué » (GCL-GBC-2026-04). Aucun montant, aucun fait ajouté.
 */
const CONTENT = {
  fr: {
    title: "Guichet Brevets Clé en Main",
    lead: "Produire au Congo ce que le Congo achète ailleurs.",
    intro:
      "Vous détenez une technologie éprouvée. Nous vous mettons en relation avec une entreprise congolaise qualifiée pour la produire en RDC, sous licence ou au sein d'une société commune, et nous accompagnons le transfert jusqu'à la maîtrise locale.",
    badges: ["Objectif : 100 brevets transférés", "Partenaire congolais vérifié", "Propriété intellectuelle respectée"],
    primary: "Je dépose ma technologie",
    secondary: "Rejoindre la Réserve des ingénieurs",
    free: "Inscription gratuite : création du compte avec le profil « Détenteur de technologie », puis fiche d'enregistrement FE-GCL-BREVET-2026 dans votre espace.",
    solvesTitle: "Ce que le guichet résout",
    solves: [
      {
        title: "Pour vous",
        text: "Trouver un partenaire fiable, protéger votre propriété intellectuelle, comprendre les règles et les acheteurs locaux, éviter un transfert raté.",
      },
      {
        title: "Pour l'entreprise congolaise",
        text: "Accéder à une technologie éprouvée, acquérir les compétences, trouver le financement et les marchés des grandes entreprises.",
      },
    ],
    formulasTitle: "Trois façons de produire au Congo",
    formulas: [
      { title: "A. Licence", text: "Vous concédez à une MPME congolaise le droit de fabriquer et de vendre votre produit." },
      { title: "B. Cession", text: "Vous cédez vos droits pour le territoire convenu à l'entreprise congolaise." },
      { title: "C. Société commune", text: "Une société de droit congolais est créée avec des entrepreneurs congolais et GCL Group SAS." },
    ],
    noAmount: "Aucun montant fixe : les conditions financières sont négociées pour chaque partenariat et écrites dans la convention.",
    stepsTitle: "Sept étapes, de l'inscription à la production",
    steps: [
      { title: "Inscription gratuite", text: "Compte sur la plateforme et fiche FE-GCL-BREVET-2026 ; contrôle de complétude sous 5 jours ouvrables ; un interlocuteur unique." },
      {
        title: "Vérification du TRL 9",
        text: "Le Comité technique examine références clients, volumes, durée d'exploitation, certificats ; démonstration ; décision motivée. Frais à la charge du détenteur, sur devis accepté ; offerts aux 20 Partenaires fondateurs.",
      },
      { title: "Fiche technologie", text: "Fiche non confidentielle validée par vous, diffusée aux MPME et aux donneurs d'ordre ; rapprochement avec les verrous techniques." },
      { title: "Choix du partenaire", text: "Liste restreinte de MPME diagnostiquées ; rencontres et visites ; le choix final vous appartient." },
      { title: "Convention", text: "Négociation, signature, enregistrement de la licence en RDC dans les trois mois." },
      { title: "Transfert accompagné", text: "Formation, installation, lots pilotes, DTI ; maturité locale mesurée à chaque jalon." },
      { title: "Production et marché", text: "Référencement auprès des acheteurs, suivi, mesure de la valeur retenue au Congo (IVP)." },
    ],
    reserveTitle: "Des ingénieurs prêts à se former",
    reserveText:
      "Réserve des ingénieurs du transfert technologique : ingénieurs et techniciens congolais vérifiés, classés par secteur, prêts à partir se former chez vous dès la signature, avec un engagement de retour et de restitution.",
    reserveLink: "Découvrir la Réserve des ingénieurs",
    documentsTitle: "Documents",
    documentsIntro: "Le Pack Bienvenue et ses versions, à télécharger gratuitement, par langue.",
    understandTitle: "Comprendre",
    understandQuestion: "Investisseur ou détenteur de technologie ?",
    understandText: [
      "L'investisseur apporte l'argent ; le détenteur de technologie apporte le savoir.",
      "Avec un détenteur de technologie, c'est une entreprise congolaise qui apprend à produire : le détenteur est payé pour transmettre son savoir, pas pour posséder l'usine. C'est pourquoi le Programme privilégie les détenteurs de technologies.",
    ],
    contactTitle: "Contact",
    contactLabel: "Responsable du Guichet Brevets",
    breadcrumbHome: "Accueil",
    switchLabel: "Langue de la page",
    international: "Le guichet relève du Guichet international et du guichet Co-Research & Tech Transfer :",
    internationalLink: "voir le Guichet international",
  },
  en: {
    title: "Turnkey Patent Desk",
    lead: "Producing in Congo what Congo buys elsewhere.",
    intro:
      "You hold a proven technology. We connect you with a qualified Congolese company to produce it in the DRC, under licence or within a joint company, and we support the transfer until it is mastered locally.",
    badges: ["Target: 100 patents transferred", "Verified Congolese partner", "Intellectual property respected"],
    primary: "Submit my technology",
    secondary: "Join the Engineers Reserve",
    free: "Free registration: create your account with the “Technology holder” profile, then complete registration form FE-GCL-BREVET-2026 in your space (registration pages are in French).",
    solvesTitle: "What the desk solves",
    solves: [
      {
        title: "For you",
        text: "Finding a reliable partner, protecting your intellectual property, understanding local rules and buyers, avoiding a failed transfer.",
      },
      {
        title: "For the Congolese company",
        text: "Accessing a proven technology, acquiring the skills, finding finance and the markets of large companies.",
      },
    ],
    formulasTitle: "Three ways to produce in Congo",
    formulas: [
      { title: "A. Licence", text: "You grant a Congolese MSME the right to manufacture and sell your product." },
      { title: "B. Assignment", text: "You assign your rights for the agreed territory to the Congolese company." },
      { title: "C. Joint company", text: "A company under Congolese law is created with Congolese entrepreneurs and GCL Group SAS." },
    ],
    noAmount: "No fixed amount: financial terms are negotiated for each partnership and written into the agreement.",
    stepsTitle: "Seven steps, from registration to production",
    steps: [
      { title: "Free registration", text: "Platform account and form FE-GCL-BREVET-2026; completeness check within 5 working days; a single point of contact." },
      {
        title: "TRL 9 verification",
        text: "The Technical Committee reviews customer references, volumes, period of operation, certificates; demonstration; reasoned decision. Costs borne by the holder, on an accepted quote; covered for the 20 Founding Partners.",
      },
      { title: "Technology profile", text: "Non-confidential profile approved by you, circulated to MSMEs and buyers; matched with technical bottlenecks." },
      { title: "Choosing the partner", text: "Shortlist of diagnosed MSMEs; meetings and visits; the final choice is yours." },
      { title: "Agreement", text: "Negotiation, signature, registration of the licence in the DRC within three months." },
      { title: "Supported transfer", text: "Training, installation, pilot batches, DTI; local maturity measured at each milestone." },
      { title: "Production and market", text: "Listing with buyers, follow-up, measurement of value retained in Congo (IVP)." },
    ],
    reserveTitle: "Engineers ready to train",
    reserveText:
      "Technology Transfer Engineers Reserve: verified Congolese engineers and technicians, classified by sector, ready to train at your premises as soon as the agreement is signed, with a commitment to return and pass on their skills.",
    reserveLink: "Discover the Engineers Reserve (in French)",
    documentsTitle: "Documents",
    documentsIntro: "The Welcome Pack and its versions, free to download, by language.",
    understandTitle: "Understand",
    understandQuestion: "Investor or technology holder?",
    understandText: [
      "The note “Le transfert de technologie expliqué” (GCL-GBC-2026-04) explains the difference between attracting an investor and attracting a technology holder, why the Programme favours technology holders, and how a transfer works in practice.",
    ],
    contactTitle: "Contact",
    contactLabel: "Head of the Turnkey Patent Desk",
    breadcrumbHome: "Home",
    switchLabel: "Page language",
    international: "The desk is part of the International Desk and of the Co-Research & Tech Transfer desk:",
    internationalLink: "see the International Desk",
  },
} as const;

function LanguageSwitch({ lang, canal }: { lang: GuichetLang; canal: string | null }) {
  const items = [
    { code: "fr", label: "FR", name: "Français", href: GUICHET_BREVETS_PATH },
    { code: "en", label: "EN", name: "English", href: GUICHET_BREVETS_EN_PATH },
  ] as const;
  return (
    <nav aria-label={CONTENT[lang].switchLabel} className="bg-background">
      <div className="container flex justify-end pt-4">
        <ul className="inline-flex rounded-md border border-border bg-surface p-1 text-sm font-semibold" data-testid="guichet-lang-switch">
          {items.map((item) => (
            <li key={item.code}>
              <Link
                href={withCanal(item.href, canal)}
                hrefLang={item.code}
                lang={item.code}
                aria-current={item.code === lang ? "page" : undefined}
                className={
                  item.code === lang
                    ? "focus-ring flex min-h-9 items-center rounded bg-ink px-3 text-ink-foreground"
                    : "focus-ring flex min-h-9 items-center rounded px-3 text-muted-foreground hover:text-foreground"
                }
              >
                <span aria-hidden>{item.label}</span>
                <span className="sr-only">{item.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}

export function GuichetBrevetsPage({ lang, canal }: { lang: GuichetLang; canal: string | null }) {
  const c = CONTENT[lang];
  const documents = guichetDocuments(lang);
  return (
    <div lang={lang} data-testid="guichet-brevets">
      <PageCanalRecorder page={lang === "fr" ? "guichetBrevets" : "guichetBrevetsEn"} />
      <LanguageSwitch lang={lang} canal={canal} />
      <PageHero title={c.title} lead={c.lead} intro={<p>{c.intro}</p>}>
        <ul className="mb-8 flex flex-wrap gap-2" aria-label={c.title}>
          {c.badges.map((badge, i) => (
            <li
              key={badge}
              className={
                i === 0
                  ? "rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary"
                  : "rounded-full bg-surface-muted px-3 py-1 text-sm font-medium text-foreground"
              }
            >
              {badge}
            </li>
          ))}
        </ul>
        <CtaRow>
          <CtaLink href={withCanal(DEPOT_TECHNOLOGIE_PATH, canal)} arrow>
            {c.primary}
          </CtaLink>
          <CtaLink href={RESERVE_PATH} variant="outline">
            {c.secondary}
          </CtaLink>
        </CtaRow>
        <Note className="mt-4">{c.free}</Note>
      </PageHero>

      <Section title={c.solvesTitle}>
        <ul className="grid max-w-4xl gap-5 md:grid-cols-2">
          {c.solves.map((item) => (
            <li key={item.title} className="rounded-lg border border-border bg-surface p-5">
              <H3>{item.title}</H3>
              <p className="mt-2 text-base leading-relaxed text-foreground/85">{item.text}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={c.formulasTitle} muted>
        <ul className="grid max-w-4xl gap-5 md:grid-cols-3">
          {c.formulas.map((item) => (
            <li key={item.title} className="rounded-lg border border-border bg-surface p-5">
              <H3>{item.title}</H3>
              <p className="mt-2 text-base leading-relaxed text-foreground/85">{item.text}</p>
            </li>
          ))}
        </ul>
        <Note className="mt-6">{c.noAmount}</Note>
      </Section>

      <Section title={c.stepsTitle} layout="stack">
        <Steps steps={[...c.steps]} columns={3} />
      </Section>

      <Section id="documents" title={c.documentsTitle} muted>
        <Prose className="mb-6">
          <p>{c.documentsIntro}</p>
        </Prose>
        <GuichetDocumentTabs lang={lang} documents={documents} />
      </Section>

      <Section id="comprendre" title={c.understandTitle}>
        <div className="max-w-3xl space-y-5" data-testid="guichet-comprendre">
          <H3 className="text-xl">{c.understandQuestion}</H3>
          <Prose>
            {c.understandText.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </Prose>
          <ul>
            <DocumentRow doc={NOTE_TRANSFERT} lang={lang} />
          </ul>
        </div>
      </Section>

      <Section id="reserve" title={c.reserveTitle} muted>
        <Prose>
          <p>{c.reserveText}</p>
        </Prose>
        <CtaRow className="mt-6">
          <CtaLink href={RESERVE_PATH} variant="outline" arrow>
            {c.reserveLink}
          </CtaLink>
        </CtaRow>
      </Section>

      <Section id="contact" title={c.contactTitle}>
        <Prose>
          <p>
            {c.contactLabel}
            {lang === "fr" ? " : " : ": "}
            <a href={`mailto:${EMAIL_BREVETS}`} className="font-semibold text-primary underline underline-offset-4 [overflow-wrap:anywhere]">
              {EMAIL_BREVETS}
            </a>
          </p>
          <p>
            {c.international}{" "}
            <Link href={lang === "fr" ? "/guichet-international" : "/en/international-desk"} className="font-semibold text-primary underline underline-offset-4">
              {c.internationalLink}
            </Link>
            .
          </p>
        </Prose>
      </Section>
    </div>
  );
}
