"""
Documents PDF du Registre (reportlab, police DejaVu Sans des calculateurs TCO) :

- export de consultation d'un donneur d'ordres : filigrane sur chaque page (nom du consultant, date, mention
  « Confidentiel — usage limité au marché n° … ») ; une seule MPME par export (aucun export groupe) ;
- document de preparation de la declaration a l'ARSP (Art. 9 bis, Loi n° 26/017) portant la mention
  « Préparé à partir du Registre GCL — ne vaut pas attestation de l'ARSP » ; la plateforme n'envoie rien a l'ARSP ;
- export scelle d'une transmission a une autorite : empreinte SHA-256 et sceau HMAC enregistres au journal.
"""

import io

from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Spacer, Table, TableStyle

from ownership_registry import defaults, presenters
from tco.pdf import FONT, FONT_BOLD, LINE_COLOR, MARGIN, MUTED, PAGE_H, PAGE_W, WIDTH, _p, _register_fonts, _styles, color

HEADER = "Génération Contenu Local · Registre GCL de la propriété réelle (outil du Programme)"


def _table(rows: list, st: dict, widths=None, head: list | None = None) -> Table:
    data = []
    if head:
        data.append([_p(h, st["head"]) for h in head])
    data += [[_p(c, st["cell"]) for c in row] for row in rows]
    if not data:
        data = [[_p("Néant", st["cell"])]]
    table = Table(data, colWidths=widths, repeatRows=1 if head else 0)
    style = [("GRID", (0, 0), (-1, -1), 0.4, LINE_COLOR), ("VALIGN", (0, 0), (-1, -1), "TOP")]
    if head:
        style.append(("BACKGROUND", (0, 0), (-1, 0), color("navy")))
    table.setStyle(TableStyle(style))
    return table


def _pct(value) -> str:
    try:
        return f"{float(value):.2f}".replace(".", ",") + " %"
    except (TypeError, ValueError):
        return "-"


def _body(d, st: dict, *, identity: bool) -> list:
    data = presenters.detail(d, "INTERNAL" if identity else "PRINCIPAL")
    c = data["content"]
    company = c["company"] or {}
    story = [
        _p("A. Identification de l'entreprise", st["h2"]),
        _table(
            [
                ["Dénomination sociale", company.get("name", "")],
                ["Forme juridique", company.get("legal_form", "")],
                ["N° RCCM", company.get("rccm", "")],
                ["Identification nationale", company.get("id_nat", "")],
                ["Numéro Impôt", company.get("tax_number", "")],
                ["Siège social", company.get("head_office", "")],
                ["Activité principale inscrite au RCCM", company.get("main_activity", "")],
                ["Secteur (Art. 22, Loi n° 26/018)", (data["computation"].get("threshold") or {}).get("label", "")],
                ["Effectif salarié total / dont Congolais", f"{company.get('employees_total', '')} / {company.get('employees_congolese', '')}"],
                ["Capital social", f"{company.get('share_capital', '')} {company.get('capital_currency', '')}"],
                ["Statut de la vérification", data.get("outcome_label") or data["status_label"]],
            ],
            st,
            [WIDTH * 0.4, WIDTH * 0.6],
        ),
    ]
    entities = {e["id"]: e for e in c["entities"]}
    persons = {p["id"]: p for p in c["persons"]}

    def name(node_id):
        return (entities.get(node_id) or {}).get("name") or (persons.get(node_id) or {}).get("full_name") or "-"

    subject = next((e for e in c["entities"] if e["is_subject"]), None)
    direct = [h for h in c["holdings"] if subject and h["held_id"] == subject["id"]]
    story += [
        _p("B. Associés directs", st["h2"]),
        _table(
            [[name(h["holder_id"]), _pct(h["capital_pct"]), _pct(h["votes_pct"])] for h in direct],
            st,
            [WIDTH * 0.6, WIDTH * 0.2, WIDTH * 0.2],
            ["Associé", "% du capital", "% des votes"],
        ),
        _p("E. Chaîne de détention indirecte", st["h2"]),
        _table(
            [
                [
                    name(h["held_id"]),
                    f"{entities[h['held_id']]['country']} {entities[h['held_id']]['registration_number']}",
                    name(h["holder_id"]),
                    _pct(h["capital_pct"]),
                ]
                for h in c["holdings"]
                if not subject or h["held_id"] != subject["id"]
            ],
            st,
            [WIDTH * 0.3, WIDTH * 0.2, WIDTH * 0.3, WIDTH * 0.2],
            ["Maillon", "Pays et n° d'immatriculation", "Détenu par", "% détenu"],
        ),
        _p("C. Bénéficiaires effectifs", st["h2"]),
    ]
    detail_rows = {r["person_id"]: r for r in data["computation"].get("pcr_detail", [])}
    for p in c["persons"]:
        r = detail_rows.get(p["id"], {})
        rows = [
            ["Nom, post-nom, prénom", p["full_name"]],
            ["Date et lieu de naissance", f"{p.get('birth_date') or ''} {p.get('birth_place') or ''}"],
            ["Nationalité(s)", ", ".join(p.get("nationalities") or [])],
            [
                "Pièce d'identité",
                (p.get("id_document_type") or "")
                + (f" n° {p['id_document_number']}" if identity and p.get("id_document_number") else " (vérifiée par la Cellule)"),
            ],
            ["Fonction dans l'entreprise", p.get("function") or ""],
            ["Nature de l'intérêt", ", ".join(p.get("interests") or [])],
            ["Participation directe / indirecte", f"{_pct(r.get('direct'))} / {_pct(r.get('indirect'))}"],
            [
                "Personne politiquement exposée",
                ("Oui : " + (p.get("pep_function") or "") + " " + (p.get("pep_period") or "")) if p.get("is_pep") else "Non",
            ],
        ]
        if identity:
            rows.insert(3, ["Adresse de résidence", p.get("address") or ""])
        if p.get("nominee_established"):
            rows.append(["Mention de la Cellule", "Prête-nom établi : parts exclues des indicateurs"])
        story += [_table(rows, st, [WIDTH * 0.4, WIDTH * 0.6]), Spacer(1, 2 * mm)]
    answers = c.get("answers") or {}
    story += [
        _p("D. Contrôle par d'autres moyens", st["h2"]),
        _table(
            [[x["kind"], x.get("parties", ""), x.get("powers", "")] for x in c["controls"]],
            st,
            [WIDTH * 0.25, WIDTH * 0.35, WIDTH * 0.4],
            ["Nature", "Parties", "Pouvoirs conférés"],
        ),
        _p("F. Relations d'affaires et flux financiers", st["h2"]),
        _table(
            [[f["kind"], f["counterparty"], f.get("annual_amount") or "", f.get("currency") or ""] for f in c["flows"]],
            st,
            [WIDTH * 0.3, WIDTH * 0.4, WIDTH * 0.15, WIDTH * 0.15],
            ["Nature", "Contrepartie", "Montant annuel", "Devise"],
        ),
        _p(
            "Participation de GCL Group SAS : " + (f"Oui : {answers.get('gclGroupPct')} %" if answers.get("gclGroupParticipation") else "Non"),
            st["base"],
        ),
        _p("F bis. Travailleurs congolais actionnaires", st["h2"]),
        _table(
            [[e["full_name"], e.get("function", ""), ", ".join(e.get("nationalities") or []), _pct(e["capital_pct"])] for e in c["employees"]],
            st,
            None,
            ["Salarié", "Fonction", "Nationalité", "% du capital"],
        ),
        _p("F ter. Dividendes des trois derniers exercices", st["h2"]),
        _table(
            [
                [
                    str(x["fiscal_year"]),
                    x.get("total_amount") or ("Aucune distribution" if not x["distributed"] else ""),
                    x.get("congolese_amount") or "",
                    {True: "Oui", False: "Non"}.get(x.get("paid_in_rdc_accounts"), "-"),
                ]
                for x in c["dividends"]
            ],
            st,
            None,
            ["Exercice", "Dividendes distribués", "Dont versés aux associés congolais", "Comptes en RDC"],
        ),
    ]
    comp = data["computation"]
    if comp.get("ok"):
        story += [
            _p("G. Indicateurs de conformité du capital (Art. 16)", st["h2"]),
            _table(
                [
                    [
                        "1. Société à capitaux congolais",
                        comp["indicator1"]["display"],
                        comp["indicator1"]["threshold_display"],
                        "atteint" if comp["indicator1"]["reached"] else "non atteint",
                    ],
                    [
                        "2. Part congolaise réelle (PCR)",
                        comp["pcr"]["display"],
                        comp["pcr"]["threshold_display"],
                        {True: "atteint", False: "non atteint"}.get(comp["pcr"]["reached"], "-"),
                    ],
                    [
                        "3. Travailleurs congolais",
                        comp["workers"]["display"],
                        comp["workers"]["threshold_display"],
                        {True: "atteint", False: "non atteint"}.get(comp["workers"]["reached"], "-"),
                    ],
                ],
                st,
                [WIDTH * 0.4, WIDTH * 0.2, WIDTH * 0.2, WIDTH * 0.2],
                ["Indicateur", "Résultat", "Seuil", "Appréciation"],
            ),
            _p(defaults.DISCLAIMER + ".", st["note"]),
        ]
    if data.get("reserve"):
        story.append(_p(f"Réserve : {data['reserve']['text']} (à régulariser avant le {data['reserve']['deadline']}).", st["base"]))
    if data.get("pep_mention"):
        story.append(_p("Mention : " + data["pep_mention"] + ".", st["base"]))
    return story


def _build(story: list, *, title: str, watermark: str | None = None, footer: str = "") -> bytes:
    _register_fonts()
    buffer = io.BytesIO()

    def on_page(canvas, doc):
        canvas.saveState()
        canvas.setFillColor(color("navy"))
        canvas.rect(0, PAGE_H - 9 * mm, PAGE_W, 9 * mm, fill=1, stroke=0)
        canvas.setFillColor(colors.white)
        canvas.setFont(FONT_BOLD, 8)
        canvas.drawString(MARGIN, PAGE_H - 6 * mm, HEADER)
        canvas.setFont(FONT, 7)
        canvas.setFillColor(MUTED)
        canvas.drawString(MARGIN, 10 * mm, footer[:150])
        canvas.drawRightString(PAGE_W - MARGIN, 10 * mm, f"Page {doc.page}")
        if watermark:
            canvas.setFillColor(colors.Color(0.75, 0.1, 0.1, alpha=0.18))
            canvas.setFont(FONT_BOLD, 15)
            canvas.translate(PAGE_W / 2, PAGE_H / 2)
            canvas.rotate(35)
            for i, line in enumerate(watermark.split("\n")):
                canvas.drawCentredString(0, 20 - i * 22, line)
        canvas.restoreState()

    doc = SimpleDocTemplate(
        buffer,
        leftMargin=MARGIN,
        rightMargin=MARGIN,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=title,
        author="Registre GCL de la propriété réelle",
    )
    doc.build(story, onFirstPage=on_page, onLaterPages=on_page)
    return buffer.getvalue()


def consultation_pdf(consultation, consultant_name: str) -> bytes:
    _register_fonts()
    st = _styles()
    when = timezone.localtime().strftime("%d/%m/%Y %H:%M")
    mark = f"Confidentiel : usage limité au marché n° {consultation.market_reference}\n{consultant_name} · {consultation.organisation}\n{when}"
    story = [
        _p("Déclaration des bénéficiaires effectifs : consultation contrôlée", st["title"]),
        _p(f"Consultée par {consultant_name} ({consultation.organisation}) le {when}, motif : {consultation.motive}", st["subtitle"]),
        _p(defaults.PRIVATE_TOOL_NOTE, st["note"]),
        Spacer(1, 4 * mm),
        *_body(consultation.declaration, st, identity=False),
    ]
    return _build(
        story,
        title="Consultation · Registre GCL",
        watermark=mark,
        footer=f"Confidentiel : usage limité au marché n° {consultation.market_reference} · {consultant_name}",
    )


def arsp_document(declaration) -> bytes:
    _register_fonts()
    st = _styles()
    story = [
        _p("Éléments pour la déclaration sous serment des propriétaires réels (Art. 9 bis, Loi n° 26/017)", st["title"]),
        _p(defaults.ARSP_MENTION, st["verdict"]),
        _p(
            "Document à déposer par l'entreprise elle-même auprès de l'ARSP. La plateforme du Programme GCL n'envoie rien à l'ARSP. "
            "Il reprend les propriétaires réels, les pactes, les dividendes, la chaîne de détention et l'organigramme de direction déclarés.",
            st["note"],
        ),
        Spacer(1, 4 * mm),
        *_body(declaration, st, identity=True),
        _p("Organigramme de direction (dirigeants effectifs déclarés)", st["h2"]),
        _table(
            [[p.full_name, p.function or "", ", ".join(p.nationalities or [])] for p in declaration.persons.filter(is_effective_manager=True)],
            st,
            None,
            ["Dirigeant", "Fonction", "Nationalité(s)"],
        ),
        Spacer(1, 4 * mm),
        _p(defaults.ARSP_MENTION, st["verdict"]),
    ]
    return _build(story, title="Préparation de la déclaration ARSP", footer=defaults.ARSP_MENTION)


def authority_export(declaration, transmission) -> bytes:
    _register_fonts()
    st = _styles()
    story = [
        _p("Transmission à une autorité : export scellé", st["title"]),
        _table(
            [
                ["Autorité requérante", transmission.authority],
                ["Référence de la demande", transmission.reference],
                ["Date de la demande", transmission.request_date.strftime("%d/%m/%Y")],
                ["Périmètre", transmission.scope],
                ["Pièce reçue (empreinte SHA-256)", transmission.request_piece_sha256],
                ["Export généré le", timezone.localtime().strftime("%d/%m/%Y %H:%M")],
                ["Identifiant de la transmission", str(transmission.id)],
            ],
            st,
            [WIDTH * 0.35, WIDTH * 0.65],
        ),
        _p(defaults.PRIVATE_TOOL_NOTE, st["note"]),
        Spacer(1, 4 * mm),
        *_body(declaration, st, identity=True),
        _p("L'empreinte SHA-256 de ce fichier et son sceau sont enregistrés au journal chaîné du Registre.", st["note"]),
    ]
    return _build(story, title="Transmission · Registre GCL", footer=f"Export scellé, transmission {transmission.id}")
