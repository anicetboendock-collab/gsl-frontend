"""
Collecte, comptage et transparence (specification §5, §6) : presences a la Session, PV de comptage co-signes,
dons Mobile Money et virements ENREGISTRES (references, montants), publication a J+7, recus.

GCL ne recoit ni ne traite aucun paiement : la plateforme enregistre ce que le tresorier declare (saisie ou
releve CSV de l'operateur) et publie les montants ; l'argent est sur le compte « Fonds des Bâtisseurs ».
"""

import csv
import datetime
import decimal
import io

from django.db import IntegrityError, transaction
from django.db.models import Sum

from core.audit import write_audit_log
from core.errors import CodedError, ConflictError, ForbiddenError, NotFoundError, ValidationError
from dcl import calendar, notify, params
from dcl.enums import RoleEglise, StatutEglise, StatutProjet, StatutTranche, Tradition, TypeDimanche
from dcl.models import Dimanche, Don, Eglise, FideleProfil, PresenceSession, Projet, PvComptage, PvLigne, PvSignature, Tranche
from dcl.services.common import ZERO, D, change_status, dec, eglise_resume, enc, j, now, phone_fingerprint, unprocessable

COLLECTE_STATUTS = {StatutProjet.ENVOYE_EGLISE, StatutProjet.EN_COLLECTE, StatutProjet.PARTIELLEMENT_FINANCE}
DON_STATUTS = COLLECTE_STATUTS | {StatutProjet.FINANCE}
SIGNING_ROLES = (RoleEglise.PASTEUR, RoleEglise.TRESORIER, RoleEglise.REFERENT, RoleEglise.COMPTEUR_EXTERNE)
GCL_NE_RECOIT_PAS = (
    'GCL ne reçoit pas cet argent. Il est versé sur le compte "Fonds des Bâtisseurs" de l\'Église et décaissé par tranches après '
    "vérification des jalons par GCL."
)
REGLE_EXCEDENT = (
    "Excédent : affecté au prochain projet validé de la même communauté. Insuffisance : projet représenté au trimestre suivant "
    "ou réorganisé par phases par GCL."
)


def _rate():
    """CDF pour 1 USD : dernier taux BCC enregistre (calculateurs TCO), ou None."""
    from tco.models import ExchangeRate

    rate = ExchangeRate.objects.order_by("-date", "-created_at").values_list("rate", flat=True).first()
    return D(rate) if rate else None


def amounts(projet: Projet, *, published_only: bool, at: datetime.date | None = None) -> dict:
    """Montant reuni : PV verrouilles (non remplaces par un rectificatif) et dons ; publie a J+`delai_publication_jours`."""
    at = at or calendar.today()
    delay = datetime.timedelta(days=params.get("delai_publication_jours"))
    totals = {"USD": ZERO, "CDF": ZERO}
    published_on = None
    for line in PvLigne.objects.filter(projet=projet, pv__verrouille_le__isnull=False, pv__remplace_le__isnull=True).select_related(
        "pv__dimanche"
    ):
        publish_day = line.pv.dimanche.date + delay
        if published_only and publish_day > at:
            continue
        totals[line.devise] += line.montant
        published_on = max(published_on or publish_day, publish_day)
    for don in Don.objects.filter(projet=projet):
        publish_day = don.recu_le.astimezone(calendar.KINSHASA).date() + delay
        if published_only and publish_day > at:
            continue
        totals[don.devise] += don.montant
        published_on = max(published_on or publish_day, publish_day)
    rate = _rate()
    equivalent = totals["USD"] + (totals["CDF"] / rate if rate else ZERO)
    return {
        "usd": j(totals["USD"]),
        "cdf": j(totals["CDF"]),
        "equivalent_usd": j(equivalent.quantize(D("0.01"))),
        "taux_cdf_par_usd": j(rate) if rate else None,
        "publie_le": j(published_on) if published_only else None,
    }


def check_financing(projet: Projet, actor_id=None) -> None:
    """Montant cible atteint (tous montants comptes) : FINANCE, premiere tranche DEBLOCABLE."""
    if projet.statut not in (StatutProjet.EN_COLLECTE, StatutProjet.PARTIELLEMENT_FINANCE) or not projet.montant_cible_usd:
        return
    total = D(amounts(projet, published_only=False)["equivalent_usd"])
    if total >= projet.montant_cible_usd:
        change_status(projet, StatutProjet.FINANCE, actor_id, "Montant cible atteint.")
        Tranche.objects.filter(projet=projet, rang=1, statut=StatutTranche.PREVUE).update(statut=StatutTranche.DEBLOCABLE)
        notify.notify(
            notify.church_users(projet.eglise_id, RoleEglise.PASTEUR, RoleEglise.TRESORIER) + [projet.porteur_id],
            "PROJET_FINANCE",
            "Projet financé",
            f"Le projet « {projet.titre} » a atteint son montant cible. La première tranche peut être signée par le pasteur et le trésorier.",
            (notify.IN_APP, notify.EMAIL),
        )


# --- Rendez-vous et presences ----------------------------------------------------------------------------


def ensure_levees(tradition: str, annee: int) -> None:
    """Les levees de fonds existent d'office (le meme jour pour toutes les communautes de la tradition)."""
    for t in range(1, 5):
        date = calendar.levee_fonds(annee, t, tradition)
        Dimanche.objects.get_or_create(
            date=date,
            tradition=tradition,
            type=TypeDimanche.LEVEE_FONDS,
            defaults={
                "trimestre": calendar.code_trimestre(annee, t),
                "cloture_soumissions": calendar.cloture_soumissions(annee, t, tradition),
                "report_dimanche": calendar.report_sabbat(tradition),
            },
        )


def dimanche_dict(d: Dimanche, *, with_participants: bool = False) -> dict:
    data = {
        "id": j(d.id),
        "date": j(d.date),
        "tradition": d.tradition,
        "type": d.type,
        "eglise_hote": eglise_resume(d.eglise_hote),
        "theme": d.theme,
        "mois_cycle": d.mois_cycle,
        "trimestre": d.trimestre,
        "cloture_soumissions": j(d.cloture_soumissions),
        "report_dimanche": d.report_dimanche,
        "horaire": _horaire(d),
    }
    if with_participants:
        # Levee de fonds : toutes les communautes ACTIVE de la meme tradition, et elles seules.
        qs = Eglise.objects.filter(statut=StatutEglise.ACTIVE, tradition=d.tradition)
        if d.type == TypeDimanche.MENSUEL:
            qs = qs.filter(id=d.eglise_hote_id)
        data["communautes"] = [eglise_resume(e) for e in qs]
    return data


def _horaire(d: Dimanche) -> str:
    if d.tradition == Tradition.MUSULMAN_VENDREDI:
        return "Après la prière du vendredi"
    if d.tradition == Tradition.ADVENTISTE_SABBAT:
        return "Le lendemain du sabbat (dimanche)" if d.report_dimanche else "Après le coucher du soleil, à la fin du sabbat"
    return "Après le culte"


def calendar_view(tradition: str, annee: int) -> list[dict]:
    ensure_levees(tradition, annee)
    planned = {(d.date, d.type): d for d in Dimanche.objects.filter(tradition=tradition, date__year=annee).select_related("eglise_hote")}
    rows = []
    for row in calendar.calendrier_annuel(tradition, annee):
        d = planned.get((row["date"], row["type"]))
        if d:
            rows.append(dimanche_dict(d))
        else:
            rows.append(
                {
                    "id": None,
                    "date": j(row["date"]),
                    "tradition": tradition,
                    "type": row["type"],
                    "eglise_hote": None,
                    "theme": "",
                    "mois_cycle": None,
                    "trimestre": row["trimestre"],
                    "cloture_soumissions": j(row.get("cloture_soumissions")),
                    "report_dimanche": calendar.report_sabbat(tradition),
                    "horaire": "",
                }
            )
    return rows


def plan_dimanche(data: dict) -> dict:
    tradition, annee, mois = data["tradition"], data["annee"], data["mois"]
    type_ = data.get("type") or TypeDimanche.MENSUEL
    if type_ == TypeDimanche.LEVEE_FONDS and mois % 3:
        raise ValidationError("Une levée de fonds a lieu en mars, juin, septembre ou décembre.")
    hote = None
    if data.get("eglise_hote_id"):
        hote = Eglise.objects.filter(id=data["eglise_hote_id"], statut=StatutEglise.ACTIVE, tradition=tradition).first()
        if hote is None:
            raise unprocessable("HOTE_INVALIDE", "La communauté hôte doit être active et de la même tradition.")
    elif type_ == TypeDimanche.MENSUEL:
        raise ValidationError("Choisissez la communauté hôte du rendez-vous mensuel.")
    date = calendar.date_planifiee(annee, mois, tradition, type_)
    defaults = {
        "eglise_hote": hote if type_ == TypeDimanche.MENSUEL else None,
        "theme": (data.get("theme") or "").strip(),
        "mois_cycle": data.get("mois_cycle"),
        "report_dimanche": calendar.report_sabbat(tradition),
    }
    if type_ == TypeDimanche.LEVEE_FONDS:
        defaults["trimestre"] = calendar.code_trimestre(annee, mois // 3)
        defaults["cloture_soumissions"] = calendar.cloture_soumissions(annee, mois // 3, tradition)
    d, _ = Dimanche.objects.update_or_create(date=date, tradition=tradition, type=type_, defaults=defaults)
    return dimanche_dict(d, with_participants=True)


def get_dimanche(dimanche_id) -> Dimanche:
    d = Dimanche.objects.select_related("eglise_hote").filter(id=dimanche_id).first()
    if d is None:
        raise NotFoundError("Rendez-vous introuvable.")
    return d


def record_presence(dimanche: Dimanche, eglise: Eglise, qr: str, scanned_by, inscrit_sur_place: bool) -> dict:
    if eglise.tradition != dimanche.tradition or (dimanche.type == TypeDimanche.MENSUEL and dimanche.eglise_hote_id != eglise.id):
        raise ConflictError("Cette communauté n'accueille pas ce rendez-vous.")
    profile = FideleProfil.objects.filter(qr_jeton=(qr or "").strip()).select_related("user").first()
    if profile is None:
        # D2 : acces refuse, avec proposition d'inscription sur place.
        raise CodedError(
            403,
            "QR_INVALIDE",
            "QR code invalide : la Session est réservée aux fidèles inscrits. Proposez l'inscription sur place, puis scannez à nouveau.",
        )
    presence, created = PresenceSession.objects.get_or_create(
        dimanche=dimanche, eglise=eglise, user=profile.user, defaults={"scanne_par_id": scanned_by, "inscrit_sur_place": inscrit_sur_place}
    )
    return {
        "fidele": profile.user.full_name,
        "deja_enregistre": not created,
        "presences": PresenceSession.objects.filter(dimanche=dimanche, eglise=eglise).count(),
    }


# --- PV de comptage ----------------------------------------------------------------------------------------


def pv_dict(pv: PvComptage, *, viewer_id=None) -> dict:
    signatures = list(pv.signatures.select_related("user"))
    return {
        "id": j(pv.id),
        "dimanche": dimanche_dict(pv.dimanche),
        "eglise_id": j(pv.eglise_id),
        "saisi_le": j(pv.saisi_le),
        "verrouille_le": j(pv.verrouille_le),
        "rectifie_pv_id": j(pv.rectifie_pv_id),
        "motif_rectification": pv.motif_rectification,
        "remplace_le": j(pv.remplace_le),
        "lignes": [
            {
                "projet_id": j(line.projet_id),
                "titre": line.projet.titre,
                "reference_collecte": line.projet.reference_collecte,
                "devise": line.devise,
                "montant": j(line.montant),
            }
            for line in pv.lignes.select_related("projet").order_by("projet__titre", "devise")
        ],
        "signatures": [{"nom": s.user.full_name, "role": s.role, "externe": s.externe, "signe_le": j(s.signe_le)} for s in signatures],
        "signe_par_moi": any(str(s.user_id) == str(viewer_id) for s in signatures),
        "signatures_requises": params.get("signataires_pv_min"),
    }


def _validate_lines(eglise: Eglise, lines: list[dict]) -> list[tuple[Projet, str, decimal.Decimal]]:
    out, seen = [], set()
    for line in lines:
        projet = Projet.objects.filter(id=line["projet_id"], eglise=eglise).first()
        if projet is None:
            raise unprocessable("PROJET_HORS_COMMUNAUTE", "Chaque ligne doit viser un projet présenté par votre communauté.")
        if projet.statut not in COLLECTE_STATUTS | {StatutProjet.FINANCE}:
            raise unprocessable("PROJET_NON_PRESENTE", f"Le projet « {projet.titre} » n'est pas présenté à la levée de fonds.")
        key = (projet.id, line["devise"])
        if key in seen:
            raise ValidationError("Une seule ligne par projet et par devise.")
        seen.add(key)
        out.append((projet, line["devise"], D(line["montant"])))
    if not out:
        raise ValidationError("Au moins une ligne.")
    return out


def check_pv_date(dimanche: Dimanche) -> None:
    """Specification §6.2 : le PV est saisi « le jour même » de la levée de fonds (§4.2), jamais avant
    (date du rendez-vous, report du sabbat compris, au fuseau de reference Africa/Kinshasa)."""
    if calendar.today() < dimanche.date:
        raise CodedError(
            409,
            "PV_AVANT_LEVEE",
            f"Le PV de comptage se saisit le jour même de la levée de fonds du {dimanche.date.strftime('%d/%m/%Y')}, "
            "après la collecte : il ne peut pas être enregistré avant cette date.",
            {"date_levee": j(dimanche.date)},
        )


def create_pv(eglise: Eglise, dimanche: Dimanche, lines: list[dict], actor_id, *, rectifie: PvComptage | None = None, motif: str = "") -> dict:
    if dimanche.type != TypeDimanche.LEVEE_FONDS or dimanche.tradition != eglise.tradition:
        raise ConflictError("Un PV de comptage se rattache à une levée de fonds de votre tradition.")
    if eglise.statut != StatutEglise.ACTIVE:
        raise ConflictError("Seules les communautés actives participent à la levée de fonds.")
    check_pv_date(dimanche)
    validated = _validate_lines(eglise, lines)
    with transaction.atomic():
        if rectifie is None and PvComptage.objects.filter(eglise=eglise, dimanche=dimanche, rectifie_pv__isnull=True).exists():
            raise ConflictError("Le PV de ce rendez-vous existe déjà : corrigez-le par un PV rectificatif motivé.")
        pv = PvComptage.objects.create(dimanche=dimanche, eglise=eglise, saisi_par_id=actor_id, rectifie_pv=rectifie, motif_rectification=motif)
        for projet, devise, montant in validated:
            PvLigne.objects.create(pv=pv, projet=projet, devise=devise, montant=montant)
            if projet.statut in (StatutProjet.ENVOYE_EGLISE, StatutProjet.PARTIELLEMENT_FINANCE):
                change_status(projet, StatutProjet.EN_COLLECTE, actor_id, "Présenté à la levée de fonds.")
        write_audit_log(
            user_id=actor_id,
            action="dcl.pv_create",
            resource_type="DclPv",
            resource_id=pv.id,
            after={"rectifie": j(rectifie.id) if rectifie else None},
        )
    return pv_dict(pv, viewer_id=actor_id)


def rectify_pv(pv: PvComptage, lines: list[dict], motif: str, actor_id) -> dict:
    if pv.verrouille_le is None:
        raise ConflictError("Un PV non verrouillé n'a pas besoin de rectificatif : faites-le signer.")
    if not (motif or "").strip():
        raise ValidationError("Motif de rectification obligatoire.")
    return create_pv(pv.eglise, pv.dimanche, lines, actor_id, rectifie=pv, motif=motif.strip())


def sign_pv(pv: PvComptage, user_id, roles: set[str]) -> dict:
    usable = roles & set(SIGNING_ROLES)
    if not usable:
        # J8 : l'Ambassadeur GCL ne signe jamais un PV de comptage.
        raise ForbiddenError("Seuls le pasteur, le trésorier, le référent et le membre extérieur signent un PV de comptage.")
    externe = RoleEglise.COMPTEUR_EXTERNE in usable
    role = RoleEglise.COMPTEUR_EXTERNE if externe else sorted(usable)[0]
    with transaction.atomic():
        pv = PvComptage.objects.select_for_update().get(id=pv.id)
        if pv.verrouille_le:
            raise ConflictError("PV verrouillé : aucune modification possible.")
        try:
            with transaction.atomic():
                PvSignature.objects.create(pv=pv, user_id=user_id, externe=externe, role=role)
        except IntegrityError as exc:
            raise ConflictError("Vous avez déjà signé ce PV.") from exc
        signatures = PvSignature.objects.filter(pv=pv)
        if signatures.count() >= params.get("signataires_pv_min") and signatures.filter(externe=True).exists():
            pv.verrouille_le = now()
            pv.save(update_fields=["verrouille_le"])
            if pv.rectifie_pv_id:
                PvComptage.objects.filter(id=pv.rectifie_pv_id).update(remplace_le=now())
            write_audit_log(user_id=user_id, action="dcl.pv_verrouille", resource_type="DclPv", resource_id=pv.id)
            for projet in Projet.objects.filter(lignes_pv__pv=pv).distinct():
                check_financing(projet, user_id)
    return pv_dict(pv, viewer_id=user_id)


def church_pvs(eglise: Eglise, user_id, roles: set[str]) -> list[dict]:
    qs = PvComptage.objects.filter(eglise=eglise).select_related("dimanche", "dimanche__eglise_hote")
    if roles <= {RoleEglise.COMPTEUR_EXTERNE}:
        # H2 : le membre exterieur ne voit que les PV qu'il doit signer.
        qs = qs.filter(verrouille_le__isnull=True).exclude(signatures__user_id=user_id)
    return [pv_dict(pv, viewer_id=user_id) for pv in qs]


def get_pv(pv_id) -> PvComptage:
    pv = PvComptage.objects.select_related("eglise", "dimanche").filter(id=pv_id).first()
    if pv is None:
        raise NotFoundError("PV introuvable.")
    return pv


# --- Dons Mobile Money et virements (enregistres, jamais traites) ---------------------------------------------


def _donor_user(contact: str):
    if not contact:
        return None
    profile = FideleProfil.objects.filter(telephone_empreinte=phone_fingerprint(contact)).first()
    return profile.user_id if profile else None


def record_don(projet: Projet, data: dict, actor_id, source: str = "SAISIE") -> Don:
    if projet.statut not in DON_STATUTS:
        raise ConflictError("Les dons ne s'enregistrent que pour un projet présenté à la levée de fonds.")
    contact = (data.get("donateur_contact") or "").strip()
    montant = D(str(data["montant"]))
    if montant <= 0 or data["devise"] not in ("USD", "CDF"):
        raise ValidationError("Montant positif et devise USD ou CDF attendus.")
    try:
        with transaction.atomic():
            don = Don.objects.create(
                projet=projet,
                canal=data["canal"],
                devise=data["devise"],
                montant=montant,
                reference_operateur=(data.get("reference_operateur") or "").strip(),
                donateur_nom_chiffre=enc((data.get("donateur_nom") or "").strip()),
                donateur_contact_chiffre=enc(contact),
                donateur_id=_donor_user(contact),
                affichage_nom_autorise=bool(data.get("affichage_nom_autorise")),
                recu_demande=bool(data.get("recu_demande")),
                recu_le=data.get("recu_le") or now(),
                source=source,
                saisi_par_id=actor_id,
            )
    except IntegrityError as exc:
        raise ConflictError("Cette référence d'opérateur est déjà enregistrée pour ce projet.") from exc
    write_audit_log(
        user_id=actor_id,
        action="dcl.don_enregistre",
        resource_type="DclDon",
        resource_id=don.id,
        after={"montant": j(don.montant), "devise": don.devise},
    )
    check_financing(projet, actor_id)
    return don


def import_dons(projet: Projet, content: str, actor_id) -> dict:
    """Releve CSV (separateur `;` ou `,`) : date;reference_collecte;reference_operateur;montant;devise;nom;contact;affichage_nom."""
    sample = content[:2000]
    delimiter = ";" if sample.count(";") >= sample.count(",") else ","
    reader = csv.DictReader(io.StringIO(content), delimiter=delimiter)
    imported, rejected = 0, []
    for index, row in enumerate(reader, start=2):
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        try:
            if row.get("reference_collecte") != projet.reference_collecte:
                raise ValueError("référence de collecte d'un autre projet")
            when = datetime.datetime.fromisoformat(row["date"]) if row.get("date") else now()
            if when.tzinfo is None:
                when = when.replace(tzinfo=calendar.KINSHASA)
            record_don(
                projet,
                {
                    "canal": "MOBILE_MONEY",
                    "devise": (row.get("devise") or "USD").upper(),
                    "montant": row["montant"].replace(",", "."),
                    "reference_operateur": row.get("reference_operateur", ""),
                    "donateur_nom": row.get("nom", ""),
                    "donateur_contact": row.get("contact", ""),
                    "affichage_nom_autorise": row.get("affichage_nom", "").lower() in ("oui", "1", "true", "yes"),
                    "recu_le": when,
                },
                actor_id,
                source="IMPORT_CSV",
            )
            imported += 1
        except (KeyError, ValueError, decimal.InvalidOperation, ConflictError, ValidationError) as exc:
            message = getattr(exc, "message", None) or str(exc) or "ligne invalide"
            rejected.append({"ligne": index, "motif": message})
    return {"importees": imported, "rejetees": rejected}


def don_dict(don: Don, *, with_identity: bool) -> dict:
    data = {
        "id": j(don.id),
        "projet_id": j(don.projet_id),
        "projet": don.projet.titre,
        "canal": don.canal,
        "devise": don.devise,
        "montant": j(don.montant),
        "reference_operateur": don.reference_operateur,
        "affichage_nom_autorise": don.affichage_nom_autorise,
        "recu_demande": don.recu_demande,
        "recu_le": j(don.recu_le),
        "source": don.source,
    }
    if with_identity:
        data["donateur_nom"] = dec(don.donateur_nom_chiffre)
        data["donateur_contact"] = dec(don.donateur_contact_chiffre)
    return data


def church_dons(eglise: Eglise) -> list[dict]:
    return [don_dict(d, with_identity=True) for d in Don.objects.filter(projet__eglise=eglise).select_related("projet")[:500]]


def get_don(don_id) -> Don:
    don = Don.objects.select_related("projet", "projet__eglise").filter(id=don_id).first()
    if don is None:
        raise NotFoundError("Don introuvable.")
    return don


def receipt_pdf(don: Don) -> bytes:
    from dcl.pdf import render

    eglise = don.projet.eglise
    label = "Aumône volontaire (sadaqa)" if eglise.tradition == Tradition.MUSULMAN_VENDREDI else "Don"
    lines = [
        f"## Reçu : {label}",
        f"Projet : {don.projet.titre}",
        f"Référence de collecte : {don.projet.reference_collecte or '-'}",
        f"Communauté : {eglise.nom} ({eglise.ville})",
        f"Montant : {j(don.montant)} {don.devise}, {don.get_canal_display()}",
        f"Référence de l'opérateur : {don.reference_operateur or '-'}",
        f"Date : {don.recu_le.astimezone(calendar.KINSHASA).strftime('%d/%m/%Y')}",
        f"Donateur : {dec(don.donateur_nom_chiffre) or 'Anonyme'}",
        "",
        GCL_NE_RECOIT_PAS,
        "Donner au projet d'un frère ou d'une sœur n'est jamais présenté comme une promesse de retour.",
    ]
    return render("Reçu de contribution", lines, subtitle=f"Foi et Prospérité, {Tradition(eglise.tradition).label}")


# --- Transparence publique ----------------------------------------------------------------------------------


def public_projects(tradition=None) -> list[dict]:
    from dcl.enums import STATUTS_PUBLICS

    qs = Projet.objects.filter(statut__in=STATUTS_PUBLICS, eglise__statut=StatutEglise.ACTIVE).select_related("eglise")
    if tradition:
        qs = qs.filter(eglise__tradition=tradition)
    return [
        {
            "id": j(p.id),
            "titre": p.titre,
            "secteur": p.secteur,
            "eglise": eglise_resume(p.eglise),
            "statut": p.statut,
            "montant_cible_usd": j(p.montant_cible_usd),
            "montant_reuni_publie": amounts(p, published_only=True),
            "trimestre_collecte": p.trimestre_collecte,
        }
        for p in qs.order_by("-envoye_eglise_le")[:200]
    ]


def transparency(projet_id) -> dict:
    from dcl.enums import STATUTS_PUBLICS

    projet = Projet.objects.select_related("eglise").filter(id=projet_id, statut__in=STATUTS_PUBLICS).first()
    if projet is None:
        raise NotFoundError("Projet introuvable.")
    reuni = amounts(projet, published_only=True)
    cible = projet.montant_cible_usd or ZERO
    progress = min(100, int(D(reuni["equivalent_usd"]) * 100 / cible)) if cible else 0
    return {
        "id": j(projet.id),
        "titre": projet.titre,
        "secteur": projet.secteur,
        "description": projet.description,
        "eglise": eglise_resume(projet.eglise),
        "statut": projet.statut,
        "montant_cible_usd": j(projet.montant_cible_usd),
        "montant_reuni_publie": reuni,
        "progression_pourcent": progress,
        "reference_collecte": projet.reference_collecte,
        "trimestre_collecte": projet.trimestre_collecte,
        "fonds_mobile_ref": projet.eglise.fonds_mobile_ref,
        "tranches": [
            {"rang": t.rang, "montant_usd": j(t.montant_usd), "statut": t.statut, "versee_le": j(t.versee_le)} for t in projet.tranches.all()
        ],
        "jalons": [{"code": jl.code, "atteste_le": j(jl.atteste_le)} for jl in projet.jalons.filter(atteste_le__isnull=False)],
        # E6 : seuls les noms des donateurs ayant accepte l'affichage, et seulement une fois leur don publie.
        "donateurs_affiches": _published_names(projet),
        "mention": GCL_NE_RECOIT_PAS,
        "regle_excedent": REGLE_EXCEDENT,
    }


def _published_names(projet: Projet) -> list[str]:
    limit = calendar.today() - datetime.timedelta(days=params.get("delai_publication_jours"))
    names = []
    for don in Don.objects.filter(projet=projet, affichage_nom_autorise=True).order_by("recu_le"):
        if don.recu_le.astimezone(calendar.KINSHASA).date() <= limit:
            name = dec(don.donateur_nom_chiffre)
            if name and name not in names:
                names.append(name)
    return names


def total_dons_par_devise(eglise: Eglise) -> dict:
    rows = Don.objects.filter(projet__eglise=eglise).values("devise").annotate(total=Sum("montant"))
    return {r["devise"]: j(r["total"]) for r in rows}
