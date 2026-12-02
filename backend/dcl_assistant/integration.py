"""
Point d'intégration avec le module Foi et Prospérité (`dcl`) : « le plan est joint automatiquement au dépôt avec
le code de la communauté » (section 1.2).

Ce module n'importe rien de `dcl` ; c'est `dcl` qui l'appelle. Référence stable : l'UUID du plan finalisé
(`BusinessPlan.id`, figé : toute correction crée une nouvelle version avec un nouvel UUID).

    from dcl_assistant import integration
    plan = integration.plan_for_submission(plan_id, owner_id)   # 404 / 409 si non joignable
    integration.link_to_project(plan_id, owner_id, project_ref="DCL-PRJ-...")  # au dépôt
    integration.study_payload(plan_id)                            # étude GCL : grille, modèle financier, tranches
    integration.request_rework(plan_id, {"4": "…", "fiche": "…"}, reviewer_id)  # « à retravailler »

Côté API : GET /plans-affaires/{id} et /plans-affaires/{id}/pdf (propriétaire), GET /admin/plans-affaires/{id} et
/admin/plans-affaires/{id}/pdf (permission `dcl-assistant:review`), GET /plans-affaires?statut=FINALISE pour
proposer au fidèle le plan à joindre.

Communauté déclarée (en-tête du plan) : `settings.DCL_ASSISTANT_COMMUNITY_RESOLVER` = chemin d'une fonction
`(user_id) -> str | None` fournie par `dcl` ; tant qu'il est vide, l'en-tête affiche « à compléter ».
"""

from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from core.audit import write_audit_log
from core.errors import ConflictError, NotFoundError
from dcl_assistant import services
from dcl_assistant.models import BusinessPlan, PlanStatus


def plan_for_submission(plan_id, owner_id) -> dict:
    plan = BusinessPlan.objects.filter(id=plan_id, owner_id=owner_id).first()
    if plan is None:
        raise NotFoundError("Plan d'affaires introuvable.")
    if plan.status != PlanStatus.FINALISE:
        raise ConflictError("Seul un plan d'affaires finalisé peut être joint au dépôt du projet.")
    summary = services._summary(plan)
    summary.update(
        {"content_hash": plan.content_hash, "pdf_path": f"/plans-affaires/{plan.id}/pdf", "linked_project_ref": plan.linked_project_ref or None}
    )
    return summary


def link_to_project(plan_id, owner_id, project_ref: str) -> dict:
    with transaction.atomic():
        plan = BusinessPlan.objects.select_for_update().filter(id=plan_id, owner_id=owner_id).first()
        if plan is None:
            raise NotFoundError("Plan d'affaires introuvable.")
        if plan.status != PlanStatus.FINALISE:
            raise ConflictError("Seul un plan d'affaires finalisé peut être joint au dépôt du projet.")
        if plan.linked_project_ref and plan.linked_project_ref != project_ref:
            raise ConflictError("Ce plan est déjà joint à un autre projet.")
        plan.linked_project_ref = project_ref[:80]
        plan.linked_at = timezone.now()
        plan.save(update_fields=["linked_project_ref", "linked_at", "updated_at"])
        write_audit_log(
            user_id=owner_id,
            action="dcl_assistant.plan_link",
            resource_type="BusinessPlan",
            resource_id=plan.id,
            after={"projectRef": project_ref},
        )
    return plan_for_submission(plan_id, owner_id)


def study_payload(plan_id) -> dict:
    plan = BusinessPlan.objects.filter(id=plan_id).first()
    if plan is None:
        raise NotFoundError("Plan d'affaires introuvable.")
    return services.study_inputs(plan)


def request_rework(plan_id, remarks: dict, reviewer_id) -> dict:
    return services.request_rework(plan_id, remarks, reviewer_id)
