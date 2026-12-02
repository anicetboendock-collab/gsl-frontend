"""
PDF d'un document officiel (reportlab, police DejaVu Sans des calculateurs TCO).

Le PDF est regenere a la demande a partir de l'enregistrement fige : numero, code et QR code
de verification (page publique /verifier/<code>), titulaire, objet, dates, empreinte des
donnees scellees. Pour un rapport TCO, le rapport complet de la version acceptee (empreinte,
version de l'outil, QR code de la version) suit la page de garde.
"""

import io

from django.conf import settings
from django.utils import timezone
from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.platypus import KeepTogether, SimpleDocTemplate, Spacer, Table, TableStyle

from documents import official
from documents.models import OfficialDocument, OfficialDocumentKind
from tco.pdf import FONT, FONT_BOLD, LINE_COLOR, MARGIN, MUTED, PAGE_H, PAGE_W, WIDTH, _boxed, _p, _qr, _register_fonts, _styles, color

ISSUER = "Incubateur Génération Contenu Local"
FOOTER_NOTE = (
    "Document délivré par l'Incubateur Génération Contenu Local via la plateforme, au format numérique ; numéroté, daté et "
    "non modifiable. Génération Contenu Local est une initiative portée par l'Incubateur Génération Contenu Local."
)


def verification_url(code: str) -> str:
    return f"{settings.APP_URL.rstrip('/')}/verifier/{code}"


def _date(value) -> str:
    return value.strftime("%d/%m/%Y") if value else "-"


def build_certificate(doc: OfficialDocument) -> bytes:
    _register_fonts()
    st = _styles()
    buffer = io.BytesIO()
    url = verification_url(doc.verification_code)
    status = official.status_of(doc)

    def on_page(canvas, _doc):
        canvas.saveState()
        canvas.setFillColor(color("navy"))
        canvas.rect(0, PAGE_H - 9 * mm, PAGE_W, 9 * mm, fill=1, stroke=0)
        canvas.setFillColor(colors.white)
        canvas.setFont(FONT_BOLD, 8)
        canvas.drawString(MARGIN, PAGE_H - 6 * mm, f"Génération Contenu Local · {ISSUER}")
        canvas.drawRightString(PAGE_W - MARGIN, PAGE_H - 6 * mm, doc.number)
        canvas.setFont(FONT, 7)
        canvas.setFillColor(MUTED)
        canvas.drawString(MARGIN, 10 * mm, f"N° {doc.number} · code de vérification {doc.verification_code}")
        canvas.drawRightString(PAGE_W - MARGIN, 10 * mm, f"Page {_doc.page}")
        canvas.restoreState()

    template = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=MARGIN,
        rightMargin=MARGIN,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=f"{doc.title} · {doc.number}",
        author=ISSUER,
        subject=OfficialDocumentKind(doc.kind).label,
        creator="Plateforme GCL",
    )
    story: list = [
        _p(ISSUER, st["subtitle"]),
        Spacer(1, 2),
        _p(doc.title, st["title"]),
        Spacer(1, 6),
    ]
    if status != official.STATUS_VALID:
        story += [
            _boxed(
                _p(f"Statut à la date d'édition : {official.STATUS_LABELS[status].lower()}.", st["cell_bold"], "ko"),
                colors.HexColor("#FBEAEA"),
            ),
            Spacer(1, 6),
        ]
    meta = [
        ("Numéro", doc.number),
        ("Titulaire", doc.holder_name),
        ("Objet", doc.object),
        # Attestation de don : le montant figure sur le PDF remis au contributeur, jamais sur la page publique /verifier.
        *(
            [("Montant du don", f"{doc.metadata.get('montant')} {doc.metadata.get('devise', '')}".strip())]
            if doc.kind == OfficialDocumentKind.ATTESTATION_DON and doc.metadata.get("montant")
            else []
        ),
        ("Date de délivrance", _date(timezone.localtime(doc.issued_at))),
        ("Validité", f"jusqu'au {_date(doc.valid_until)}" if doc.valid_until else "sans limite de durée"),
        ("Délivré par", ISSUER),
        ("Code de vérification", doc.verification_code),
        ("Empreinte des données", doc.content_hash),
    ]
    rows = [[_p(k, st["cell_bold"]), _p(v, st["mono"] if k == "Empreinte des données" else st["cell"])] for k, v in meta]
    table = Table(rows, colWidths=[42 * mm, WIDTH - 42 * mm])
    table.setStyle(
        TableStyle(
            [
                ("LINEBELOW", (0, 0), (-1, -1), 0.3, LINE_COLOR),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    story += [table, Spacer(1, 10)]
    if doc.kind == OfficialDocumentKind.RAPPORT_TCO:
        story += [
            _p("Le rapport complet de la version acceptée, avec son empreinte et la version de l'outil utilisées, suit cette page.", st["cell"]),
            Spacer(1, 8),
        ]
    verify = Table(
        [
            [
                _qr(url),
                [
                    _p("Vérifier ce document", st["cell_bold"]),
                    _p(
                        "Scannez le QR code ou ouvrez l'adresse ci-dessous, puis saisissez le code de vérification : la page publique "
                        "« Vérifier une attestation » indique le titulaire, l'objet, la date de délivrance, la validité et le statut.",
                        st["cell"],
                    ),
                    _p(url, st["mono"]),
                ],
            ]
        ],
        colWidths=[32 * mm, WIDTH - 32 * mm],
    )
    verify.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("BOX", (0, 0), (-1, -1), 0.4, LINE_COLOR)]))
    story += [KeepTogether([verify]), Spacer(1, 10), _p(FOOTER_NOTE, st["note"])]
    template.build(story, onFirstPage=on_page, onLaterPages=on_page)
    return buffer.getvalue()


def _tco_report(doc: OfficialDocument) -> bytes | None:
    from tco import engine
    from tco.api import verification_url as tco_verification_url
    from tco.models import TcoVersion
    from tco.pdf import build_pdf

    version = TcoVersion.objects.select_related("dossier__owner", "parameter_set").filter(id=doc.source_id).first()
    if version is None:
        return None
    dossier = version.dossier
    return build_pdf(
        version,
        engine.resolve(version.parameter_set.values),
        verification_url=tco_verification_url(version.fingerprint),
        owner_name=dossier.owner.full_name,
        total_versions=dossier.versions.count(),
    )


def build_pdf(doc: OfficialDocument) -> bytes:
    certificate = build_certificate(doc)
    if doc.kind != OfficialDocumentKind.RAPPORT_TCO or doc.source_type != "TcoVersion":
        return certificate
    report = _tco_report(doc)
    if report is None:
        return certificate
    writer = PdfWriter()
    for part in (certificate, report):
        for page in PdfReader(io.BytesIO(part)).pages:
            writer.add_page(page)
    writer.add_metadata({"/Title": f"{doc.title} · {doc.number}", "/Author": ISSUER})
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def filename(doc: OfficialDocument) -> str:
    return f"{doc.number}.pdf"
