import { TCO_PME, contactHref } from "@/lib/public-links";
import type { CodedDocumentKey } from "@/lib/resource-codes";

/**
 * Fichiers publics de la fiche B21 « Ressources à télécharger » (dossier complet développeur v7.5).
 * Les fichiers fournis dans le pack sont servis tels quels depuis /public/telechargements (adresses
 * stables, mises en cache) ; les TDR des guichets passent par l'API (ressources de type TDR, commande
 * `load_guichet_tdr`), le Pack Maturité 2027 par son formulaire (PDF publié par l'administration).
 */
export const PUBLIC_FILES = {
  noteMethodologiqueTco: {
    href: "/telechargements/Note_Methodologique_Calculateurs_TCO_GCL_v2026.10.pdf",
    version: "Version 2026.10",
    date: "octobre 2026",
    format: "PDF",
    size: "736 Ko",
  },
  // Note GCL-SITE-2026-11-TRA : le Protocole de transparence financière (PTF-GCL-2026) n'est plus public ; il se
  // télécharge dans l'espace partenaire, après connexion (bibliothèque protégée, code `protocole-transparence`).
} as const;

/**
 * Documents validés pour mise en ligne (dossier « documents-valides », état au 29 octobre 2026), rubriques 01
 * à 08 de l'index : PDF publics servis depuis /public/telechargements. Les documents de la rubrique 09 (« Sur
 * demande et tableau de bord ») ne sont jamais publiés ici. `size` en octets (taille du fichier livré).
 */
export const VALIDATED_DOCS = {
  brochureCampusTour: { file: "Brochure_De_l_auditoire_a_l_usine_GCL-BRO-2026-01.pdf", reference: "GCL-BRO-2026-01", size: 510013 },
  marchesQuiVousAttendent: { file: "Les_Marches_qui_vous_attendent_Guide_Etudiant-Chercheur_GCL.pdf", size: 13977784 },
  obstaclesQuiVousAttendent: { file: "Les_Obstacles_qui_vous_attendent_Guide_Etudiant-Chercheur_GCL.pdf", size: 6316305 },
  // Version 3 (mise à jour du 13 novembre 2026), même adresse que la version 2 qu'elle remplace.
  guideEtudiantChercheur: {
    file: "Guide_Etudiant-Chercheur_GCL_Regles_de_participation.pdf",
    reference: "GCL-GUIDE-ETU-2026-01",
    version: "Version 3",
    size: 2840355,
  },
  guideCalculateursTco: { file: "GCL_Guide_Utilisation_Calculateurs_TCO_GCL-GUT-2026-01.pdf", reference: "GCL-GUT-2026-01", size: 288508 },
  manuelMethodologie: {
    file: "Manuel_Methodologie_GCL_Memoire_Projet_Entreprise_v3.1_GCL-MPE-2026-02.pdf",
    reference: "GCL-MPE-2026-02",
    version: "Version 3.1",
    size: 1075425,
  },
  manuelReferent: { file: "Manuel_Referent_Scientifique_GCL_v2_GCL-MRS-2026-02.pdf", reference: "GCL-MRS-2026-02", size: 282638 },
  charteIntegriteAcademique: { file: "Charte_Integrite_Academique_GCL-CHA-ACAD-2026-03.pdf", reference: "GCL-CHA-ACAD-2026-03", size: 238960 },
  reglementPi: { file: "Reglement_Cadre_Propriete_Intellectuelle_GCL-PI-2026-01.pdf", reference: "GCL-PI-2026-01", size: 280475 },
  manuelMpme: { file: "Manuel_PME_GCL_Developpe.pdf", size: 768677 },
  noteIsf: { file: "Note_Methodologique_ISF_GCL-ISF-2026-01.pdf", reference: "GCL-ISF-2026-01", size: 368300 },
  manuelAudit: { file: "Manuel_Audit_Diagnostic_PME_GCL-AUD-PME-2026-01.pdf", reference: "GCL-AUD-PME-2026-01", size: 289344 },
  // Note GCL-SITE-2026-11-TRA, section 5 : CFD-PME-2026 (demande de préfinancement) retiré tant que le service n'est pas ouvert.
  cfdDo: { file: "Formulaire_Adhesion_Donneur_Ordre_CashFlowDirect_CFD-DO-2026.pdf", reference: "CFD-DO-2026", size: 229576 },
  demandeLabel: { file: "Formulaire_Demande_Label_Generation_Contenu_Local_LAB-GCL-2026.pdf", reference: "LAB-GCL-2026", size: 275227 },
  aQuoiServentNosDocuments: { file: "Fiche_A_quoi_servent_nos_documents_GCL.pdf", size: 330306 },
  guideConformite: {
    file: "GCL_Guide_Conformite_Entreprise_2026_v3.1_GCL-GCE-2026-03.pdf",
    reference: "GCL-GCE-2026-03",
    version: "Version 3.1",
    size: 770828,
  },
  noteIiac: { file: "Note_Methodologique_IIAC_GCL-IIAC-2026-01.pdf", reference: "GCL-IIAC-2026-01", size: 425732 },
  charteTuteurs: { file: "Charte_Tuteurs_Entreprise_GCL-CHA-TUT-2026-04.pdf", reference: "GCL-CHA-TUT-2026-04", size: 236546 },
  budgetRse: { file: "Votre_budget_RSE_au_service_du_contenu_local_GCL-RSE-2026-01.pdf", reference: "GCL-RSE-2026-01", size: 211530 },
  appelDetenteurs: {
    file: "AC-GCL-GUICHET-BREVETS-2026_Appel_Detenteurs_Technologies.pdf",
    reference: "AC-GCL-GUICHET-BREVETS-2026",
    size: 189362,
  },
  appelVerrous: {
    file: "AC-GCL-VERROUS-GUICHET-BREVETS-2026_Appel_Depot_Verrous.pdf",
    reference: "AC-GCL-VERROUS-GUICHET-BREVETS-2026",
    size: 183415,
  },
  charteParrains: { file: "Charte_College_Parrains_GCL-CHA-PAR-2026-06.pdf", reference: "GCL-CHA-PAR-2026-06", size: 257577 },
  // Note GCL-SITE-2026-11-TRA : Synthèse du Plan stratégique (budget 2027-2028 et part de 70 %) réservée à l'espace partenaire.
  politiqueEnvironnement: {
    file: "Politique_Engagement_Environnemental_GCL-POL-ENV-2026-01.pdf",
    reference: "GCL-POL-ENV-2026-01",
    size: 327274,
  },
  politiqueHarcelement: {
    file: "Politique_Tolerance_Zero_Harcelement_GCL-POL-ETH-2026-02.pdf",
    reference: "GCL-POL-ETH-2026-02",
    size: 265000,
  },
  politiqueCorruption: { file: "Politique_Anticorruption_GCL-POL-COR-2026-05.pdf", reference: "GCL-POL-COR-2026-05", size: 253209 },
  dispositifMesure: {
    file: "Dispositif_Mesure_Impact_GCL-DMI-2026-01.pdf",
    reference: "GCL-DMI-2026-01",
    version: "Version 1.2",
    size: 528339,
  },
  noteEmplois2052: { file: "Note_Methodologique_Emplois_2052_GCL-NM-EMP-2026-01.pdf", reference: "GCL-NM-EMP-2026-01", size: 281867 },
  // Integration du 6 novembre 2026 : documents verifiables par leur numero (/verification?ref=...), date « novembre 2026 ».
  // Note GCL-SITE-2026-11-TRA : la Note technique (GCL-NT-2026-01) est réservée à l'espace partenaire.
  manifeste: { file: "GCL_Manifeste_Transformateurs_Pionniers_v2.pdf", reference: "GCL-MAN-2026-01", version: "Version 2", size: 390186 },
  // Note technique GCL-NT-2026-01 : de nouveau publique (demande du 23 novembre 2026, lien « modèle économique » de la
  // page À propos), après avoir été réservée aux partenaires par la note GCL-SITE-2026-11-TRA.
  noteTechnique: { file: "GCL_Note_technique_modele_economique_v2_nov2026.pdf", reference: "GCL-NT-2026-01", version: "Version 2", size: 692758 },
  // Lois du 30 juin 2026, extraits du Journal officiel (numéro spécial du 8 juillet 2026) transmis le 24 novembre 2026.
  loi26017: { file: "Loi_26-017_du_30_juin_2026_Sous-traitance_Journal_officiel.pdf", date: "Journal officiel du 8 juillet 2026", size: 4937268 },
  loi26018: { file: "Loi_26-018_du_30_juin_2026_Contenu_local_Journal_officiel.pdf", date: "Journal officiel du 8 juillet 2026", size: 5762277 },
  // Note GCL-SITE-2026-11-RIT (annexe B) : documents de la Réserve des ingénieurs et du Guichet Brevets Clé en Main, publiés
  // tels quels (copie à l'octet près du dossier du 23 novembre 2026). Le modèle de lettre de la PME (Word et PDF) est dans
  // le registre des codes (src/lib/resource-codes.ts, `lettreRecommandationPme`). Page du guichet : src/lib/guichet-brevets.ts.
  reserveNoteCadrage: {
    file: "Reserve_Ingenieurs_Transfert_Technologique_GCL.pdf",
    reference: "GCL-RIT-2026-01",
    date: "novembre 2026",
    size: 365627,
  },
  reserveAppel: {
    file: "Appel_Candidatures_Reserve_Ingenieurs_GCL-RIT-2026-02.pdf",
    reference: "GCL-RIT-2026-02",
    date: "novembre 2026",
    size: 271403,
  },
  packBienvenue: {
    file: "Pack_Bienvenue_Detenteurs_Technologies_Brevets_GCL.pdf",
    reference: "GCL-GBC-2026-01",
    date: "novembre 2026",
    size: 818002,
  },
  packBienvenueCourt: { file: "Pack_Bienvenue_Brevets_GCL_Version_Courte.pdf", date: "novembre 2026", size: 309491 },
  welcomePack: {
    file: "Welcome_Pack_Technology_Patent_Holders_GCL.pdf",
    reference: "GCL-GBC-2026-01-EN",
    date: "novembre 2026",
    size: 806738,
  },
  welcomePackShort: { file: "Welcome_Pack_Patents_GCL_Short_Version.pdf", date: "novembre 2026", size: 305985 },
  syntheseArabe: { file: "Pack_Bienvenue_Synthese_Arabe_GCL.pdf", date: "novembre 2026", size: 177092 },
  syntheseChinois: { file: "Pack_Bienvenue_Synthese_Chinois_GCL.pdf", date: "novembre 2026", size: 785829 },
  noteTransfertTechnologie: {
    file: "Note_Transfert_Technologie_Investisseur_Detenteur_GCL.pdf",
    reference: "GCL-GBC-2026-04",
    date: "novembre 2026",
    size: 302303,
  },
} satisfies Record<string, ValidatedDocItem>;

/** `date` : date affichée sous le document (sinon celle de l'index des documents validés, octobre 2026). */
export interface ValidatedDocItem {
  file: string;
  reference?: string;
  version?: string;
  date?: string;
  size: number;
}

export type ValidatedDoc = keyof typeof VALIDATED_DOCS;


/* -------------------------------------------------------------------------------------------------
 * Catalogue de la page /ressources (fiche B21 du dossier v7.5)
 *
 * Une entrée par ligne de la fiche, dans l'ordre de la fiche. Pour ajouter un document : ajouter une
 * entrée à `RESOURCE_ENTRIES` (à l'endroit voulu dans sa rubrique), avec un résumé de 1 à 3 phrases tiré du
 * document lui-même (ce qu'il est, à qui il s'adresse). Un PDF publié dans /public/telechargements est
 * décrit par `source: { kind: "validated", doc: "<clé de VALIDATED_DOCS>" }` (ajouter d'abord la clé à
 * `VALIDATED_DOCS`) ; son aperçu est l'image /telechargements/apercus/<nom du PDF>.webp, produite par
 * `node scripts/generate-resource-thumbnails.mjs`.
 * ----------------------------------------------------------------------------------------------- */

/** Les huit rubriques de la fiche B21, dans l'ordre et avec les titres de la fiche. `id` sert d'ancre (/ressources#id). */
export const RESOURCE_CATEGORIES = [
  { id: "textes-de-reference", title: "1. Textes de référence", label: "Textes de référence" },
  { id: "etudiants-chercheurs", title: "2. Étudiants et chercheurs", label: "Étudiants et chercheurs" },
  { id: "encadreurs-universites-laboratoires", title: "3. Encadreurs, universités et laboratoires", label: "Encadreurs et laboratoires" },
  { id: "mpme", title: "4. MPME et start-up", label: "MPME et start-up" },
  { id: "entreprises", title: "5. Entreprises donneuses d'ordre", label: "Entreprises donneuses d'ordre" },
  { id: "detenteurs-technologies", title: "6. Détenteurs de technologies", label: "Détenteurs de technologies" },
  { id: "partenaires-transparence", title: "7. Partenaires et transparence", label: "Partenaires et transparence" },
  { id: "le-programme", title: "8. Le Programme", label: "Le Programme" },
] as const;

export type ResourceCategoryId = (typeof RESOURCE_CATEGORIES)[number]["id"];

/** Mode d'accès affiché en badge ; le libellé exact de la fiche va dans `accessNote`. */
export type ResourceAccessKind = "Libre" | "Tableau de bord" | "Sur demande" | "À paraître";

/** Provenance du ou des fichiers d'une entrée. */
export type ResourceSource =
  /** PDF validé servi depuis /public/telechargements (clé de `VALIDATED_DOCS`). */
  | { kind: "validated"; doc: ValidatedDoc }
  /** Fichier de `PUBLIC_FILES`. */
  | { kind: "public-file"; file: keyof typeof PUBLIC_FILES }
  /** Les 12 TDR des guichets, servis par l'API. */
  | { kind: "tdr" }
  /** Document du registre des codes (src/lib/resource-codes.ts) : fichiers publiés, ou page /ressources/<code> d'attente. */
  | { kind: "coded"; doc: CodedDocumentKey }
  /** Infographie de la fiche B22 (PNG écran et téléphone, français et anglais). */
  | { kind: "infographic"; name: "offre" | "etudiant" | "pme" }
  /** Pack Maturité 2027 : formulaire « Sur demande ». */
  | { kind: "pack-maturite" }
  /** Pages du site, outils du tableau de bord ou formulaires. */
  | { kind: "links"; links: { href: string; label: string; meta?: string }[] }
  /** Pas de lien public (document communiqué en cours d'instruction, par exemple). */
  | { kind: "none" }
  /** Document pas encore publié. */
  | { kind: "pending" };

export interface ResourceEntry {
  /** Identifiant stable (clé React, tests). */
  id: string;
  category: ResourceCategoryId;
  /** Titre de la fiche, sans la référence ni le sous-titre. */
  title: string;
  /** Précision de la fiche affichée sous le titre. */
  subtitle?: string;
  /** Référence du document (sinon celle de `VALIDATED_DOCS`). */
  reference?: string;
  /** Résumé factuel de 1 à 3 phrases, tiré du document. Facultatif pour un document « à paraître ». */
  summary?: string;
  /** « Pour qui », mot pour mot de la fiche. */
  audience: string;
  access: ResourceAccessKind;
  /** « Accès » mot pour mot de la fiche, s'il précise le badge. */
  accessNote?: string;
  source: ResourceSource;
}

const SUMMARY = {
  guideTco:
    "Mode d'emploi pratique, étape par étape, des trois calculateurs TCO du Programme : le calculateur du donneur d'ordre, l'argumentaire TCO de la MPME et le calculateur de viabilité des étudiants-chercheurs. Les résultats sont fournis à titre indicatif et dépendent des hypothèses saisies.",
  isf: "Note méthodologique et mode d'emploi de l'Indice de Solidité et de Fiabilité, qui aide un donneur d'ordre à passer en revue ses sous-traitants : solidité notée sur 100 points, fiabilité des informations exprimée en pourcentage. Une MPME peut aussi s'en servir pour s'auto-évaluer ; usage à titre indicatif.",
  reglementPi:
    "Règles par défaut pour protéger, partager et exploiter en RDC les résultats du mémoire-projet d'entreprise et de la co-incubation ; chaque convention de projet fixe la répartition des droits. Il s'applique aux étudiants-chercheurs, encadreurs, laboratoires, entreprises qui financent un verrou, détenteurs de technologies et MPME issues des projets.",
  charteAcademique:
    "Règles de conduite des encadreurs de la recherche (professeurs référents, laboratoires, membres scientifiques du Jury Spécial, encadreurs des bootcamps) : elle interdit notamment le chantage à l'évaluation ou à la propriété intellectuelle et les représailles académiques. Elle complète la Politique de tolérance zéro contre le harcèlement sexuel (GCL-POL-ETH-2026-02).",
  charteTuteurs:
    "Règles de conduite des tuteurs et maîtres de stage désignés par les entreprises qui accueillent sur leurs sites des étudiants-chercheurs, des résidents de bootcamp ou des équipes de MPME : elle interdit notamment le chantage à la validation et tout usage de l'autorité pour obtenir une faveur. Annexée aux conventions, elle engage contractuellement l'entreprise.",
} as const;

/** Note GCL-SITE-2026-11-TRA : documents qui contiennent des montants du budget, réservés à l'espace partenaire. */
const PARTNER_DOCUMENTS_LOGIN = `/connexion?next=${encodeURIComponent("/partenaire/documents-programme")}`;

export const RESOURCE_ENTRIES: ResourceEntry[] = [
  // 1. Textes de référence
  {
    id: "loi-26-017",
    category: "textes-de-reference",
    title: "Loi n° 26/017 du 30 juin 2026 relative à la sous-traitance dans le secteur privé",
    summary:
      "Loi qui réserve la sous-traitance aux sociétés à capitaux congolais et ouvre au moins 40 % des marchés sous-traités aux entreprises détenues par des jeunes de 18 à 35 ans.",
    audience: "Tous publics",
    access: "Libre",
    accessNote: "Libre (texte du Journal officiel)",
    source: { kind: "validated", doc: "loi26017" },
  },
  {
    id: "loi-26-018",
    category: "textes-de-reference",
    title: "Loi n° 26/018 du 30 juin 2026 relative au contenu local",
    summary:
      "Loi qui fixe, secteur par secteur, une participation minimale des Congolais au capital des entreprises et demande à chaque entreprise un plan triennal de contenu local. Elle entre en vigueur six mois après sa promulgation (article 40).",
    audience: "Tous publics",
    access: "Libre",
    accessNote: "Libre (texte du Journal officiel)",
    source: { kind: "validated", doc: "loi26018" },
  },
  {
    id: "loi-26-031",
    category: "textes-de-reference",
    title: "Loi n° 26/031 du 6 août 2026 relative à la recherche scientifique, technologique et à l'innovation",
    summary: "Loi qui organise la recherche scientifique, technologique et l'innovation ; elle fonde le volet recherche du Programme.",
    audience: "Tous publics",
    access: "À paraître",
    accessNote: "Libre (lien vers le texte officiel)",
    source: { kind: "pending" },
  },

  // 2. Étudiants et chercheurs
  {
    id: "marches-qui-vous-attendent",
    category: "etudiants-chercheurs",
    title: "Les marchés qui vous attendent",
    subtitle: "Guide des opportunités de l'étudiant-chercheur",
    summary:
      "Guide des opportunités de marché pour l'étudiant-chercheur entrepreneur : sous-traitance, commande publique, grands projets, marchés par secteur et par province, et les douze guichets sectoriels avec leurs sujets de recherche. Il s'adresse aux étudiants de licence, de master et de doctorat, aux jeunes diplômés et à leurs encadreurs, de toutes les disciplines.",
    audience: "Étudiants, chercheurs",
    access: "Libre",
    source: { kind: "validated", doc: "marchesQuiVousAttendent" },
  },
  {
    id: "brochure-campus-tour",
    category: "etudiants-chercheurs",
    title: "De l'auditoire à l'usine",
    subtitle: "Brochure du Campus Tour",
    summary:
      "Brochure du Campus Tour qui présente l'Initiative mémoire-projet d'entreprise : choisir son sujet parmi les verrous techniques publiés par les entreprises dans les 12 guichets sectoriels, puis suivre un parcours encadré de 24 mois. Elle s'adresse aux étudiants à partir de Bac+3, masterants, ingénieurs, doctorants et jeunes chercheurs congolais, en RDC et à l'étranger.",
    audience: "Étudiants, jeunes chercheurs",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "brochureCampusTour" },
  },
  {
    id: "obstacles-qui-vous-attendent",
    category: "etudiants-chercheurs",
    title: "Les obstacles qui vous attendent",
    subtitle: "Guide pour franchir les difficultés du parcours, de l'auditoire à l'entreprise",
    summary:
      "Guide qui décrit les difficultés du parcours, du doute personnel à la création d'entreprise, avec pour chacune ses signes avant-coureurs, la manière de la franchir et l'aide prévue par le Programme. Il s'adresse aux étudiants, à leurs encadreurs et à leurs familles.",
    audience: "Étudiants, chercheurs, encadreurs, familles",
    access: "Libre",
    source: { kind: "validated", doc: "obstaclesQuiVousAttendent" },
  },
  {
    id: "guide-etudiant-chercheur",
    category: "etudiants-chercheurs",
    title: "Guide de l'étudiant-chercheur",
    subtitle: "Règles de participation",
    summary:
      "Règles de participation à l'Initiative mémoire-projet d'entreprise et co-recherche : candidature, engagements, bourse, propriété intellectuelle, conduite et protection des données. Destiné aux étudiants, jeunes chercheurs et doctorants candidats au Programme.",
    audience: "Étudiants, chercheurs",
    access: "Libre",
    source: { kind: "validated", doc: "guideEtudiantChercheur" },
  },
  {
    id: "tdr-guichets",
    category: "etudiants-chercheurs",
    title: "Termes de référence des 12 guichets sectoriels",
    reference: "TDR-GCL-ATRC-2026 à TDR-GCL-SMAP-2026",
    summary:
      "Chaque document décrit un guichet sectoriel : contexte du secteur, objectifs, axes de recherche, profils recherchés, fonctionnement et règles. Ils s'adressent aux étudiants, chercheurs, encadreurs, laboratoires, entreprises et institutions.",
    audience: "Étudiants, chercheurs, entreprises",
    access: "Libre",
    source: { kind: "tdr" },
  },
  {
    id: "modele-d1",
    category: "etudiants-chercheurs",
    title: "Modèle de plan de recherche du mémoire-projet d'entreprise (D1)",
    summary:
      "Modèle à compléter par l'étudiant-chercheur avec son directeur de mémoire et le tuteur industriel : il traduit le verrou de l'entreprise en un projet de recherche mesurable sur douze mois. Déposé avant la signature de la convention tripartite, il sert de référence pour le suivi et l'évaluation par le Jury Spécial.",
    audience: "Étudiants, encadreurs",
    access: "Tableau de bord",
    source: { kind: "links", links: [{ href: "/connexion", label: "Mon espace", meta: "Word (DOCX)" }] },
  },
  {
    id: "grille-trl",
    category: "etudiants-chercheurs",
    // Intitulé du document GCL-TRL-2026-01 (novembre 2026) : le Programme délivre des attestations.
    title: "Grille d'évaluation et d'attestation du niveau de maturité",
    subtitle: "Niveau de maturité de la solution, registre des preuves, attestation GCL de niveau de maturité",
    reference: "GCL-TRL-2026-01",
    audience: "Étudiants, encadreurs, laboratoires, cabinet indépendant",
    access: "À paraître",
    accessNote: "Tableau de bord (outil en ligne)",
    source: { kind: "pending" },
  },
  {
    id: "modele-dti",
    category: "etudiants-chercheurs",
    title: "Modèle de Dossier technique d'industrialisation et son classeur",
    subtitle: "Nomenclature, AMDEC, plan de contrôle, gamme",
    reference: "GCL-DTI-2026-01",
    summary:
      "Modèle qui décrit comment la solution issue du mémoire sera produite ou délivrée de façon répétable, sûre et maîtrisée : version préliminaire au mois 12, version complète validée en année 2, avant la commande ferme.",
    audience: "Étudiants, encadreurs, MPME issues d'un mémoire",
    access: "À paraître",
    accessNote: "Tableau de bord",
    source: { kind: "pending" },
  },
  {
    id: "guide-tco-etudiants",
    category: "etudiants-chercheurs",
    title: "Guide d'utilisation des calculateurs TCO",
    subtitle: "Dont le calculateur de viabilité",
    summary: SUMMARY.guideTco,
    audience: "Étudiants-chercheurs",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "guideCalculateursTco" },
  },
  {
    id: "infographie-etudiant",
    category: "etudiants-chercheurs",
    title: "Infographie « Le parcours de l'étudiant-chercheur »",
    summary:
      "Le parcours de l'étudiant-chercheur en une image : les six étapes, le versement de la bourse sur livrables, les trois issues après le Jury Spécial, les conditions de participation et l'équipe d'accompagnement. En français et en anglais, en version écran et en version téléphone.",
    audience: "Étudiants, chercheurs",
    access: "Libre",
    source: { kind: "infographic", name: "etudiant" },
  },

  // 3. Encadreurs, universités et laboratoires
  {
    id: "manuel-methodologie",
    category: "encadreurs-universites-laboratoires",
    title: "Manuel de la méthodologie GCL",
    subtitle: "Élaboration du mémoire-projet d'entreprise",
    summary:
      "Méthode d'élaboration du mémoire-projet d'entreprise, orienté vers une commande ferme et adapté au contexte congolais à partir du modèle capstone nord-américain et du bìyè shèjì chinois ; il comprend le plan-type du mémoire et la grille du Jury Spécial. Destiné aux étudiants-chercheurs, professeurs, encadreurs, membres du Jury Spécial, entreprises partenaires et investisseurs.",
    audience: "Étudiants, encadreurs, laboratoires, entreprises",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "manuelMethodologie" },
  },
  {
    id: "manuel-referent",
    category: "encadreurs-universites-laboratoires",
    title: "Manuel du référent scientifique et du centre de recherche",
    summary:
      "Manuel qui explique au professeur, au directeur de mémoire ou de thèse et au responsable d'un laboratoire ou d'un centre de recherche son rôle dans l'encadrement d'un candidat du Programme. Il précise ce que le Programme prend en charge et ce qui reste de la responsabilité de l'institution.",
    audience: "Professeurs référents, laboratoires, centres de recherche",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "manuelReferent" },
  },
  {
    id: "charte-integrite-academique",
    category: "encadreurs-universites-laboratoires",
    title: "Charte d'intégrité académique",
    summary: SUMMARY.charteAcademique,
    audience: "Professeurs référents, laboratoires, centres de recherche",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "charteIntegriteAcademique" },
  },
  {
    id: "reglement-pi-encadreurs",
    category: "encadreurs-universites-laboratoires",
    title: "Règlement-cadre de la propriété intellectuelle",
    subtitle: "Protection, partage et exploitation des résultats",
    summary: SUMMARY.reglementPi,
    audience: "Étudiants-chercheurs, encadreurs, laboratoires, entreprises",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "reglementPi" },
  },
  {
    id: "modele-d2",
    category: "encadreurs-universites-laboratoires",
    title: "Modèle de convention d'accueil d'un étudiant-chercheur en laboratoire (D2)",
    summary:
      "Modèle de convention entre l'Incubateur, le laboratoire et l'étudiant-chercheur, qui fixe les conditions d'accueil en laboratoire pour les travaux du plan de recherche validé. Elle complète la convention tripartite du projet.",
    audience: "Laboratoires",
    access: "Tableau de bord",
    source: { kind: "links", links: [{ href: "/connexion", label: "Mon espace", meta: "Word (DOCX)" }] },
  },
  {
    id: "grille-jury-special",
    category: "encadreurs-universites-laboratoires",
    title: "Grille d'évaluation du Jury Spécial",
    summary:
      "Grille qui évalue le mémoire-projet d'entreprise sur six critères : rigueur scientifique et niveau TRL, dossier technique d'industrialisation, viabilité et conformité de la future MPME, Indice de Valeur Partagée, trajectoire vers la commande ferme, sécurité et environnement.",
    audience: "Encadreurs, membres du jury",
    access: "À paraître",
    accessNote: "Tableau de bord",
    source: { kind: "pending" },
  },
  {
    id: "guide-tco-referents",
    category: "encadreurs-universites-laboratoires",
    title: "Guide d'utilisation des calculateurs TCO",
    subtitle: "Rôle du professeur référent",
    summary: SUMMARY.guideTco,
    audience: "Professeurs référents, laboratoires",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "guideCalculateursTco" },
  },

  // 4. MPME et start-up
  {
    id: "manuel-mpme",
    category: "mpme",
    title: "Manuel MPME",
    subtitle: "Le Parcours MPME de Génération Contenu Local",
    summary:
      "Manuel du Parcours MPME pour les dirigeants de MPME congolaises déjà constituées : éligibilité, étapes du parcours jusqu'à l'Attestation GCL et à l'accès aux marchés, évaluation par la grille IVP, conseils pour gagner des marchés et monter en capacité.",
    audience: "MPME",
    access: "Libre",
    source: { kind: "validated", doc: "manuelMpme" },
  },
  {
    id: "grille-ivp-mpme",
    category: "mpme",
    title: "Grille IVP-MPME (version 4)",
    subtitle: "Auto-diagnostic de la MPME sur 100 points",
    summary:
      "Outil en ligne qui évalue la MPME sur 100 points, en cinq piliers dont le capital et la gouvernance, l'emploi et le travail décent et la capacité industrielle réelle. La même grille sert au diagnostic des auditeurs pour l'Attestation GCL.",
    audience: "MPME",
    access: "Tableau de bord",
    accessNote: "Tableau de bord (outil en ligne)",
    source: { kind: "links", links: [{ href: "/tableau-de-bord/pme", label: "Mon espace" }] },
  },
  {
    id: "argumentaire-tco-mpme",
    category: "mpme",
    title: "Argumentaire TCO MPME",
    subtitle: "Version indicative",
    summary:
      "Outil en ligne qui aide la MPME à défendre le prix de son offre face à une offre importée, en comptant le coût complet de possession (TCO). Ses résultats sont indicatifs.",
    audience: "MPME",
    access: "Tableau de bord",
    accessNote: "Tableau de bord (outil en ligne)",
    source: { kind: "links", links: [{ href: TCO_PME, label: "Mon espace" }] },
  },
  {
    id: "guide-tco-mpme",
    category: "mpme",
    title: "Guide d'utilisation des calculateurs TCO",
    summary: SUMMARY.guideTco,
    audience: "MPME",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "guideCalculateursTco" },
  },
  {
    id: "isf-mpme",
    category: "mpme",
    title: "Indice de Solidité et de Fiabilité",
    subtitle: "Comment les donneurs d'ordre évaluent leurs sous-traitants",
    summary: SUMMARY.isf,
    audience: "MPME",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "noteIsf" },
  },
  {
    id: "manuel-audit",
    category: "mpme",
    title: "Manuel d'audit du diagnostic MPME",
    subtitle: "Comment le Programme évalue les MPME",
    summary:
      "Procédure du diagnostic IVP-MPME (grille version 4) : qui audite, quelles pièces sont demandées, quels contrôles sont faits sur place, comment la note est établie et contestée et comment le rapport est rédigé. Il s'adresse aux auditeurs et aux MPME candidates à l'Attestation GCL.",
    audience: "MPME",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "manuelAudit" },
  },
  {
    id: "barometre-fournisseurs",
    category: "mpme",
    title: "Baromètre des fournisseurs",
    subtitle: "Noter anonymement vos grands clients : paiement, contrat, intégrité",
    reference: "GCL-BDF-2026-01",
    summary:
      "Questionnaire annuel de douze questions par lequel les MPME fournisseurs notent leur client : paiement, respect du contrat, loyauté et intégrité, accompagnement, dialogue et recours.",
    audience: "MPME",
    access: "À paraître",
    accessNote: "Tableau de bord (questionnaire en ligne, anonyme)",
    source: { kind: "pending" },
  },
  {
    id: "fiche-feq",
    category: "mpme",
    title: "Fiche annuelle environnement et qualité",
    reference: "GCL-FEQ-2026-01",
    summary:
      "Fiche remplie chaque année par la MPME avec son dossier de suivi : énergie, eau, déchets et incidents, puis qualité des produits livrés (lots refusés, réclamations, retours sous garantie).",
    audience: "MPME attestées",
    access: "À paraître",
    accessNote: "Tableau de bord (suivi annuel de l'Attestation)",
    source: { kind: "pending" },
  },
  {
    id: "questionnaire-salaries",
    category: "mpme",
    title: "Questionnaire anonyme des salariés",
    subtitle: "Recueilli par les auditeurs lors de l'audit d'Attestation",
    reference: "GCL-QSP-2026-01",
    summary:
      "Dix questions fermées posées aux salariés hors de la présence de la direction : paiement des salaires, déclaration CNSS, contrat écrit, protection, formation, absence de harcèlement et de violence.",
    audience: "MPME et leurs salariés",
    access: "À paraître",
    accessNote: "Libre (PDF), dans le Dispositif de mesure",
    source: { kind: "pending" },
  },
  {
    id: "cfd-pme",
    category: "mpme",
    title: "Cash-Flow Direct : demande de préfinancement de facture",
    reference: "CFD-PME-2026",
    summary:
      "Formulaire par lequel une MPME sous-traitante demande le préfinancement d'une facture par Cash-Flow Direct, le service de préfinancement des factures du Programme. Le service Cash-Flow Direct ouvrira le 31 décembre 2027. Vous serez informé dès son ouverture.",
    audience: "MPME",
    access: "À paraître",
    accessNote: "Dépôt en ligne dans le tableau de bord MPME, à partir du 31 décembre 2027",
    source: { kind: "pending" },
  },
  {
    id: "infographie-mpme",
    category: "mpme",
    title: "Infographie « Le Parcours MPME »",
    summary:
      "Le Parcours MPME en une image : les six étapes, le barème de classification IVP-MPME (A, B, C, D), ce que le parcours ouvre aux MPME (contrats, trésorerie, croissance), les publics concernés et l'équipe d'accompagnement. En français et en anglais, en version écran et en version téléphone.",
    audience: "MPME",
    access: "Libre",
    source: { kind: "infographic", name: "pme" },
  },

  // 5. Entreprises donneuses d'ordre
  {
    id: "pack-maturite",
    category: "entreprises",
    title: "Pack Maturité 2027",
    reference: "GCL-PM-2027-01",
    summary:
      "Offre d'accompagnement des donneurs d'ordre vers la conformité et la performance au contenu local, qui mobilise l'ISF, la Matrice IIAC, les calculateurs TCO, l'Indice de Valeur Partagée et le Guide de conformité. Destiné aux directions générales, juridiques, des achats et de la chaîne d'approvisionnement des entreprises publiques et privées.",
    audience: "Entreprises",
    access: "Sur demande",
    source: { kind: "pack-maturite" },
  },
  {
    id: "isf-entreprises",
    category: "entreprises",
    title: "Indice de Solidité et de Fiabilité",
    subtitle: "Note méthodologique",
    summary: SUMMARY.isf,
    audience: "Entreprises, directions achats et conformité",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "noteIsf" },
  },
  {
    id: "classeur-isf",
    category: "entreprises",
    title: "Classeur ISF",
    subtitle: "Grille de notation des sous-traitants",
    summary: "Classeur de notation des sous-traitants (grille, référentiel, paramètres et synthèse), décrit dans la note méthodologique de l'ISF.",
    audience: "Donneurs d'ordre",
    access: "À paraître",
    accessNote: "Tableau de bord des donneurs d'ordre",
    source: { kind: "pending" },
  },
  {
    id: "matrice-iiac",
    category: "entreprises",
    title: "Matrice IIAC",
    subtitle: "Cartographier ses achats pour bâtir le plan triennal : note méthodologique",
    summary:
      "La Matrice IIAC cartographie le portefeuille d'achats, classe chaque catégorie dans l'un de quatre quadrants et en déduit une trajectoire indicative sur trois ans, pour préparer le plan triennal de contenu local demandé par la Loi n° 26/018. Note destinée aux directions des achats, de la chaîne d'approvisionnement et du contenu local.",
    audience: "Entreprises, directions achats et contenu local",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "noteIiac" },
  },
  {
    id: "classeur-iiac",
    category: "entreprises",
    title: "Classeur IIAC",
    subtitle: "Cartographie des achats et trajectoire triennale",
    summary: "Classeur de la Matrice IIAC (cartographie, échelles, paramètres, synthèse et matrice), décrit dans sa note méthodologique.",
    audience: "Donneurs d'ordre",
    access: "À paraître",
    accessNote: "Tableau de bord des donneurs d'ordre",
    source: { kind: "pending" },
  },
  {
    id: "resultats-barometres",
    category: "entreprises",
    title: "Résultats du Baromètre des fournisseurs (à partir de 5 réponses) et du Baromètre citoyen",
    audience: "Donneurs d'ordre",
    access: "À paraître",
    accessNote: "Tableau de bord des donneurs d'ordre",
    source: { kind: "pending" },
  },
  {
    id: "indice-integrite",
    category: "entreprises",
    title: "Indice d'intégrité et de transparence",
    subtitle: "Grille appliquée par l'auditeur indépendant avant toute commande ferme",
    reference: "GCL-IIT-2026-01",
    summary:
      "Note sur 100 établie par l'auditeur indépendant pour les entreprises candidates à une commande ferme, à Cash-Flow Direct ou au Label : bénéficiaires effectifs, marchés dématérialisés, traçabilité bancaire des paiements, dispositif d'alerte, antécédents et audits.",
    audience: "Donneurs d'ordre et MPME candidates",
    access: "Sur demande",
    accessNote: "Communiquée lors de l'instruction du dossier",
    source: { kind: "none" },
  },
  {
    id: "charte-tuteurs-entreprises",
    category: "entreprises",
    title: "Charte des tuteurs en entreprise",
    summary: SUMMARY.charteTuteurs,
    audience: "Entreprises d'accueil, tuteurs",
    access: "Libre",
    accessNote: "Libre (PDF) ; engagement des tuteurs déposé dans le tableau de bord",
    source: { kind: "validated", doc: "charteTuteurs" },
  },
  {
    id: "reglement-pi-entreprises",
    category: "entreprises",
    title: "Règlement-cadre de la propriété intellectuelle",
    subtitle: "Droits de l'entreprise qui finance un verrou",
    summary: SUMMARY.reglementPi,
    audience: "Entreprises donneuses d'ordre",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "reglementPi" },
  },
  {
    id: "budget-rse",
    category: "entreprises",
    title: "Votre budget RSE au service du contenu local",
    summary:
      "Propositions pour orienter une partie du budget RSE vers des capacités productives congolaises (recherche sur commande, ateliers, bancs d'essai et laboratoires partagés, fournisseurs locaux), en lien avec le plan triennal de contenu local de la Loi n° 26/018. Destiné aux directions générales, financières, RSE et achats.",
    audience: "Entreprises, directions RSE et financières",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "budgetRse" },
  },
  {
    id: "convention-rse",
    category: "entreprises",
    title: "Modèle de convention-cadre tripartite RSE",
    reference: "GCL-RSE-CONV-2026-01",
    summary:
      "Modèle de convention entre une entreprise, l'Incubateur et un établissement académique ou de recherche pour affecter un budget RSE à la recherche appliquée, à la mise à niveau des MPME et au transfert de technologies.",
    audience: "Entreprises, universités, laboratoires",
    access: "Sur demande",
    accessNote: "Sur demande, tableau de bord des donneurs d'ordre",
    source: { kind: "pending" },
  },
  {
    id: "offre-services",
    category: "entreprises",
    title: "Offre de services : conformité au contenu local",
    summary:
      "Offre de GCL Group SAS pour la conformité aux Lois n° 26/017 et 26/018 dans tous les secteurs : grilles d'évaluation, vérification des bénéficiaires effectifs et des régularités fiscale et sociale, traçabilité des décisions d'achat et mise à niveau des MPME.",
    audience: "Entreprises",
    access: "Sur demande",
    source: { kind: "pending" },
  },
  {
    id: "pack-sponsoring",
    category: "entreprises",
    title: "Pack Sponsoring 2027",
    subtitle: "Devenir sponsor des événements du Programme",
    summary: "Présentera les formules de partenariat des événements du Programme et leurs contreparties.",
    audience: "Entreprises, sponsors",
    access: "À paraître",
    accessNote: "Sur demande, à paraître",
    source: { kind: "links", links: [{ href: `${contactHref("sponsoring")}#ecrivez-nous`, label: "Demander le Pack Sponsoring 2027" }] },
  },
  {
    id: "note-methodologique-tco",
    category: "entreprises",
    title: "Note méthodologique des calculateurs TCO",
    subtitle: "Version 2026.10, à titre indicatif",
    summary:
      "Formules, hypothèses, limites et protocole de validation des trois calculateurs TCO du Programme (donneur d'ordre, MPME, étudiants-chercheurs). C'est la référence pour expliquer, vérifier ou contester un résultat ; usage à titre indicatif, en attente de revue indépendante.",
    audience: "Entreprises, acheteurs, chercheurs",
    access: "Libre",
    source: { kind: "public-file", file: "noteMethodologiqueTco" },
  },
  {
    id: "guide-tco-entreprises",
    category: "entreprises",
    title: "Guide d'utilisation des calculateurs TCO",
    subtitle: "Mode d'emploi pour les acheteurs, les MPME, les étudiants et les professeurs, à titre indicatif",
    summary: SUMMARY.guideTco,
    audience: "Entreprises, acheteurs, MPME",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "guideCalculateursTco" },
  },
  {
    id: "cfd-do",
    category: "entreprises",
    title: "Cash-Flow Direct : formulaire d'adhésion du donneur d'ordre",
    summary:
      "Formulaire d'adhésion du donneur d'ordre à la convention Cash-Flow Direct, avec son engagement de paiement et le parrainage de sous-traitants. Ouvert aux entreprises privées et publiques titulaires du Label Génération Contenu Local ; l'adhésion se fait en ligne dans le tableau de bord.",
    audience: "Entreprises privées et publiques",
    access: "Libre",
    accessNote: "Libre (PDF) ; adhésion en ligne dans le tableau de bord",
    source: { kind: "validated", doc: "cfdDo" },
  },
  {
    id: "demande-label",
    category: "entreprises",
    title: "Demande du Label Génération Contenu Local",
    subtitle: "Pour information",
    summary:
      "Formulaire de demande initiale, de renouvellement, de suivi annuel ou de réexamen du Label Génération Contenu Local, délivré par l'Incubateur après audit indépendant sur la base du Score GCL. Publié pour information : la demande se fait en ligne dans le tableau de bord.",
    audience: "Entreprises privées et publiques",
    access: "Libre",
    accessNote: "Libre (PDF) ; demande en ligne dans le tableau de bord",
    source: { kind: "validated", doc: "demandeLabel" },
  },
  {
    id: "a-quoi-servent-nos-documents",
    category: "entreprises",
    title: "Fiche « À quoi servent nos documents ? »",
    subtitle: "MPME, donneurs d'ordre, financeurs",
    summary:
      "Fiche qui explique ce qu'apportent l'Attestation GCL, le Label, le Registre de la propriété réelle, Cash-Flow Direct, les rapports TCO et le Score GCL à la MPME, au donneur d'ordre, aux banques et aux bailleurs. Tous ces documents se vérifient en ligne.",
    audience: "Tous",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "aQuoiServentNosDocuments" },
  },
  {
    id: "guide-conformite",
    category: "entreprises",
    title: "Guide de conformité de l'entreprise",
    subtitle: "Lois n° 26/017, 26/018 et 26/031 : obligations légales et outils du Programme",
    summary:
      "Guide des obligations légales des entreprises au titre des Lois n° 26/017, 26/018 et 26/031 et des outils du Programme qui aident à les respecter. Il distingue toujours le droit congolais de la méthodologie propre au Programme.",
    audience: "Entreprises, MPME, partenaires",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "guideConformite" },
  },

  // 6. Détenteurs de technologies
  {
    id: "appel-detenteurs",
    category: "detenteurs-technologies",
    title: "Appel aux détenteurs de technologies",
    subtitle: "Guichet international",
    summary:
      "Appel à candidatures internationales du Guichet Co-Research & Tech Transfer, ouvert aux chercheurs, ingénieurs, inventeurs et entreprises de tout pays, diaspora congolaise comprise, qui détiennent un brevet ou une technologie validée en conditions réelles (TRL 9). Le Programme les met en relation avec des partenaires congolais pour déployer la technologie en RDC, sous licence ou par apport, avec un compagnonnage technique de 12 à 24 mois.",
    audience: "Détenteurs de technologies et de brevets",
    access: "Libre",
    source: { kind: "validated", doc: "appelDetenteurs" },
  },
  {
    id: "appel-verrous",
    category: "detenteurs-technologies",
    title: "Appel au dépôt de verrous pour le Guichet international",
    summary:
      "Appel aux entreprises privées et publiques qui dépendent d'une technologie importée que personne ne sait produire ou entretenir en RDC. Le verrou déposé est présenté à des détenteurs de technologies éprouvées, puis le Programme structure une solution produite localement, avec un transfert de savoir-faire vérifié.",
    audience: "Entreprises",
    access: "Libre",
    source: { kind: "validated", doc: "appelVerrous" },
  },
  // Note GCL-SITE-2026-11-RIT (chapitre 2.2 et annexe B) : documents du Guichet Brevets Clé en Main (/guichet-brevets),
  // puis de la Réserve des ingénieurs du transfert technologique (/reserve-ingenieurs), sous-page du guichet.
  {
    id: "pack-bienvenue-brevets",
    category: "detenteurs-technologies",
    title: "Pack Bienvenue : détenteurs de technologies et de brevets",
    subtitle: "Guichet Brevets Clé en Main",
    summary:
      "Ce pack s'adresse aux entreprises, inventeurs, centres de recherche et fonds technologiques, étrangers ou de la diaspora, qui détiennent une technologie éprouvée et souhaitent la voir produite en République Démocratique du Congo avec un partenaire congolais. Il présente le Guichet Brevets Clé en Main, les trois formules de partenariat (licence, cession, société commune), le parcours étape par étape et la protection de la propriété intellectuelle en RDC.",
    audience: "Détenteurs de technologies et de brevets",
    access: "Libre",
    accessNote: "Libre (PDF, 59 pages)",
    source: { kind: "validated", doc: "packBienvenue" },
  },
  {
    id: "pack-bienvenue-brevets-court",
    category: "detenteurs-technologies",
    title: "Pack Bienvenue : version courte",
    subtitle: "Guichet Brevets Clé en Main, version imprimable",
    summary:
      "Vous détenez une technologie éprouvée. Nous vous mettons en relation avec une entreprise congolaise qualifiée pour la produire en RDC, sous licence ou au sein d'une société commune, et nous accompagnons le transfert jusqu'à la maîtrise locale.",
    audience: "Détenteurs de technologies et de brevets",
    access: "Libre",
    accessNote: "Libre (PDF, 10 pages, imprimable)",
    source: { kind: "validated", doc: "packBienvenueCourt" },
  },
  {
    id: "welcome-pack-patents",
    category: "detenteurs-technologies",
    title: "Welcome Pack: technology and patent holders",
    subtitle: "Version anglaise du Pack Bienvenue (Turnkey Patent Desk)",
    summary:
      "Version anglaise du Pack Bienvenue, pour les entreprises, inventeurs, centres de recherche et fonds technologiques, étrangers ou de la diaspora, qui détiennent une technologie éprouvée et souhaitent la voir produite en RDC avec un partenaire congolais. En cas de divergence, la version française fait foi.",
    audience: "Détenteurs de technologies et de brevets (anglais)",
    access: "Libre",
    accessNote: "Libre (PDF, 58 pages, en anglais)",
    source: { kind: "validated", doc: "welcomePack" },
  },
  {
    id: "welcome-pack-patents-short",
    category: "detenteurs-technologies",
    title: "Welcome Pack: short version",
    subtitle: "Version anglaise imprimable du Pack Bienvenue",
    summary:
      "Version courte du Welcome Pack, en anglais : les trois formules (licence, cession, société commune), ce qu'apporte le Programme et les sept étapes, de l'inscription à la production.",
    audience: "Détenteurs de technologies et de brevets (anglais)",
    access: "Libre",
    accessNote: "Libre (PDF, 10 pages, en anglais, imprimable)",
    source: { kind: "validated", doc: "welcomePackShort" },
  },
  {
    id: "pack-bienvenue-synthese-arabe",
    category: "detenteurs-technologies",
    title: "Synthèse du Pack Bienvenue en arabe",
    subtitle: "حقيبة الترحيب",
    summary:
      "Synthèse en arabe du Pack Bienvenue destiné aux détenteurs de technologies et de brevets : pourquoi produire en RDC maintenant, les formules de partenariat et l'inscription gratuite au Guichet Brevets Clé en Main.",
    audience: "Détenteurs de technologies et de brevets (arabe)",
    access: "Libre",
    accessNote: "Libre (PDF, 4 pages, en arabe)",
    source: { kind: "validated", doc: "syntheseArabe" },
  },
  {
    id: "pack-bienvenue-synthese-chinois",
    category: "detenteurs-technologies",
    title: "Synthèse du Pack Bienvenue en chinois",
    subtitle: "欢迎手册",
    summary:
      "Synthèse en chinois du Pack Bienvenue destiné aux détenteurs de technologies et de brevets : pourquoi produire en RDC maintenant, les trois formules de partenariat, les sept étapes de l'inscription à la production et l'offre Pionniers.",
    audience: "Détenteurs de technologies et de brevets (chinois)",
    access: "Libre",
    accessNote: "Libre (PDF, 4 pages, en chinois)",
    source: { kind: "validated", doc: "syntheseChinois" },
  },
  {
    id: "note-transfert-technologie",
    category: "detenteurs-technologies",
    title: "Le transfert de technologie expliqué",
    subtitle: "Investisseur ou détenteur de technologie ?",
    summary:
      "L'investisseur apporte l'argent ; le détenteur de technologie apporte le savoir. La note explique la différence entre attirer un investisseur et attirer un détenteur de technologie, pourquoi le Programme privilégie les détenteurs, et comment se déroule concrètement un transfert.",
    audience: "Partenaires institutionnels, donneurs d'ordre, médias",
    access: "Libre",
    accessNote: "Libre (PDF, 13 pages)",
    source: { kind: "validated", doc: "noteTransfertTechnologie" },
  },
  {
    id: "reserve-ingenieurs-note-cadrage",
    category: "detenteurs-technologies",
    title: "Réserve des ingénieurs du transfert technologique",
    subtitle: "Note de cadrage",
    summary:
      "Note de cadrage de la Réserve, qui constitue à l'avance les compétences congolaises capables d'acquérir, de maîtriser et de diffuser les technologies transférées. La Réserve recense, vérifie et prépare des ingénieurs et techniciens congolais pour qu'ils puissent partir se former chez un détenteur de technologie dès qu'une opportunité se présente ; chaque formation est rattachée à une MPME ou à une société commune.",
    audience: "Ingénieurs, techniciens et spécialistes congolais ; PME ; détenteurs de technologies",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "reserveNoteCadrage" },
  },
  {
    id: "reserve-ingenieurs-appel",
    category: "detenteurs-technologies",
    title: "Appel à candidatures : Réserve des ingénieurs du transfert technologique",
    summary:
      "Appel aux ingénieurs, techniciens supérieurs et spécialistes de nationalité congolaise, au pays ou dans la diaspora, femmes et hommes, de toutes les provinces ; chaque candidature est accompagnée de la recommandation d'une PME congolaise. Ouverture le 30 novembre 2026 ; les dossiers complets reçus avant le 31 janvier 2027 sont traités en priorité. Candidature gratuite, uniquement en ligne.",
    audience: "Ingénieurs, techniciens supérieurs et spécialistes congolais, au pays ou dans la diaspora",
    access: "Libre",
    accessNote: "Libre (PDF) ; candidature en ligne sur la page de la Réserve",
    source: { kind: "validated", doc: "reserveAppel" },
  },
  {
    id: "reserve-ingenieurs-lettre-pme",
    category: "detenteurs-technologies",
    title: "Modèle de lettre de recommandation de la PME",
    subtitle: "Réserve des ingénieurs du transfert technologique",
    reference: "GCL-RIT-2026-03",
    audience: "PME congolaises qui recommandent un candidat à la Réserve",
    access: "Libre",
    accessNote: "Libre (Word et PDF)",
    source: { kind: "coded", doc: "lettreRecommandationPme" },
  },

  // 7. Partenaires et transparence
  {
    id: "protocole-transparence",
    category: "partenaires-transparence",
    title: "Protocole de transparence financière",
    summary:
      "Annexe type aux conventions de partenariat : elle fixe les règles de gestion, de suivi et de contrôle des fonds confiés à l'Incubateur, ainsi que les informations auxquelles le partenaire a accès, leur niveau de détail et leur fréquence de mise à jour.",
    audience: "Donateurs, partenaires et autorités",
    access: "Tableau de bord",
    accessNote: "Espace partenaire, après connexion",
    source: { kind: "links", links: [{ href: PARTNER_DOCUMENTS_LOGIN, label: "Espace partenaire (connexion)" }] },
  },

  {
    id: "charte-parrains",
    category: "partenaires-transparence",
    title: "Charte du Collège des Parrains institutionnels",
    summary:
      "Charte du Collège des Parrains institutionnels, personnalités qui veillent à l'éthique du Programme, le font connaître et assurent sa continuité. Le Collège n'a aucun pouvoir de gestion, de décision ou d'évaluation.",
    audience: "Tous publics, parrains",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "charteParrains" },
  },
  {
    id: "budget-previsionnel",
    category: "partenaires-transparence",
    title: "Budget du Programme et son exécution",
    summary:
      "Le budget du Programme, sa répartition et son exécution sont réservés aux donateurs, aux partenaires et aux autorités qui en font la demande. Les règles d'engagement, de contrôle et d'audit sont publiées sur la page Transparence et équité.",
    audience: "Donateurs, partenaires et autorités",
    access: "Tableau de bord",
    accessNote: "Espace partenaire, après connexion, ou sur demande écrite",
    source: { kind: "links", links: [{ href: PARTNER_DOCUMENTS_LOGIN, label: "Espace partenaire (connexion)" }] },
  },

  {
    id: "rapports-annuels",
    category: "partenaires-transparence",
    title: "Rapports annuels d'activité et états financiers audités",
    audience: "Tous publics",
    access: "À paraître",
    accessNote: "Libre, à paraître",
    source: { kind: "pending" },
  },

  // 8. Le Programme
  {
    id: "presentation-programme",
    category: "le-programme",
    title: "Présentation du Programme Génération Contenu Local",
    audience: "Tous publics",
    access: "À paraître",
    accessNote: "Libre",
    source: { kind: "pending" },
  },
  {
    id: "plan-strategique",
    category: "le-programme",
    title: "Plan stratégique 2027-2031",
    subtitle: "Synthèse",
    summary:
      "Synthèse du plan adopté par le Conseil d'Administration le 16 septembre 2026 : trois orientations de changement (transformation structurelle, ne laisser personne de côté, bâtir la résilience) et sept solutions phares pour outiller l'exécution des lois sur la sous-traitance, le contenu local et la recherche.",
    audience: "Donateurs, partenaires et autorités",
    access: "Tableau de bord",
    accessNote: "Espace partenaire, après connexion",
    source: { kind: "links", links: [{ href: PARTNER_DOCUMENTS_LOGIN, label: "Espace partenaire (connexion)" }] },
  },

  {
    id: "politique-environnement",
    category: "le-programme",
    title: "Politique et engagement environnemental",
    summary:
      "Les quatre engagements environnementaux du Programme : décarboner les chaînes d'approvisionnement, intégrer l'environnement dans ses outils d'évaluation, faire de l'économie circulaire un sujet de recherche et une filière d'entreprises, et s'appliquer à lui-même ses propres règles. Elle concerne l'Incubateur, GCL Group SAS et les projets, MPME et sites accompagnés.",
    audience: "Tous publics, entreprises, MPME, partenaires",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "politiqueEnvironnement" },
  },
  {
    id: "politique-harcelement",
    category: "le-programme",
    title: "Politique de tolérance zéro contre le harcèlement sexuel, l'exploitation et les abus sexuels",
    summary:
      "Tolérance zéro à l'égard du harcèlement sexuel, de l'exploitation et des abus sexuels, du chantage et de tout abus d'autorité à caractère sexuel, pour toute personne qui agit pour le Programme ou y participe. Elle indique comment signaler un fait et être écouté.",
    audience: "Tous publics",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "politiqueHarcelement" },
  },
  {
    id: "charte-integrite-academique-programme",
    category: "le-programme",
    title: "Charte d'intégrité académique",
    subtitle: "Protection contre le harcèlement et l'abus d'autorité dans l'encadrement",
    summary: SUMMARY.charteAcademique,
    audience: "Encadreurs, laboratoires, étudiants-chercheurs",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "charteIntegriteAcademique" },
  },
  {
    id: "charte-tuteurs-programme",
    category: "le-programme",
    title: "Charte des tuteurs en entreprise",
    subtitle: "Intégrité et protection sur les sites industriels",
    summary: SUMMARY.charteTuteurs,
    audience: "Entreprises d'accueil, tuteurs, étudiants-chercheurs, MPME",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "charteTuteurs" },
  },
  {
    id: "politique-corruption",
    category: "le-programme",
    title: "Politique de tolérance zéro contre la corruption, les prête-noms et la fraude",
    summary:
      "Tolérance zéro à l'égard de la corruption, du trafic d'influence, du favoritisme, des prête-noms et de la fraude dans toutes les relations avec le Programme : équipes, évaluateurs, encadreurs, MPME, donneurs d'ordre, prestataires et partenaires. Elle indique comment signaler un fait, y compris de façon anonyme.",
    audience: "Tous publics",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "politiqueCorruption" },
  },
  {
    id: "dispositif-mesure",
    category: "le-programme",
    title: "Dispositif de mesure, de suivi d'impact et de redevabilité",
    subtitle: "Qui renseigne, qui vérifie, qui voit quoi",
    summary:
      "Pour chaque outil de mesure du Programme, le dispositif précise qui renseigne, qui vérifie et qui voit quoi, afin de suivre l'impact sur toute la chaîne des bénéficiaires et dans les 26 provinces. Il crée notamment le Baromètre des fournisseurs, le Questionnaire anonyme des salariés, le Registre unique des plaintes et la Fiche annuelle environnement et qualité.",
    audience: "Tous publics",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "dispositifMesure" },
  },
  {
    id: "registre-plaintes",
    category: "le-programme",
    title: "Registre unique des plaintes et signalements",
    subtitle: "Bilan annuel anonymisé",
    reference: "GCL-RUP-2026-01",
    summary:
      "Registre qui enregistre sous un numéro, sans nom de personne, chaque plainte ou signalement reçu par le Programme, avec son canal, sa catégorie, l'organe compétent et ses délais de traitement.",
    audience: "Tous publics",
    access: "À paraître",
    accessNote: "Libre (rapport annuel)",
    source: { kind: "pending" },
  },
  {
    id: "barometre-citoyen",
    category: "le-programme",
    title: "Baromètre citoyen d'acceptabilité communautaire",
    subtitle: "Classe publiée de chaque site, après procédure contradictoire",
    reference: "GCL-IAC-2026-01",
    summary:
      "Note sur 100 de ce que vivent les riverains et les ouvriers des sites industriels et miniers : confiance et consentement, ouvrages sociaux, nuisances, embauche locale sans pots-de-vin. Les enquêtes sont vérifiées par un superviseur indépendant de l'entreprise et du Programme.",
    audience: "Tous publics",
    access: "Libre",
    accessNote: "Libre (espace de transparence)",
    source: { kind: "links", links: [{ href: "/index-lso", label: "Index public des Licences Sociales d'Opérer" }] },
  },
  {
    id: "verification-labels",
    category: "le-programme",
    title: "Statut des Labels Génération Contenu Local",
    subtitle: "Vérification en ligne",
    summary: "Page qui permet de vérifier en ligne le statut d'un Label Génération Contenu Local.",
    audience: "Tous publics",
    access: "Libre",
    accessNote: "Libre (page de vérification)",
    source: { kind: "links", links: [{ href: "/verifier", label: "Page de vérification" }] },
  },
  {
    id: "livre-blanc",
    category: "le-programme",
    title: "Livre blanc du contenu local",
    audience: "Tous publics",
    access: "À paraître",
    source: { kind: "pending" },
  },
  {
    id: "note-emplois-2052",
    category: "le-programme",
    title: "Note méthodologique « Combien d'emplois à l'horizon 2052 ? »",
    summary:
      "Estimation, par une méthode en quatre étapes que chacun peut refaire, des emplois directs, indirects et induits que la production locale peut faire vivre au Congo en 2052, à partir du marché de la sous-traitance déclaré à l'ARSP (3,7 milliards USD en 2025). Hypothèses explicites et révisables : ni une prévision, ni un engagement de l'État.",
    audience: "Tous publics",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "noteEmplois2052" },
  },
  {
    id: "infographie-offre",
    category: "le-programme",
    title: "Infographie « L'offre Génération Contenu Local »",
    summary:
      "L'ensemble du Programme en une image : ressources mobilisées, leviers de l'Incubateur, carte des 5 zones régionales qui accueillent les 12 guichets sectoriels, résultats attendus et engagement de transparence. En français et en anglais, en version écran et en version téléphone.",
    audience: "Tous publics",
    access: "Libre",
    source: { kind: "infographic", name: "offre" },
  },
  {
    id: "pages-legales",
    category: "le-programme",
    title: "Mentions légales, Politique de confidentialité, Conditions d'utilisation, Charte de confidentialité",
    summary: "Pages du site qui fixent les conditions d'utilisation de la plateforme et la protection des données personnelles.",
    audience: "Tous publics",
    access: "Libre",
    accessNote: "Libre (pages du site)",
    source: {
      kind: "links",
      links: [
        { href: "/mentions-legales", label: "Mentions légales" },
        { href: "/confidentialite", label: "Politique de confidentialité" },
        { href: "/conditions-utilisation", label: "Conditions d'utilisation" },
        { href: "/charte-confidentialite", label: "Charte de confidentialité" },
      ],
    },
  },
  // Integration du 6 novembre 2026 : Note technique (modele economique), verifiable sur /verification. Publique depuis
  // le 23 novembre 2026 (lien « modèle économique » de la page À propos).
  {
    id: "note-technique-modele-economique",
    category: "partenaires-transparence",
    title: "Note technique : notre modèle économique et l'Indice de Valeur Partagée",
    subtitle: "Cadre analytique, modèle d'évaluation et simulations de l'approche Génération Contenu Local",
    summary:
      "Cadre analytique de l'approche GCL, hypothèses testables, modèle d'évaluation financière et économique et simulations en trois scénarios (prudent, central, optimiste).",
    audience: "Donateurs, partenaires, bailleurs et autorités",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "validated", doc: "noteTechnique" },
  },

  {
    id: "manifeste-transformateurs-pionniers",
    category: "le-programme",
    title: "Le Manifeste des Transformateurs et Pionniers Industriels du Congo",
    reference: "GCL-MAN-2026-01",
    summary:
      "Le serment civique et moral des bâtisseurs du Programme : le constat, la vision 2035, les quatre serments (propriété, anti-prête-nom, compétence, solidarité) et l'appel aux bâtisseurs. Chacun peut le signer en ligne, comme entrepreneur, comme institution ou comme citoyen.",
    audience: "Tous publics",
    access: "Libre",
    accessNote: "Libre (PDF) ; signature en ligne sur la page du Manifeste",
    source: { kind: "validated", doc: "manifeste" },
  },
  // Mise à jour du 13 novembre 2026 : documents du registre des codes (src/lib/resource-codes.ts), chacun avec sa page
  // /ressources/<code>. Les versions de travail (encadré « Point à valider ») ne sont pas mises en ligne.
  {
    id: "appel-elle-fournit-2027",
    category: "mpme",
    title: "Appel à candidatures Elle Fournit 2027",
    subtitle: "Bootcamp Elle Fournit 2027 (SheSupplies Bootcamp)",
    reference: "GCL-EF-2027-AC",
    audience: "Entreprises dirigées par des femmes, jeunes femmes entrepreneures",
    access: "Libre",
    accessNote: "Libre (appel en ligne sur la page de l'événement ; PDF à paraître)",
    source: { kind: "coded", doc: "appelElleFournit2027" },
  },
  {
    id: "formulaire-elle-fournit-2027",
    category: "mpme",
    title: "Modèle de formulaire Elle Fournit 2027",
    subtitle: "Pour préparer la candidature en ligne",
    reference: "GCL-EF-2027-FC",
    audience: "Entreprises dirigées par des femmes, jeunes femmes entrepreneures",
    access: "Libre",
    accessNote: "Libre (PDF et Word)",
    source: { kind: "coded", doc: "formulaireElleFournit2027" },
  },
  {
    id: "guide-bien-etre",
    category: "le-programme",
    title: "Guide du bien-être de l'entrepreneur et du chercheur",
    subtitle: "Prendre soin de son esprit pour réussir son projet",
    reference: "GCL-GUIDE-BE-2026-01",
    audience: "Bénéficiaires du Programme",
    access: "À paraître",
    accessNote: "Libre (PDF)",
    source: { kind: "coded", doc: "guideBienEtre" },
  },
  {
    id: "appel-conference-foi-prosperite-2027",
    category: "le-programme",
    title: "Appel à candidatures : Conférence annuelle Foi et Prospérité 2027",
    audience: "Communautés de foi, fidèles porteurs de projets, donneurs d'ordres, institutions et partenaires",
    access: "Libre",
    accessNote: "Libre (PDF)",
    source: { kind: "coded", doc: "appelConferenceFoiProsperite2027" },
  },
];
