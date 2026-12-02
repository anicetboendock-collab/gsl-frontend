"""
Referentiel des universites vu du KYU (section 9) : recherche, fiche nouvelle,
detection des fiches proches (UNI-07), confirmation sur source independante (UNI-03/04).
"""

from difflib import SequenceMatcher

from django.db.models import Q

from core.enums import UniversityStatus
from core.serialization import model_dict
from core.text import normalize_identifier, normalize_text
from guichets.models import University
from kyu.validation import similarity_key

SIMILARITY_RATIO = 0.85
APPLICANT_FIELDS = (
    "id",
    "name",
    "acronym",
    "city",
    "province",
    "commune",
    "status",
    "official_code",
    "founded_year",
    "address",
    "official_email",
    "website",
    "phone",
)


def visible_to(user_id):
    """KYU-UNI-02 : fiches VERIFIED, plus les fiches PENDING proposees par ce demandeur."""
    return University.objects.filter(Q(status=UniversityStatus.VERIFIED) | Q(status=UniversityStatus.PENDING, proposed_by_id=user_id))


def search(user_id, query: str, limit: int = 20) -> list[dict]:
    """KYU-UNI-01 : recherche par nom, sigle ou ville (sans accents ni casse)."""
    qs = visible_to(user_id)
    q = (query or "").strip()
    if q:
        norm = normalize_text(q)
        qs = qs.filter(
            Q(normalized_name__contains=norm) | Q(acronym__iexact=q) | Q(acronym__icontains=q) | Q(city__icontains=q) | Q(name__icontains=q)
        )
    return [model_dict(u, only=APPLICANT_FIELDS) for u in qs.order_by("name")[:limit]]


def similar_fiches(university: University) -> list[dict]:
    """UNI-07 : nom proche (ratio >= 0,85), meme sigle ou meme code officiel, toutes fiches confondues."""
    key = similarity_key(university.name)
    acronym = normalize_identifier(university.acronym)
    code = normalize_identifier(university.official_code)
    found = []
    for other in University.objects.exclude(id=university.id).only("id", "name", "acronym", "official_code", "status", "city"):
        reasons = []
        ratio = SequenceMatcher(None, key, similarity_key(other.name)).ratio()
        if ratio >= SIMILARITY_RATIO:
            reasons.append(f"nom proche ({round(ratio * 100)} %)")
        if acronym and acronym == normalize_identifier(other.acronym):
            reasons.append("même sigle")
        if code and code == normalize_identifier(other.official_code):
            reasons.append("même code officiel")
        if reasons:
            found.append(
                {
                    "id": str(other.id),
                    "name": other.name,
                    "acronym": other.acronym,
                    "city": other.city,
                    "status": other.status,
                    "reasons": reasons,
                }
            )
    return found[:20]
