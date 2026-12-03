import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import { serverApi } from "@/lib/server-api";
import {
  EMAIL_CARRIERE,
  formatDeadline,
  formatSize,
  type Publication,
} from "@/lib/appels-offres";
import {
  ANCHOR_FORMULAIRE,
  ANCHOR_OFFRES,
  CARRIERES_PATH,
  FRAUD_PHONE,
  PARCOURS_ETUDIANT_PATH,
  SIGNALER_PATH,
  TRANSPARENCE_PATH,
  type OffreOuverte,
} from "@/lib/carrieres";
import {
  BulletList,
  Callout,
  PageHero,
  Prose,
  PullQuote,
  Section,
} from "@/components/public/ui";
import { CandidatureForm } from "@/components/carrieres/candidature-form";
import { SideIllustration } from "@/components/public/visuels";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/**
 * Page « Carrières et engagement » (note GCL-SITE-2026-11-CAR du 18 novembre 2026) : texte de la section 1 repris à
 * l'identique ([H1], [H2], [Encadré], [Bouton] = mise en forme). Les offres en cours sont les publications CARRIERES de
 * la page « Appels d'offres » (administration /admin/appels-d-offres) ; le formulaire enregistre la candidature dans
 * l'espace réservé à l'équipe de recrutement (/admin/carrieres).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Carrières et engagement",
  description:
    "Emplois, stages et volontariat au Programme Génération Contenu Local : offres en cours, candidatures spontanées, Corps des Pionniers GCL et formulaire de candidature en ligne.",
  path: CARRIERES_PATH,
});

type SearchParams = Record<string, string | string[] | undefined>;

const link =
  "font-medium text-primary underline underline-offset-2 [overflow-wrap:anywhere]";

function Email({ address }: { address: string }) {
  return (
    <a href={`mailto:${address}`} className={link}>
      {address}
    </a>
  );
}

/** `null` : l'API n'a pas répondu (à ne pas confondre avec « aucune offre »). */
async function loadOffres(): Promise<Publication[] | null> {
  try {
    return await serverApi<Publication[]>(
      "/appels-d-offres?rubrique=CARRIERES&statut=EN_COURS",
    );
  } catch {
    return null;
  }
}

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1 text-[0.9375rem] font-medium text-foreground [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  );
}

function OffresEnCours({ offres }: { offres: Publication[] | null }) {
  if (!offres) {
    return <ServiceUnavailable>Les offres en cours sont momentanément indisponibles.</ServiceUnavailable>;
  }
  if (offres.length === 0) {
    return (
      <p
        className="max-w-3xl rounded-lg border border-dashed border-border p-6 text-base text-foreground/90"
        data-testid="offres-vide"
      >
        Aucune offre publiée pour le moment. Les candidatures spontanées sont
        ouvertes.
      </p>
    );
  }
  return (
    <ul className="max-w-4xl space-y-5" data-testid="offres-en-cours">
      {offres.map((p) => (
        <li key={p.id}>
          <article
            className="relative overflow-hidden rounded-lg border border-border bg-surface p-6"
            data-reference={p.reference}
          >
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-kicker">
              {p.typeLabel}
            </span>
            <h3 className="mt-2 font-display text-lg font-bold leading-snug text-foreground">
              {p.objet}
            </h3>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              <Fact label="Entité">{p.entiteLabel || "IGCL-ASBL"}</Fact>
              <Fact label="Service">{p.service || "-"}</Fact>
              <Fact label="Zone">{p.zoneLabel || "-"}</Fact>
              <Fact label="Date limite">
                {p.dateLimiteDepot
                  ? formatDeadline(p.dateLimiteDepot)
                  : "Aucune"}
              </Fact>
              <Fact label="Référence">{p.reference}</Fact>
            </dl>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href={`${CARRIERES_PATH}?offre=${p.id}#${ANCHOR_FORMULAIRE}`}
                className="focus-ring inline-flex min-h-11 items-center rounded-md bg-cta px-5 py-2.5 text-[0.9375rem] font-semibold text-cta-foreground hover:bg-cta-hover"
              >
                Postuler à cette offre
              </Link>
              {p.dossier && (
                <a
                  href={p.dossier.url}
                  download
                  className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-foreground/25 px-5 py-2.5 text-[0.9375rem] font-semibold text-foreground hover:border-foreground/60 hover:bg-foreground/[0.04]"
                >
                  <Download aria-hidden className="h-4 w-4" />
                  {p.dossier.libelle}
                  <span className="text-sm font-normal text-muted-foreground">
                    ({formatSize(p.dossier.tailleOctets)})
                  </span>
                </a>
              )}
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}

export default async function CarrieresPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const offreParam = Array.isArray(params.offre)
    ? params.offre[0]
    : params.offre;
  const offres = await loadOffres();
  const ouvertes: OffreOuverte[] = (offres ?? []).map((p) => ({
    id: p.id,
    reference: p.reference,
    objet: p.objet,
    typePublication: p.typePublication,
  }));

  return (
    <>
      <PageHero
        title="Carrières et engagement"
        lead="Rejoindre les bâtisseurs du contenu local — Emplois · Stages · Volontariat"
        intro={
          <>
            <p className="font-display text-xl font-semibold text-heading">
              « Le Congo se construira avec ses propres talents. Venez en être.
              »
            </p>
            <p>
              Le Programme Génération Contenu Local (GCL) est une initiative
              privée d&apos;intérêt public. Il relie les grandes entreprises, la
              recherche universitaire et les jeunes entrepreneurs, pour que la
              valeur produite sur le sol congolais profite d&apos;abord aux
              Congolais. Il s&apos;appuie sur la loi n° 26/018 relative au
              contenu local, sur la loi n° 26/017 relative à la sous-traitance
              et, pour son volet recherche, sur la loi n° 26/031 relative à la
              recherche scientifique, technologique et à l&apos;innovation.
            </p>
            <p>
              Le Programme agit à l&apos;échelle nationale, dans ses cinq zones
              : Zone Orientale, Espace Katanga, Kivu, Espace Grand Kasaï et
              Espace Congo Ouest.
            </p>
          </>
        }
      />

      <div className="container space-y-8 py-12">
        <Callout title="Candidatures spontanées ouvertes" tone="primary">
          <p>
            Dans le cadre du lancement du Corps des Pionniers GCL, nous recevons
            dès maintenant les candidatures spontanées pour les trois volets :
            emplois, stages et volontariat. Envoyez votre dossier par le{" "}
            <a href={`#${ANCHOR_FORMULAIRE}`} className={link}>
              formulaire ci-dessous
            </a>{" "}
            ou à <Email address={EMAIL_CARRIERE} />.
          </p>
        </Callout>
        <Prose>
          <p>
            <strong>Qui recrute ?</strong> L&apos;Incubateur Génération Contenu
            Local (IGCL-ASBL) conduit l&apos;ensemble des recrutements du
            Programme, y compris pour GCL Group SAS. Chaque offre précise
            l&apos;entité et le service auxquels le poste est rattaché.
          </p>
        </Prose>
      </div>

      <div className="gcl-sections">
        <Section title="Pourquoi nous rejoindre">
          <BulletList
            items={[
              <>
                <strong>Un impact national direct :</strong> chaque mission
                contribue à garder la valeur ajoutée au Congo et à créer des
                emplois durables.
              </>,
              <>
                <strong>Le terrain :</strong> vous travaillez avec des grandes
                entreprises, des MPME, des chercheurs et des communautés de tout
                le pays.
              </>,
              <>
                <strong>Le mérite :</strong> ni rente, ni complaisance. Seuls
                comptent la compétence, la rigueur et les résultats.
              </>,
              <>
                <strong>La formation continue :</strong> vous êtes formé aux
                méthodes du Programme (diagnostic selon l&apos;Indice de Valeur
                Partagée, accompagnement des MPME, normes QHSE, gestion de
                projet).
              </>,
              <>
                <strong>Le soin de la personne :</strong> comme tous les
                bénéficiaires, les membres de l&apos;équipe ont accès à la
                cellule d&apos;écoute du Programme, gratuite et confidentielle.
              </>,
            ]}
          />
        </Section>

        <Section title="Volet 1 — Emplois" muted illustration={<SideIllustration name="carte-rdc" />}>
          <Prose>
            <p>
              Nous recrutons des profils qualifiés dans les pôles suivants :
            </p>
          </Prose>
          <BulletList
            className="mt-5"
            items={[
              <>
                <strong>Diagnostic et conformité :</strong> analystes du
                diagnostic des MPME selon l&apos;Indice de Valeur Partagée
                (IVP), vérification de la propriété réelle des MPME, conformité
                aux lois sur le contenu local et la sous-traitance.
              </>,
              <>
                <strong>
                  Financement des MPME et Cash-Flow Direct (GCL Group SAS) :
                </strong>{" "}
                analystes des risques, gestionnaires d&apos;opérations sur
                comptes séquestres, juristes en droit des affaires OHADA. Le
                service Cash-Flow Direct ouvre le 31 décembre 2027.
              </>,
              <>
                <strong>Accompagnement des MPME :</strong> consultants QHSE,
                ingénieurs méthodes, spécialistes de la chaîne
                d&apos;approvisionnement, chargés du référencement des MPME
                auprès des grandes entreprises.
              </>,
              <>
                <strong>Recherche et innovation :</strong> chargés du
                Mémoire-projet d&apos;entreprise et de la Triade
                d&apos;Innovation, chefs de projet en transfert de technologie.
              </>,
              <>
                <strong>
                  Foi et Prospérité et mobilisation des communautés :
                </strong>{" "}
                coordinateurs des communautés partenaires, chargés du suivi des
                projets de fidèles.
              </>,
              <>
                <strong>Plateforme numérique et données :</strong> développeurs,
                analystes de données, administrateurs de systèmes.
              </>,
            ]}
          />
          <h3 className="mt-10 font-display text-xl font-semibold text-heading">
            Comment se passe le recrutement
          </h3>
          <ol className="mt-4 max-w-[65ch] list-decimal space-y-3 pl-6 text-[1.0625rem] leading-[1.7] text-foreground/90 marker:font-semibold marker:text-kicker">
            <li className="pl-1">
              Dépôt de la candidature : CV et lettre de motivation.
            </li>
            <li className="pl-1">
              Étude de cas pratique, à rendre sous 72 heures.
            </li>
            <li className="pl-1">Entretien devant un jury de recrutement.</li>
          </ol>
        </Section>

        <Section id={ANCHOR_OFFRES} title="Offres en cours">
          <OffresEnCours offres={offres} />
        </Section>

        <Section title="Volet 2 — Stages" muted>
          <h3 className="font-display text-xl font-semibold text-heading">
            A. Stages académiques et professionnels (3 à 6 mois)
          </h3>
          <BulletList
            className="mt-4"
            items={[
              <>
                <strong>Pour qui :</strong> étudiants et jeunes diplômés de
                toutes les universités et de tous les instituts supérieurs du
                pays, ainsi que de la diaspora — notamment ingénieurs,
                chimistes, informaticiens, économistes, juristes et
                communicants.
              </>,
              <>
                <strong>La mission :</strong> intégrer une équipe opérationnelle
                sur des missions réelles, par exemple le diagnostic de MPME
                sous-traitantes, la modélisation financière, l&apos;appui au
                référencement des MPME ou la logistique des événements.
              </>,
              <>
                <strong>Ce que vous recevez :</strong> l&apos;encadrement
                d&apos;un mentor du Programme ; une attestation de stage
                numérique, vérifiable en ligne ; une collation pendant vos jours
                de présence.
              </>,
            ]}
          />
          <Prose className="mt-5">
            <p>Les stages ne donnent pas lieu à une indemnité.</p>
          </Prose>
          <h3 className="mt-10 font-display text-xl font-semibold text-heading">
            B. Le Mémoire-projet d&apos;entreprise
          </h3>
          <Prose className="mt-4">
            <p>
              Vous êtes finaliste et votre travail de fin d&apos;études peut
              résoudre un problème industriel concret ? Le Mémoire-projet
              d&apos;entreprise transforme votre recherche en projet
              d&apos;entreprise. Il s&apos;inscrit dans la Triade
              d&apos;Innovation : l&apos;étudiant-chercheur, son encadreur
              scientifique et le laboratoire de son université. Ses sujets sont
              organisés autour des douze guichets sectoriels du Programme.
            </p>
            <p>
              Les candidatures au Mémoire-projet se font dans le{" "}
              <Link href={PARCOURS_ETUDIANT_PATH} className={link}>
                parcours étudiant de la plateforme
              </Link>
              .
            </p>
          </Prose>
        </Section>

        <Section title="Volet 3 — Le Corps des Pionniers GCL (volontariat)">
          <Prose>
            <p>
              Vous êtes professionnel, chercheur, cadre de la diaspora ou jeune
              diplômé, et vous voulez donner un peu de votre temps au contenu
              local ? Rejoignez le Corps des Pionniers GCL, lancé cette année.
            </p>
          </Prose>
          <BulletList
            className="mt-5"
            items={[
              <>
                <strong>Mentorat :</strong> accompagner 2 à 4 heures par semaine
                une MPME, un porteur de Mémoire-projet ou un fidèle entrepreneur
                de Foi et Prospérité.
              </>,
              <>
                <strong>Relais Campus :</strong> animer des séances
                d&apos;information dans les universités et les instituts, en
                lien avec le Campus Tour, gratuit pour tous les établissements.
              </>,
              <>
                <strong>Expertise à distance :</strong> participer à des groupes
                d&apos;experts sur la production locale de biens
                aujourd&apos;hui importés (chimie, plasturgie, numérique,
                énergie).
              </>,
              <>
                <strong>Sensibilisation :</strong> rédiger des articles, animer
                les réseaux du Programme et faire connaître la loi sur le
                contenu local.
              </>,
            ]}
          />
          <Prose className="mt-5">
            <p>
              <strong>Reconnaissance :</strong> chaque Pionnier reçoit une
              Attestation d&apos;engagement volontaire GCL, numérique, avec QR
              code, signature et sceau électroniques, et accède au réseau des
              partenaires du Programme.
            </p>
          </Prose>
        </Section>

        <Section id={ANCHOR_FORMULAIRE} title="Formulaire de candidature" muted>
          <CandidatureForm offres={ouvertes} offreInitiale={offreParam} />
          <Prose className="mt-8">
            <p>
              Vous pouvez aussi écrire à <Email address={EMAIL_CARRIERE} />.
            </p>
          </Prose>
        </Section>

        <Section title="Nos engagements envers les candidats">
          <BulletList
            items={[
              <>Accusé de réception de toute candidature complète.</>,
              <>
                Réponse sous quinze jours ouvrés pour les candidatures à une
                offre publiée. Les candidatures spontanées sont conservées douze
                mois dans notre vivier, et nous vous contactons dès qu&apos;une
                mission correspond à votre profil.
              </>,
              <>
                Une sélection fondée sur les compétences, sans favoritisme ni
                discrimination liée au sexe, à la religion, à l&apos;origine ou
                au handicap.
              </>,
              <>
                <strong>Aucun frais, jamais :</strong> le Programme ne demande
                aucune somme d&apos;argent pour un recrutement, un stage ou une
                inscription. Toute demande de ce type est une fraude :
                signalez-la sur la page «{" "}
                <Link href={TRANSPARENCE_PATH} className={link}>
                  Transparence et équité
                </Link>{" "}
                » (formulaire «{" "}
                <Link href={SIGNALER_PATH} className={link}>
                  Signaler une sollicitation suspecte
                </Link>{" "}
                ») ou au{" "}
                <a
                  href={FRAUD_PHONE.href}
                  className={`${link} whitespace-nowrap`}
                >
                  {FRAUD_PHONE.display}
                </a>
                .
              </>,
            ]}
          />
        </Section>
      </div>

      <section className="tone-ink relative overflow-clip py-16 sm:py-20">
        <div className="container relative space-y-6">
          <PullQuote className="text-foreground">
            « Le destin industriel du Congo ne sera pas importé. Il sera conçu,
            bâti et défendu par ses propres talents. »
          </PullQuote>
          <p className="text-sm text-foreground/80">
            Génération Contenu Local est une initiative portée par
            l&apos;Incubateur Génération Contenu Local.
          </p>
        </div>
      </section>
    </>
  );
}
