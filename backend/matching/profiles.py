"""
Profils de matching : ce que l'on sait d'un candidat, d'un professeur et d'une problematique, lu dans les
donnees existantes (aucune saisie supplementaire hors des fiches d'enregistrement).

Candidat (etudiant ou chercheur) :
- domaines : fiche FE-GCL-ETUDIANT-2026 (« Domaine de compétence principal », « Autres domaines de compétence »),
  puis, a defaut, deduits du profil (filiere, competences, domaines de recherche) ;
- universite : profil etudiant, dossier KYU valide ou fiche ; filiere ; niveau (Licence, Master, Doctorat) ;
- professeur referent actuel, encadreurs ayant decline, guichets et problematiques de ses candidatures.
Professeur :
- domaines : fiche FE-GCL-ENCADREUR-2026 (« Domaine principal », « Autres domaines d'expertise », sous-specialite),
  puis domaines d'expertise et titre du profil ;
- universite, experience d'encadrement par niveau, capacite declaree (binomes simultanes) et charge actuelle
  (candidats encadres dont le lien est actif, messagerie.links).
Problematique : domaines du guichet sectoriel (matching.domains.GUICHET_DOMAINS) et mots du verrou.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from core.text import normalize_text
from matching import domains as dom

DEFAULT_CAPACITY = 5
UNIVERSITY_KEYS = {
    "UNIKIN": ("UNIKIN", "UNIVERSITE DE KINSHASA"),
    "UNILU": ("UNILU", "UNIVERSITE DE LUBUMBASHI"),
    "UPC": ("UPC", "UNIVERSITE PROTESTANTE AU CONGO"),
    "UNIGA": ("UNIGA", "UNIVERSITE DE GOMA"),
    "UNIKIS": ("UNIKIS", "UNIVERSITE DE KISANGANI"),
}
_STOPWORDS = {
    "AVEC", "DANS", "POUR", "DES", "LES", "UNE", "SUR", "PAR", "AUX", "ENTRE", "SANS", "SOUS", "VERS", "CHEZ", "LEUR", "LEURS",
    "CETTE", "CELA", "PLUS", "MOINS", "TRES", "AINSI", "DONT", "ETRE", "AVOIR", "FAIRE", "LOCAL", "LOCALE", "LOCALES",
    "LOCAUX", "PROJET", "MEMOIRE", "ETUDE", "ETUDES", "FACULTE", "UNIVERSITE", "GENIE", "SCIENCES", "SCIENCE", "MASTER",
    "LICENCE", "DOCTORAT", "NIVEAU",
}  # fmt: skip
_WORD = re.compile(r"[A-Z0-9][A-Z0-9'-]{3,}")


def tokens(*texts) -> set[str]:
    """Mots significatifs (4 lettres et plus, sans accents ni mots vides) de textes ou de listes de textes."""
    words: set[str] = set()
    for text in texts:
        if not text:
            continue
        if isinstance(text, (list, tuple, set)):
            words |= tokens(*text)
            continue
        for word in _WORD.findall(normalize_text(str(text))):
            word = word.strip("'-")
            if len(word) >= 4 and word not in _STOPWORDS:
                # Racine grossiere : « hydrometallurgie » et « hydrometallurgique » se rejoignent.
                words.add(word[:8])
    return words


def university_key(*texts) -> str:
    for text in texts:
        value = normalize_text(text)
        if not value:
            continue
        for key, variants in UNIVERSITY_KEYS.items():
            if any(re.search(rf"(?<![A-Z]){re.escape(v)}(?![A-Z])", value) for v in variants):
                return key
        return value
    return ""


@dataclass
class DomainSet:
    principal: str | None = None
    others: list[str] = field(default_factory=list)
    # Origine : « fiche » (declare) ou « profil » (deduit) ; affichee dans les raisons.
    source: str = ""

    def all(self) -> list[str]:
        return ([self.principal] if self.principal else []) + [d for d in self.others if d != self.principal]

    def as_dict(self) -> dict:
        return {
            "principal": self.principal,
            "principal_label": dom.label(self.principal),
            "others": [d for d in self.others if d != self.principal],
            "others_labels": [dom.label(d) for d in self.others if d != self.principal],
            "source": self.source,
        }


def _unique(values) -> list[str]:
    seen: list[str] = []
    for v in values:
        if v and v in dom.BY_CODE and v not in seen:
            seen.append(v)
    return seen


def domains_from_answers(answers: dict, *extra_texts) -> DomainSet:
    """Domaines declares dans une fiche : principal (ou « Autre : precision ») et domaines complementaires."""
    answers = answers if isinstance(answers, dict) else {}
    principal = answers.get("domaine")
    inferred_principal: list[str] = []
    if principal == dom.OTHER or principal not in dom.BY_CODE:
        inferred_principal = dom.infer(answers.get("domaine_precision"))
        principal = inferred_principal[0] if inferred_principal else None
    secondary = answers.get("domaines_secondaires") or []
    secondary = secondary if isinstance(secondary, list) else []
    others = _unique([*inferred_principal[1:], *secondary, *dom.infer(*extra_texts)])
    if principal is None and others:
        principal, others = others[0], others[1:]
    return DomainSet(principal=principal, others=[d for d in others if d != principal], source="fiche" if answers.get("domaine") else "")


def domains_from_texts(*texts) -> DomainSet:
    """Domaines deduits d'un profil (libelles recopies ou textes libres)."""
    codes: list[str] = []
    for text in texts:
        if isinstance(text, (list, tuple)):
            for item in text:
                code = dom.from_label(str(item))
                codes += [code] if code else dom.infer(str(item))
        elif text:
            code = dom.from_label(str(text))
            codes += [code] if code else dom.infer(str(text))
    codes = _unique(codes)
    return DomainSet(principal=codes[0] if codes else None, others=codes[1:], source="profil" if codes else "")


def merge(primary: DomainSet, fallback: DomainSet) -> DomainSet:
    if not primary.principal:
        return fallback
    others = _unique([*primary.others, *fallback.all()])
    return DomainSet(principal=primary.principal, others=[d for d in others if d != primary.principal], source=primary.source)


# --- Candidat ---------------------------------------------------------------------------------------------------


@dataclass
class CandidateProfile:
    user_id: str
    full_name: str
    role: str
    domains: DomainSet
    university: str = ""
    university_label: str = ""
    filiere: str = ""
    level: str = ""
    words: set[str] = field(default_factory=set)
    referent_ids: set[str] = field(default_factory=set)
    declined_by: set[str] = field(default_factory=set)
    applied_problem_ids: set[str] = field(default_factory=set)
    applied_guichet_ids: set[str] = field(default_factory=set)
    fiche_href: str = ""

    def missing(self) -> list[str]:
        out = []
        if not self.domains.principal:
            out.append("Renseignez votre domaine de compétence principal dans votre fiche d'enregistrement.")
        if not self.university:
            out.append("Indiquez votre université dans votre profil ou votre fiche d'enregistrement.")
        return out

    def as_dict(self) -> dict:
        return {
            "domains": self.domains.as_dict(),
            "university": self.university_label,
            "filiere": self.filiere,
            "level": self.level,
            "missing": self.missing(),
            "fiche_href": self.fiche_href,
        }


def _latest_answers(user_id, kind: str) -> dict:
    from registration.models import RegistrationFiche

    fiche = RegistrationFiche.objects.filter(user_id=user_id, kind=kind).order_by("-created_at").only("answers").first()
    return fiche.answers if fiche and isinstance(fiche.answers, dict) else {}


def _fiche_university(answers: dict) -> tuple[str, str]:
    code = answers.get("universite")
    if not code or code == "SANS_OBJET":
        return "", ""
    if code == dom.OTHER:
        text = answers.get("universite_precision") or ""
        return university_key(text), text
    return university_key(code), code


def candidate_profile(user) -> CandidateProfile:
    from accounts.models import ResearcherProfile, StudentProfile, UserRoleAssignment
    from applications.models import Application, ApplicationEndorsement, EndorsementStatus
    from core.enums import ApplicationStatus
    from messagerie.links import active_links

    roles = set(UserRoleAssignment.objects.filter(user_id=user.id).values_list("role", flat=True))
    role = "RESEARCHER" if "RESEARCHER" in roles and "STUDENT" not in roles else "STUDENT"
    answers = _latest_answers(user.id, "ETUDIANT")
    university, university_label = "", ""
    filiere = str(answers.get("filiere") or "")
    level = answers.get("statut_academique") if answers.get("statut_academique") in ("LICENCE", "MASTER", "DOCTORAT") else ""
    profile_texts: list = []
    if role == "STUDENT":
        profile = StudentProfile.objects.select_related("university").filter(user_id=user.id).first()
        if profile is not None:
            if profile.university is not None:
                university = university_key(profile.university.acronym, profile.university.name)
                university_label = profile.university.name
            filiere = filiere or profile.program or profile.faculty or ""
            level = level or (profile.level or "")
            profile_texts = [profile.skills or [], profile.program, profile.faculty]
        if not university:
            from registration.linked import validated_kyu

            kyu = validated_kyu(user.id)
            if kyu is not None and kyu.university is not None:
                university = university_key(kyu.university.acronym, kyu.university.name)
                university_label = kyu.university.name
    else:
        profile = ResearcherProfile.objects.filter(user_id=user.id).first()
        if profile is not None:
            university = university_key(profile.institution)
            university_label = profile.institution or ""
            profile_texts = [profile.research_domains or [], profile.bio]
        level = level or "DOCTORAT"
    if not university:
        university, university_label = _fiche_university(answers)
    declared = domains_from_answers(answers)
    domains = merge(declared, domains_from_texts(*profile_texts, filiere))
    applications = Application.objects.filter(user_id=user.id).exclude(status=ApplicationStatus.REJECTED)
    declined = ApplicationEndorsement.objects.filter(
        application__user_id=user.id, kind="SUPERVISOR", status=EndorsementStatus.DECLINED, user__isnull=False
    ).values_list("user_id", flat=True)
    return CandidateProfile(
        user_id=str(user.id),
        full_name=user.full_name,
        role=role,
        domains=domains,
        university=university,
        university_label=university_label,
        filiere=filiere,
        level=level,
        words=tokens(filiere, answers.get("sujet"), answers.get("memoire_master"), *profile_texts),
        referent_ids={professor for (_, professor) in active_links(candidate_id=user.id)},
        declined_by={str(p) for p in declined},
        applied_problem_ids={str(p) for p in applications.exclude(problem__isnull=True).values_list("problem_id", flat=True)},
        applied_guichet_ids={str(g) for g in applications.values_list("guichet_id", flat=True)},
        fiche_href=("/chercheur" if role == "RESEARCHER" else "/etudiant") + "/fiche-enregistrement",
    )


# --- Professeur -------------------------------------------------------------------------------------------------


@dataclass
class ProfessorProfile:
    user_id: str
    full_name: str
    title: str
    organization: str
    domains: DomainSet
    university: str = ""
    capacity: int = DEFAULT_CAPACITY
    capacity_declared: bool = False
    load: int = 0
    levels: set[str] = field(default_factory=set)
    words: set[str] = field(default_factory=set)

    def summary(self) -> dict:
        return {
            "id": self.user_id,
            "full_name": self.full_name,
            "title": self.title,
            "organization": self.organization,
            "domains": [dom.label(d) for d in self.domains.all()],
            "capacity": self.capacity,
            "capacity_declared": self.capacity_declared,
            "current_load": self.load,
        }


def _levels(answers: dict) -> set[str]:
    table = answers.get("encadrements_realises")
    out: set[str] = set()
    if isinstance(table, dict):
        for key, level in (("licence", "LICENCE"), ("master", "MASTER"), ("doctorat", "DOCTORAT")):
            try:
                if int(float(table.get(key) or 0)) > 0:
                    out.add(level)
            except (TypeError, ValueError):
                continue
    return out


def professor_profiles(user_ids=None) -> list[ProfessorProfile]:
    """Professeurs actifs (role PROFESSOR), avec leur charge actuelle d'encadrement."""
    from accounts.models import MentorProfile, User
    from messagerie.links import active_links
    from registration.models import RegistrationFiche

    users = User.objects.filter(status="ACTIVE", roles__role="PROFESSOR").distinct()
    if user_ids is not None:
        users = users.filter(id__in=list(user_ids))
    users = list(users)
    ids = [u.id for u in users]
    mentors = {m.user_id: m for m in MentorProfile.objects.filter(user_id__in=ids)}
    fiches: dict = {}
    for fiche in RegistrationFiche.objects.filter(user_id__in=ids, kind="ENCADREUR").order_by("created_at").only("user_id", "answers"):
        fiches[fiche.user_id] = fiche.answers if isinstance(fiche.answers, dict) else {}
    loads: dict[str, set[str]] = {}
    for candidate, professor in active_links():
        loads.setdefault(professor, set()).add(candidate)
    out = []
    for user in users:
        mentor = mentors.get(user.id)
        answers = fiches.get(user.id, {})
        expertise = (mentor.expertise_areas or []) if mentor else []
        texts = [expertise, mentor.title if mentor else "", mentor.department if mentor else ""]
        declared = domains_from_answers(answers, answers.get("sous_specialite"))
        domains = merge(declared, domains_from_texts(*texts))
        capacity_raw = answers.get("capacite_binomes")
        try:
            capacity = int(float(capacity_raw)) if capacity_raw not in (None, "") else 0
        except (TypeError, ValueError):
            capacity = 0
        university, _ = _fiche_university(answers)
        out.append(
            ProfessorProfile(
                user_id=str(user.id),
                full_name=user.full_name,
                title=(mentor.title if mentor else "") or "",
                organization=(mentor.organization if mentor else "") or "",
                domains=domains,
                university=university or university_key(mentor.organization if mentor else ""),
                capacity=capacity if capacity > 0 else DEFAULT_CAPACITY,
                capacity_declared=capacity > 0,
                load=len(loads.get(str(user.id), set())),
                levels=_levels(answers),
                words=tokens(answers.get("sous_specialite"), *texts),
            )
        )
    return out


# --- Problematique ----------------------------------------------------------------------------------------------


@dataclass
class ProblemProfile:
    id: str
    title: str
    guichet_id: str
    guichet_code: str
    guichet_name: str
    guichet_domains: list[str]
    text_domains: list[str]
    words: set[str]
    deadline: object
    summary: dict

    def domains(self) -> set[str]:
        return set(self.guichet_domains) | set(self.text_domains)


def problem_profiles() -> list[ProblemProfile]:
    from problems import anonymity
    from problems.services import published_problems_queryset

    out = []
    for problem in published_problems_queryset().select_related("guichet", "company"):
        guichet = problem.guichet
        skills = problem.required_skills if isinstance(problem.required_skills, list) else []
        out.append(
            ProblemProfile(
                id=str(problem.id),
                title=problem.title,
                guichet_id=str(guichet.id),
                guichet_code=guichet.code,
                guichet_name=guichet.name,
                guichet_domains=dom.for_guichet(guichet.code, guichet.name, guichet.sector),
                text_domains=dom.infer(problem.title, " ".join(map(str, skills))),
                words=tokens(problem.title, skills),
                deadline=problem.deadline,
                summary={
                    **anonymity.problem_summary(problem),
                    "guichet": {"id": str(guichet.id), "code": guichet.code, "name": guichet.name},
                    "deadline": problem.deadline,
                    "required_skills": [str(s) for s in skills][:8],
                },
            )
        )
    return out
