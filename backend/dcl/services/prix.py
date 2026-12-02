"""
Classement du Prix du Bon Berger du Contenu Local (specification §8) : calcule UNIQUEMENT a partir des donnees
de la plateforme (aucune saisie manuelle du score), un classement par sous-entree, regle de l'edition en base
(`dcl_prix_editions`), departage dans l'ordre prevu, retrait des communautes dont le sondage depasse le seuil.
"""

from decimal import Decimal

from django.db.models import Max, Q

from core.errors import NotFoundError
from dcl import params
from dcl.enums import CodeJalon, CriterePrix, StatutDemande, StatutEglise, StatutProjet, Tradition
from dcl.models import Eglise, EmploiDeclare, FideleEglise, Jalon, PrixEdition, Projet, SondagePrix
from dcl.services.common import eglise_resume, j

ACTIFS_2028 = (StatutProjet.FINANCE, StatutProjet.EN_ACCOMPAGNEMENT, StatutProjet.MATURE)


def get_edition(edition: int) -> PrixEdition:
    row = PrixEdition.objects.filter(edition=edition).first()
    if row is None:
        raise NotFoundError("Édition inconnue.")
    return row


def current_edition() -> PrixEdition | None:
    from django.utils import timezone

    return (
        PrixEdition.objects.filter(date_arret__gte=timezone.now()).order_by("edition").first()
        or PrixEdition.objects.order_by("-edition").first()
    )


def _members_2027(eglise: Eglise, arret) -> tuple[int, object]:
    """G1 : membres valides au depot d'un projet, encore rattaches a la date d'arret (ni retires, ni annules pour fraude)."""
    qs = FideleEglise.objects.filter(eglise=eglise, depuis__lte=arret, demande__statut=StatutDemande.RECOMMANDE, annule_fraude=False).filter(
        Q(jusqu_au__isnull=True) | Q(jusqu_au__gt=arret)
    )
    return qs.count(), qs.aggregate(m=Max("depuis"))["m"]


def _row_2027(eglise: Eglise, arret) -> dict:
    value, reached = _members_2027(eglise, arret)
    projets = Projet.objects.filter(eglise=eglise, valide_le__isnull=False, valide_le__lte=arret)
    return {
        "valeur": value,
        "departage": {
            "projets_valides": projets.count(),
            "projets_finances": projets.filter(finance_le__isnull=False, finance_le__lte=arret).count(),
            "date_atteinte_total": j(reached),
        },
        "_sort": (
            -value,
            -projets.count(),
            -projets.filter(finance_le__isnull=False, finance_le__lte=arret).count(),
            reached.timestamp() if reached else 0,
        ),
    }


def _row_2028(eglise: Eglise, arret) -> dict:
    """G2 : entreprises creees (projet valide, finance par la communaute, M3 atteste, toujours actif) ; une fois chacune."""
    projets = Projet.objects.filter(
        eglise=eglise, valide_le__isnull=False, statut__in=ACTIFS_2028, jalons__code=CodeJalon.M3, jalons__atteste_le__lte=arret
    ).distinct()
    ids = list(projets.values_list("id", flat=True))
    emplois = 0
    for pid in ids:
        last = EmploiDeclare.objects.filter(projet_id=pid, periode__lte=arret.date()).order_by("-periode").first()
        emplois += last.emplois if last else 0
    attestees = Jalon.objects.filter(projet_id__in=ids, code=CodeJalon.M12, atteste_le__isnull=False, atteste_le__lte=arret).count()
    femmes = projets.filter(porteur_femme=True).count()
    part = round(femmes / len(ids), 4) if ids else 0
    return {
        "valeur": len(ids),
        "departage": {"emplois_declares": emplois, "entreprises_attestees": attestees, "part_femmes": part},
        "_sort": (-len(ids), -emplois, -attestees, -part),
    }


def ranking(edition: int, tradition: str | None = None) -> dict:
    rule = get_edition(edition)
    traditions = [tradition] if tradition else list(Tradition.values)
    sondages = {s.eglise_id: s for s in SondagePrix.objects.filter(edition=rule)}
    out = []
    for t in traditions:
        rows = []
        for eglise in Eglise.objects.filter(tradition=t, statut=StatutEglise.ACTIVE):
            row = _row_2027(eglise, rule.date_arret) if rule.critere == CriterePrix.FIDELES_INSCRITS else _row_2028(eglise, rule.date_arret)
            sondage = sondages.get(eglise.id)
            share = Decimal(sondage.non_confirmes) / sondage.echantillon if sondage and sondage.echantillon else Decimal(0)
            row.update(
                {
                    "eglise": eglise_resume(eglise),
                    "sondage": {"echantillon": sondage.echantillon, "non_confirmes": sondage.non_confirmes} if sondage else None,
                    # G5 : au-dela du seuil de cas non confirmes, la communaute est retiree du classement de l'edition.
                    "retiree": bool(sondage) and share > rule.seuil_sondage,
                }
            )
            rows.append(row)
        ranked = sorted((r for r in rows if not r["retiree"]), key=lambda r: r["_sort"])
        for i, r in enumerate(ranked, start=1):
            r["rang"] = i
        for r in rows:
            r.pop("_sort")
            r.setdefault("rang", None)
        out.append({"tradition": t, "sous_entree": Tradition(t).label, "classement": ranked, "retirees": [r for r in rows if r["retiree"]]})
    return {
        "edition": rule.edition,
        "critere": rule.critere,
        "date_arret": j(rule.date_arret),
        "seuil_sondage": j(rule.seuil_sondage),
        "nom_prix": params.get("nom_prix"),
        "sous_entrees": out,
    }


def position(eglise: Eglise) -> dict | None:
    rule = current_edition()
    if rule is None:
        return None
    data = ranking(rule.edition, eglise.tradition)["sous_entrees"][0]
    for r in data["classement"] + data["retirees"]:
        if r["eglise"]["id"] == j(eglise.id):
            return {
                "edition": rule.edition,
                "critere": rule.critere,
                "date_arret": j(rule.date_arret),
                "rang": r["rang"],
                "valeur": r["valeur"],
                "sur": len(data["classement"]),
            }
    return None


def editions() -> list[dict]:
    return [
        {"edition": e.edition, "critere": e.critere, "date_arret": j(e.date_arret), "seuil_sondage": j(e.seuil_sondage)}
        for e in PrixEdition.objects.all()
    ]


def set_edition(data: dict) -> list[dict]:
    PrixEdition.objects.update_or_create(
        edition=data["edition"],
        defaults={"critere": data["critere"], "date_arret": data["date_arret"], "seuil_sondage": data.get("seuil_sondage", Decimal("0.10"))},
    )
    return editions()


def record_survey(edition: int, eglise_id, echantillon: int, non_confirmes: int, comment: str, actor_id) -> dict:
    from core.errors import ValidationError

    rule = get_edition(edition)
    eglise = Eglise.objects.filter(id=eglise_id).first()
    if eglise is None:
        raise NotFoundError("Communauté introuvable.")
    if non_confirmes > echantillon or echantillon <= 0:
        raise ValidationError("Échantillon incohérent.")
    SondagePrix.objects.update_or_create(
        edition=rule,
        eglise=eglise,
        defaults={"echantillon": echantillon, "non_confirmes": non_confirmes, "commentaire": comment or "", "saisi_par_id": actor_id},
    )
    return ranking(edition, eglise.tradition)
