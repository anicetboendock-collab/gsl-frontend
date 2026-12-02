"""
Comite technique de l'Incubateur (GCL-SPEC-VAL-2026-01 §3, §7.4, §8, §10 et §11.2 scenario 11 ; GCL-VAL-CDC-2026-01 §2.1 ;
plan d'integration §7.2 ; decision Q5 du 8 novembre 2026).

1. File : sujets publies restes « à valider » au terme du delai de consultation (`SUJETS_DELAI_CONSULTATION_JOURS`,
   60 jours par defaut) compte depuis la PREMIERE invitation : premier envoi d'une campagne d'invitation visant le
   sujet (Lot 3b), premiere relance (Lot 1), a defaut la publication (annonce groupee, decision Q11).
2. Dossier : cahier des charges complet (version courante et versions), validations obtenues ou refusees avec leurs
   blocs confidentiels (le comite y a droit, doc 2 §10 : `sujets.validation.validation_dict`), pieces deposees, historique.
3. Decision motivee (role TECH_COMMITTEE seulement : l'administrateur et le coordonnateur consultent, ne decident pas) :
   « Validé par le Programme » (au moins une preuve deposee), « Non confirmé », ou « Ajourné » (sans changement de
   statut). Proces-verbal genere (PDF) a partir du contenu fige de la decision, dont l'empreinte SHA-256 est conservee.
4. Plafond de 20 % (Q5 : calcule sur les sujets FINANCES) : part des sujets « validés par le Programme » parmi les
   sujets finances. Une decision « Validé par le Programme » est bloquee (409 `PLAFOND_PROGRAMME`) si, le sujet compte
   comme finance, la part depasserait 20 % ; les sujets valides par le Programme encore en attente de financement sont
   comptes comme s'ils l'etaient deja (projection prudente). Calcul serialise par un verrou consultatif PostgreSQL :
   deux decisions simultanees ne peuvent pas franchir ensemble le plafond. Alerte au coordonnateur a 18 %.
"""

from __future__ import annotations

import hashlib
import io
import json
import logging
import math
from datetime import timedelta

from django.conf import settings
from django.db import connection, transaction
from django.db.models import Count, Min, Q
from django.utils import timezone

from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from core.errors import CodedError, ConflictError, ForbiddenError, NotFoundError, PayloadTooLargeError, ValidationError
from core.permissions import AuthContext
from core.serialization import to_json_value
from sujets import access, presenters, workflow
from sujets.models import (
    AlertePlafond,
    DecisionComite,
    DecisionComiteType,
    Evenement,
    PreuveComite,
    SaisineComite,
    Sujet,
    SujetHistorique,
    SujetStatut,
    TypePreuve,
)

logger = logging.getLogger("sujets")
PLAFOND = 0.20
ALERTE = 0.18
DEFAULT_DELAI_CONSULTATION = 60
MAX_PREUVE_OCTETS = 15 * 1024 * 1024
MOTIF_MIN = 20
FINANCES = (SujetStatut.OUVERT, SujetStatut.ATTRIBUE, SujetStatut.EN_COURS, SujetStatut.TERMINE)
EN_ATTENTE_FINANCEMENT = (SujetStatut.VALIDE_PROGRAMME, SujetStatut.OUVERTURE_PROGRAMMEE)
_PLAFOND_LOCK = 0x5355_4A33  # verrou consultatif des decisions du comite (« SUJ3 »)
STATUT_APRES = {
    DecisionComiteType.VALIDE_PROGRAMME: SujetStatut.VALIDE_PROGRAMME,
    DecisionComiteType.NON_CONFIRME: SujetStatut.NON_CONFIRME,
}


# --- Droits ----------------------------------------------------------------------------------------------------------------


def can_read(auth: AuthContext | None) -> bool:
    """Comite technique, administration, coordination (lecture seule pour ces deux derniers)."""
    return any(access.has(auth, p) for p in (access.COMMITTEE, access.MANAGE, access.READ_ALL))


def can_decide(auth: AuthContext | None) -> bool:
    """Seul le comite technique decide (role TECH_COMMITTEE, permission `sujet:committee`)."""
    return access.has(auth, access.COMMITTEE)


def _assert_read(auth) -> None:
    if not can_read(auth):
        raise ForbiddenError("Réservé au comité technique et à l'Incubateur.")


def _assert_decide(auth) -> None:
    if not can_decide(auth):
        raise ForbiddenError("Seul le comité technique dépose des preuves et décide.")


def delai_consultation() -> int:
    return int(getattr(settings, "SUJETS_DELAI_CONSULTATION_JOURS", DEFAULT_DELAI_CONSULTATION))


# --- Plafond de 20 % --------------------------------------------------------------------------------------------------------


def _programme_qs():
    return SujetHistorique.objects.filter(vers_statut=SujetStatut.VALIDE_PROGRAMME).values("sujet_id")


def est_valide_programme(sujet: Sujet) -> bool:
    return SujetHistorique.objects.filter(sujet=sujet, vers_statut=SujetStatut.VALIDE_PROGRAMME).exists()


def plafond() -> dict:
    """Part « validés par le Programme » parmi les sujets finances (Q5), et marge avant le plafond."""
    finances = Sujet.objects.filter(statut__in=FINANCES)
    n_fin = finances.count()
    p_fin = finances.filter(id__in=_programme_qs()).count()
    p_att = Sujet.objects.filter(statut__in=EN_ATTENTE_FINANCEMENT, id__in=_programme_qs()).count()
    programme, base = p_fin + p_att, n_fin + p_att
    # Plus grand k tel que (programme + k) / (base + k) <= 20 % : 5 (programme + k) <= base + k.
    marge = max(0, math.floor((base - 5 * programme) / 4)) if base or programme else 0
    return {
        "sujets_finances": n_fin,
        "programme_finances": p_fin,
        "programme_en_attente": p_att,
        "part": round(p_fin / n_fin, 4) if n_fin else 0.0,
        "part_projetee": round(programme / base, 4) if base else 0.0,
        "plafond": PLAFOND,
        "alerte": ALERTE,
        "marge": marge,
        "peut_valider": 5 * (programme + 1) <= base + 1,
    }


def verifier_alerte() -> bool:
    """Alerte au coordonnateur (back-office et courriel) quand la part atteint 18 % ; renouvelee si elle augmente."""
    from accounts.models import User
    from notifications.services import enqueue_notification

    p = plafond()
    base = p["sujets_finances"] + p["programme_en_attente"]
    part = p["part_projetee"]
    if not base or part < ALERTE:
        return False
    last = AlertePlafond.objects.first()
    if last is not None and float(last.part) >= part and last.cree_le > timezone.now() - timedelta(days=7):
        return False
    programme = p["programme_finances"] + p["programme_en_attente"]
    AlertePlafond.objects.create(programme=programme, finances=base, part=round(part, 4))
    body = (
        f"La part des sujets validés par le Programme atteint {part * 100:.1f} % des sujets financés ({programme} sur {base}). "
        f"Le plafond de 20 % bloque toute nouvelle décision du comité technique qui le dépasserait."
    )
    coordinateurs = User.objects.filter(status="ACTIVE", roles__role="COORDINATOR").values_list("id", flat=True).distinct()
    for user_id in coordinateurs:
        enqueue_notification(
            user_id=user_id,
            type=NotificationType.SUJET_PLAFOND_PROGRAMME,
            channel=NotificationChannel.EMAIL,
            title="Plafond de 20 % presque atteint",
            body=body,
            metadata={"kind": "sujet_plafond_programme", "part": part, "link": f"{settings.APP_URL}/comite-technique"},
        )
    write_audit_log(action="sujet.comite.alerte_plafond", resource_type="sujet", after={"part": part, "programme": programme, "finances": base})
    return True


# --- File du comite ---------------------------------------------------------------------------------------------------------


def premieres_invitations(sujets: list[Sujet]) -> dict:
    """{sujet_id: (date, source)} : campagne d'invitation, relance, a defaut publication."""
    ids = [s.id for s in sujets]
    found: dict = {}

    def keep(sid, when, source):
        if when and (sid not in found or when < found[sid][0]):
            found[sid] = (when, source)

    try:
        from sujets.models import InvitationCampagne

        rows = (
            InvitationCampagne.objects.filter(envoyee_le__isnull=False, campagne__sujets__id__in=ids)
            .values("campagne__sujets__id")
            .annotate(m=Min("envoyee_le"))
        )
        for r in rows:
            keep(r["campagne__sujets__id"], r["m"], "CAMPAGNE")
    except Exception:  # noqa: BLE001 - campagnes du Lot 3b absentes : repli sur les relances et la publication
        logger.warning("sujets.comite.campagnes_indisponibles")
    relances = SujetHistorique.objects.filter(sujet_id__in=ids, evenement=Evenement.RELANCE).values("sujet_id").annotate(m=Min("cree_le"))
    for r in relances:
        keep(r["sujet_id"], r["m"], "RELANCE")
    for s in sujets:
        if s.id not in found and s.publie_le:
            found[s.id] = (s.publie_le, "PUBLICATION")
    return found


def _consultation(sujet: Sujet, premiere: tuple | None, now=None) -> dict:
    now = now or timezone.now()
    if premiere is None:
        return {"premiere_invitation_le": None, "source": None, "echeance_le": None, "echu": False, "jours_restants": None}
    when, source = premiere
    echeance = when + timedelta(days=delai_consultation())
    return {
        "premiere_invitation_le": to_json_value(when),
        "source": source,
        "echeance_le": to_json_value(echeance),
        "echu": now >= echeance,
        "jours_restants": max(0, (echeance - now).days),
    }


def _file_qs():
    return Sujet.objects.filter(publie=True, statut=SujetStatut.A_VALIDER).select_related("version_courante", "guichet")


def file(auth: AuthContext, *, tous: bool = False) -> dict:
    _assert_read(auth)
    sujets = list(_file_qs())
    premieres = premieres_invitations(sujets)
    now = timezone.now()
    from sujets.models import Avis, Validation

    reponses = {
        r["sujet_id"]: r
        for r in Validation.objects.filter(sujet__in=sujets)
        .values("sujet_id")
        .annotate(negatives=Count("id", filter=Q(avis=Avis.NON_CONFIRME)), total=Count("id"))
    }
    preuves = dict(PreuveComite.objects.filter(sujet__in=sujets).values("sujet_id").annotate(n=Count("id")).values_list("sujet_id", "n"))
    ajournes = set(DecisionComite.objects.filter(sujet__in=sujets, decision=DecisionComiteType.AJOURNE).values_list("sujet_id", flat=True))
    items = []
    for s in sujets:
        consultation = _consultation(s, premieres.get(s.id), now)
        if not tous and not consultation["echu"]:
            continue
        r = reponses.get(s.id, {"negatives": 0, "total": 0})
        items.append(
            {
                **presenters.summary(s),
                "consultation": consultation,
                "reponses_negatives": r["negatives"],
                "reponses": r["total"],
                "preuves": preuves.get(s.id, 0),
                "ajourne": s.id in ajournes,
            }
        )
    items.sort(key=lambda i: (i["consultation"]["echeance_le"] or "9999", i["code"]))
    return {"items": items, "total": len(items), "delai_jours": delai_consultation(), "plafond": plafond(), "peut_decider": can_decide(auth)}


# --- Dossier d'un sujet -----------------------------------------------------------------------------------------------------


def _sujet(code: str) -> Sujet:
    sujet = Sujet.objects.select_related("version_courante", "guichet").filter(code=code).first()
    if sujet is None:
        raise NotFoundError("Sujet introuvable.")
    return sujet


def preuve_dict(p: PreuveComite) -> dict:
    return {
        "id": str(p.id),
        "type": p.type,
        "type_label": TypePreuve(p.type).label,
        "description": p.description,
        "nom": p.document.original_name,
        "taille": p.document.size_bytes,
        "empreinte": p.document.checksum_sha256,
        "utilisable": p.document.is_usable,
        "depose_par": p.depose_par.full_name,
        "cree_le": to_json_value(p.cree_le),
    }


def decision_dict(d: DecisionComite) -> dict:
    return {
        "id": str(d.id),
        "numero": d.numero,
        "sujet": d.sujet.code,
        "titre": d.sujet.version_courante.titre if d.sujet.version_courante_id else "",
        "decision": d.decision,
        "decision_label": DecisionComiteType(d.decision).label,
        "motif": d.motif,
        "statut_avant": d.statut_avant,
        "statut_apres": d.statut_apres,
        "version": d.version.numero if d.version_id else None,
        "preuves": d.preuves,
        "membres": d.membres,
        "plafond": d.plafond,
        "empreinte": d.empreinte,
        "decide_par": d.decide_par.full_name,
        "cree_le": to_json_value(d.cree_le),
    }


def dossier(auth: AuthContext, code: str) -> dict:
    """Cahier complet, validations (blocs confidentiels selon `validation_dict`), preuves, decisions, historique, apport."""
    _assert_read(auth)
    from sujets import apport
    from sujets.validation import validation_dict

    sujet = _sujet(code)
    data = presenters.detail(sujet, auth)
    data["validations"] = [
        validation_dict(v, auth) for v in sujet.validations.select_related("sujet__version_courante", "version", "user").order_by("cree_le")
    ]
    data["preuves"] = [preuve_dict(p) for p in sujet.preuves_comite.select_related("document", "depose_par")]
    data["decisions"] = [decision_dict(d) for d in sujet.decisions_comite.select_related("sujet__version_courante", "version", "decide_par")]
    data["historique"] = [presenters.history_dict(r) for r in sujet.historique.select_related("version", "acteur").order_by("cree_le")]
    data["consultation"] = _consultation(sujet, premieres_invitations([sujet]).get(sujet.id))
    engagement = apport.engagement_actif(sujet)
    data["engagement"] = apport.engagement_dict(engagement) if engagement else None
    data["plafond"] = plafond()
    data["peut_decider"] = can_decide(auth) and sujet.publie and sujet.statut == SujetStatut.A_VALIDER and data["consultation"]["echu"]
    data["peut_deposer"] = can_decide(auth) and sujet.statut == SujetStatut.A_VALIDER
    write_audit_log(action="sujet.comite.consultation", resource_type="sujet", resource_id=sujet.id, user_id=auth.user_id)
    return data


# --- Preuves ----------------------------------------------------------------------------------------------------------------


def deposer_preuve(auth: AuthContext, code: str, *, data: bytes, nom: str, type_: str, description: str = "") -> PreuveComite:
    _assert_decide(auth)
    if type_ not in TypePreuve.values:
        raise ValidationError("Type de pièce inconnu.")
    if len(data) > MAX_PREUVE_OCTETS:
        raise PayloadTooLargeError()
    if not data:
        raise ValidationError("Le fichier est vide.")
    from core.enums import DocumentConfidentiality
    from documents.services import upload_document

    with transaction.atomic():
        sujet = workflow.lock(code) if Sujet.objects.filter(code=code).exists() else None
        if sujet is None:
            raise NotFoundError("Sujet introuvable.")
        if sujet.statut != SujetStatut.A_VALIDER:
            raise ConflictError("Les pièces se déposent tant que le sujet est à l'examen du comité.")
        document = upload_document(data, nom[:200] or "piece.pdf", auth.user_id, DocumentConfidentiality.CONFIDENTIAL)
        preuve = PreuveComite.objects.create(sujet=sujet, document=document, type=type_, description=description, depose_par_id=auth.user_id)
        write_audit_log(
            action="sujet.comite.preuve",
            resource_type="sujet",
            resource_id=sujet.id,
            user_id=auth.user_id,
            after={
                "code": sujet.code,
                "preuve": str(preuve.id),
                "type": type_,
                "document": str(document.id),
                "empreinte": document.checksum_sha256,
            },
        )
    return preuve


def fichier_preuve(auth: AuthContext, preuve_id) -> tuple[bytes, PreuveComite]:
    _assert_read(auth)
    from core.storage import retrieve_decrypted_document
    from sujets.apport import parse_uuid

    pk = parse_uuid(preuve_id)
    preuve = PreuveComite.objects.select_related("document", "sujet", "depose_par").filter(id=pk).first() if pk else None
    if preuve is None:
        raise NotFoundError("Pièce introuvable.")
    if not preuve.document.is_usable:
        raise ConflictError("Ce fichier est en cours d'analyse antivirale ou a été bloqué.")
    content = retrieve_decrypted_document(preuve.document.storage_key)
    write_audit_log(
        action="sujet.comite.preuve_lue",
        resource_type="sujet",
        resource_id=preuve.sujet_id,
        user_id=auth.user_id,
        after={"preuve": str(preuve.id)},
    )
    return content, preuve


# --- Decision -----------------------------------------------------------------------------------------------------------------


def _membres(auth: AuthContext, ids) -> list[dict]:
    from accounts.models import User
    from sujets.apport import parse_uuid

    wanted = {parse_uuid(i) for i in ids or []} - {None}
    wanted.add(parse_uuid(auth.user_id))
    users = list(User.objects.filter(id__in=wanted, status="ACTIVE", roles__role="TECH_COMMITTEE").distinct().order_by("full_name"))
    if len(users) != len(wanted):
        raise ValidationError("Un membre désigné n'est pas un membre actif du comité technique.")
    return [{"id": str(u.id), "nom": u.full_name} for u in users]


def _numero() -> str:
    year = timezone.localdate().year
    n = DecisionComite.objects.filter(numero__startswith=f"CT-{year}-").count() + 1
    return f"CT-{year}-{n:04d}"


def decider(auth: AuthContext, code: str, *, decision: str, motif: str, membres=None) -> DecisionComite:
    _assert_decide(auth)
    if decision not in DecisionComiteType.values:
        raise ValidationError("Décision inconnue.")
    motif = (motif or "").strip()
    if len(motif) < MOTIF_MIN:
        raise ValidationError(f"La décision doit être motivée ({MOTIF_MIN} caractères au moins).")
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(%s)", [_PLAFOND_LOCK])
        if not Sujet.objects.filter(code=code).exists():
            raise NotFoundError("Sujet introuvable.")
        sujet = workflow.lock(code)
        if not sujet.publie or sujet.statut != SujetStatut.A_VALIDER:
            raise CodedError(409, "SUJET_HORS_FILE", "Le comité ne statue que sur un sujet publié resté « à valider ».")
        consultation = _consultation(sujet, premieres_invitations([sujet]).get(sujet.id))
        if not consultation["echu"]:
            raise CodedError(
                409,
                "DELAI_CONSULTATION_EN_COURS",
                f"Le délai de consultation ({delai_consultation()} jours après la première invitation) n'est pas écoulé.",
                {"echeanceLe": consultation["echeance_le"]},
            )
        preuves = [preuve_dict(p) for p in sujet.preuves_comite.select_related("document", "depose_par")]
        etat = plafond()
        if decision == DecisionComiteType.VALIDE_PROGRAMME:
            if not preuves:
                raise CodedError(409, "PREUVES_REQUISES", "Le comité valide sur preuves : déposez au moins une pièce au dossier.")
            if not etat["peut_valider"]:
                raise CodedError(
                    409,
                    "PLAFOND_PROGRAMME",
                    "Décision impossible : la part des sujets validés par le Programme dépasserait 20 % des sujets financés.",
                    {"plafond": etat},
                )
        membres_rows = _membres(auth, membres)
        statut_apres = STATUT_APRES.get(decision, sujet.statut)
        numero = _numero()
        version = sujet.version_courante
        contenu = {
            "numero": numero,
            "sujet": sujet.code,
            "titre": version.titre if version else "",
            "version": version.numero if version else None,
            "empreinte_cahier": version.empreinte if version else None,
            "decision": decision,
            "motif": motif,
            "statut_avant": sujet.statut,
            "statut_apres": statut_apres,
            "consultation": consultation,
            "preuves": preuves,
            "membres": membres_rows,
            "plafond": etat,
        }
        empreinte = hashlib.sha256(json.dumps(contenu, sort_keys=True, ensure_ascii=False, default=str).encode("utf-8")).hexdigest()
        statut_avant = sujet.statut
        if statut_apres != statut_avant:
            workflow.transition(
                sujet,
                statut_apres,
                acteur_id=auth.user_id,
                motif=f"Décision du comité technique {numero} : {motif}",
                details={"decision_comite": numero, "preuves": len(preuves)},
            )
        row = DecisionComite.objects.create(
            numero=numero,
            sujet=sujet,
            version=version,
            decision=decision,
            motif=motif,
            statut_avant=statut_avant,
            statut_apres=statut_apres,
            preuves=preuves,
            membres=membres_rows,
            plafond=etat,
            empreinte=empreinte,
            decide_par_id=auth.user_id,
        )
        write_audit_log(
            action="sujet.comite.decision",
            resource_type="sujet",
            resource_id=sujet.id,
            user_id=auth.user_id,
            before={"code": sujet.code, "statut": statut_avant},
            after={"code": sujet.code, "numero": numero, "decision": decision, "statut": statut_apres, "motif": motif, "empreinte": empreinte},
        )
        if decision == DecisionComiteType.VALIDE_PROGRAMME:
            verifier_alerte()
    return row


def decisions(auth: AuthContext) -> list[dict]:
    _assert_read(auth)
    rows = DecisionComite.objects.select_related("sujet__version_courante", "version", "decide_par").order_by("-cree_le")[:500]
    return [decision_dict(d) for d in rows]


# --- Proces-verbal ---------------------------------------------------------------------------------------------------------


def pv_pdf(auth: AuthContext, decision_id) -> tuple[bytes, DecisionComite]:
    _assert_read(auth)
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.units import mm
    from reportlab.lib.utils import simpleSplit
    from reportlab.pdfgen import canvas

    from sujets.apport import parse_uuid

    pk = parse_uuid(decision_id)
    d = DecisionComite.objects.select_related("sujet__version_courante", "version", "decide_par").filter(id=pk).first() if pk else None
    if d is None:
        raise NotFoundError("Décision introuvable.")
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    pdf.setTitle(f"Procès-verbal {d.numero}")
    left, width, top, bottom = 18 * mm, A4[0] - 36 * mm, A4[1] - 20 * mm, 20 * mm
    y = [top]

    def write(value: str, size: int = 9, bold: bool = False, color=colors.black) -> None:
        font = "Helvetica-Bold" if bold else "Helvetica"
        for line in simpleSplit(str(value), font, size, width) or [""]:
            if y[0] - size - 3 < bottom:
                pdf.showPage()
                y[0] = top
            pdf.setFillColor(color)
            pdf.setFont(font, size)
            pdf.drawString(left, y[0], line)
            y[0] -= size + 3
        pdf.setFillColor(colors.black)

    navy = colors.HexColor("#0f2747")
    write("Incubateur Génération Contenu Local", 10, True, navy)
    write(f"Comité technique : procès-verbal de décision n° {d.numero}", 14, True, navy)
    y[0] -= 6
    titre = d.sujet.version_courante.titre if d.sujet.version_courante_id else ""
    write(f"Sujet : {d.sujet.code} : {titre}", 10, True)
    write(f"Version du cahier des charges examinée : {d.version.numero if d.version_id else 'non renseignée'}")
    write(f"Date de la décision : {timezone.localtime(d.cree_le).strftime('%d/%m/%Y %H:%M')}")
    write(f"Décision : {DecisionComiteType(d.decision).label}", 10, True)
    write(f"Statut du sujet : {SujetStatut(d.statut_avant).label} puis {SujetStatut(d.statut_apres).label}")
    y[0] -= 4
    write("Motivation", 10, True, navy)
    write(d.motif)
    y[0] -= 4
    write("Pièces examinées", 10, True, navy)
    for p in d.preuves or []:
        write(f"- {p.get('type_label', p.get('type'))} : {p.get('nom')} (SHA-256 {str(p.get('empreinte', ''))[:16]}...)")
    if not d.preuves:
        write("Aucune pièce.")
    y[0] -= 4
    write("Membres présents", 10, True, navy)
    for m in d.membres or []:
        write(f"- {m.get('nom')}")
    y[0] -= 4
    p = d.plafond or {}
    write("Plafond de 20 % des sujets financés", 10, True, navy)
    write(
        f"Sujets financés : {p.get('sujets_finances', 0)} ; validés par le Programme et financés : {p.get('programme_finances', 0)} ; "
        f"validés par le Programme en attente de financement : {p.get('programme_en_attente', 0)} ; part avant décision : "
        f"{float(p.get('part_projetee', 0)) * 100:.1f} %."
    )
    y[0] -= 8
    write(f"Empreinte du contenu de la décision (SHA-256) : {d.empreinte}", 8)
    write(f"Décision enregistrée par {d.decide_par.full_name} ; journal d'audit inaltérable de la plateforme GCL.", 8)
    pdf.showPage()
    pdf.save()
    write_audit_log(action="sujet.comite.pv", resource_type="sujet", resource_id=d.sujet_id, user_id=auth.user_id, after={"numero": d.numero})
    return buffer.getvalue(), d


# --- Taches -----------------------------------------------------------------------------------------------------------------


def signaler_echus(now=None) -> int:
    """« Sujet sans réponse au terme du délai » : comite technique prevenu, une fois par sujet (doc 2 §8)."""
    from accounts.models import User
    from notifications.services import enqueue_notification

    now = now or timezone.now()
    sujets = list(_file_qs().exclude(saisine_comite__isnull=False))
    premieres = premieres_invitations(sujets)
    nouveaux = []
    for s in sujets:
        c = _consultation(s, premieres.get(s.id), now)
        if not c["echu"]:
            continue
        when, source = premieres[s.id]
        SaisineComite.objects.get_or_create(
            sujet=s, defaults={"premiere_invitation_le": when, "source": source, "echeance_le": when + timedelta(days=delai_consultation())}
        )
        nouveaux.append(s)
    if not nouveaux:
        return 0
    membres = User.objects.filter(status="ACTIVE", roles__role="TECH_COMMITTEE").values_list("id", flat=True).distinct()
    codes = ", ".join(s.code for s in nouveaux[:20]) + (" ..." if len(nouveaux) > 20 else "")
    for user_id in membres:
        enqueue_notification(
            user_id=user_id,
            type=NotificationType.SUJET_SANS_REPONSE,
            channel=NotificationChannel.IN_APP,
            title=f"{len(nouveaux)} sujet(s) sans validation au terme du délai",
            body=f"Sujets à examiner par le comité technique : {codes}.",
            metadata={"kind": "sujet_sans_reponse", "sujets": [s.code for s in nouveaux], "link": "/comite-technique"},
        )
    write_audit_log(action="sujet.comite.saisine", resource_type="sujet", after={"sujets": [s.code for s in nouveaux]})
    return len(nouveaux)
