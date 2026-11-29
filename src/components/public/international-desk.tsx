import Link from "next/link";
import { contactHref, inscriptionHref } from "@/lib/public-links";
import { BulletList, CtaLink, CtaRow, DataTable, H3, PageHero, Prose, Section, Steps } from "@/components/public/ui";
import { InfographicSection } from "@/components/public/infographic";

/**
 * Fiche B3 « Guichet international — Transfert de technologie », bilingue (FR / EN).
 * La version anglaise est accessible par le selecteur de langue en haut de la page.
 * « Presenter ma technologie » / « Submit my technology » ouvrent la fiche d'enregistrement
 * du detenteur de technologie (precedee de l'accord de confidentialite).
 */
type Lang = "fr" | "en";

const CONTENT = {
  fr: {
    title: "Guichet international : Transfert de technologie",
    lead: "Votre technologie a fait ses preuves ailleurs. Faites-la produire au Congo.",
    opportunityTitle: "Une opportunité industrielle unique",
    opportunity: [
      "La République démocratique du Congo importe chaque année des milliards de dollars de biens industriels : réactifs, pièces d'usure, équipements, emballages, intrants agricoles. La Loi n° 26/018 du 30 juin 2026 relative au contenu local impose désormais aux grandes entreprises de confier une part croissante de leurs commandes à des entreprises congolaises.",
      "La demande existe. Ce qui manque, ce sont des technologies éprouvées pour la satisfaire localement. Le Guichet international de Génération Contenu Local relie les détenteurs de ces technologies aux besoins réels des industriels congolais et aux MPME capables de produire.",
    ],
    whoTitle: "Pour qui ?",
    who: [
      "Les entreprises industrielles qui détiennent une technologie ou un procédé éprouvé et souhaitent l'exploiter en RDC.",
      "Les inventeurs et titulaires de brevets dont la technologie a atteint le stade de l'exploitation industrielle.",
      "Les universités et centres de recherche étrangers qui cherchent à valoriser leurs brevets.",
      "Les agences de transfert de technologie et les organismes de coopération industrielle.",
    ],
    whoNote: "Nous recherchons des technologies matures, déjà utilisées en conditions réelles d'exploitation.",
    sectorsTitle: "Les filières prioritaires",
    sectorsHeaders: ["Filière", "Exemples de besoins"],
    sectors: [
      ["Mines et métallurgie", "Réactifs de traitement, chaux, pièces d'usure, charpentes métalliques"],
      ["Agro-industrie", "Transformation, conservation, engrais, emballages"],
      ["Pêche et aquaculture", "Aliments, équipements, chaîne du froid"],
      ["Énergie et environnement", "Câbles, équipements électriques, traitement de l'eau"],
      ["Chimie et procédés", "Gaz industriels, emballages, produits de base"],
      ["Électronique et automatisation", "Armoires de commande, instrumentation"],
    ],
    howTitle: "Comment fonctionne le transfert",
    how: [
      {
        title: "Vous présentez votre technologie",
        text: "Vous remplissez la fiche « Détenteur de technologie » : description, maturité, applications, références industrielles et conditions envisagées.",
      },
      {
        title: "Nous la rapprochons des besoins réels",
        text: "Votre technologie est comparée aux « verrous » déposés par les entreprises congolaises : des produits qu'elles importent aujourd'hui et qu'elles achèteraient localement. Nos calculateurs du coût complet vérifient qu'une production locale serait compétitive.",
      },
      {
        title: "Nous identifions le partenaire de production",
        text: "Une MPME congolaise, existante ou à créer, est sélectionnée pour produire sous licence, avec l'appui des universités et laboratoires du Programme.",
      },
      {
        title: "Nous structurons l'accord",
        text: "Licence, assistance technique, formation des équipes : les conditions de chaque transfert sont définies au cas par cas, selon la valeur de la technologie et du marché, conformément à la réglementation congolaise.",
      },
      {
        title: "La production démarre, adossée à un marché",
        text: "Le donneur d'ordre à l'origine du besoin peut s'engager par une commande ferme. Le Programme accompagne la montée en production.",
      },
    ],
    gainTitle: "Ce que vous y gagnez",
    gain: [
      "Un nouveau marché, adossé à une demande réelle et encadré par la loi sur le contenu local.",
      "Des revenus de licence, sans avoir à investir seul dans une implantation industrielle.",
      "Un partenaire local accompagné, sélectionné et suivi par le Programme.",
      "Une contribution mesurable à l'emploi et à l'industrialisation d'un pays de plus de 100 millions d'habitants.",
    ],
    commitmentsTitle: "Nos engagements",
    commitments: [
      ["Confidentialité", "les informations techniques que vous nous confiez sont protégées par un accord de confidentialité, signé avant tout échange détaillé."],
      ["Protection de la propriété intellectuelle", "le dépôt de votre brevet en RDC est organisé avant toute production, à la charge de l'entreprise bénéficiaire du transfert."],
      ["Transparence", "toute participation du Programme dans une entreprise issue du Guichet est déclarée, et le dossier est alors évalué par une équipe distincte."],
    ],
    submitTitle: "Présentez votre technologie",
    buttons: ["Présenter ma technologie", "Consulter les besoins des industriels", "Nous contacter"],
    // Guichet Co-Research & Tech Transfer : textes de la note de présentation (fiche 13, octobre 2026).
    coResearch: {
      title: "Guichet Co-Research & Tech Transfer",
      concept: "« Binôme d'Innovation & Co-Création de MPME Technologiques »",
      intro:
        "Attirer des talents académiques et des chercheurs internationaux détenteurs de brevets, de savoir-faire ou de verrous technologiques complexes indisponibles localement, et les associer obligatoirement à des jeunes chercheurs ou diplômés congolais, en vue de fonder une MPME de droit congolais qualifiée pour la sous-traitance industrielle.",
      capitalTitle: "Répartition du capital et gouvernance",
      capitalHeaders: ["Élément", "Règle applicable"],
      capital: [
        ["Actionnariat congolais (seuil légal obligatoire)", "51 % minimum détenus par le jeune chercheur / diplômé RDC (ou en copropriété avec l'incubateur / le Fonds R&D)."],
        ["Actionnariat étranger (apport en industrie / brevet)", "49 % maximum détenus par le chercheur étranger partenaire (valorisation de la propriété intellectuelle / du brevet)."],
        ["Management et direction", "Direction Générale / Gérance assurée par le congolais, ou Direction Technique assurée par le chercheur étranger."],
      ],
      legalTitle: "Consolidation juridique de l'apport technologique",
      legal: [
        ["Apport en industrie / cession de licence", "le chercheur étranger apporte son savoir-faire via un contrat de licence d'exploitation exclusive au profit de la MPME congolaise, ou un apport en industrie valorisé au capital, dans la limite des 49 %."],
        ["Obligation de transfert de compétences", "le contrat d'incubation exige un plan rigoureux de compagnonnage technique sur 12 à 24 mois pour garantir que l'équipe locale maîtrise intégralement la technologie."],
      ],
      stepsTitle: "Parcours d'incubation du binôme",
      steps: [
        { title: "Sourcing des verrous", text: "Collecte des problèmes techniques complexes des géants industriels (Mines, BTP, Énergie) par l'ICL-ASBL." },
        { title: "Appel à candidatures international & matching", text: "Publication de l'offre sur la plateforme. Sélection du chercheur étranger et matching avec un chercheur ou étudiant congolais qualifié." },
        { title: "Immersion & co-création", text: "Bootcamp Kinshasa/Province : accueil du chercheur étranger sous visa scientifique/professionnel. Rédaction commune du mémoire d'entreprise appliqué." },
        { title: "Création de la MPME & bourse R&D", text: "Immatriculation (RCCM/NIF/ARSP) à 51 % RDC / 49 % international. Octroi de la bourse de R&D (Fonds ICL-ASBL : 2 500 $ à 10 000 $, à titre indicatif)." },
        { title: "Passation du contrat de sous-traitance", text: "Signature du contrat avec l'industriel et éligibilité à l'escompte de bon à payer (BAP) sous 48 heures via GCL CashFlow Invest." },
      ],
      packageTitle: "Le « Welcoming Package » des chercheurs étrangers",
      packageHeaders: ["Dispositif", "Description"],
      package: [
        ["Prise en charge de la mobilité", "Bourse de séjour et d'installation couverte par le Guichet R&D d'ICL-ASBL."],
        ["Facilitation administrative & visas", "Partenariat institutionnel avec les services de l'immigration pour l'obtention rapide de visas de long séjour et des permis de travail associés au projet d'incubation."],
        ["Accès privilégié au financement", "Éligibilité prioritaire aux bourses de démarrage et à la ligne d'escompte GCL CashFlow Invest."],
      ],
    },
  },
  en: {
    title: "International Desk: Technology Transfer",
    lead: "Your technology has proven itself elsewhere. Have it manufactured in the Congo.",
    opportunityTitle: "A unique industrial opportunity",
    opportunity: [
      "Every year, the Democratic Republic of the Congo imports billions of dollars' worth of industrial goods: process reagents, wear parts, equipment, packaging, agricultural inputs. Law No. 26/018 of 30 June 2026 on local content now requires large companies to award a growing share of their orders to Congolese businesses.",
      "The demand is there. What is missing are proven technologies to meet it locally. The International Desk of Génération Contenu Local connects the holders of these technologies with the real needs of Congolese industry and with MSMEs able to manufacture.",
    ],
    whoTitle: "Who is it for?",
    who: [
      "Industrial companies holding a proven technology or process that they wish to deploy in the DRC.",
      "Inventors and patent holders whose technology has reached industrial-scale use.",
      "Foreign universities and research centres seeking to commercialise their patents.",
      "Technology transfer agencies and industrial cooperation bodies.",
    ],
    whoNote: "We are looking for mature technologies, already used in real operating conditions.",
    sectorsTitle: "Priority sectors",
    sectorsHeaders: ["Sector", "Examples of needs"],
    sectors: [
      ["Mining and metallurgy", "Process reagents, lime, wear parts, steel structures"],
      ["Agro-industry", "Processing, preservation, fertilisers, packaging"],
      ["Fisheries and aquaculture", "Feed, equipment, cold chain"],
      ["Energy and environment", "Cables, electrical equipment, water treatment"],
      ["Chemicals and processes", "Industrial gases, packaging, basic chemicals"],
      ["Electronics and automation", "Control cabinets, instrumentation"],
    ],
    howTitle: "How the transfer works",
    how: [
      {
        title: "You present your technology",
        text: "You complete the “Technology Holder” form: description, maturity, applications, industrial references and envisaged terms.",
      },
      {
        title: "We match it with real needs",
        text: "Your technology is matched against the “bottlenecks” submitted by Congolese companies: products they import today and would buy locally. Our total-cost-of-ownership calculators check that local production would be competitive.",
      },
      {
        title: "We identify the manufacturing partner",
        text: "A Congolese MSME, existing or newly created, is selected to manufacture under licence, with the support of the Programme's universities and laboratories.",
      },
      {
        title: "We structure the agreement",
        text: "Licence, technical assistance, staff training: the terms of each transfer are defined case by case, according to the value of the technology and of the market, in compliance with Congolese regulations.",
      },
      {
        title: "Production starts, backed by a market",
        text: "The company that expressed the need may commit through a firm purchase order. The Programme supports the production ramp-up.",
      },
    ],
    gainTitle: "What you gain",
    gain: [
      "A new market, backed by real demand and framed by the local content law.",
      "Licence revenues, without having to invest alone in an industrial facility.",
      "A supported local partner, selected and monitored by the Programme.",
      "A measurable contribution to employment and industrialisation in a country of more than 100 million people.",
    ],
    commitmentsTitle: "Our commitments",
    commitments: [
      ["Confidentiality", "the technical information you share is protected by a non-disclosure agreement, signed before any detailed exchange."],
      ["Intellectual property protection", "your patent is filed in the DRC before any production begins, at the expense of the company receiving the transfer."],
      ["Transparency", "any stake held by the Programme in a company created through the Desk is disclosed, and the file is then assessed by a separate team."],
    ],
    submitTitle: "Submit your technology",
    buttons: ["Submit my technology", "View industry needs", "Contact us"],
    // Translation of the Co-Research & Tech Transfer presentation note (fiche 13, October 2026).
    coResearch: {
      title: "Co-Research & Tech Transfer Desk",
      concept: "“Innovation Pair & Co-Creation of Technology MSMEs”",
      intro:
        "To attract academic talent and international researchers holding patents, know-how or solutions to complex technological bottlenecks not available locally, and to pair them, as a requirement, with young Congolese researchers or graduates in order to found an MSME under Congolese law qualified for industrial subcontracting.",
      capitalTitle: "Share capital and governance",
      capitalHeaders: ["Item", "Applicable rule"],
      capital: [
        ["Congolese shareholding (mandatory legal threshold)", "At least 51% held by the young DRC researcher / graduate (or jointly with the incubator / the R&D Fund)."],
        ["Foreign shareholding (contribution in kind / patent)", "At most 49% held by the partner foreign researcher (valuation of the intellectual property / patent)."],
        ["Management", "General management handled by the Congolese partner, or technical management handled by the foreign researcher."],
      ],
      legalTitle: "Securing the technology contribution",
      legal: [
        ["Contribution in kind / licence", "the foreign researcher contributes their know-how through an exclusive operating licence granted to the Congolese MSME, or through a contribution in kind valued in the share capital, within the 49% limit."],
        ["Skills transfer obligation", "the incubation contract requires a rigorous technical mentoring plan over 12 to 24 months, so that the local team fully masters the technology."],
      ],
      stepsTitle: "The pair's incubation path",
      steps: [
        { title: "Sourcing the bottlenecks", text: "ICL-ASBL collects complex technical problems from major industrial players (mining, construction, energy)." },
        { title: "International call for applications & matching", text: "The offer is published on the platform. The foreign researcher is selected and matched with a qualified Congolese researcher or student." },
        { title: "Immersion & co-creation", text: "Bootcamp in Kinshasa or the provinces: the foreign researcher is hosted under a scientific/professional visa. The applied business dissertation is written jointly." },
        { title: "MSME creation & R&D grant", text: "Registration (RCCM/NIF/ARSP) at 51% DRC / 49% international. Award of the R&D grant (ICL-ASBL Fund: $2,500 to $10,000, indicative)." },
        { title: "Signing the subcontracting contract", text: "The contract is signed with the industrial company, with eligibility for discounting of the payment order (BAP) within 48 hours through GCL CashFlow Invest." },
      ],
      packageTitle: "The “Welcoming Package” for foreign researchers",
      packageHeaders: ["Measure", "Description"],
      package: [
        ["Mobility support", "Living and settling-in allowance covered by the ICL-ASBL R&D Desk."],
        ["Administrative and visa facilitation", "Institutional partnership with the immigration services to obtain long-stay visas and the work permits associated with the incubation project quickly."],
        ["Privileged access to funding", "Priority eligibility for start-up grants and for the GCL CashFlow Invest discount line."],
      ],
    },
  },
} as const;

function LanguageSwitch({ lang }: { lang: Lang }) {
  const items: { code: Lang; label: string; name: string; href: string }[] = [
    { code: "fr", label: "FR", name: "Français", href: "/guichet-international" },
    { code: "en", label: "EN", name: "English", href: "/en/international-desk" },
  ];
  return (
    <nav aria-label={lang === "fr" ? "Langue de la page" : "Page language"} className="bg-background">
      <div className="container flex justify-end pt-4">
        <ul className="inline-flex rounded-md border border-border bg-surface p-1 text-sm font-semibold">
          {items.map((item) => (
            <li key={item.code}>
              <Link
                href={item.href}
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

export function InternationalDesk({ lang }: { lang: Lang }) {
  const c = CONTENT[lang];
  return (
    <div lang={lang}>
      <LanguageSwitch lang={lang} />
      <PageHero title={c.title} lead={c.lead} />

      <Section title={c.opportunityTitle}>
        <Prose>
          {c.opportunity.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Prose>
      </Section>

      {/* Fiche B22 : version anglaise seulement, en haut de la page après l'introduction. */}
      {lang === "en" && <InfographicSection name="offre" lang="en" priority />}

      <Section title={c.whoTitle} muted>
        <BulletList items={[...c.who]} />
        <Prose className="mt-4">
          <p>{c.whoNote}</p>
        </Prose>
      </Section>

      <Section title={c.sectorsTitle}>
        <DataTable headers={[...c.sectorsHeaders]} rows={c.sectors.map((row) => [...row])} caption={c.sectorsTitle} />
      </Section>

      <Section title={c.howTitle} muted layout="stack">
        <Steps steps={[...c.how]} columns={3} />
      </Section>

      <Section title={c.gainTitle}>
        <BulletList items={[...c.gain]} />
      </Section>

      <Section title={c.commitmentsTitle} tone="ink">
        <BulletList
          items={c.commitments.map(([label, text]) => (
            <>
              <strong>{label}</strong>
              {lang === "fr" ? " : " : ": "}
              {text}
            </>
          ))}
        />
      </Section>

      {/* Guichet Co-Research & Tech Transfer : partie du Guichet international (note de présentation, fiche 13). */}
      <Section id="co-research" title={c.coResearch.title} muted layout="stack">
        <div className="space-y-12">
          <Prose>
            <p className="font-display text-xl font-semibold text-heading">{c.coResearch.concept}</p>
            <p>{c.coResearch.intro}</p>
          </Prose>
          <div className="space-y-4">
            <H3>{c.coResearch.capitalTitle}</H3>
            <DataTable headers={[...c.coResearch.capitalHeaders]} rows={c.coResearch.capital.map((row) => [...row])} caption={c.coResearch.capitalTitle} />
          </div>
          <div className="space-y-4">
            <H3>{c.coResearch.legalTitle}</H3>
            <BulletList
              items={c.coResearch.legal.map(([label, text]) => (
                <>
                  <strong>{label}</strong>
                  {lang === "fr" ? " : " : ": "}
                  {text}
                </>
              ))}
            />
          </div>
          <div className="space-y-6">
            <H3>{c.coResearch.stepsTitle}</H3>
            <Steps steps={[...c.coResearch.steps]} columns={3} />
          </div>
          <div className="space-y-4">
            <H3>{c.coResearch.packageTitle}</H3>
            <DataTable headers={[...c.coResearch.packageHeaders]} rows={c.coResearch.package.map((row) => [...row])} caption={c.coResearch.packageTitle} />
          </div>
        </div>
      </Section>

      <Section title={c.submitTitle}>
        <CtaRow>
          <CtaLink href={inscriptionHref("detenteur")} arrow>
            {c.buttons[0]}
          </CtaLink>
          <CtaLink href="/verrous" variant="outline">
            {c.buttons[1]}
          </CtaLink>
          <CtaLink href={contactHref("detenteur")} variant="outline">
            {c.buttons[2]}
          </CtaLink>
        </CtaRow>
        {/* Note GCL-SITE-2026-11-RIT : le Guichet Brevets Clé en Main (Pack Bienvenue en quatre langues) relève de ce guichet. */}
        <p className="mt-6 text-base text-muted-foreground" data-testid="lien-guichet-brevets">
          {lang === "fr" ? "Pack Bienvenue et inscription des détenteurs : " : "Welcome Pack and holder registration: "}
          <Link href={lang === "fr" ? "/guichet-brevets" : "/en/guichet-brevets"} className="font-semibold text-primary underline underline-offset-4">
            {lang === "fr" ? "Guichet Brevets Clé en Main" : "Turnkey Patent Desk"}
          </Link>
          .
        </p>
      </Section>
    </div>
  );
}
