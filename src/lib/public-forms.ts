/**
 * Referentiels des formulaires publics (dossier des contenus v3.1). Les libelles
 * sont repris du dossier (fiche B12 pour le contact) ; les valeurs techniques sont
 * celles de l'API (`backend/contact/catalog.py`), a garder synchronisees.
 */

export const AUDIENCES = [
  { value: "ETUDIANT", label: "Étudiant ou chercheur", subject: "ETUDIANT" },
  { value: "PME", label: "MPME", subject: "PME" },
  { value: "DONNEUR_ORDRE", label: "Entreprise donneuse d'ordre", subject: "DONNEUR_ORDRE" },
  { value: "DETENTEUR", label: "Détenteur de technologie", subject: "DETENTEUR" },
  { value: "UNIVERSITE", label: "Université ou laboratoire", subject: "UNIVERSITE" },
  { value: "INVESTISSEUR", label: "Investisseur ou partenaire financier", subject: "INVESTISSEUR" },
  { value: "SPONSOR", label: "Entreprise souhaitant sponsoriser un événement", subject: "SPONSORING" },
  { value: "PRESSE", label: "Presse", subject: "PRESSE" },
  { value: "UTILISATEUR", label: "Utilisateur de la plateforme", subject: "TECHNIQUE" },
  { value: "AUTRE", label: "Autre", subject: "AUTRE" },
] as const;

export const SUBJECTS = [
  { value: "ETUDIANT", label: "Candidature, sujets de recherche, Campus Tour, bourse" },
  { value: "PME", label: "Parcours MPME, référencement fournisseur" },
  { value: "DONNEUR_ORDRE", label: "Dépôt d'un verrou, co-incubation, Pack Maturité 2027, diagnostic" },
  { value: "DETENTEUR", label: "Guichet international, transfert de technologie" },
  { value: "UNIVERSITE", label: "Accueil du Campus Tour, encadrement, partenariat de recherche" },
  { value: "INVESTISSEUR", label: "Investissement, financement de projets" },
  {
    value: "SPONSORING",
    label: "Sponsoring du lancement, des ateliers, des journées fournisseurs, du Campus Tour ou du Local Content Share Award (Trophées du Contenu Local)",
  },
  { value: "PRESSE", label: "Demande d'information, interview" },
  { value: "TECHNIQUE", label: "Question technique : compte, mot de passe, formulaire, document" },
  { value: "AUTRE", label: "Toute autre demande" },
  { value: "ABUS", label: "Signaler un abus" },
  { value: "MANQUEMENT", label: "Signaler un manquement" },
  { value: "DONNEES", label: "Vos données personnelles" },
  // Fiche B17 (v7.5) : « Donneurs d'ordre : adhérer à la convention ».
  { value: "CFD_CONVENTION", label: "Donneur d'ordre : convention Cash-Flow Direct" },
] as const;

export type AudienceValue = (typeof AUDIENCES)[number]["value"];
export type SubjectValue = (typeof SUBJECTS)[number]["value"];

export const SUBJECT_LABELS: Record<string, string> = Object.fromEntries(SUBJECTS.map((s) => [s.value, s.label]));
export const AUDIENCE_LABELS: Record<string, string> = Object.fromEntries(AUDIENCES.map((a) => [a.value, a.label]));

/**
 * `/contact?objet=<slug>` : pre-selection du « Vous êtes… » et de l'objet.
 * `abus` et `manquement` (boutons « Signaler un abus » B5/B12, « Signaler un manquement » B13)
 * ne pre-remplissent que l'objet. `donnees` : rubrique « Vos données personnelles ».
 * `contribution` : objet « Investissement, financement de projets », route vers partenariats@ (les boutons
 * « Je contribue » (B18) et « Faire un don » (B19) ouvrent desormais la fiche Contributeur sante).
 * `sponsoring` : « Demander le Pack Sponsoring 2027 » (B10), objet « Sponsoring d'un événement » (sponsoring@).
 * `convention-cash-flow-direct` : « Donneurs d'ordre : adhérer à la convention » (B17, v7.5).
 */
export const CONTACT_SLUGS: Record<string, { audience?: AudienceValue; subject: SubjectValue }> = {
  etudiant: { audience: "ETUDIANT", subject: "ETUDIANT" },
  pme: { audience: "PME", subject: "PME" },
  "donneur-ordre": { audience: "DONNEUR_ORDRE", subject: "DONNEUR_ORDRE" },
  detenteur: { audience: "DETENTEUR", subject: "DETENTEUR" },
  universite: { audience: "UNIVERSITE", subject: "UNIVERSITE" },
  investisseur: { audience: "INVESTISSEUR", subject: "INVESTISSEUR" },
  presse: { audience: "PRESSE", subject: "PRESSE" },
  technique: { audience: "UTILISATEUR", subject: "TECHNIQUE" },
  abus: { subject: "ABUS" },
  manquement: { subject: "MANQUEMENT" },
  donnees: { subject: "DONNEES" },
  contribution: { subject: "INVESTISSEUR" },
  sponsoring: { audience: "SPONSOR", subject: "SPONSORING" },
  "convention-cash-flow-direct": { audience: "DONNEUR_ORDRE", subject: "CFD_CONVENTION" },
  autre: { audience: "AUTRE", subject: "AUTRE" },
};

export const NEWSLETTER_LISTS = {
  actualites: { value: "ACTUALITES", label: "Recevoir les actualités par courriel" },
  agenda: { value: "AGENDA", label: "Recevoir l'agenda par courriel" },
} as const;

export const PROVINCES = [
  "Bas-Uele",
  "Équateur",
  "Haut-Katanga",
  "Haut-Lomami",
  "Haut-Uele",
  "Ituri",
  "Kasaï",
  "Kasaï-Central",
  "Kasaï-Oriental",
  "Kinshasa",
  "Kongo-Central",
  "Kwango",
  "Kwilu",
  "Lomami",
  "Lualaba",
  "Mai-Ndombe",
  "Maniema",
  "Mongala",
  "Nord-Kivu",
  "Nord-Ubangi",
  "Sankuru",
  "Sud-Kivu",
  "Sud-Ubangi",
  "Tanganyika",
  "Tshopo",
  "Tshuapa",
];

export const NMVF_ZONES = ["Zone Orientale", "Espace Katanga", "Kivu", "Espace Grand Kasaï", "Espace Congo Ouest"];

export const INVESTOR_TYPES = [
  "Investisseurs à impact et fonds de capital-investissement",
  "Institutions de financement du développement",
  "Banques et institutions financières",
  "Investisseurs de la diaspora congolaise",
  "Entreprises et fondations",
  "Autre",
];

/** Investisseurs de Cash-Flow Direct (fiche B8 v7.5, « Qui peut investir, et comment ? »). */
export const CFD_INVESTOR_TYPES = [
  "Banques et institutions financières",
  "Fonds de capital-risque, d'impact et de capital-investissement",
  "Institutions de financement du développement",
  "Diaspora congolaise",
  "Particuliers",
];

export const NMVF_PROFILES = [
  "Porteur de projet issu du Programme",
  "MPME produisant sous licence une technologie transférée",
  "Entrepreneur congolais, y compris de la diaspora",
];

export const COMPANY_STATUSES = [
  "Projet sans société constituée",
  "Société en cours de constitution",
  "Société constituée (MPME)",
  "MPME produisant sous licence",
];

export const PARTNERSHIP_TYPES = [
  "Accueillir une étape du Campus Tour",
  "Organiser une journée fournisseurs",
  "Organiser un atelier contenu local",
  "Autre",
];

export const ORGANIZATION_TYPES = ["Entreprise", "Université", "Institution", "Autre"];

export const FORM_KIND_LABELS: Record<string, string> = {
  PACK_MATURITE: "Pack Maturité 2027",
  DEMANDE_PRESENTATION: "Demande de présentation",
  DIAGNOSTIC: "Demande de diagnostic",
  RENDEZ_VOUS_INVESTISSEUR: "Rendez-vous investisseur",
  PRESENTATION_PROGRAMME: "Présentation du Programme",
  CAMPUS_TOUR: "Inviter le Campus Tour",
  AMBASSADEUR: "Devenir ambassadeur",
  NMVF: "Candidature NMVF",
  PARTENARIAT: "Proposer un partenariat",
  CFD_INVESTISSEUR: "Investisseurs Cash-Flow Direct",
};

export const MESSAGE_STATUS_LABELS: Record<string, string> = { NEW: "Nouveau", IN_PROGRESS: "En cours", CLOSED: "Clos" };
export const INVITATION_STATUS_LABELS: Record<string, string> = { PENDING: "En attente", ACCEPTED: "Acceptée", REFUSED: "Refusée" };
export const SUBSCRIPTION_STATUS_LABELS: Record<string, string> = {
  PENDING: "En attente de confirmation",
  CONFIRMED: "Confirmé",
  UNSUBSCRIBED: "Désinscrit",
};

/** Libelles des champs stockes dans `payload` (cles snake_case de l'API). */
export const PAYLOAD_LABELS: Record<string, string> = {
  full_name: "Nom et prénom",
  company: "Entreprise",
  organization: "Organisation",
  organization_type: "Type d'organisation",
  function: "Fonction",
  email: "Courriel",
  phone: "Téléphone",
  message: "Message",
  sector: "Secteur d'activité",
  investor_type: "Type d'investisseur",
  preferred_period: "Période souhaitée",
  institution_name: "Nom de l'établissement",
  province: "Province",
  student_count: "Effectif étudiant",
  university: "Université ou institut",
  faculty: "Faculté ou filière",
  study_level: "Niveau d'études",
  motivation: "Motivation",
  profile: "Profil",
  project_name: "Nom du projet",
  project_description: "Description du projet",
  technology_validation: "Validation de la technologie en conditions réelles",
  strategic_pole: "Pôle stratégique",
  zone: "Zone régionale",
  team: "Équipe",
  company_status: "Statut de la société",
  partnership_type: "Type de partenariat",
  city: "Ville",
  intended_amount: "Montant envisagé",
};
