"""
Regles de composition des jurys et parametres (dossier v3.1, Partie C, section 3).

Composition attendue par type de session (nombre minimal de membres actifs par college) :
- Jury Special : referent scientifique, entreprise partenaire (voix deliberative), investisseur,
  regulateur concerne et representant du Programme, un au moins de chaque ;
- selection des candidatures : referent scientifique, entreprise partenaire et Programme ;
- Bootcamp industriel NMVF : referent scientifique (formateur expert), entreprise partenaire et Programme.
Dans tous les cas : au moins trois membres votants et l'entreprise partenaire avec voix deliberative.
Les minimums sont reglables (`JURY_COMPOSITION`) en attendant leur validation par la direction.
"""

import datetime
import hashlib

from django.conf import settings

from juries.models import College, DecisionOutcome, SessionKind

C = College
K = SessionKind

DEFAULT_COMPOSITION = {
    K.JURY_SPECIAL: {C.REFERENT_SCIENTIFIQUE: 1, C.ENTREPRISE_PARTENAIRE: 1, C.INVESTISSEUR: 1, C.REGULATEUR: 1, C.PROGRAMME: 1},
    K.SELECTION_CANDIDATURES: {C.REFERENT_SCIENTIFIQUE: 1, C.ENTREPRISE_PARTENAIRE: 1, C.PROGRAMME: 1},
    K.BOOTCAMP_NMVF: {C.REFERENT_SCIENTIFIQUE: 1, C.ENTREPRISE_PARTENAIRE: 1, C.PROGRAMME: 1},
}
MIN_VOTING_MEMBERS = 3

# Voix deliberative par defaut a l'ajout d'un membre ; l'entreprise partenaire vote toujours.
DEFAULT_VOTE = {
    C.REFERENT_SCIENTIFIQUE: True,
    C.ENTREPRISE_PARTENAIRE: True,
    C.INVESTISSEUR: True,
    C.REGULATEUR: False,
    C.PROGRAMME: True,
}
ALWAYS_VOTING = (C.ENTREPRISE_PARTENAIRE,)

OUTCOMES = {
    K.JURY_SPECIAL: (DecisionOutcome.CREATION_ENTREPRISE, DecisionOutcome.EMBAUCHE, DecisionOutcome.BOOTCAMP),
    K.SELECTION_CANDIDATURES: (DecisionOutcome.RETENU, DecisionOutcome.LISTE_ATTENTE, DecisionOutcome.NON_RETENU),
    K.BOOTCAMP_NMVF: (DecisionOutcome.ADMIS, DecisionOutcome.AJOURNE),
}

DEFAULT_CRITERIA = {
    K.JURY_SPECIAL: [
        {"code": "qualite_scientifique", "label": "Qualité scientifique et technique", "max": 20},
        {"code": "reponse_verrou", "label": "Réponse au verrou de l'entreprise", "max": 20},
        {"code": "viabilite", "label": "Viabilité économique et potentiel de marché", "max": 20},
        {"code": "contenu_local", "label": "Contribution au contenu local", "max": 20},
        {"code": "soutenance", "label": "Qualité de la soutenance", "max": 20},
    ],
    K.SELECTION_CANDIDATURES: [
        {"code": "pertinence", "label": "Pertinence au regard du guichet", "max": 20},
        {"code": "qualite_dossier", "label": "Qualité du dossier", "max": 20},
        {"code": "motivation", "label": "Motivation et parcours", "max": 20},
        {"code": "faisabilite", "label": "Faisabilité", "max": 20},
    ],
    K.BOOTCAMP_NMVF: [
        {"code": "competences_techniques", "label": "Compétences techniques acquises", "max": 20},
        {"code": "projet_final", "label": "Projet final", "max": 20},
        {"code": "assiduite", "label": "Assiduité et engagement", "max": 20},
        {"code": "employabilite", "label": "Employabilité", "max": 20},
    ],
}

CONFIDENTIALITY_VERSION = "2026.1"
CONFIDENTIALITY_TEXT = (
    "Je m'engage à garder strictement confidentiels les dossiers, les délibérations et les notes de la session, "
    "à ne pas les copier ni les communiquer à des tiers, à ne les utiliser que pour l'évaluation qui m'est confiée "
    "et à signaler sans délai tout conflit d'intérêts, conformément à la Charte de confidentialité et à la "
    "Politique de confidentialité du Programme Génération Contenu Local."
)
CONFIDENTIALITY_HASH = hashlib.sha256(f"{CONFIDENTIALITY_VERSION}\n{CONFIDENTIALITY_TEXT}".encode()).hexdigest()

MIN_REASON = 5


def composition_requirements(kind: str) -> dict[str, int]:
    custom = getattr(settings, "JURY_COMPOSITION", None) or {}
    return dict(custom.get(kind) or DEFAULT_COMPOSITION[SessionKind(kind)])


def min_voting_members() -> int:
    return int(getattr(settings, "JURY_MIN_VOTING_MEMBERS", MIN_VOTING_MEMBERS))


def check_composition(kind: str, members) -> dict:
    """
    Verification de la composition d'une session a partir de ses membres actifs : manques par college,
    nombre de votants, entreprise partenaire sans voix deliberative. `complete` vaut faux tant qu'un
    manque subsiste.
    """
    active = [m for m in members if m.withdrawn_at is None]
    counts = {code: 0 for code in College.values}
    for member in active:
        counts[member.college] += 1
    required = composition_requirements(kind)
    missing = []
    for college, minimum in required.items():
        if counts.get(college, 0) < minimum:
            missing.append({"college": college, "label": College(college).label, "required": minimum, "present": counts.get(college, 0)})
    voting = sum(1 for m in active if m.has_vote)
    issues = [f"{m['label']} : {m['present']} sur {m['required']} requis" for m in missing]
    if voting < min_voting_members():
        issues.append(f"Membres votants : {voting} sur {min_voting_members()} requis")
    non_voting_company = [m for m in active if m.college in ALWAYS_VOTING and not m.has_vote]
    if non_voting_company:
        issues.append("L'entreprise partenaire doit disposer d'une voix délibérative")
    return {
        "complete": not issues,
        "colleges": [
            {"college": code, "label": College(code).label, "required": required.get(code, 0), "present": counts.get(code, 0)}
            for code in College.values
        ],
        "voting_members": voting,
        "min_voting_members": min_voting_members(),
        "missing": missing,
        "issues": issues,
    }


def quorum(eligible_voters: int) -> int:
    """Evaluations requises pour deliberer sur un dossier : la moitie (arrondie au superieur) des votants habilites."""
    return max(1, -(-eligible_voters // 2)) if eligible_voters else 0


def reminder_ack_hours() -> int:
    return int(getattr(settings, "JURY_ACK_REMINDER_HOURS", 48))


def reminder_coi_days() -> int:
    return int(getattr(settings, "JURY_COI_REMINDER_DAYS", 3))


def certification_delay_days() -> int:
    return int(getattr(settings, "JURY_CERTIFICATION_DAYS", 30))


def default_certification_due(day: datetime.date) -> datetime.date:
    return day + datetime.timedelta(days=certification_delay_days())


def certification_firm() -> str:
    return getattr(settings, "JURY_CERTIFICATION_FIRM", "") or "Cabinet indépendant à désigner"
