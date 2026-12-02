"""
Documents PDF du module des jurys (reportlab) : proces-verbal d'une session, rendu a la demande a
partir de son contenu fige (l'empreinte SHA-256 du contenu et les signatures y sont imprimees), et
rapport d'activite periodique du suivi-evaluation consolide.
"""

import io

from django.utils import timezone
from django.utils.dateparse import parse_datetime
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen import canvas

LEFT = 18 * mm
WIDTH = A4[0] - 36 * mm
TOP = A4[1] - 20 * mm
BOTTOM = 20 * mm
NAVY = colors.HexColor("#0f2747")


class _Writer:
    def __init__(self, title: str):
        self.buffer = io.BytesIO()
        self.pdf = canvas.Canvas(self.buffer, pagesize=A4)
        self.pdf.setTitle(title)
        self.y = TOP

    def _room(self, height: float) -> None:
        if self.y - height < BOTTOM:
            self.pdf.showPage()
            self.y = TOP

    def heading(self, text: str, size: int = 15) -> None:
        self._room(size + 8)
        self.pdf.setFillColor(NAVY)
        self.pdf.setFont("Helvetica-Bold", size)
        self.pdf.drawString(LEFT, self.y, text)
        self.pdf.setFillColor(colors.black)
        self.y -= size + 6

    def text(self, value: str, *, size: int = 9, bold: bool = False, indent: float = 0) -> None:
        font = "Helvetica-Bold" if bold else "Helvetica"
        for line in simpleSplit(str(value), font, size, WIDTH - indent) or [""]:
            self._room(size + 3)
            self.pdf.setFont(font, size)
            self.pdf.drawString(LEFT + indent, self.y, line)
            self.y -= size + 3

    def gap(self, height: float = 6) -> None:
        self.y -= height

    def bytes(self) -> bytes:
        self.pdf.showPage()
        self.pdf.save()
        return self.buffer.getvalue()


def _date(value: str) -> str:
    parsed = parse_datetime(value) if value else None
    return timezone.localtime(parsed).strftime("%d/%m/%Y à %H:%M") if parsed else "-"


def minutes_pdf(minutes, signatures) -> bytes:
    content = minutes.content
    session = content["session"]
    w = _Writer(f"Procès-verbal {content['numero']}")
    w.heading(f"Procès-verbal {content['numero']}")
    w.text(f"{session['typeLibelle']} : {session['titre']}", size=11, bold=True)
    w.text(f"Session {session['reference']} du {_date(session['date'])} ; {session['modalite']} : {session['lieu']}.")
    w.gap()
    w.heading("Composition du jury", 12)
    for m in content["membres"]:
        role = " (président)" if m["president"] else ""
        vote = "voix délibérative" if m["voixDeliberative"] else "voix consultative"
        org = f", {m['organisation']}" if m["organisation"] else ""
        w.text(f"• {m['nom']}{org} · {m['collegeLibelle']}{role}, {vote}", indent=4)
    w.gap()
    criteria = ", ".join(f"{c['label']} (/{c['max']})" for c in content["grille"]["criteres"])
    w.text(f"Grille d'évaluation version {content['grille']['version']} : {criteria}.")
    w.gap()
    w.heading("Délibérations et décisions", 12)
    for d in content["dossiers"]:
        w.text(f"{d['titre']} · {d['candidat']}", bold=True)
        average = f"{d['moyenne']}/20" if d["moyenne"] is not None else "-"
        w.text(f"Moyenne : {average} ({d['evaluations']} évaluation(s)). Décision : {d['decisionLibelle']}.", indent=4)
        votes = d["votes"]
        if votes.get("pour") is not None:
            w.text(f"Vote : {votes['pour']} pour, {votes.get('contre') or 0} contre, {votes.get('abstentions') or 0} abstention(s).", indent=4)
        if d["retraits"]:
            w.text("Membres retirés de l'évaluation (conflit d'intérêts) : " + ", ".join(d["retraits"]) + ".", indent=4)
        w.text(f"Motivation : {d['motivation']}", indent=4)
        w.gap(4)
    w.gap()
    w.text(f"Préparé par {content['preparePar']} le {_date(content['prepareLe'])}.")
    w.text(f"Empreinte SHA-256 du contenu : {minutes.content_hash}", size=8)
    w.gap()
    w.heading("Signatures électroniques", 12)
    if not signatures:
        w.text("Aucune signature à ce jour.")
    for s in signatures:
        stamp = timezone.localtime(s.signed_at).strftime("%d/%m/%Y à %H:%M:%S")
        w.text(f"• {s.signer_name}, signé le {stamp} (empreinte {s.signed_hash[:16]}…)", indent=4)
    return w.bytes()


def report_pdf(data: dict) -> bytes:
    w = _Writer(data["title"])
    w.heading(data["title"])
    w.text(f"Période du {data['period_start']} au {data['period_end']}, généré le {data['generated_at']} par {data['generated_by']}.")
    w.text("Programme Génération Contenu Local, Incubateur. Document interne destiné à la Coordination Générale et aux partenaires.", size=8)
    w.gap()
    w.heading("Cadre de résultats", 12)
    current = None
    for row in data["indicators"]:
        if row["dispositif_label"] != current:
            current = row["dispositif_label"]
            w.text(current, bold=True)
        value = row["value"] if row["available"] else "non disponible"
        target = f" / cible {row['target']}" if row["target"] is not None else ""
        rate = f" ({round(row['rate'] * 100)} %)" if row["rate"] is not None else ""
        w.text(f"• {row['label']} : {value}{target}{rate}", indent=4)
    if data.get("pme_message"):
        w.text(data["pme_message"], size=8)
    w.gap()
    w.heading("Coût par résultat", 12)
    for row in data["cost_per_result"]:
        w.text(row["label"], bold=True)
        if not row["available"]:
            w.text(row["message"], indent=4)
            continue
        for s in row["spending"]:
            w.text(f"Décaissé : {s['amount']} {s['currency']}", indent=4)
        for c in row["costs"]:
            amount = f"{c['amount']} {c['currency']}" if c["amount"] is not None else "-"
            w.text(f"• {c['label']} : {amount} ({c['results']} résultat(s))", indent=4)
    w.gap()
    w.heading("Sessions de jury de la période", 12)
    if not data["sessions"]:
        w.text("Aucune session sur la période.")
    for s in data["sessions"]:
        w.text(
            f"• {s['reference']} · {s['kind_label']} · {s['title']} ({s['date']}) : {s['status_label']}, {s['dossiers']} dossier(s)", indent=4
        )
    w.gap()
    w.text(f"Empreinte SHA-256 des données : {data.get('data_hash', '')}", size=8)
    return w.bytes()
