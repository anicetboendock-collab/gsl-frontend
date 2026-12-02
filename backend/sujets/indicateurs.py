"""
Indicateurs du module Sujets (GCL-SPEC-VAL-2026-01 §7.6 ; plan d'integration §7.7).

- `indicateurs(auth, rows)` : vue complete du personnel interne (tableau de suivi et tableaux de bord internes) :
  sujets par statut, par guichet et par province ; taux de reponse des invitations ; part validee par le Programme
  (deux denominateurs : sujets VALIDES, formule du fichier 7, et sujets FINANCES, doc 2 §7.4 et decision Q5) ;
  apport engage et apport restant ; MPME et start-up declarees capables ; lettres d'interet ; sujets portes par des
  entreprises ; participation convenue (somme ; detail par sujet reserve aux roles habilites).
- `agrege(rows)` : version SANS donnee confidentielle pour les tableaux de bord des institutions et des partenaires :
  guichet sensible (DSEC) exclu, cases de moins de 3 elements masquees (regle de `dashboards.institution`),
  participation des entreprises jamais rendue.

Lecture defensive des modeles des autres lots (Lot 2b : manifestations de capacite ; Lot 3a : engagements d'apport
et exercice) : absents, l'indicateur vaut null et `sources` le signale.
"""

from __future__ import annotations

from collections import Counter
from decimal import Decimal

from django.db.models import Exists, OuterRef, Sum

from core.permissions import AuthContext
from sujets import referentiels
from sujets.models import InvitationCampagneStatut, Sujet, SujetPhase, SujetStatut
from sujets.suivi_export import (
    PORTEURS_ENTREPRISE,
    STATUTS_FINANCES,
    STATUTS_SUIVI,
    _model,
    can_read_confidential,
)

PLAFOND_PROGRAMME = 0.20
ALERTE_PROGRAMME = 0.18
MIN_CELL = 3


def _taux(n: int, d: int) -> float | None:
    return round(n / d, 4) if d else None


def invitations_stats(qs) -> dict:
    """Envois, consultations du lien, liens utilises, reponses (validation deposee apres l'envoi), desinscriptions."""
    Validation = _model("Validation")
    envoyees = qs.filter(envoyee_le__isnull=False)
    repondues = 0
    if Validation is not None:
        repondues = (
            envoyees.filter(user__isnull=False)
            .annotate(
                rep=Exists(
                    Validation.objects.filter(
                        user_id=OuterRef("user_id"), sujet__campagnes_invitation=OuterRef("campagne_id"), cree_le__gte=OuterRef("envoyee_le")
                    )
                )
            )
            .filter(rep=True)
            .count()
        )
    n_env = envoyees.count()
    return {
        "destinataires": qs.count(),
        "a_envoyer": qs.filter(statut=InvitationCampagneStatut.A_ENVOYER).count(),
        "envoyees": n_env,
        "echecs": qs.filter(statut=InvitationCampagneStatut.ECHEC).count(),
        "opposition": qs.filter(statut=InvitationCampagneStatut.OPPOSITION).count(),
        "relances": int(envoyees.aggregate(n=Sum("relances"))["n"] or 0),
        "consultees": envoyees.filter(consultee_le__isnull=False).count(),
        "utilisees": envoyees.filter(utilisee_le__isnull=False).count(),
        "repondues": repondues,
        "taux_consultation": _taux(envoyees.filter(consultee_le__isnull=False).count(), n_env),
        "taux_reponse": _taux(repondues, n_env),
    }


def _apport(rows: list[dict], codes_finances: set[str]) -> dict:
    """Apport engage : engagements CONFIRMES du Lot 3a s'il est installe, sinon apport des sujets finances (statut)."""
    total = sum(r["apport_usd"] for r in rows)
    ApportEngagement = _model("ApportEngagement")
    Exercice = _model("Exercice")
    engage, source = None, "STATUT"
    if ApportEngagement is not None:
        try:
            engage = int(ApportEngagement.objects.filter(statut="CONFIRME").aggregate(n=Sum("montant"))["n"] or 0)
            source = "ENGAGEMENTS"
        except Exception:  # noqa: BLE001 (schema du Lot 3a different de l'hypothese : repli sur les statuts)
            engage = None
    if engage is None:
        engage = sum(r["apport_usd"] for r in rows if r["code"] in codes_finances)
    enveloppe = None
    if Exercice is not None:
        try:
            row = Exercice.objects.filter(ouvert=True).order_by("-annee").first()
            enveloppe = int(row.enveloppe_usd) if row and row.enveloppe_usd is not None else None
        except Exception:  # noqa: BLE001
            enveloppe = None
    return {
        "engage_usd": engage,
        "source_engage": source,
        "enveloppe_exercice_usd": enveloppe,
        "restant_usd": (enveloppe - engage) if enveloppe is not None else None,
        "si_tous_valides_usd": total,
        "restant_a_engager_usd": total - engage,
    }


def _mpme_capables() -> int | None:
    Manifestation = _model("ManifestationCapacite")
    if Manifestation is None:
        return None
    return Manifestation.objects.filter(statut="ACTIVE").values("user_id").distinct().count()


def _lettres() -> int | None:
    LettreInteret = _model("LettreInteret")
    return LettreInteret.objects.count() if LettreInteret is not None else None


def _repartition(counter: Counter, labels: dict | None = None) -> list[dict]:
    return [{"cle": k, "libelle": (labels or {}).get(k, k), "nombre": n} for k, n in sorted(counter.items(), key=lambda kv: (-kv[1], kv[0]))]


def indicateurs(auth: AuthContext | None, rows: list[dict]) -> dict:
    from sujets.models import InvitationCampagne

    statuts = dict(SujetStatut.choices)
    by_code = {r["code"]: r for r in rows}
    finances = {c for c, r in by_code.items() if r["statut"] in STATUTS_FINANCES}
    programme = {c for c, r in by_code.items() if r["statut_suivi"] == "VALIDE_PROGRAMME"}
    valides = {c for c, r in by_code.items() if r["statut_suivi"] in ("VALIDE", "VALIDE_MODIFICATIONS", "VALIDE_PROGRAMME")}
    part_finances = _taux(len(programme & finances), len(finances))
    invitations = InvitationCampagne.objects.filter(campagne__sujets__code__in=list(by_code)).distinct()
    confidentiel = can_read_confidential(auth)
    return {
        "total": len(rows),
        "par_statut": _repartition(Counter(r["statut"] for r in rows), statuts),
        "par_phase": _repartition(Counter(r["phase"] for r in rows), dict(SujetPhase.choices)),
        "par_statut_suivi": _repartition(Counter(r["statut_suivi"] for r in rows), STATUTS_SUIVI),
        "par_guichet": _repartition(Counter(r["guichet"] for r in rows)),
        "par_province": _repartition(Counter(r["province"] for r in rows)),
        "invitations": invitations_stats(invitations),
        "programme": {
            "valides_programme": len(programme),
            "valides": len(valides),
            "finances": len(finances),
            "part_sur_valides": _taux(len(programme), len(valides)),
            "part_sur_finances": part_finances,
            "plafond": PLAFOND_PROGRAMME,
            "seuil_alerte": ALERTE_PROGRAMME,
            "alerte": part_finances is not None and part_finances >= ALERTE_PROGRAMME,
        },
        "apport": _apport(rows, finances),
        "mpme_capables": _mpme_capables(),
        "lettres_interet": _lettres(),
        "sujets_portes_entreprises": sum(1 for r in rows if r["porteur_retenu"] in PORTEURS_ENTREPRISE),
        "participation_convenue_usd": (str(sum((r["participation_usd"] or Decimal(0)) for r in rows)) if confidentiel else None),
        "sources": {
            "validations": _model("Validation") is not None,
            "capacites": _model("ManifestationCapacite") is not None,
            "apport": _model("ApportEngagement") is not None,
        },
    }


def _cell(label: str, value: int | None) -> dict:
    if value is not None and 0 < value < MIN_CELL:
        return {"libelle": label, "nombre": None, "masque": True}
    return {"libelle": label, "nombre": value, "masque": False}


def agrege(rows: list[dict]) -> dict:
    """Institutions et partenaires : sans DSEC, sans donnee confidentielle, petites cases masquees."""
    rows = [r for r in rows if not r["hors_ligne"] and r["guichet"] != "DSEC"]
    publies = [r for r in rows if r["publie"]]
    statuts = Counter(r["statut_suivi"] for r in publies)
    guichets = Counter(r["guichet"] for r in publies)
    provinces = Counter(r["province"] for r in publies)
    finances = [r for r in publies if r["statut"] in STATUTS_FINANCES]
    return {
        "total": len(publies),
        "par_statut_suivi": [_cell(label, statuts.get(code, 0)) for code, label in STATUTS_SUIVI.items()],
        "par_guichet": [_cell(g, n) for g, n in sorted(guichets.items())],
        "par_province": [_cell(p, n) for p, n in sorted(provinces.items(), key=lambda kv: (kv[0] != referentiels.TOUTES_PROVINCES, kv[0]))],
        "sujets_finances": _cell("Sujets financés et ouverts", len(finances))["nombre"] if finances else 0,
        "apport_engage_usd": sum(r["apport_usd"] for r in finances),
        "mpme_capables": _cell("MPME", _mpme_capables())["nombre"] if _mpme_capables() is not None else None,
        "lettres_interet": _cell("Lettres", _lettres())["nombre"] if _lettres() is not None else None,
        "sujets_portes_entreprises": _cell("Portés", sum(1 for r in publies if r["porteur_retenu"] in PORTEURS_ENTREPRISE))["nombre"],
        "min_cell": MIN_CELL,
        "guichet_sensible_exclu": True,
    }


def rows_agreges() -> list[dict]:
    from sujets.suivi_export import lignes

    return lignes(Sujet.objects.filter(publie=True), None)
