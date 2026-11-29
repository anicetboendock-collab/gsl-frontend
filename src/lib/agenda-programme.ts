import type { EventAudience } from "@/lib/server-api";

/**
 * Grands rendez-vous programmés de l'agenda (note GCL-SITE-2026-11-TRA, section 6, et message du client du
 * 13 novembre 2026). Contrairement aux événements saisis dans l'administration (API /evenements, publiés seulement
 * avec une date confirmée), ces rendez-vous sont annoncés avec leurs dates connues et la mention « à préciser » pour
 * ce qui ne l'est pas encore (salle, jours) : ils ont chacun une page à adresse stable, imprimée dans les QR codes
 * des affiches. Aucune inscription n'est ouverte tant que les jours ou la salle ne sont pas fixés.
 *
 * Le lancement sectoriel du 19 décembre 2026 n'est pas publié (confirmation écrite du cabinet du Ministre attendue).
 * Aucun budget n'est publié ; les termes de référence (TDR) des événements ne sont jamais mis en ligne.
 */

/* -------------------------------------------------------------------------------------------------
 * Interrupteurs des partenaires institutionnels (fermés par défaut)
 *
 * Consignes de la note TRA : pour Cap Contenu Local, les noms de l'ARSP et de l'ARMP « ne s'affichent qu'après
 * leur accord » ; pour Elle Fournit, le nom de l'ARMP « ne s'affiche qu'après confirmation de sa participation »
 * (l'ARSP, citée dans le texte d'Elle Fournit et dans l'appel à candidatures, reste affichée). Passer la valeur à
 * `true` une fois l'accord écrit reçu, puis déployer : les textes de présentation se complètent d'eux-mêmes.
 * ----------------------------------------------------------------------------------------------- */
export const PARTENAIRES_CONFIRMES: {
  capContenuLocalArsp: boolean;
  capContenuLocalArmp: boolean;
  elleFournitArmp: boolean;
} = {
  capContenuLocalArsp: false,
  capContenuLocalArmp: false,
  elleFournitArmp: false,
};

export const ARSP = "l'Autorité de Régulation de la Sous-traitance dans le Secteur Privé (ARSP)";
export const ARMP = "l'Autorité de Régulation des Marchés Publics (ARMP)";

/**
 * Inscriptions à Cap Contenu Local 2027 : fermées par défaut. Elles s'ouvrent (sur instruction de la Coordination
 * Générale, fin novembre 2026) en publiant dans l'administration (Administration > Événements) un événement de
 * rendez-vous « Cap Contenu Local », daté : la page de l'événement affiche alors le bouton « S'inscrire », qui mène
 * au formulaire de demande d'invitation de cet événement. Dépublier l'événement referme les inscriptions.
 */
export const CAP_CONTENU_LOCAL_EVENT_TYPE = "CAP_CONTENU_LOCAL";

/** Adresses stables des pages d'événements (QR codes des affiches). */
export const AGENDA_PAGES = {
  capContenuLocal: "/agenda/cap-contenu-local-2027",
  elleFournit: "/agenda/elle-fournit-2027",
  localContentShareAward: "/agenda/local-content-share-award-2028",
  conferenceSante: "/is-sante#conference-financement-participatif",
} as const;

/** Candidature en ligne Elle Fournit 2027 (espace de la candidate ; connexion ou inscription avec retour). */
export const ELLE_FOURNIT_CANDIDATURE = "/candidatures/elle-fournit-2027";

/** Fenêtre de candidature Elle Fournit 2027 : du vendredi 20 novembre 2026 au vendredi 5 février 2027 à 23 h 59 (heure de Kinshasa). */
export const ELLE_FOURNIT_OUVERTURE = new Date("2026-11-20T00:00:00+01:00");
export const ELLE_FOURNIT_CLOTURE = new Date("2027-02-05T23:59:59+01:00");

export type ElleFournitWindow = "avant" | "ouvert" | "clos";

export function elleFournitWindow(now: Date = new Date()): ElleFournitWindow {
  if (now < ELLE_FOURNIT_OUVERTURE) return "avant";
  return now <= ELLE_FOURNIT_CLOTURE ? "ouvert" : "clos";
}

/* -------------------------------------------------------------------------------------------------
 * Textes de présentation (repris de la note TRA, sections 6.0 à 6.3)
 * ----------------------------------------------------------------------------------------------- */

/** Texte 6.0. Sans accord, la phrase s'arrête à « réunit décideurs publics et entreprises » (aucun nom affiché). */
export function capContenuLocalPresentation(partners = PARTENAIRES_CONFIRMES): string {
  const names = [partners.capContenuLocalArsp && ARSP, partners.capContenuLocalArmp && ARMP].filter(Boolean) as string[];
  // Texte complet : « autour de l'Autorité [...] (ARSP) et de l'Autorité [...] (ARMP) ».
  const autour = names.length === 0 ? "" : ` autour de ${names.join(" et de ")}`;
  return (
    "À la veille de l'entrée en vigueur de la loi sur le contenu local, le Programme Génération Contenu Local réunit " +
    `décideurs publics et entreprises${autour}. Une journée pour savoir ce que la loi change, pour qui, et à partir de ` +
    "quand : plan triennal du contenu local, approvisionnement local, marchés publics réservés aux entreprises " +
    "congolaises. Participation gratuite, sur inscription."
  );
}

/** Suffixe « avec l'ARSP et l'ARMP » du titre de Cap Contenu Local, selon les accords reçus. */
export function capContenuLocalAvec(partners = PARTENAIRES_CONFIRMES): string {
  const names = [partners.capContenuLocalArsp && "l'ARSP", partners.capContenuLocalArmp && "l'ARMP"].filter(Boolean);
  return names.length ? `avec ${names.join(" et ")}` : "";
}

/** Organisateurs d'Elle Fournit : le Programme et l'ARSP, puis l'ARMP une fois sa participation confirmée. */
function elleFournitOrganisateurs(partners = PARTENAIRES_CONFIRMES): string {
  return partners.elleFournitArmp
    ? `le Programme Génération Contenu Local, ${ARSP} et ${ARMP} réunissent`
    : `le Programme Génération Contenu Local et ${ARSP} réunissent`;
}

/** Texte 6.1. */
export function elleFournitPresentation(partners = PARTENAIRES_CONFIRMES): string[] {
  return [
    "Du 8 au 12 mars 2027 à Kolwezi, en marge de la Journée internationale des droits des femmes, " +
      `${elleFournitOrganisateurs(partners)} les directeurs des opérations, des achats et des approvisionnements des ` +
      "entreprises privées, les acheteurs publics et des entreprises dirigées par des femmes. Cinq jours d'ateliers et de " +
      "rencontres d'affaires pour que les femmes deviennent fournisseurs des grands acheteurs. Les entreprises de femmes " +
      "candidatent en ligne, du 20 novembre 2026 au 5 février 2027 ; la participation est gratuite pour les entreprises " +
      "sélectionnées.",
    "Le mois de la femme se clôt à Kinshasa, du 29 au 31 mars 2027, par une seconde édition : bilan de Kolwezi, " +
      "rencontres avec les acheteurs de la capitale, pavillons internationaux et engagements des acheteurs.",
  ];
}

/** Suffixe « avec l'ARSP » (et l'ARMP une fois confirmée) du titre d'Elle Fournit (tableau de la section 6). */
export function elleFournitAvec(partners = PARTENAIRES_CONFIRMES): string {
  return partners.elleFournitArmp ? "avec l'ARSP et l'ARMP" : "avec l'ARSP";
}

/** Texte 6.2. */
export const CONFERENCE_SANTE_PRESENTATION =
  "Un rendez-vous annuel pour faire connaître les modèles de financement participatif de la recherche en santé et " +
  "réduire la dépendance aux financements extérieurs. Chercheurs, universités, institutions de santé, opérateurs Mobile " +
  "Money, mécènes, diaspora et décideurs publics s'y retrouvent pendant quatre jours : grande plénière, ateliers et " +
  "rencontres d'affaires, Pitch Day de projets de recherche en santé, remise des Prix. La Conférence relie la recherche " +
  "congolaise en santé au contenu local, pour que ses résultats deviennent des produits et des services fabriqués par " +
  "des entreprises congolaises. Première édition en février 2028, à Lubumbashi.";

export const CONFERENCE_SANTE_NOM = "Conférence Nationale du Financement Participatif de la Recherche en Santé";
export const CONFERENCE_SANTE_THEME =
  "Sortir de la dépendance : financer notre souveraineté sanitaire par la recherche et le contenu local";

/** Texte 6.3. */
export const LOCAL_CONTENT_SHARE_AWARD_PRESENTATION =
  "Le 30 juin 2028, à Kinshasa, deuxième anniversaire de la loi relative au contenu local, le Programme Génération " +
  "Contenu Local remet le Local Content Share Award — Trophées du Contenu Local. Au cours de la cérémonie, le " +
  "Programme dévoile le premier Index public des Licences Sociales d'Opérer. Les modalités de participation seront " +
  "publiées sur cette page.";

export const LOCAL_CONTENT_SHARE_AWARD_NOM = "Local Content Share Award — Trophées du Contenu Local";

/** Consigne de la note TRA : les Prix et distinctions sont propres au Programme. */
export const DISTINCTIONS_NOTE =
  "Les Prix et distinctions sont des distinctions propres au Programme Génération Contenu Local, sans équivalence avec une reconnaissance académique ou officielle.";

/* -------------------------------------------------------------------------------------------------
 * Entrées de l'agenda (« À venir », puis archives une fois passées)
 * ----------------------------------------------------------------------------------------------- */

export interface ProgrammedEvent {
  key: string;
  href: string;
  /** Libellé de rendez-vous (kicker), comme les types de l'agenda. */
  typeLabel: string;
  name: string;
  /** Précision du titre (thème, partenaires), affichée sous le nom. */
  detail?: string;
  dateLabel: string;
  timeLabel?: string;
  city: string;
  place: string;
  audiences: EventAudience[];
  audienceLabel: string;
  /** Tri chronologique. */
  sortDate: Date;
  /** Fin de l'événement (bascule dans les archives). */
  endDate: Date;
}

export function programmedEvents(partners = PARTENAIRES_CONFIRMES): ProgrammedEvent[] {
  const capAvec = capContenuLocalAvec(partners);
  return [
    {
      key: "cap-contenu-local-2027",
      href: AGENDA_PAGES.capContenuLocal,
      typeLabel: "Cap Contenu Local",
      name: "Cap Contenu Local 2027",
      detail: `« De la loi à la pratique : ce qui change pour les entreprises et les acheteurs publics »${capAvec ? `, ${capAvec}` : ""}`,
      dateLabel: "Mardi 29 décembre 2026",
      timeLabel: "De 8 h 30 à 17 h 00",
      city: "Kinshasa",
      place: "Kinshasa (salle à préciser)",
      audiences: ["ENTREPRISES", "PME"],
      audienceLabel: "Décideurs publics et entreprises",
      sortDate: new Date("2026-12-29T08:30:00+01:00"),
      endDate: new Date("2026-12-29T17:00:00+01:00"),
    },
    {
      key: "elle-fournit-2027-kolwezi",
      href: `${AGENDA_PAGES.elleFournit}#kolwezi`,
      typeLabel: "Bootcamps",
      name: "Bootcamp Elle Fournit 2027 (SheSupplies Bootcamp)",
      detail: `« Acheteurs publics et privés : ouvrir vos achats aux entreprises de femmes et au contenu local », ${elleFournitAvec(partners)}`,
      dateLabel: "Du 8 au 12 mars 2027",
      city: "Kolwezi",
      place: "Kolwezi, Lualaba (salle à préciser)",
      audiences: ["PME", "ENTREPRISES"],
      audienceLabel: "Entreprises dirigées par des femmes, acheteurs publics et privés",
      sortDate: new Date("2027-03-08T00:00:00+01:00"),
      endDate: new Date("2027-03-12T23:59:59+01:00"),
    },
    {
      key: "elle-fournit-2027-kinshasa",
      href: `${AGENDA_PAGES.elleFournit}#kinshasa`,
      typeLabel: "Bootcamps",
      name: "Bootcamp Elle Fournit 2027, édition de clôture du mois de la femme",
      dateLabel: "Du lundi 29 au mercredi 31 mars 2027",
      city: "Kinshasa",
      place: "Kinshasa (salle à préciser)",
      audiences: ["PME", "ENTREPRISES"],
      audienceLabel: "Entreprises dirigées par des femmes, acheteurs de la capitale",
      sortDate: new Date("2027-03-29T00:00:00+01:00"),
      endDate: new Date("2027-03-31T23:59:59+01:00"),
    },
    {
      key: "conference-financement-participatif-recherche-sante-2028",
      href: AGENDA_PAGES.conferenceSante,
      typeLabel: "IS-Santé GCL",
      name: `${CONFERENCE_SANTE_NOM}, édition inaugurale`,
      detail: `Thème : « ${CONFERENCE_SANTE_THEME} »`,
      dateLabel: "Février 2028 (jours à préciser)",
      city: "Lubumbashi",
      place: "Lubumbashi (salle à préciser)",
      audiences: ["ETUDIANTS", "ENTREPRISES"],
      audienceLabel: "Chercheurs, universités, institutions de santé, mécènes, diaspora et décideurs publics",
      sortDate: new Date("2028-02-01T00:00:00+01:00"),
      endDate: new Date("2028-02-29T23:59:59+01:00"),
    },
    {
      key: "local-content-share-award-2028",
      href: AGENDA_PAGES.localContentShareAward,
      typeLabel: "Trophées du Contenu Local",
      name: `${LOCAL_CONTENT_SHARE_AWARD_NOM} 2028`,
      detail: "Avec le dévoilement du premier Index public des Licences Sociales d'Opérer",
      dateLabel: "30 juin 2028",
      city: "Kinshasa",
      place: "Kinshasa (salle à préciser)",
      audiences: ["ETUDIANTS", "PME", "ENTREPRISES"],
      audienceLabel: "Sur invitation",
      sortDate: new Date("2028-06-30T00:00:00+01:00"),
      endDate: new Date("2028-06-30T23:59:59+01:00"),
    },
    // Foi et Prospérité (note GCL-SITE-2026-11-COR, section 5). La date du lancement officiel du Programme, citée
    // sans date dans la rubrique sponsoring, n'est pas publiée (point à valider par l'Incubateur). Sans ville
    // (`city` vide) : en ligne ou dans toutes les communautés partenaires.
    {
      key: "foi-et-prosperite-cloture-candidatures-conference-2027",
      href: "/foi-et-prosperite#conference-2027",
      typeLabel: "Foi et Prospérité",
      name: "Clôture des candidatures pour la Conférence, toutes catégories",
      detail: "Conférence Foi et Prospérité 2027",
      dateLabel: "30 juillet 2027",
      city: "",
      place: "En ligne",
      audiences: ["PME", "ENTREPRISES"],
      audienceLabel: "Toutes catégories",
      sortDate: new Date("2027-07-30T00:00:00+01:00"),
      endDate: new Date("2027-07-30T23:59:59+01:00"),
    },
    {
      key: "foi-et-prosperite-cloture-designations-bon-berger-2027",
      href: "/foi-et-prosperite#designation",
      typeLabel: "Foi et Prospérité",
      name: "Clôture des désignations des responsables religieux par les fidèles, Prix du Bon Berger 2027",
      dateLabel: "30 juillet 2027",
      timeLabel: "23 h 59 (heure de Kinshasa)",
      city: "",
      place: "Espace du fidèle sur la plateforme",
      audiences: ["PME"],
      audienceLabel: "Fidèles confirmés par leur communauté",
      sortDate: new Date("2027-07-30T00:01:00+01:00"),
      endDate: new Date("2027-07-30T23:59:00+01:00"),
    },
    {
      key: "foi-et-prosperite-levees-de-fonds-2027",
      href: "/foi-et-prosperite#levees-de-fonds-2027",
      typeLabel: "Foi et Prospérité",
      name: "Levées de fonds Foi et Prospérité 2027",
      detail: "Une fois par trimestre, le même jour dans toutes les communautés partenaires de chaque volet",
      dateLabel: "Selon le tableau des levées de fonds 2027 (mars, juin, septembre et décembre)",
      city: "",
      place: "Communautés partenaires",
      audiences: ["PME"],
      audienceLabel: "Fidèles des communautés partenaires",
      sortDate: new Date("2027-03-26T00:00:00+01:00"),
      endDate: new Date("2027-12-19T23:59:59+01:00"),
    },
    {
      key: "conference-foi-et-prosperite-2027",
      href: "/foi-et-prosperite#conference-2027",
      typeLabel: "Foi et Prospérité",
      name: "Conférence Foi et Prospérité 2027",
      detail: "« Croire et bâtir »",
      dateLabel: "Du 22 au 25 novembre 2027",
      city: "Kinshasa",
      place: "Kinshasa (salle à préciser)",
      audiences: ["PME", "ENTREPRISES"],
      audienceLabel: "Sur invitation, inscription obligatoire sur la plateforme",
      sortDate: new Date("2027-11-22T00:00:00+01:00"),
      endDate: new Date("2027-11-25T23:59:59+01:00"),
    },
  ];
}

/** Rendez-vous programmés de la période demandée, filtrés comme l'agenda (public, ville). */
export function listProgrammedEvents(params: {
  periode: "a-venir" | "passes";
  audience?: EventAudience;
  city?: string;
  now?: Date;
}): { events: ProgrammedEvent[]; cities: string[] } {
  const now = params.now ?? new Date();
  let events = programmedEvents().filter((e) => (params.periode === "passes" ? e.endDate < now : e.endDate >= now));
  if (params.audience) events = events.filter((e) => e.audiences.includes(params.audience as EventAudience));
  const cities = [...new Set(events.map((e) => e.city).filter(Boolean))];
  if (params.city) events = events.filter((e) => e.city.localeCompare(params.city as string, "fr", { sensitivity: "base" }) === 0);
  events.sort((a, b) => (params.periode === "passes" ? b.sortDate.getTime() - a.sortDate.getTime() : a.sortDate.getTime() - b.sortDate.getTime()));
  return { events, cities };
}
