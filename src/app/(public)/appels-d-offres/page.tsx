import type { Metadata } from "next";
import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { serverApi } from "@/lib/server-api";
import { cn } from "@/lib/cn";
import {
  ANCHOR_ACHATS,
  ANCHOR_CANDIDATURES,
  ANCHOR_JOBS,
  APPELS_A_CANDIDATURES,
  APPELS_OFFRES_PATH,
  EMAIL_APPELS_OFFRES,
  EMAIL_CARRIERE,
  EMAIL_PROTECTION_DONNEES,
  STATUTS,
  TYPES,
  type Publication,
  type Rubrique,
} from "@/lib/appels-offres";
import { BulletList, Callout, DataTable, Faq, Kicker, PageHero, Prose } from "@/components/public/ui";
import { PublicationsBlock, type BlockFilters } from "@/components/public/publications-block";
import { SideIllustration } from "@/components/public/visuels";

/**
 * Note GCL-SITE-2026-11-RIT (chapitre 1) : troisième sous-rubrique C. « Appels à candidatures » (#appels-a-candidatures),
 * annonces courtes de src/lib/appels-offres.ts (APPELS_A_CANDIDATURES).
 *
 * Page « Appels d'offres » (note GCL-SITE-2026-11-AO du 14 novembre 2026, qui remplace GCL-SITE-2026-11-CAR) : remplace
 * la page « Actualités » au même emplacement du menu ; /actualites et ses sous-adresses sont redirigées ici (301,
 * next.config.ts). Deux sous-rubriques accessibles par ancres en haut de page : A. « Jobs, carrières et stages »
 * (#jobs-carrieres-stages) et B. « Appels d'offres » (#appels-d-offres). Textes repris à l'identique ; les encadrés
 * « Instructions pour le développeur » et « Note pour l'intégration » ne sont pas publiés. Les blocs « Offres en cours »
 * et « Appels en cours » lisent les publications gérées depuis l'administration (/admin/appels-d-offres).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Appels d'offres",
  description:
    "Jobs, carrières et stages, et appels d'offres du Programme Génération Contenu Local : offres en cours, candidatures spontanées, achats publiés et dossiers téléchargeables gratuitement.",
  path: APPELS_OFFRES_PATH,
});

type SearchParams = Record<string, string | string[] | undefined>;

function one(params: SearchParams, name: string): string {
  const value = params[name];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function readFilters(params: SearchParams, prefix: "a" | "b", rubrique: Rubrique): BlockFilters {
  const type = one(params, `${prefix}_type`);
  const statut = one(params, `${prefix}_statut`);
  return {
    type: TYPES[rubrique].some((t) => t.value === type) ? type : "",
    statut: statut === "TOUS" || STATUTS.some((s) => s.value === statut) ? statut : "EN_COURS",
  };
}

/** `null` : l'API n'a pas répondu (à ne pas confondre avec « aucune publication »). */
async function loadPublications(rubrique: Rubrique, filters: BlockFilters): Promise<Publication[] | null> {
  const query = new URLSearchParams({ rubrique });
  if (filters.type) query.set("type", filters.type);
  if (filters.statut !== "TOUS") query.set("statut", filters.statut);
  try {
    return await serverApi<Publication[]>(`/appels-d-offres?${query.toString()}`);
  } catch {
    return null;
  }
}

function blockParams(prefix: "a" | "b", filters: BlockFilters): Record<string, string> {
  const out: Record<string, string> = {};
  if (filters.type) out[`${prefix}_type`] = filters.type;
  if (filters.statut !== "EN_COURS") out[`${prefix}_statut`] = filters.statut;
  return out;
}

function Email({ address }: { address: string }) {
  return (
    <a href={`mailto:${address}`} className="font-medium text-primary underline underline-offset-2 [overflow-wrap:anywhere]">
      {address}
    </a>
  );
}

function Phone() {
  return (
    <a href="tel:+243829990005" className="whitespace-nowrap font-medium text-primary underline underline-offset-2">
      +243 82 999 0005
    </a>
  );
}

/** En-tête d'une partie (A ou B) : titre H2 et accroche, en bandeau bleu. */
function PartHeader({ letter, title, lead, children }: { letter: string; title: string; lead: string; children: ReactNode }) {
  return (
    <section className="tone-ink relative overflow-clip py-16 sm:py-20">
      <div className="container relative">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-kicker">Partie {letter}</p>
        <h2 className="mt-3 max-w-3xl font-display text-display-md font-bold text-foreground">{title}</h2>
        <p className="mt-6 max-w-2xl font-display text-xl font-semibold leading-snug text-foreground sm:text-2xl">
          {lead}
        </p>
        <div className="mt-7 max-w-[65ch] space-y-4 text-[1.0625rem] leading-[1.75] text-foreground/90">{children}</div>
      </div>
    </section>
  );
}

/** Sous-section d'une partie (A.1, B.2...) : même mise en page que `Section`, titre en H3. */
function Sub({
  title,
  children,
  muted,
  id,
  illustration,
}: {
  title: string;
  children: ReactNode;
  muted?: boolean;
  id?: string;
  /** Illustration décorative sous le titre (grand écran), comme la prop `illustration` de `Section`. */
  illustration?: ReactNode;
}) {
  return (
    <section id={id} className={cn("relative scroll-mt-24 py-14 sm:py-16 lg:py-20", muted ? "bg-surface-muted" : "bg-background")}>
      <div className="container relative grid gap-8 lg:grid-cols-12 lg:gap-12">
        <header className="lg:col-span-4">
          <div className="lg:sticky lg:top-28">
            <Kicker />
            <h3 className="max-w-3xl font-display text-display-sm font-bold text-foreground">{title}</h3>
            {illustration}
          </div>
        </header>
        <div className="min-w-0 lg:col-span-8">{children}</div>
      </div>
    </section>
  );
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="max-w-[65ch] list-decimal space-y-3 pl-6 text-[1.0625rem] leading-[1.7] text-foreground/90 marker:font-semibold marker:text-kicker">
      {items.map((item, index) => (
        <li key={index} className="pl-1">
          {item}
        </li>
      ))}
    </ol>
  );
}

const SPONTANEOUS_SUBJECTS = "« Candidature spontanée — Emploi », « — Stage », « — Volontaire expert » ou « — Bénévole »";

export default async function AppelsOffresPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filtersA = readFilters(params, "a", "CARRIERES");
  const filtersB = readFilters(params, "b", "ACHATS");
  const [offres, appels] = await Promise.all([loadPublications("CARRIERES", filtersA), loadPublications("ACHATS", filtersB)]);

  return (
    <>
      <PageHero title="Appels d'offres">
        <nav aria-label="Sous-rubriques de la page">
          <ul className="flex flex-wrap gap-3">
            <li>
              <a
                href={`#${ANCHOR_JOBS}`}
                className="focus-ring inline-flex min-h-11 items-center rounded-md bg-cta px-5 py-2.5 text-[0.9375rem] font-semibold text-cta-foreground hover:bg-cta-hover"
              >
                Jobs, carrières et stages
              </a>
            </li>
            <li>
              <a
                href={`#${ANCHOR_ACHATS}`}
                className="focus-ring inline-flex min-h-11 items-center rounded-md border border-foreground/25 px-5 py-2.5 text-[0.9375rem] font-semibold text-foreground hover:border-foreground/60 hover:bg-foreground/[0.04]"
              >
                Appels d&apos;offres
              </a>
            </li>
            {/* Note GCL-SITE-2026-11-RIT, chapitre 1 : sous-rubrique « Appels à candidatures ». */}
            <li>
              <a
                href={`#${ANCHOR_CANDIDATURES}`}
                className="focus-ring inline-flex min-h-11 items-center rounded-md border border-foreground/25 px-5 py-2.5 text-[0.9375rem] font-semibold text-foreground hover:border-foreground/60 hover:bg-foreground/[0.04]"
              >
                Appels à candidatures
              </a>
            </li>
          </ul>
        </nav>
      </PageHero>

      {/* PARTIE A : la numérotation des sous-sections (01, 02...) recommence dans chaque partie. */}
      <div id={ANCHOR_JOBS} className="gcl-sections scroll-mt-20">
        <PartHeader letter="A" title="Jobs, carrières et stages" lead="Rejoindre les bâtisseurs du contenu local">
          <p>
            Nous voulons faire du contenu local une réalité pour chaque Congolais : ne plus seulement chercher un emploi, mais créer des
            entreprises qui répondent à de vrais besoins et partagent la prospérité. Cette ambition a besoin de femmes et d&apos;hommes
            engagés, dans toutes les provinces du pays.
          </p>
          <p>
            Que vous souhaitiez travailler avec nous, apprendre à nos côtés, mettre votre expérience au service de la communauté ou donner
            de votre temps, il y a une place pour vous parmi les bâtisseurs du contenu local.
          </p>
        </PartHeader>

        <div className="container py-12">
          <Callout title="Candidatures spontanées ouvertes" tone="primary">
            <p>
              À l&apos;occasion du lancement du Corps des Pionniers GCL, le Programme ouvre les candidatures spontanées pour les emplois, les
              stages et le volontariat.
            </p>
            <p>
              Envoyez votre candidature à <Email address={EMAIL_CARRIERE} />, en précisant dans l&apos;objet : {SPONTANEOUS_SUBJECTS}.
            </p>
            {/* Note GCL-SITE-2026-11-CAR : la page dédiée /carrieres porte le formulaire de candidature en ligne. */}
            <p data-testid="lien-carrieres">
              Vous pouvez aussi postuler en ligne sur la page{" "}
              <Link href="/carrieres" className="font-medium text-primary underline underline-offset-2">
                Carrières et engagement
              </Link>
              .
            </p>
          </Callout>
        </div>

        <Sub title="Pourquoi nous rejoindre">
          <BulletList
            items={[
              <>
                <strong>Un travail qui a du sens.</strong> Chaque mission contribue à ce que la valeur créée au Congo reste au Congo, au
                profit des MPME, des chercheurs et des jeunes.
              </>,
              <>
                <strong>Apprendre en faisant.</strong> Vous travaillez au contact des entreprises, des universités, des communautés et des
                partenaires du Programme.
              </>,
              <>
                <strong>Un projet national.</strong> Le Programme agit dans les 26 provinces ; les candidatures de toutes les provinces sont
                les bienvenues.
              </>,
              <>
                <strong>Des valeurs claires.</strong> Transparence et équité, rigueur, neutralité politique, respect de chacun.
              </>,
            ]}
          />
        </Sub>

        <Sub title="Emplois et stages" muted>
          <DataTable
            caption="Emplois et stages"
            headers={["", "Pour qui", "Ce qu'il faut savoir"]}
            rows={[
              [
                "Emplois",
                "Professionnels confirmés ou jeunes diplômés, selon les postes",
                "Les offres sont publiées sur cette page au fur et à mesure des besoins. Chaque offre précise le poste, les missions, le profil recherché, le lieu et la date limite.",
              ],
              [
                "Stages",
                "Étudiants et jeunes diplômés de toutes les filières",
                "Les stages ne sont pas rémunérés et ne donnent pas lieu à une indemnité. Une collation est offerte aux stagiaires. Une attestation de stage est délivrée en fin de stage.",
              ],
            ]}
          />
        </Sub>

        <Sub title="Le volontariat : deux façons de s'engager">
          <DataTable
            caption="Le volontariat : deux façons de s'engager"
            headers={["", "Pour qui", "Ce qu'ils font"]}
            rows={[
              [
                "Volontaires experts",
                "Des personnes qui ont une expérience à mettre au profit de la communauté, essentiellement des profils qualifiés : chercheurs en recherche et développement industriel, spécialistes du développement industriel, chefs de projet industriels, et d'autres experts (ingénieurs, financiers, juristes, spécialistes de la qualité ou des achats…)",
                "Selon leurs compétences : appui technique aux MPME et aux start-up, accompagnement des étudiants-chercheurs du mémoire-projet d'entreprise, contribution à la préparation des cahiers des charges, interventions lors des formations et des bootcamps",
              ],
              [
                "Bénévoles",
                "Toute personne qui veut donner de son temps, quel que soit son parcours",
                "Appui aux événements, à l'information du public et aux activités du Programme dans les provinces",
              ],
            ]}
          />
          <Prose className="mt-6">
            <p>
              Les conditions de chaque engagement (missions, durée, disponibilité) sont convenues avec chaque volontaire et chaque bénévole
              avant le début de sa mission.
            </p>
          </Prose>
        </Sub>

        <Sub title="Qui recrute ?" muted>
          <Prose>
            <p>
              Tous les recrutements du Programme sont conduits par l&apos;Incubateur Génération Contenu Local (IGCL-ASBL), y compris ceux
              qui concernent GCL Group SAS. Vous n&apos;avez donc qu&apos;une seule adresse pour toutes vos candidatures :{" "}
              <Email address={EMAIL_CARRIERE} />.
            </p>
          </Prose>
        </Sub>

        <Sub title="Comment candidater">
          <Steps
            items={[
              <>
                Préparez votre dossier : un curriculum vitae et une lettre de motivation, en français, au format PDF. Les volontaires
                experts joignent un bref résumé de leurs expériences dans le domaine industriel.
              </>,
              <>
                Envoyez-le à <Email address={EMAIL_CARRIERE} />, en indiquant dans l&apos;objet la référence de l&apos;offre, ou
                « Candidature spontanée » suivi de « Emploi », « Stage », « Volontaire expert » ou « Bénévole ».
              </>,
              <>Attendez notre réponse. Les candidatures retenues sont contactées pour un entretien.</>,
            ]}
          />
        </Sub>

        <Sub title="Offres en cours" muted id="offres-en-cours">
          <PublicationsBlock
            rubrique="CARRIERES"
            anchor={ANCHOR_JOBS}
            items={offres}
            filters={filtersA}
            otherParams={blockParams("b", filtersB)}
            paramPrefix="a"
            emptyMessage="Aucune offre publiée pour le moment. Les candidatures spontanées sont ouvertes."
          />
          <div className="mt-8">
            <Callout title="Règle du Programme" tone="accent">
              <p>
                Le recrutement est gratuit. Le Programme ne demande jamais d&apos;argent pour examiner une candidature, obtenir un
                entretien, un stage, un emploi ou une mission de volontariat. Personne n&apos;est autorisé à en demander en son nom.
              </p>
              <p>
                Si quelqu&apos;un vous le propose, ne payez pas et signalez-le au <Phone />.
              </p>
            </Callout>
          </div>
        </Sub>

        <Sub title="Égalité des chances et données personnelles">
          <Prose>
            <p>
              Les candidatures sont examinées sur la base des compétences et de la motivation, sans distinction de sexe, d&apos;origine, de
              province, de religion ou de handicap. Les candidatures féminines sont vivement encouragées.
            </p>
            <p>
              Les informations transmises servent uniquement à examiner votre candidature. Pour toute question sur vos données :{" "}
              <Email address={EMAIL_PROTECTION_DONNEES} />.
            </p>
          </Prose>
        </Sub>

        <Sub title="Questions fréquentes" muted>
          <Faq
            items={[
              {
                q: "Faut-il venir d'une université en particulier ?",
                a: "Non. Le Programme est national et accueille les candidatures de toutes les universités et de toutes les provinces.",
              },
              {
                q: "Les stages sont-ils payés ?",
                a: "Non. Les stages ne donnent pas lieu à une indemnité. Une collation est offerte aux stagiaires, et une attestation de stage est délivrée.",
              },
              {
                q: "Quelle différence entre volontaire expert et bénévole ?",
                a: "Le volontaire expert met une expérience professionnelle, surtout industrielle, au service des MPME et des chercheurs. Le bénévole donne de son temps aux activités du Programme, quel que soit son parcours.",
              },
              {
                q: "Qui m'emploiera ?",
                a: "Tous les recrutements sont conduits par l'Incubateur Génération Contenu Local (IGCL-ASBL), y compris pour GCL Group SAS.",
              },
              {
                q: "Quelqu'un me demande de l'argent pour un poste.",
                a: (
                  <>
                    C&apos;est une fraude. Ne payez pas et signalez-la au <Phone />.
                  </>
                ),
              },
            ]}
          />
        </Sub>
      </div>

      {/* PARTIE B */}
      <div id={ANCHOR_ACHATS} className="gcl-sections scroll-mt-20">
        <PartHeader letter="B" title="Appels d'offres" lead="Travailler avec le Programme Génération Contenu Local">
          <p>
            Le Programme Génération Contenu Local achète des biens, des travaux et des services pour mener ses activités : organisation
            d&apos;événements, impression, équipements, prestations techniques, études, formation, transport, et bien d&apos;autres. Ces
            achats sont publiés sur cette page.
          </p>
          <p>
            Le Programme applique à ses propres achats les principes qu&apos;il défend : ouvrir les marchés aux entreprises congolaises, en
            particulier aux micro, petites et moyennes entreprises (MPME) et aux start-up, dans la transparence et l&apos;équité.
          </p>
        </PartHeader>

        <Sub title="Ce que vous trouverez sur cette page">
          <DataTable
            caption="Ce que vous trouverez sur cette page"
            headers={["Type de publication", "À quoi il sert"]}
            rows={[
              [
                "Appel d'offres",
                "Mise en concurrence ouverte pour un achat important : chaque entreprise intéressée remet une offre selon le dossier publié.",
              ],
              ["Demande de cotation", "Demande de prix simplifiée pour un achat courant ou de faible montant."],
              [
                "Appel à manifestation d'intérêt",
                "Recensement des entreprises, consultants ou organismes capables de réaliser une mission, avant une consultation restreinte.",
              ],
              ["Résultats d'attribution", "Publication du nom de l'entreprise retenue pour chaque marché attribué."],
            ]}
          />
        </Sub>

        <Sub title="Nos principes" muted illustration={<SideIllustration name="chaine" />}>
          <BulletList
            items={[
              <>
                <strong>Priorité au contenu local.</strong> À qualité et à prix comparables, le Programme privilégie les MPME et les
                start-up congolaises. Chaque dossier précise les critères appliqués.
              </>,
              <>
                <strong>Transparence.</strong> Les avis, les critères d&apos;évaluation, les délais et les résultats d&apos;attribution sont
                publiés sur cette page.
              </>,
              <>
                <strong>Égalité de traitement.</strong> Toutes les entreprises reçoivent les mêmes informations, en même temps. Les réponses
                aux questions sont publiées pour tous.
              </>,
              <>
                <strong>Gratuité.</strong> Les dossiers sont téléchargeables gratuitement. Aucun frais n&apos;est demandé pour participer.
              </>,
              <>
                <strong>Intégrité.</strong> Toute personne qui a un conflit d&apos;intérêts avec une entreprise candidate se retire de
                l&apos;évaluation. Toute tentative de corruption entraîne l&apos;exclusion de l&apos;entreprise.
              </>,
            ]}
          />
        </Sub>

        <Sub title="Qui peut répondre ?">
          <Prose>
            <p>
              Toute entreprise ou tout prestataire régulièrement constitué en République démocratique du Congo, qui remplit les conditions
              fixées dans le dossier de chaque appel. Les MPME et les start-up de toutes les provinces sont encouragées à répondre. Les
              consultants individuels peuvent répondre aux appels qui le prévoient.
            </p>
            <p>
              Les MPME inscrites sur la plateforme du Programme sont informées de la publication des appels qui correspondent à leur
              secteur.
            </p>
          </Prose>
        </Sub>

        <Sub title="Comment répondre" muted>
          <Steps
            items={[
              <>Consultez l&apos;avis dans le bloc « Appels en cours » et téléchargez gratuitement le dossier.</>,
              <>
                Posez vos questions par écrit à <Email address={EMAIL_APPELS_OFFRES} />, avant la date limite des questions. Les réponses
                sont publiées sur cette page pour tous les candidats.
              </>,
              <>Préparez votre offre : documents administratifs, offre technique et offre financière, selon le dossier.</>,
              <>
                Déposez votre offre avant la date et l&apos;heure limites (heure de Kinshasa), selon le mode indiqué dans l&apos;avis. Les
                offres en retard ne sont pas examinées.
              </>,
              <>Évaluation : les offres sont examinées par une commission, selon les critères publiés dans le dossier.</>,
              <>Résultats : l&apos;entreprise retenue est informée, les autres candidats aussi, et le résultat est publié sur cette page.</>,
            ]}
          />
        </Sub>

        <Sub title="Les documents généralement demandés">
          <BulletList
            items={[
              "Registre du commerce et du crédit mobilier (RCCM) et identification nationale.",
              "Numéro d'impôt et attestation fiscale en cours de validité.",
              "Références de prestations similaires.",
              "Offre technique et offre financière, selon le modèle du dossier.",
            ]}
          />
          <Prose className="mt-6">
            <p>
              La liste exacte figure dans chaque dossier. Elle peut être allégée pour les demandes de cotation et pour les MPME.
            </p>
          </Prose>
        </Sub>

        <Sub title="Réclamations" muted>
          <Prose>
            <p>
              Un candidat qui estime avoir été lésé peut adresser une réclamation écrite, motivée, dans les délais indiqués dans l&apos;avis
              d&apos;attribution. Elle est examinée par une personne qui n&apos;a pas participé à l&apos;évaluation, et une réponse écrite
              lui est donnée.
            </p>
          </Prose>
        </Sub>

        <Sub title="Appels en cours" id="appels-en-cours">
          <PublicationsBlock
            rubrique="ACHATS"
            anchor={ANCHOR_ACHATS}
            items={appels}
            filters={filtersB}
            otherParams={blockParams("a", filtersA)}
            paramPrefix="b"
            emptyMessage="Aucun appel d'offres en cours pour le moment. Inscrivez votre entreprise sur la plateforme pour être informée des prochains appels de votre secteur."
          />
          <div className="mt-8">
            <Callout title="Règle du Programme" tone="accent">
              <p>
                Les dossiers et la participation sont gratuits. Le Programme ne demande jamais d&apos;argent pour obtenir un dossier, être
                informé d&apos;un appel ou remporter un marché. Personne n&apos;est autorisé à en demander en son nom.
              </p>
              <p>
                Si quelqu&apos;un vous le propose, ne payez pas et signalez-le au <Phone />.
              </p>
            </Callout>
          </div>
        </Sub>

        <Sub title="Contact" muted>
          <Prose>
            <p>
              Adresse dédiée aux appels d&apos;offres : <Email address={EMAIL_APPELS_OFFRES} />
            </p>
            <p>
              Incubateur Génération Contenu Local (IGCL-ASBL), Boulevard Sendwe n° 5058, Kalamu, Kinshasa · <Phone />
            </p>
          </Prose>
        </Sub>
      </div>

      {/* PARTIE C : note GCL-SITE-2026-11-RIT, chapitre 1. Annonces courtes ; le dépôt se fait sur la page de chaque appel. */}
      <div id={ANCHOR_CANDIDATURES} className="gcl-sections scroll-mt-20">
        <PartHeader letter="C" title="Appels à candidatures" lead="Les appels ouverts du Programme">
          <p>
            Chaque appel est présenté sur sa page, qui précise les conditions et permet de déposer la candidature en ligne.
          </p>
        </PartHeader>

        <Sub title="Appels en cours" id="appels-a-candidatures-en-cours">
          <ul className="space-y-5" data-testid="appels-a-candidatures">
            {APPELS_A_CANDIDATURES.map((appel) => (
              <li key={appel.id} data-appel={appel.id} className="rounded-lg border border-border bg-surface p-6">
                <h4 className="font-display text-xl font-semibold text-heading">{appel.title}</h4>
                {appel.reference && <p className="mt-1 text-sm text-muted-foreground">Référence {appel.reference}</p>}
                <dl className="mt-4 grid gap-x-6 gap-y-2 text-[1.0625rem] leading-[1.6] sm:grid-cols-[auto_1fr]">
                  <dt className="font-semibold text-foreground">Public</dt>
                  <dd className="text-foreground/90">{appel.public}</dd>
                  {appel.dates.map((d) => (
                    <Fragment key={d.label}>
                      <dt className="font-semibold text-foreground">{d.label}</dt>
                      <dd className="text-foreground/90">{d.value}</dd>
                    </Fragment>
                  ))}
                </dl>
                {appel.note && <p className="mt-3 text-sm text-muted-foreground">{appel.note}</p>}
                <Link
                  href={appel.href}
                  className="focus-ring mt-5 inline-flex min-h-11 items-center rounded-md bg-cta px-5 py-2.5 text-[0.9375rem] font-semibold text-cta-foreground hover:bg-cta-hover"
                >
                  {appel.linkLabel}
                </Link>
              </li>
            ))}
          </ul>
        </Sub>
      </div>
    </>
  );
}
