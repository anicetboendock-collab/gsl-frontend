"""
Rapports d'activite periodiques du suivi-evaluation consolide (dossier v3.1, Partie C, section 3 ;
Partie E, E7) : cadre de resultats, cout par resultat et sessions de jury de la periode, figes dans
un PDF chiffre dans le stockage (`documents.Document`) avec l'empreinte du fichier et des donnees.
"""

import datetime

from django.db import transaction
from django.utils import timezone

from core.errors import ValidationError
from core.permissions import AuthContext
from core.serialization import to_json_value
from core.storage import store_encrypted_document
from juries import indicators, pdf, services
from juries.models import ActivityReport, JurySession, SessionKind, SessionStatus


def _json(value):
    if isinstance(value, dict):
        return {k: _json(v) for k, v in value.items()}
    if isinstance(value, list | tuple):
        return [_json(v) for v in value]
    return to_json_value(value)


def report_data(period_start: datetime.date, period_end: datetime.date, author_name: str) -> dict:
    framework = indicators.results_framework(str(period_end.year))
    sessions = JurySession.objects.filter(scheduled_at__date__gte=period_start, scheduled_at__date__lte=period_end).order_by("scheduled_at")
    return _json(
        {
            "title": f"Rapport d'activité du {period_start.strftime('%d/%m/%Y')} au {period_end.strftime('%d/%m/%Y')}",
            "period_start": period_start.strftime("%d/%m/%Y"),
            "period_end": period_end.strftime("%d/%m/%Y"),
            "generated_at": timezone.localtime().strftime("%d/%m/%Y à %H:%M"),
            "generated_by": author_name,
            "target_period": framework["period"],
            "indicators": framework["indicators"],
            "pme_message": framework["pme_message"],
            "cost_per_result": framework["cost_per_result"],
            "sessions": [
                {
                    "reference": s.reference,
                    "kind_label": SessionKind(s.kind).label,
                    "title": s.title,
                    "date": timezone.localtime(s.scheduled_at).strftime("%d/%m/%Y"),
                    "status_label": SessionStatus(s.status).label,
                    "dossiers": s.dossiers.count(),
                }
                for s in sessions
            ],
        }
    )


def generate_report(auth: AuthContext, period_start: datetime.date, period_end: datetime.date) -> ActivityReport:
    from accounts.models import User
    from core.enums import DocumentConfidentiality, ScanStatus
    from documents.models import Document

    if period_end < period_start:
        raise ValidationError("La fin de la période doit suivre son début.")
    if (period_end - period_start).days > 366:
        raise ValidationError("Un rapport couvre au plus une année.")
    author = User.objects.get(id=auth.user_id)
    data = report_data(period_start, period_end, author.full_name)
    data_hash = services.canonical_hash(data)
    data["data_hash"] = data_hash
    name = f"rapport-activite-{period_start.isoformat()}-{period_end.isoformat()}.pdf"
    stored = store_encrypted_document(pdf.report_pdf(data), name, f"juries/rapports/{author.id}")
    with transaction.atomic():
        document = Document.objects.create(
            owner=author,
            original_name=name,
            confidentiality=DocumentConfidentiality.CONFIDENTIAL,
            # Produit par la plateforme elle-meme : pas d'analyse antivirale.
            scan_status=ScanStatus.NOT_SCANNED,
            **stored,
        )
        report = ActivityReport.objects.create(
            period_start=period_start,
            period_end=period_end,
            title=data["title"],
            document=document,
            file_hash=document.checksum_sha256,
            data=data,
            data_hash=data_hash,
            generated_by=author,
        )
        services._audit(auth, "juries.report_generated", "ActivityReport", report.id, after={"fileHash": report.file_hash})
    return report
