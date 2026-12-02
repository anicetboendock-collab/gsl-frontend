"""
Champs des fiches portes par des colonnes existantes (jamais recopies dans `answers`).

Sources (`Field.source`) :
- `user.*` : compte (nom, telephone ; e-mail en lecture seule) ;
- `kyu.*` : dossier KYU VALIDE de l'etudiant, en lecture seule (identite et parcours deja
  verifies) ; sans dossier valide (compte anterieur au KYU, chercheur), la valeur est saisie
  dans la fiche (`kyu.phone` revient alors au telephone du compte) ;
- `mentor.*` : profil d'encadreur (`accounts.MentorProfile`) ;
- `center.*` : laboratoire ou centre (`research.ResearchCenter`) dont le compte est membre ;
  son nom n'est modifiable qu'avant la verification du centre ;
- `company.*` : profil d'entreprise (`accounts.CompanyProfile`) ; pour une institution, statut
  « Entreprise publique » coche d'office tant qu'aucun statut n'est enregistre ;
- `fiche.candidate_status` : statut du candidat, deduit du role du compte.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from accounts.models import CompanyOwnership, CompanyProfile, MentorProfile, User
from core.errors import ValidationError
from registration.definitions.base import FicheDefinition

PARTNER_UNIVERSITIES = ("UNIKIN", "UPC", "UNILU", "UNIGA")
SEX = {"F": "FEMME", "M": "HOMME"}

USER_FIELDS = {"user.full_name": "full_name", "user.phone": "phone"}
MENTOR_FIELDS = {"mentor.title": "title", "mentor.department": "department"}
CENTER_FIELDS = {
    "center.name": "name",
    "center.contact_email": "contact_email",
    "center.address": "address",
    "center.founded_year": "founded_year",
}
COMPANY_FIELDS = {
    "company.name": "name",
    "company.legal_form": "legal_form",
    "company.rccm": "rccm",
    "company.nif": "nif",
    "company.ownership": "ownership",
    "company.address": "address",
}


@dataclass
class Linked:
    """Valeurs liees d'une fiche : `values` (par nom de champ), champs en lecture seule, origine affichable."""

    values: dict = field(default_factory=dict)
    readonly: set = field(default_factory=set)
    origins: dict = field(default_factory=dict)
    # Nom de champ -> source effective (ecriture dans la colonne).
    writable: dict = field(default_factory=dict)
    kyu_reference: str | None = None


def validated_kyu(user_id):
    """Dossier KYU valide en vigueur de l'etudiant, ou None."""
    try:
        from kyu.models import KyuDossier
    except ImportError:  # module KYU absent
        return None
    return (
        KyuDossier.objects.select_related("university", "city", "commune")
        .filter(user_id=user_id, status="VALIDATED", superseded_at__isnull=True)
        .order_by("-decided_at")
        .first()
    )


def _kyu_values(dossier) -> dict:
    from kyu import params
    from kyu.validation import nationality_label

    university = dossier.university
    values: dict = {
        "kyu.birth_date": dossier.birth_date.isoformat() if dossier.birth_date else None,
        "kyu.sex": SEX.get(dossier.sex),
        "kyu.nationality": nationality_label(dossier.nationality) if dossier.nationality else None,
        "kyu.student_number": dossier.student_number or dossier.id_number or None,
        "kyu.phone": dossier.phone or None,
        "kyu.address": ", ".join(
            p for p in (dossier.city.name if dossier.city else "", dossier.commune.name if dossier.commune else dossier.commune_text) if p
        )
        or None,
        "kyu.faculty": " / ".join(p for p in (dossier.faculty, dossier.department) if p) or None,
        "kyu.level": (params.terminal_level(dossier.level) or {}).get("study_level"),
    }
    if university is not None:
        acronym = (university.acronym or "").upper()
        if acronym in PARTNER_UNIVERSITIES:
            values["kyu.university"] = acronym
        else:
            values["kyu.university"] = "AUTRE"
            values["kyu.university_precision"] = university.name
    return values


def center_of(user_id):
    from research.models import ResearchCenter

    return ResearchCenter.objects.filter(members__user_id=user_id).order_by("members__created_at").first()


def company_of(user: User) -> CompanyProfile:
    """Profil d'entreprise du compte ; cree au besoin avec la raison sociale deja connue (entite evaluee du donneur d'ordre)."""
    profile = CompanyProfile.objects.filter(user_id=user.id).first()
    if profile is None:
        from documents.official import company_name_of

        profile = CompanyProfile.objects.create(user=user, name=(company_name_of(user) or user.full_name)[:200])
    return profile


def mentor_of(user: User) -> MentorProfile:
    profile = MentorProfile.objects.filter(user_id=user.id).first()
    return profile or MentorProfile.objects.create(user=user, type="PROFESSOR")


def resolve(definition: FicheDefinition, user: User, *, candidate_status: str | None, roles) -> Linked:
    linked = Linked()
    sources = {f.name: f.source for f in definition.all_fields() if f.source}
    kyu = validated_kyu(user.id) if "STUDENT" in roles and any(s.startswith("kyu.") for s in sources.values()) else None
    kyu_values = _kyu_values(kyu) if kyu else {}
    if kyu:
        linked.kyu_reference = kyu.reference
    center = center_of(user.id) if any(s.startswith("center.") for s in sources.values()) else None
    company = company_of(user) if any(s.startswith("company.") for s in sources.values()) else None
    if company is not None and "INSTITUTION" in roles and not company.ownership:
        # Institution publique (compte ouvert par l'administration) : statut « Entreprise publique »
        # coche d'office, modifiable (« Établissement paraétatique ») par l'institution.
        company.ownership = CompanyOwnership.PUBLIQUE
        company.save(update_fields=["ownership", "updated_at"])
    mentor = mentor_of(user) if any(s.startswith("mentor.") for s in sources.values()) else None

    for name, source in sources.items():
        if source == "fiche.candidate_status":
            linked.values[name] = candidate_status
            linked.readonly.add(name)
            linked.origins[name] = "Statut de votre compte"
        elif source.startswith("kyu."):
            if kyu:
                linked.values[name] = kyu_values.get(source)
                if source == "kyu.university" and "kyu.university_precision" in kyu_values:
                    linked.values[name + "_precision"] = kyu_values["kyu.university_precision"]
                linked.readonly.add(name)
                linked.origins[name] = f"Vérifié par le KYU (dossier {kyu.reference})"
            elif source == "kyu.phone":
                linked.values[name] = user.phone
                linked.writable[name] = "user.phone"
                linked.origins[name] = "Votre compte"
            # Sinon : saisi dans la fiche (aucune donnee verifiee a reprendre).
        elif source == "user.full_name" and kyu:
            linked.values[name] = " ".join(p for p in (kyu.last_name, kyu.post_name, kyu.first_names) if p) or user.full_name
            linked.readonly.add(name)
            linked.origins[name] = f"Vérifié par le KYU (dossier {kyu.reference})"
        elif source == "user.email":
            linked.values[name] = user.email
            linked.readonly.add(name)
            linked.origins[name] = "Adresse de connexion de votre compte"
        elif source in USER_FIELDS:
            linked.values[name] = getattr(user, USER_FIELDS[source])
            linked.writable[name] = source
            linked.origins[name] = "Votre compte"
        elif source in MENTOR_FIELDS and mentor is not None:
            linked.values[name] = getattr(mentor, MENTOR_FIELDS[source])
            linked.writable[name] = source
            linked.origins[name] = "Votre profil d'encadreur"
        elif source in CENTER_FIELDS and center is not None:
            linked.values[name] = getattr(center, CENTER_FIELDS[source])
            if source == "center.name" and center.status != "PENDING":
                linked.readonly.add(name)
                linked.origins[name] = "Centre vérifié : nom modifiable par l'administration uniquement"
            else:
                linked.writable[name] = source
                linked.origins[name] = "Fiche du centre de recherche"
        elif source in COMPANY_FIELDS and company is not None:
            linked.values[name] = getattr(company, COMPANY_FIELDS[source])
            linked.writable[name] = source
            linked.origins[name] = "Profil de l'entreprise"
    return linked


def write(user: User, updates: dict[str, tuple[str, object]]) -> dict:
    """Ecrit les valeurs liees modifiees (`{champ: (source, valeur)}`) ; renvoie {source: (avant, apres)} pour l'audit."""
    changes: dict = {}
    if not updates:
        return changes
    by_prefix: dict[str, dict[str, object]] = {}
    for source, value in updates.values():
        by_prefix.setdefault(source.split(".")[0], {})[source] = value

    def apply(obj, mapping: dict, values: dict, *, required=()):
        fields = []
        for source, value in values.items():
            attr = mapping[source]
            if attr in required and not value:
                raise ValidationError("Ce champ ne peut pas être vidé.")
            before = getattr(obj, attr)
            value = value if value not in ("",) else None
            if before != value:
                changes[source] = (before, value)
                setattr(obj, attr, value)
                fields.append(attr)
        return fields

    if "user" in by_prefix:
        values = by_prefix["user"]
        if "user.full_name" in values and len(str(values["user.full_name"] or "").strip()) < 2:
            raise ValidationError("Nom trop court.")
        fields = apply(user, USER_FIELDS, values, required=("full_name",))
        if fields:
            user.save(update_fields=[*fields, "updated_at"])
    if "mentor" in by_prefix:
        mentor = mentor_of(user)
        fields = apply(mentor, MENTOR_FIELDS, by_prefix["mentor"])
        if fields:
            mentor.save(update_fields=[*fields, "updated_at"])
    if "center" in by_prefix:
        center = center_of(user.id)
        if center is not None:
            values = by_prefix["center"]
            if "center.name" in values and center.status != "PENDING":
                raise ValidationError("Le nom d'un centre vérifié n'est modifiable que par l'administration.")
            fields = apply(center, CENTER_FIELDS, values, required=("name",))
            if fields:
                center.save(update_fields=[*fields, "updated_at"])
    if "company" in by_prefix:
        company = company_of(user)
        fields = apply(company, COMPANY_FIELDS, by_prefix["company"], required=("name",))
        if fields:
            company.save(update_fields=[*fields, "updated_at"])
    return changes
