"""
Guichets, universites, hubs et statistiques publiques (ex-`src/modules/guichets`,
`src/modules/universities`, `src/modules/hubs`).

Consultation publique (guichet:read-public, `include_all=False`) vs
administration (guichet:manage, `include_all=True`). Les fonctions d'ecriture
supposent la permission deja verifiee par la vue (AUTH-06).
"""

import uuid

from django.db import transaction
from django.db.models import Count, Q, Sum

from core.audit import write_audit_log
from core.enums import (
    ApplicationStatus,
    DocumentConfidentiality,
    GuichetStatus,
    HubStatus,
    ProblemConfidentiality,
    ProblemStatus,
    ProjectStatus,
    UniversityStatus,
)
from core.errors import ConflictError, NotFoundError
from core.serialization import model_dict
from guichets.models import (
    UNIVERSITY_PUBLIC_FIELDS,
    Guichet,
    GuichetResource,
    GuichetResourceKind,
    Hub,
    SubGuichet,
    University,
)
from projects.models import SME, Project

# Champs de `documents` absents du contrat historique (ajoutes par le portage :
# analyse antivirale) ; exclus pour garder la forme de `resources[].document`.
_DOCUMENT_EXCLUDE = ("scan_status", "scan_detail", "scanned_at")

VALIDATED_PROJECT_STATUSES = [
    ProjectStatus.VALIDATED,
    ProjectStatus.IN_INCUBATION,
    ProjectStatus.SME_CREATED,
    ProjectStatus.IN_OPERATION,
]


def parse_uuid(value: str) -> uuid.UUID | None:
    """MySQL renvoyait simplement « aucune ligne » pour un id mal forme ; PostgreSQL leverait une erreur."""
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return None


def visible_guichets(include_all: bool):
    """
    Guichets visibles du public : statut ACTIVE uniquement (12 guichets, fiche B14 du dossier des
    contenus v1.8). Le guichet a dispositions particulieres (`is_sensitive`, GCL-DSEC) est desormais
    presente publiquement avec son texte ; ses problematiques restent hors catalogue public et ses
    compteurs publics restent a zero (`_public_counts`). Un appelant guichet:manage (`include_all=True`)
    voit tous les statuts. Tout point de lecture de guichets doit partir de ce queryset.
    """
    qs = Guichet.objects.all()
    if not include_all:
        qs = qs.filter(status=GuichetStatus.ACTIVE)
    return qs


def sensitive_guichet_ids() -> set:
    """Identifiants des guichets GCL-DSEC, a masquer de toute agregation vue par un non-administrateur."""
    return set(Guichet.objects.filter(is_sensitive=True).values_list("id", flat=True))


def _count(**counts) -> dict:
    return {"_count": counts}


# --- Guichets -------------------------------------------------------------------


def _count_annotations(include_all: bool) -> dict:
    """
    Compteurs de guichet. Un administrateur (`include_all`) voit tout ; le public ne compte que les
    candidatures soumises (jamais les brouillons) et les problematiques visibles du catalogue public
    (PUBLISHED + PUBLIC, meme regle que `problems.services.published_problems_queryset`).
    """
    if include_all:
        return {
            "n_applications": Count("applications", distinct=True),
            "n_problems": Count("problems", distinct=True),
        }
    return {
        "n_applications": Count("applications", filter=~Q(applications__status=ApplicationStatus.DRAFT), distinct=True),
        "n_problems": Count(
            "problems",
            filter=Q(problems__status=ProblemStatus.PUBLISHED, problems__confidentiality=ProblemConfidentiality.PUBLIC),
            distinct=True,
        ),
    }


def list_guichets(include_all: bool) -> list[dict]:
    rows = (
        visible_guichets(include_all)
        .annotate(
            n_sub_guichets=Count("sub_guichets", distinct=True),
            n_projects=Count("projects", distinct=True),
            **_count_annotations(include_all),
        )
        .order_by("order", "name")
    )
    rows = list(rows)
    tdrs = _tdr_downloads(rows)
    return [
        {
            **model_dict(g),
            **_tdr_fields(tdrs.get(g.id)),
            **_count(
                **_public_counts(
                    g,
                    include_all,
                    sub_guichets=g.n_sub_guichets,
                    applications=g.n_applications,
                    projects=g.n_projects,
                    problems=g.n_problems,
                )
            ),
        }
        for g in rows
    ]


def _public_counts(guichet: Guichet, include_all: bool, **counts) -> dict:
    """Guichet a dispositions particulieres (DSEC) : aucun compteur expose au public."""
    if guichet.is_sensitive and not include_all:
        return {key: 0 for key in counts}
    return counts


# Empreinte du fichier source (commande load_guichet_tdr) : interne, jamais exposee par l'API.
_RESOURCE_EXCLUDE = ("source_sha256",)


def _tdr_downloads(guichets: list[Guichet]) -> dict:
    """
    TDR officiel de chaque guichet (fiche B14) : ressource de type TDR la plus recente dont le document
    est PUBLIC et sain, avec sa taille (affichee par la page « Ressources a telecharger », fiche B21).
    Sans TDR televerse, rien (le bouton n'est pas affiche).
    """
    found: dict = {}
    resources = (
        GuichetResource.objects.filter(guichet__in=guichets, kind=GuichetResourceKind.TDR)
        .select_related("document", "guichet")
        .order_by("-created_at", "-id")
    )
    for resource in resources:
        if resource.guichet_id not in found and _is_publicly_downloadable(resource):
            found[resource.guichet_id] = {
                "url": _resource_download_url(resource.guichet, resource),
                "size_bytes": resource.document.size_bytes,
            }
    return found


def _tdr_fields(tdr: dict | None) -> dict:
    return {"tdr_download_url": tdr["url"] if tdr else None, "tdr_size_bytes": tdr["size_bytes"] if tdr else None}


def get_guichet_by_id_or_slug(id_or_slug: str, include_all: bool) -> dict:
    as_uuid = parse_uuid(id_or_slug)
    match = Q(slug=id_or_slug) | Q(id=as_uuid) if as_uuid else Q(slug=id_or_slug)
    guichet = (
        visible_guichets(include_all)
        .filter(match)
        .annotate(n_projects=Count("projects", distinct=True), **_count_annotations(include_all))
        .first()
    )
    if not guichet:
        raise NotFoundError("Guichet introuvable.")
    from problems.services import list_published_problems

    resources = GuichetResource.objects.filter(guichet=guichet).select_related("document").order_by("created_at", "id")
    if not include_all:
        # Le public ne voit que les ressources dont le document est PUBLIC (les seules telechargeables sans session).
        resources = resources.filter(document__confidentiality=DocumentConfidentiality.PUBLIC)
    return {
        **model_dict(guichet),
        "sub_guichets": [model_dict(s) for s in SubGuichet.objects.filter(guichet=guichet).order_by("created_at", "id")],
        "resources": [
            {
                **model_dict(r, exclude=_RESOURCE_EXCLUDE),
                "document": model_dict(r.document, exclude=_DOCUMENT_EXCLUDE) if r.document else None,
                "download_url": _resource_download_url(guichet, r),
            }
            for r in resources
        ],
        **_tdr_fields(_tdr_downloads([guichet]).get(guichet.id)),
        # Catalogue public du guichet : meme source que GET /problematiques?scope=public&guichetId=.
        "problems": list_published_problems(str(guichet.id)),
        **_count(
            **_public_counts(
                guichet,
                include_all,
                applications=guichet.n_applications,
                projects=guichet.n_projects,
                problems=guichet.n_problems,
            )
        ),
    }


def _is_publicly_downloadable(resource: GuichetResource) -> bool:
    document = resource.document
    return bool(document and document.confidentiality == DocumentConfidentiality.PUBLIC and document.is_usable)


def _resource_download_url(guichet: Guichet, resource: GuichetResource) -> str | None:
    if not _is_publicly_downloadable(resource):
        return None
    return f"/api/v1/guichets/{guichet.id}/ressources/{resource.id}/telechargement"


def get_public_resource_file(guichet_id: str, resource_id: str) -> tuple[bytes, object]:
    """
    Telechargement public d'une ressource de guichet : guichet ACTIVE (y compris GCL-DSEC), document PUBLIC
    et sain (analyse antivirale passee). Tout autre cas repond 404, sans distinguer la cause.
    """
    from core.storage import retrieve_decrypted_document

    gid, rid = parse_uuid(guichet_id), parse_uuid(resource_id)
    resource = (
        GuichetResource.objects.select_related("document", "guichet")
        .filter(id=rid, guichet__in=visible_guichets(False).filter(id=gid))
        .first()
        if gid and rid
        else None
    )
    if not resource or not _is_publicly_downloadable(resource):
        raise NotFoundError("Ressource introuvable.")
    return retrieve_decrypted_document(resource.document.storage_key), resource.document


def remove_guichet_resource(guichet_id: str, resource_id: str, actor_user_id: str) -> None:
    """Retire la ressource du guichet ; le document reste en base pour la tracabilite."""
    gid, rid = parse_uuid(guichet_id), parse_uuid(resource_id)
    resource = GuichetResource.objects.filter(id=rid, guichet_id=gid).first() if gid and rid else None
    if not resource:
        raise NotFoundError("Ressource introuvable.")
    before = model_dict(resource)
    with transaction.atomic():
        resource.delete()
        write_audit_log(
            user_id=actor_user_id,
            action="guichet.resource_removed",
            resource_type="GuichetResource",
            resource_id=rid,
            before=before,
        )


def set_guichet_resource_kind(guichet_id: str, resource_id: str, kind: str, actor_user_id: str) -> dict:
    """Marque (ou demarque) une ressource comme TDR officiel du guichet ; trace dans le journal d'audit."""
    gid, rid = parse_uuid(guichet_id), parse_uuid(resource_id)
    resource = GuichetResource.objects.filter(id=rid, guichet_id=gid).first() if gid and rid else None
    if not resource:
        raise NotFoundError("Ressource introuvable.")
    before = model_dict(resource)
    with transaction.atomic():
        resource.kind = kind
        resource.save(update_fields=["kind"])
        write_audit_log(
            user_id=actor_user_id,
            action="guichet.resource_kind_changed",
            resource_type="GuichetResource",
            resource_id=rid,
            before=before,
            after=model_dict(resource),
        )
    return model_dict(resource, exclude=_RESOURCE_EXCLUDE)


def _get_guichet_by_id(guichet_id: str) -> Guichet:
    as_uuid = parse_uuid(guichet_id)
    guichet = Guichet.objects.filter(id=as_uuid).first() if as_uuid else None
    if not guichet:
        raise NotFoundError("Guichet introuvable.")
    return guichet


def create_guichet(data: dict, actor_user_id: str) -> dict:
    if Guichet.objects.filter(Q(code=data["code"]) | Q(slug=data["slug"])).exists():
        raise ConflictError("Un guichet avec ce code ou ce slug existe deja.")
    guichet = Guichet.objects.create(**data)
    after = model_dict(guichet)
    write_audit_log(user_id=actor_user_id, action="guichet.create", resource_type="Guichet", resource_id=guichet.id, after=after)
    return after


def update_guichet(guichet_id: str, data: dict, actor_user_id: str) -> dict:
    guichet = _get_guichet_by_id(guichet_id)
    before = model_dict(guichet)
    for key, value in data.items():
        setattr(guichet, key, value)
    guichet.save()
    after = model_dict(guichet)
    write_audit_log(
        user_id=actor_user_id,
        action="guichet.update",
        resource_type="Guichet",
        resource_id=guichet.id,
        before=before,
        after=after,
    )
    return after


def add_sub_guichet(guichet_id: str, name: str, description: str | None, actor_user_id: str) -> dict:
    guichet = _get_guichet_by_id(guichet_id)
    sub = SubGuichet.objects.create(guichet=guichet, name=name, description=description)
    after = model_dict(sub)
    write_audit_log(
        user_id=actor_user_id,
        action="guichet.sub_guichet_added",
        resource_type="SubGuichet",
        resource_id=sub.id,
        after=after,
    )
    return after


def add_guichet_resource(
    guichet_id: str, title: str, document_id, actor_user_id: str, kind: str = GuichetResourceKind.OTHER
) -> dict:
    guichet = _get_guichet_by_id(guichet_id)
    from documents.models import Document

    if not Document.objects.filter(id=document_id).exists():
        raise NotFoundError("Document introuvable.")
    with transaction.atomic():
        resource = GuichetResource.objects.create(guichet=guichet, title=title, document_id=document_id, kind=kind)
    after = model_dict(resource, exclude=_RESOURCE_EXCLUDE)
    write_audit_log(
        user_id=actor_user_id,
        action="guichet.resource_added",
        resource_type="GuichetResource",
        resource_id=resource.id,
        after=after,
    )
    return after


def get_public_home_stats() -> dict:
    return {
        "projects_count": Project.objects.count(),
        "validated_projects": Project.objects.filter(status__in=VALIDATED_PROJECT_STATUSES).count(),
        "smes_count": SME.objects.count(),
        "active_guichets": visible_guichets(False).count(),
        "hubs_count": Hub.objects.filter(status=HubStatus.ACTIVE).count(),
        "universities_count": University.objects.filter(status=UniversityStatus.VERIFIED).count(),
        "jobs_created": SME.objects.aggregate(s=Sum("employees_count"))["s"] or 0,
    }


# --- Universites ----------------------------------------------------------------


def list_universities() -> list[dict]:
    """Fiches VERIFIED seulement (KYU-UNI-02) ; une fiche proposee par un demandeur n'apparait jamais ici."""
    rows = (
        University.objects.filter(status=UniversityStatus.VERIFIED)
        .annotate(n_hubs=Count("hubs", distinct=True), n_students=Count("student_profiles", distinct=True))
        .order_by("name")
    )
    return [
        {**model_dict(u, only=UNIVERSITY_PUBLIC_FIELDS), **_count(hubs=u.n_hubs, student_profiles=u.n_students)} for u in rows
    ]


def create_university(data: dict, actor_id: str) -> dict:
    university = University.objects.create(**data)
    after = model_dict(university)
    write_audit_log(user_id=actor_id, action="university.create", resource_type="University", resource_id=university.id, after=after)
    return after


def update_university(university_id: str, data: dict, actor_id: str) -> dict:
    """
    KYU-UNI-05 : modification d'une fiche par l'administrateur (permission verifiee par la vue),
    etat avant/apres trace. Le statut de verification ne se change pas ici : il releve du
    verificateur, sur source independante (KYU-UNI-03).
    """
    as_uuid = parse_uuid(university_id)
    with transaction.atomic():
        university = University.objects.select_for_update().filter(id=as_uuid).first() if as_uuid else None
        if not university:
            raise NotFoundError("Université introuvable.")
        before = model_dict(university)
        for key, value in data.items():
            setattr(university, key, value)
        university.save()
        after = model_dict(university)
        write_audit_log(
            user_id=actor_id, action="university.update", resource_type="University", resource_id=university.id, before=before, after=after
        )
    return after


# --- Hubs -----------------------------------------------------------------------


def list_hubs() -> list[dict]:
    rows = (
        Hub.objects.filter(status=HubStatus.ACTIVE)
        .select_related("university")
        .annotate(n_projects=Count("projects", distinct=True), n_events=Count("events", distinct=True))
        .order_by("name")
    )
    return [
        {
            **model_dict(h),
            "university": {"name": h.university.name},
            **_count(projects=h.n_projects, events=h.n_events),
        }
        for h in rows
    ]


def create_hub(data: dict, actor_id: str) -> dict:
    """Cree le hub en statut DRAFT (non visible via `list_hubs` avant activation)."""
    with transaction.atomic():
        hub = Hub.objects.create(**data, status=HubStatus.DRAFT)
    after = model_dict(hub)
    write_audit_log(user_id=actor_id, action="hub.create", resource_type="Hub", resource_id=hub.id, after=after)
    return after
