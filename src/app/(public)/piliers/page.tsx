import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import { contactHref } from "@/lib/public-links";
import { PageHero, Prose, Section, STEP_LIST } from "@/components/public/ui";
import { InfographicSection } from "@/components/public/infographic";

/** Fiche B15 « Nos piliers » : onze cartes cliquables (titre, texte, bouton). */
export const metadata: Metadata = pageMetadata({
  title: "Nos piliers",
  description:
    "Onze leviers, une même chaîne : du besoin de l'entreprise à l'usine congolaise. Chaque pilier de Génération Contenu Local répond à un maillon de cette chaîne.",
  path: "/piliers",
});

const PILLARS: { title: string; text: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Diagnostic de conformité au contenu local",
    text: "Évaluer la situation des entreprises (donneurs d'ordre, entreprises publiques, MPME) au regard des lois sur la sous-traitance et le contenu local, et mesurer leur progression avec les outils du Programme (Score GCL, Indice de Valeur Partagée).",
    links: [{ label: "Entreprises donneuses d'ordre", href: "/entreprises" }],
  },
  {
    title: "Guichet national de recherche et développement (Triade d'Innovation)",
    text: "Les verrous techniques des entreprises deviennent des sujets de recherche, confiés à un étudiant-chercheur, son encadreur et un laboratoire, dans le cadre de la Loi n° 26/031 relative à la recherche scientifique, technologique et à l'innovation.",
    links: [
      { label: "Étudiants et chercheurs", href: "/etudiants-chercheurs" },
      { label: "Guichets sectoriels", href: "/guichets" },
    ],
  },
  {
    title: "Guichet international : transfert de technologie",
    text: "Faire produire en RDC, sous licence et par des entreprises congolaises, des technologies éprouvées à l'étranger, conformément à la réglementation congolaise en vigueur.",
    links: [{ label: "Guichet international", href: "/guichet-international" }],
  },
  {
    title: "Commande ferme et mémoire-projet d'entreprise",
    text: "Un donneur d'ordre s'engage à financer la recherche sur son besoin, puis à acheter la solution validée par un contrat de sous-traitance de 36 mois : la recherche débouche sur un marché.",
    links: [{ label: "La commande ferme", href: "/commande-ferme" }],
  },
  {
    title: "Bootcamps",
    text: "Le Bootcamp de renforcement des capacités (30 jours) consolide les solutions prometteuses ; le Bootcamp industriel NMVF (4 mois) transforme les technologies prouvées en sociétés industrielles.",
    links: [{ label: "Bootcamps", href: "/bootcamps" }],
  },
  {
    title: "Cash-Flow Direct : affacturage",
    text: "Une MPME qui a livré un grand donneur d'ordre obtient une avance de trésorerie sur sa facture acceptée, sans attendre l'échéance de paiement. Service disponible à partir du 31 décembre 2027.",
    links: [{ label: "Cash-Flow Direct", href: "/cash-flow-direct" }],
  },
  {
    title: "Alliance confessionnelle",
    text: "Les confessions religieuses qui le souhaitent mobilisent l'épargne de leurs communautés au service de la production locale, par exemple pour l'acquisition de machines partagées, sous une gestion transparente à double signature.",
    links: [{ label: "Nous contacter", href: contactHref("autre") }],
  },
  {
    title: "Guichet Adolescent « Imagine Ton Congo 2035 »",
    text: "Éveiller très tôt les 12-18 ans aux métiers techniques et au contenu local : sensibilisation, bourses et camp d'immersion scientifique. La participation des mineurs se fait avec l'autorisation écrite de leurs parents ou représentants légaux.",
    links: [{ label: "Nous contacter", href: contactHref("autre") }],
  },
  {
    title: "Structuration des MPME et rencontres d'affaires",
    text: "Aider les MPME à se structurer et à intégrer les circuits fournisseurs des grandes entreprises, et organiser des rencontres directes avec leurs responsables des achats. L'enregistrement auprès de l'ARSP reste une démarche de chaque MPME.",
    links: [{ label: "Parcours MPME", href: "/pme" }],
  },
  {
    title: "Les grands rendez-vous",
    text: "Des temps forts nationaux pour évaluer, rencontrer et distinguer les acteurs du contenu local, dont la cérémonie du Local Content Share Award — Trophées du Contenu Local.",
    links: [{ label: "Agenda des événements", href: "/agenda" }],
  },
  {
    title: "Élan citoyen pour la souveraineté médicale (ECSM)",
    text: "La campagne citoyenne de financement participatif de la recherche congolaise en santé, portée par l'initiative IS-Santé GCL : « Guérir par nous-mêmes ».",
    links: [{ label: "IS-Santé GCL", href: "/is-sante" }],
  },
];

export default function PiliersPage() {
  return (
    <>
      <PageHero
        title="Nos piliers"
        lead="Onze leviers, une même chaîne : du besoin de l'entreprise à l'usine congolaise."
        intro={
          <p>
            Génération Contenu Local agit sur toute la chaîne qui mène d&apos;une importation à une production locale :
            identifier le besoin, le confier à la recherche ou à une technologie éprouvée, garantir un marché, former les
            entrepreneurs, financer la trésorerie et mobiliser la société tout entière. Chaque pilier répond à un maillon de
            cette chaîne.
          </p>
        }
      />

      {/* Fiche B22 : « L'offre GCL » avant la liste des onze piliers, comme vue d'ensemble. */}
      <InfographicSection name="offre" priority />

      <Section>
        {/* Note COR, section 8 : numéro décoratif tiré d'un compteur CSS (plus de « 1. 1. » dans le texte de la page). */}
        <ol className={`grid gap-5 md:grid-cols-2 xl:grid-cols-3 ${STEP_LIST}`}>
          {PILLARS.map((pillar) => (
            <li
              key={pillar.title}
              className="[counter-increment:gcl-step] relative flex min-w-0 flex-col rounded-lg border border-border bg-surface p-6 transition-[border-color,box-shadow] duration-200 hover:border-foreground/25 hover:shadow-[0_18px_40px_-22px_rgba(28,28,28,0.35)] sm:p-7"
            >
              <span
                aria-hidden
                className="font-sans text-sm font-bold tabular-nums tracking-[0.12em] text-kicker before:content-[counter(gcl-step)_'.']"
              />
              <h2 className="mt-2 font-display text-xl font-bold leading-snug text-foreground">{pillar.title}</h2>
              <p className="mt-3 flex-1 text-[0.9375rem] leading-relaxed text-muted-foreground">{pillar.text}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {pillar.links.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    className="focus-ring group inline-flex min-h-11 items-center gap-1.5 rounded-md border border-foreground/25 px-4 text-sm font-semibold text-heading transition-colors duration-200 hover:border-foreground/60"
                  >
                    {link.label}
                    <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Une chaîne d'exécution complète" muted>
        <Prose>
          <p>
            La commande ferme finance la recherche universitaire ; les bootcamps préparent l&apos;outil de production ;
            l&apos;affacturage résout le besoin de trésorerie ; la mobilisation des communautés et des citoyens complète le
            financement. Aucun pilier ne fonctionne seul : c&apos;est leur enchaînement qui transforme une obligation légale
            en industrie.
          </p>
        </Prose>
      </Section>
    </>
  );
}
