"""
Controle d'acces par role et par guichet (AUTH-06, GEN-06).

POLITIQUE D'ACCES DECLARATIVE, REFUS PAR DEFAUT (audit de securite du 9 novembre 2026, F1)
-----------------------------------------------------------------------------------------
Toute vue de l'API (`core.views.ApiView`) DOIT declarer qui peut l'appeler ; une methode non
declaree est refusee (401 sans session, 403 avec) par `DeclaredAccess`, classe de permission par
defaut de DRF (`REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"]`). Le test
`core/tests/test_access_policy.py` parcourt toutes les routes et echoue si une vue n'a pas de
declaration ; `test_authorization_matrix.py` rejoue chaque route pour chaque role.

Declarer l'acces (attribut de classe de la vue) :

    public = True                                   # toutes les methodes, sans session
    required_permission = PUBLIC                    # idem
    required_permission = AUTHENTICATED             # toute session valide (donnees propres : /auth/me, notifications)
    required_permission = "finance:pay"             # une permission de ROLE_PERMISSIONS
    required_permission = ("finance:read-all", "finance:read-own-project")   # l'une OU l'autre
    required_permission = "role:ADMIN"              # un role (a eviter : preferer une permission)
    required_permission = {                         # par methode HTTP ; une methode absente est REFUSEE
        "GET": PUBLIC,
        "POST": "problem:create-own",
    }

HEAD et OPTIONS suivent la declaration de GET. La declaration ne remplace pas les controles fins
du service (appartenance de l'objet, portees de guichet `guichetScopes`, fenetres d'acces) : elle
fixe le plafond (quels roles peuvent seulement atteindre la fonction), le service fait le reste.
Les surcharges de `get_permissions` renvoyant `AllowAny` restent comprises (route publique).

`ROLE_PERMISSIONS` est la source de verite unique : toute permission absente de
la liste d'un role est refusee (aucun heritage implicite). Toute nouvelle route
doit y ajouter son entree avant fusion.

Les premiers roles couvrent le parcours Memoire-Projet d'Entreprise (dont le
chercheur, le centre de recherche et le Jury Special) ; SME a AUDITOR sont
ceux du moteur d'arbitrage (MoU §13.1).
"""
import logging
from dataclasses import dataclass, field

from django.core.exceptions import ImproperlyConfigured
from rest_framework.permissions import BasePermission

from core.errors import ForbiddenError, UnauthorizedError

_BASE_READ = ["guichet:read-public", "article:read-published", "notification:read-own"]

ROLE_PERMISSIONS: dict[str, list[str]] = {
    "STUDENT": _BASE_READ
    + [
        "application:create",
        "application:read-own",
        "project:read-own",
        "problem:read-published",
        "document:upload-own",
        "document:read-own",
        "kyu:apply",
        "tco:use-etu",
        # Suivi du boursier : son propre dossier (bourse comprise) et le depot de ses livrables.
        "followup:read-own",
        "followup:deposit-own",
        # Binome Co-Research (Guichet international) : lecture de son propre binome.
        "corech:read-own",
        # Fiche d'enregistrement FE-GCL-ETUDIANT-2026 (« Ma fiche d'enregistrement »).
        "registration:fill-own",
    ],
    # Chercheur : meme parcours de candidature que l'etudiant, sans KYU (profil d'affiliation distinct).
    "RESEARCHER": _BASE_READ
    + [
        "application:create",
        "application:read-own",
        "project:read-own",
        "problem:read-published",
        "document:upload-own",
        "document:read-own",
        "tco:use-etu",
        "followup:read-own",
        "followup:deposit-own",
        # Binome Co-Research (Guichet international) : lecture de son propre binome.
        "corech:read-own",
        # Fiche d'enregistrement FE-GCL-ETUDIANT-2026 (statut « Chercheur indépendant »).
        "registration:fill-own",
    ],
    "PROFESSOR": _BASE_READ
    + [
        "project:read-mentored",
        "project:evaluate-mentored",
        "problem:read-published",
        "document:read-own",
        "supervision:respond",
        "tco:read-supervised",
        # Avis scientifique sur les livrables des boursiers qu'il encadre (montants masques).
        "followup:review-supervised",
        # Fiche d'enregistrement FE-GCL-ENCADREUR-2026 et ses pieces jointes.
        "registration:fill-own",
        "document:upload-own",
    ],
    "EXPERT": _BASE_READ
    + ["project:read-mentored", "project:evaluate-mentored", "problem:read-published", "document:read-own"],
    "COMPANY": _BASE_READ
    + [
        "problem:create-own",
        "problem:read-own",
        "document:upload-own",
        "document:read-own",
        "tco:use-do",
        # Projets qu'elle finance : livrables, avis du tuteur industriel, montants de ses propres projets.
        "followup:review-funded",
        # Fiche d'enregistrement FE-GCL-DONNEUR-ORDRES-2026.
        "registration:fill-own",
    ],
    # Responsable de centre de recherche : accepte (ou non) d'accueillir un memoire.
    "RESEARCH_CENTER": _BASE_READ
    + ["problem:read-published", "supervision:respond", "tco:read-supervised", "followup:review-supervised"]
    # Fiche d'enregistrement FE-GCL-LABORATOIRE-2026 et ses pieces jointes.
    + ["registration:fill-own", "document:upload-own"],
    # Membre du Jury Special : consulte, commente et demande la correction des dossiers TCO soumis.
    "JURY": _BASE_READ + ["problem:read-published", "tco:review"],
    # Detenteur de technologie : presente sa technologie (accord de confidentialite prealable),
    # consulte les verrous publies et simule une production locale avec le calculateur TCO.
    # Institution publique (dossier v3.1, Partie C) : depose et suit ses propres verrous comme un donneur
    # d'ordre ; pour le reste, uniquement des indicateurs agreges (jamais de donnees individuelles).
    "INSTITUTION": _BASE_READ
    + ["problem:create-own", "problem:read-own", "document:upload-own", "document:read-own", "institution:read-aggregates"]
    # Fiche FE-GCL-DONNEUR-ORDRES-2026 (case « institution publique »).
    + ["registration:fill-own"],
    # Responsable du suivi du Memoire-projet (dossier v3.1, Partie C, section 1) : lecture de tous les
    # projets, fil d'echanges, annuaire, validation de la conformite des tranches (qui cree la demande
    # de paiement). Jamais `followup:manage` (montants et plan) ni `followup:pay` (separation des taches).
    "FOLLOWUP_OFFICER": _BASE_READ
    + ["followup:read-all", "followup:officer", "followup:decide", "followup:message", "document:upload-own", "document:read-own"],
    # Responsable du suivi-evaluation du Parcours MPME (section 2) : parcours, clotures d'etapes sur pieces,
    # preparation des dossiers d'Attestation GCL (decidees par l'Incubateur : `pme-followup:decide`).
    "PME_OFFICER": _BASE_READ + ["pme-followup:read", "pme-followup:manage", "document:upload-own", "document:read-own"],
    # Responsable du suivi-evaluation et des jurys (section 3) : sessions, composition, convocations, PV,
    # publication des decisions ; suivi-evaluation consolide (cibles : `me:configure`, administration).
    "JURY_OFFICER": _BASE_READ + ["juries:manage", "juries:read", "me:read", "document:upload-own", "document:read-own"],
    # --- Dossier v3.1, Partie E : transparence financiere (module `finance`, PTF-GCL-2026) ---------
    # Gestionnaire financier : saisie et import des recettes et depenses, pieces, paiement (personne habilitee).
    # La separation des taches (jamais engager, valider ET payer la meme depense) est imposee par finance.services.
    "FINANCE_MANAGER": _BASE_READ
    + [
        "document:upload-own",
        "document:read-own",
        "finance:read-all",
        "finance:entry",
        "finance:commit",
        "finance:pay",
        "finance:budget-manage",
        "finance:reallocate",
        "finance:sync",
    ],
    # Chef de projet : engagement et tableau de bord de SON projet seulement (affectation `finance.ProjectAssignment`).
    "PROJECT_MANAGER": _BASE_READ + ["document:upload-own", "document:read-own", "finance:read-own-project", "finance:commit-own-project"],
    # Validateur : validation des depenses et seconde signature au-dela du seuil.
    "FINANCE_VALIDATOR": _BASE_READ + ["document:read-own", "finance:read-all", "finance:validate"],
    # Coordonnateur : validation finale (direction) au-dela du seuil de double signature, parametrage des
    # conventions, vue consolidee, journal ; gere aussi les acces par projet et les fenetres d'audit.
    "COORDINATOR": _BASE_READ
    + [
        "document:upload-own",
        "document:read-own",
        "finance:read-all",
        "finance:validate",
        "finance:validate-final",
        "finance:configure",
        "finance:budget-manage",
        "finance:budget-activate",
        "finance:reallocate",
        "finance:sync",
        "finance:journal-read",
        "finance:journal-verify",
        "finance:access-manage",
    ],
    # Auditeur : lecture complete, journal compris, et verification d'integrite, pendant sa fenetre d'acces
    # (`finance.AuditorAccess`, relue a chaque requete).
    "FINANCE_AUDITOR": _BASE_READ + ["finance:read-all", "finance:journal-read", "finance:journal-verify"],
    "TECH_HOLDER": _BASE_READ
    + ["problem:read-published", "technology:submit-own", "document:upload-own", "document:read-own", "tco:use-do"]
    # Binome Co-Research (Guichet international) : lecture de son propre binome.
    + ["corech:read-own"],
    "INVESTOR": _BASE_READ + ["project:read-scoped", "problem:read-published"],
    # Partenaire financier : lecture seule des fonds de SON organisation (Reseau de transparence, E6).
    "PARTNER": _BASE_READ + ["reporting:read-scoped", "finance:transparency-read"],
    "ADMIN": [
        "guichet:read-public",
        "guichet:manage",
        "university:manage",
        "hub:manage",
        "application:review-all",
        "problem:review-all",
        "project:manage-all",
        "article:create",
        "article:moderate",
        "reporting:read-all",
        "user:manage",
        "admin:elevate",
        # Transparence financiere : comptes et droits seulement (affectations, auditeurs, partenaires),
        # AUCUN droit de saisie, de validation ni de paiement (refuse par finance.access).
        "finance:access-manage",
        "audit:read",
        "document:read-scoped",
        # Ressources telechargeables des guichets : le PDF est televerse par POST /documents.
        "document:upload-own",
        # Moteur d'arbitrage
        "arbitrage:configure",
        "arbitrage:read-all",
        "arbitrage:decide",
        "arbitrage:auditor-invite",
        "arbitrage:index-publish",
        "collecte:manage",
        "grievance:manage-all",
        # KYU : parametres, referentiels, comptes d'agents et tableau de bord agrege.
        # Jamais `kyu:review` : l'administrateur ne voit aucune piece et ne decide pas (KYU-SEC-06).
        "kyu:configure",
        "kyu:dashboard",
        # Calculateurs TCO : parametres de reference, taux de change, lecture de tous les dossiers.
        "tco:configure",
        "tco:read-all",
        "research-center:manage",
        # Comptes « Institutions » (dossier v3.1, Partie C) : ouverts uniquement par invitation de l'administration.
        "institution:invite",
        # Site public et documents : formulaires de contact, technologies, documents officiels
        "contact:manage",
        # Fiches Contributeur santé et Partenaire/Sponsor : examen (cadre reserve a GCL) ; lecture des
        # coordonnees de versement dechiffrees, a part pour pouvoir la retirer ou la confier a un role finance.
        "soutiens:manage",
        "soutiens:bank-details",
        "technology:review",
        # Fiches d'enregistrement des profils : examen (Cadre reserve a GCL), decisions, parametres a confirmer.
        "registration:review",
        "official-document:issue",
        # Espace « Mes documents » : examen des pieces deposees, bibliotheque des documents du Programme.
        "document:review-pieces",
        "document:library-manage",
        # Agenda public des evenements (fiche B10) : creation, publication, archives.
        "event:manage",
        # Suivi des boursiers : dossiers, plan de livrables, decision du Programme (finale) et
        # versements. `followup:pay` reste distinct pour pouvoir etre confie plus tard a un role finance.
        "followup:manage",
        "followup:decide",
        "followup:pay",
        "followup:read-all",
        # Tableaux de bord internes (dossier v3.1) : acces complet de l'administration.
        "followup:officer",
        "followup:message",
        "pme-followup:read",
        "pme-followup:manage",
        "pme-followup:decide",
        "juries:manage",
        "juries:read",
        "me:read",
        "me:configure",
    ],
    # --- Moteur d'arbitrage (MoU §13.1) -----------------------------------------
    "SME": _BASE_READ
    + [
        "arbitrage:evaluation-own",
        "document:upload-own",
        "document:read-own",
        "tco:use-pme",
    ],
    "PRINCIPAL": _BASE_READ
    + [
        "arbitrage:evaluation-own",
        "arbitrage:decision-read-own",
        "grievance:manage-own",
        "document:upload-own",
        "document:read-own",
        # Un donneur d'ordre est d'abord une entreprise : il publie des problematiques.
        "problem:create-own",
        "problem:read-own",
        "tco:use-do",
        "followup:review-funded",
        # Fiche d'enregistrement FE-GCL-DONNEUR-ORDRES-2026.
        "registration:fill-own",
    ],
    "REGULATOR": _BASE_READ
    + [
        "arbitrage:read-all",
        "arbitrage:decide",
        "arbitrage:audit-trigger",
        "arbitrage:auditor-invite",
        "document:read-scoped",
        # Note GCL-SITE-2026-11-BAR (decision du 14 novembre 2026) : les signalements du Barometre citoyen et leurs
        # photos sont lus par le Programme seul (ADMIN) ; plus de `grievance:manage-all` pour ce profil d'autorite.
    ],
    "FIELD_SURVEYOR": ["notification:read-own", "collecte:submit", "grievance:submit"],
    "AUDITOR": _BASE_READ + ["arbitrage:audit-scoped", "document:read-scoped"],
    # --- KYU Etudiant (specification KYU, section 2) ----------------------------
    # Le role ne suffit pas : il doit aussi etre approuve par un autre superviseur
    # (kyu.agents), et chaque session doit presenter une cle WebAuthn (KYU-SEC-05).
    "KYU_VERIFIER": ["notification:read-own", "kyu:review"],
    "KYU_SUPERVISOR": ["notification:read-own", "kyu:review", "kyu:supervise", "kyu:dashboard"],
}

# --- Dossier v7.5 : ecoute et soutien, RUP (« Signaler »), Particuliers, Parrains, acheteurs publics ---------
# Roles ajoutes (aucun heritage implicite : chaque permission est listee).
ROLE_PERMISSIONS["LISTENING_TEAM"] = ["notification:read-own", "ecoute:team", "ecoute:stats"]
ROLE_PERMISSIONS["ETHICS_CELL"] = ["notification:read-own", "rup:ethics"]
ROLE_PERMISSIONS["ANTICORRUPTION_CELL"] = ["notification:read-own", "rup:anticorruption"]
ROLE_PERMISSIONS["PARTICULIER"] = _BASE_READ + ["particulier:own", "document:upload-own", "document:read-own"]
# Parrain : donnees agregees, documents du College et son propre dossier ; jamais de dossier individuel.
ROLE_PERMISSIONS["PARRAIN"] = _BASE_READ + ["parrain:own", "document:upload-own", "document:read-own"]
# Institution « acheteur public » validee par l'Incubateur : outils d'achat du donneur d'ordre.
ROLE_PERMISSIONS["PUBLIC_BUYER"] = ["tco:use-do"]
_V75_EXTRA: dict[str, list[str]] = {
    # Rubrique « Ecoute et soutien » : etudiants-chercheurs, encadreurs, laboratoires et centres de recherche.
    "STUDENT": ["ecoute:request"],
    "RESEARCHER": ["ecoute:request"],
    "PROFESSOR": ["ecoute:request"],
    "EXPERT": ["ecoute:request"],
    "RESEARCH_CENTER": ["ecoute:request"],
    # Statistiques anonymes de l'ecoute : seules donnees partageables avec le coordonnateur.
    "COORDINATOR": ["ecoute:stats"],
    # Incubateur : signalements hors Cellule Ethique et Cellule anticorruption ; Particuliers ; Parrains.
    # Jamais `ecoute:*`, `rup:ethics` ni `rup:anticorruption` (cloisonnement).
    "ADMIN": ["rup:incubator", "particulier:manage", "parrain:manage"],
}
for _role, _extra in _V75_EXTRA.items():
    ROLE_PERMISSIONS[_role] = ROLE_PERMISSIONS[_role] + _extra
# Rubrique « Signaler » (RUP) dans chaque tableau de bord, et bilan annuel anonymise : accordes a tout role
# connu, y compris ceux declares plus loin (voir `role_has_permission`).
UNIVERSAL_PERMISSIONS = frozenset({"rup:report", "rup:bilan"})

# --- Module « Foi et Prospérité » (DCL, pack v7.5) ------------------------------------------------------------
# Les roles d'une communaute (pasteur, Ambassadeur GCL, tresorier...) sont relus en base pour chaque
# communaute (dcl.access) ; aucun paiement a GCL n'existe dans le module.
ROLE_PERMISSIONS["FIDELE"] = _BASE_READ + ["dcl:fidele", "document:upload-own", "document:read-own", "rup:report", "rup:bilan"]
ROLE_PERMISSIONS["DCL_COMMUNITY"] = _BASE_READ + ["dcl:communaute", "document:upload-own", "document:read-own", "rup:report", "rup:bilan"]
ROLE_PERMISSIONS["DCL_OFFICER"] = _BASE_READ + ["dcl:gcl", "dcl:kit-read", "dcl:prix-read", "document:upload-own", "document:read-own"]
ROLE_PERMISSIONS["DCL_RELIGIOUS_VALIDATOR"] = ["notification:read-own", "dcl:kit-read", "dcl:validation-religieuse"]
# `dcl:prix-temoignages` : temoignages des fideles (designations du Prix du Bon Berger), Comite du Prix seul ;
# ni DCL_OFFICER ni ADMIN (confidentialite, TDR du Prix 5.3).
ROLE_PERMISSIONS["DCL_JURY"] = ["notification:read-own", "dcl:prix-read", "dcl:prix-temoignages"]
ROLE_PERMISSIONS["ADMIN"] = ROLE_PERMISSIONS["ADMIN"] + ["dcl:gcl", "dcl:kit-read", "dcl:prix-read", "dcl:configure"]
if "PARTICULIER" in ROLE_PERMISSIONS:
    # Profil Particuliers : l'usage « Foi et Prospérité » ouvre l'espace du fidele.
    ROLE_PERMISSIONS["PARTICULIER"] = ROLE_PERMISSIONS["PARTICULIER"] + ["dcl:fidele"]

# --- Registre GCL de la propriete reelle des MPME (dossier v7.5, Partie F ; reglement GCL-RPR-2026-01) ---------
# Comptes internes crees par l'administration ; double authentification obligatoire (ownership_registry.access).
# L'ADMIN n'a AUCUN droit `registry:*` : aucun super-administrateur metier ne lit les dossiers.
ROLE_PERMISSIONS["REGISTRY_AGENT"] = ["notification:read-own", "registry:instruct"]
ROLE_PERMISSIONS["REGISTRY_MANAGER"] = ["notification:read-own", "registry:instruct", "registry:manage"]
ROLE_PERMISSIONS["APPEALS_COMMITTEE"] = ["notification:read-own", "registry:appeal"]
# Declarant : representant legal de la MPME ; consultation controlee : donneurs d'ordres partenaires.
_REGISTRY_EXTRA = {"SME": ["registry:declare"], "COMPANY": ["registry:declare", "registry:consult"], "PRINCIPAL": ["registry:consult"]}
for _role, _extra in _REGISTRY_EXTRA.items():
    ROLE_PERMISSIONS[_role] = ROLE_PERMISSIONS[_role] + _extra

# Assistant plan d'affaires (Foi et Prospérité) : la redaction de SON plan n'exige qu'une session ; l'etude des plans
# (reponses brutes, historique, PDF) et le parametrage (bornes, taux du jour, metiers) sont reserves a GCL.
ROLE_PERMISSIONS["ADMIN"] = ROLE_PERMISSIONS["ADMIN"] + ["dcl-assistant:review", "dcl-assistant:configure"]
# Equipe GCL du module Foi et Prospérité (dcl) : etude des plans d'affaires joints aux projets.
if "DCL_OFFICER" in ROLE_PERMISSIONS:
    ROLE_PERMISSIONS["DCL_OFFICER"] = ROLE_PERMISSIONS["DCL_OFFICER"] + ["dcl-assistant:review"]

# --- Plan d'integration du 6 novembre 2026 : messagerie d'encadrement et matching -------------------------------
# `messagerie:use` : ses propres conversations avec son professeur referent (ou ses etudiants encadres) uniquement.
# `messagerie:review-reported` : le responsable du suivi du Memoire-projet ne lit que les messages signales.
# L'ADMIN n'a AUCUN droit `messagerie:*` (cloisonnement, comme le dispositif d'ecoute).
_CHAT_MATCHING_EXTRA = {
    "STUDENT": ["messagerie:use", "matching:candidate"],
    "RESEARCHER": ["messagerie:use", "matching:candidate"],
    "PROFESSOR": ["messagerie:use", "matching:professor"],
    "FOLLOWUP_OFFICER": ["messagerie:review-reported"],
}
for _role, _extra in _CHAT_MATCHING_EXTRA.items():
    ROLE_PERMISSIONS[_role] = ROLE_PERMISSIONS[_role] + _extra

# Economiste en chef du projet : modele economique interne (bibliotheque restreinte, documents.library_files) ;
# compte interne cree par l'administration, double authentification obligatoire (core.internal_access).
ROLE_PERMISSIONS["CHIEF_ECONOMIST"] = ["notification:read-own", "economist:read"]
# Manifeste des Transformateurs et Pionniers Industriels : validation des signatures par l'Incubateur.
ROLE_PERMISSIONS["ADMIN"] = ROLE_PERMISSIONS["ADMIN"] + ["economist:read", "manifeste:manage"]


# --- Module Sujets (livrable du 7 novembre 2026 ; plan d'integration §6.1) ----------------------------------------------
# Lecture du catalogue publie : publique (aucune permission). Le responsable de suivi et validation n'est PAS un role :
# c'est l'affectation d'un compte FOLLOWUP_OFFICER existant a un guichet (`sujets.ResponsableGuichet`).
# Aucun droit existant n'est retire ; le comite technique est un role interne nouveau (double authentification).
ROLE_PERMISSIONS["TECH_COMMITTEE"] = ["notification:read-own", "document:upload-own", "document:read-own", "sujet:committee", "sujet:read-all"]
_SUJETS_EXTRA: dict[str, list[str]] = {
    "ADMIN": ["sujet:manage", "sujet:read-all"],
    "FOLLOWUP_OFFICER": ["sujet:officer"],
    "COORDINATOR": ["sujet:read-all"],
    "FINANCE_MANAGER": ["sujet:commit-apport"],
    "PRINCIPAL": ["sujet:validate"],
    "COMPANY": ["sujet:validate"],
    "INSTITUTION": ["sujet:validate", "sujet:institution-validate"],
    "SME": ["sujet:capacity"],
    "STUDENT": ["sujet:follow"],
    "RESEARCHER": ["sujet:follow"],
    "PROFESSOR": ["sujet:follow"],
    "RESEARCH_CENTER": ["sujet:follow"],
}
for _role, _extra in _SUJETS_EXTRA.items():
    ROLE_PERMISSIONS[_role] = ROLE_PERMISSIONS[_role] + _extra
# Lot 2b : la MPME lit et ecrit dans SES conversations BINOME (jeune chercheur ayant accepte son invitation), et
# seulement celles-la (`messagerie.services.get_for` : deux participants, 404 pour tout autre compte).
ROLE_PERMISSIONS["SME"] = ROLE_PERMISSIONS["SME"] + ["messagerie:use"]

# --- Index public des Licences Sociales d'Operer (specification GCL-LSO-2026-01-DEV ; precision du 12 novembre 2026) ------
# Le Programme n'est pas une autorite de l'Etat : les decisions LSO sont rendues par le Comite d'evaluation LSO du
# Programme (role interne, double authentification), jamais par le role REGULATOR, qui perd la publication.
# La Coordination Generale (ADMIN) active ou desactive l'index (double validation, `arbitrage:index-activate`), publie,
# corrige et retire les attestations (`arbitrage:index-publish`).
ROLE_PERMISSIONS["LSO_COMMITTEE"] = [
    "notification:read-own",
    "arbitrage:read-all",
    "arbitrage:decide",
    "arbitrage:lso-committee",
    "document:read-scoped",
]
ROLE_PERMISSIONS["ADMIN"] = ROLE_PERMISSIONS["ADMIN"] + ["arbitrage:index-activate"]

# --- Analyse du 9 novembre 2026 : signalements de fiches obsoletes ou erronees (application `fiches`) -----------------
# L'administration voit tous les signalements ; le responsable de suivi d'un guichet (compte FOLLOWUP_OFFICER affecte par
# `sujets.ResponsableGuichet`) ne voit que ceux qui lui sont routes.
ROLE_PERMISSIONS["ADMIN"] = ROLE_PERMISSIONS["ADMIN"] + ["fiche-report:manage"]
ROLE_PERMISSIONS["FOLLOWUP_OFFICER"] = ROLE_PERMISSIONS["FOLLOWUP_OFFICER"] + ["fiche-report:read-routed"]

# --- Controle des classeurs du Programme (specification GCL-CLS-2026-01-DEV) ------------------------------------------------
# `classeur:use` : obtenir SES exemplaires numerotes (les roles admis par outil sont relus en base, `classeurs.Outil.roles`),
# les deposer, consulter leur historique. `classeur:read-all` : Incubateur et responsables du suivi (historique, rapports,
# comparaison d'un fichier) ; `classeur:manage` : versions de modele, revocation, retrait (administration).
_CLASSEURS_EXTRA: dict[str, list[str]] = {
    "STUDENT": ["classeur:use"],
    "RESEARCHER": ["classeur:use"],
    "PROFESSOR": ["classeur:use"],
    "EXPERT": ["classeur:use"],
    "RESEARCH_CENTER": ["classeur:use"],
    "FOLLOWUP_OFFICER": ["classeur:read-all"],
    "PME_OFFICER": ["classeur:read-all"],
    "ADMIN": ["classeur:read-all", "classeur:manage"],
}
for _role, _extra in _CLASSEURS_EXTRA.items():
    ROLE_PERMISSIONS[_role] = ROLE_PERMISSIONS[_role] + _extra

# --- Bootcamp Elle Fournit (appel GCL-EF-2027-AC) : comite de selection ---------------------------------------------------
# Deposer SA candidature n'exige qu'une session (toute candidate inscrite, quel que soit son profil). `elle-fournit:review`
# (liste, dossiers, pieces d'identite et documents fiscaux, export CSV) : responsable du suivi-evaluation et des jurys, qui
# organise les jurys et comites de selection du Programme (role interne, double authentification), et administration.
# Aucun autre role : les pieces ne sortent jamais du comite (appel, section 10).
for _role in ("JURY_OFFICER", "ADMIN"):
    ROLE_PERMISSIONS[_role] = ROLE_PERMISSIONS[_role] + ["elle-fournit:review"]
# Note GCL-SITE-2026-11-EF, chapitre 9 : handicap et appartenance a un peuple autochtone (donnees sensibles chiffrees),
# visibles des seuls roles autorises : administration (aucun role « animatrice Elle Fournit » n'existe encore).
# `elle-fournit:buyer-tools` : calculateur TCO Elle Fournit du tableau de bord des donneurs d'ordre (chapitre 8.2).
ROLE_PERMISSIONS["ADMIN"] = ROLE_PERMISSIONS["ADMIN"] + ["elle-fournit:sensitive", "elle-fournit:buyer-tools"]
ROLE_PERMISSIONS["PRINCIPAL"] = ROLE_PERMISSIONS["PRINCIPAL"] + ["elle-fournit:buyer-tools"]
# Pages publiques Elle Fournit (note GCL-SITE-2026-11-EF, chapitre 6) : suivi des demandes « Je deviens partenaire » et
# « Je suis acheteur », convention signee, supports valides, export CSV et statistiques par canal (?canal=). Aucun role
# « animatrice Elle Fournit » n'existe encore : administration seulement.
ROLE_PERMISSIONS["ADMIN"] = ROLE_PERMISSIONS["ADMIN"] + ["elle-fournit:partners"]

# --- Page « Appels d'offres » (note GCL-SITE-2026-11-AO) --------------------------------------------------------------
# Lecture publique sans permission. Publier les offres (emplois, stages, volontariat) et les appels d'offres du Programme,
# leurs dossiers, les reponses aux questions et les resultats d'attribution : administration (aucun role interne dedie
# aux achats n'existe ; a confier a un futur role « achats » si le Programme en cree un).
ROLE_PERMISSIONS["ADMIN"] = ROLE_PERMISSIONS["ADMIN"] + ["appel-offre:manage"]

# --- Page Gouvernance : fiches « Le Conseil d'Administration » et « Rencontrer notre équipe » (19 novembre 2026) ------
# Lecture publique sans permission (nom et photo seulement avec l'accord écrit enregistré). Ajouter, modifier, ordonner,
# masquer les fiches et téléverser les photos : administration.
ROLE_PERMISSIONS["ADMIN"] = ROLE_PERMISSIONS["ADMIN"] + ["equipe:manage"]

# --- Guichet Brevets Cle en Main : lettres d'accompagnement du Pack Bienvenue (GCL-GBC-2026-03, 23 novembre 2026) --------
# Tableaux de bord des donneurs d'ordre et des institutions (et acheteurs publics, qui partagent l'espace /institution).
for _role in ("PRINCIPAL", "INSTITUTION", "PUBLIC_BUYER", "ADMIN"):
    ROLE_PERMISSIONS[_role] = ROLE_PERMISSIONS[_role] + ["guichet-brevets:letters"]

# --- Page « Carrières et engagement » (note GCL-SITE-2026-11-CAR) ----------------------------------------------------------
# Déposer une candidature : public, sans compte. `carriere:review` (liste, dossiers, CV et lettres, statut, export CSV) :
# équipe de recrutement de l'Incubateur, jamais d'autre utilisateur. Aucun rôle « recrutement » n'existe encore :
# administration seulement, à confier à un rôle dédié si le Programme en crée un.
ROLE_PERMISSIONS["ADMIN"] = ROLE_PERMISSIONS["ADMIN"] + ["carriere:review"]

# --- Reserve des ingenieurs du transfert technologique (note GCL-SITE-2026-11-RIT, livrable du 30 novembre 2026) ---------
# `reserve-ingenieurs:apply` : SON dossier (fiche FE-GCL-INGENIEUR-2026, pieces, soumission, export, demande de suppression),
# profil RESERVE_ENGINEER seulement. `reserve-ingenieurs:review` : liste des dossiers inscrits, lecture des dossiers et des
# pieces (journalisee), fiches PME et liste des PME exclues. Chapitre 7 : pieces reservees aux agents de verification et au
# responsable du guichet ; ces roles n'existent pas encore (circuit de verification du 15 janvier 2027) : administration
# seulement d'ici la, jamais les entreprises ni les detenteurs.
ROLE_PERMISSIONS["RESERVE_ENGINEER"] = _BASE_READ + ["reserve-ingenieurs:apply", "ecoute:request"]
ROLE_PERMISSIONS["ADMIN"] = ROLE_PERMISSIONS["ADMIN"] + ["reserve-ingenieurs:review"]

# --- Module « Documents » (note GCL-SITE-2026-11-DOC, chapitre 3.2) ------------------------------------------------------
# Lecture des documents : aucune permission de role, chaque acces est decide document par document par
# `gestion_documentaire.access` (niveau, statut, espaces, liste nominative). `gd:manage` : back-office complet (Secretariat
# General). `gd:rights` : droits des fiches (F4, Secretariat General) ; F4 n'a jamais acces au contenu strictement
# confidentiel. `gd:journal` : journal du module (F4, Referent protection des donnees, audit interne). Comptes internes
# crees par l'administration, double authentification obligatoire.
ROLE_PERMISSIONS["SECRETARIAT_GENERAL"] = ["notification:read-own", "gd:manage", "gd:rights"]
ROLE_PERMISSIONS["BOARD_MEMBER"] = ["notification:read-own"]
ROLE_PERMISSIONS["IT_ADMIN"] = ["notification:read-own", "gd:rights", "gd:journal"]
ROLE_PERMISSIONS["DATA_PROTECTION_OFFICER"] = ["notification:read-own", "gd:journal"]
ROLE_PERMISSIONS["INTERNAL_AUDITOR"] = ["notification:read-own", "gd:journal"]

PUBLIC_PERMISSIONS =["guichet:read-public", "article:read-published", "problem:read-published"]

ALL_ROLES = list(ROLE_PERMISSIONS.keys())


def role_has_permission(role: str, permission: str) -> bool:
    if permission in UNIVERSAL_PERMISSIONS and role in ROLE_PERMISSIONS:
        return True
    return permission in ROLE_PERMISSIONS.get(role, [])


@dataclass
class AuthContext:
    """Vue de l'utilisateur authentifie construite depuis les claims du JWT."""

    user_id: str
    roles: list[str]
    guichet_scopes: list[str] = field(default_factory=list)
    mfa_verified: bool = False
    # Famille du jeton de rafraichissement : identifie la session (liaison WebAuthn du KYU).
    session_id: str | None = None
    # Jeton d'acces : identifiant et expiration (revocation a la deconnexion, audit F3).
    token_id: str | None = None
    expires_at: int | None = None

    is_authenticated = True

    def has(self, permission: str) -> bool:
        return any(role_has_permission(r, permission) for r in self.roles)

    def is_admin(self) -> bool:
        return "ADMIN" in self.roles


def has_permission(auth: AuthContext, permission: str) -> bool:
    return auth.has(permission)


def assert_permission(auth: AuthContext, permission: str) -> None:
    if not auth.has(permission):
        raise ForbiddenError(f"Permission manquante : {permission}")


def can_access_guichet(auth: AuthContext, guichet_id: str, global_permission: str, scoped_permission: str) -> bool:
    if auth.has(global_permission):
        return True
    return auth.has(scoped_permission) and guichet_id in auth.guichet_scopes


def assert_ownership(auth: AuthContext, owner_id: str) -> None:
    """Protection anti-BOLA (API-07) : verification explicite de propriete."""
    if auth.user_id != str(owner_id) and not auth.is_admin():
        raise ForbiddenError("Vous n'etes pas proprietaire de cette ressource.")


# --- Politique d'acces declarative (voir l'en-tete du module) -------------------------------------------------
PUBLIC = "@public"
AUTHENTICATED = "@authenticated"
ROLE_PREFIX = "role:"
_METHOD_ALIASES = {"HEAD": "GET", "OPTIONS": "GET"}
_security_logger = logging.getLogger("security")


def _normalize_policy(policy):
    if policy is None or policy in (PUBLIC, AUTHENTICATED):
        return policy
    if isinstance(policy, str):
        return (policy,)
    if isinstance(policy, list | tuple | set | frozenset) and policy and all(isinstance(p, str) for p in policy):
        if PUBLIC in policy or AUTHENTICATED in policy:
            raise ImproperlyConfigured("PUBLIC et AUTHENTICATED ne se combinent pas avec des permissions.")
        return tuple(policy)
    raise ImproperlyConfigured(f"Declaration d'acces invalide : {policy!r}")


def declared_policy(view, method: str):
    """Politique declaree par `view` (instance ou classe) pour `method` : PUBLIC, AUTHENTICATED, tuple de
    permissions (l'une suffit) ou None (non declaree : refus)."""
    method = method.upper()
    method = _METHOD_ALIASES.get(method, method)
    if getattr(view, "public", False) is True:
        return PUBLIC
    declared = getattr(view, "required_permission", None)
    if isinstance(declared, dict):
        return _normalize_policy(declared.get(method))
    return _normalize_policy(declared)


def satisfies(auth: "AuthContext", policy) -> bool:
    if policy == PUBLIC:
        return True
    if not isinstance(auth, AuthContext) or policy is None:
        return False
    if policy == AUTHENTICATED:
        return True
    return any((p[len(ROLE_PREFIX):] in auth.roles) if p.startswith(ROLE_PREFIX) else auth.has(p) for p in policy)


def roles_allowed(policy) -> set[str]:
    """Roles connus admis par une politique (matrice d'autorisation, documentation)."""
    return {role for role in ROLE_PERMISSIONS if satisfies(AuthContext(user_id="-", roles=[role]), policy)}


class DeclaredAccess(BasePermission):
    """
    Refus par defaut (F1) : la methode appelee doit etre declaree par la vue (`public`,
    `required_permission`) ; sans declaration, refus. Session absente sur une route non publique : 401.
    """

    def has_permission(self, request, view):
        policy = declared_policy(view, request.method)
        if policy == PUBLIC:
            return True
        auth = request.user
        if not isinstance(auth, AuthContext):
            raise UnauthorizedError()
        if policy is None:
            _security_logger.error("access.undeclared view=%s method=%s", type(view).__name__, request.method)
            raise ForbiddenError("Acces non declare pour cette route.")
        if satisfies(auth, policy):
            return True
        raise ForbiddenError(f"Permission manquante : {' ou '.join(policy)}")


# Nom historique : meme semantique (session exigee) avec, desormais, refus de toute methode non declaree.
IsAuthenticated = DeclaredAccess


class AllowAny(BasePermission):
    def has_permission(self, request, view):
        return True
