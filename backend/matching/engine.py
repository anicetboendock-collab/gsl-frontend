"""
Moteur de matching explicable (plan d'integration du 6 novembre 2026, §2.2 point 4 et critere de validation 3 :
« le matching tient compte du profil, du domaine, du professeur référent, de la problématique et du guichet »).

Chaque suggestion porte un score sur 100 et la liste de ses raisons, chacune avec ses points : l'utilisateur voit
POURQUOI elle lui est proposee. Le matching SUGGERE seulement : rien n'est attribue automatiquement, la demande
d'encadrement et la candidature restent decidees par les circuits existants (applications.endorsements).

Poids (sur 100) :

Candidat -> professeur referent
- Domaine (40) : domaine principal commun 40 ; autre domaine commun 30 ; domaine proche 15.
- Problematique et guichet (15) : un domaine du professeur couvre un guichet ou une problematique des
  candidatures du candidat.
- Universite (15) : meme universite.
- Filiere (10) : mots communs entre la filiere ou le sujet du candidat et la specialite du professeur (5 par mot).
- Niveau (5) : le professeur declare avoir deja encadre des travaux de ce niveau (Licence, Master, Doctorat).
- Disponibilite (15) : 15 x places libres / capacite declaree (5 par defaut) ; capacite atteinte : 0.

Candidat -> problematique
- Domaine (40) : memes regles, sur les domaines du guichet et du verrou.
- Professeur referent (15) : le domaine du verrou est aussi celui du professeur referent du candidat.
- Guichet (15) : guichet d'une candidature du candidat.
- Competences (20) : mots communs entre profil et verrou (titre, competences recherchees), 7 par mot.
- Echeance (10) : pas d'echeance ou plus de 30 jours 10 ; 7 a 30 jours 5 ; moins de 7 jours 0.

Candidat -> guichet
- Domaine (60) : principal couvert 60, sinon autre domaine 45, sinon domaine proche 20.
- Candidature en cours dans ce guichet (20).
- Problematiques publiees du guichet dans ses domaines (20) : 10 par problematique, 20 au plus.

Professeur -> etudiant ou chercheur en recherche d'encadreur
- Domaine (50) : 50 / 35 / 20 ; Universite (20) ; Problematique ou guichet vise (20) ; Niveau (10).

Professeur -> problematique
- Domaine (60) : 60 / 45 / 25 ; Specialite (25) : 8 par mot commun ; Echeance (15) : 15 / 8 / 0.

Seuil : une suggestion n'est retenue que pour une raison de fond (domaine commun ou proche, meme universite,
guichet ou problematique vises, professeur referent, competences communes) : la disponibilite, le niveau ou
l'echeance seuls ne suffisent pas. A score egal, l'ordre alphabetique departage.
"""

from __future__ import annotations

import datetime
from dataclasses import dataclass, field

from django.utils import timezone

from matching import domains as dom
from matching.profiles import CandidateProfile, DomainSet, ProblemProfile, ProfessorProfile

# Raisons qui suffisent a retenir une suggestion (la disponibilite, le niveau ou l'echeance seuls ne suffisent pas).
ELIGIBLE = frozenset({"DOMAIN", "UNIVERSITY", "PROBLEM_GUICHET", "REFERENT", "GUICHET", "APPLIED", "SKILLS", "SPECIALITY"})
LEVEL_LABELS = {"LICENCE": "Licence", "MASTER": "Master", "DOCTORAT": "Doctorat"}


@dataclass
class Scored:
    score: int = 0
    reasons: list[dict] = field(default_factory=list)
    has_domain: bool = False

    def add(self, code: str, label: str, points: int) -> None:
        if points <= 0:
            return
        self.score += points
        self.reasons.append({"code": code, "label": label, "points": points})

    def eligible(self) -> bool:
        """Suggestion retenue : au moins une raison de fond (pas seulement la disponibilite ou l'echeance)."""
        return self.has_domain or any(r["code"] in ELIGIBLE and r["points"] > 0 for r in self.reasons)

    def note(self, code: str, label: str) -> None:
        """Raison sans points (information : capacite atteinte...)."""
        self.reasons.append({"code": code, "label": label, "points": 0})


def domain_points(mine: DomainSet, theirs: set[str] | DomainSet, weights: tuple[int, int, int]) -> tuple[int, str]:
    """Points et libelle de la meilleure correspondance de domaine (principal, autre, proche)."""
    full, secondary, related = weights
    target = set(theirs.all()) if isinstance(theirs, DomainSet) else set(theirs)
    their_principal = theirs.principal if isinstance(theirs, DomainSet) else None
    if not target or not mine.all():
        return 0, ""
    if mine.principal and mine.principal in target:
        return full, f"Domaine commun : {dom.label(mine.principal)}"
    if their_principal and their_principal in mine.all():
        return full, f"Domaine commun : {dom.label(their_principal)}"
    common = [d for d in mine.all() if d in target]
    if common:
        return secondary, "Domaine commun : " + ", ".join(dom.label(d) for d in common[:3])
    for d in mine.all():
        near = sorted(dom.RELATED.get(d, frozenset()) & target)
        if near:
            return related, f"Domaine proche : {dom.label(d)} et {dom.label(near[0])}"
    return 0, ""


def _deadline_points(deadline, weights: tuple[int, int]) -> tuple[int, str]:
    far, near = weights
    if deadline is None:
        return far, "Pas d'échéance imposée"
    if isinstance(deadline, datetime.datetime):
        days = (deadline - timezone.now()).days
    else:
        days = (deadline - timezone.localdate()).days
    if days > 30:
        return far, "Échéance dans plus d'un mois"
    if days >= 7:
        return near, f"Échéance dans {days} jours"
    return 0, ""


def _overlap_label(words: set[str], prefix: str) -> str:
    sample = ", ".join(sorted(w.lower() for w in words)[:3])
    return f"{prefix} : {sample}"


# --- Candidat ---------------------------------------------------------------------------------------------------


def score_professor(candidate: CandidateProfile, professor: ProfessorProfile, *, target_domains: set[str]) -> Scored:
    s = Scored()
    points, label = domain_points(candidate.domains, professor.domains, (40, 30, 15))
    s.add("DOMAIN", label, points)
    s.has_domain = points > 0
    common_target = sorted(set(professor.domains.all()) & target_domains)
    if common_target:
        s.add("PROBLEM_GUICHET", f"Couvre le domaine de vos candidatures : {dom.label(common_target[0])}", 15)
    if candidate.university and candidate.university == professor.university:
        s.add("UNIVERSITY", "Même université", 15)
    shared = candidate.words & professor.words
    if shared:
        s.add("FILIERE", _overlap_label(shared, "Filière ou spécialité proche"), min(10, 5 * len(shared)))
    if candidate.level and candidate.level in professor.levels:
        s.add("LEVEL", f"A déjà encadré des travaux de {LEVEL_LABELS.get(candidate.level, candidate.level)}", 5)
    free = max(0, professor.capacity - professor.load)
    if free == 0:
        s.note("CAPACITY_FULL", "Capacité d'encadrement déclarée atteinte")
    else:
        s.add(
            "AVAILABILITY",
            f"Disponible : {free} place{'s' if free > 1 else ''} sur {professor.capacity}"
            + ("" if professor.capacity_declared else " (capacité par défaut)"),
            round(15 * free / professor.capacity),
        )
    return s


def score_problem(candidate: CandidateProfile, problem: ProblemProfile, *, referent_domains: set[str]) -> Scored:
    s = Scored()
    points, label = domain_points(candidate.domains, problem.domains(), (40, 30, 15))
    s.add("DOMAIN", label, points)
    s.has_domain = points > 0
    common = sorted(problem.domains() & referent_domains)
    if common:
        s.add("REFERENT", f"Dans le domaine de votre professeur référent : {dom.label(common[0])}", 15)
    if problem.guichet_id in candidate.applied_guichet_ids:
        s.add("GUICHET", f"Guichet de vos candidatures : {problem.guichet_code}", 15)
    shared = candidate.words & problem.words
    if shared:
        s.add("SKILLS", _overlap_label(shared, "Compétences ou sujet communs"), min(20, 7 * len(shared)))
    points, label = _deadline_points(problem.deadline, (10, 5))
    s.add("DEADLINE", label, points)
    return s


def score_guichet(candidate: CandidateProfile, guichet, guichet_domains: list[str], problems_in_domain: int) -> Scored:
    s = Scored()
    points, label = domain_points(candidate.domains, set(guichet_domains), (60, 45, 20))
    s.add("DOMAIN", label, points)
    s.has_domain = points > 0
    if str(guichet.id) in candidate.applied_guichet_ids:
        s.add("APPLIED", "Vous y avez déjà une candidature", 20)
    if problems_in_domain:
        plural = "s" if problems_in_domain > 1 else ""
        s.add("PROBLEMS", f"{problems_in_domain} problématique{plural} publiée{plural} dans vos domaines", min(20, 10 * problems_in_domain))
    return s


# --- Professeur -------------------------------------------------------------------------------------------------


def score_student_for_professor(professor: ProfessorProfile, candidate: CandidateProfile, *, target_domains: set[str]) -> Scored:
    s = Scored()
    points, label = domain_points(professor.domains, candidate.domains, (50, 35, 20))
    s.add("DOMAIN", label, points)
    s.has_domain = points > 0
    if candidate.university and candidate.university == professor.university:
        s.add("UNIVERSITY", "Même université", 20)
    common = sorted(set(professor.domains.all()) & target_domains)
    if common:
        s.add("PROBLEM_GUICHET", f"Vise une problématique ou un guichet de votre domaine : {dom.label(common[0])}", 20)
    if candidate.level and candidate.level in professor.levels:
        s.add("LEVEL", f"Niveau que vous avez déjà encadré : {LEVEL_LABELS.get(candidate.level, candidate.level)}", 10)
    return s


def score_problem_for_professor(professor: ProfessorProfile, problem: ProblemProfile) -> Scored:
    s = Scored()
    points, label = domain_points(professor.domains, problem.domains(), (60, 45, 25))
    s.add("DOMAIN", label, points)
    s.has_domain = points > 0
    shared = professor.words & problem.words
    if shared:
        s.add("SPECIALITY", _overlap_label(shared, "Spécialité proche"), min(25, 8 * len(shared)))
    points, label = _deadline_points(problem.deadline, (15, 8))
    s.add("DEADLINE", label, points)
    return s


# --- Module Sujets (livrable du 7 novembre 2026, Lot 2a) ----------------------------------------------------------
# Le matching CLASSE seulement l'ensemble deja filtre par `sujets.routing` (visibilite deterministe) : il n'ajoute ni
# ne retire aucun sujet. Poids (sur 100) :
# - Domaine (50) : domaine principal du profil parmi ceux du sujet 50 ; autre domaine commun 35 ; domaine proche 15.
# - Disciplines (25) : mots communs entre le profil (filiere, specialite, axes) et les disciplines du cahier, 8 par mot.
# - Etat (15) : sujet financé et ouvert 15 ; en validation ou validé 8.
# - Province (10) : sujet ouvert à toutes les provinces 10 (un sujet provincial reste visible, sans ces points).
SUJET_OPEN_PHASES = frozenset({"FINANCE_OUVERT"})
SUJET_PENDING_PHASES = frozenset({"PUBLIE", "EN_VALIDATION", "VALIDE"})


def score_sujet(domains: DomainSet, sujet, *, words: set[str] | None = None) -> Scored:
    """Score explicable d'un sujet (objet portant `domaines`, `disciplines`, `phase`, `province`) pour un profil."""
    from matching.profiles import tokens

    s = Scored()
    points, label = domain_points(domains, set(sujet.domaines or []), (50, 35, 15))
    s.add("DOMAIN", label, points)
    s.has_domain = points > 0
    shared = (words or set()) & tokens(list(sujet.disciplines or []))
    if shared:
        s.add("SKILLS", _overlap_label(shared, "Disciplines communes"), min(25, 8 * len(shared)))
    if sujet.phase in SUJET_OPEN_PHASES:
        s.add("OPEN", "Financé et ouvert aux candidatures", 15)
    elif sujet.phase in SUJET_PENDING_PHASES:
        s.add("PENDING", "En attente de validation : suivez-le pour être prévenu", 8)
    if not sujet.province:
        s.add("PROVINCE", "Ouvert dans toutes les provinces", 10)
    return s


def rank_sujets(domains: DomainSet, sujets, *, words: set[str] | None = None) -> list[tuple[object, Scored]]:
    """Tri par score decroissant puis par code : meme liste en entree et en sortie (aucun sujet ajoute ni retire)."""
    scored = [(sujet, score_sujet(domains, sujet, words=words)) for sujet in sujets]
    return sorted(scored, key=lambda pair: (-pair[1].score, pair[0].code))
