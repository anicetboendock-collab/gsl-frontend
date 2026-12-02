"""
Taches planifiees du Registre (Celery beat, `config/celery.py`), toutes idempotentes :

- `verify_journal` : verification nocturne de l'integrite du journal chaine ; une rupture est signalee au
  Responsable du Registre ;
- `send_reminders` : confirmation annuelle (J-30, J-7), renouvellement (J-60, J-30, J-7), retard (J+1, J+15 puis
  signalement au Responsable), echeance d'une reserve ; observations expirees signalees au Responsable.
  AUCUNE sanction automatique : le systeme rappelle et signale, le Responsable decide (Art. 24 et 25) ;
- `retention_purge` : conservation pendant la relation puis 5 ans (Art. 22) : anonymisation des donnees
  personnelles et destruction des pieces, avec rapport au Responsable.

Sans effet tant que le module n'est pas ouvert (`OWNERSHIP_REGISTRY_ENABLED`).
"""

import datetime
import logging

from celery import shared_task
from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import IntegrityError, transaction
from django.utils import timezone

from notifications.tasks import email_layout

logger = logging.getLogger("ownership_registry")


@shared_task(bind=True, max_retries=5, retry_backoff=5, acks_late=True)
def send_registry_email(self, payload: dict) -> None:
    try:
        message = EmailMultiAlternatives(
            subject=payload["title"], body=payload["body"], from_email=settings.OWNERSHIP_REGISTRY_FROM_EMAIL, to=[payload["email"]]
        )
        message.attach_alternative(email_layout(payload["title"], payload["body"]), "text/html")
        message.send()
    except Exception as exc:  # pragma: no cover - messagerie indisponible
        raise self.retry(exc=exc) from exc


@shared_task
def verify_journal() -> dict | None:
    from ownership_registry import access, journal, services

    if not access.enabled():
        return None
    result = journal.run_verification()
    if not result.intact:
        services.notify_internal(
            "REGISTRY_MANAGER",
            "Alerte : intégrité du journal du Registre",
            f"La vérification nocturne a détecté une altération du journal à partir de l'entrée n° {result.broken_at_sequence}. Signalez-le immédiatement (procédure de violation de données).",  # noqa: E501
        )
    return {"intact": result.intact, "brokenAt": result.broken_at_sequence, "entries": result.entries_count}


def _remind(company, kind: str, due: datetime.date, what: str, action: str) -> bool:
    from ownership_registry import notify
    from ownership_registry.models import ReminderLog

    try:
        with transaction.atomic():
            ReminderLog.objects.create(company=company, kind=kind, due_date=due)
    except IntegrityError:
        return False
    notify.to_user(company.owner_id, "RAPPEL", reminder=True, what=what, company=company.name, due=due.strftime("%d/%m/%Y"), action=action)
    return True


@shared_task
def send_reminders(day: str | None = None) -> dict:
    from ownership_registry import access, journal, services
    from ownership_registry.models import Declaration, Measure, MeasureStep, Outcome, RegistryCompany

    if not access.enabled():
        return {"sent": 0}
    today = datetime.date.fromisoformat(day) if day else timezone.localdate()
    sent, flagged = 0, 0
    schedules = (
        (
            "next_annual_confirmation",
            "ANNUELLE",
            (30, 7),
            "Confirmation annuelle de votre déclaration des bénéficiaires effectifs",
            "Confirmez en un clic depuis votre espace si rien n'a changé, ou ouvrez une mise à jour.",
        ),
        (
            "renewal_due",
            "RENOUVELLEMENT",
            (60, 30, 7),
            "Déclaration complète de renouvellement de l'Attestation GCL",
            "Ouvrez une déclaration de renouvellement depuis votre espace, rubrique « Propriété réelle ».",
        ),
    )
    for company in RegistryCompany.objects.filter(anonymized_at__isnull=True):
        pending = services.open_declaration(company)
        if pending and pending.nature != "INITIALE":
            continue  # mise a jour ou renouvellement deja ouvert
        for attr, code, offsets, what, action in schedules:
            due = getattr(company, attr)
            if not due:
                continue
            for offset in offsets:
                if today == due - datetime.timedelta(days=offset):
                    sent += _remind(company, f"{code}_J-{offset}", due, what, action)
            for offset in (1, 15):
                if today == due + datetime.timedelta(days=offset):
                    sent += _remind(company, f"{code}_J+{offset}", due, what + " (échéance dépassée)", action)
            if today > due + datetime.timedelta(days=15) and not company.late_flagged_at:
                company.late_flagged_at = timezone.now()
                company.save(update_fields=["late_flagged_at", "updated_at"])
                services.notify_internal(
                    "REGISTRY_MANAGER",
                    "Retard de mise à jour",
                    f"{company.name} ({company.file_number}) n'a pas accompli sa {what.lower()} (échéance {due:%d/%m/%Y}). Aucune mesure n'est prise automatiquement.",  # noqa: E501
                    {"companyId": str(company.id)},
                )
                journal.record(
                    "company.late_flagged", object_type="RegistryCompany", object_id=company.id, company_id=company.id, payload={"kind": code}
                )
                flagged += 1
    for d in Declaration.objects.filter(is_current=True, outcome=Outcome.VERIFIEE_RESERVES, reserve_deadline__isnull=False).select_related(
        "company"
    ):
        for offset, label in ((-7, "J-7"), (1, "J+1")):
            if today == d.reserve_deadline + datetime.timedelta(days=offset):
                sent += _remind(
                    d.company,
                    f"RESERVE_{label}",
                    d.reserve_deadline,
                    "Régularisation de la réserve de votre déclaration",
                    "Déposez une mise à jour qui lève la réserve, depuis votre espace.",
                )
    for m in Measure.objects.filter(step=MeasureStep.FAITS_NOTIFIES, observations_deadline__lt=today).select_related("company"):
        if _remind(
            m.company,
            f"OBSERVATIONS_{m.id}"[:40],
            m.observations_deadline,
            "Délai d'observations",
            "Aucune action de votre part n'est plus attendue sur cette procédure.",
        ):
            services.notify_internal(
                "REGISTRY_MANAGER",
                "Délai d'observations expiré",
                f"{m.company.name} : le délai de 15 jours est expiré ; la décision motivée peut être prise.",
                {"measureId": str(m.id)},
            )
    return {"sent": sent, "flagged": flagged}


ANON = "Anonymisé"


def anonymize_company(company) -> dict:
    """Anonymise les donnees personnelles d'une entreprise et detruit ses pieces (fin de conservation)."""
    from ownership_registry import pieces as storage
    from ownership_registry.models import ConsentLink, EmployeeShareholder, Person, Piece, Signature

    destroyed = 0
    with transaction.atomic():
        Person.objects.filter(declaration__company=company).update(
            last_name=ANON,
            middle_name="",
            first_name="",
            birth_date=None,
            birth_place="",
            address="",
            id_document_type="",
            id_document_number="",
            id_document_expiry=None,
            function="",
            email="",
            phone="",
            pep_function="",
            pep_period="",
            nominee_motivation="",
            anonymized=True,
        )
        EmployeeShareholder.objects.filter(declaration__company=company).update(full_name=ANON, function="")
        Signature.objects.filter(declaration__company=company).update(signer_name=ANON, ip_address="", user_agent="")
        ConsentLink.objects.filter(declaration__company=company).delete()
        for d in company.declarations.all():
            data = dict(d.company_data)
            for key in ("legal_rep_name", "legal_rep_phone", "legal_rep_email", "legal_rep_function"):
                if key in data:
                    data[key] = ANON
            d.company_data = data
            comp = dict(d.computation or {})
            for key in ("pcr_detail", "indicator1_detail", "workers_detail"):
                comp[key] = [
                    {**row, **({"name": ANON} if "name" in row else {}), **({"holder": ANON} if "holder" in row else {})}
                    for row in comp.get(key, [])
                ]
            comp["dual_nationals"], comp["excluded_nominees"] = [], []
            d.computation = comp
            d.save(update_fields=["company_data", "computation", "updated_at"])
        keys = []
        for p in Piece.objects.filter(declaration__company=company, destroyed_at__isnull=True):
            keys.append((p.bucket, p.storage_key))
            p.destroyed_at = timezone.now()
            p.original_name = ANON
            p.save(update_fields=["destroyed_at", "original_name"])
            destroyed += 1
        company.anonymized_at = timezone.now()
        company.save(update_fields=["anonymized_at", "updated_at"])

        def purge():
            for bucket, key in keys:
                try:
                    storage.destroy(bucket, key)
                except Exception:  # pragma: no cover - stockage indisponible : objet chiffre orphelin
                    logger.exception("Destruction d'une pièce du Registre impossible")

        transaction.on_commit(purge)
    return {"company_id": str(company.id), "file_number": company.file_number, "pieces": destroyed}


@shared_task
def retention_purge(day: str | None = None) -> dict:
    from ownership_registry import access, journal, params, services
    from ownership_registry.models import RegistryCompany, RetentionReport

    if not access.enabled():
        return {"anonymized": 0}
    today = datetime.date.fromisoformat(day) if day else timezone.localdate()
    years = params.integer("retention_years")
    details = []
    for company in RegistryCompany.objects.filter(anonymized_at__isnull=True, relationship_ended_on__isnull=False):
        if services.add_years(company.relationship_ended_on, years) < today:
            details.append(anonymize_company(company))
    if not details:
        return {"anonymized": 0}
    report = RetentionReport.objects.create(
        anonymized_companies=len(details), destroyed_pieces=sum(d["pieces"] for d in details), details=details
    )
    journal.record(
        "retention.purged",
        object_type="RetentionReport",
        object_id=report.id,
        payload={"companies": len(details), "pieces": report.destroyed_pieces},
    )
    services.notify_internal(
        "REGISTRY_MANAGER",
        "Rapport de conservation",
        f"{len(details)} dossier(s) anonymisé(s) et {report.destroyed_pieces} pièce(s) détruite(s) : fin de la durée de conservation de {years} ans après la fin de la relation.",  # noqa: E501
    )
    return {"anonymized": len(details), "report": str(report.id)}
