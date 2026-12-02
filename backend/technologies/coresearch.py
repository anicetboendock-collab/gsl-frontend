"""
Guichet Co-Research & Tech Transfer (note de presentation d'octobre 2026, fiche 13), integre au
Guichet international : « Binome d'Innovation & Co-Creation de MPME Technologiques ».

Regles appliquees ici :
- le binome est cree par l'administration a partir d'une technologie appariee (rapport publie) et d'un
  des verrous rapproches (etape 1, sourcing) ; le detenteur doit avoir signe l'accord de confidentialite
  en vigueur ; le membre congolais est un compte STUDENT ou RESEARCHER actif, engage dans un seul binome
  a la fois ;
- le membre congolais signe un engagement de confidentialite avant de voir la technologie ou le
  detenteur ; il ne voit jamais que le resume de la technologie (titre, maturite, filieres, situation du
  brevet), jamais la description, les pieces ni les conditions de licence ;
- un verrou anonyme reste « Entreprise confidentielle » pour les deux membres (`problems.anonymity`) ;
- architecture de conformite : part congolaise (membre + copropriete eventuelle de l'incubateur ou du
  Fonds R&D) de 51 % au moins, part etrangere de 49 % au plus, total 100 %, gouvernance et mode d'apport
  choisis ; plan de compagnonnage de 12 a 24 mois avec jalons ;
- les cinq etapes s'enchainent dans l'ordre, chaque passage etant conditionne (`missing_for_next_step`) ;
- bourse de R&D : montant dans les bornes parametrables (`CoResearchConfig`, a confirmer) ;
- contrat de sous-traitance : enregistrement seul ; l'escompte du bon a payer n'est qu'une orientation
  vers Cash-Flow Direct ;
- historique en ajout seul (`BinomeEvent`), journal d'audit chaine, notification des deux membres.
"""
import datetime
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from accounts.models import ResearcherProfile, StudentProfile, User, UserRoleAssignment
from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType, UserStatus
from core.errors import ConflictError, NotFoundError, ValidationError
from core.serialization import decimal_or_none, model_dict
from notifications.services import enqueue_notification
from problems import anonymity
from technologies import services as tech_services
from technologies.models import (
    Binome,
    BinomeEvent,
    BinomeMilestone,
    BinomeStatus,
    BinomeStep,
    CashflowStatus,
    CoResearchConfig,
    GrantStatus,
    LocalCoOwner,
    MemoirStatus,
    MilestoneStatus,
    PackageStatus,
    TechContribution,
    Technology,
    TechnologyStatus,
)

NOT_FOUND = "Binôme introuvable."
CANDIDATE_ROLES = ("STUDENT", "RESEARCHER")
STEP_ORDER = [BinomeStep.SOURCING, BinomeStep.MATCHING, BinomeStep.IMMERSION, BinomeStep.PME_CREATION, BinomeStep.SUBCONTRACTING]
PLAN_MIN_MONTHS, PLAN_MAX_MONTHS = 12, 24
CONGOLESE_MIN, FOREIGN_MAX = Decimal("51"), Decimal("49")
MAX_MILESTONES = 30

# « Welcoming Package » (section 5 de la note) : suivi par binome, sans integration externe.
PACKAGE_ITEMS = {
    "MOBILITY": "Prise en charge de la mobilité (bourse de séjour et d'installation)",
    "VISA": "Facilitation administrative & visas (visa de long séjour, permis de travail)",
    "FINANCING": "Accès privilégié au financement (bourses de démarrage, ligne d'escompte)",
}

# Projet de texte — a valider par la direction du Programme avant mise en production.
CANDIDATE_CONFIDENTIALITY_TEXT = (
    "Projet à valider par la direction. En rejoignant ce binôme, je m'engage à garder strictement "
    "confidentielles les informations techniques, commerciales et de propriété intellectuelle que me confie "
    "le détenteur de la technologie ou le Programme, à ne les utiliser que pour les travaux du binôme et de la "
    "future MPME, et à ne les communiquer à aucun tiers sans accord écrit. Cet engagement demeure après la fin "
    "du parcours."
)

STEP_TITLES = {
    BinomeStep.IMMERSION: "Votre binôme entre en immersion et co-création",
    BinomeStep.PME_CREATION: "Votre binôme passe à la création de la MPME",
    BinomeStep.SUBCONTRACTING: "Votre binôme passe au contrat de sous-traitance",
}


def _now():
    return timezone.now()


def _today() -> datetime.date:
    return timezone.localdate()


# --- Parametres --------------------------------------------------------------------------------------


def config() -> CoResearchConfig:
    cfg, _ = CoResearchConfig.objects.get_or_create(pk=1)
    return cfg


def config_dict(cfg: CoResearchConfig | None = None) -> dict:
    cfg = cfg or config()
    return {
        "bourse_min_usd": decimal_or_none(cfg.bourse_min_usd),
        "bourse_max_usd": decimal_or_none(cfg.bourse_max_usd),
        "bourse_bounds_confirmed": cfg.bourse_bounds_confirmed,
        "updated_at": model_dict(cfg, only=("updated_at",))["updated_at"],
    }


def admin_update_config(admin_id, data: dict) -> dict:
    low, high = data["bourse_min_usd"], data["bourse_max_usd"]
    if low <= 0 or high < low:
        raise ValidationError("Bornes invalides : le minimum doit être positif et ne pas dépasser le maximum.")
    with transaction.atomic():
        cfg = CoResearchConfig.objects.select_for_update().get_or_create(pk=1)[0]
        before = config_dict(cfg)
        cfg.bourse_min_usd, cfg.bourse_max_usd = low, high
        cfg.bourse_bounds_confirmed = bool(data.get("bourse_bounds_confirmed", cfg.bourse_bounds_confirmed))
        cfg.updated_by_id = admin_id
        cfg.save()
        write_audit_log(
            user_id=admin_id, action="coresearch.config_update", resource_type="CoResearchConfig", resource_id=cfg.pk,
            before=before, after=config_dict(cfg),
        )
    return config_dict(cfg)


# --- Outils ------------------------------------------------------------------------------------------


def candidate_space(user: User) -> str:
    """Espace du membre congolais (`etudiant` ou `chercheur`)."""
    roles = set(UserRoleAssignment.objects.filter(user=user).values_list("role", flat=True))
    return "chercheur" if "RESEARCHER" in roles and "STUDENT" not in roles else "etudiant"


def _member_links(binome: Binome) -> dict:
    return {binome.holder_id: "/detenteur/binome", binome.candidate_id: f"/{candidate_space(binome.candidate)}/binome"}


def _event(binome: Binome, actor_id, kind: str, message: str, payload: dict | None = None) -> None:
    BinomeEvent.objects.create(binome=binome, actor_id=actor_id, kind=kind, step=binome.step, message=message, payload=payload or {})


def _notify(binome: Binome, title: str, body: str, *, email: bool = False) -> None:
    channel = NotificationChannel.EMAIL if email else NotificationChannel.IN_APP
    for user_id, link in _member_links(binome).items():
        enqueue_notification(
            user_id=user_id, type=NotificationType.STATUS_CHANGED, channel=channel, title=title, body=body,
            metadata={"link": link},
        )


def _audit(admin_id, binome: Binome, action: str, *, before=None, after=None) -> None:
    write_audit_log(user_id=admin_id, action=f"coresearch.{action}", resource_type="Binome", resource_id=binome.id, before=before, after=after)


def _parse(value):
    return tech_services.parse_uuid(value)


def _next_reference() -> str:
    prefix = f"COR-{_now().year}-"
    last = Binome.objects.filter(reference__startswith=prefix).order_by("-reference").values_list("reference", flat=True).first()
    return f"{prefix}{(int(last.rsplit('-', 1)[1]) + 1 if last else 1):04d}"


def _require_active(binome: Binome) -> None:
    if binome.status != BinomeStatus.ACTIVE:
        raise ConflictError("Ce binôme est clos : il n'est plus modifiable.")


# --- Regles de conformite ----------------------------------------------------------------------------


def capital_errors(candidate_share, local_coowner, local_coowner_share, foreign_share, contribution_type=None) -> list[str]:
    """Regle des 51 / 49 de la note (Loi n° 26/018) ; liste vide si la repartition est conforme."""
    errors = []
    shares = [candidate_share, local_coowner_share, foreign_share]
    if any(s is None for s in shares):
        return ["Renseignez les trois parts du capital."]
    candidate_share, local_coowner_share, foreign_share = (Decimal(str(s)) for s in shares)
    if any(s < 0 or s > 100 for s in (candidate_share, local_coowner_share, foreign_share)):
        errors.append("Chaque part est comprise entre 0 et 100 %.")
    if candidate_share <= 0:
        errors.append("Le membre congolais doit détenir une part du capital.")
    if local_coowner == LocalCoOwner.NONE and local_coowner_share != 0:
        errors.append("Sans copropriétaire (incubateur ou Fonds R&D), sa part doit être nulle.")
    if local_coowner != LocalCoOwner.NONE and local_coowner_share <= 0:
        errors.append("Indiquez la part du copropriétaire congolais (incubateur ou Fonds R&D).")
    if candidate_share + local_coowner_share < CONGOLESE_MIN:
        errors.append("L'actionnariat congolais doit atteindre 51 % au moins.")
    if foreign_share > FOREIGN_MAX:
        errors.append("L'actionnariat étranger est limité à 49 %.")
    if candidate_share + local_coowner_share + foreign_share != 100:
        errors.append("Le total des parts doit être égal à 100 %.")
    if contribution_type == TechContribution.INDUSTRY_CONTRIBUTION and foreign_share <= 0:
        errors.append("Un apport en industrie valorisé au capital suppose une part étrangère.")
    return errors


def _active_milestones(binome: Binome):
    return binome.milestones.exclude(status=MilestoneStatus.CANCELLED)


def missing_for_next_step(binome: Binome) -> list[str]:
    """Conditions du passage a l'etape suivante (ou de l'achevement du parcours a l'etape 5)."""
    if binome.status != BinomeStatus.ACTIVE:
        return []
    missing: list[str] = []
    if binome.step == BinomeStep.MATCHING:
        if not binome.candidate_confidentiality_at:
            missing.append("Engagement de confidentialité du membre congolais")
        if not binome.immersion_location.strip():
            missing.append("Lieu de l'immersion (bootcamp)")
        if not binome.immersion_start_date:
            missing.append("Date de début de l'immersion")
    elif binome.step == BinomeStep.IMMERSION:
        if not binome.memoir_title.strip():
            missing.append("Titre du mémoire d'entreprise appliqué")
        if binome.memoir_status not in (MemoirStatus.SUBMITTED, MemoirStatus.VALIDATED):
            missing.append("Mémoire d'entreprise appliqué remis")
        if not binome.capital_validated_at or capital_errors(
            binome.candidate_share, binome.local_coowner, binome.local_coowner_share, binome.foreign_share, binome.contribution_type
        ):
            missing.append("Répartition du capital conforme (51 % / 49 %)")
        if not binome.management:
            missing.append("Gouvernance de la MPME")
        if not binome.contribution_type:
            missing.append("Mode d'apport de la technologie")
        if not binome.plan_duration_months or not binome.plan_start_date:
            missing.append("Plan de compagnonnage (durée de 12 à 24 mois, date de début)")
        if not _active_milestones(binome).exists():
            missing.append("Au moins un jalon du plan de compagnonnage")
    elif binome.step == BinomeStep.PME_CREATION:
        for label, value in (
            ("Dénomination de la MPME", binome.pme_name),
            ("Numéro RCCM", binome.pme_rccm),
            ("Numéro d'identification fiscale (NIF)", binome.pme_nif),
            ("Numéro ARSP", binome.pme_arsp),
        ):
            if not value.strip():
                missing.append(label)
        if not binome.pme_registered_on:
            missing.append("Date d'immatriculation")
        if binome.grant_status not in (GrantStatus.GRANTED, GrantStatus.PAID):
            missing.append("Bourse de R&D octroyée")
    elif binome.step == BinomeStep.SUBCONTRACTING:
        if not binome.contract_principal.strip():
            missing.append("Donneur d'ordres signataire du contrat")
        if not binome.contract_reference.strip():
            missing.append("Référence du contrat de sous-traitance")
        if not binome.contract_signed_on:
            missing.append("Date de signature du contrat")
    return missing


# --- Representation ----------------------------------------------------------------------------------


def _person(user: User) -> dict:
    return {"id": str(user.id), "full_name": user.full_name, "email": user.email}


def _candidate_profile(user: User) -> dict:
    student = StudentProfile.objects.filter(user=user).select_related("university").first()
    researcher = ResearcherProfile.objects.filter(user=user).first()
    institution = (researcher.institution if researcher else None) or (student.university.name if student and student.university else None)
    detail = None
    if researcher and researcher.research_domains:
        detail = ", ".join(str(d) for d in researcher.research_domains[:4])
    elif student:
        detail = " · ".join(x for x in (student.program, student.level) if x) or None
    return {**_person(user), "space": candidate_space(user), "institution": institution, "detail": detail}


def _holder_profile(user: User) -> dict:
    summary = tech_services._holder_summary(user)
    return {k: summary[k] for k in ("id", "full_name", "email", "organization", "holder_type", "country")}


def _technology_summary(technology: Technology | None, *, full: bool) -> dict | None:
    if technology is None:
        return None
    keys = ("id", "reference", "title", "trl", "sectors", "patent_status")
    if full:
        keys += ("status",)
    return model_dict(technology, only=keys)


def _problem_summary(binome: Binome, *, reveal: bool) -> dict | None:
    problem = binome.problem
    if problem is None:
        return None
    return {
        **anonymity.problem_summary(problem, reveal=reveal),
        "guichet": model_dict(problem.guichet, only=("id", "name", "code", "slug")),
    }


def _package(binome: Binome) -> list[dict]:
    stored = binome.welcome_package or {}
    return [
        {
            "key": key,
            "label": label,
            "status": (stored.get(key) or {}).get("status", PackageStatus.NOT_STARTED),
            "note": (stored.get(key) or {}).get("note", ""),
            "updated_at": (stored.get(key) or {}).get("updated_at"),
        }
        for key, label in PACKAGE_ITEMS.items()
    ]


def _milestones(binome: Binome) -> list[dict]:
    return [model_dict(m, exclude=("binome",)) for m in binome.milestones.all()]


def _events(binome: Binome) -> list[dict]:
    members = {binome.holder_id, binome.candidate_id}
    rows = binome.events.select_related("actor").order_by("created_at")
    return [
        {
            **model_dict(e, only=("id", "kind", "step", "message", "created_at")),
            # Les agents du Guichet ne sont pas nommes aupres des membres.
            "actor_label": e.actor.full_name if e.actor_id in members else "Guichet international",
        }
        for e in rows
    ]


BASE_FIELDS = (
    "id", "reference", "step", "status", "candidate_confidentiality_at", "matched_at", "immersion_started_at",
    "pme_step_at", "subcontracting_step_at", "closed_at", "created_at", "updated_at",
)
WORK_FIELDS = (
    "immersion_location", "immersion_start_date", "immersion_end_date", "memoir_title", "memoir_status",
    "candidate_share", "local_coowner", "local_coowner_share", "foreign_share", "management", "contribution_type",
    "contribution_value_usd", "contribution_description", "capital_validated_at", "plan_duration_months",
    "plan_start_date", "plan_objectives", "pme_name", "pme_legal_form", "pme_rccm", "pme_nif", "pme_arsp",
    "pme_registered_on", "grant_status", "grant_amount_usd", "grant_reference", "grant_decided_on", "grant_paid_on",
    "contract_principal", "contract_reference", "contract_object", "contract_signed_on", "contract_amount_usd",
    "cashflow_status",
)


def binome_dict(binome: Binome, *, viewer: str) -> dict:
    """`viewer` : `admin`, `holder` ou `candidate`. Le membre congolais ne voit rien de la technologie avant son engagement."""
    admin = viewer == "admin"
    locked = viewer == "candidate" and binome.candidate_confidentiality_at is None
    data = {
        **model_dict(binome, only=BASE_FIELDS),
        "viewer": viewer,
        "confidentiality_required": locked,
        "confidentiality_text": CANDIDATE_CONFIDENTIALITY_TEXT,
        "candidate_confidentiality_name": binome.candidate_confidentiality_name,
        "candidate": _candidate_profile(binome.candidate),
        "missing_for_next_step": missing_for_next_step(binome),
        "grant_bounds": config_dict(),
    }
    if locked:
        data.update({"holder": None, "technology": None, "problem": None, "work": None, "milestones": [], "welcome_package": [], "events": []})
        return data
    data.update(
        {
            "holder": _holder_profile(binome.holder),
            "technology": _technology_summary(binome.technology, full=admin),
            "problem": _problem_summary(binome, reveal=admin),
            "work": model_dict(binome, only=WORK_FIELDS),
            "milestones": _milestones(binome),
            "welcome_package": _package(binome),
            "events": _events(binome),
        }
    )
    if viewer == "holder" and binome.candidate_confidentiality_at is None:
        # Le detenteur ne recoit l'adresse du membre congolais qu'apres l'engagement de confidentialite de ce dernier.
        data["candidate"] = {**data["candidate"], "email": None}
    if admin:
        data["selection_note"] = binome.selection_note
        data["technology_id"] = str(binome.technology_id) if binome.technology_id else None
    return data


def list_item(binome: Binome, *, viewer: str) -> dict:
    locked = viewer == "candidate" and binome.candidate_confidentiality_at is None
    return {
        **model_dict(binome, only=("id", "reference", "step", "status", "created_at", "updated_at")),
        "holder": None if locked else {"full_name": binome.holder.full_name, "organization": _holder_profile(binome.holder)["organization"]},
        "candidate": {"full_name": binome.candidate.full_name, "space": candidate_space(binome.candidate)},
        "technology_title": None if locked or binome.technology is None else binome.technology.title,
        "pme_name": binome.pme_name or None,
        "confidentiality_required": locked,
    }


# --- Membres -----------------------------------------------------------------------------------------


def _member_binome(user_id, binome_id) -> tuple[Binome, str]:
    pk = _parse(binome_id)
    binome = (
        Binome.objects.filter(Q(holder_id=user_id) | Q(candidate_id=user_id), id=pk)
        .select_related("holder", "candidate", "technology", "problem__company", "problem__guichet")
        .first()
        if pk
        else None
    )
    if binome is None:
        raise NotFoundError(NOT_FOUND)
    return binome, "holder" if str(binome.holder_id) == str(user_id) else "candidate"


def member_list(user_id) -> list[dict]:
    rows = (
        Binome.objects.filter(Q(holder_id=user_id) | Q(candidate_id=user_id))
        .select_related("holder", "candidate", "technology")
        .order_by("-created_at")
    )
    return [list_item(b, viewer="holder" if str(b.holder_id) == str(user_id) else "candidate") for b in rows]


def member_detail(user_id, binome_id) -> dict:
    binome, viewer = _member_binome(user_id, binome_id)
    return binome_dict(binome, viewer=viewer)


def accept_confidentiality(user_id, binome_id, signature_name: str) -> dict:
    binome, viewer = _member_binome(user_id, binome_id)
    if viewer != "candidate":
        raise NotFoundError(NOT_FOUND)
    with transaction.atomic():
        binome = Binome.objects.select_for_update().get(id=binome.id)
        if binome.candidate_confidentiality_at is None:
            _require_active(binome)
            binome.candidate_confidentiality_at = _now()
            binome.candidate_confidentiality_name = signature_name.strip()[:200]
            binome.save(update_fields=["candidate_confidentiality_at", "candidate_confidentiality_name", "updated_at"])
            _event(binome, user_id, "confidentiality", f"Engagement de confidentialité signé par {binome.candidate_confidentiality_name}.")
            write_audit_log(
                user_id=user_id, action="coresearch.candidate_confidentiality", resource_type="Binome", resource_id=binome.id,
                after={"signatureName": binome.candidate_confidentiality_name},
            )
    return member_detail(user_id, binome_id)


# --- Administration ----------------------------------------------------------------------------------


def _get(binome_id, *, lock: bool = False) -> Binome:
    pk = _parse(binome_id)
    qs = Binome.objects.select_for_update() if lock else Binome.objects.select_related(
        "holder", "candidate", "technology", "problem__company", "problem__guichet"
    )
    binome = qs.filter(id=pk).first() if pk else None
    if binome is None:
        raise NotFoundError(NOT_FOUND)
    return binome


def admin_list(*, status: str | None = None, step: str | None = None) -> list[dict]:
    qs = Binome.objects.select_related("holder", "candidate", "technology").order_by("-created_at")
    if status in BinomeStatus.values:
        qs = qs.filter(status=status)
    if step in BinomeStep.values:
        qs = qs.filter(step=step)
    return [{**list_item(b, viewer="admin"), "candidate": _candidate_profile(b.candidate)} for b in qs]


def admin_detail(binome_id) -> dict:
    return binome_dict(_get(binome_id), viewer="admin")


def admin_candidates(query: str | None) -> list[dict]:
    """Jeunes chercheurs et diplomes congolais (comptes STUDENT / RESEARCHER actifs), recherche par nom ou e-mail."""
    query = (query or "").strip()
    qs = User.objects.filter(status=UserStatus.ACTIVE, roles__role__in=CANDIDATE_ROLES).distinct()
    if query:
        qs = qs.filter(Q(full_name__icontains=query) | Q(email__icontains=query))
    busy = set(Binome.objects.filter(status=BinomeStatus.ACTIVE).values_list("candidate_id", flat=True))
    return [{**_candidate_profile(u), "has_active_binome": u.id in busy} for u in qs.order_by("full_name")[:25]]


def admin_create(admin_id, *, technology_id, candidate_id, problem_id, note: str = "") -> dict:
    technology = Technology.objects.filter(id=_parse(technology_id)).select_related("owner").first() if _parse(technology_id) else None
    if technology is None:
        raise NotFoundError("Technologie introuvable.")
    if technology.status != TechnologyStatus.MATCHED or technology.match_published_at is None:
        raise ConflictError("Seule une technologie appariée (rapport d'appariement publié) peut fonder un binôme.")
    if tech_services.current_acceptance(technology.owner_id) is None:
        raise ConflictError("Le détenteur doit d'abord signer l'accord de confidentialité en vigueur.")
    match = technology.matches.filter(problem_id=_parse(problem_id)).select_related("problem").first() if _parse(problem_id) else None
    if match is None:
        raise ValidationError("Choisissez l'un des verrous rapprochés de cette technologie.")
    candidate = (
        User.objects.filter(id=_parse(candidate_id), status=UserStatus.ACTIVE, roles__role__in=CANDIDATE_ROLES).distinct().first()
        if _parse(candidate_id)
        else None
    )
    if candidate is None:
        raise ValidationError("Le membre congolais doit être un étudiant ou un chercheur inscrit, au compte actif.")
    if candidate.id == technology.owner_id:
        raise ValidationError("Les deux membres du binôme doivent être distincts.")
    try:
        with transaction.atomic():
            now = _now()
            binome = Binome.objects.create(
                reference=_next_reference(),
                technology=technology,
                problem=match.problem,
                holder=technology.owner,
                candidate=candidate,
                step=BinomeStep.MATCHING,
                matched_at=now,
                selection_note=(note or "").strip(),
                created_by_id=admin_id,
            )
            _event(
                binome, admin_id, "created",
                f"Binôme constitué autour de la technologie « {technology.title} » et du verrou « {match.problem.title} ».",
                {"technologyId": str(technology.id), "problemId": str(match.problem_id)},
            )
            _audit(
                admin_id, binome, "create",
                after={"reference": binome.reference, "holderId": str(technology.owner_id), "candidateId": str(candidate.id)},
            )
            _notify(
                binome, "Binôme d'innovation constitué",
                f"Le Guichet international vous associe dans le binôme {binome.reference} (Co-Research & Tech Transfer). "
                "Prochaine action : consulter votre binôme.",
                email=True,
            )
    except IntegrityError:
        raise ConflictError("Ce membre congolais est déjà engagé dans un binôme en cours.") from None
    return admin_detail(binome.id)


def _clean_text(value, limit: int) -> str:
    return (value or "").strip()[:limit]


def _apply_immersion(binome: Binome, data: dict) -> dict:
    for key, limit in (("immersion_location", 150), ("memoir_title", 300)):
        if key in data:
            setattr(binome, key, _clean_text(data[key], limit))
    for key in ("immersion_start_date", "immersion_end_date", "memoir_status"):
        if key in data:
            setattr(binome, key, data[key])
    if binome.immersion_start_date and binome.immersion_end_date and binome.immersion_end_date < binome.immersion_start_date:
        raise ValidationError("La fin de l'immersion précède son début.")
    return {"fields": sorted(data)}


def _apply_capital(binome: Binome, data: dict) -> dict:
    required = ("candidate_share", "local_coowner", "local_coowner_share", "foreign_share", "management", "contribution_type")
    absent = [k for k in required if data.get(k) is None]
    if absent:
        raise ValidationError("Répartition du capital incomplète.", {"missing": absent})
    errors = capital_errors(
        data["candidate_share"], data["local_coowner"], data["local_coowner_share"], data["foreign_share"], data["contribution_type"]
    )
    if errors:
        raise ValidationError(" ".join(errors), {"capital": errors})
    for key in required:
        setattr(binome, key, data[key])
    if "contribution_value_usd" in data:
        binome.contribution_value_usd = data["contribution_value_usd"]
    if "contribution_description" in data:
        binome.contribution_description = _clean_text(data["contribution_description"], 3000)
    binome.capital_validated_at = _now()
    return {
        "candidateShare": str(binome.candidate_share), "localCoowner": binome.local_coowner,
        "localCoownerShare": str(binome.local_coowner_share), "foreignShare": str(binome.foreign_share),
        "management": binome.management, "contributionType": binome.contribution_type,
    }


def _apply_plan(binome: Binome, data: dict) -> dict:
    if "plan_duration_months" in data:
        months = data["plan_duration_months"]
        if months is not None and not PLAN_MIN_MONTHS <= months <= PLAN_MAX_MONTHS:
            raise ValidationError("Le plan de compagnonnage dure de 12 à 24 mois.")
        if months is not None and _active_milestones(binome).filter(month__gt=months).exists():
            raise ValidationError("Des jalons dépassent cette durée : ajustez-les d'abord.")
        binome.plan_duration_months = months
    if "plan_start_date" in data:
        binome.plan_start_date = data["plan_start_date"]
    if "plan_objectives" in data:
        binome.plan_objectives = _clean_text(data["plan_objectives"], 5000)
    return {"planDurationMonths": binome.plan_duration_months, "planStartDate": str(binome.plan_start_date or "") or None}


def _apply_pme(binome: Binome, data: dict) -> dict:
    for key, limit in (("pme_name", 200), ("pme_legal_form", 60), ("pme_rccm", 80), ("pme_nif", 80), ("pme_arsp", 80)):
        if key in data:
            setattr(binome, key, _clean_text(data[key], limit))
    if "pme_registered_on" in data:
        if data["pme_registered_on"] and data["pme_registered_on"] > _today():
            raise ValidationError("La date d'immatriculation ne peut pas être future.")
        binome.pme_registered_on = data["pme_registered_on"]
    return {"fields": sorted(data)}


def _apply_grant(binome: Binome, data: dict) -> dict:
    for key in ("grant_status", "grant_amount_usd", "grant_decided_on", "grant_paid_on"):
        if key in data:
            setattr(binome, key, data[key])
    if "grant_reference" in data:
        binome.grant_reference = _clean_text(data["grant_reference"], 120)
    if binome.grant_status != GrantStatus.NONE:
        cfg = config()
        amount = binome.grant_amount_usd
        if amount is None:
            raise ValidationError("Indiquez le montant de la bourse de R&D.")
        if not cfg.bourse_min_usd <= amount <= cfg.bourse_max_usd:
            raise ValidationError(
                f"Le montant de la bourse de R&D est compris entre {cfg.bourse_min_usd.normalize():f} et "
                f"{cfg.bourse_max_usd.normalize():f} USD."
            )
    if binome.grant_status in (GrantStatus.GRANTED, GrantStatus.PAID) and not binome.grant_decided_on:
        raise ValidationError("Indiquez la date de décision d'octroi de la bourse.")
    if binome.grant_status == GrantStatus.PAID and not binome.grant_paid_on:
        raise ValidationError("Indiquez la date de versement de la bourse.")
    return {"grantStatus": binome.grant_status, "grantAmountUsd": decimal_or_none(binome.grant_amount_usd)}


def _apply_contract(binome: Binome, data: dict) -> dict:
    for key, limit in (("contract_principal", 200), ("contract_reference", 120), ("contract_object", 3000)):
        if key in data:
            setattr(binome, key, _clean_text(data[key], limit))
    for key in ("contract_signed_on", "contract_amount_usd", "cashflow_status"):
        if key in data:
            setattr(binome, key, data[key])
    if binome.contract_signed_on and binome.contract_signed_on > _today():
        raise ValidationError("La date de signature du contrat ne peut pas être future.")
    if binome.cashflow_status != CashflowStatus.NOT_REQUESTED and not binome.contract_signed_on:
        raise ValidationError("L'escompte du bon à payer suppose un contrat signé.")
    return {"contractReference": binome.contract_reference, "cashflowStatus": binome.cashflow_status}


def _apply_package(binome: Binome, items: list[dict]) -> dict:
    package = dict(binome.welcome_package or {})
    for item in items:
        key = item["key"]
        if key not in PACKAGE_ITEMS:
            raise ValidationError(f"Élément inconnu du Welcoming Package : {key}.")
        package[key] = {
            "status": item["status"],
            "note": _clean_text(item.get("note"), 1000),
            "updated_at": _now().isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        }
    binome.welcome_package = package
    return {k: v["status"] for k, v in package.items()}


SECTIONS = {
    "immersion": (_apply_immersion, "Immersion et mémoire d'entreprise mis à jour."),
    "capital": (_apply_capital, "Répartition du capital et gouvernance de la MPME enregistrées (règle des 51 % / 49 % respectée)."),
    "plan": (_apply_plan, "Plan de compagnonnage technique mis à jour."),
    "pme": (_apply_pme, "Informations d'immatriculation de la MPME mises à jour."),
    "grant": (_apply_grant, "Bourse de R&D mise à jour."),
    "contract": (_apply_contract, "Contrat de sous-traitance mis à jour."),
    "welcome_package": (_apply_package, "Welcoming Package mis à jour."),
}


def admin_update(admin_id, binome_id, data: dict) -> dict:
    """Met a jour une ou plusieurs rubriques ; chacune est journalisee et tracee dans l'historique."""
    sections = [s for s in SECTIONS if s in data and data[s] is not None]
    if not sections:
        raise ValidationError("Aucune rubrique à enregistrer.")
    with transaction.atomic():
        binome = _get(binome_id, lock=True)
        _require_active(binome)
        grant_before = binome.grant_status
        for section in sections:
            apply, message = SECTIONS[section]
            after = apply(binome, data[section])
            _event(binome, admin_id, f"update_{section}", message)
            _audit(admin_id, binome, f"update_{section}", after=after)
        binome.save()
        if binome.grant_status != grant_before and binome.grant_status in (GrantStatus.GRANTED, GrantStatus.PAID):
            label = "octroyée" if binome.grant_status == GrantStatus.GRANTED else "versée"
            _notify(
                binome, f"Bourse de R&D {label}",
                f"La bourse de R&D du binôme {binome.reference} a été {label} ({decimal_or_none(binome.grant_amount_usd)} USD).",
            )
    return admin_detail(binome.id)


def admin_add_milestone(admin_id, binome_id, data: dict) -> dict:
    with transaction.atomic():
        binome = _get(binome_id, lock=True)
        _require_active(binome)
        if not binome.plan_duration_months:
            raise ConflictError("Fixez d'abord la durée du plan de compagnonnage (12 à 24 mois).")
        if not 1 <= data["month"] <= binome.plan_duration_months:
            raise ValidationError(f"Le mois du jalon est compris entre 1 et {binome.plan_duration_months}.")
        if binome.milestones.count() >= MAX_MILESTONES:
            raise ValidationError(f"{MAX_MILESTONES} jalons au plus.")
        milestone = BinomeMilestone.objects.create(
            binome=binome, title=data["title"].strip(), description=_clean_text(data.get("description"), 3000), month=data["month"]
        )
        _event(binome, admin_id, "milestone_add", f"Jalon ajouté au plan de compagnonnage : « {milestone.title} » (mois {milestone.month}).")
        _audit(admin_id, binome, "milestone_add", after={"milestoneId": str(milestone.id), "month": milestone.month})
        binome.save(update_fields=["updated_at"])
    return admin_detail(binome.id)


def admin_update_milestone(admin_id, binome_id, milestone_id, data: dict) -> dict:
    with transaction.atomic():
        binome = _get(binome_id, lock=True)
        _require_active(binome)
        milestone = binome.milestones.filter(id=_parse(milestone_id)).first() if _parse(milestone_id) else None
        if milestone is None:
            raise NotFoundError("Jalon introuvable.")
        before = model_dict(milestone, only=("title", "month", "status"))
        if "title" in data:
            milestone.title = data["title"].strip()
        if "description" in data:
            milestone.description = _clean_text(data["description"], 3000)
        if "month" in data:
            if not 1 <= data["month"] <= (binome.plan_duration_months or PLAN_MAX_MONTHS):
                raise ValidationError(f"Le mois du jalon est compris entre 1 et {binome.plan_duration_months}.")
            milestone.month = data["month"]
        if "status" in data:
            milestone.status = data["status"]
            milestone.completed_on = (data.get("completed_on") or _today()) if data["status"] == MilestoneStatus.DONE else None
        milestone.save()
        label = MilestoneStatus(milestone.status).label.lower()
        _event(binome, admin_id, "milestone_update", f"Jalon « {milestone.title} » : {label}.")
        _audit(admin_id, binome, "milestone_update", before=before, after=model_dict(milestone, only=("title", "month", "status")))
        binome.save(update_fields=["updated_at"])
    return admin_detail(binome.id)


STEP_DATE_FIELD = {
    BinomeStep.IMMERSION: "immersion_started_at",
    BinomeStep.PME_CREATION: "pme_step_at",
    BinomeStep.SUBCONTRACTING: "subcontracting_step_at",
}


def admin_transition(admin_id, binome_id, action: str, comment: str | None) -> dict:
    """ADVANCE (etape suivante, ou achevement a l'etape 5), ABANDON (commentaire requis), COMMENT (message aux membres)."""
    comment = (comment or "").strip()
    if action in ("ABANDON", "COMMENT") and len(comment) < 5:
        raise ValidationError("Un commentaire est requis.")
    with transaction.atomic():
        binome = _get(binome_id, lock=True)
        if action == "COMMENT":
            _event(binome, admin_id, "comment", comment)
            _audit(admin_id, binome, "comment")
            binome.save(update_fields=["updated_at"])
            _notify(binome, f"Nouveau message sur votre binôme {binome.reference}", comment)
            return admin_detail(binome.id)
        _require_active(binome)
        before = {"step": binome.step, "status": binome.status}
        if action == "ABANDON":
            binome.status = BinomeStatus.ABANDONED
            binome.closed_at = _now()
            binome.save()
            _event(binome, admin_id, "abandoned", f"Parcours arrêté : {comment}")
            _audit(admin_id, binome, "abandon", before=before, after={"status": binome.status})
            _notify(binome, f"Binôme {binome.reference} : parcours arrêté", comment, email=True)
            return admin_detail(binome.id)
        missing = missing_for_next_step(binome)
        if missing:
            raise ConflictError("Étape incomplète : " + ", ".join(missing) + ".")
        if binome.step == BinomeStep.SUBCONTRACTING:
            binome.status = BinomeStatus.COMPLETED
            binome.closed_at = _now()
            message = "Contrat de sous-traitance signé : parcours d'incubation du binôme achevé."
            title = f"Binôme {binome.reference} : parcours achevé"
        else:
            binome.step = STEP_ORDER[STEP_ORDER.index(binome.step) + 1]
            setattr(binome, STEP_DATE_FIELD[binome.step], _now())
            message = f"Passage à l'étape « {BinomeStep(binome.step).label} »."
            title = STEP_TITLES[binome.step]
        binome.save()
        _event(binome, admin_id, "step", message + (f" {comment}" if comment else ""))
        _audit(admin_id, binome, "advance", before=before, after={"step": binome.step, "status": binome.status})
        _notify(binome, title, message + (f" {comment}" if comment else ""), email=True)
    return admin_detail(binome.id)
