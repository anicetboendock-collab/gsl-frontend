"""
Services de l'assistant plan d'affaires : brouillon enregistré après chaque réponse, reprise, calculs serveur,
mode accompagné, pièces jointes, aide à la rédaction (désactivée), finalisation, PDF, étude par GCL.

Propriété : un fidèle ne voit que SES plans (404 pour tout autre identifiant : on ne révèle pas l'existence d'un
plan d'un autre compte). L'équipe GCL chargée de l'étude lit les plans par la permission `dcl-assistant:review`.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import json
from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.module_loading import import_string

from accounts.models import User
from core.audit import write_audit_log
from core.crypto import decrypt_text, encrypt_text
from core.enums import NotificationChannel, NotificationType
from core.errors import CodedError, ConflictError, NotFoundError, ValidationError
from dcl_assistant import catalog, formulas, params, questionnaire, rewording, similarity
from dcl_assistant import pdf as plan_pdf
from dcl_assistant import plan as plan_doc
from dcl_assistant.locales import DEFAULT_LANGUAGE, available_languages, t, texts
from dcl_assistant.models import (
    Accompaniment,
    AttachmentSlot,
    BusinessPlan,
    Metier,
    PlanAttachment,
    PlanReview,
    PlanRevision,
    PlanStatus,
    Rewording,
    RewordingStatus,
)
from documents.models import Document
from notifications.services import enqueue_notification

MAX_ATTACHMENTS = 10
# Page de l'assistant dans l'espace du fidèle (front).
PLAN_PATH = "/foi-et-prosperite/espace/plan-affaires"
REMARK_SECTIONS = tuple(str(n) for n in range(1, 11)) + ("fiche",)


# --- Chiffrement ---------------------------------------------------------------------------------------


def seal(value) -> str:
    if value in (None, "", {}, []):
        return ""
    return encrypt_text(json.dumps(value, ensure_ascii=False, sort_keys=True))


def unseal(cipher: str, default=None):
    if not cipher:
        return default
    return json.loads(decrypt_text(cipher))


def answers_of(plan: BusinessPlan) -> dict:
    return unseal(plan.answers_sealed, {}) or {}


def _canonical_hash(value) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), default=str).encode()).hexdigest()


# --- Calculs ---------------------------------------------------------------------------------------------


def compute(answers: dict, language: str | None = None, current_params: dict | None = None) -> dict:
    currency = answers.get("devise") or "USD"
    return formulas.compute(
        questionnaire.formula_inputs(answers),
        params.formula_params(currency, current_params),
        questionnaire.calc_templates(language),
    )


def public_params(current: dict | None = None) -> dict:
    v = current or params.values()
    return {
        "montant_min_usd": v["montant_min_usd"],
        "montant_max_usd": v["montant_max_usd"],
        "taux_cdf_usd": v["taux_cdf_usd"],
        "ecart_prix_pct": v["ecart_prix_pct"],
        "arrondi_fonds_roulement_usd": v["arrondi_fonds_roulement_usd"],
        "arrondi_fonds_roulement_cdf": v["arrondi_fonds_roulement_cdf"],
        "fourchette_bloquante": v["fourchette_bloquante"],
    }


def _community(user_id) -> str | None:
    """Communauté déclarée par le fidèle : fournie par le module Foi et Prospérité (`DCL_ASSISTANT_COMMUNITY_RESOLVER`)."""
    path = getattr(settings, "DCL_ASSISTANT_COMMUNITY_RESOLVER", "")
    if not path:
        return None
    try:
        return import_string(path)(user_id)
    except Exception:  # noqa: BLE001 - un module absent ou en erreur ne bloque jamais l'assistant
        return None


def _language(value: str | None) -> str:
    return value if value in available_languages() else DEFAULT_LANGUAGE


# --- Définition -------------------------------------------------------------------------------------------


def definition(language: str | None) -> dict:
    lang = _language(language)
    current = params.values()
    tx = texts(lang)
    return {
        "language": lang,
        "languages": available_languages(),
        "assistant_texts": {
            k: v for k, v in tx.items() if k.split(".")[0] in ("assistant", "amount", "calc", "alert", "accomp", "rules", "exemple")
        },
        "questionnaire": questionnaire.definition(lang, current),
        "catalogue": catalog.catalogue(),
        "parameters": public_params(current),
        "rewording_enabled": rewording.enabled(),
    }


# --- Brouillon --------------------------------------------------------------------------------------------


def _own(user_id, plan_id, *, lock=False) -> BusinessPlan:
    qs = BusinessPlan.objects.select_for_update() if lock else BusinessPlan.objects
    plan = qs.filter(id=plan_id, owner_id=user_id).first()
    if plan is None:
        raise NotFoundError("Plan d'affaires introuvable.")
    return plan


def _open_draft(user_id, *, lock=False) -> BusinessPlan | None:
    qs = BusinessPlan.objects.select_for_update() if lock else BusinessPlan.objects
    return qs.filter(owner_id=user_id, status=PlanStatus.DRAFT).first()


def _active_session(plan: BusinessPlan) -> Accompaniment | None:
    return plan.accompaniments.filter(ended_at__isnull=True).first()


def _reviews_for(plan: BusinessPlan) -> list[dict]:
    """Remarques « à retravailler » de l'analyste, section par section (version précédente du plan)."""
    source = plan if plan.status == PlanStatus.A_RETRAVAILLER else plan.previous_plan
    if source is None:
        return []
    return [
        {"id": str(r.id), "remarks": r.remarks, "created_at": r.created_at.isoformat(), "plan_version": source.version}
        for r in source.reviews.all()
    ]


def _attachments(plan: BusinessPlan) -> list[dict]:
    return [
        {
            "id": str(a.id),
            "slot": a.slot,
            "document_id": str(a.document_id),
            "name": a.document.original_name,
            "mime_type": a.document.mime_type,
            "created_at": a.created_at.isoformat(),
        }
        for a in plan.attachments.select_related("document").order_by("created_at")
    ]


def _rewordings(plan: BusinessPlan) -> list[dict]:
    return [
        {
            "id": str(r.id),
            "field": r.field,
            "original": unseal(r.original_sealed, ""),
            "proposal": unseal(r.proposal_sealed, ""),
            "status": r.status,
            "created_at": r.created_at.isoformat(),
            "decided_at": r.decided_at.isoformat() if r.decided_at else None,
        }
        for r in plan.rewordings.all()
    ]


def _session_dict(s: Accompaniment | None) -> dict | None:
    if s is None:
        return None
    return {
        "id": str(s.id),
        "accompanist_name": s.accompanist_name,
        "quality": s.quality,
        "is_relative": s.is_relative,
        "started_at": s.started_at.isoformat(),
        "ended_at": s.ended_at.isoformat() if s.ended_at else None,
        "approved_at": s.approved_at.isoformat() if s.approved_at else None,
        "answers_changed": s.answers_changed,
    }


def _document(plan: BusinessPlan, answers: dict, computed: dict, language: str) -> dict:
    when = plan.finalized_at or timezone.now()
    return plan_doc.build(
        answers,
        computed,
        owner_name=plan.owner.full_name,
        community=_community(plan.owner_id),
        date_iso=timezone.localtime(when).date().isoformat(),
        language=language,
    )


def plan_state(plan: BusinessPlan, *, include_document: bool = True) -> dict:
    answers = answers_of(plan)
    lang = plan.language
    current = params.values()
    computed = plan.computed if plan.status != PlanStatus.DRAFT and plan.computed else compute(answers, lang, current)
    missing = questionnaire.missing(answers, computed, current, lang) if plan.status == PlanStatus.DRAFT else []
    session = _active_session(plan)
    visible_answers = {k: v for k, v in answers.items() if not k.startswith("_")}
    return {
        "id": str(plan.id),
        "status": plan.status,
        "version": plan.version,
        "previous_plan_id": str(plan.previous_plan_id) if plan.previous_plan_id else None,
        "language": lang,
        "current_step": plan.current_step,
        "current_question": plan.current_question,
        "progress": questionnaire.progress(answers, plan.engagements or {}),
        "answers": visible_answers,
        "approved_reformulations": answers.get(plan_doc.REFORMULATIONS_KEY) or {},
        "plan_computed": computed,
        "missing": missing,
        "warnings": questionnaire.warnings(answers, computed, lang),
        "engagements": plan.engagements or {},
        "proposed_milestones": questionnaire.proposed_milestones(answers.get("date_demarrage")),
        "accompaniment": _session_dict(session),
        "accompaniments_count": plan.accompaniments.count(),
        "attachments": _attachments(plan),
        "rewordings": _rewordings(plan),
        "reviews": _reviews_for(plan),
        "editable": plan.status == PlanStatus.DRAFT,
        "can_finalize": plan.status == PlanStatus.DRAFT and not missing and session is None,
        "finalized_at": plan.finalized_at.isoformat() if plan.finalized_at else None,
        "reference": plan_doc.reference(plan.id),
        "content_hash": plan.content_hash or None,
        "linked_project_ref": plan.linked_project_ref or None,
        "pdf_path": f"/plans-affaires/{plan.id}/pdf",
        "document": _document(plan, answers, computed, lang) if include_document else None,
        "created_at": plan.created_at.isoformat(),
        "updated_at": plan.updated_at.isoformat(),
    }


def my_draft(user_id) -> dict:
    plan = _open_draft(user_id)
    if plan is None:
        return {"status": "NOT_STARTED", "plan": None, "latest_plan_id": _latest_plan_id(user_id)}
    return {"status": plan.status, "plan": plan_state(plan), "latest_plan_id": str(plan.id)}


def _latest_plan_id(user_id) -> str | None:
    plan = BusinessPlan.objects.filter(owner_id=user_id).order_by("-created_at").first()
    return str(plan.id) if plan else None


def _create_draft(user_id, *, language: str, previous: BusinessPlan | None = None, answers: dict | None = None) -> BusinessPlan:
    try:
        with transaction.atomic():
            plan = BusinessPlan.objects.create(
                owner_id=user_id,
                language=language,
                previous_plan=previous,
                version=(previous.version + 1) if previous else 1,
                answers_sealed=seal(answers or {}),
                currency=(answers or {}).get("devise") or "USD",
                metier_code=(answers or {}).get("metier_code") or "",
            )
    except IntegrityError as exc:
        raise ConflictError("Vous avez déjà un plan d'affaires en cours de rédaction.") from exc
    write_audit_log(
        user_id=user_id,
        action="dcl_assistant.plan_create",
        resource_type="BusinessPlan",
        resource_id=plan.id,
        after={"version": plan.version, "previousPlanId": str(previous.id) if previous else None},
    )
    return plan


def save_draft(user_id, data: dict) -> dict:
    """
    Enregistrement automatique après chaque réponse : seules les réponses envoyées changent (null efface).
    Crée le brouillon au premier appel ; enregistre la position (reprise) ; journalise chaque modification
    dans l'historique, rattachée à la séance d'accompagnement en cours.
    """
    incoming = data.get("answers") or {}
    if not isinstance(incoming, dict):
        raise ValidationError("Réponses attendues sous forme d'objet.")
    current = params.values()
    codes = catalog.active_codes()
    cleaned = {key: questionnaire.clean_value(key, value, metier_codes=codes, parameters=current) for key, value in incoming.items()}
    with transaction.atomic():
        plan = _open_draft(user_id, lock=True)
        if plan is None:
            plan = _create_draft(user_id, language=_language(data.get("language")))
            plan = BusinessPlan.objects.select_for_update().get(id=plan.id)
        answers = answers_of(plan)
        changed = [k for k, v in cleaned.items() if answers.get(k) != v]
        for key in changed:
            if cleaned[key] in (None, "", [], {}):
                answers.pop(key, None)
            else:
                answers[key] = cleaned[key]
        if "metier_code" in changed and answers.get("metier_code") not in (None, questionnaire.AUTRE_METIER):
            metier = Metier.objects.filter(code=answers["metier_code"]).first()
            if metier:
                changed += questionnaire.prefill_from_metier(answers, metier)
        if "step" in data and data["step"] is not None:
            plan.current_step = data["step"]
        if "question" in data and data["question"] is not None:
            plan.current_question = data["question"]
        if data.get("language"):
            plan.language = _language(data["language"])
        computed = compute(answers, plan.language, current)
        plan.answers_sealed = seal(answers)
        plan.computed = computed
        plan.currency = answers.get("devise") or "USD"
        plan.metier_code = answers.get("metier_code") or ""
        plan.progress = questionnaire.progress(answers, plan.engagements or {})["percent"]
        _store_key_figures(plan, answers, computed)
        plan.save()
        if changed:
            session = _active_session(plan)
            PlanRevision.objects.create(
                plan=plan,
                author_id=user_id,
                accompaniment=session,
                step=plan.current_step,
                keys=sorted(set(changed)),
                values_sealed=seal({k: answers.get(k) for k in set(changed)}),
            )
            if session:
                Accompaniment.objects.filter(id=session.id).update(answers_changed=session.answers_changed + len(set(changed)))
    return {"status": plan.status, "plan": plan_state(plan), "latest_plan_id": str(plan.id)}


def _store_key_figures(plan: BusinessPlan, answers: dict, computed: dict) -> None:
    need = computed.get("besoin") or {}
    band = computed.get("fourchette") or {}
    plan.requested_amount = Decimal(str(need.get("montant_demande") or 0))
    usd = band.get("montant_demande_usd")
    plan.requested_amount_usd = None if usd is None else Decimal(str(usd))
    plan.amount_band = band.get("statut") or ""
    plan.jobs_created = answers.get("emplois_total")


# --- Mode accompagné (section 7) ----------------------------------------------------------------------------


def start_accompaniment(user_id, data: dict) -> dict:
    if not data.get("free_help_acknowledged"):
        raise ValidationError(t("accomp.rule4"))
    with transaction.atomic():
        plan = _open_draft(user_id, lock=True)
        if plan is None:
            plan = _create_draft(user_id, language=DEFAULT_LANGUAGE)
        if _active_session(plan):
            raise ConflictError("Une séance d'accompagnement est déjà en cours.")
        contact = (data.get("contact") or "").strip()
        linked = None
        if contact and "@" in contact:
            # Compte GCL de l'accompagnateur, s'il en a un : rattaché au dossier, jamais révélé au fidèle.
            linked = User.objects.filter(email=contact.lower()).exclude(id=user_id).first()
        if linked is None and data.get("accompanist_email"):
            linked = User.objects.filter(email=str(data["accompanist_email"]).lower()).exclude(id=user_id).first()
        session = Accompaniment.objects.create(
            plan=plan,
            accompanist_name=data["accompanist_name"].strip(),
            quality=data["quality"],
            contact_sealed=seal(contact) if contact else "",
            accompanist_user=linked,
            is_relative=bool(data.get("is_relative")),
            free_help_acknowledged=True,
        )
        write_audit_log(
            user_id=user_id,
            action="dcl_assistant.accompaniment_start",
            resource_type="BusinessPlan",
            resource_id=plan.id,
            after={"accompanimentId": str(session.id), "quality": session.quality, "isRelative": session.is_relative},
        )
    return {"status": plan.status, "plan": plan_state(plan), "latest_plan_id": str(plan.id)}


def end_accompaniment(user_id, approved: bool) -> dict:
    """Le fidèle approuve les réponses de la séance (« les réponses restent celles du fidèle ») avant de la clore."""
    if not approved:
        raise ValidationError("Relisez les réponses de la séance et confirmez qu’elles sont bien les vôtres.")
    with transaction.atomic():
        plan = _open_draft(user_id, lock=True)
        session = _active_session(plan) if plan else None
        if session is None:
            raise ConflictError("Aucune séance d'accompagnement en cours.")
        now = timezone.now()
        session.ended_at = now
        session.approved_at = now
        session.save(update_fields=["ended_at", "approved_at"])
        write_audit_log(
            user_id=user_id,
            action="dcl_assistant.accompaniment_approve",
            resource_type="BusinessPlan",
            resource_id=plan.id,
            after={"accompanimentId": str(session.id), "answersChanged": session.answers_changed},
        )
    return {"status": plan.status, "plan": plan_state(plan), "latest_plan_id": str(plan.id)}


# --- Pièces jointes ------------------------------------------------------------------------------------------


def attach(user_id, document_id, slot: str) -> dict:
    if slot not in AttachmentSlot.values:
        raise ValidationError("Rubrique de pièce inconnue.")
    with transaction.atomic():
        plan = _open_draft(user_id, lock=True)
        if plan is None:
            raise ConflictError("Commencez votre plan avant de joindre une pièce.")
        document = Document.objects.filter(id=document_id, owner_id=user_id).first()
        if document is None:
            raise ValidationError("Document introuvable ou déposé par un autre compte.")
        if document.scan_status in ("INFECTED", "SCAN_ERROR"):
            raise ValidationError("Ce document a été bloqué par l'analyse antivirale.")
        if plan.attachments.count() >= MAX_ATTACHMENTS:
            raise ValidationError(f"{MAX_ATTACHMENTS} pièces au plus par plan.")
        PlanAttachment.objects.get_or_create(plan=plan, document=document, defaults={"slot": slot})
        write_audit_log(
            user_id=user_id,
            action="dcl_assistant.attachment_add",
            resource_type="BusinessPlan",
            resource_id=plan.id,
            after={"documentId": str(document.id), "slot": slot},
        )
    return {"status": plan.status, "plan": plan_state(plan), "latest_plan_id": str(plan.id)}


def detach(user_id, link_id) -> dict:
    with transaction.atomic():
        plan = _open_draft(user_id, lock=True)
        link = plan.attachments.filter(id=link_id).first() if plan else None
        if link is None:
            raise NotFoundError("Pièce introuvable.")
        link.delete()
        write_audit_log(
            user_id=user_id,
            action="dcl_assistant.attachment_remove",
            resource_type="BusinessPlan",
            resource_id=plan.id,
            after={"linkId": str(link_id)},
        )
    return {"status": plan.status, "plan": plan_state(plan), "latest_plan_id": str(plan.id)}


# --- Aide automatique à la rédaction (section 8.1, désactivée par défaut) ---------------------------------


def propose_rewording(user_id, field: str) -> dict:
    if field not in questionnaire.REWORDABLE_FIELDS:
        raise ValidationError("Cette réponse ne peut pas être reformulée.")
    backend = rewording.get_backend()  # 409 tant que la fonction n'est pas activée
    with transaction.atomic():
        plan = _open_draft(user_id, lock=True)
        answers = answers_of(plan) if plan else {}
        original = answers.get(field)
        if not original:
            raise ValidationError("Répondez d’abord à la question : il n’y a rien à reformuler.")
        proposal = (backend.reformulate(original, field=field, language=plan.language) or "").strip()
        max_length = questionnaire.FIELDS[field].max_length
        if not proposal or proposal == original or (max_length and len(proposal) > max_length):
            raise ConflictError("Aucune reformulation utile n'a été proposée pour cette réponse.")
        if rewording.invents_numbers(original, proposal):
            raise ConflictError("La reformulation proposée ajoutait un chiffre absent de votre réponse : elle a été écartée.")
        Rewording.objects.create(
            plan=plan,
            field=field,
            original_sealed=seal(original),
            proposal_sealed=seal(proposal),
            original_hash=plan_doc.text_hash(original),
            backend=getattr(backend, "name", type(backend).__name__),
        )
    return {"status": plan.status, "plan": plan_state(plan), "latest_plan_id": str(plan.id)}


def decide_rewording(user_id, rewording_id, accepted: bool) -> dict:
    with transaction.atomic():
        plan = _open_draft(user_id, lock=True)
        proposal = plan.rewordings.filter(id=rewording_id, status=RewordingStatus.PROPOSEE).first() if plan else None
        if proposal is None:
            raise NotFoundError("Reformulation introuvable.")
        answers = answers_of(plan)
        proposal.status = RewordingStatus.ACCEPTEE if accepted else RewordingStatus.REFUSEE
        proposal.decided_at = timezone.now()
        proposal.save(update_fields=["status", "decided_at"])
        if accepted:
            if plan_doc.text_hash(answers.get(proposal.field)) != proposal.original_hash:
                raise ConflictError("Votre réponse a changé depuis cette proposition : demandez une nouvelle reformulation.")
            approved = answers.setdefault(plan_doc.REFORMULATIONS_KEY, {})
            approved[proposal.field] = {
                "text": unseal(proposal.proposal_sealed, ""),
                "source_hash": proposal.original_hash,
                "rewording_id": str(proposal.id),
            }
            plan.answers_sealed = seal(answers)
            plan.save(update_fields=["answers_sealed", "updated_at"])
            PlanRevision.objects.create(
                plan=plan,
                author_id=user_id,
                accompaniment=_active_session(plan),
                step=plan.current_step,
                keys=[proposal.field],
                values_sealed=seal({"reformulation": approved[proposal.field]["text"]}),
                kind="rewording",
            )
    return {"status": plan.status, "plan": plan_state(plan), "latest_plan_id": str(plan.id)}


# --- Finalisation ---------------------------------------------------------------------------------------------


def finalize(user_id, engagements: dict) -> dict:
    with transaction.atomic():
        plan = _open_draft(user_id, lock=True)
        if plan is None:
            raise ConflictError("Aucun plan d'affaires en cours de rédaction.")
        if _active_session(plan):
            raise ConflictError("Une séance d'accompagnement est en cours : approuvez ses réponses avant de finaliser votre plan.")
        clean_engagements = {k: bool(engagements.get(k)) for k in questionnaire.ENGAGEMENTS}
        answers = answers_of(plan)
        current = params.values()
        computed = compute(answers, plan.language, current)
        missing = questionnaire.missing(answers, computed, current, plan.language)
        if not all(clean_engagements.values()):
            missing.append({"step": 9, "question": "engagements", "field": "engagements", "message": t("final.2", plan.language)})
        if missing:
            raise CodedError(400, "PLAN_INCOMPLETE", "Votre plan n'est pas encore complet.", details={"missing": missing})
        now = timezone.now()
        plan.engagements = clean_engagements
        plan.computed = computed
        plan.status = PlanStatus.FINALISE
        plan.finalized_at = now
        plan.current_step = questionnaire.FINAL_STEP
        plan.progress = 100
        _store_key_figures(plan, answers, computed)
        plan.content_hash = _canonical_hash(
            {"answers": answers, "computed": computed, "engagements": clean_engagements, "version": plan.version}
        )
        plan.text_signature = similarity.signature(answers)
        plan.similar_plans = _similar(plan, current["seuil_similarite"])
        plan.save()
        if plan.previous_plan_id:
            BusinessPlan.objects.filter(id=plan.previous_plan_id, status=PlanStatus.FINALISE).update(status=PlanStatus.REMPLACE)
        write_audit_log(
            user_id=user_id,
            action="dcl_assistant.plan_finalize",
            resource_type="BusinessPlan",
            resource_id=plan.id,
            after={"version": plan.version, "contentHash": plan.content_hash, "similar": len(plan.similar_plans)},
        )
    return plan_state(plan)


def _similar(plan: BusinessPlan, threshold: float) -> list[dict]:
    """Plans finalisés d'AUTRES porteurs trop semblables ; le signalement est ajouté des deux côtés."""
    if not plan.text_signature:
        return []
    found = []
    others = (
        BusinessPlan.objects.filter(status__in=[PlanStatus.FINALISE, PlanStatus.A_RETRAVAILLER, PlanStatus.REMPLACE])
        .exclude(owner_id=plan.owner_id)
        .exclude(text_signature=[])
        .only("id", "text_signature", "similar_plans")
    )
    for other in others.iterator():
        score = similarity.similarity(plan.text_signature, other.text_signature)
        if score >= threshold:
            found.append({"plan_id": str(other.id), "score": round(score, 2)})
            entries = [e for e in other.similar_plans or [] if e.get("plan_id") != str(plan.id)]
            entries.append({"plan_id": str(plan.id), "score": round(score, 2)})
            BusinessPlan.objects.filter(id=other.id).update(similar_plans=entries)
    return sorted(found, key=lambda e: -e["score"])


def new_version(user_id, plan_id) -> dict:
    """Corriger un plan finalisé ou « à retravailler » : nouveau brouillon (version suivante), réponses reprises."""
    with transaction.atomic():
        source = _own(user_id, plan_id, lock=True)
        if source.status == PlanStatus.DRAFT:
            raise ConflictError("Ce plan est déjà en cours de rédaction.")
        if _open_draft(user_id):
            raise ConflictError("Vous avez déjà un plan d'affaires en cours de rédaction.")
        answers = answers_of(source)
        plan = _create_draft(user_id, language=source.language, previous=source, answers=answers)
        plan.computed = compute(answers, plan.language)
        plan.progress = questionnaire.progress(answers, {})["percent"]
        _store_key_figures(plan, answers, plan.computed)
        plan.save()
        for link in source.attachments.all():
            PlanAttachment.objects.create(plan=plan, document_id=link.document_id, slot=link.slot)
    return {"status": plan.status, "plan": plan_state(plan), "latest_plan_id": str(plan.id)}


# --- Lecture par le fidèle -------------------------------------------------------------------------------------


def _summary(plan: BusinessPlan) -> dict:
    answers = answers_of(plan)
    return {
        "id": str(plan.id),
        "status": plan.status,
        "version": plan.version,
        "project_name": answers.get("nom_projet"),
        "project_sentence": answers.get("phrase_projet"),
        "currency": plan.currency,
        "requested_amount": None if plan.requested_amount is None else float(plan.requested_amount),
        "requested_amount_usd": None if plan.requested_amount_usd is None else float(plan.requested_amount_usd),
        "amount_band": plan.amount_band or None,
        "jobs_created": plan.jobs_created,
        "progress": plan.progress,
        "finalized_at": plan.finalized_at.isoformat() if plan.finalized_at else None,
        "updated_at": plan.updated_at.isoformat(),
    }


def my_plans(user_id) -> list[dict]:
    return [_summary(p) for p in BusinessPlan.objects.filter(owner_id=user_id).order_by("-created_at")[:50]]


def my_plan(user_id, plan_id) -> dict:
    return plan_state(_own(user_id, plan_id))


def plan_pdf_bytes(plan: BusinessPlan) -> tuple[bytes, str]:
    answers = answers_of(plan)
    computed = plan.computed if plan.status != PlanStatus.DRAFT and plan.computed else compute(answers, plan.language)
    document = _document(plan, answers, computed, plan.language)
    content = plan_pdf.build_pdf(
        document, plan_id=str(plan.id), version=plan.version, content_hash=plan.content_hash, draft=plan.status == PlanStatus.DRAFT
    )
    return content, plan_pdf.filename(document, plan.version)


def my_pdf(user_id, plan_id) -> tuple[bytes, str]:
    plan = _own(user_id, plan_id)
    return plan_pdf_bytes(plan)


# --- Étude GCL (section 8.2) ------------------------------------------------------------------------------------


def _admin_plan(plan_id) -> BusinessPlan:
    plan = BusinessPlan.objects.select_related("owner").filter(id=plan_id).first()
    if plan is None:
        raise NotFoundError("Plan d'affaires introuvable.")
    return plan


def admin_list(*, status: str | None = None) -> list[dict]:
    qs = BusinessPlan.objects.select_related("owner").exclude(status=PlanStatus.DRAFT)
    if status:
        qs = BusinessPlan.objects.select_related("owner").filter(status=status)
    out = []
    for plan in qs.order_by("-finalized_at", "-updated_at")[:500]:
        item = _summary(plan)
        item.update(
            {
                "owner_name": plan.owner.full_name,
                "similar_count": len(plan.similar_plans or []),
                "linked_project_ref": plan.linked_project_ref or None,
            }
        )
        out.append(item)
    return out


def admin_detail(plan_id, actor_id) -> dict:
    plan = _admin_plan(plan_id)
    state = plan_state(plan)
    revisions = [
        {
            "id": str(r.id),
            "created_at": r.created_at.isoformat(),
            "step": r.step,
            "kind": r.kind,
            "keys": r.keys,
            "values": unseal(r.values_sealed, {}),
            "author_id": str(r.author_id) if r.author_id else None,
            "accompaniment_id": str(r.accompaniment_id) if r.accompaniment_id else None,
        }
        for r in plan.revisions.all()
    ]
    accompaniments = [
        {
            **_session_dict(s),
            "contact": unseal(s.contact_sealed, None),
            "accompanist_user_id": str(s.accompanist_user_id) if s.accompanist_user_id else None,
            "free_help_acknowledged": s.free_help_acknowledged,
        }
        for s in plan.accompaniments.all()
    ]
    write_audit_log(user_id=actor_id, action="dcl_assistant.plan_read", resource_type="BusinessPlan", resource_id=plan.id)
    return {
        **state,
        "owner": {"id": str(plan.owner_id), "full_name": plan.owner.full_name, "email": plan.owner.email},
        "raw_answers": answers_of(plan),
        "revisions": revisions,
        "accompaniments": accompaniments,
        "similar_plans": plan.similar_plans or [],
        "study": study_inputs(plan),
    }


def admin_pdf(plan_id, actor_id) -> tuple[bytes, str]:
    plan = _admin_plan(plan_id)
    write_audit_log(user_id=actor_id, action="dcl_assistant.plan_pdf_read", resource_type="BusinessPlan", resource_id=plan.id)
    return plan_pdf_bytes(plan)


def request_rework(plan_id, remarks: dict, reviewer_id) -> dict:
    """« Un plan à retravailler revient dans l'assistant avec les remarques de l'analyste, section par section. »"""
    clean = {}
    for key, text in (remarks or {}).items():
        if key not in REMARK_SECTIONS:
            raise ValidationError("Section inconnue : « 1 » à « 10 » ou « fiche ».")
        text = (text or "").strip()
        if len(text) > 3000:
            raise ValidationError("3000 caractères au plus par remarque.")
        if text:
            clean[key] = text
    if not clean:
        raise ValidationError("Au moins une remarque est attendue.")
    with transaction.atomic():
        plan = BusinessPlan.objects.select_for_update().filter(id=plan_id).first()
        if plan is None:
            raise NotFoundError("Plan d'affaires introuvable.")
        if plan.status != PlanStatus.FINALISE:
            raise ConflictError("Seul un plan finalisé peut être renvoyé à retravailler.")
        PlanReview.objects.create(plan=plan, reviewer_id=reviewer_id, remarks=clean)
        plan.status = PlanStatus.A_RETRAVAILLER
        plan.save(update_fields=["status", "updated_at"])
        draft = _open_draft(plan.owner_id)
        if draft is None:
            answers = answers_of(plan)
            draft = _create_draft(plan.owner_id, language=plan.language, previous=plan, answers=answers)
            draft.computed = compute(answers, draft.language)
            draft.progress = questionnaire.progress(answers, {})["percent"]
            _store_key_figures(draft, answers, draft.computed)
            draft.save()
            for link in plan.attachments.all():
                PlanAttachment.objects.create(plan=draft, document_id=link.document_id, slot=link.slot)
        write_audit_log(
            user_id=reviewer_id,
            action="dcl_assistant.plan_rework",
            resource_type="BusinessPlan",
            resource_id=plan.id,
            after={"sections": sorted(clean), "draftId": str(draft.id)},
        )
        enqueue_notification(
            user_id=plan.owner_id,
            type=NotificationType.STATUS_CHANGED,
            channel=NotificationChannel.IN_APP,
            title="Plan d’affaires à retravailler",
            body="L’équipe GCL a relu votre plan d’affaires : ses remarques, section par section, vous attendent dans l’assistant.",
            metadata={"link": PLAN_PATH},
        )
    return admin_detail(plan.id, reviewer_id)


# --- Données transmises aux outils de traitement des projets (section 8.5) ---------------------------------------


def study_inputs(plan: BusinessPlan) -> dict:
    answers = answers_of(plan)
    computed = plan.computed or compute(answers, plan.language)
    current = params.values()
    by_step = {}
    for q in questionnaire.QUESTIONS:
        by_step.setdefault(q.step, {})
        for f in q.fields:
            if f.key in answers:
                by_step[q.step][f.key] = answers[f.key]
    return {
        "recevabilite": {
            "complet": not questionnaire.missing(answers, computed, current, plan.language),
            "pieces_jointes": [a["slot"] for a in _attachments(plan)],
            "engagements": plan.engagements or {},
        },
        "grille": {
            "porteur": by_step.get(1, {}),
            "marche": {**by_step.get(2, {}), **by_step.get(3, {})},
            "faisabilite": by_step.get(7, {}),
            "viabilite_financiere": {
                "produits": computed.get("produits"),
                "seuil_unites": computed.get("seuil_unites"),
                "besoin": computed.get("besoin"),
            },
            "impact": {k: answers.get(k) for k in ("emplois_total", "emplois_femmes", "emplois_jeunes")},
            "conformite": {"metier_code": answers.get("metier_code"), "forme_juridique": answers.get("forme_juridique")},
        },
        "modele_financier": {
            "besoin": computed.get("besoin"),
            "charges_fixes": computed.get("charges_fixes"),
            "compte_exploitation": computed.get("compte_exploitation"),
            "tresorerie": computed.get("tresorerie"),
        },
        "plan_tranches": {
            "postes": computed.get("besoin"),
            "jalons": {**questionnaire.proposed_milestones(answers.get("date_demarrage")), **(answers.get("jalons") or {})},
        },
        "fiche_projet": {
            "phrase_projet": plan_doc.resolved_text(answers, "phrase_projet"),
            "montant_demande": (computed.get("besoin") or {}).get("montant_demande"),
            "devise": computed.get("devise"),
            "emplois_crees": answers.get("emplois_total"),
        },
    }


def _today() -> dt.date:
    return timezone.localdate()
