import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import { BAROMETRE, BAROMETRE_TITLE } from "@/lib/barometre";
import { BulletList, CtaLink, CtaRow, DataTable, Faq, PageHero, Prose, PullQuote, Section } from "@/components/public/ui";
import { BAROMETRE_ENTRIES, BarometreNav, CorruptionCallout, EthicsLink, FreeCallout } from "@/components/barometre/barometre-blocks";
import { SideIllustration } from "@/components/public/visuels";

/**
 * Accueil de la rubrique « Baromètre citoyen de l'acceptabilité » (note GCL-SITE-2026-11-BAR du 14 novembre 2026) :
 * sections 1 (page d'accueil, « Ce que votre voix change », « Trois façons d'agir »), 2 (ce que vous pouvez signaler),
 * 7 (engagements) et 8 (questions fréquentes), mot pour mot. Les sections 3 et 4 sont sur « Faire entendre votre voix »,
 * la section 5 sur « Donner votre avis », la section 6 sur « Les résultats ».
 */
export const metadata: Metadata = pageMetadata({
  title: BAROMETRE_TITLE,
  description:
    "Les entreprises s'installent près de chez vous, en ville comme en campagne. Votre avis compte : signalez, donnez votre avis et suivez les résultats du Baromètre citoyen, gratuitement et sans compte.",
  path: BAROMETRE.home,
});

const CHANGES = [
  <>
    <strong>Elle est entendue.</strong> Chaque signalement est enregistré, transmis à l&apos;entreprise concernée et suivi
    jusqu&apos;à sa réponse.
  </>,
  <>
    <strong>Elle est comptée.</strong> Vos signalements et vos avis alimentent les indicateurs du Baromètre, publiés par
    entreprise et par province.
  </>,
  <>
    <strong>Elle a des conséquences.</strong> Ces indicateurs entrent dans l&apos;Index public des Licences Sociales d&apos;Opérer,
    qui classe les entreprises selon la confiance qu&apos;elles inspirent aux communautés. La première édition de l&apos;Index sera
    dévoilée le 30 juin 2028.
  </>,
  <>
    <strong>Elle récompense aussi les bonnes pratiques.</strong> Une entreprise qui tient parole mérite d&apos;être saluée.
    Dites-le aussi.
  </>,
];

const CATEGORIES: [string, string][] = [
  [
    "Emploi local",
    "Les postes sont confiés à des personnes venues d'ailleurs alors que des habitants qualifiés sont disponibles ; recrutements contre paiement ; discrimination à l'embauche",
  ],
  [
    "Salaires et conditions de travail",
    "Salaires impayés ou payés avec retard ; salaires trop bas pour le travail fourni ; écarts injustifiés entre travailleurs congolais et étrangers pour un même poste ; heures supplémentaires non payées ; travail sans contrat ni protection",
  ],
  [
    "Sous-traitance et achats locaux",
    "Les marchés réservés aux entreprises congolaises sont attribués à des entreprises étrangères ; factures des MPME locales payées avec de longs retards ; un supermarché qui importe des produits que les producteurs et les entreprises du pays peuvent fournir",
  ],
  ["Prête-nom", "Une entreprise présentée comme congolaise est en réalité contrôlée et exploitée par des étrangers"],
  [
    "Engagements envers la communauté",
    "Écoles, forages, routes ou centres de santé promis et jamais réalisés ; cahier des charges non respecté",
  ],
  ["Environnement et santé", "Rivières polluées, poussières, bruit, déchets, champs détruits"],
  ["Terres et ressources", "Occupation de terres sans accord ni compensation ; accès à l'eau ou aux champs coupé"],
  ["Sécurité et respect des personnes", "Accidents, comportements violents ou humiliants, atteintes aux droits des habitants"],
  [
    "Bonne pratique à saluer",
    "Une entreprise qui paie de bons salaires, à temps ; qui recrute localement ; qui achète auprès des MPME et des producteurs du pays ; qui tient ses engagements et écoute les habitants",
  ],
  ["Autre", "Toute autre situation qui touche votre communauté"],
];

const COMMITMENTS: [string, string][] = [
  [
    "Protéger votre identité : vos coordonnées sont facultatives, chiffrées, jamais communiquées à l'entreprise",
    "Décrire des faits réels et précis, de bonne foi",
  ],
  ["Transmettre chaque signalement recevable et en suivre la réponse", "Ne pas accuser sans raison ni chercher à nuire à quelqu'un"],
  ["Traiter toutes les entreprises de la même manière, sans favoritisme", "Ne pas utiliser le formulaire pour des conflits personnels ou politiques"],
  ["Rester neutre sur le plan politique", "Respecter les personnes, y compris les employés des entreprises"],
  [
    "Ne jamais demander d'argent : le Baromètre est entièrement gratuit",
    "Signaler toute personne qui demande de l'argent au nom du Programme",
  ],
];

const FAQ = [
  {
    q: "L'entreprise saura-t-elle que c'est moi ?",
    a: (
      <>
        Non. Vos coordonnées sont facultatives et ne sont jamais communiquées à l&apos;entreprise. Si vous craignez des représailles,
        utilisez le <EthicsLink>canal d&apos;alerte éthique</EthicsLink>.
      </>
    ),
  },
  { q: "Faut-il créer un compte ?", a: "Non. Vous recevez un code de suivi, qui suffit pour suivre votre dossier." },
  {
    q: "Mon signalement va-t-il sanctionner l'entreprise ?",
    a: "Le Programme ne sanctionne pas. Mais votre signalement et la réponse de l'entreprise comptent dans les indicateurs du Baromètre et dans l'Index des Licences Sociales d'Opérer, qui sont publics.",
  },
  {
    q: "Je ne suis pas sûr des détails. Puis-je quand même écrire ?",
    a: "Oui. Dites ce que vous savez, en précisant ce que vous avez vu vous-même et ce que vous avez entendu dire.",
  },
  {
    q: "Puis-je aussi dire du bien d'une entreprise ?",
    a: "Oui, et c'est important. Une entreprise qui paie bien et à temps, qui recrute et achète localement, mérite d'être saluée. Choisissez la catégorie « Bonne pratique à saluer ».",
  },
  {
    q: "Les supermarchés et les commerces en ville sont-ils concernés ?",
    a: "Oui. Toute grande entreprise installée près de chez vous est concernée, en ville comme en campagne : supermarchés, grands magasins, usines, mines, chantiers, plantations.",
  },
  { q: "Est-ce payant ?", a: "Non. Tout est gratuit." },
];

export default function BarometrePage() {
  return (
    <>
      <PageHero
        title={BAROMETRE_TITLE}
        lead="Les entreprises s'installent près de chez vous, en ville comme en campagne. Votre avis compte."
      />
      <BarometreNav current={BAROMETRE.home} />

      <Section id="votre-voix-pese" title="Votre voix pèse" illustration={<SideIllustration name="communaute" />}>
        <Prose>
          <p>
            Une mine, une usine, un chantier, une plantation, un supermarché ou un grand magasin s&apos;installe près de chez vous.
            Elle utilise vos routes, votre eau, vos terres, votre quartier. Elle promet des emplois, de bons salaires, des achats
            auprès des entreprises et des producteurs locaux, des écoles, des forages. Ces promesses sont-elles tenues ? Vous êtes
            les mieux placés pour le dire.
          </p>
          <p>
            La loi sur le contenu local reconnaît que la richesse produite au Congo doit profiter d&apos;abord aux Congolais, à
            commencer par ceux qui vivent à côté des sites. Le Baromètre citoyen de l&apos;acceptabilité vous donne un moyen simple,
            gratuit et sûr de dire ce que vous vivez.
          </p>
        </Prose>
        <PullQuote className="mt-10">
          « Une entreprise peut avoir tous ses permis. Sans la confiance de ses voisins, elle n&apos;a pas de licence sociale
          d&apos;opérer. »
        </PullQuote>
      </Section>

      <Section id="ce-que-votre-voix-change" title="Ce que votre voix change" muted>
        <BulletList items={CHANGES} />
      </Section>

      <Section id="trois-facons-d-agir" title="Trois façons d'agir">
        <ul className="grid gap-5 md:grid-cols-3" data-testid="trois-facons">
          {BAROMETRE_ENTRIES.map((entry) => (
            <li key={entry.href} className="min-w-0">
              <Link
                href={entry.href}
                className="focus-ring group flex h-full flex-col rounded-lg border border-border bg-surface p-6 transition-colors hover:border-primary"
              >
                <span className="font-display text-lg font-semibold text-heading">{entry.title}</span>
                <span className="mt-3 flex-1 text-base leading-relaxed text-muted-foreground">{entry.text}</span>
                <ArrowRight aria-hidden className="mt-4 h-5 w-5 text-primary transition-transform group-hover:translate-x-1" />
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="ce-que-vous-pouvez-signaler" title="Ne restez pas silencieux" muted>
        <Prose>
          <p>
            Vous pouvez signaler tout comportement d&apos;une entreprise installée dans votre territoire qui va contre la loi, contre
            ses engagements ou contre la dignité des habitants. Par exemple :
          </p>
        </Prose>
        <div className="mt-8">
          <DataTable headers={["Catégorie", "Exemples"]} rows={CATEGORIES} caption="Ce que vous pouvez signaler" />
        </div>
        <div className="mt-10">
          <CorruptionCallout />
        </div>
        <CtaRow className="mt-10">
          <CtaLink href={BAROMETRE.voix} arrow>
            Faire entendre votre voix
          </CtaLink>
        </CtaRow>
      </Section>

      <Section id="engagements" title="Des règles claires">
        <DataTable
          headers={["Le Programme s'engage à", "Vous vous engagez à"]}
          rows={COMMITMENTS}
          caption="Nos engagements, vos engagements"
        />
        <div className="mt-10">
          <FreeCallout />
        </div>
      </Section>

      <Section id="questions-frequentes" title="Questions fréquentes" muted>
        <Faq items={FAQ} />
      </Section>

      <Section tone="ink">
        <p className="max-w-3xl font-display text-display-sm font-semibold">
          Le contenu local se construit aussi avec vous. Faites entendre votre voix.
        </p>
        <CtaRow className="mt-8">
          <CtaLink href={BAROMETRE.voix} arrow>
            Faire entendre votre voix
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
