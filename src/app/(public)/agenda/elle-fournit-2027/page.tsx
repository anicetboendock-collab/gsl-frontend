import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import {
  ELLE_FOURNIT_CANDIDATURE,
  elleFournitAvec,
  elleFournitPresentation,
  elleFournitWindow,
} from "@/lib/agenda-programme";
import { CELLULE_ECOUTE } from "@/lib/ecoute";
import { EF_PATHS } from "@/lib/elle-fournit-public";
import { resourceCodeHref } from "@/lib/resource-codes";
import { BulletList, Callout, CtaLink, CtaRow, DataTable, H3, PageHero, Prose, Section } from "@/components/public/ui";
import { EventFacts, PosterGallery, type Poster } from "@/components/public/event-page";

/**
 * Page du Bootcamp Elle Fournit 2027 (SheSupplies Bootcamp) : adresse stable imprimée dans les QR codes des affiches.
 * Présentation : texte 6.1 de la note GCL-SITE-2026-11-TRA (le nom de l'ARMP ne s'affiche qu'après confirmation :
 * interrupteur dans lib/agenda-programme.ts). Contenu de l'appel : appel à candidatures GCL-EF-2027-AC, sans son
 * encadré « Point à valider » final (nombre total de places non publié). Aucun budget, aucun TDR.
 *
 * Le bouton « Candidater » mène au formulaire « Elle Fournit 2027 » de l'espace de la candidate ; il n'est affiché
 * que pendant la période de candidature (20 novembre 2026 au 5 février 2027 à 23 h 59, heure de Kinshasa).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Bootcamp Elle Fournit 2027 (SheSupplies Bootcamp)",
  description:
    "Kolwezi, du 8 au 12 mars 2027, et Kinshasa, du 29 au 31 mars 2027 : cinq jours d'ateliers et de rencontres d'affaires pour que les femmes deviennent fournisseurs des grands acheteurs. Candidatures en ligne du 20 novembre 2026 au 5 février 2027.",
  path: "/agenda/elle-fournit-2027",
});

const AFFICHES = "/telechargements/affiches";
const POSTERS: Poster[] = [
  {
    id: "kolwezi",
    title: "Affiche de l'édition de Kolwezi",
    alt: "Affiche du Bootcamp Elle Fournit 2027 à Kolwezi, Lualaba, du 8 au 12 mars 2027 : « La femme n'est pas seulement bénéficiaire de l'économie : elle en est fournisseur. »",
    png: `${AFFICHES}/Affiche_Elle_Fournit_2027_Kolwezi_web.png`,
    pdf: `${AFFICHES}/Affiche_Elle_Fournit_2027_Kolwezi_A3.pdf`,
    width: 1485,
    height: 2100,
  },
  {
    id: "kinshasa",
    title: "Affiche de l'édition de Kinshasa",
    alt: "Affiche du Bootcamp Elle Fournit 2027, édition de Kinshasa, du 29 au 31 mars 2027 : « De Kolwezi à Kinshasa, les femmes congolaises deviennent fournisseurs. »",
    png: `${AFFICHES}/Affiche_Elle_Fournit_2027_Kinshasa_web.png`,
    pdf: `${AFFICHES}/Affiche_Elle_Fournit_2027_Kinshasa_A3.pdf`,
    width: 1485,
    height: 2100,
  },
  {
    id: "trilingue",
    title: "Affiche trilingue (français, anglais, chinois)",
    alt: "Affiche trilingue du Bootcamp Elle Fournit 2027 à Kolwezi, du 8 au 12 mars 2027, en français, en anglais et en chinois.",
    png: `${AFFICHES}/Affiche_Elle_Fournit_2027_trilingue_web.png`,
    pdf: `${AFFICHES}/Affiche_Elle_Fournit_2027_trilingue_A3.pdf`,
    width: 1485,
    height: 2101,
  },
];

const APPEL = resourceCodeHref("GCL-EF-2027-AC");
const FORMULAIRE = resourceCodeHref("GCL-EF-2027-FC");

function Documents() {
  return (
    <>
      <CtaLink href={APPEL} variant="outline">
        Télécharger l&apos;appel
      </CtaLink>
      <CtaLink href={FORMULAIRE} variant="outline">
        Télécharger le modèle de formulaire
      </CtaLink>
    </>
  );
}

function Candidature() {
  const state = elleFournitWindow();
  return (
    <div data-candidature={state}>
      {state === "ouvert" && (
        <p className="text-base font-medium text-foreground">
          Les candidatures sont ouvertes jusqu&apos;au vendredi 5 février 2027 à 23 h 59 (heure de Kinshasa), uniquement en ligne.
        </p>
      )}
      {state === "avant" && (
        <p className="text-base font-medium text-foreground">
          Les candidatures s&apos;ouvrent le vendredi 20 novembre 2026 et se clôturent le vendredi 5 février 2027 à 23 h 59
          (heure de Kinshasa), uniquement en ligne.
        </p>
      )}
      {state === "clos" && (
        <p className="text-base font-medium text-foreground">
          Les candidatures sont closes depuis le vendredi 5 février 2027 à 23 h 59 (heure de Kinshasa).
        </p>
      )}
      <CtaRow className="mt-6">
        {state === "ouvert" && (
          <CtaLink href={ELLE_FOURNIT_CANDIDATURE} arrow>
            Candidater
          </CtaLink>
        )}
        <Documents />
      </CtaRow>
    </div>
  );
}

export default function ElleFournitPage() {
  const [kolwezi, kinshasa] = elleFournitPresentation();
  return (
    <>
      <PageHero
        eyebrow="Agenda des événements"
        title="Bootcamp Elle Fournit 2027"
        lead={`SheSupplies Bootcamp. « Acheteurs publics et privés : ouvrir vos achats aux entreprises de femmes et au contenu local », ${elleFournitAvec()}.`}
        intro={
          <>
            <p>{kolwezi}</p>
            <p>{kinshasa}</p>
          </>
        }
      >
        {/* Note GCL-SITE-2026-11-EF : la page du parcours Elle Fournit (/elle-fournit) ; cette adresse, déjà imprimée, reste en ligne. */}
        <p className="mb-6 rounded-lg bg-primary/[0.06] px-4 py-3 text-base text-foreground" data-testid="lien-elle-fournit">
          Tout le parcours Elle Fournit (candidature, acheteurs, partenaires, Indice Genre) :{" "}
          <Link href={EF_PATHS.fr.accueil} className="font-semibold text-primary underline underline-offset-4">
            découvrir la page Elle Fournit
          </Link>
        </p>
        <Candidature />
      </PageHero>

      <Section id="editions" title="Deux éditions, au choix">
        <div className="grid max-w-4xl gap-6 md:grid-cols-2">
          <div id="kolwezi" className="scroll-mt-24">
            <H3>Kolwezi : Bootcamp Elle Fournit 2027</H3>
            <EventFacts
              className="mt-4 sm:grid-cols-1"
              facts={[
                { kind: "date", label: "Dates", value: "Du lundi 8 au vendredi 12 mars 2027" },
                { kind: "lieu", label: "Lieu", value: "Kolwezi, Lualaba (salle à préciser)" },
              ]}
            />
            <p className="mt-4 text-base leading-relaxed text-foreground/90">
              En marge de la Journée internationale des droits des femmes. L&apos;édition de Kolwezi (cinq jours) réunit les
              grands acheteurs miniers, industriels et publics du Lualaba.
            </p>
          </div>
          <div id="kinshasa" className="scroll-mt-24">
            <H3>Kinshasa : édition de clôture du mois de la femme</H3>
            <EventFacts
              className="mt-4 sm:grid-cols-1"
              facts={[
                { kind: "date", label: "Dates", value: "Du lundi 29 au mercredi 31 mars 2027" },
                { kind: "lieu", label: "Lieu", value: "Kinshasa (salle à préciser)" },
              ]}
            />
            <p className="mt-4 text-base leading-relaxed text-foreground/90">
              L&apos;édition de Kinshasa (trois jours), qui clôt le mois de la femme, réunit les acheteurs de la capitale
              (sièges des entreprises publiques, banques, télécommunications, grandes entreprises, ministères) et présente le
              bilan de Kolwezi.
            </p>
          </div>
        </div>
        <Prose className="mt-8">
          <p>
            Vous indiquez votre choix dans le formulaire : Kolwezi, Kinshasa ou les deux ; une même candidate peut être
            retenue pour les deux.
          </p>
        </Prose>
      </Section>

      <Section title="L'essentiel" muted>
        <DataTable
          caption="L'essentiel du Bootcamp Elle Fournit 2027"
          headers={["", "Bootcamp Elle Fournit 2027"]}
          rows={[
            [
              "Pour qui",
              "Les entreprises congolaises dirigées par des femmes, et les jeunes femmes entrepreneures de 18 à 35 ans, qui veulent devenir fournisseurs des grands acheteurs publics et privés",
            ],
            [
              "Quoi",
              "Cinq jours de préparation, d'ateliers, de rencontres d'affaires avec les directeurs des achats et des approvisionnements, et de visites des pavillons internationaux",
            ],
            [
              "Quand",
              "Kolwezi : du lundi 8 au vendredi 12 mars 2027, en marge de la Journée internationale des droits des femmes. Kinshasa : du lundi 29 au mercredi 31 mars 2027, pour la clôture du mois de la femme",
            ],
            [
              "Où",
              "Kolwezi (province du Lualaba) et Kinshasa : vous choisissez l'édition à laquelle vous souhaitez participer, ou les deux",
            ],
            [
              "Coût",
              "Gratuit pour les entreprises sélectionnées. Le transport et l'hébergement des candidates qui ne résident pas dans la province de l'édition choisie sont à leur charge",
            ],
            [
              "Comment candidater",
              "Sur la plateforme generationcontenulocal.cd, du vendredi 20 novembre 2026 au vendredi 5 février 2027, uniquement en ligne",
            ],
            ["Résultats", "Au plus tard le vendredi 19 février 2027"],
          ]}
        />
        <div className="mt-8">
          <Callout title="La candidature et la participation sont gratuites" tone="primary">
            <p>
              Le Programme ne vous demandera jamais d&apos;argent pour être sélectionnée, pour obtenir un rendez-vous
              d&apos;affaires ou pour participer. Personne n&apos;est autorisé à en demander en son nom. Si quelqu&apos;un vous le
              propose, ne payez pas et signalez-le sur la plateforme.
            </p>
          </Callout>
        </div>
      </Section>

      <Section title="Pourquoi ce Bootcamp ?">
        <Prose>
          <p>
            Les mines, les industries, les administrations et les entreprises publiques du Lualaba et de Kinshasa achètent
            chaque jour des biens et des services : équipements de protection, uniformes, consommables, restauration,
            nettoyage, transport, maintenance, fournitures, produits agricoles, services administratifs. Très peu de ces
            achats vont aujourd&apos;hui à des entreprises dirigées par des femmes.
          </p>
          <p>
            La loi n° 26/018 du 30 juin 2026 relative au contenu local fait de la promotion équitable de la femme un principe
            du contenu local et demande à chaque entreprise d&apos;en rendre compte dans son plan du contenu local. Les
            acheteurs cherchent donc des entreprises de femmes fiables, préparées et capables de livrer.
          </p>
          <p>
            Le Bootcamp Elle Fournit vous prépare à saisir ces opportunités et vous met en relation directe avec ceux qui
            achètent. La femme n&apos;est pas seulement bénéficiaire de l&apos;économie : elle en est fournisseur.
          </p>
        </Prose>
      </Section>

      <Section id="categories" title="Qui peut candidater ?" muted>
        <Prose>
          <p>Deux catégories sont ouvertes.</p>
        </Prose>
        <div className="mt-6">
          <DataTable
            caption="Catégories de candidature"
            headers={["Catégorie", "Conditions"]}
            rows={[
              [
                "A. Entreprises de femmes",
                "Entreprise congolaise légalement constituée, en activité depuis au moins un an, qui répond à la définition de l'entreprise de femmes ci-dessous, et capable de fournir un bien ou un service à un acheteur professionnel",
              ],
              [
                "B. Jeunes femmes entrepreneures",
                "Femme de 18 à 35 ans à qui appartient une activité ou une entreprise de moins de deux ans, déclarée ou en cours de formalisation, qu'elle dirige et contrôle elle-même ; avec un produit ou un service déjà vendu à des clients",
              ],
            ]}
          />
        </div>
        <H3 className="mt-10">Qu&apos;est-ce qu&apos;une entreprise de femmes ?</H3>
        <Prose className="mt-3">
          <p>
            En cohérence avec l&apos;accord international ISO IWA 34:2021 sur l&apos;entrepreneuriat féminin, le Programme retient
            l&apos;entreprise qui remplit les quatre conditions à la fois :
          </p>
        </Prose>
        <ol className="mt-4 max-w-[65ch] list-decimal space-y-2 pl-6 text-[1.0625rem] leading-[1.7] text-foreground/90">
          <li>Propriété : une ou plusieurs femmes détiennent au moins 51 % du capital et des droits de vote ;</li>
          <li>Direction : la dirigeante principale (gérante, directrice générale ou équivalent) est une femme ;</li>
          <li>Contrôle : cette dirigeante prend réellement les décisions et signe les contrats et les comptes ;</li>
          <li>
            Indépendance : l&apos;entreprise n&apos;est pas contrôlée de fait par une autre entreprise ou une autre personne, par
            un prêt, un contrat ou un accord de gestion.
          </li>
        </ol>
        <Prose className="mt-6">
          <p>
            Les places de chaque édition sont réparties à parts égales entre les deux catégories : 50 % pour la catégorie A et
            50 % pour la catégorie B. Les places non pourvues dans une catégorie peuvent être reportées sur l&apos;autre.
          </p>
          <p>Dans les deux catégories, la candidate doit :</p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            "être de nationalité congolaise et âgée d'au moins 18 ans ;",
            "être inscrite sur la plateforme Génération Contenu Local ;",
            "pouvoir participer à toute l'édition choisie : les cinq jours à Kolwezi ou les trois jours à Kinshasa. Les candidates qui ne résident pas dans la province de l'édition choisie prennent en charge leur transport et leur hébergement ;",
            "fournir des informations sincères et vérifiables.",
          ]}
        />
        <Prose className="mt-6">
          <p>
            Une même entreprise ne présente qu&apos;une seule candidature. Les candidates de toutes les provinces sont les
            bienvenues ; une attention particulière est portée aux entreprises du Lualaba et du Haut-Katanga pour l&apos;édition
            de Kolwezi, et à celles de Kinshasa et des provinces de l&apos;Ouest pour l&apos;édition de Kinshasa.
          </p>
          <p>
            Pas de prête-nom. La dirigeante doit réellement diriger et contrôler l&apos;entreprise, et des femmes doivent en
            détenir au moins 51 %. Une entreprise qui présente une femme comme dirigeante sans qu&apos;elle en ait le contrôle
            est exclue, de même que toute candidature contenant une fausse déclaration.
          </p>
        </Prose>
      </Section>

      <Section title="Les secteurs recherchés">
        <Prose>
          <p>
            Les candidatures sont ouvertes à tous les secteurs. Les acheteurs ont déjà exprimé des besoins fréquents dans les
            domaines suivants, qui seront précisés sur la plateforme d&apos;ici fin janvier 2027 :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            "équipements de protection individuelle, uniformes et textiles ;",
            "restauration, traiteur, produits agricoles et agroalimentaires ;",
            "nettoyage, entretien, blanchisserie, gestion des déchets ;",
            "transport de personnes et de marchandises, logistique ;",
            "fournitures de bureau, consommables, imprimerie ;",
            "petite maintenance, électricité, plomberie, menuiserie, soudure ;",
            "matériaux de construction, briques, pavés ;",
            "services administratifs, informatiques, communication, événementiel.",
          ]}
        />
      </Section>

      <Section title="Ce que vous gagnez" muted>
        <BulletList
          items={[
            "Une préparation : ce qu'attend un grand acheteur, comment constituer votre dossier fournisseur, comment répondre à une consultation, comment fixer votre prix.",
            "Des rendez-vous d'affaires préprogrammés avec les directeurs des achats et des approvisionnements, à partir des besoins qu'ils publient sur la plateforme.",
            "Les pavillons internationaux Chine, États-Unis et Union européenne, dans les deux villes, sous réserve de leur confirmation : rencontres avec les acheteurs des entreprises de ces pays présentes en RDC, et découverte de leurs programmes d'appui aux femmes.",
            "Deux ateliers pratiques : « Être en règle pour fournir » (obligations fiscales, douanières et administratives) et « Financer et garantir ses premiers marchés ».",
            "Un suivi après le Bootcamp : accompagnement de vos premières démarches auprès des acheteurs, et accès au parcours MPME du Programme.",
            "Un réseau de femmes fournisseurs et de partenaires.",
            `La cellule d'écoute du Programme, gratuite et confidentielle, sur WhatsApp au ${CELLULE_ECOUTE.phone}, 24 heures sur 24.`,
          ]}
        />
      </Section>

      <Section id="selection" title="Comment se déroule la sélection ?">
        <Prose>
          <p>Les candidatures sont examinées par un comité de sélection du Programme, selon les critères suivants.</p>
        </Prose>
        <div className="mt-6">
          <DataTable
            caption="Critères de sélection"
            headers={["Critère", "Points"]}
            rows={[
              ["Capacité réelle à fournir : produits ou services, volumes, délais, équipements, personnel", "30"],
              ["Adéquation avec les besoins publiés par les acheteurs", "25"],
              ["Existence légale et régularité de l'entreprise", "15"],
              ["Qualité, sécurité et références clients", "15"],
              ["Motivation et projet de développement", "15"],
              ["Total", "100"],
            ]}
          />
        </div>
        <Prose className="mt-6">
          <p>
            Le critère « Existence légale et régularité » tient compte du quitus fiscal, de l&apos;affiliation à la CNSS et de
            l&apos;enregistrement à l&apos;ARSP : une entreprise déjà enregistrée à l&apos;ARSP est mieux placée pour devenir
            sous-traitante des grands acheteurs. Une entreprise qui n&apos;est pas encore enregistrée peut candidater :
            l&apos;atelier « Être en règle pour fournir » l&apos;aidera dans ses démarches. Pour la catégorie B, le critère porte
            aussi sur la déclaration de l&apos;activité ou les démarches de formalisation engagées.
          </p>
          <p>
            Le comité veille à l&apos;équilibre entre les secteurs et entre les provinces. Un membre du comité qui a un lien avec
            une candidate ne participe pas à l&apos;examen de sa candidature. Le Programme peut vérifier les informations
            déclarées, y compris par un appel ou une visite.
          </p>
        </Prose>
      </Section>

      <Section id="candidater" title="Comment candidater ?" muted>
        <ol className="max-w-[65ch] list-decimal space-y-3 pl-6 text-[1.0625rem] leading-[1.7] text-foreground/90">
          <li>Inscrivez-vous sur generationcontenulocal.cd, si ce n&apos;est pas déjà fait.</li>
          <li>
            Remplissez le formulaire de candidature « Elle Fournit 2027 » dans votre espace, du 20 novembre 2026 au 5 février
            2027 à 23 h 59, heure de Kinshasa. Un{" "}
            <Link href={FORMULAIRE} className="font-semibold text-primary underline underline-offset-4">
              modèle du formulaire
            </Link>{" "}
            est disponible en Word et en PDF pour préparer vos réponses avant de les saisir en ligne.
          </li>
          <li>Joignez les pièces demandées.</li>
          <li>
            Validez votre candidature. Un numéro de dossier vous est attribué : notez-le. L&apos;accusé de réception par SMS et
            par courriel n&apos;est pas encore actif.
          </li>
        </ol>
        <Prose className="mt-6">
          <p>
            Les candidatures se font uniquement en ligne. Aucun dossier papier ni aucun dossier envoyé par courriel ou par
            WhatsApp n&apos;est accepté. Les pièces sont jointes en photo ou en PDF directement sur la plateforme, qui fonctionne
            aussi sur téléphone.
          </p>
        </Prose>
        <div className="mt-8">
          <Candidature />
        </div>
      </Section>

      <Section id="pieces" title="Les pièces à joindre">
        <DataTable
          caption="Pièces à joindre selon la catégorie"
          headers={["Pièce", "Catégorie A", "Catégorie B"]}
          rows={[
            ["Pièce d'identité de la dirigeante", "Obligatoire", "Obligatoire"],
            ["Registre du commerce et du crédit mobilier (RCCM)", "Obligatoire", "Si disponible"],
            ["Identification nationale et numéro d'impôt", "Obligatoire", "Si disponible"],
            ["Statuts ou document montrant la répartition du capital", "Obligatoire", "Si disponible"],
            ["Quitus fiscal en cours de validité", "Obligatoire", "Si disponible"],
            [
              "Certificat d'enregistrement à l'Autorité de Régulation de la Sous-traitance dans le Secteur Privé (ARSP)",
              "Si disponible, fortement recommandé",
              "Si disponible",
            ],
            [
              "Attestation d'affiliation ou de régularité à la Caisse nationale de sécurité sociale (CNSS)",
              "Obligatoire si l'entreprise emploie du personnel",
              "Si disponible",
            ],
            ["Photos ou catalogue des produits, ou description des services", "Obligatoire", "Obligatoire"],
            ["Une à trois références clients (factures, bons de commande ou attestations)", "Recommandé", "Recommandé"],
            [
              "Certificats de normes (ISO, OCC, normes de produits) et attestations de qualité, de sécurité ou de conformité",
              "Si disponibles",
              "Si disponibles",
            ],
          ]}
        />
        <Prose className="mt-6">
          <p>
            Le formulaire vous demande aussi les normes et certifications que vous avez obtenues, que vous êtes en train
            d&apos;obtenir ou que vous souhaitez obtenir dans votre domaine (ISO 9001, ISO 45001, sécurité alimentaire, contrôle
            de l&apos;OCC, normes de produits…). Ces informations ne sont pas éliminatoires : elles permettent au Programme
            d&apos;adapter les formations du Bootcamp à vos besoins réels.
          </p>
        </Prose>
      </Section>

      <Section id="calendrier" title="Calendrier" muted>
        <DataTable
          caption="Calendrier du Bootcamp Elle Fournit 2027"
          headers={["Étape", "Date"]}
          rows={[
            ["Ouverture des candidatures", "Vendredi 20 novembre 2026"],
            ["Publication des besoins des acheteurs sur la plateforme", "À partir de fin janvier 2027"],
            ["Clôture des candidatures", "Vendredi 5 février 2027, 23 h 59"],
            ["Annonce des résultats", "Au plus tard vendredi 19 février 2027"],
            ["Préparation en ligne des candidates sélectionnées et programmation des rendez-vous", "Du 22 février au 5 mars 2027"],
            ["Bootcamp Elle Fournit 2027 à Kolwezi", "Du lundi 8 au vendredi 12 mars 2027"],
            ["Édition de clôture du mois de la femme à Kinshasa", "Du lundi 29 au mercredi 31 mars 2027"],
          ]}
        />
      </Section>

      <Section title="Engagements des candidates sélectionnées">
        <Prose>
          <p>Les candidates sélectionnées s&apos;engagent à :</p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            "participer à l'ensemble de l'édition pour laquelle elles sont retenues ;",
            "honorer les rendez-vous d'affaires qui leur sont attribués ;",
            "respecter la confidentialité des informations commerciales échangées ;",
            "ne verser ni proposer aucun avantage à un acheteur pour obtenir un marché ;",
            "répondre aux enquêtes de suivi à six et à douze mois.",
          ]}
        />
      </Section>

      <Section title="Données personnelles" muted>
        <Prose>
          <p>
            Les informations transmises servent uniquement à la sélection, à l&apos;organisation du Bootcamp et au suivi des
            candidates. Elles ne sont communiquées aux acheteurs qu&apos;avec l&apos;accord de la candidate, sous la forme de sa
            fiche fournisseur. Les pièces d&apos;identité et les documents fiscaux ne sont jamais transmis aux acheteurs.
          </p>
        </Prose>
      </Section>

      <Section id="affiches" title="Les affiches">
        <PosterGallery posters={POSTERS} />
      </Section>

      <Section id="contacts" title="Contacts" muted>
        <Prose>
          <p>
            Questions sur la candidature : par la messagerie de la plateforme generationcontenulocal.cd. Cellule d&apos;écoute :
            WhatsApp {CELLULE_ECOUTE.phone}, 24 heures sur 24.
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <Documents />
          <CtaLink href="/agenda" variant="ghost">
            <ArrowLeft aria-hidden className="h-4 w-4" /> Agenda des événements
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
