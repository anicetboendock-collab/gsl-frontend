"""Rapport de comparaison d'un depot en PDF (section 7.3) : reportlab, police et palette des rapports TCO."""

import io

from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Spacer, Table, TableStyle

from classeurs.models import Depot, IssueDepot, TypeExemplaire
from tco.pdf import FONT, FONT_BOLD, LINE_COLOR, MUTED, _boxed, _p, _register_fonts, _styles, color

ISSUER = "Incubateur Génération Contenu Local"
PAGE_W, PAGE_H = landscape(A4)
MARGIN = 14 * mm
WIDTH = PAGE_W - 2 * MARGIN
NATURES = {"STRUCTURE": "STRUCTURE", "DONNEE": "DONNÉE", "RESULTAT": "RÉSULTAT"}
OK = (IssueDepot.NOUVELLE_VERSION, IssueDepot.SANS_MODIFICATION, IssueDepot.CONFORME)


def _date(moment) -> str:
    return timezone.localtime(moment).strftime("%d/%m/%Y à %H h %M") if moment else "-"


def construire(depot: Depot, *, recalcul=None) -> bytes:
    _register_fonts()
    st = _styles()
    exemplaire = depot.exemplaire
    buffer = io.BytesIO()

    def on_page(canvas, doc):
        canvas.saveState()
        canvas.setFillColor(color("navy"))
        canvas.rect(0, PAGE_H - 9 * mm, PAGE_W, 9 * mm, fill=1, stroke=0)
        canvas.setFillColor(colors.white)
        canvas.setFont(FONT_BOLD, 8)
        canvas.drawString(MARGIN, PAGE_H - 6 * mm, f"Génération Contenu Local · {ISSUER}")
        canvas.drawRightString(PAGE_W - MARGIN, PAGE_H - 6 * mm, exemplaire.identifiant)
        canvas.setFont(FONT, 7)
        canvas.setFillColor(MUTED)
        canvas.drawString(MARGIN, 8 * mm, f"Rapport de comparaison · dépôt du {_date(depot.cree_le)}")
        canvas.drawRightString(PAGE_W - MARGIN, 8 * mm, f"Page {doc.page}")
        canvas.restoreState()

    template = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=MARGIN,
        rightMargin=MARGIN,
        topMargin=16 * mm,
        bottomMargin=15 * mm,
        title=f"Rapport de comparaison · {exemplaire.identifiant}",
        author=ISSUER,
        creator="Plateforme GCL",
    )
    tone = "ok" if depot.issue in OK else "ko"
    story: list = [
        _p(ISSUER, st["subtitle"]),
        _p("Rapport de comparaison d'un classeur déposé", st["title"]),
        Spacer(1, 6),
        _boxed(
            _p(IssueDepot(depot.issue).label, st["verdict"], tone), colors.HexColor("#F4F6FA"), color("malachite" if tone == "ok" else "alert")
        ),
        Spacer(1, 6),
    ]
    infos = [
        ("Identifiant", exemplaire.identifiant),
        ("Outil", f"{exemplaire.outil.libelle} ({exemplaire.outil.reference}), version {exemplaire.version_modele.version}"),
        ("Type", TypeExemplaire(exemplaire.type).label),
        ("Dépôt", f"{_date(depot.cree_le)}, fichier « {depot.nom_fichier} »"),
        ("Comparé à", "l'exemplaire délivré" if depot.version_comparee == 0 else f"la version {depot.version_comparee} enregistrée"),
        ("Nouvelle version", str(depot.version.numero) if depot.version else "aucune"),
        ("Structure conforme", "oui" if depot.structure_conforme else "non"),
        ("Données identiques", "oui" if depot.donnees_identiques else "non"),
        ("Empreinte de structure", depot.empreinte_structure),
        ("Empreinte des données", depot.empreinte_donnees),
    ]
    t = Table([[_p(k, st["cell_bold"]), _p(v, st["cell"])] for k, v in infos], colWidths=[45 * mm, WIDTH - 45 * mm])
    t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.3, LINE_COLOR), ("VALIGN", (0, 0), (-1, -1), "TOP")]))
    story += [t, Spacer(1, 8), _p(f"Écarts ({len(depot.rapport)})", st["h2"])]
    if depot.rapport:
        largeurs = [22 * mm, 30 * mm, 16 * mm, 50 * mm, 40 * mm]
        reste = (WIDTH - sum(largeurs)) / 2
        lignes = [[_p(c, st["head"]) for c in ("Nature", "Feuille", "Cellule", "Ligne", "Colonne", "Avant", "Après")]]
        for e in depot.rapport:
            lignes.append(
                [
                    _p(NATURES.get(e.get("nature"), e.get("nature")), st["cell_bold"], "ko" if e.get("nature") == "STRUCTURE" else None),
                    _p(e.get("feuille"), st["cell"]),
                    _p(e.get("cellule"), st["cell"]),
                    _p(e.get("libelle_ligne") or "-", st["cell"]),
                    _p(e.get("libelle_colonne") or "-", st["cell"]),
                    _p("(vide)" if e.get("avant") is None else e.get("avant"), st["mono"]),
                    _p("(vide)" if e.get("apres") is None else e.get("apres"), st["mono"]),
                ]
            )
        table = Table(lignes, colWidths=largeurs + [reste, reste], repeatRows=1)
        table.setStyle(
            TableStyle(
                [
                    ("GRID", (0, 0), (-1, -1), 0.3, LINE_COLOR),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("BACKGROUND", (0, 0), (-1, 0), color("navy")),
                ]
            )
        )
        story.append(table)
    else:
        story.append(_p("Aucun écart : le fichier déposé est identique à la version enregistrée.", st["base"]))
    if recalcul is not None:
        story += [Spacer(1, 8), _p("Recalcul par la plateforme", st["h2"]), _p(recalcul.get_statut_display(), st["base"])]
        if recalcul.message:
            story.append(_p(recalcul.message, st["note"]))
        for e in recalcul.ecarts[:200]:
            story.append(
                _p(f"{e['feuille']}!{e['cellule']} : {e['message']} (affiché {e['affiche']}, recalculé {e['recalcule']})", st["cell"], "ko")
            )
    story += [
        Spacer(1, 10),
        _p(
            "Seuls les résultats recalculés par la plateforme font foi. Un classeur dont le numéro ou les empreintes ne correspondent "
            "pas au registre de la plateforme n'a aucune valeur pour le Programme.",
            st["note"],
        ),
    ]
    template.build(story, onFirstPage=on_page, onLaterPages=on_page)
    return buffer.getvalue()
