"""
Pre-remplissage d'un nouveau dossier TCO (dossier des contenus, Partie C) : « les informations
deja connues du profil (raison sociale, secteur, guichet, projet) sont reprises
automatiquement » ; l'outil s'ouvre vide ou pre-rempli avec les donnees de l'utilisateur, jamais
avec les exemples fictifs des fichiers de reference.

Le pre-remplissage est calcule a la lecture d'un dossier sans version : rien n'est enregistre
tant que le porteur n'a pas enregistre sa premiere version.
"""

import copy
import logging
import unicodedata

from django.core.exceptions import ObjectDoesNotExist

from accounts.models import User
from tco import engine

logger = logging.getLogger("tco")


def _fold(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", text or "") if unicodedata.category(c) != "Mn").lower()


def _company(user: User) -> tuple[str, str, str]:
    """(raison sociale, secteur, numero ARSP) connus de la plateforme."""
    from arbitrage.models import EvaluatedEntity

    name, sector = "", ""
    try:
        profile = user.company_profile
        name, sector = profile.name or "", profile.sector or ""
    except ObjectDoesNotExist:  # pas de profil entreprise
        name, sector = "", ""
    entity = EvaluatedEntity.objects.filter(owner_id=user.id).order_by("created_at").first()
    arsp = ""
    if entity:
        name = name or entity.name
        sector = sector or entity.sector
        arsp = entity.arsp_number or ""
    return name, sector, arsp


def _validated_ivp(user: User) -> float | None:
    from arbitrage.models import Evaluation

    evaluation = (
        Evaluation.objects.filter(entity__owner_id=user.id, entity__kind="SME", grid__code="IVP", status="VALIDATED")
        .order_by("-validated_at")
        .first()
    )
    return float(evaluation.total_score) if evaluation and evaluation.total_score is not None else None


def _select_option(schema: dict, key: str, text: str) -> str | None:
    """Option d'une liste dont un mot significatif figure dans `text` (secteur saisi librement)."""
    if not text:
        return None
    folded = _fold(text)
    for section in schema.get("sections", []):
        fields = section.get("fields") or [f for g in section.get("groups", []) for f in g.get("fields", [])]
        for field in fields:
            if field.get("key") != key or not field.get("options"):
                continue
            for option in field["options"]:
                words = [w for w in _fold(option["label"]).replace("&", " ").replace(",", " ").split() if len(w) >= 4]
                if any(w in folded for w in words):
                    return option["value"]
    return None


def _supervision(application) -> tuple[str, str]:
    """(encadreur, laboratoire d'accueil) acceptes pour la candidature."""
    supervisor, center = "", ""
    for endorsement in application.endorsements.filter(status="ACCEPTED").select_related("user", "research_center"):
        if endorsement.kind == "SUPERVISOR" and endorsement.user_id:
            supervisor = endorsement.user.full_name
        if endorsement.kind == "RESEARCH_CENTER" and endorsement.research_center_id:
            center = endorsement.research_center.name
    return supervisor, center


def prefill(user: User, tool: str, tab: str, application=None, params: dict | None = None) -> dict | None:
    """Saisie vierge completee des donnees du profil ; None si rien n'est connu."""
    try:
        blank = engine.blank(tool, tab, params)
        hyp = copy.deepcopy(blank)
        settings = hyp.setdefault("settings", {})
        name, sector, arsp = _company(user)
        if tool == "ETU" and application is not None:
            if application.problem_id:
                problem = application.problem
                settings["ent"] = problem.company.name
                settings["verrou"] = problem.title
            supervisor, center = _supervision(application)
            settings["enc"] = supervisor or settings.get("enc", "")
            settings["labo"] = center or settings.get("labo", "")
        if tool == "ETU":
            settings["port"] = user.full_name
        if tool == "DO":
            if "client" in settings and name:
                settings["client"] = name
            if "filiere" in settings:
                option = _select_option(engine.form_schema(tool, tab, params), "filiere", sector)
                if option:
                    settings["filiere"] = option
        if tool == "PME":
            ivp = _validated_ivp(user)
            if "pme" in settings and name:
                settings["pme"] = name
            if "arsp" in settings and arsp:
                settings["arsp"] = arsp
            if "ivp" in settings and ivp is not None:
                settings["ivp"] = ivp
            offers = hyp.get("offers")
            if tab == "service" and isinstance(offers, list) and offers:
                # Premiere offre : celle de la MPME (prestataire local).
                if name:
                    offers[0]["nom"] = name
                if ivp is not None:
                    offers[0]["ivp"] = ivp
        normalized = engine.normalize(tool, tab, hyp, params)
        return normalized if normalized != engine.normalize(tool, tab, blank, params) else None
    except Exception:  # le pre-remplissage est un confort : jamais une cause d'echec
        logger.exception("Pre-remplissage TCO impossible", extra={"tool": tool, "tab": tab})
        return None
