"""
Bibliotheque du Kit Foi et Prospérité (specification §12, 07_Kit) : contenu charge par l'equipe editoriale
(jamais code en dur), versions, validation (religieuse pour les guides du Vendredi), calendrier des themes,
guide du mois, version fidele, modeles pre-remplis et statistiques d'usage.
"""

import re

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Max

from core.audit import write_audit_log
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from dcl import calendar, params
from dcl.enums import LIBELLES, ActionUsage, CategorieRessource, RangAmbassadeur, RoleEglise, SabbatHoraire, StatutRessource, Tradition
from dcl.models import CycleCalendrier, Eglise, EgliseRole, RessourceKit, RessourceUsage
from dcl.services.common import j, now, unprocessable

EDITABLE_FIELDS = (
    "titre",
    "references_txt",
    "idee_centrale",
    "theme_session",
    "contenu_md",
    "visible_fidele",
    "fichier_id",
    "tradition",
    "mois_cycle",
)
# Seuls ces modeles peuvent porter le code de la communaute (le PV de comptage et le rapport) ; jamais l'affiche
# ni le message WhatsApp : le code se demande au pasteur (K7).
CODE_ALLOWED = {"MOD-PV", "MOD-RT"}


def _is_friday_guide(r: RessourceKit) -> bool:
    return r.categorie == CategorieRessource.GUIDE_MENSUEL and r.tradition == Tradition.MUSULMAN_VENDREDI


def sections(md: str) -> list[dict]:
    """Decoupe le Markdown par intertitres (Textes, Idee centrale, Plan, Illustration... Pendant / Apres le sabbat)."""
    out, current = [], None
    for line in (md or "").splitlines():
        heading = re.match(r"^#{1,4}\s+(.*)$", line.strip())
        if heading:
            current = {"titre": heading.group(1).strip(), "contenu": ""}
            out.append(current)
        elif current is not None:
            current["contenu"] += line + "\n"
    for s in out:
        s["contenu"] = s["contenu"].strip()
    return out


def resource_dict(r: RessourceKit, *, version: str = "complete") -> dict:
    """`fidele` : titre, references, idee centrale et theme de la Session seulement (K5) ; sauf kit commun visible du fidele."""
    data = {
        "id": j(r.id),
        "code": r.code,
        "version": r.version,
        "categorie": r.categorie,
        "tradition": r.tradition,
        "mois_cycle": r.mois_cycle,
        "titre": r.titre,
        "references_txt": r.references_txt,
        "idee_centrale": r.idee_centrale,
        "theme_session": r.theme_session,
        "statut": r.statut,
        "validation_religieuse": r.validation_religieuse,
        "visible_fidele": r.visible_fidele,
        "fichier_id": j(r.fichier_id),
    }
    if version == "fidele" and r.categorie == CategorieRessource.GUIDE_MENSUEL:
        return data
    data["contenu_md"] = r.contenu_md
    data["sections"] = sections(r.contenu_md)
    if r.tradition == Tradition.ADVENTISTE_SABBAT and r.categorie == CategorieRessource.GUIDE_MENSUEL:
        # K6 : « Pendant le sabbat » et « Après le sabbat », avec l'horaire retenu.
        data["apres_sabbat_horaire"] = SabbatHoraire(params.get("sabbat_horaire")).label
    if version == "back-office":
        data.update(
            {
                "valide_le": j(r.valide_le),
                "valide_par": r.valide_par.full_name if r.valide_par_id else None,
                "validation_religieuse_le": j(r.validation_religieuse_le),
                "validation_religieuse_par": r.validation_religieuse_par.full_name if r.validation_religieuse_par_id else None,
                "commentaire": r.commentaire,
                "cree_le": j(r.cree_le),
            }
        )
    return data


# --- Back-office ------------------------------------------------------------------------------------------


def _check_shape(categorie, tradition, mois_cycle) -> None:
    if categorie == CategorieRessource.GUIDE_MENSUEL and (not tradition or not mois_cycle):
        raise ValidationError("Un guide mensuel a une tradition et un mois du cycle (1 à 12).")
    if categorie != CategorieRessource.GUIDE_MENSUEL and mois_cycle:
        raise ValidationError("Seuls les guides mensuels ont un mois du cycle.")


def create(data: dict, actor_id) -> dict:
    _check_shape(data["categorie"], data.get("tradition"), data.get("mois_cycle"))
    code = data["code"].strip().upper()
    with transaction.atomic():
        last = RessourceKit.objects.filter(code=code).aggregate(m=Max("version"))["m"] or 0
        r = RessourceKit.objects.create(
            code=code,
            version=last + 1,
            categorie=data["categorie"],
            tradition=data.get("tradition") or None,
            mois_cycle=data.get("mois_cycle"),
            titre=data["titre"].strip(),
            references_txt=data.get("references_txt") or "",
            idee_centrale=data.get("idee_centrale") or "",
            theme_session=data.get("theme_session") or "",
            contenu_md=data["contenu_md"],
            visible_fidele=bool(data.get("visible_fidele")),
            fichier_id=data.get("fichier_id"),
            cree_par_id=actor_id,
        )
        write_audit_log(
            user_id=actor_id,
            action="dcl.ressource_create",
            resource_type="DclRessource",
            resource_id=r.id,
            after={"code": code, "version": r.version},
        )
    return resource_dict(r, version="back-office")


def update(r: RessourceKit, data: dict, actor_id) -> dict:
    """Une ressource VALIDE (ou archivee) n'est jamais modifiee : la modification cree une nouvelle version A_VALIDER."""
    _check_shape(r.categorie, data.get("tradition", r.tradition), data.get("mois_cycle", r.mois_cycle))
    if r.statut in (StatutRessource.BROUILLON, StatutRessource.A_VALIDER):
        for k in EDITABLE_FIELDS:
            if k in data:
                setattr(r, k, data[k] if data[k] is not None else ("" if k not in ("tradition", "mois_cycle", "fichier_id") else None))
        # Le texte change : la validation religieuse eventuelle ne vaut plus.
        r.validation_religieuse, r.validation_religieuse_par_id, r.validation_religieuse_le = False, None, None
        r.save()
        return resource_dict(r, version="back-office")
    with transaction.atomic():
        last = RessourceKit.objects.filter(code=r.code).aggregate(m=Max("version"))["m"]
        fields = {k: getattr(r, k) for k in EDITABLE_FIELDS}
        fields.update({k: v for k, v in data.items() if k in EDITABLE_FIELDS})
        new = RessourceKit.objects.create(
            code=r.code, version=last + 1, categorie=r.categorie, statut=StatutRessource.A_VALIDER, cree_par_id=actor_id, **fields
        )
        write_audit_log(
            user_id=actor_id,
            action="dcl.ressource_version",
            resource_type="DclRessource",
            resource_id=new.id,
            after={"code": r.code, "version": new.version},
        )
    return resource_dict(new, version="back-office")


def set_status(r: RessourceKit, statut: str, religious: bool, comment: str, auth) -> dict:
    from dcl.access import GCL, RELIGIOUS

    with transaction.atomic():
        r = RessourceKit.objects.select_for_update().get(id=r.id)
        if religious:
            if not auth.has(RELIGIOUS):
                raise ForbiddenError("La validation religieuse est réservée au validateur religieux désigné par GCL.")
            if not _is_friday_guide(r):
                raise ValidationError("La validation religieuse concerne les guides du Vendredi.")
            r.validation_religieuse, r.validation_religieuse_par_id, r.validation_religieuse_le = True, auth.user_id, now()
        if statut == StatutRessource.VALIDE:
            if not auth.has(GCL) and not (religious and auth.has(RELIGIOUS)):
                raise ForbiddenError("La validation éditoriale revient à l'équipe GCL.")
            if r.statut != StatutRessource.A_VALIDER:
                raise ConflictError("Seule une ressource « à valider » peut être validée.")
            if _is_friday_guide(r) and not r.validation_religieuse:
                raise unprocessable("VALIDATION_RELIGIEUSE_REQUISE", "Un guide du Vendredi exige une validation religieuse enregistrée.")
            # K8 : l'ancienne version validee est archivee ; une seule version VALIDE par code.
            RessourceKit.objects.filter(code=r.code, statut=StatutRessource.VALIDE).exclude(id=r.id).update(statut=StatutRessource.ARCHIVE)
            r.valide_par_id, r.valide_le = auth.user_id, now()
        elif statut == StatutRessource.A_VALIDER:
            if r.statut not in (StatutRessource.BROUILLON, StatutRessource.A_VALIDER):
                raise ConflictError("Seul un brouillon passe « à valider ».")
            if not auth.has(GCL) and not religious:
                raise ForbiddenError("Action réservée à l'équipe éditoriale GCL.")
        elif statut == StatutRessource.ARCHIVE:
            if not auth.has(GCL):
                raise ForbiddenError("Action réservée à l'équipe éditoriale GCL.")
        r.statut = statut
        r.commentaire = comment or r.commentaire
        r.save()
        write_audit_log(
            user_id=auth.user_id,
            action="dcl.ressource_statut",
            resource_type="DclRessource",
            resource_id=r.id,
            after={"statut": statut, "religieuse": religious},
        )
    return resource_dict(r, version="back-office")


def back_office_list(filters: dict) -> list[dict]:
    qs = RessourceKit.objects.select_related("valide_par", "validation_religieuse_par")
    for key in ("categorie", "tradition", "mois_cycle", "statut"):
        if filters.get(key):
            qs = qs.filter(**{key: filters[key]})
    return [resource_dict(r, version="back-office") for r in qs]


def get(resource_id) -> RessourceKit:
    from applications.services import parse_uuid

    pk = parse_uuid(resource_id)
    r = RessourceKit.objects.select_related("valide_par", "validation_religieuse_par").filter(id=pk).first() if pk else None
    if r is None:
        raise NotFoundError("Ressource introuvable.")
    return r


def set_cycle(rows: list[dict]) -> list[dict]:
    with transaction.atomic():
        for row in rows:
            CycleCalendrier.objects.update_or_create(
                tradition=row["tradition"], annee=row["annee"], mois=row["mois"], defaults={"mois_cycle": row["mois_cycle"]}
            )
    return cycle(None, None)


def cycle(tradition, annee) -> list[dict]:
    qs = CycleCalendrier.objects.all().order_by("tradition", "annee", "mois")
    if tradition:
        qs = qs.filter(tradition=tradition)
    if annee:
        qs = qs.filter(annee=annee)
    return [{"tradition": c.tradition, "annee": c.annee, "mois": c.mois, "mois_cycle": c.mois_cycle} for c in qs]


def usage_stats() -> dict:
    by_action = {k: 0 for k in ActionUsage.values}
    by_tradition: dict = {}
    for row in RessourceUsage.objects.values("action", "eglise__tradition").annotate(n=Count("id")):
        by_action[row["action"]] += row["n"]
        key = row["eglise__tradition"] or "SANS_COMMUNAUTE"
        by_tradition.setdefault(key, {k: 0 for k in ActionUsage.values})[row["action"]] += row["n"]
    return {"par_action": by_action, "par_tradition": by_tradition}


# --- Lecture par les communautes et les fideles ---------------------------------------------------------------


def visible_list(*, traditions: set[str], community: bool, filters: dict) -> list[dict]:
    """K1 : ressources VALIDE seulement ; communes a toutes les traditions incluses ; modeles reserves aux communautes."""
    from django.db.models import Q

    qs = RessourceKit.objects.filter(statut=StatutRessource.VALIDE).filter(Q(tradition__isnull=True) | Q(tradition__in=traditions))
    if filters.get("tradition"):
        qs = qs.filter(Q(tradition__isnull=True) | Q(tradition=filters["tradition"]))
    if filters.get("categorie"):
        qs = qs.filter(categorie=filters["categorie"])
    if filters.get("mois_cycle"):
        qs = qs.filter(mois_cycle=filters["mois_cycle"])
    if not community:
        qs = qs.filter(Q(categorie=CategorieRessource.GUIDE_MENSUEL) | Q(categorie=CategorieRessource.KIT_COMMUN, visible_fidele=True))
    return [resource_dict(r, version="complete" if community else "fidele") for r in qs]


def guide_of_month(tradition: str, *, version: str = "complete") -> dict | None:
    """Guide de la tradition dont le mois du cycle correspond au mois du prochain rendez-vous mensuel (K3, K4)."""
    date = calendar.prochain_mensuel(tradition)
    row = CycleCalendrier.objects.filter(tradition=tradition, annee=date.year, mois=date.month).first()
    if row is None:
        return None
    r = RessourceKit.objects.filter(
        categorie=CategorieRessource.GUIDE_MENSUEL, statut=StatutRessource.VALIDE, tradition=tradition, mois_cycle=row.mois_cycle
    ).first()
    if r is None:
        return None
    return {**resource_dict(r, version=version), "rendez_vous": j(date)}


def record_usage(r: RessourceKit, action: str, user_id, eglise_id=None) -> None:
    RessourceUsage.objects.create(ressource=r, action=action, user_id=user_id, eglise_id=eglise_id)


def _replace_labels(text: str, tradition: str) -> str:
    if tradition != Tradition.MUSULMAN_VENDREDI:
        return text
    for old, new in (
        ("Églises", "mosquées"),
        ("Église", "mosquée"),
        ("église", "mosquée"),
        ("culte", "prière du vendredi"),
        ("pasteur", "imam"),
        ("Pasteur", "Imam"),
    ):
        text = text.replace(old, new)
    return text


def model_pdf(r: RessourceKit, eglise: Eglise, user_id) -> bytes:
    """Modele pre-rempli (nom, Ambassadeur, prochaine date...) ; le code n'apparait que sur le PV et le rapport (K7)."""
    from dcl.pdf import markdown_lines, render

    if r.statut != StatutRessource.VALIDE or r.categorie == CategorieRessource.GUIDE_MENSUEL and r.tradition != eglise.tradition:
        raise NotFoundError("Ressource introuvable.")
    amb = (
        EgliseRole.objects.filter(eglise=eglise, role=RoleEglise.AMBASSADEUR, rang=RangAmbassadeur.TITULAIRE, revoque_le__isnull=True)
        .select_related("user")
        .first()
    )
    levee = calendar.prochaine_levee(eglise.tradition)
    mensuel = calendar.prochain_mensuel(eglise.tradition)
    guide = guide_of_month(eglise.tradition, version="fidele")
    inscription = f"{settings.APP_URL}/foi-et-prosperite/{LIBELLES[Tradition(eglise.tradition)]['slug']}/inscription?communaute={eglise.id}"
    code = eglise.code_eglise if r.code in CODE_ALLOWED else ""
    values = {
        "communaute": eglise.nom,
        "ville": eglise.ville,
        "sous_entree": Tradition(eglise.tradition).label,
        "code": code,
        "ambassadeur": amb.user.full_name if amb else "",
        "telephone_ambassadeur": (amb.user.phone or "") if amb else "",
        "prochaine_date": mensuel.strftime("%d/%m/%Y"),
        "date_levee": levee["date"].strftime("%d/%m/%Y"),
        "trimestre": levee["trimestre"],
        "date_cloture": levee["cloture_soumissions"].strftime("%d/%m/%Y"),
        "theme": guide["titre"] if guide else "",
        "lien_inscription": inscription,
        "horaire": SabbatHoraire(params.get("sabbat_horaire")).label if eglise.tradition == Tradition.ADVENTISTE_SABBAT else "",
    }
    text = r.contenu_md
    for key, value in values.items():
        text = text.replace("{{" + key + "}}", value).replace("{{ " + key + " }}", value)
    text = re.sub(r"\{\{\s*\w+\s*\}\}", "", text)
    if eglise.code_eglise and r.code not in CODE_ALLOWED:
        text = text.replace(eglise.code_eglise, "")
    text = _replace_labels(text, eglise.tradition)
    record_usage(r, ActionUsage.TELECHARGEMENT, user_id, eglise.id)
    lines = [f"Communauté : {eglise.nom}, {Tradition(eglise.tradition).label}"]
    if values["ambassadeur"]:
        lines.append(f"Ambassadeur GCL : {values['ambassadeur']}")
    lines += markdown_lines(text)
    qr = inscription if r.code == "MOD-AFF" else None
    return render(
        _replace_labels(r.titre, eglise.tradition),
        lines,
        subtitle="Kit Foi et Prospérité",
        qr_url=qr,
        qr_label="S'inscrire sur la plateforme GCL",
    )
