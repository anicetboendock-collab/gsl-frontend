"""
Services de la page « Appels d'offres » (note GCL-SITE-2026-11-AO) : lecture publique, administration, dossier à
télécharger, questions et réponses, résultat d'attribution, alerte aux MPME inscrites selon leur secteur.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from appels_offres.models import TYPES_PAR_RUBRIQUE, Entite, Publication, QuestionReponse, Rubrique, TypePublication, Zone
from core.audit import write_audit_log
from core.enums import DocumentConfidentiality
from core.errors import ConflictError, NotFoundError, ValidationError
from core.serialization import to_json_value

KINSHASA = ZoneInfo("Africa/Kinshasa")

EN_COURS, CLOTURE, ATTRIBUE = "EN_COURS", "CLOTURE", "ATTRIBUE"
STATUTS = {EN_COURS: "En cours", CLOTURE: "Clôturé", ATTRIBUE: "Attribué"}
# Types de la rubrique B qui ouvrent une mise en concurrence (et donc une alerte aux MPME).
TYPES_ALERTE = (TypePublication.APPEL_OFFRES, TypePublication.DEMANDE_COTATION, TypePublication.MANIFESTATION_INTERET)
DOSSIER_LIBELLE_DEFAUT = "Dossier à télécharger (PDF)"


def _uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError):
        return None


def statut(publication: Publication, now: datetime | None = None) -> str:
    """« Attribué » (résultat publié), « Clôturé » (date limite passée, automatique), sinon « En cours »."""
    if publication.attribue_le or publication.type_publication == TypePublication.RESULTATS_ATTRIBUTION:
        return ATTRIBUE
    now = now or timezone.now()
    if publication.date_limite_depot and publication.date_limite_depot <= now:
        return CLOTURE
    return EN_COURS


def _dossier_disponible(publication: Publication) -> bool:
    document = publication.dossier
    return bool(document and document.confidentiality == DocumentConfidentiality.PUBLIC and document.is_usable)


def dossier_url(publication: Publication) -> str:
    return f"/api/v1/appels-d-offres/{publication.id}/dossier"


def public_json(publication: Publication, now: datetime | None = None) -> dict:
    code = statut(publication, now)
    dossier = None
    if _dossier_disponible(publication):
        dossier = {
            "url": dossier_url(publication),
            "libelle": publication.dossier_libelle or DOSSIER_LIBELLE_DEFAUT,
            "taille_octets": publication.dossier.size_bytes,
        }
    return {
        "id": str(publication.id),
        "reference": publication.reference,
        "objet": publication.objet,
        "rubrique": publication.rubrique,
        "rubrique_label": Rubrique(publication.rubrique).label,
        "type_publication": publication.type_publication,
        "type_label": TypePublication(publication.type_publication).label,
        "description": publication.description,
        "entite": publication.entite,
        "entite_label": Entite(publication.entite).label if publication.entite else "",
        "service": publication.service,
        "zone": publication.zone,
        "zone_label": Zone(publication.zone).label if publication.zone else "",
        "date_publication": to_json_value(publication.date_publication),
        "date_limite_questions": to_json_value(publication.date_limite_questions),
        "date_limite_depot": to_json_value(publication.date_limite_depot),
        "statut": code,
        "statut_label": STATUTS[code],
        "dossier": dossier,
        "questions": [
            {"id": str(q.id), "question": q.question, "reponse": q.reponse, "created_at": to_json_value(q.created_at)}
            for q in publication.questions.all()
        ],
        "resultat_attribution": publication.resultat_attribution,
        "attribue_le": to_json_value(publication.attribue_le),
    }


def _sort_key(item: dict):
    # En cours d'abord (date limite la plus proche en tête), puis les autres, les plus récentes d'abord.
    if item["statut"] == EN_COURS:
        return (0, item["date_limite_depot"] or "9999", "")
    return (1, "", _inverse(item["date_publication"] or ""))


def _inverse(text: str) -> str:
    return "".join(chr(0x10FFFF - ord(c)) for c in text)


def list_public(rubrique: str | None = None, type_publication: str | None = None, statut_filtre: str | None = None) -> list[dict]:
    qs = Publication.objects.filter(est_publie=True).select_related("dossier").prefetch_related("questions")
    if rubrique:
        if rubrique not in Rubrique.values:
            raise ValidationError("Rubrique inconnue.")
        qs = qs.filter(rubrique=rubrique)
    if type_publication:
        if type_publication not in TypePublication.values:
            raise ValidationError("Type de publication inconnu.")
        qs = qs.filter(type_publication=type_publication)
    if statut_filtre and statut_filtre not in STATUTS:
        raise ValidationError("Statut inconnu.")
    now = timezone.now()
    items = [public_json(p, now) for p in qs]
    if statut_filtre:
        items = [i for i in items if i["statut"] == statut_filtre]
    return sorted(items, key=_sort_key)


def public_file(publication_id) -> tuple[bytes, object]:
    """Dossier d'une publication en ligne : sans compte ni jeton ; 404 dans tous les autres cas, sans en dire la cause."""
    from core.storage import retrieve_decrypted_document

    pk = _uuid(publication_id)
    publication = Publication.objects.select_related("dossier").filter(id=pk, est_publie=True).first() if pk else None
    if publication is None or not _dossier_disponible(publication):
        raise NotFoundError("Dossier introuvable.")
    return retrieve_decrypted_document(publication.dossier.storage_key), publication.dossier


# --- Administration --------------------------------------------------------------------------------------------------


def referentiels() -> dict:
    from matching.domains import DOMAINS

    return {
        "rubriques": [{"value": r.value, "label": r.label} for r in Rubrique],
        "types": {
            rubrique: [{"value": t, "label": TypePublication(t).label} for t in types] for rubrique, types in TYPES_PAR_RUBRIQUE.items()
        },
        "statuts": [{"value": k, "label": v} for k, v in STATUTS.items()],
        "entites": [{"value": e.value, "label": e.label} for e in Entite],
        "zones": [{"value": z.value, "label": z.label} for z in Zone],
        "domaines": [{"value": d.code, "label": d.label} for d in DOMAINS],
    }


def admin_json(publication: Publication) -> dict:
    data = public_json(publication)
    document = publication.dossier
    data.update(
        {
            "est_publie": publication.est_publie,
            "publie_le": to_json_value(publication.publie_le),
            "domaines": list(publication.domaines or []),
            "dossier_libelle": publication.dossier_libelle,
            "dossier_fichier": (
                {
                    "id": str(document.id),
                    "original_name": document.original_name,
                    "size_bytes": document.size_bytes,
                    "scan_status": document.scan_status,
                }
                if document
                else None
            ),
            "alerte_envoyee_le": to_json_value(publication.alerte_envoyee_le),
            "alerte_destinataires": publication.alerte_destinataires,
            "updated_at": to_json_value(publication.updated_at),
        }
    )
    return data


def list_admin() -> dict:
    qs = Publication.objects.select_related("dossier").prefetch_related("questions").order_by("rubrique", "-created_at")
    return {"items": [admin_json(p) for p in qs], "referentiels": referentiels()}


def _get(publication_id) -> Publication:
    pk = _uuid(publication_id)
    publication = Publication.objects.select_related("dossier").filter(id=pk).first() if pk else None
    if publication is None:
        raise NotFoundError("Publication introuvable.")
    return publication


def _check_coherence(rubrique: str, type_publication: str, domaines: list[str]) -> None:
    from matching.domains import CODES

    if type_publication not in TYPES_PAR_RUBRIQUE.get(rubrique, ()):
        raise ValidationError("Ce type de publication n'appartient pas à cette rubrique.", {"typePublication": [type_publication]})
    unknown = [d for d in domaines if d not in CODES]
    if unknown:
        raise ValidationError("Domaine inconnu du référentiel.", {"domaines": unknown})


FIELDS = (
    "reference",
    "objet",
    "rubrique",
    "type_publication",
    "description",
    "entite",
    "service",
    "zone",
    "date_publication",
    "date_limite_questions",
    "date_limite_depot",
    "dossier_libelle",
    "domaines",
)


def _snapshot(publication: Publication) -> dict:
    return {f: to_json_value(getattr(publication, f)) for f in (*FIELDS, "est_publie", "resultat_attribution")}


def create(actor_id, data: dict) -> dict:
    reference = data["reference"].strip()
    if Publication.objects.filter(reference__iexact=reference).exists():
        raise ConflictError("Une publication porte déjà cette référence.")
    domaines = list(dict.fromkeys(data.get("domaines") or []))
    _check_coherence(data["rubrique"], data["type_publication"], domaines)
    with transaction.atomic():
        publication = Publication.objects.create(
            reference=reference,
            objet=data["objet"].strip(),
            rubrique=data["rubrique"],
            type_publication=data["type_publication"],
            description=(data.get("description") or "").strip(),
            # Rubrique A : l'Incubateur conduit tous les recrutements ; entité IGCL-ASBL par défaut.
            entite=(data.get("entite") or Entite.IGCL_ASBL) if data["rubrique"] == Rubrique.CARRIERES else "",
            service=(data.get("service") or "").strip() if data["rubrique"] == Rubrique.CARRIERES else "",
            zone=(data.get("zone") or "") if data["rubrique"] == Rubrique.CARRIERES else "",
            date_publication=data.get("date_publication") or timezone.localdate(),
            date_limite_questions=data.get("date_limite_questions"),
            date_limite_depot=data.get("date_limite_depot"),
            dossier_libelle=(data.get("dossier_libelle") or "").strip() or DOSSIER_LIBELLE_DEFAUT,
            domaines=domaines if data["rubrique"] == Rubrique.ACHATS else [],
            created_by_id=actor_id,
        )
        write_audit_log(
            user_id=actor_id,
            action="appel_offre.create",
            resource_type="Publication",
            resource_id=publication.id,
            after=_snapshot(publication),
        )
    return admin_json(publication)


def update(actor_id, publication_id, data: dict) -> dict:
    publication = _get(publication_id)
    before = _snapshot(publication)
    if "reference" in data:
        reference = data["reference"].strip()
        if Publication.objects.filter(reference__iexact=reference).exclude(id=publication.id).exists():
            raise ConflictError("Une publication porte déjà cette référence.")
        publication.reference = reference
    for field in ("objet", "description", "dossier_libelle", "service"):
        if field in data:
            setattr(publication, field, (data[field] or "").strip())
    if not publication.dossier_libelle:
        publication.dossier_libelle = DOSSIER_LIBELLE_DEFAUT
    for field in ("rubrique", "type_publication", "date_publication", "date_limite_questions", "date_limite_depot", "entite", "zone"):
        if field in data:
            setattr(publication, field, data[field])
    if publication.rubrique != Rubrique.CARRIERES:
        publication.entite, publication.service, publication.zone = "", "", ""
    if "domaines" in data:
        publication.domaines = list(dict.fromkeys(data["domaines"] or []))
    _check_coherence(publication.rubrique, publication.type_publication, list(publication.domaines or []))
    if publication.rubrique != Rubrique.ACHATS:
        publication.domaines = []
    if "resultat_attribution" in data:
        texte = (data["resultat_attribution"] or "").strip()
        publication.resultat_attribution = texte
        publication.attribue_le = (publication.attribue_le or timezone.now()) if texte else None
    publier = data.get("est_publie")
    first_publication = False
    if publier is not None:
        if publier and not publication.est_publie and publication.publie_le is None:
            first_publication = True
            publication.publie_le = timezone.now()
        publication.est_publie = bool(publier)
    with transaction.atomic():
        publication.save()
        write_audit_log(
            user_id=actor_id,
            action="appel_offre.update",
            resource_type="Publication",
            resource_id=publication.id,
            before=before,
            after=_snapshot(publication),
        )
        if first_publication:
            planifier_alerte(publication)
    return admin_json(_get(publication.id))


def delete(actor_id, publication_id) -> None:
    """Seule une publication jamais mise en ligne peut être supprimée ; une publication en ligne se retire (est_publie)."""
    publication = _get(publication_id)
    if publication.publie_le is not None:
        raise ConflictError("Une publication déjà mise en ligne ne peut pas être supprimée : retirez-la du site.")
    with transaction.atomic():
        write_audit_log(
            user_id=actor_id,
            action="appel_offre.delete",
            resource_type="Publication",
            resource_id=publication.id,
            before=_snapshot(publication),
        )
        publication.delete()


def attach_dossier(actor_id, publication_id, upload) -> dict:
    """Le fichier passe par le pipeline des documents (type réel, PDF reconstruit, chiffrement, antivirus), en PUBLIC."""
    from documents.services import upload_document

    publication = _get(publication_id)
    if upload is None:
        raise ValidationError("Aucun fichier fourni.")
    data = upload.read()
    if not data.startswith(b"%PDF"):
        raise ValidationError("Le dossier doit être un fichier PDF.")
    document = upload_document(data, upload.name, actor_id, DocumentConfidentiality.PUBLIC)
    with transaction.atomic():
        before = {"dossier": str(publication.dossier_id) if publication.dossier_id else None}
        publication.dossier = document
        publication.save(update_fields=["dossier", "updated_at"])
        write_audit_log(
            user_id=actor_id,
            action="appel_offre.dossier",
            resource_type="Publication",
            resource_id=publication.id,
            before=before,
            after={"dossier": str(document.id), "originalName": document.original_name},
        )
    return admin_json(_get(publication.id))


def add_question(actor_id, publication_id, question: str, reponse: str) -> dict:
    publication = _get(publication_id)
    with transaction.atomic():
        qr = QuestionReponse.objects.create(publication=publication, question=question.strip(), reponse=reponse.strip())
        write_audit_log(
            user_id=actor_id,
            action="appel_offre.question_add",
            resource_type="Publication",
            resource_id=publication.id,
            after={"question": qr.question, "reponse": qr.reponse},
        )
    return admin_json(_get(publication.id))


def remove_question(actor_id, publication_id, question_id) -> dict:
    publication = _get(publication_id)
    pk = _uuid(question_id)
    qr = QuestionReponse.objects.filter(id=pk, publication=publication).first() if pk else None
    if qr is None:
        raise NotFoundError("Question introuvable.")
    with transaction.atomic():
        write_audit_log(
            user_id=actor_id,
            action="appel_offre.question_remove",
            resource_type="Publication",
            resource_id=publication.id,
            before={"question": qr.question, "reponse": qr.reponse},
        )
        qr.delete()
    return admin_json(_get(publication.id))


# --- Alerte aux MPME inscrites selon leur secteur ----------------------------------------------------------------------


def planifier_alerte(publication: Publication) -> None:
    """Première mise en ligne d'un appel de la rubrique B : alerte envoyée après validation de la transaction."""
    if publication.rubrique != Rubrique.ACHATS or publication.type_publication not in TYPES_ALERTE:
        return
    if publication.alerte_envoyee_le is not None:
        return
    from appels_offres import tasks

    publication_id = str(publication.id)
    transaction.on_commit(lambda: tasks.alerter_mpme.delay(publication_id))


def domaines_mpme(user_id) -> set[str]:
    """
    Secteur d'une MPME inscrite, en domaines du référentiel `matching.domains` : déclaration « Services et compétences »
    (domaines, et domaines des guichets déclarés), sinon secteur de sa fiche entreprise (règle de routage des sujets).
    """
    from matching.domains import GUICHET_DOMAINS
    from sujets.capacite import cles_routage

    domaines, guichets, _provinces, _source = cles_routage(user_id)
    result = set(domaines)
    for code in guichets:
        result.update(GUICHET_DOMAINS.get(code, ()))
    return result


def destinataires(publication: Publication) -> list:
    """MPME inscrites (rôle SME, compte actif) dont le secteur croise les domaines visés ; aucun domaine visé : toutes."""
    from accounts.models import User

    users = User.objects.filter(roles__role="SME", status="ACTIVE").distinct().only("id")
    cibles = set(publication.domaines or [])
    if not cibles:
        return list(users)
    return [u for u in users if domaines_mpme(u.id) & cibles]


def _format_kinshasa(value: datetime) -> str:
    local = value.astimezone(KINSHASA)
    mois = ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre")
    return f"{local.day} {mois[local.month - 1]} {local.year}, {local.hour} h {local.minute:02d} (heure de Kinshasa)"


def alerte_message(publication: Publication) -> tuple[str, str]:
    type_label = TypePublication(publication.type_publication).label
    page = f"{settings.APP_URL.rstrip('/')}/appels-d-offres#appels-d-offres"
    lignes = [
        f"Le Programme Génération Contenu Local a publié un avis qui correspond au secteur de votre entreprise : "
        f"{type_label}, référence {publication.reference}.",
        f"Objet : {publication.objet}",
    ]
    if publication.date_limite_questions:
        lignes.append(f"Date limite des questions : {_format_kinshasa(publication.date_limite_questions)}.")
    if publication.date_limite_depot:
        lignes.append(f"Date et heure limites de dépôt : {_format_kinshasa(publication.date_limite_depot)}.")
    lignes.append(f"L'avis et le dossier, téléchargeable gratuitement, sont sur la page Appels d'offres : {page}")
    lignes.append(
        "Les dossiers et la participation sont gratuits. Le Programme ne demande jamais d'argent pour obtenir un dossier, "
        "être informé d'un appel ou remporter un marché. Si quelqu'un vous le propose, ne payez pas et signalez-le au "
        "+243 82 999 0005."
    )
    return f"Nouvel avis publié : {publication.reference}", "\n\n".join(lignes)


def envoyer_alerte(publication_id) -> int:
    """Envoie l'alerte une seule fois (verrou sur la ligne) ; renvoie le nombre de MPME alertées."""
    from core.enums import NotificationChannel, NotificationType
    from notifications.services import enqueue_notification

    with transaction.atomic():
        publication = Publication.objects.select_for_update().filter(id=_uuid(publication_id)).first()
        if publication is None or not publication.est_publie or publication.alerte_envoyee_le is not None:
            return 0
        title, body = alerte_message(publication)
        users = destinataires(publication)
        for user in users:
            enqueue_notification(
                user_id=user.id,
                type=NotificationType.NEW_OPPORTUNITY,
                channel=NotificationChannel.EMAIL,
                title=title,
                body=body,
                metadata={"appelOffre": publication.reference, "url": "/appels-d-offres#appels-d-offres"},
            )
        publication.alerte_envoyee_le = timezone.now()
        publication.alerte_destinataires = len(users)
        publication.save(update_fields=["alerte_envoyee_le", "alerte_destinataires"])
        write_audit_log(
            action="appel_offre.alerte_mpme",
            resource_type="Publication",
            resource_id=publication.id,
            after={"destinataires": len(users), "domaines": list(publication.domaines or [])},
        )
    return len(users)
