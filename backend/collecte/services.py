"""
Services de la collecte citoyenne IAC : campagnes, brigades, synchronisation
hors ligne de l'application Flutter et calcul de l'IAC sur campagne recevable.

La synchronisation est idempotente : chaque formulaire porte un identifiant
genere par l'application (`clientSubmissionId`) ; un renvoi apres coupure
reseau rend le verdict deja enregistre au lieu de creer un doublon.
"""
from datetime import UTC, timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone

from arbitrage.models import EntityKind, Evaluation, EvaluationStatus, GridCode
from arbitrage.services import _finalize, active_thresholds, get_entity_for, published_grid
from collecte import engine
from collecte.models import Campaign, SurveyorAssignment, SurveyPhoto, SurveySubmission
from core.audit import write_audit_log
from core.crypto import sha256_hex
from core.enums import DocumentConfidentiality
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.storage import detect_mime
from documents.services import upload_document

MAX_SYNC_BATCH = 50
PHOTO_MIME_TYPES = {"image/jpeg", "image/png"}


def rules_for(campaign: Campaign) -> engine.CampaignRules:
    return engine.CampaignRules(
        polygon=campaign.polygon,
        chefferies=tuple(campaign.chefferies),
        min_households=campaign.min_households,
        min_chefferies=campaign.min_chefferies,
        max_gps_accuracy_m=Decimal(str(campaign.max_gps_accuracy_m)),
        max_clock_skew=timedelta(minutes=campaign.max_clock_skew_minutes),
        min_photos=campaign.min_photos,
    )


def survey_questions() -> list[dict]:
    """Criteres IAC notes par les menages (AC1.3 vient du sondage USSD)."""
    grid = published_grid(GridCode.IAC)
    return [
        {"ref": c.ref, "pillar": c.pillar.code, "label": c.label, "scale": c.scale}
        for c in grid.criteria.select_related("pillar").order_by("order")
        if c.ref != engine.USSD_CRITERION
    ]


def _validate_polygon(polygon: dict) -> None:
    from shapely.geometry import shape

    try:
        geom = shape(polygon)
    except Exception as exc:
        raise ValidationError("Polygone GeoJSON invalide.") from exc
    if geom.geom_type != "Polygon" or not geom.is_valid or geom.area == 0:
        raise ValidationError("Le perimetre doit etre un polygone GeoJSON valide (coordonnees [longitude, latitude]).")


# --- Campagnes -----------------------------------------------------------------------


def create_campaign(auth: AuthContext, data: dict) -> Campaign:
    if not auth.has("collecte:manage"):
        raise ForbiddenError()
    entity = get_entity_for(auth, data.pop("entity_id"))
    if entity.kind != EntityKind.PRINCIPAL:
        raise ValidationError("Une campagne IAC porte sur la concession d'un donneur d'ordre.")
    _validate_polygon(data["polygon"])
    campaign = Campaign.objects.create(entity=entity, created_by_id=auth.user_id, **data)
    write_audit_log(user_id=auth.user_id, action="collecte.campaign_created", resource_type="Campaign", resource_id=campaign.id)
    return campaign


def campaigns_for(auth: AuthContext):
    qs = Campaign.objects.select_related("entity").order_by("-created_at")
    if auth.has("collecte:manage") or auth.has("arbitrage:read-all"):
        return qs
    if auth.has("collecte:submit"):
        return qs.filter(status=Campaign.Status.OPEN, assignments__surveyor_id=auth.user_id)
    return qs.filter(entity__owner_id=auth.user_id)


def get_campaign_for(auth: AuthContext, campaign_id) -> Campaign:
    campaign = campaigns_for(auth).filter(id=campaign_id).first() if _is_uuid(campaign_id) else None
    if not campaign:
        raise NotFoundError("Campagne introuvable.")
    return campaign


def _is_uuid(value) -> bool:
    import uuid

    try:
        uuid.UUID(str(value))
    except ValueError:
        return False
    return True


def set_campaign_status(auth: AuthContext, campaign_id, status: str) -> Campaign:
    if not auth.has("collecte:manage"):
        raise ForbiddenError()
    campaign = get_campaign_for(auth, campaign_id)
    allowed = {Campaign.Status.DRAFT: {Campaign.Status.OPEN}, Campaign.Status.OPEN: {Campaign.Status.CLOSED}}
    if status not in allowed.get(campaign.status, set()):
        raise ConflictError(f"Transition {campaign.status} → {status} impossible.")
    campaign.status = status
    if status == Campaign.Status.CLOSED:
        campaign.closed_at = timezone.now()
    campaign.save(update_fields=["status", "closed_at"])
    write_audit_log(
        user_id=auth.user_id, action="collecte.campaign_status", resource_type="Campaign", resource_id=campaign.id, after={"status": status}
    )
    return campaign


def assign_surveyor(auth: AuthContext, campaign_id, surveyor_id) -> SurveyorAssignment:
    if not auth.has("collecte:manage"):
        raise ForbiddenError()
    campaign = get_campaign_for(auth, campaign_id)
    from accounts.models import UserRoleAssignment

    if not UserRoleAssignment.objects.filter(user_id=surveyor_id, role="FIELD_SURVEYOR").exists():
        raise ValidationError("Le compte n'a pas le role d'enqueteur de brigade.")
    try:
        with transaction.atomic():
            assignment = SurveyorAssignment.objects.create(campaign=campaign, surveyor_id=surveyor_id)
    except IntegrityError as exc:
        raise ConflictError("Enqueteur deja affecte a cette campagne.") from exc
    write_audit_log(user_id=auth.user_id, action="collecte.surveyor_assigned", resource_type="Campaign", resource_id=campaign.id)
    return assignment


def campaign_progress(campaign: Campaign) -> dict:
    accepted = list(
        campaign.submissions.filter(status=SurveySubmission.Status.ACCEPTED).values_list("household_id", "chefferie")
    )
    q = engine.quorum(accepted, rules_for(campaign))
    votes = campaign.ussd_votes.aggregate(total=Count("id"), favorable=Count("id", filter=Q(favorable=True)))
    percent, points = engine.ussd_points(votes["favorable"], votes["total"])
    return {
        "households": q.households,
        "chefferies": q.chefferies,
        "quorumReached": q.reached,
        "missing": q.missing,
        "rejected": campaign.submissions.filter(status=SurveySubmission.Status.REJECTED).count(),
        "ussd": {"votes": votes["total"], "favorable": votes["favorable"], "favorablePercent": percent, "ac13Points": points},
    }


# --- Application des brigades ----------------------------------------------------------


def _assert_assigned(auth: AuthContext, campaign: Campaign) -> None:
    if not SurveyorAssignment.objects.filter(campaign=campaign, surveyor_id=auth.user_id).exists():
        raise ForbiddenError("Vous n'etes pas affecte a cette campagne.")


def upload_photo(auth: AuthContext, data: bytes, original_name: str) -> SurveyPhoto:
    if not auth.has("collecte:submit"):
        raise ForbiddenError()
    if detect_mime(data) not in PHOTO_MIME_TYPES:
        raise ValidationError("Seules les photos JPEG ou PNG sont acceptees.")
    original_hash = sha256_hex(data)
    document = upload_document(data, original_name, auth.user_id, DocumentConfidentiality.CONFIDENTIAL)
    return SurveyPhoto.objects.create(document=document, surveyor_id=auth.user_id, original_sha256=original_hash)


def canonical_submission(item: dict) -> str:
    """Chaine canonique signee par l'application (memes champs, meme ordre, cote Dart)."""
    answers = ",".join(f"{k}={item['answers'][k]}" for k in sorted(item["answers"]))
    return "|".join(
        [
            str(item["client_submission_id"]),
            str(item["campaign_id"]),
            item["household_id"],
            item["chefferie"],
            f"{Decimal(str(item['latitude'])):.6f}",
            f"{Decimal(str(item['longitude'])):.6f}",
            f"{Decimal(str(item['gps_accuracy_m'])):.2f}",
            item["device_captured_at"].astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            answers,
            ",".join(sorted(item.get("photo_hashes") or [])),
        ]
    )


def _submission_result(sub: SurveySubmission, duplicate: bool = False) -> dict:
    return {
        "clientSubmissionId": str(sub.client_submission_id),
        "id": str(sub.id),
        "status": sub.status,
        "reasons": sub.rejection_reasons,
        "alreadyReceived": duplicate,
    }


def sync_submissions(auth: AuthContext, items: list[dict]) -> list[dict]:
    if not auth.has("collecte:submit"):
        raise ForbiddenError()
    if len(items) > MAX_SYNC_BATCH:
        raise ValidationError(f"Au plus {MAX_SYNC_BATCH} formulaires par synchronisation.")
    return [_sync_one(auth, item) for item in items]


def _position_duplicate(campaign: Campaign, item: dict) -> bool:
    radius = Decimal(str(campaign.duplicate_radius_m))
    if radius <= 0:
        return False
    lat, lon = Decimal(str(item["latitude"])), Decimal(str(item["longitude"]))
    # Prefiltre par boite englobante (1 degre de latitude ~ 111 km), puis distance exacte.
    delta = radius / Decimal("100000")
    nearby = campaign.submissions.filter(
        status=SurveySubmission.Status.ACCEPTED,
        chefferie=item["chefferie"],
        latitude__range=(lat - delta, lat + delta),
        longitude__range=(lon - delta, lon + delta),
    ).values_list("latitude", "longitude")
    return any(engine.distance_m(lat, lon, a, b) < float(radius) for a, b in nearby)


def _sync_one(auth: AuthContext, item: dict) -> dict:
    existing = SurveySubmission.objects.filter(client_submission_id=item["client_submission_id"]).first()
    if existing:
        if str(existing.surveyor_id) != auth.user_id:
            raise ConflictError("Identifiant de formulaire deja utilise.")
        return _submission_result(existing, duplicate=True)

    # Par affectation et quel que soit le statut : un formulaire saisi hors ligne pendant que la
    # campagne se fermait doit recevoir un verdict (« campagne fermee »), pas une 404 sans fin.
    campaign = Campaign.objects.filter(id=item["campaign_id"], assignments__surveyor_id=auth.user_id).first()
    if not campaign:
        raise NotFoundError("Campagne introuvable.")
    now = timezone.now()
    with transaction.atomic():
        # Verrou de campagne : deux synchronisations simultanees ne comptent pas deux fois le meme menage.
        Campaign.objects.select_for_update().filter(id=campaign.id).first()
        photos = list(
            SurveyPhoto.objects.select_related("document").filter(id__in=item.get("photo_ids") or [], surveyor_id=auth.user_id)
        )
        reasons: list[str] = []
        if campaign.status != Campaign.Status.OPEN:
            reasons.append("Campagne fermee : formulaire recu hors periode de collecte.")
        if len(photos) != len(set(map(str, item.get("photo_ids") or []))):
            reasons.append("Photo inconnue ou prise par un autre enqueteur.")
        if any(SurveySubmission.objects.filter(photos=p.document).exists() for p in photos):
            reasons.append("Photo deja rattachee a un autre formulaire.")
        client_hashes = sorted(item.get("photo_hashes") or [])
        if client_hashes != sorted(p.original_sha256 for p in photos):
            reasons.append("Empreintes des photos incoherentes avec les fichiers recus.")
        content_hash = sha256_hex(canonical_submission(item))
        if item.get("content_hash") and item["content_hash"] != content_hash:
            reasons.append("Empreinte du formulaire incoherente : contenu modifie apres la saisie.")

        expected = {q["ref"] for q in survey_questions()}
        check = engine.check_submission(
            rules_for(campaign),
            latitude=Decimal(str(item["latitude"])),
            longitude=Decimal(str(item["longitude"])),
            accuracy_m=Decimal(str(item["gps_accuracy_m"])),
            device_captured_at=item["device_captured_at"],
            server_received_at=now,
            chefferie=item["chefferie"],
            photo_count=len(photos),
            answers=item["answers"],
            expected_refs=expected,
            household_already_counted=campaign.submissions.filter(
                household_id=item["household_id"], status=SurveySubmission.Status.ACCEPTED
            ).exists(),
            position_duplicate=_position_duplicate(campaign, item),
            informed_consent=bool(item.get("informed_consent")),
        )
        reasons.extend(check.reasons)
        submission = SurveySubmission.objects.create(
            client_submission_id=item["client_submission_id"],
            campaign=campaign,
            surveyor_id=auth.user_id,
            household_id=item["household_id"],
            chefferie=item["chefferie"],
            latitude=item["latitude"],
            longitude=item["longitude"],
            gps_accuracy_m=item["gps_accuracy_m"],
            device_captured_at=item["device_captured_at"],
            server_received_at=now,
            answers=item["answers"],
            informed_consent=bool(item.get("informed_consent")),
            content_hash=content_hash,
            photo_hashes=client_hashes,
            status=SurveySubmission.Status.REJECTED if reasons else SurveySubmission.Status.ACCEPTED,
            rejection_reasons=reasons,
        )
        submission.photos.set([p.document for p in photos])
        write_audit_log(
            user_id=auth.user_id,
            action="collecte.submission_received",
            resource_type="SurveySubmission",
            resource_id=submission.id,
            # Empreintes du formulaire et de chaque photo dans le journal chaine (MoU tableau 12).
            after={"status": submission.status, "hash": content_hash, "photoHashes": client_hashes},
        )
    return _submission_result(submission)


# --- Calcul de l'IAC ---------------------------------------------------------------------


@transaction.atomic
def compute_iac(auth: AuthContext, campaign_id) -> Evaluation:
    if not (auth.has("collecte:manage") or auth.has("arbitrage:decide")):
        raise ForbiddenError()
    campaign = get_campaign_for(auth, campaign_id)
    if campaign.status != Campaign.Status.CLOSED:
        raise ConflictError("La campagne doit etre close avant le calcul de l'IAC.")
    progress = campaign_progress(campaign)
    if not progress["quorumReached"]:
        raise ConflictError("Campagne non recevable : " + ", ".join(progress["missing"]) + ".")
    if Evaluation.objects.filter(campaign=campaign).exclude(status=EvaluationStatus.SUPERSEDED).exists():
        raise ConflictError("L'IAC de cette campagne a deja ete calcule.")

    grid = published_grid(GridCode.IAC)
    criteria = {c.ref: c for c in grid.criteria.all()}
    answers = list(campaign.submissions.filter(status=SurveySubmission.Status.ACCEPTED).values_list("answers", flat=True))
    scores = engine.iac_scores(
        {ref: c.max_points for ref, c in criteria.items()},
        answers,
        progress["ussd"]["favorable"],
        progress["ussd"]["votes"],
    )
    evaluation = Evaluation.objects.create(
        entity=campaign.entity, grid=grid, period=campaign.period, campaign=campaign, created_by_id=auth.user_id
    )
    from arbitrage.models import CriterionScore

    CriterionScore.objects.bulk_create(
        [CriterionScore(evaluation=evaluation, criterion=criteria[ref], score=value) for ref, value in scores.items()]
    )
    from arbitrage import engine as arb_engine

    _finalize(evaluation, arb_engine.Thresholds.from_model(active_thresholds()))
    evaluation.status = EvaluationStatus.SUBMITTED
    evaluation.submitted_at = timezone.now()
    evaluation.save()
    write_audit_log(
        user_id=auth.user_id,
        action="collecte.iac_computed",
        resource_type="Evaluation",
        resource_id=evaluation.id,
        after={"campaignId": str(campaign.id), "total": str(evaluation.total_score), "households": progress["households"]},
    )
    return evaluation
