import type { SessionRole } from "@/hooks/use-session";

/**
 * Redirection post-connexion vers l'espace dedie au role (front uniquement -
 * ne remplace pas le controle d'acces reel, applique cote serveur par
 * `src/middleware.ts` et le RBAC de chaque route API). PROFESSOR et EXPERT
 * partagent le meme espace car ils sont fusionnes en un seul `MentorProfile`
 * cote donnees (voir prisma/schema.prisma, `MentorType`).
 */
export const ROLE_DASHBOARD: Record<SessionRole["role"], string> = {
  STUDENT: "/etudiant",
  PROFESSOR: "/professeur",
  EXPERT: "/professeur",
  COMPANY: "/entreprise",
  INVESTOR: "/investisseur",
  PARTNER: "/partenaire",
  ADMIN: "/admin",
  // Espaces du moteur d'arbitrage : URL fixees par le MoU (tableau 13).
  SME: "/tableau-de-bord/pme",
  PRINCIPAL: "/tableau-de-bord/donneur-ordre",
  REGULATOR: "/tableau-de-bord/regulateur",
  AUDITOR: "/tableau-de-bord/auditeur",
  FIELD_SURVEYOR: "/tableau-de-bord/brigade",
  // Agents KYU : espace de revue protege par cle de securite (KYU-SEC-05).
  KYU_VERIFIER: "/kyu-revue",
  KYU_SUPERVISOR: "/kyu-revue",
  RESEARCHER: "/chercheur",
  RESEARCH_CENTER: "/centre-recherche",
  JURY: "/jury",
  TECH_HOLDER: "/detenteur",
  // Dossier v3.1 : institutions et tableaux de bord internes de l'Incubateur (Parties C et E).
  INSTITUTION: "/institution",
  FOLLOWUP_OFFICER: "/suivi-memoire",
  PME_OFFICER: "/suivi-pme",
  JURY_OFFICER: "/suivi-jurys",
  FINANCE_MANAGER: "/finances",
  PROJECT_MANAGER: "/chef-projet",
  FINANCE_VALIDATOR: "/validation-depenses",
  COORDINATOR: "/coordination",
  FINANCE_AUDITOR: "/audit-financier",
  // Registre GCL de la propriete reelle (Partie F).
  REGISTRY_AGENT: "/registre",
  REGISTRY_MANAGER: "/registre",
  APPEALS_COMMITTEE: "/registre",
  // Dossier v7.5 : equipe d'ecoute et organes du RUP (cloisonnes), Particuliers, Parrains, acheteurs publics.
  LISTENING_TEAM: "/espace-ecoute",
  ETHICS_CELL: "/cellule-ethique",
  ANTICORRUPTION_CELL: "/cellule-anticorruption",
  PARTICULIER: "/particulier",
  PARRAIN: "/parrain",
  PUBLIC_BUYER: "/institution",
  // Module « Foi et Prospérité » (Dimanche, Vendredi et Sabbat du Contenu Local).
  FIDELE: "/foi-et-prosperite/espace",
  DCL_COMMUNITY: "/foi-et-prosperite/communaute",
  DCL_OFFICER: "/foi-et-prosperite/gcl",
  DCL_RELIGIOUS_VALIDATOR: "/foi-et-prosperite/gcl",
  DCL_JURY: "/foi-et-prosperite/jury",
  // Economiste en chef du projet : modele economique interne.
  CHIEF_ECONOMIST: "/economiste-en-chef",
  // Module Sujets : comite technique (file des sujets sans validation, decisions sur preuves).
  TECH_COMMITTEE: "/comite-technique",
  // Index public LSO : dossiers des sites, contradiction, decisions motivees du Comite.
  LSO_COMMITTEE: "/comite-lso",
  // Reserve des ingenieurs du transfert technologique : tableau de bord et fiche FE-GCL-INGENIEUR-2026.
  RESERVE_ENGINEER: "/ingenieur",
  // Module Documents : back-office documentaire, espace des administrateurs, journal.
  SECRETARIAT_GENERAL: "/documentaire",
  BOARD_MEMBER: "/espace-administrateurs",
  IT_ADMIN: "/documentaire",
  DATA_PROTECTION_OFFICER: "/documentaire/journal",
  INTERNAL_AUDITOR: "/documentaire/journal",
  // Parcours Elle Fournit 2027 : espace participante distinct du Parcours MPME.
  ELLE_FOURNIT: "/elle-fournit-espace",
};

type Role = SessionRole["role"];

/**
 * Prefixes des espaces prives : sans session valide (jeton d'acces RS256 verifie par
 * `src/middleware.ts`), redirection vers /connexion. Comparaison par segment : les pages publiques
 * /entreprises, /investisseurs et /etudiants-chercheurs ne sont pas les espaces /entreprise,
 * /investisseur ou /etudiant. Chaque prefixe DOIT avoir une entree dans `SPACE_ACCESS` (sinon refus
 * par defaut, verifie par `role-routes.test.ts`).
 */
export const PROTECTED_PREFIXES = [
  "/etudiant",
  "/professeur",
  "/entreprise",
  "/investisseur",
  "/partenaire",
  "/admin",
  // Espaces du moteur d'arbitrage (MPME, donneur d'ordre, regulateur, auditeur, brigade).
  "/tableau-de-bord",
  // KYU : parcours du demandeur (/kyu, /kyu/statut) et espace des agents (/kyu-revue).
  "/kyu",
  "/kyu-revue",
  "/chercheur",
  "/centre-recherche",
  "/jury",
  "/detenteur",
  "/institution",
  "/suivi-memoire",
  "/suivi-pme",
  "/suivi-jurys",
  // Membres des jurys de l'Incubateur (Jury Special, selection, Bootcamp NMVF) : sessions, grille, PV.
  "/espace-jury",
  "/finances",
  "/chef-projet",
  "/validation-depenses",
  "/coordination",
  "/audit-financier",
  // Registre GCL de la propriete reelle (Partie F) : Cellule, Responsable, Comite de recours.
  "/registre",
  // Module « Foi et Prospérité » : espaces du fidele, de la communaute, de l'equipe GCL et du jury (pages publiques non protegees).
  "/foi-et-prosperite/espace",
  "/foi-et-prosperite/communaute",
  "/foi-et-prosperite/gcl",
  "/foi-et-prosperite/jury",
  // Dossier v7.5 : ecoute et soutien, organes du RUP, Particuliers, Parrains.
  "/espace-ecoute",
  "/cellule-ethique",
  "/cellule-anticorruption",
  "/particulier",
  "/parrain",
  // Economiste en chef du projet (modele economique interne).
  "/economiste-en-chef",
  // Module Sujets : comite technique.
  "/comite-technique",
  // Index LSO : espace du Comite d'evaluation LSO (decisions, double authentification).
  "/comite-lso",
  // Documentation technique de l'API (Swagger UI) : administration seulement (audit F5).
  "/api-docs",
  // Candidatures en ligne aux appels du Programme (Bootcamp Elle Fournit 2027 : /candidatures/elle-fournit-2027).
  "/candidatures",
  // Reserve des ingenieurs du transfert technologique (note GCL-SITE-2026-11-RIT) : espace de l'ingenieur.
  "/ingenieur",
  // Module Documents (note GCL-SITE-2026-11-DOC) : back-office documentaire et espace des administrateurs.
  "/documentaire",
  "/espace-administrateurs",
  // Espace participante Elle Fournit 2027 (note GCL-SITE-2026-11-EF, chapitres 4 et 8.1).
  "/elle-fournit-espace",
  "/notifications",
] as const;

/**
 * Espace ouvert a tout compte authentifie : l'appartenance est relationnelle (membre designe d'un
 * jury, fidele ou membre d'une communaute de foi), relue en base par l'API a chaque appel, et peut
 * etre acquise en cours de session (le role n'entre dans le jeton qu'au rafraichissement).
 */
export const ANY_AUTHENTICATED = "ANY_AUTHENTICATED";

type SpaceAccess = readonly Role[] | typeof ANY_AUTHENTICATED;

/**
 * Audit F2 : roles admis dans chaque espace prive. Garde de route appliquee par `src/middleware.ts`
 * sur les roles du JETON D'ACCES SIGNE (jamais sur un corps de reponse) : un compte sans aucun de
 * ces roles est renvoye vers son propre espace, avant tout rendu. Refus par defaut : un chemin sous
 * `PROTECTED_PREFIXES` sans entree ici est refuse. Le prefixe le plus long l'emporte ; `exact`
 * limite l'entree au chemin lui-meme. Ce garde ne decide que de l'affichage : le RBAC par ressource
 * reste applique par chaque route API (seule barriere qui compte).
 *
 * Point de depart : inverse de `ROLE_DASHBOARD` ; roles supplementaires seulement quand le code des
 * pages ou de la navigation montre un usage prevu (justifie en commentaire).
 */
const SPACE_ACCESS: { prefix: string; exact?: boolean; roles: SpaceAccess }[] = [
  { prefix: "/etudiant", roles: ["STUDENT"] },
  // PROFESSOR et EXPERT partagent le meme profil de mentor (voir ROLE_DASHBOARD).
  { prefix: "/professeur", roles: ["PROFESSOR", "EXPERT"] },
  { prefix: "/chercheur", roles: ["RESEARCHER"] },
  { prefix: "/entreprise", roles: ["COMPANY"] },
  { prefix: "/investisseur", roles: ["INVESTOR"] },
  // Un investisseur (ou tout autre role) n'y verrait que des indicateurs vides ; l'administration y a acces (existant).
  { prefix: "/partenaire", roles: ["PARTNER", "ADMIN"] },
  { prefix: "/admin", roles: ["ADMIN"] },
  // Tableau de suivi des sujets (Lot 3b) : « personnel interne ; responsable de suivi : sujets de ses guichets »
  // (page et `SuiviTableau`/`useCanManageCampagnes`, qui prevoient FOLLOWUP_OFFICER) ; l'API l'ouvre aux
  // permissions sujet:manage, sujet:read-all, sujet:officer et sujet:committee (sujets/api_suivi.py, STAFF).
  { prefix: "/admin/sujets/suivi", roles: ["ADMIN", "FOLLOWUP_OFFICER", "COORDINATOR", "TECH_COMMITTEE"] },
  // `/tableau-de-bord` seul : page d'aiguillage vers l'espace du role principal.
  { prefix: "/tableau-de-bord", exact: true, roles: ANY_AUTHENTICATED },
  { prefix: "/tableau-de-bord/pme", roles: ["SME"] },
  { prefix: "/tableau-de-bord/donneur-ordre", roles: ["PRINCIPAL"] },
  // Le Comite d'evaluation LSO du Programme y rend les decisions du moteur (entites, evaluations) avant son dossier LSO.
  { prefix: "/tableau-de-bord/regulateur", roles: ["REGULATOR", "LSO_COMMITTEE"] },
  { prefix: "/tableau-de-bord/auditeur", roles: ["AUDITOR"] },
  { prefix: "/tableau-de-bord/brigade", roles: ["FIELD_SURVEYOR"] },
  // Parcours du demandeur KYU : permission kyu:apply, detenue par le seul role STUDENT.
  { prefix: "/kyu", roles: ["STUDENT"] },
  // Agents KYU ; l'approbation du role et la cle de securite restent verifiees par `KyuAgentGate` et l'API.
  { prefix: "/kyu-revue", roles: ["KYU_VERIFIER", "KYU_SUPERVISOR"] },
  { prefix: "/centre-recherche", roles: ["RESEARCH_CENTER"] },
  { prefix: "/jury", roles: ["JURY"] },
  // Membres des jurys de l'Incubateur : tout compte designe, quel que soit son role (juries/api.py, `_JURY_MEMBER`).
  { prefix: "/espace-jury", roles: ANY_AUTHENTICATED },
  { prefix: "/detenteur", roles: ["TECH_HOLDER"] },
  // Acheteur public : compte « Institutions » dont le type est valide (ROLE_DASHBOARD : meme espace).
  { prefix: "/institution", roles: ["INSTITUTION", "PUBLIC_BUYER"] },
  // Tableaux de bord internes : acces complet de l'administration (liens du menu admin, permissions API).
  { prefix: "/suivi-memoire", roles: ["FOLLOWUP_OFFICER", "ADMIN"] },
  { prefix: "/suivi-pme", roles: ["PME_OFFICER", "ADMIN"] },
  { prefix: "/suivi-jurys", roles: ["JURY_OFFICER", "ADMIN"] },
  // Transparence financiere : l'administration n'a que la gestion des acces (/admin/acces-financiers).
  { prefix: "/finances", roles: ["FINANCE_MANAGER"] },
  { prefix: "/chef-projet", roles: ["PROJECT_MANAGER"] },
  { prefix: "/validation-depenses", roles: ["FINANCE_VALIDATOR"] },
  { prefix: "/coordination", roles: ["COORDINATOR"] },
  { prefix: "/audit-financier", roles: ["FINANCE_AUDITOR"] },
  // Registre de la propriete reelle : aucun acces de l'administration technique (pas de super-administrateur metier).
  { prefix: "/registre", roles: ["REGISTRY_AGENT", "REGISTRY_MANAGER", "APPEALS_COMMITTEE"] },
  // Dossier v7.5 : espaces cloisonnes (aucun autre role, administration comprise).
  { prefix: "/espace-ecoute", roles: ["LISTENING_TEAM"] },
  { prefix: "/cellule-ethique", roles: ["ETHICS_CELL"] },
  { prefix: "/cellule-anticorruption", roles: ["ANTICORRUPTION_CELL"] },
  { prefix: "/particulier", roles: ["PARTICULIER"] },
  { prefix: "/parrain", roles: ["PARRAIN"] },
  // Foi et Prospérité, fidele et communaute : acces relationnel (dcl/api.py, routes AUTHENTICATED). Les roles
  // FIDELE et DCL_COMMUNITY sont attribues en cours de session et ne sont pas retires a la revocation ; un
  // Particulier y suit aussi « Mon projet » (lib/particuliers.ts).
  { prefix: "/foi-et-prosperite/espace", roles: ANY_AUTHENTICATED },
  { prefix: "/foi-et-prosperite/communaute", roles: ANY_AUTHENTICATED },
  // Foi et Prospérité : back-office GCL et jury du Prix (lecture seule).
  { prefix: "/foi-et-prosperite/gcl", roles: ["DCL_OFFICER", "DCL_RELIGIOUS_VALIDATOR", "ADMIN"] },
  { prefix: "/foi-et-prosperite/jury", roles: ["DCL_JURY", "DCL_OFFICER", "ADMIN"] },
  // Modele economique interne : Economiste en chef du projet et administration seulement.
  { prefix: "/economiste-en-chef", roles: ["CHIEF_ECONOMIST", "ADMIN"] },
  // Module Sujets : comite technique et administration.
  { prefix: "/comite-technique", roles: ["TECH_COMMITTEE", "ADMIN"] },
  // Comite d'evaluation LSO du Programme (l'administration publie depuis /admin/arbitrage/index-lso).
  { prefix: "/comite-lso", roles: ["LSO_COMMITTEE"] },
  { prefix: "/api-docs", roles: ["ADMIN"] },
  // Candidatures (Elle Fournit 2027) : toute candidate inscrite, quel que soit son profil (elle_fournit/api.py, AUTHENTICATED).
  { prefix: "/candidatures", roles: ANY_AUTHENTICATED },
  // Reserve des ingenieurs : le profil RESERVE_ENGINEER seul (reserve_ingenieurs/api.py, `reserve-ingenieurs:apply`).
  { prefix: "/ingenieur", roles: ["RESERVE_ENGINEER"] },
  // Module Documents : registre et droits (Secretariat General, F4) ; journal (F4, Referent, audit interne) ; espace des
  // administrateurs (administrateurs du Conseil et Secretariat General). Droits fins decides par gestion_documentaire.access.
  { prefix: "/documentaire", roles: ["SECRETARIAT_GENERAL", "IT_ADMIN"] },
  { prefix: "/documentaire/journal", roles: ["IT_ADMIN", "DATA_PROTECTION_OFFICER", "INTERNAL_AUDITOR"] },
  { prefix: "/espace-administrateurs", roles: ["BOARD_MEMBER", "SECRETARIAT_GENERAL"] },
  { prefix: "/elle-fournit-espace", roles: ["ELLE_FOURNIT"] },
  { prefix: "/notifications", roles: ANY_AUTHENTICATED },
];

const underPrefix = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/** Chemin d'un espace prive (comparaison par segment). */
export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => underPrefix(pathname, prefix));
}

/** Entree de `SPACE_ACCESS` applicable (prefixe le plus long), ou undefined. */
export function spaceAccessForPath(pathname: string): SpaceAccess | undefined {
  let best: (typeof SPACE_ACCESS)[number] | undefined;
  for (const space of SPACE_ACCESS) {
    const match = space.exact ? pathname === space.prefix : underPrefix(pathname, space.prefix);
    if (match && (!best || space.prefix.length > best.prefix.length)) best = space;
  }
  return best?.roles;
}

/**
 * Roles admis sur `pathname`, ou undefined si l'espace est ouvert a tout compte authentifie ou n'est
 * pas un espace prive. Sert aussi de garde d'affichage a `DashboardShell` (confort d'interface).
 */
export function allowedRolesForPath(pathname: string): Role[] | undefined {
  const access = spaceAccessForPath(pathname);
  return access === undefined || access === ANY_AUTHENTICATED ? undefined : [...access];
}

/**
 * Garde de route (middleware) : `roles` doivent provenir du jeton d'acces verifie. Refus par defaut
 * pour un chemin protege sans entree ; un chemin public est toujours admis.
 */
export function canAccessPath(pathname: string, roles: readonly Role[]): boolean {
  if (!isProtectedPath(pathname)) return true;
  const access = spaceAccessForPath(pathname);
  if (access === undefined) return false;
  if (access === ANY_AUTHENTICATED) return true;
  return roles.some((role) => access.includes(role));
}

/**
 * Pages presentes a l'identique dans plusieurs espaces : un lien public pointe vers l'une d'elles
 * (ex. « Se connecter pour proposer son mémoire » vers /etudiant/problematiques/<id>, « Entreprise ou
 * institution : connectez-vous » vers /entreprise/sujets/<code>) ; un compte d'un espace voisin est
 * renvoye vers la meme page de SON espace au lieu de son accueil.
 */
const MIRRORED_PAGES: { spaces: string[]; page: string }[] = [
  { spaces: ["/etudiant", "/chercheur"], page: "/problematiques" },
  { spaces: ["/entreprise", "/tableau-de-bord/donneur-ordre", "/institution"], page: "/sujets" },
];

/** Destination d'un compte refuse sur `pathname` : page equivalente de son espace, sinon son accueil. */
export function deniedRedirectPath(pathname: string, roles: readonly Role[]): string {
  for (const { spaces, page } of MIRRORED_PAGES) {
    const from = spaces.find((space) => underPrefix(pathname, `${space}${page}`));
    if (!from) continue;
    const rest = pathname.slice(from.length);
    const target = spaces.map((space) => `${space}${rest}`).find((path) => path !== pathname && canAccessPath(path, roles));
    if (target) return target;
  }
  // Un role inconnu du front (jeton plus recent) n'a pas d'espace ici : accueil public.
  const known = roles.find((role) => role in ROLE_DASHBOARD);
  return known ? ROLE_DASHBOARD[known] : "/";
}

/** Retourne la page de connexion si `role` est absent (utilisateur non authentifie). */
export function dashboardPathForRole(role?: SessionRole["role"]): string {
  if (!role) return "/connexion";
  return ROLE_DASHBOARD[role];
}

/** Parcours KYU du demandeur (KYU-INS-11) : seule destination tant que le dossier n'est pas valide. */
export const KYU_APPLICANT_PATH = "/kyu";

/**
 * `next` n'est suivi que s'il reste sur le site : chemin relatif a la racine, sans `//`, sans barre
 * oblique inversee ni caractere de controle (le navigateur lit « /\hote » ou « /<tab>/hote » comme une
 * adresse externe : redirection ouverte).
 */
function isLocalPath(next: string): boolean {
  return next.startsWith("/") && !next.startsWith("//") && !/[\\\x00-\x1f]/.test(next);
}

/**
 * Destination apres connexion : le parcours KYU pour un etudiant dont le
 * dossier n'est pas valide (quel que soit `next`, sauf une page du parcours),
 * sinon `next` ou l'espace du role.
 *
 * Audit F2 : `user.roles` vient du corps de la reponse de connexion ou de /auth/me, que le
 * navigateur peut reecrire. Simple confort d'interface (choix de la page d'arrivee) : l'autorisation
 * d'afficher l'espace est decidee par `src/middleware.ts` sur les roles du jeton signe.
 */
export function postLoginPath(
  user: { roles: SessionRole[]; kyu?: { required: boolean } } | null | undefined,
  next?: string | null,
): string {
  const local = next && isLocalPath(next) ? next : null;
  if (user?.kyu?.required) return local?.startsWith(KYU_APPLICANT_PATH + "/") ? local : KYU_APPLICANT_PATH;
  if (local) return local;
  return dashboardPathForRole(user?.roles[0]?.role);
}
