"""Representation des sujets dans l'API (cles en snake_case, converties en camelCase par le rendu DRF)."""

from __future__ import annotations

from contact.catalog import PROVINCES
from core.serialization import to_json_value
from matching import domains as dom
from sujets import access
from sujets import referentiels as ref
from sujets.models import (
    CahierVersion,
    Nature,
    NiveauInvestissement,
    Porteurs,
    Recueil,
    Sujet,
    SujetHistorique,
    SujetPhase,
    SujetStatut,
)
from sujets.routing import responsable_for


def _guichet(sujet: Sujet) -> dict | None:
    if not sujet.guichet_id:
        return None
    g = sujet.guichet
    return {"id": str(g.id), "code": g.code, "name": g.name, "is_sensitive": g.is_sensitive}


def summary(sujet: Sujet) -> dict:
    version = sujet.version_courante
    return {
        "id": str(sujet.id),
        "code": sujet.code,
        "titre": version.titre if version else "",
        "recueil": sujet.recueil,
        "recueil_libelle": sujet.recueil_libelle,
        "filiere": sujet.filiere,
        "filiere_label": dom.filiere_label(sujet.filiere) if sujet.filiere else None,
        "guichet_code": sujet.guichet_code,
        "guichet": _guichet(sujet),
        "guichet_source": sujet.guichet_source,
        "province": sujet.province or None,
        "nature": sujet.nature,
        "niveau": sujet.niveau,
        "apport_usd": sujet.apport_usd,
        "porteurs_code": sujet.porteurs_code,
        "domaines": list(sujet.domaines),
        "niveaux_admis": list(sujet.niveaux_admis),
        "institution_requise": sujet.institution_requise,
        "hors_ligne": sujet.hors_ligne,
        "lot5_detaille": sujet.lot5_detaille,
        "statut": sujet.statut,
        "statut_label": SujetStatut(sujet.statut).label,
        "phase": sujet.phase,
        "phase_label": SujetPhase(sujet.phase).label,
        "publie": sujet.publie,
    }


def version_dict(version: CahierVersion) -> dict:
    data = {name: getattr(version, name) for name in ref.CAHIER_FIELDS}
    data.update(
        id=str(version.id),
        numero=version.numero,
        empreinte=version.empreinte,
        source=version.source,
        changements=version.changements,
        cree_le=to_json_value(version.cree_le),
    )
    return data


def detail(sujet: Sujet, auth) -> dict:
    data = summary(sujet)
    responsable = responsable_for(sujet)
    data.update(
        recueil_page=sujet.recueil_page,
        filiere_rattachement=sujet.filiere_rattachement,
        disciplines=list(sujet.disciplines),
        niveaux_chef_equipe=list(sujet.niveaux_chef_equipe),
        licence_conditionnelle=sujet.licence_conditionnelle,
        competences=list(sujet.competences),
        institution_label=sujet.institution_label or None,
        institution_source=sujet.institution_source,
        acheteurs=ref.ACHETEURS_PAR_GUICHET.get(sujet.guichet_code, ""),
        publie_le=to_json_value(sujet.publie_le) if sujet.publie_le else None,
        cahier=version_dict(sujet.version_courante) if sujet.version_courante_id else None,
        versions=[
            {"numero": v.numero, "empreinte": v.empreinte, "source": v.source, "cree_le": to_json_value(v.cree_le)}
            for v in sujet.versions.order_by("rang")
        ],
        responsable={"id": str(responsable.id), "full_name": responsable.full_name} if responsable and access.is_staff(auth) else None,
        actions=access.actions(auth, sujet),
    )
    return data


def history_dict(row: SujetHistorique) -> dict:
    return {
        "id": str(row.id),
        "evenement": row.evenement,
        "de_statut": row.de_statut or None,
        "vers_statut": row.vers_statut,
        "de_phase": row.de_phase or None,
        "vers_phase": row.vers_phase,
        "publie": row.publie,
        "version": row.version.numero if row.version_id else None,
        "acteur": row.acteur.full_name if row.acteur_id else None,
        "motif": row.motif,
        "details": row.details,
        "cree_le": to_json_value(row.cree_le),
    }


def _choices(enum) -> list[dict]:
    return [{"value": value, "label": label} for value, label in enum.choices]


def referentiels() -> dict:
    from guichets.models import Guichet
    from sujets.validation import libelles_questionnaire

    codes = [f"{ref.GUICHET_PREFIX}{c}" for c in ref.GUICHETS_FICHIER if c != ref.TRANSVERSAL]
    return {
        "filieres": [{"value": code, "label": label} for code, label in dom.FILIERES.items()],
        "guichets": [
            {"value": g.code, "label": g.name, "is_sensitive": g.is_sensitive} for g in Guichet.objects.filter(code__in=codes).order_by("order")
        ],
        "domaines": [{"value": code, "label": label} for code, label in dom.choices()],
        "niveaux": _choices(NiveauInvestissement),
        "natures": _choices(Nature),
        "porteurs": _choices(Porteurs),
        "recueils": _choices(Recueil),
        "statuts": _choices(SujetStatut),
        "phases": _choices(SujetPhase),
        "niveaux_etudes": [{"value": code, "label": label} for code, label in ref.NIVEAUX_ETUDES.items()],
        "provinces": list(PROVINCES),
        "questionnaire": libelles_questionnaire(),
        "echeances": [{"value": k, "label": v} for k, v in ref.ECHEANCES.items()],
    }
