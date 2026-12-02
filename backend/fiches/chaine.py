"""
Chaine « du besoin a la capacite » d'un guichet (analyse du 9 novembre 2026, §3, §6 et §9).

Tout vient de donnees reelles de la plateforme ou des TDR valides :

- Besoins des acheteurs : problematiques publiees (deposees par un donneur d'ordre : besoin confirme par un acheteur)
  et sujets publies du catalogue (module Sujets) ; un sujet n'est « confirme par un acheteur » que si une validation
  d'entreprise, verifiee par l'Incubateur, est active ; sinon c'est une « piste a confirmer ». Les problematiques
  indicatives du TDR (§6) sont aussi des pistes, jamais des besoins confirmes.
- Exigences, ecart, actions : TDR du guichet (§2, §4, §5, §8 a §10).
- Offre locale : compteur agrege seulement (MPME ayant declare pouvoir realiser un sujet du guichet), case de moins
  de 3 masquee ; absent si le module Sujets est ferme.
- Opportunites : sujets ouverts, verrous publies dont l'echeance n'est pas passee, appel a candidatures du guichet,
  evenements publics a venir de l'agenda.

Guichet sensible (GCL-DSEC) : informations generales du TDR et dispositions particulieres seulement ; aucun besoin,
aucun compteur, aucune opportunite (regle hors ligne inchangee).
"""

from __future__ import annotations

from datetime import datetime

from django.db.models import Max, Q
from django.utils import timezone

from core.errors import NotFoundError
from fiches import tdr
from fiches.catalog import DONNEES_EN_CONSTITUTION, INCUBATEUR, INFORMATION_A_COMPLETER, MIN_CELL
from guichets.models import Guichet, GuichetResource, GuichetResourceKind
from guichets.services import visible_guichets

LIST_LIMIT = 8
CONFIRME = "CONFIRME"
PISTE = "PISTE"
CONFIRMATION_LABELS = {CONFIRME: "Besoin confirmé par un acheteur", PISTE: "Piste à confirmer"}
SOURCE_LABELS = {
    "PROBLEME": "Problématique déposée par un donneur d'ordre",
    "SUJET": "Sujet du catalogue",
    "TDR": "Problématique indicative du TDR",
}
# Phases publiques d'un sujet retenues comme « besoin » (un sujet non confirme ou cloture n'est plus un besoin ouvert).
PHASES_BESOIN = ("PUBLIE", "EN_VALIDATION", "VALIDE", "FINANCE_OUVERT", "PORTE", "EN_COURS")
COMPANY_ROLES = {"PRINCIPAL", "COMPANY"}


def sujets_enabled() -> bool:
    from sujets import access

    return access.enabled()


def _latest(*dates) -> datetime | None:
    present = [d for d in dates if d]
    return max(present) if present else None


def get_guichet(slug_or_code: str) -> Guichet:
    value = (slug_or_code or "").strip()[:220]
    guichet = visible_guichets(False).filter(Q(slug=value) | Q(code=value.upper())).first()
    if guichet is None:
        raise NotFoundError("Guichet introuvable.")
    return guichet


def responsable(guichet: Guichet) -> dict:
    """Fonction du responsable de suivi du guichet, jamais son nom ni ses coordonnees personnelles."""
    from sujets.models import ResponsableGuichet

    designe = ResponsableGuichet.objects.filter(guichet=guichet).exists()
    return {
        "designe": designe,
        "fonction": (
            f"Responsable de suivi et validation du guichet {guichet.code}"
            if designe
            else f"{INCUBATEUR} (responsable du guichet en cours de désignation)"
        ),
        "contact_path": f"/signaler-une-fiche?page=/guichets/{guichet.slug}&motif=QUESTION",
    }


# --- Besoins -------------------------------------------------------------------------------------------------------


def _problem_rows(guichet: Guichet) -> list[dict]:
    from problems.anonymity import company_name
    from problems.services import published_problems_queryset

    now = timezone.now()
    rows = []
    for p in published_problems_queryset().filter(guichet=guichet).select_related("company").order_by("-updated_at"):
        expired = bool(p.deadline and p.deadline < now)
        rows.append(
            {
                "source": "PROBLEME",
                "source_label": SOURCE_LABELS["PROBLEME"],
                "reference": str(p.id),
                "titre": p.title,
                "acheteur": company_name(p, reveal=False),
                "statut_label": "Échéance dépassée" if expired else "Publiée, ouverte aux candidatures",
                "confirmation": CONFIRME,
                "confirmation_label": CONFIRMATION_LABELS[CONFIRME],
                "mis_a_jour_le": p.updated_at,
                "echeance": p.deadline,
                "ouvert": not expired,
                "lien": None,
            }
        )
    return rows


def _buyer_confirmed(sujet) -> bool:
    """Validation d'entreprise active (non remplacee, non rejetee), positive, dont la derniere verification est CONFIRMEE."""
    from sujets.validation_models import AVIS_POSITIFS, DecisionVerification, TypeValidation

    validations = list(sujet.validations.all())
    remplacees = {v.remplace_id for v in validations if v.remplace_id}
    for v in validations:
        if v.id in remplacees or v.avis not in AVIS_POSITIFS:
            continue
        if not (v.type == TypeValidation.DONNEUR_ORDRE or (v.type == TypeValidation.AUTEUR and COMPANY_ROLES & set(v.roles or []))):
            continue
        decisions = sorted(v.verifications.all(), key=lambda d: d.cree_le)
        if decisions and decisions[-1].decision == DecisionVerification.CONFIRMEE:
            return True
    return False


def _public_sujets(guichet: Guichet):
    from sujets.models import Sujet

    return Sujet.objects.filter(guichet=guichet, publie=True, hors_ligne=False)


def _sujet_rows(guichet: Guichet) -> list[dict]:
    from sujets.models import SujetPhase

    labels = dict(SujetPhase.choices)
    qs = (
        _public_sujets(guichet)
        .filter(phase__in=PHASES_BESOIN)
        .select_related("version_courante")
        .prefetch_related("validations__verifications")
        .order_by("-updated_at")
    )
    rows = []
    for s in qs:
        confirme = _buyer_confirmed(s)
        rows.append(
            {
                "source": "SUJET",
                "source_label": SOURCE_LABELS["SUJET"],
                "reference": s.code,
                "titre": s.version_courante.titre if s.version_courante else s.code,
                "acheteur": None,
                "statut_label": labels.get(s.phase, s.phase),
                "confirmation": CONFIRME if confirme else PISTE,
                "confirmation_label": CONFIRMATION_LABELS[CONFIRME if confirme else PISTE],
                "mis_a_jour_le": s.updated_at,
                "echeance": None,
                "ouvert": s.phase == SujetPhase.FINANCE_OUVERT,
                "lien": f"/sujets/{s.code}",
                "province": s.province or None,
                "nature": s.get_nature_display(),
                "niveau": s.get_niveau_display(),
            }
        )
    return rows


def _tdr_rows(guichet: Guichet, data: dict | None) -> list[dict]:
    if not data:
        return []
    return [
        {
            "source": "TDR",
            "source_label": SOURCE_LABELS["TDR"],
            "reference": f"{data['reference']} §6.{i}",
            "titre": text,
            "acheteur": None,
            "statut_label": "Illustration du TDR, non confirmée",
            "confirmation": PISTE,
            "confirmation_label": CONFIRMATION_LABELS[PISTE],
            "mis_a_jour_le": None,
            "echeance": None,
            "ouvert": False,
            "lien": None,
        }
        for i, text in enumerate(data.get("problematiquesIndicatives", []), start=1)
    ]


def _sort_key(row: dict):
    date = row["mis_a_jour_le"]
    return (row["confirmation"] != CONFIRME, row["source"] == "TDR", -(date.timestamp() if date else 0))


# --- Offre locale et opportunites ----------------------------------------------------------------------------------


def _offre_locale(guichet: Guichet) -> dict:
    from sujets.capacite_models import ManifestationCapacite, ManifestationStatut

    n = (
        ManifestationCapacite.objects.filter(sujet__in=_public_sujets(guichet), statut=ManifestationStatut.ACTIVE)
        .values("user_id")
        .distinct()
        .count()
    )
    return {
        "mpme_declarees": n if n >= MIN_CELL else None,
        "masque": 0 < n < MIN_CELL,
        "note": (
            "MPME et start-up ayant déclaré pouvoir réaliser au moins un sujet du guichet. Déclarations des entreprises, "
            "non encore vérifiées par l'Incubateur ; les nombres inférieurs à 3 ne sont pas publiés."
            if n
            else DONNEES_EN_CONSTITUTION
        ),
    }


def _events() -> list[dict]:
    from projects.events import public_events_queryset

    now = timezone.now()
    qs = public_events_queryset().filter(Q(end_date__gte=now) | Q(end_date__isnull=True, start_date__gte=now)).order_by("start_date")[:3]
    return [{"id": str(e.id), "nom": e.name, "type": e.type, "ville": e.city, "debut": e.start_date} for e in qs]


def _tdr_resource_date(guichet: Guichet):
    return GuichetResource.objects.filter(guichet=guichet, kind=GuichetResourceKind.TDR).aggregate(d=Max("created_at"))["d"]


def _tdr_public(data: dict | None) -> dict | None:
    if not data:
        return None
    return {
        "reference": data["reference"],
        "version": data["version"],
        "contexte": data["contexte"],
        "objectifs": data["objectifs"],
        "sous_guichets": data["sousGuichets"],
        "entreprises_concernees": data["entreprisesConcernees"],
    }


def _guichet_head(guichet: Guichet) -> dict:
    return {"code": guichet.code, "slug": guichet.slug, "name": guichet.name, "is_sensitive": guichet.is_sensitive}


def chain(slug_or_code: str) -> dict:
    guichet = get_guichet(slug_or_code)
    data = tdr.for_guichet(guichet.code)
    common = tdr.common()
    enabled = sujets_enabled()
    head = {
        "guichet": _guichet_head(guichet),
        "sujets_actifs": enabled,
        "responsable": responsable(guichet),
        "tdr": _tdr_public(data),
        "information_a_completer": INFORMATION_A_COMPLETER,
    }
    if guichet.is_sensitive:
        return {
            **head,
            "mis_a_jour_le": _latest(guichet.updated_at, _tdr_resource_date(guichet)),
            "gouvernance": {
                "dispositions": (data or {}).get("dispositionsParticulieres", []),
                "problematiques": (data or {}).get("problematiquesIntro", ""),
                "acheteurs": (data or {}).get("entreprisesConcernees", ""),
            },
            "besoins": None,
            "exigences": None,
            "offre_locale": None,
            "ecart": None,
            "actions": None,
            "opportunites": None,
        }

    problems = _problem_rows(guichet)
    sujets_rows = _sujet_rows(guichet) if enabled else []
    pistes_tdr = _tdr_rows(guichet, data)
    real = sorted(problems + sujets_rows, key=_sort_key)
    confirmes = [r for r in real if r["confirmation"] == CONFIRME]
    pistes = [r for r in real if r["confirmation"] == PISTE]
    updated = _latest(
        guichet.updated_at,
        _tdr_resource_date(guichet),
        *(r["mis_a_jour_le"] for r in real),
    )
    sujets_ouverts = [r for r in sujets_rows if r["ouvert"]][:LIST_LIMIT]
    verrous_ouverts = [r for r in problems if r["ouvert"]][:LIST_LIMIT]
    return {
        **head,
        "mis_a_jour_le": updated,
        "gouvernance": None,
        "besoins": {
            "confirmes": confirmes[:LIST_LIMIT],
            "pistes": pistes[:LIST_LIMIT],
            "pistes_tdr": pistes_tdr,
            "pistes_tdr_intro": (data or {}).get("problematiquesIntro", ""),
            "total_confirmes": len(confirmes),
            "total_pistes": len(pistes),
            "nombre_problematiques": len(problems),
            "nombre_sujets": len(sujets_rows),
        },
        "exigences": {
            "programme": [step["texte"] for step in common["fonctionnement"] if step["etape"].startswith(("5.", "6."))],
            "acheteurs": common["engagementsEntreprises"][0],
            "volumes_prix": (
                "Volumes et prix : communiqués par l'acheteur lors de la validation d'un sujet, ils restent confidentiels "
                "et ne sont pas publiés."
            ),
            "livraison_calendrier": INFORMATION_A_COMPLETER,
            "commande_publique": (
                "Lorsque l'acheteur est une entité publique, l'attribution des marchés reste soumise aux procédures "
                "prévues par la législation sur les marchés publics."
            ),
        },
        "offre_locale": _offre_locale(guichet) if enabled else None,
        "ecart": {
            "imports": guichet.imports_text or None,
            "contexte": (data or {}).get("contexte", []),
            "objectifs": (data or {}).get("objectifs", []),
            "capacites_locales": INFORMATION_A_COMPLETER,
        },
        "actions": {
            "apres_jury": next((s["texte"] for s in common["fonctionnement"] if s["etape"].startswith("7.")), ""),
            "acces_marche": next((s["texte"] for s in common["fonctionnement"] if s["etape"].startswith("8.")), ""),
            "laureats": common["laureats"],
            "gratuite": common["gratuite"],
        },
        "opportunites": {
            "sujets_ouverts": sujets_ouverts,
            "verrous_ouverts": verrous_ouverts,
            "appel_candidatures": {"ouvert": guichet.call_status != "CLOSED", "periode": guichet.call_period or None},
            "appel_problematiques": common["calendrier"],
            "participer": common["participer"],
            "evenements": _events(),
        },
    }


def summaries() -> list[dict]:
    """Une ligne par guichet public : date de mise a jour et nombre de besoins (aucun pour GCL-DSEC)."""
    enabled = sujets_enabled()
    out = []
    for guichet in visible_guichets(False).order_by("order", "code"):
        if guichet.is_sensitive:
            out.append(
                {
                    **_guichet_head(guichet),
                    "mis_a_jour_le": _latest(guichet.updated_at, _tdr_resource_date(guichet)),
                    "besoins_confirmes": None,
                    "pistes": None,
                }
            )
            continue
        rows = _problem_rows(guichet) + (_sujet_rows(guichet) if enabled else [])
        out.append(
            {
                **_guichet_head(guichet),
                "mis_a_jour_le": _latest(guichet.updated_at, _tdr_resource_date(guichet), *(r["mis_a_jour_le"] for r in rows)),
                "besoins_confirmes": sum(1 for r in rows if r["confirmation"] == CONFIRME),
                "pistes": sum(1 for r in rows if r["confirmation"] == PISTE),
            }
        )
    return out
