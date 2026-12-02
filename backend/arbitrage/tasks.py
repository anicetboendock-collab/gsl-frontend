"""
Documents PDF du module LSO et taches periodiques.

- Document de decision : genere apres chaque decision du moteur, chiffre et stocke comme toute piece, remis a
  l'entreprise seule. Ce n'est pas une attestation : il ne porte ni numero d'attestation ni QR code.
- Synthese publique de la decision (specification GCL-LSO-2026-01-DEV, section 6) : generee a la demande pour une
  attestation publiee (classes A et B), avec QR code et code-barres renvoyant a /lso/verifier/{numero}.
- Expiration quotidienne des attestations et courriel unique aux inscrits a l'ouverture de l'index.
"""
import io
import logging

import qrcode
from celery import shared_task
from django.conf import settings
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfgen import canvas

from arbitrage.models import Decision, DecisionOutcome
from core.enums import DocumentConfidentiality, ScanStatus
from core.storage import store_encrypted_document
from documents.models import Document

logger = logging.getLogger("arbitrage")


GATE_LABELS = {"CLEARED": "Débloqué", "CONDITIONAL": "Instruction conditionnelle", "REJECTED": "Rejet (disjoncteur)"}


TEXT_LEFT = 20 * mm
TEXT_WIDTH = A4[0] - 40 * mm
# Sous cette hauteur, le texte passerait sur l'empreinte et le QR code du bas de page.
TEXT_BOTTOM = 62 * mm


def _draw_wrapped(pdf, text: str, y: float, indent: float = 0, font: str = "Helvetica", size: int = 9) -> float:
    """Ecrit `text` en le coupant a la largeur reelle de la page ; ouvre une page si besoin. Retourne le nouveau y."""
    lines = simpleSplit(text, font, size, TEXT_WIDTH - indent) or [""]
    for i, line in enumerate(lines):
        if y < TEXT_BOTTOM:
            pdf.showPage()
            pdf.setFont(font, size)
            y = A4[1] - 25 * mm
        pdf.drawString(TEXT_LEFT + (indent if i else 0), y, line)
        y -= 5 * mm
    return y


def build_decision_pdf(decision: Decision) -> bytes:
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4
    pdf.setTitle(f"Décision LSO {decision.entity.name} {decision.period}")

    pdf.setFillColor(colors.HexColor("#0b3d2e"))
    pdf.rect(0, height - 40 * mm, width, 40 * mm, fill=1, stroke=0)
    pdf.setFillColor(colors.white)
    pdf.setFont("Helvetica-Bold", 18)
    pdf.drawString(20 * mm, height - 20 * mm, "Décision de Licence Sociale d'Opérer")
    pdf.setFont("Helvetica", 10)
    pdf.drawString(20 * mm, height - 28 * mm, "Programme Génération Contenu Local : document remis à l'entreprise évaluée")

    pdf.setFillColor(colors.black)
    y = height - 55 * mm
    forensic = " (audit forensic requis)" if decision.forensic_audit_required else ""
    rows = [
        ("Entité", decision.entity.name),
        ("RCCM / N° ARSP", f"{decision.entity.rccm or '-'} / {decision.entity.arsp_number or '-'}"),
        ("Période", decision.period),
        ("Issue", DecisionOutcome(decision.outcome).label),
        ("Classe", decision.classification),
        ("Score LSO", str(decision.lso_score) if decision.lso_score is not None else "non calculé"),
        ("IIAC / PCL retenu / IAC", f"{decision.iiac_score} / {decision.pcl_score_effective} / {decision.iac_score or '-'}"),
        ("Sas d'intégrité", GATE_LABELS.get(decision.integrity_gate, decision.integrity_gate) + forensic),
        ("Seuils appliqués", f"version {decision.threshold_set.version}"),
        ("Date de décision", decision.decided_at.strftime("%d/%m/%Y %H:%M UTC")),
    ]
    for label, value in rows:
        pdf.setFont("Helvetica-Bold", 10)
        pdf.drawString(20 * mm, y, label)
        pdf.setFont("Helvetica", 10)
        pdf.drawString(75 * mm, y, str(value)[:80])
        y -= 7 * mm

    y -= 4 * mm
    pdf.setFont("Helvetica-Bold", 11)
    pdf.drawString(20 * mm, y, "Motivation")
    y -= 6 * mm
    pdf.setFont("Helvetica", 9)
    for line in decision.rationale.splitlines():
        y = _draw_wrapped(pdf, line, y)

    if decision.locks:
        y -= 3 * mm
        pdf.setFont("Helvetica-Bold", 11)
        pdf.drawString(20 * mm, y, "Verrous déclenchés")
        y -= 6 * mm
        pdf.setFont("Helvetica", 9)
        for lock in decision.locks:
            y = _draw_wrapped(pdf, f"- {lock['code']} : {lock['message']} ({lock['authority']})", y, indent=3 * mm)

    pdf.setFont("Helvetica", 7)
    pdf.drawString(20 * mm, 35 * mm, "Empreinte SHA-256 de la décision :")
    pdf.drawString(20 * mm, 30 * mm, decision.content_hash)
    pdf.drawString(20 * mm, 25 * mm, "Document non public. Seule une attestation LSO inscrite à l'index public du Programme fait foi")
    pdf.drawString(20 * mm, 20 * mm, "(numéro GCL-LSO-AAAA-NNNNN, vérifiable sur la page de vérification).")
    pdf.showPage()
    if decision.axes:
        _executive_page(pdf, decision)
        pdf.showPage()
    pdf.save()
    return buffer.getvalue()


STATUS_COLORS = {"CONFORME": "#1f7a4d", "SOUS_SURVEILLANCE": "#c77d0a", "CRITIQUE": "#b42318"}
STATUS_LABELS = {"CONFORME": "Conforme", "SOUS_SURVEILLANCE": "Sous surveillance", "CRITIQUE": "Critique"}


def _executive_page(pdf, decision: Decision) -> None:
    """Jauges de decision, histogramme bi-axial PCL / IAC et analyse d'ecart (Cahier V3.6 §3.2 a 3.4)."""
    width, height = A4
    left = 20 * mm
    pdf.setFillColor(colors.HexColor("#0b3d2e"))
    pdf.setFont("Helvetica-Bold", 14)
    pdf.drawString(left, height - 20 * mm, "Tableau de bord exécutif")
    pdf.setFont("Helvetica", 9)
    pdf.setFillColor(colors.black)
    pdf.drawString(left, height - 26 * mm, f"{decision.entity.name}, période {decision.period}")

    # Jauges : indice PCL retenu, indice IAC, score LSO.
    gauges = [
        ("Indice PCL retenu", decision.pcl_score_effective),
        ("Indice citoyen IAC", decision.iac_score),
        ("Score LSO", decision.lso_score),
    ]
    box_w, box_h, y = 52 * mm, 22 * mm, height - 55 * mm
    for i, (label, value) in enumerate(gauges):
        x = left + i * (box_w + 6 * mm)
        pdf.setStrokeColor(colors.HexColor("#d0d5dd"))
        pdf.roundRect(x, y, box_w, box_h, 3 * mm, stroke=1, fill=0)
        pdf.setFont("Helvetica", 8)
        pdf.drawString(x + 4 * mm, y + box_h - 6 * mm, label)
        pdf.setFont("Helvetica-Bold", 16)
        pdf.drawString(x + 4 * mm, y + 5 * mm, f"{value} / 100" if value is not None else "-")
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawString(left, y - 7 * mm, f"Classe {decision.classification} : {DecisionOutcome(decision.outcome).label}")

    # Histogramme : deux barres par axe, echelle 0-100 %, repere du seuil de veto.
    chart_top = y - 18 * mm
    bar_h, gap_h, scale_w = 5 * mm, 9 * mm, 85 * mm
    label_w = 55 * mm
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawString(left, chart_top, "Déclaratif PCL et constat terrain IAC, par axe")
    row_y = chart_top - 10 * mm
    for axis in decision.axes:
        pcl, iac = float(axis["pclPercent"]), float(axis["iacPercent"])
        pdf.setFont("Helvetica", 8)
        pdf.setFillColor(colors.black)
        pdf.drawString(left, row_y + 2 * mm, axis["label"][:38])
        x0 = left + label_w
        pdf.setFillColor(colors.HexColor("#344054"))
        pdf.rect(x0, row_y + bar_h / 2 + 0.5 * mm, scale_w * pcl / 100, bar_h / 2, stroke=0, fill=1)
        pdf.setFillColor(colors.HexColor(STATUS_COLORS[axis["status"]]))
        pdf.rect(x0, row_y, scale_w * iac / 100, bar_h / 2, stroke=0, fill=1)
        pdf.setFillColor(colors.black)
        pdf.setFont("Helvetica", 7)
        pdf.drawString(x0 + scale_w + 2 * mm, row_y + 1 * mm, f"{pcl:.0f} % PCL / {iac:.0f} % IAC")
        row_y -= bar_h + gap_h
    veto_x = left + label_w + scale_w * 0.35
    pdf.setStrokeColor(colors.HexColor("#b42318"))
    pdf.setDash(2, 2)
    pdf.line(veto_x, row_y + gap_h, veto_x, chart_top - 6 * mm)
    pdf.setDash()
    pdf.setFont("Helvetica", 7)
    pdf.drawString(veto_x - 8 * mm, row_y + gap_h - 4 * mm, "seuil de veto 35 %")

    # Analyse d'ecart.
    table_y = row_y - 4 * mm
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawString(left, table_y, "Analyse d'écart")
    table_y -= 7 * mm
    pdf.setFont("Helvetica-Bold", 8)
    for x, title in ((left, "Axe"), (left + 70 * mm, "PCL"), (left + 90 * mm, "IAC"), (left + 110 * mm, "Écart"), (left + 130 * mm, "Statut")):
        pdf.drawString(x, table_y, title)
    pdf.setFont("Helvetica", 8)
    for axis in decision.axes:
        table_y -= 6 * mm
        pdf.drawString(left, table_y, axis["label"][:45])
        pdf.drawString(left + 70 * mm, table_y, f"{float(axis['pclPercent']):.0f} %")
        pdf.drawString(left + 90 * mm, table_y, f"{float(axis['iacPercent']):.0f} %")
        pdf.drawString(left + 110 * mm, table_y, f"{float(axis['gap']):+.0f} pts")
        status = STATUS_LABELS[axis["status"]] + (", discordance" if axis["discordant"] else "")
        pdf.drawString(left + 130 * mm, table_y, status)


@shared_task(bind=True, max_retries=3, acks_late=True)
def generate_decision_document(self, decision_id: str) -> str | None:
    decision = Decision.objects.select_related("entity", "threshold_set").filter(id=decision_id).first()
    if not decision or decision.decision_document_id:
        return None
    try:
        stored = store_encrypted_document(
            build_decision_pdf(decision), f"decision-lso-{decision.period}.pdf", f"lso/{decision.entity_id}"
        )
    except Exception as exc:
        logger.exception("Generation du document de decision LSO impossible", extra={"decision_id": decision_id})
        raise self.retry(exc=exc, countdown=30) from exc
    document = Document.objects.create(
        owner_id=decision.entity.owner_id,
        original_name=f"decision-lso-{decision.period}.pdf",
        confidentiality=DocumentConfidentiality.INTERNAL,
        # Produit par la plateforme elle-meme : pas d'analyse antivirale.
        scan_status=ScanStatus.NOT_SCANNED,
        **stored,
    )
    Decision.objects.filter(id=decision.id).update(decision_document=document)
    return str(document.id)


# --- Synthese publique d'une attestation LSO (section 6) ------------------------------------------------------------------

BRAND = colors.HexColor("#0b3d2e")
STATUS_BANNERS = {
    "IN_FORCE": ("Attestation authentique : en vigueur", "#1f7a4d"),
    "UNDER_REVIEW": ("Attestation authentique : en vigueur, réévaluation en cours", "#1f7a4d"),
    "EXPIRED": ("Attestation authentique : expirée le {valid_until}", "#667085"),
    "WITHDRAWN": ("Attestation retirée le {withdrawn_at}, motif : {reason}", "#b42318"),
    "REPLACED": ("Décision remplacée par la décision {replaced_by}", "#667085"),
}


def status_banner(data: dict) -> tuple[str, str]:
    text, color = STATUS_BANNERS.get(data["status"] or "", ("", "#667085"))
    fmt = lambda iso: "/".join(reversed(iso[:10].split("-"))) if iso else ""  # noqa: E731
    return (
        text.format(
            valid_until=fmt(data["validUntil"]), withdrawn_at=fmt(data["withdrawnAt"]), reason=data["withdrawalReason"],
            replaced_by=data["replacedBy"] or "",
        ),
        color,
    )


def build_synthesis_pdf(decision: Decision) -> bytes:
    """Synthese publique : numero, entreprise, site, classe, degre, decision, dates, piliers, QR code, code-barres, mention."""
    from reportlab.graphics import renderPDF
    from reportlab.graphics.barcode import createBarcodeDrawing

    from arbitrage import lso

    data = lso.public_json(decision)
    number = data["attestationNumber"]
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4
    pdf.setTitle(f"Synthèse de la décision LSO {number}")
    pdf.setAuthor("Incubateur Génération Contenu Local")
    pdf.setSubject("Attestation LSO : synthèse publique de la décision du Comité d'évaluation LSO du Programme")

    pdf.setFillColor(BRAND)
    pdf.rect(0, height - 38 * mm, width, 38 * mm, fill=1, stroke=0)
    pdf.setFillColor(colors.white)
    pdf.setFont("Helvetica-Bold", 16)
    pdf.drawString(20 * mm, height - 18 * mm, "Attestation LSO : synthèse de la décision")
    pdf.setFont("Helvetica", 10)
    pdf.drawString(20 * mm, height - 26 * mm, "Comité d'évaluation LSO du Programme Génération Contenu Local")
    pdf.setFont("Helvetica-Bold", 11)
    pdf.drawString(20 * mm, height - 33 * mm, number)

    banner, color = status_banner(data)
    pdf.setFillColor(colors.HexColor(color))
    pdf.rect(20 * mm, height - 50 * mm, width - 40 * mm, 9 * mm, fill=1, stroke=0)
    pdf.setFillColor(colors.white)
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawString(23 * mm, height - 47 * mm, banner[:110])

    pdf.setFillColor(colors.black)
    y = height - 62 * mm
    fmt = lambda iso: "/".join(reversed(iso[:10].split("-"))) if iso else "-"  # noqa: E731
    rows = [
        ("Numéro d'attestation", number),
        ("Entreprise", data["entityName"]),
        ("Site", data["site"]),
        ("Province / secteur", f"{data['province']} / {data['sectorLabel']}"),
        ("Classe", f"{data['classification']} : {data['degree']}"),
        ("Décision", data["decision"]),
        ("Note totale", f"{data['totalNote']} / 100"),
        ("Date de décision", fmt(data["decisionDate"])),
        ("Date de publication", fmt(data["publishedAt"])),
        ("Fin de validité", fmt(data["validUntil"])),
    ]
    if data["gclGroupMention"]:
        rows.append(("Mention", data["gclGroupMention"]))
    for label, value in rows:
        pdf.setFont("Helvetica-Bold", 10)
        pdf.drawString(20 * mm, y, label)
        pdf.setFont("Helvetica", 10)
        pdf.drawString(70 * mm, y, str(value)[:90])
        y -= 7 * mm

    y -= 3 * mm
    pdf.setFont("Helvetica-Bold", 11)
    pdf.drawString(20 * mm, y, "Synthèse par pilier (sur 20)")
    y -= 8 * mm
    scale = 80 * mm
    for pillar in data["pillars"]:
        pdf.setFont("Helvetica", 9)
        pdf.setFillColor(colors.black)
        pdf.drawString(20 * mm, y, pillar["label"])
        pdf.setFillColor(colors.HexColor("#e4e7ec"))
        pdf.rect(80 * mm, y - 1 * mm, scale, 4 * mm, fill=1, stroke=0)
        pdf.setFillColor(BRAND)
        pdf.rect(80 * mm, y - 1 * mm, scale * (pillar["note"] or 0) / 20, 4 * mm, fill=1, stroke=0)
        pdf.setFillColor(colors.black)
        pdf.drawString(80 * mm + scale + 3 * mm, y, f"{pillar['note']} / 20")
        y -= 7 * mm

    url = lso.verification_url(number)
    qr = qrcode.make(url)
    qr_buffer = io.BytesIO()
    qr.save(qr_buffer, format="PNG")
    qr_buffer.seek(0)
    pdf.drawImage(ImageReader(qr_buffer), width - 55 * mm, 45 * mm, 35 * mm, 35 * mm)
    barcode = createBarcodeDrawing("Code128", value=number, barHeight=12 * mm, humanReadable=True)
    renderPDF.draw(barcode, pdf, 20 * mm, 60 * mm)
    pdf.setFont("Helvetica", 7)
    pdf.drawString(20 * mm, 52 * mm, f"Vérification : {url}")
    pdf.drawString(20 * mm, 48 * mm, f"Empreinte SHA-256 de la décision : {decision.content_hash}")
    pdf.drawString(20 * mm, 44 * mm, "Signature et sceau électroniques de l'Incubateur Génération Contenu Local : modèle à fournir.")
    pdf.setFont("Helvetica", 7)
    footer_y = 32 * mm
    for line in simpleSplit(lso.FOOTER_MENTION, "Helvetica", 7, width - 40 * mm):
        pdf.drawString(20 * mm, footer_y, line)
        footer_y -= 3.5 * mm
    pdf.showPage()
    pdf.save()
    return buffer.getvalue()


# --- Taches periodiques et alertes ----------------------------------------------------------------------------------------


@shared_task
def expire_attestations() -> int:
    from arbitrage import lso

    return lso.expire_attestations()


@shared_task
def send_index_open_alerts() -> int:
    """Courriel UNIQUE aux inscrits confirmes, a la (premiere) ouverture de l'index ; jamais pendant une repetition."""
    from django.db import transaction
    from django.utils import timezone

    from arbitrage import lso
    from arbitrage.models import PlatformSetting
    from contact.catalog import NewsletterList, SubscriptionStatus
    from contact.models import NewsletterSubscription
    from contact.services import unsubscribe_url
    from notifications.services import enqueue_external_email

    if not lso.index_published():
        return 0
    with transaction.atomic():
        marker, created = PlatformSetting.objects.select_for_update().get_or_create(
            key=lso.ALERT_SENT_KEY, defaults={"value": timezone.now().isoformat()}
        )
        if not created:
            return 0
        link = f"{settings.APP_URL.rstrip('/')}/index-lso"
        sent = 0
        for subscription in NewsletterSubscription.objects.filter(list=NewsletterList.INDEX_LSO, status=SubscriptionStatus.CONFIRMED):
            enqueue_external_email(
                email=subscription.email,
                title="L'index public des Licences Sociales d'Opérer est ouvert",
                body=(
                    "L'index public des Licences Sociales d'Opérer est ouvert.\n\n"
                    f"Consultez les décisions du Comité d'évaluation LSO du Programme : {link}\n\n"
                    f"Pour vous désinscrire : {unsubscribe_url(subscription)}"
                ),
            )
            sent += 1
    return sent
