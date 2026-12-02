"""
Droits d'accès du module Documents (note GCL-SITE-2026-11-DOC, chapitres 3 et 6).

Une seule fonction décide de l'accès au contenu d'une version : `decide(lecteur, fiche, version)`. Toutes les routes
(fiche, PDF, lecture à l'écran, recherche, listes des espaces, vérification des accusés) passent par elle ; la
recherche filtre donc ses résultats par la même règle que l'ouverture d'un document.

Ordre des règles :
1. F4 (administrateur technique) : aucun accès au contenu strictement confidentiel, même désigné nommément, même
   s'il détient un autre rôle (règle dure, vérifiée avant tout le reste) ; il administre les droits sur les seules
   métadonnées de la fiche.
2. Statut de la version (chapitre 6) : brouillon (titulaires de la fonction propriétaire et Secrétariat Général) ;
   projet (espace des administrateurs : administrateurs et Secrétariat Général, plus les relecteurs désignés) ;
   adopté (espaces de la fiche, selon le niveau) ; remplacé et abrogé (Secrétariat Général, audit, Référent).
3. Niveau de confidentialité (matrice du chapitre 3.2), complété ou restreint par la fiche (profils autorisés ou
   exclus, liste nominative). Confidentiel et strictement confidentiel : double authentification obligatoire.
"""

from dataclasses import dataclass, field

from gestion_documentaire.models import (
    DesignationNominative,
    EffetNominatif,
    Espace,
    FicheDocument,
    Niveau,
    Profil,
    Statut,
    VersionDocument,
)

# --- Rôles de la plateforme -> profils de la matrice -------------------------------------------------------------------
# Rôles créés pour le module (comptes internes créés par l'administration, double authentification obligatoire).
ROLE_SECRETARIAT = "SECRETARIAT_GENERAL"
ROLE_ADMINISTRATEUR = "BOARD_MEMBER"
ROLE_F4 = "IT_ADMIN"
ROLE_REFERENT = "DATA_PROTECTION_OFFICER"
ROLE_AUDIT_INTERNE = "INTERNAL_AUDITOR"
MODULE_ROLES = (ROLE_SECRETARIAT, ROLE_ADMINISTRATEUR, ROLE_F4, ROLE_REFERENT, ROLE_AUDIT_INTERNE)

ROLE_PROFILS: dict[str, str] = {
    ROLE_SECRETARIAT: Profil.SECRETARIAT,
    ROLE_ADMINISTRATEUR: Profil.ADMINISTRATEUR,
    ROLE_F4: Profil.F4,
    ROLE_REFERENT: Profil.AUDIT,
    ROLE_AUDIT_INTERNE: Profil.AUDIT,
    # Direction : Coordination Générale (ADMIN, COORDINATOR).
    "ADMIN": Profil.DIRECTION,
    "COORDINATOR": Profil.DIRECTION,
    "PARTNER": Profil.PARTENAIRE,
}
# Agents de l'Incubateur : comptes internes des tableaux de bord et des cellules.
for _role in (
    "FOLLOWUP_OFFICER",
    "PME_OFFICER",
    "JURY_OFFICER",
    "FINANCE_MANAGER",
    "PROJECT_MANAGER",
    "FINANCE_VALIDATOR",
    "LISTENING_TEAM",
    "ETHICS_CELL",
    "ANTICORRUPTION_CELL",
    "DCL_OFFICER",
    "REGISTRY_AGENT",
    "REGISTRY_MANAGER",
    "CHIEF_ECONOMIST",
    "TECH_COMMITTEE",
    "LSO_COMMITTEE",
    "KYU_VERIFIER",
    "KYU_SUPERVISOR",
):
    ROLE_PROFILS[_role] = Profil.AGENT
# Usagers connectés (bénéficiaires : MPME, étudiants, chercheurs, citoyens, communautés, entreprises).
for _role in (
    "STUDENT",
    "RESEARCHER",
    "SME",
    "PARTICULIER",
    "FIDELE",
    "DCL_COMMUNITY",
    "COMPANY",
    "PRINCIPAL",
    "INSTITUTION",
    "PUBLIC_BUYER",
    "TECH_HOLDER",
    "INVESTOR",
    "PROFESSOR",
    "EXPERT",
    "RESEARCH_CENTER",
    "PARRAIN",
    "RESERVE_ENGINEER",
):
    ROLE_PROFILS[_role] = Profil.USAGER

# --- Matrice du chapitre 3.2 ---------------------------------------------------------------------------------------------
# « Oui » : accès par défaut. « Selon profil », « selon convention », « si autorisé » : profils qui ne lisent que si la
# fiche les ouvre (espace de destination ou profils autorisés). Strictement confidentiel : personnes désignées.
OUI_INTERNE = {Profil.AGENT, Profil.DIRECTION, Profil.ADMINISTRATEUR, Profil.SECRETARIAT, Profil.COMMUNICATION, Profil.AUDIT}
SELON_INTERNE = {Profil.USAGER, Profil.PARTENAIRE, Profil.PIONNIER}
OUI_CONFIDENTIEL = {Profil.DIRECTION, Profil.ADMINISTRATEUR, Profil.SECRETARIAT, Profil.AUDIT}
SELON_CONFIDENTIEL = {Profil.PARTENAIRE, Profil.AGENT}
# Profils qu'un espace de destination ouvre, pour les cellules « selon » de la matrice.
ESPACE_PROFILS: dict[str, set[str]] = {
    Espace.BENEFICIAIRES: {Profil.USAGER},
    Espace.PARTENAIRES: {Profil.PARTENAIRE},
    Espace.INTRANET: {Profil.PIONNIER},
}
# Profils qui consultent les versions remplacées et abrogées (chapitre 6).
ARCHIVES = {Profil.SECRETARIAT, Profil.AUDIT}

# Codes de refus (exposés par l'API, jamais avec le contenu).
RESERVE = "DOCUMENT_RESERVE"
MFA = "MFA_REQUIRED"
F4_INTERDIT = "F4_SANS_ACCES_CONTENU"
PDS_REQUIS = "ACCUSE_PDS_REQUIS"


@dataclass
class Lecteur:
    """Personne qui demande l'accès (anonyme si `user_id` est None)."""

    user_id: str | None = None
    roles: list[str] = field(default_factory=list)
    mfa: bool = False
    nom: str = ""

    @property
    def profils(self) -> set[str]:
        if not self.user_id:
            return {Profil.VISITEUR}
        return {ROLE_PROFILS[r] for r in self.roles if r in ROLE_PROFILS}

    @property
    def est_f4(self) -> bool:
        return ROLE_F4 in self.roles

    @property
    def est_secretariat(self) -> bool:
        return ROLE_SECRETARIAT in self.roles


def lecteur_depuis(auth) -> Lecteur:
    """Construit le lecteur depuis le contexte d'authentification (MFA relue en base, comme `core.internal_access`)."""
    if auth is None:
        return Lecteur()
    from accounts.models import User

    user = User.objects.filter(id=auth.user_id).only("full_name", "mfa_enabled").first()
    return Lecteur(
        user_id=str(auth.user_id),
        roles=list(auth.roles),
        mfa=bool(user and user.mfa_enabled and auth.mfa_verified),
        nom=user.full_name if user else "",
    )


@dataclass
class Decision:
    autorise: bool
    code: str = ""
    message: str = ""


OK = Decision(True)


def _designation(fiche: FicheDocument, lecteur: Lecteur, cache: dict | None = None) -> str | None:
    if not lecteur.user_id:
        return None
    if cache is not None:
        return cache.get(str(fiche.id))
    return DesignationNominative.objects.filter(fiche=fiche, user_id=lecteur.user_id).values_list("effet", flat=True).first()


def designations_de(user_id) -> dict[str, str]:
    """{fiche_id: effet} d'un compte, pour filtrer une liste sans une requête par fiche."""
    if not user_id:
        return {}
    return {str(f): e for f, e in DesignationNominative.objects.filter(user_id=user_id).values_list("fiche_id", "effet")}


def titulaires_de(user_id) -> set[str]:
    if not user_id:
        return set()
    through = FicheDocument.titulaires.through
    return {str(f) for f in through.objects.filter(user_id=user_id).values_list("fichedocument_id", flat=True)}


def _profils_ouverts(fiche: FicheDocument, *, adopte: bool) -> set[str]:
    ouverts = set(fiche.profils_autorises or [])
    if adopte:
        for espace in fiche.espaces or []:
            ouverts |= ESPACE_PROFILS.get(espace, set())
    return ouverts


def niveau_permet(fiche: FicheDocument, lecteur: Lecteur, *, adopte: bool, profils: set[str] | None = None, designation=None) -> Decision:
    """Règle du niveau de confidentialité seule (matrice 3.2, complétée ou restreinte par la fiche)."""
    profils = lecteur.profils if profils is None else profils
    if fiche.niveau == Niveau.PUBLIC:
        return OK
    if not lecteur.user_id:
        return Decision(False, RESERVE, "Document réservé : connectez-vous.")
    if lecteur.est_secretariat:
        return OK if fiche.niveau in (Niveau.INTERNE,) or lecteur.mfa else Decision(False, MFA, "Double authentification requise.")
    if designation == EffetNominatif.EXCLU:
        return Decision(False, RESERVE, "Accès non autorisé.")
    exclus = set(fiche.profils_exclus or [])
    effectifs = profils - exclus
    ouverts = _profils_ouverts(fiche, adopte=adopte)
    designe = designation in (EffetNominatif.LECTEUR, EffetNominatif.RELECTEUR)
    if fiche.niveau == Niveau.INTERNE:
        permis = bool(effectifs & OUI_INTERNE) or bool(effectifs & SELON_INTERNE & ouverts) or designe
        return OK if permis else Decision(False, RESERVE, "Accès non autorisé.")
    if fiche.niveau == Niveau.CONFIDENTIEL:
        permis = bool(effectifs & OUI_CONFIDENTIEL) or bool(effectifs & SELON_CONFIDENTIEL & ouverts) or designe
    else:  # strictement confidentiel : personnes désignées (ou profil désigné par le Secrétariat Général)
        permis = designe or bool(effectifs & set(fiche.profils_autorises or []) - {Profil.F4, Profil.VISITEUR, Profil.USAGER})
    if not permis:
        return Decision(False, RESERVE, "Accès non autorisé.")
    if not lecteur.mfa:
        return Decision(False, MFA, "La double authentification est obligatoire pour ce document.")
    return OK


def decide(lecteur: Lecteur, fiche: FicheDocument, version: VersionDocument | None, *, cache: dict | None = None, titulaire=None) -> Decision:
    """Accès au CONTENU de `version` (fichier, texte, titres de chapitre). Règle unique de tout le module."""
    if fiche.niveau == Niveau.STRICT and lecteur.est_f4:
        return Decision(False, F4_INTERDIT, "L'administrateur technique n'a aucun accès au contenu des documents strictement confidentiels.")
    if version is None:
        return Decision(False, RESERVE, "Aucune version consultable.")
    designation = _designation(fiche, lecteur, cache)
    profils = lecteur.profils
    est_titulaire = titulaire if titulaire is not None else bool(lecteur.user_id and fiche.titulaires.filter(id=lecteur.user_id).exists())
    statut = version.statut
    if statut == Statut.BROUILLON:
        if lecteur.est_secretariat or est_titulaire:
            return _mfa_si_requis(fiche, lecteur)
        return Decision(False, RESERVE, "Document réservé." if lecteur.user_id else "Document réservé : connectez-vous.")
    if statut == Statut.PROJET:
        if lecteur.est_secretariat or est_titulaire:
            return _mfa_si_requis(fiche, lecteur)
        if designation == EffetNominatif.RELECTEUR:
            return _mfa_si_requis(fiche, lecteur)
        if Profil.ADMINISTRATEUR in profils:
            return niveau_permet(fiche, lecteur, adopte=False, profils={Profil.ADMINISTRATEUR}, designation=designation)
        return Decision(False, RESERVE, "Document réservé." if lecteur.user_id else "Document réservé : connectez-vous.")
    if statut in (Statut.REMPLACE, Statut.ABROGE):
        if profils & ARCHIVES:
            return _mfa_si_requis(fiche, lecteur)
        return Decision(False, RESERVE, "Version non consultable.")
    return niveau_permet(fiche, lecteur, adopte=True, profils=profils, designation=designation)


def _mfa_si_requis(fiche: FicheDocument, lecteur: Lecteur) -> Decision:
    if fiche.niveau in (Niveau.CONFIDENTIEL, Niveau.STRICT) and not lecteur.mfa:
        return Decision(False, MFA, "La double authentification est obligatoire pour ce document.")
    return OK


def peut_voir_source(lecteur: Lecteur, fiche: FicheDocument) -> bool:
    """Source Word : seuls les titulaires de la fonction propriétaire et le Secrétariat Général (chapitre 5.1)."""
    if not lecteur.user_id or (fiche.niveau == Niveau.STRICT and lecteur.est_f4):
        return False
    if fiche.niveau in (Niveau.CONFIDENTIEL, Niveau.STRICT) and not lecteur.mfa:
        return False
    return lecteur.est_secretariat or fiche.titulaires.filter(id=lecteur.user_id).exists()


def version_en_vigueur(fiche: FicheDocument) -> VersionDocument | None:
    return fiche.versions.filter(statut=Statut.ADOPTE).first()


def version_pour(lecteur: Lecteur, fiche: FicheDocument, *, cache: dict | None = None, titulaire=None) -> VersionDocument | None:
    """Version que voit le lecteur sur la fiche : celle en vigueur, sinon la plus récente qu'il peut lire."""
    vigueur = version_en_vigueur(fiche)
    if vigueur is not None and decide(lecteur, fiche, vigueur, cache=cache, titulaire=titulaire).autorise:
        return vigueur
    for version in fiche.versions.exclude(statut__in=[Statut.ADOPTE]).order_by("-ordre"):
        if version.statut in (Statut.BROUILLON, Statut.PROJET) and decide(lecteur, fiche, version, cache=cache, titulaire=titulaire).autorise:
            return version
    return None


def est_fichier_du_module(document_id) -> bool:
    """Pièce `documents.Document` rattachée à une version : jamais servie par les routes génériques /documents/*."""
    from django.db.models import Q

    return VersionDocument.objects.filter(Q(pdf_id=document_id) | Q(source_id=document_id)).exists()
