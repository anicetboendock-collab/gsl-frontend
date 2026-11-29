import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";
import { FORMS } from "@/lib/public-links";
import { ECOUTE_PAGE_PATH } from "@/lib/ecoute";
import {
  BulletList,
  CtaLink,
  CtaRow,
  DataTable,
  H3,
  Note,
  PageHero,
  Prose,
  PullQuote,
  Section,
  Steps,
} from "@/components/public/ui";
import { InfographicSection } from "@/components/public/infographic";
import { ReferenceDownload, SignManifestoLink } from "@/components/public/reference-downloads";
import { MANIFESTE, NOTE_TECHNIQUE } from "@/lib/reference-documents";
import { SideIllustration, Watermark } from "@/components/public/visuels";

/**
 * Fiche B2 « À propos » du dossier développeur v7.5 (30 octobre 2026), textes repris mot pour mot et
 * dans l'ordre de la fiche. Les « Notes pour l'intégration web » ne sont pas publiées.
 *
 * Section « Notre histoire » : seul endroit du site où YouthConnekt RDC et le PNUD sont cités (note de
 * la fiche) ; aucun logo. Premier paragraphe repris mot pour mot de la note GCL-SITE-2026-11-COR (section 6),
 * qui remplace l'ancienne consigne de ne pas mentionner l'arrêt de YouthConnekt RDC.
 * Téléchargements (note COR, section 6) : le Manifeste, avec le lien vers sa page de signature, et, depuis le
 * 23 novembre 2026, la Note technique du modèle économique (GCL-NT-2026-01), ouverte par le lien « Explorer notre
 * modèle économique ».
 * Section « Debout Jeunes Congolais » : ni logo ni identité visuelle du programme présidentiel ; à mettre
 * à jour dès qu'une convention est signée (institution partenaire, objet, date).
 *
 * Navigation : le sommaire « Sur cette page » (`PageToc`) est un ajout d'ergonomie, hors texte de la fiche ; il se
 * retire en supprimant `<PageToc />` et la constante `TOC`. Chaque `id` du sommaire est porté par une `<Section id=…>`.
 */
export const metadata: Metadata = pageMetadata({
  title: "À propos de Génération Contenu Local",
  description:
    "Bâtir la souveraineté productive, la classe moyenne industrielle et la résilience macroéconomique de la RDC : Génération Contenu Local contribue à la mise en œuvre de la Loi n° 26/018 du 30 juin 2026 relative au contenu local.",
  path: "/a-propos",
});

// Entrée « Foi et Prospérité » du site et ses trois sous-entrées (Dimanche, Vendredi et Sabbat du Contenu Local).
const FOI_ET_PROSPERITE_HREF = "/foi-et-prosperite";

/**
 * Courbes de la fiche (Annexes/Graphiques/Projection_PME_Emplois_2027-2031.png et
 * Annexes/Graphiques/Emplois_horizon_2052.png) : non reçues. Tant qu'elles manquent, rien n'est affiché
 * à leur place et la phrase qui les annonce (« Les courbes ci-dessous… ») est retenue ; passer à `true`
 * à réception des fichiers, avec l'intégration des deux images.
 */
const CHARTS_RECEIVED = false;

const linkClass = "font-medium text-primary underline underline-offset-2";

/** Sommaire de la page : un `id` par section principale (voir `<Section id=…>` ci-dessous). */
const TOC = [
  { id: "qui-sommes-nous", label: "Qui sommes-nous" },
  { id: "notre-histoire", label: "Notre histoire" },
  { id: "notre-mission", label: "Notre mission" },
  { id: "notre-approche", label: "Notre approche" },
  { id: "deux-parcours", label: "Les deux parcours" },
  { id: "foi", label: "Foi et Prospérité" },
  { id: "ce-que-nous-offrons", label: "Ce que nous offrons" },
  { id: "cadre-legal", label: "Cadre légal et stratégique" },
  { id: "debout-jeunes-congolais", label: "Programme « Debout Jeunes Congolais »" },
  { id: "odd", label: "Objectifs de développement durable" },
  { id: "ambitions", label: "Ambitions à cinq ans" },
  { id: "vision-2052", label: "Congo 2052 et Agenda 2035" },
  { id: "aller-plus-loin", label: "Manifeste et modèle économique" },
  { id: "rejoignez-nous", label: "Rejoignez-nous" },
];

const INTRO_FOLLOWING = [
  "Nous ne concevons pas le contenu local comme un simple cadre réglementaire ou un slogan administratif. Pour nous, il constitue un impératif stratégique, une doctrine de transformation industrielle et un levier macroéconomique d'émancipation nationale.",
  "Génération Contenu Local est née pour contribuer à la mise en œuvre de la Loi n° 26/018 du 30 juin 2026 relative au contenu local. Cette loi demande que les biens, les services, les emplois et les capitaux congolais occupent une place croissante dans l'économie du pays. Notre rôle est d'aider à faire de cette obligation une réalité : des entreprises congolaises capables de produire, et des donneurs d'ordre capables d'acheter congolais.",
  "Chaque année, la RDC importe des milliards de dollars de biens et de services que ses entreprises, ses universités et ses jeunes pourraient produire. Nous travaillons à ce que cette valeur reste au pays.",
  "Notre action s'inscrit dans les orientations de l'État : le Plan national stratégique de développement (PNSD) 2024-2028, le Plan directeur d'industrialisation et le programme présidentiel pour l'emploi et l'entrepreneuriat des jeunes « Debout Jeunes Congolais », lancé par le Président de la République le 30 juin 2026. Nous y contribuons en mettant en œuvre la loi sur le contenu local au profit des jeunes, des MPME et des universités congolaises.",
];

const MACRO_IMPACT: ReactNode[] = [
  <>
    <strong>Arrêter l&apos;hémorragie des devises et soutenir la stabilité monétaire.</strong> Notre économie importe
    l&apos;essentiel de ses biens d&apos;équipement, de ses services techniques et de ses consommables industriels, ce qui
    entraîne une sortie permanente de devises et fragilise le franc congolais. Relocaliser la production et la commande
    technique permet de conserver ces capitaux dans le système bancaire national et de soulager les réserves de change.
  </>,
  <>
    <strong>Activer l&apos;effet multiplicateur territorial.</strong> Chaque dollar confié à une MPME congolaise attestée
    rémunère des ingénieurs et des techniciens nationaux, alimente la sous-traitance de second rang et la consommation
    intérieure. Cette rétention de valeur, mesurée par l&apos;Indice de Valeur Partagée (IVP), produit sur la croissance un
    effet bien supérieur à celui de l&apos;exportation brute.
  </>,
  <>
    <strong>Élargir l&apos;assiette fiscale.</strong> La formalisation et la montée en puissance de champions industriels
    nationaux créent des bases de recettes fiscales et sociales durables (impôts nationaux, cotisations sociales,
    fiscalité provinciale), qui diversifient les ressources de l&apos;État au-delà de la seule rente extractive.
  </>,
  <>
    <strong>Renforcer la résilience face aux chocs extérieurs.</strong> Produire localement nos intrants miniers, nos
    composants énergétiques, nos outillages agricoles et nos équipements stratégiques protège notre économie des
    ruptures logistiques internationales, de l&apos;inflation importée et des crises géopolitiques.
  </>,
];

const APPROACH = [
  {
    title: "Partir d'un besoin réel",
    text: "Tout commence par un « verrou » : un produit ou un service qu'une entreprise importe aujourd'hui et qu'elle accepterait d'acheter localement. Pas de recherche sans client, pas de projet sans débouché.",
  },
  {
    title: "Comparer sur le coût réel, pas sur le prix",
    text: "Un produit importé coûte bien plus que son prix d'achat : fret, droits, attentes aux frontières, stocks, ruptures, délais d'intervention. Nos calculateurs du coût complet montrent à l'acheteur ce qu'il paie vraiment, et à la MPME congolaise le prix auquel elle devient compétitive.",
  },
  {
    title: "Confier la recherche aux universités congolaises",
    text: "Le besoin devient un sujet de mémoire-projet d'entreprise. Un étudiant-chercheur, son encadreur et un laboratoire forment une Triade d'Innovation, financée selon la rentabilité et la faisabilité du projet.",
  },
  {
    title: "Juger sur le mérite",
    text: "Les projets sont présentés devant un Jury Spécial indépendant. Il vérifie leur faisabilité, leur rentabilité et la valeur qu'ils laisseront au pays, mesurée par l'Indice de Valeur Partagée (IVP).",
  },
  {
    title: "Garantir un premier marché",
    text: "Un projet retenu peut bénéficier d'une commande ferme pluriannuelle du donneur d'ordre. Elle donne à la jeune entreprise le temps de produire, d'apprendre et de devenir compétitive.",
  },
  {
    title: "Accompagner jusqu'à la production",
    text: "Création de l'entreprise, conformité, préparation des déclarations que la MPME dépose elle-même auprès des autorités de régulation, référencement auprès des grandes entreprises, financement : nous restons aux côtés de la MPME jusqu'à ce qu'elle devienne un fournisseur durable.",
  },
  {
    title: "Rendre des comptes",
    text: "Nos méthodes sont publiées, nos calculs vérifiables, nos résultats mesurés. La confiance ne se décrète pas : elle se démontre.",
  },
];

const MPME_TRACK: ReactNode[] = [
  <>
    <strong>Diagnostic et audit d&apos;éligibilité :</strong> audit de gouvernance, vérification de la propriété réelle
    du capital au Registre GCL (51 % au moins de capitaux congolais, seuil sectoriel de participation congolaise, lutte
    contre le prête-nom) et évaluation de la capacité technique installée.
  </>,
  <>
    <strong>Mise à niveau QHSE et certification :</strong> accompagnement technique intensif pour aligner les processus
    des MPME sur les normes internationales (ISO 9001, 14001, 45001) et répondre aux cahiers des charges des grandes
    entreprises minières, énergétiques et publiques.
  </>,
  <>
    <strong>Compagnonnage et joint-venture stratégique :</strong> alliances productives avec des partenaires
    technologiques internationaux, sous licence ou en société commune, avec une majorité congolaise réelle conforme aux
    seuils légaux du secteur et un plan écrit de transfert de compétences.
  </>,
  <>
    <strong>Accès au financement :</strong> à partir du 31 décembre 2027, préfinancement des factures validées par Cash-Flow
    Direct (délai cible de 48 heures ouvrées), réservé aux MPME titulaires de l&apos;Attestation GCL travaillant pour des
    donneurs d&apos;ordre labellisés, et sécurisation de la trésorerie par des comptes séquestres dédiés aux projets.
  </>,
];

const MPE_TRACK: ReactNode[] = [
  <>
    <strong>Identification des verrous techniques :</strong> recensement des intrants, pièces d&apos;usure et logiciels
    aujourd&apos;hui importés par nos industries.
  </>,
  <>
    <strong>Recherche appliquée et prototypage :</strong> accompagnement de la Triade (étudiant-chercheur, professeur
    référent et laboratoire) pour concevoir et tester la solution en conditions réelles, dans le cadre de la Loi n°
    26/031.
  </>,
  <>
    <strong>De la recherche à l&apos;entreprise :</strong> en 24 mois (une année de recherche, puis une année de
    soutenance, de renforcement et de transition), le travail de fin d&apos;études devient une MPME structurée, qui peut
    bénéficier d&apos;une commande ferme du donneur d&apos;ordre et d&apos;un contrat de sous-traitance de 36 mois pour lancer
    la production locale.
  </>,
];

// Les citations de la Loi n° 26/017 (Art. 5) conservent le terme « PME » du texte de loi.
const LAW_PROVISIONS: ReactNode[][] = [
  [
    "Loi n° 26/018, Art. 18",
    "Les entreprises consacrent une part de leurs investissements à la recherche avec les universités et centres de recherche congolais, et ont un programme de développement des fournisseurs locaux",
    "La Triade d'innovation et le mémoire-projet d'entreprise ; le Parcours MPME et l'Attestation GCL",
  ],
  [
    "Loi n° 26/018, Art. 9 à 13",
    "Plan triennal de contenu local en onze volets, rapport annuel ; approvisionnement prioritaire en biens et services produits en RDC",
    "Préparation des plans triennaux (Pack Maturité, Score GCL) ; verrous et calculateurs du coût réel",
  ],
  [
    "Loi n° 26/018, Art. 14 et 38",
    "51 % de la commande publique réservés aux entreprises à capitaux et direction congolais (25 % la première année)",
    "Préparation des MPME à la commande publique",
  ],
  [
    "Loi n° 26/018, Art. 15 et 22",
    "Emplois réservés aux Congolais, en priorité aux riverains ; participation minimale des Congolais au capital, par secteur",
    "Grille IVP-MPME ; Registre GCL de la propriété réelle",
  ],
  [
    "Loi n° 26/017, Art. 5",
    "40 % au moins des marchés sous-traités accessibles aux MPME détenues par des jeunes de 18 à 35 ans",
    "Faire naître et préparer ces MPME de jeunes ; aider les entreprises principales à atteindre ce seuil",
  ],
  [
    "Loi n° 26/017, Art. 3, 6, 9 bis et 30 ter",
    "Sous-traitance réservée aux sociétés à capitaux congolais (51 %, contrôle effectif) ; déclaration des propriétaires réels ; prête-nom sanctionné",
    "Registre GCL de la propriété réelle ; Indice d'intégrité et de transparence",
  ],
  [
    "Loi n° 26/017, Art. 13 bis et 16",
    "Contrats équilibrés, délais raisonnables de paiement ; avance d'au moins 30 % et solde payé sous 30 jours",
    "Baromètre des fournisseurs ; Cash-Flow Direct",
  ],
];

const STATE_FRAMEWORKS = [
  "le Plan national stratégique de développement (PNSD) 2024-2028, première étape de la vision de l'État à l'horizon 2050, qui veut faire de la RDC une nation émergente et industrialisée, à l'économie diversifiée et inclusive. Nous contribuons à trois de ses piliers : le développement du capital humain (recherche appliquée, formation des jeunes), la diversification et la transformation structurelle de l'économie (production locale, MPME fournisseurs) et le développement durable et équilibré (présence dans les 26 provinces). Le PNSD relève d'ailleurs le non-respect de la loi sur la sous-traitance parmi les freins au développement du secteur privé : c'est l'un des problèmes que nous aidons à résoudre ;",
  "le Plan directeur d'industrialisation, adopté en 2021, qui organise le développement industriel autour de six espaces (Kinshasa, l'espace katangais, le Kasaï, le Kivu, l'espace oriental et l'Équateur), des infrastructures et des zones économiques spéciales. Nos MPME ont vocation à devenir les fournisseurs et les sous-traitants des unités qui s'y installent, et nos solutions productives suivent un chemin conçu pour cela : de la recherche au Hub NMVF, puis à la production en zone économique spéciale ;",
  "les accords de coopération que la RDC signe avec d'autres États, lorsqu'ils comportent un volet de transfert de technologie : nous en assurons la veille, nous identifions les technologies et les secteurs concernés, et nous préparons les MPME congolaises à accueillir ces transferts (mise à niveau, conformité, propriété réelle vérifiée, compétences des équipes) afin qu'ils profitent à des entreprises réellement congolaises. Nous ne négocions pas ces accords et ne parlons pas au nom de l'État ;",
  "le programme présidentiel « Debout Jeunes Congolais », présenté ci-dessous.",
];

const DEBOUT_ROWS: ReactNode[][] = [
  [
    "Formation professionnelle",
    "Centres de formation, apprentissage, alternance, stages et filières techniques au service des mines, de l'énergie, de l'industrie, de l'agro-transformation et des chaînes de valeur locales",
    "Le mémoire-projet d'entreprise de 24 mois, sur un besoin réel exprimé par une entreprise ; le tuteur en entreprise ; le Bootcamp de renforcement des capacités et le Bootcamp industriel NMVF, gratuits ; le Campus Tour, gratuit pour les étudiants et les universités",
  ],
  [
    "Entrepreneuriat",
    "Concours national des plans d'affaires simplifiés, financement des jeunes entrepreneurs (dispositif Vijana : le FPI finance, le FOGEC garantit), accompagnement des startups, formalisation des entreprises",
    "Un débouché avant l'entreprise : le verrou d'un donneur d'ordre et la commande ferme de 36 mois ; le Parcours MPME (diagnostic, mise à niveau, Attestation GCL, référencement auprès des grandes entreprises) ; le Registre GCL de la propriété réelle, contre le prête-nom ; l'orientation de nos porteurs de projets vers les dispositifs publics de financement et l'accueil de leurs lauréats pour leur trouver un marché",
  ],
  [
    "Emploi et égalité des chances",
    "Inclusion des jeunes femmes, des jeunes vivant avec un handicap, des peuples autochtones, des jeunes ruraux, des déplacés et des jeunes des zones de conflit",
    "L'accès des MPME de jeunes de 18 à 35 ans à 40 % au moins des marchés sous-traités (Loi n° 26/017, Art. 5), que nous aidons les donneurs d'ordre à respecter ; des marchés inclusifs mesurés dans le Score GCL ; des données ventilées par sexe, âge et handicap ; un suivi sur les 26 provinces ; Foi et Prospérité ; une cellule d'écoute joignable 24 h/24 sur WhatsApp",
  ],
  [
    "Suivi des résultats",
    "Comptage des emplois nets créés et des entreprises qui survivent",
    "Notre Classeur de suivi d'impact mesure les emplois, la survie des MPME à 24 mois et les importations remplacées ; ses indicateurs agrégés peuvent être mis à la disposition des instances de suivi du programme",
  ],
];

const COMPLEMENT = [
  "financement des jeunes entrepreneurs : nous préparons les dossiers de nos porteurs de projets et leur apportons un premier débouché, ce qui rend plus sûr le financement accordé par les fonds publics ;",
  "concours et accompagnement des startups : nous orientons nos porteurs de projets vers les dispositifs des institutions publiques et aidons leurs lauréats à trouver un marché ;",
  "formation professionnelle : nous orientons les jeunes vers les compétences dont les donneurs d'ordre ont besoin, en lien avec les centres de formation et les filières techniques ;",
  "régulation : les agréments et les autorisations relèvent de l'ARSP et des autorités de régulation ; nous aidons les entreprises à s'y conformer.",
];

const SDG_ROWS: ReactNode[][] = [
  [
    "8. Travail décent et croissance économique",
    "8.3, 8.5, 8.6",
    "Création de MPME par les jeunes, commande ferme de 36 mois, emploi décent vérifié auprès des salariés. Mesure : emplois nets créés, survie des MPME à 24 mois, questionnaire anonyme des salariés",
  ],
  [
    "9. Industrie, innovation et infrastructure",
    "9.2, 9.3, 9.5, 9.b",
    "Verrous industriels, recherche appliquée avec les universités, accès des petites entreprises industrielles aux chaînes de valeur et au financement, transfert de technologie. Mesure : niveau de maturité technologique (TRL), importations remplacées, part locale des achats",
  ],
  [
    "4. Éducation de qualité",
    "4.4",
    "Compétences techniques et entrepreneuriales par le mémoire-projet d'entreprise de 24 mois, les bootcamps et le Campus Tour. Mesure : suivi des promotions d'étudiants-chercheurs",
  ],
  [
    "5. Égalité entre les sexes",
    "5.5",
    "Participation des femmes à la vie économique, marchés inclusifs. Mesure : part des femmes dans les emplois et parmi les dirigeants de MPME",
  ],
  [
    "10. Inégalités réduites",
    "10.2",
    "Inclusion des jeunes, des personnes vivant avec un handicap et de toutes les provinces. Mesure : provinces couvertes sur 26, données ventilées par sexe, âge et handicap",
  ],
  [
    "12. Consommation et production responsables",
    "12.5, 12.7",
    "Réduction et valorisation des déchets des MPME ; préparation des MPME à la commande publique. Mesure : fiche annuelle environnement et qualité",
  ],
  [
    "16. Paix, justice et institutions efficaces",
    "16.5, 16.6",
    "Lutte contre la corruption et le prête-nom, transparence. Mesure : Registre de la propriété réelle, Indice d'intégrité et de transparence, Baromètre citoyen, plaintes traitées dans les délais",
  ],
  [
    "17. Partenariats pour la réalisation des objectifs",
    "17.17",
    "Alliance des entreprises, des universités, des MPME, des communautés et des pouvoirs publics. Mesure : conventions de partenariat signées et publiées",
  ],
];

const ROADMAP_2035: ReactNode[] = [
  <>
    <strong>Normalisation (2026-2028) :</strong> faire fonctionner, de bout en bout et sur des cas réels, l&apos;ensemble
    de nos mécanismes : guichets de recherche, commandes fermes, Cash-Flow Direct, Attestation et Label GCL ;
  </>,
  <>
    <strong>Consolidation (2028-2031) :</strong> élargir le nombre d&apos;entreprises, de secteurs et de provinces couverts,
    sur la base des résultats observés ;
  </>,
  <>
    <strong>Autonomie manufacturière (2031-2035) :</strong> passer de la substitution des importations à l&apos;exportation
    régionale de technologies et de savoir-faire congolais.
  </>,
];

export default function AProposPage() {
  return (
    <>
      <PageHero
        title="À propos de Génération Contenu Local"
        lead="Bâtir la souveraineté productive, la classe moyenne industrielle et la résilience macroéconomique de la RDC."
        intro={
          <p>
            Le Programme Génération Contenu Local (GCL) est né d&apos;une conviction fondamentale : une nation ne peut
            prétendre à une souveraineté durable tant qu&apos;elle demeure spectatrice de l&apos;extraction de ses propres
            richesses. Porté par une vision d&apos;ingénierie républicaine et de patriotisme économique, il a été conçu pour
            briser le paradoxe historique d&apos;un sous-sol immensément riche et d&apos;un tissu manufacturier dépendant de
            l&apos;extérieur.
          </p>
        }
      />

      {/* Fiche B22 : « L'offre GCL », juste après le premier paragraphe de présentation, en pleine largeur. */}
      <InfographicSection name="offre" priority />

      <Section className="pt-6 sm:pt-8 lg:pt-10">
        <Prose>
          {INTRO_FOLLOWING.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </Prose>
      </Section>

      

      <Section id="qui-sommes-nous" title="Qui sommes-nous" muted>
        <Prose>
          <p>
            Génération Contenu Local (GCL) est une initiative privée d&apos;intérêt public, portée par l&apos;Incubateur
            Génération Contenu Local, une association sans but lucratif. Elle réunit trois forces qui travaillent encore
            trop rarement ensemble :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            "les grandes entreprises, qui expriment leurs besoins et peuvent garantir des débouchés ;",
            "les universités et les laboratoires congolais, dont les étudiants-chercheurs mettent au point les solutions ;",
            "les micro, petites et moyennes entreprises (MPME) et les start-up congolaises, qui les produisent et les livrent.",
          ]}
        />
      </Section>

      {/* Seul endroit du site où YouthConnekt RDC et le PNUD sont cités (fiche B2) : ni logo, ni contenu repris. */}
      <Section id="notre-histoire" title="Notre histoire" illustration={<SideIllustration name="carte-rdc-villes" />}>
        <Prose>
          <p>
            Génération Contenu Local est né de l&apos;expérience de YouthConnekt RDC. Les animateurs du Programme sont issus
            de cette initiative en faveur de la jeunesse. Lorsque YouthConnekt RDC a cessé ses activités, l&apos;Incubateur
            Génération Contenu Local a été créé pour préserver et prolonger ses acquis : ses réseaux, ses méthodes et son
            engagement pour l&apos;emploi des jeunes Congolais.
          </p>
          <p>
            Avec Génération Contenu Local, ces femmes et ces hommes ouvrent une nouvelle page, portée par de nouveaux
            engagements, de nouvelles approches et une nouvelle dynamique :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            <>
              <strong>de nouveaux engagements :</strong> accompagner la mise en œuvre des lois de 2026 sur le contenu local,
              la sous-traitance et la recherche, pour que la valeur créée au Congo profite d&apos;abord aux Congolais ;
            </>,
            <>
              <strong>de nouvelles approches :</strong> partir des besoins réels des entreprises, confier la recherche aux
              universités congolaises, garantir un premier marché, sécuriser la trésorerie des MPME et vérifier la propriété
              réelle de leur capital ;
            </>,
            <>
              <strong>une nouvelle dynamique :</strong> celle d&apos;une jeunesse qui ne se contente plus de chercher un
              emploi, mais qui crée des entreprises, conquiert des marchés et devient propriétaire de son outil de
              production.
            </>,
          ]}
        />
        <Prose className="mt-6">
          <p>Dans cette nouvelle étape, Génération Contenu Local met à profit :</p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            "l'expérience et les méthodes d'accompagnement des jeunes entrepreneurs, éprouvées sur le terrain ;",
            "les réseaux de jeunes entrepreneurs, d'incubateurs, de mentors et de partenaires constitués au sein de YouthConnekt RDC ;",
            "une conviction : la jeunesse congolaise doit devenir actrice, et propriétaire, de l'économie de son pays.",
          ]}
        />
        <Prose className="mt-6">
          <p>
            Ces acquis rejoignent désormais une chaîne d&apos;exécution complète, du besoin réel d&apos;une entreprise
            jusqu&apos;à la MPME congolaise qui y répond : un jeune entrepreneur peut y trouver un sujet de recherche, un
            premier marché et un accompagnement jusqu&apos;à la production.
          </p>
          <p>
            Génération Contenu Local est une initiative privée d&apos;intérêt public, autonome dans sa gouvernance. Elle ne
            poursuit pas YouthConnekt RDC sous un autre nom et n&apos;agit pas au nom du PNUD ni d&apos;aucune institution
            publique.
          </p>
        </Prose>
      </Section>

      <Section id="notre-mission" title="Notre mission" tone="ink">
        <Prose>
          <p>
            Accompagner l&apos;État, les grands opérateurs industriels et le tissu entrepreneurial et académique congolais
            dans la construction d&apos;un écosystème productif autonome et pérenne. Le Programme structure, incube et met à
            niveau les entreprises congolaises afin qu&apos;elles conquièrent une part décisive de la commande publique et
            privée, dans le respect rigoureux des standards internationaux de gouvernance, de technicité et de conformité.
          </p>
          <p>
            Notre mission est de mettre en œuvre le contenu local par la production. Pour cela, nous finançons et
            accompagnons la recherche congolaise jusqu&apos;à la création d&apos;entreprises. Un besoin technique exprimé par
            une entreprise devient un sujet de recherche. Ce sujet devient un prototype, puis une MPME, et enfin un
            fournisseur durable.
          </p>
        </Prose>
        <PullQuote className="mt-10">
          Nous voulons qu&apos;un diplômé congolais ne se demande plus seulement « où vais-je trouver un emploi ? », mais
          aussi « quelle entreprise vais-je créer pour répondre à un besoin réel ? ».
        </PullQuote>
      </Section>

      <Section title="L'impact macroéconomique de la loi sur le contenu local : de la fuite à la rétention de valeur">
        <Prose>
          <p>
            L&apos;application effective du cadre légal sur le contenu local et la sous-traitance n&apos;est pas seulement un
            acte d&apos;équité entrepreneuriale ; c&apos;est un impératif d&apos;équilibre et de stabilité macroéconomique pour la
            République Démocratique du Congo :
          </p>
        </Prose>
        <BulletList className="mt-4" items={MACRO_IMPACT} />
      </Section>

      <Section id="notre-approche" title="Notre approche" layout="stack" muted>
        <Prose>
          <p>
            Beaucoup de programmes forment des jeunes ou financent des projets, puis les laissent seuls face au marché.
            Nous faisons l&apos;inverse : nous partons du marché.
          </p>
        </Prose>
        <div className="mt-8">
          <Steps steps={APPROACH} columns={3} />
        </div>
      </Section>

      <Section id="deux-parcours" title="Deux voies d'excellence pour l'industrialisation nationale" illustration={<SideIllustration name="engrenages" />}>
        <Prose>
          <p>Le Programme déploie son ingénierie à travers deux parcours complémentaires et rigoureux.</p>
        </Prose>
        <H3 className="mt-10 text-xl">1. Le Parcours MPME : mise à niveau, normalisation et accélération industrielle</H3>
        <Prose className="mt-3">
          <p>
            Destiné aux MPME congolaises existantes qui veulent dépasser la sous-traitance de façade pour devenir de
            véritables partenaires industriels fiables :
          </p>
        </Prose>
        <BulletList className="mt-4" items={MPME_TRACK} />
        <Prose className="mt-6">
          <p>
            Les start-up forment une catégorie de bénéficiaires à part entière, aux côtés des MPME : jeunes entreprises
            innovantes en phase de démarrage, notamment issues du mémoire-projet d&apos;entreprise, du Bootcamp industriel
            NMVF ou du Guichet international. Elles suivent le Parcours MPME avec un accompagnement adapté au démarrage :
            structuration juridique et propriété réelle dès la création, premier client par la commande ferme, protection
            de la propriété intellectuelle, préparation aux dispositifs publics de financement et, dès la première facture
            validée, accès à Cash-Flow Direct. Nous ne délivrons pas de label de start-up, qui relève des institutions
            publiques.
          </p>
        </Prose>
        <H3 className="mt-10 text-xl">2. Le Parcours MPE (Mémoire-Projet d&apos;Entreprise) : la Triade d&apos;Innovation</H3>
        <Prose className="mt-3">
          <p>
            Destiné aux étudiants-chercheurs, aux jeunes ingénieurs et aux laboratoires universitaires (polytechnique,
            chimie, informatique, géologie…) :
          </p>
        </Prose>
        <BulletList className="mt-4" items={MPE_TRACK} />
      </Section>

      {/* Fiche B2 : ne citer nominativement aucune personnalité ni aucune communauté dans cette section. */}
      <Section id="foi" title="Foi et Prospérité : la foi au service de l'entrepreneuriat" tone="malachite">
        <Prose>
          <p>
            Le contenu local ne concerne pas seulement les entreprises et les universités : il concerne toute la société.
            Le projet Foi et Prospérité permet aux hommes, aux femmes et aux jeunes croyants de bénéficier des avantages de
            la loi sur le contenu local, en s&apos;appuyant sur les enseignements bibliques et coraniques. Il est ouvert à
            toutes les communautés de foi qui le souhaitent, à travers trois rendez-vous mensuels :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            "le Dimanche du Contenu Local, dans les Églises partenaires ;",
            "le Vendredi du Contenu Local, dans les communautés musulmanes partenaires ;",
            "le Sabbat du Contenu Local, dans les communautés adventistes partenaires.",
          ]}
        />
        <Prose className="mt-6">
          <p>
            Le fidèle s&apos;inscrit sur la plateforme GCL en déclarant sa communauté et dépose son projet d&apos;entreprise.
            GCL l&apos;étudie, le structure et le valide, puis le transmet à sa communauté, qui confirme l&apos;inscription.
            Une fois par trimestre, le même jour dans toutes les communautés partenaires, les fidèles financent ces projets,
            de fidèle à fidèle. GCL accompagne ensuite chaque projet financé pendant deux ans, jusqu&apos;à sa maturité.
          </p>
          <p>
            Chaque communauté dispose de son compte et de son tableau de bord, gérés par son responsable ou par un
            Ambassadeur GCL qu&apos;il désigne ; chaque fidèle suit son propre projet. La première Conférence annuelle Foi et
            Prospérité se tiendra en juillet 2027, et le Prix du Bon Berger du Contenu Local, «&nbsp;sur la terre comme au ciel&nbsp;»,
            distinguera chaque année la communauté qui aura le plus mobilisé ses fidèles, puis, à partir de 2028, celle
            qui aura fait naître le plus d&apos;entreprises.
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href={FOI_ET_PROSPERITE_HREF}>Découvrir Foi et Prospérité</CtaLink>
        </CtaRow>
      </Section>

      <Section id="ce-que-nous-offrons" title="Ce que nous offrons" muted>
        <BulletList
          items={[
            "Aux donneurs d'ordre, publics comme privés : identifier leurs besoins, mesurer et améliorer leur contenu local, comparer leurs achats sur leur coût réel.",
            "Aux MPME et aux start-up : un accompagnement vers la conformité, la préparation des déclarations qu'elles déposent elles-mêmes auprès des autorités de régulation, et l'accès aux circuits fournisseurs des grandes entreprises.",
            "Aux étudiants et chercheurs : des sujets de recherche issus de besoins réels, un encadrement et un financement adapté à chaque projet.",
            "Aux communautés de foi : le projet Foi et Prospérité, pour aider leurs fidèles à entreprendre et à financer leurs projets de fidèle à fidèle.",
            "À tous : des guichets sectoriels, des mines à l'énergie, de l'agro-industrie au numérique, et un guichet de transfert de technologie pour produire en RDC, sous licence, des technologies éprouvées à l'étranger.",
            // Note GCL-SITE-2026-11-SM : accompagnement de la personne entière, avec le lien vers la page /ecoute.
            <>
              À chaque bénéficiaire : un accompagnement de la personne entière, y compris la santé mentale, avec une cellule
              d&apos;écoute gratuite et confidentielle{" "}
              (
              <Link href={ECOUTE_PAGE_PATH} className={linkClass}>
                Santé mentale et bien-être
              </Link>
              ).
            </>,
          ]}
        />
      </Section>

      <Section id="cadre-legal" title="Notre cadre légal et stratégique" layout="stack">
        <H3 className="text-xl">Trois lois de la République</H3>
        <Prose className="mt-3">
          <p>
            Le Programme s&apos;appuie sur trois lois, dont il aide les entreprises, les jeunes et les universités à tirer
            parti :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            "la Loi n° 26/018 du 30 juin 2026 sur le contenu local, dont nous accompagnons la mise en œuvre ;",
            "la Loi n° 26/017 du 30 juin 2026 modifiant et complétant la loi fixant les règles applicables à la sous-traitance dans le secteur privé ;",
            "la Loi n° 26/031 du 6 août 2026 relative à la recherche scientifique, technologique et à l'innovation, qui fonde notre action en faveur de la recherche.",
          ]}
        />
        <Prose className="mt-6">
          <p>
            Les deux premières ont été publiées au Journal officiel (numéro spécial) du 8 juillet 2026. Voici les
            dispositions sur lesquelles reposent nos principaux outils :
          </p>
        </Prose>
        <div className="mt-6">
          <DataTable
            caption="Les dispositions des Lois n° 26/018 et n° 26/017 sur lesquelles reposent nos principaux outils"
            headers={["Disposition", "Ce que dit la loi", "Ce que nous en faisons"]}
            rows={LAW_PROVISIONS}
          />
        </div>
        <Note className="mt-4">
          La liste complète des articles exploités figure dans notre note de positionnement, disponible sur demande. La
          régulation du contenu local est confiée à l&apos;ARSP pour le secteur privé et à l&apos;ARMP pour le secteur public
          (Loi n° 26/018, Art. 5).
        </Note>

        <H3 className="mt-12 text-xl">Les cadres stratégiques de l&apos;État</H3>
        <Prose className="mt-3">
          <p>Nos interventions s&apos;inscrivent dans les orientations que l&apos;État s&apos;est fixées :</p>
        </Prose>
        <BulletList className="mt-4" items={STATE_FRAMEWORKS} />
        <Prose className="mt-6">
          <p>
            GCL n&apos;est pas une administration : nous ne délivrons ni agrément ni autorisation. Nous accompagnons
            entreprises, chercheurs et MPME pour qu&apos;ils tirent pleinement parti de ces lois, en lien avec les autorités
            de régulation.
          </p>
        </Prose>
      </Section>

      {/* Fiche B2 : ni logo ni identité visuelle du programme présidentiel sans autorisation écrite de ses instances. */}
      <Section
        id="debout-jeunes-congolais"
        title="Notre contribution au programme présidentiel « Debout Jeunes Congolais »"
        layout="stack"
        muted
      >
        <Prose>
          <p>
            Le programme présidentiel pour l&apos;emploi et l&apos;entrepreneuriat des jeunes « Debout Jeunes Congolais », lancé
            par le Président de la République le 30 juin 2026, veut fonder la souveraineté économique du pays sur le
            travail, la production, la transformation locale et l&apos;entrepreneuriat congolais. Il repose sur trois axes (la
            formation professionnelle, l&apos;entrepreneuriat, l&apos;emploi et l&apos;égalité des chances) et entend orienter les
            initiatives des jeunes vers les bassins de production, les unités industrielles structurantes et les chaînes de
            valeur locales.
          </p>
          <p>
            Ces objectifs rejoignent ceux de la loi sur le contenu local. Génération Contenu Local s&apos;inscrit dans cette
            dynamique et veut y contribuer : sur chacun des trois axes du programme, nous apportons ce qui relie un jeune
            formé ou financé à un client réel, pour que son parcours débouche sur un emploi ou une entreprise durable.
          </p>
        </Prose>
        <div className="mt-6">
          <DataTable
            caption="Notre contribution aux axes du programme « Debout Jeunes Congolais »"
            headers={["Axe du programme", "Ce que prévoit le programme", "Notre contribution"]}
            rows={DEBOUT_ROWS}
          />
        </div>

        <H3 className="mt-12 text-xl">Comment nous soutenons le programme</H3>
        <Prose className="mt-3">
          <p>Nos actions sont conçues pour soutenir et prolonger les dispositifs publics du programme :</p>
        </Prose>
        <BulletList className="mt-4" items={COMPLEMENT} />
        <Prose className="mt-6">
          <p>
            Notre place est celle d&apos;un maillon : transformer un besoin réel d&apos;une entreprise en recherche, la recherche
            en MPME congolaise, et la MPME en fournisseur durable. Chaque jeune que nous accompagnons jusqu&apos;à une
            commande ferme est un emploi et une entreprise de plus pour « Debout Jeunes Congolais ».
          </p>
        </Prose>
        <Note className="mt-4">
          Génération Contenu Local est une initiative privée d&apos;intérêt public : elle agit en soutien du programme
          présidentiel, sans en être un organe ni s&apos;exprimer en son nom. Toute collaboration formelle avec ses institutions de mise en
          œuvre fera l&apos;objet d&apos;une convention écrite, publiée sur notre page{" "}
          <Link href="/transparence" className={linkClass}>
            Transparence et équité
          </Link>
          .
        </Note>
      </Section>

      <Section id="odd" title="Notre contribution aux Objectifs de développement durable" layout="stack">
        <Prose>
          <p>
            Les Objectifs de développement durable (ODD), adoptés par tous les États membres des Nations unies dont la
            République Démocratique du Congo, fixent l&apos;horizon 2030 auquel s&apos;adosse aussi le Plan national
            stratégique de développement. Le Programme contribue directement à huit d&apos;entre eux, et ses outils de mesure
            permettent de rendre compte de cette contribution cible par cible :
          </p>
        </Prose>
        <div className="mt-6">
          <DataTable
            caption="Notre contribution aux Objectifs de développement durable"
            headers={["ODD", "Cibles", "Notre contribution et la façon dont nous la mesurons"]}
            rows={SDG_ROWS}
          />
        </div>
        <Note className="mt-4">
          Notre rapport annuel d&apos;impact présente nos résultats par cible ODD. Les contributions à l&apos;élimination de la
          pauvreté (ODD 1) et à l&apos;action climatique (ODD 13) restent indirectes : nous ne les présentons pas comme des
          objectifs du Programme.
        </Note>
      </Section>

      <Section id="ambitions" title="Nos ambitions à cinq ans*" tone="ink">
        <Prose>
          <p>
            D&apos;ici 2031, le Programme vise à accompagner de 520 à 1 610 MPME et à contribuer à la création de 8 320 à
            25 760 emplois directs.
            {CHARTS_RECEIVED &&
              " Les courbes ci-dessous montrent la trajectoire projetée : une montée en charge prudente pendant la phase de normalisation (2027-2028), puis une accélération à mesure que les mécanismes ont fait leurs preuves."}
          </p>
        </Prose>
        {/* Graphique « Projection MPME et emplois 2027-2031 » : fichier Annexes/Graphiques/Projection_PME_Emplois_2027-2031.png à intégrer à réception */}
        <BulletList
          className="mt-6"
          items={[
            "100 technologies industrielles étrangères produites en RDC sous licence ;",
            "1,2 à 3,1 milliards USD de marché accessible chaque année à la production locale, dans six filières industrielles.",
          ]}
        />
        <Note className="mt-6">
          * Projections établies par le Programme selon des hypothèses basse et haute ; la répartition par année est
          illustrative. Elles ne constituent pas des résultats acquis. Le marché accessible est une estimation de notre
          pré-étude documentaire, à confirmer par les données officielles.
        </Note>
      </Section>

      <Section id="vision-2052" title="Notre vision : Congo 2052 ; notre feuille de route : Agenda Congo 2035">
        <Prose>
          <p>
            Nous œuvrons à faire de la République Démocratique du Congo le pivot manufacturier, logistique et
            technologique de l&apos;Afrique centrale et de la région des Grands Lacs. En bâtissant dès aujourd&apos;hui des
            entreprises industrielles rigoureuses, auditées et compétitives, nous préparons nos champions nationaux à
            conquérir les marchés de la SADC et de la Zone de libre-échange continentale africaine (ZLECAf).
          </p>
          <p>
            <strong>Une ambition d&apos;emploi à la hauteur.</strong> À l&apos;horizon 2052, si la loi sur le contenu local est
            pleinement appliquée, la production locale pourrait faire vivre jusqu&apos;à plus d&apos;un million d&apos;emplois
            directs, indirects et induits au Congo dans le scénario haut, et environ 360 000 dans le scénario médian.
          </p>
        </Prose>
        {/* Graphique « Emplois à l'horizon 2052 » : fichier Annexes/Graphiques/Emplois_horizon_2052.png à intégrer à réception */}
        <Note className="mt-4">
          Estimation du Programme, fondée sur le marché de la sous-traitance déclaré à l&apos;ARSP pour 2025 (3,7 milliards
          USD), sa croissance, la part réellement produite au Congo, le nombre d&apos;emplois par million de dollars produit et
          l&apos;effet d&apos;entraînement sur l&apos;économie. La méthode et les hypothèses sont détaillées dans la note
          méthodologique GCL-NM-EMP-2026-01, téléchargeable sur la page{" "}
          <Link href="/ressources" className={linkClass}>
            Ressources
          </Link>
          .
        </Note>
        <Prose className="mt-6">
          <p>
            Cette vision de long terme, Congo 2052, fixe la direction. Pour l&apos;atteindre, notre feuille de route,
            l&apos;Agenda Congo 2035, fixe trois étapes :
          </p>
        </Prose>
        <BulletList className="mt-4" items={ROADMAP_2035} />
        <Note className="mt-6">
          La vision 2052 et la feuille de route 2035 sont des ambitions du Programme, révisées au vu des résultats ; elles
          ne constituent ni des prévisions, ni des engagements de l&apos;État.
        </Note>
      </Section>

      <Section title="Ce en quoi nous croyons" tone="malachite">
        <BulletList
          items={[
            <>
              <strong>La souveraineté par la production.</strong> Un pays qui produit ce qu&apos;il consomme protège ses
              emplois, sa monnaie et sa dignité.
            </>,
            <>
              <strong>La confiance par la transparence.</strong> Nos méthodes sont publiées, nos calculs expliqués et
              nos résultats vérifiables.
            </>,
            <>
              <strong>Le mérite.</strong> Les projets sont jugés sur leur valeur, devant un jury indépendant.
            </>,
            <>
              <strong>Le temps long.</strong> Bâtir une industrie demande de la constance ; nous nous y engageons.
            </>,
          ]}
        />
        <Prose className="mt-6">
          <p>
            Le Programme est une initiative privée d&apos;intérêt public. Il observe une stricte neutralité politique et ne
            parle au nom d&apos;aucun parti ni d&apos;aucune autorité.
          </p>
        </Prose>
      </Section>

      <Section id="aller-plus-loin" title="Aller plus loin : notre engagement et notre ingénierie">
        <Prose>
          <p>
            Notre action ne repose pas sur de simples déclarations d&apos;intention, mais sur une doctrine d&apos;action
            claire et une rigueur financière vérifiable :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            <>
              {/* Manifeste : page de lecture et de signature (note COR, section 6). */}
              <Link href="/manifeste" className={linkClass}>
                Lire le Manifeste des Transformateurs et Pionniers Industriels
              </Link>
              {" : "}
              le serment civique et moral qui guide nos bâtisseurs : le refus de la rente passive et l&apos;engagement
              d&apos;une génération déterminée à prendre le contrôle effectif de son outil de production.
            </>,
            <>
              {/* Demande du 23 novembre 2026 : le lien ouvre la Note technique GCL-NT-2026-01 (PDF public). */}
              <a href={NOTE_TECHNIQUE.href} target="_blank" rel="noopener noreferrer" className={linkClass} data-testid="lien-modele-economique">
                Explorer notre modèle économique et l&apos;Indice de Valeur Partagée
                <span className="sr-only"> (PDF, s&apos;ouvre dans un nouvel onglet)</span>
              </a>
              {" : "}
              comment la commande ferme, le compte séquestre et l&apos;IVP assurent ensemble la viabilité financière de
              nos MPME et retiennent la valeur au pays.
            </>,
          ]}
        />
        {/* Note COR, section 6 : téléchargement direct du Manifeste (sans inscription) et lien vers sa page de signature ;
            Note technique publique depuis le 23 novembre 2026. */}
        <div className="mt-10 min-w-0 max-w-xl space-y-3" data-testid="a-propos-telechargements">
          <ReferenceDownload doc={MANIFESTE} />
          <ReferenceDownload doc={NOTE_TECHNIQUE} />
          <SignManifestoLink />
        </div>
      </Section>

      <Section title="L'appel aux bâtisseurs de la Nation" tone="ink" watermark={<Watermark name="carte-rdc" className="-right-10 top-1/2 w-[30rem] -translate-y-1/2" />}>
        <Prose>
          <p>
            L&apos;heure n&apos;est plus aux constats désabusés ni à la résignation face à la fuite de nos richesses.
            L&apos;histoire économique des nations l&apos;enseigne : le développement ne s&apos;octroie pas, il se conquiert, par
            l&apos;alliance résolue de la volonté politique, de la rigueur scientifique et du courage entrepreneurial.
          </p>
          <p>
            La loi sur le contenu local nous donne un droit ; Génération Contenu Local nous en donne les moyens techniques,
            financiers et industriels. À nos institutions publiques, à nos universités, à nos partenaires internationaux et
            à nos entrepreneurs : franchissons ensemble le pas décisif qui sépare la dépendance de la souveraineté.
          </p>
        </Prose>
        <PullQuote className="mt-10">
          Rejoignez le mouvement de ceux qui ne sollicitent plus, mais qui bâtissent le Congo de demain.
        </PullQuote>
      </Section>

      <Section id="rejoignez-nous" title="Rejoignez-nous" muted>
        <Prose>
          <p>
            Vous êtes étudiant ou chercheur, dirigeant de MPME, acheteur d&apos;une entreprise publique ou privée,
            partenaire institutionnel ou membre d&apos;une communauté de foi ? Il y a une place pour vous dans Génération
            Contenu Local.
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href="/etudiants-chercheurs">Je suis étudiant-chercheur</CtaLink>
          <CtaLink href="/pme">Je suis une MPME</CtaLink>
          <CtaLink href="/entreprises">Je suis une entreprise</CtaLink>
          <CtaLink href={FORMS.partenaireSponsor} variant="outline">
            Devenir partenaire
          </CtaLink>
          <CtaLink href={FOI_ET_PROSPERITE_HREF} variant="outline">
            Foi et Prospérité
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}