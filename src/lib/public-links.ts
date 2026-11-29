/**
 * Destinations des boutons du site public (libelles entre crochets des fiches B1 a B21, dossier v3.1).
 * Les formulaires vivent a des adresses fixes (`/contact`, `/formulaires/...`) ; l'inscription
 * lit le parametre `profil` pour preselectionner le parcours.
 */

export type ContactObjet =
  | "etudiant"
  | "pme"
  | "donneur-ordre"
  | "detenteur"
  | "universite"
  | "investisseur"
  | "contribution"
  | "sponsoring"
  | "convention-cash-flow-direct"
  | "presse"
  | "technique"
  | "abus"
  | "manquement"
  | "autre";

export type InscriptionProfil = "etudiant" | "chercheur" | "professeur" | "pme" | "donneur-ordre" | "detenteur" | "laboratoire";

export const contactHref = (objet?: ContactObjet) => (objet ? `/contact?objet=${objet}` : "/contact");

export const inscriptionHref = (profil?: InscriptionProfil) => (profil ? `/inscription?profil=${profil}` : "/inscription");

export const FORMS = {
  newsletterActualites: "/formulaires/newsletter?liste=actualites",
  newsletterAgenda: "/formulaires/newsletter?liste=agenda",
  packMaturite: "/formulaires/pack-maturite",
  demandePresentation: "/formulaires/demande-presentation",
  diagnostic: "/formulaires/diagnostic",
  rendezVousInvestisseur: "/formulaires/rendez-vous-investisseur",
  presentationProgramme: "/formulaires/presentation-programme",
  campusTour: "/formulaires/campus-tour",
  ambassadeur: "/formulaires/ambassadeur",
  nmvf: "/formulaires/nmvf",
  partenariat: "/formulaires/partenariat",
  // Fiches d'enregistrement FE-GCL-CONTRIBUTEUR-SANTE-2026 (« Je contribue ») et FE-GCL-PARTENAIRE-2026.
  contributionSante: "/formulaires/contribution-sante",
  partenaireSponsor: "/formulaires/partenaire-sponsor",
  // Fiche B8 (v7.5) : « Être informé de l'ouverture aux investisseurs de Cash-Flow Direct ».
  cashFlowInvestisseurs: "/formulaires/cash-flow-direct-investisseurs",
} as const;

export const demandeInvitationHref = (eventId?: string) =>
  eventId ? `/formulaires/demande-invitation?evenement=${encodeURIComponent(eventId)}` : "/formulaires/demande-invitation";

/** Depot d'un verrou par un donneur d'ordre deja connecte (espace du moteur d'arbitrage). */
export const DEPOT_VERROU_CONNECTE = "/tableau-de-bord/donneur-ordre/problematiques/nouvelle";
/**
 * Calculateurs TCO : outils integres aux tableaux de bord (dossier v3.1, mode d'emploi section 4,
 * Partie C « Outils integres », fiche B21 « Tableau de bord (outil en ligne) »). Le bouton public ouvre
 * l'outil dans l'espace du profil ; un visiteur non connecte passe par la connexion (ou l'inscription)
 * puis revient directement sur l'outil.
 */
export const TCO_PME = "/tableau-de-bord/pme/tco";
export const TCO_DONNEUR_ORDRE = "/tableau-de-bord/donneur-ordre/tco";
/** Depot d'un verrou par une entreprise deja connectee (espace entreprise). */
export const DEPOT_VERROU_ENTREPRISE = "/entreprise/problematiques/nouvelle";

/**
 * Fichiers a telecharger encore attendus de la direction (dossier, mode d'emploi section 7) :
 * tant qu'un fichier n'est pas recu, son bouton n'est pas affiche. Passer la valeur a une URL
 * pour publier le bouton.
 */
export const DOWNLOADS: {
  packMaturite2027: string | null;
  guidesEtudiants: string | null;
  manuelPme: string | null;
} = {
  packMaturite2027: null,
  // Fiche B5 « Vos guides » : les quatre guides de l'etudiant-chercheur, rubrique 2 de la page Ressources.
  guidesEtudiants: "/ressources#etudiants-chercheurs",
  manuelPme: "/telechargements/Manuel_PME_GCL_Developpe.pdf",
};
