"""
Resultats du Programme, publies periodiquement (analyse du 9 novembre 2026, §8 « Mesurer les résultats »).

Chaque indicateur est calcule a partir des donnees de la plateforme et publie avec sa periode, sa methode et ses
limites. Regles :

- aucun chiffre invente : un indicateur sans donnee vaut « Données en cours de constitution » (`valeur` nulle,
  jamais zero) ; un indicateur que la plateforme ne mesure pas encore vaut « Publication à venir » ;
- aucun montant (regle de la page Transparence : les montants n'apparaissent que dans le graphique du budget) ;
- guichet sensible (GCL-DSEC) exclu de tout comptage ; ventilation par secteur : cases de moins de 3 masquees ;
- calcul mis en cache (Redis, une heure) : la page n'interroge pas la base a chaque visite.
"""

from __future__ import annotations

import json
from datetime import timedelta
from statistics import median

from django.core.serializers.json import DjangoJSONEncoder
from django.utils import timezone

from core.ratelimit import get_redis
from fiches.catalog import DONNEES_EN_CONSTITUTION, MIN_CELL, PUBLICATION_A_VENIR

CACHE_KEY = "fiches:resultats:v1:{enabled}"
CACHE_TTL = 3600
RECENT_DAYS = 180
PUBLIE, EN_CONSTITUTION, A_VENIR = "PUBLIE", "EN_CONSTITUTION", "A_VENIR"


def _indicator(
    cle: str, titre: str, *, valeur=None, unite: str = "", details=None, methode: str, limites: str, source: str, a_venir: bool = False
) -> dict:
    if a_venir:
        statut, message = A_VENIR, PUBLICATION_A_VENIR
    elif valeur:
        statut, message = PUBLIE, None
    else:
        statut, message, valeur, details = EN_CONSTITUTION, DONNEES_EN_CONSTITUTION, None, None
    return {
        "cle": cle,
        "titre": titre,
        "valeur": valeur,
        "unite": unite,
        "details": details or [],
        "statut": statut,
        "message": message,
        "methode": methode,
        "limites": limites,
        "source": source,
    }


def _detail(label: str, valeur: int | None) -> dict:
    """Sous-compteur : zero n'est jamais publie (« Données en cours de constitution » cote page)."""
    return {"label": label, "valeur": valeur or None}


def _besoins(enabled: bool, now) -> dict:
    from problems.services import published_problems_queryset

    recent = now - timedelta(days=RECENT_DAYS)
    problems = published_problems_queryset()
    n_problems = problems.count()
    n_recent = problems.filter(updated_at__gte=recent).count()
    details = [_detail("Problématiques publiées par des donneurs d'ordre", n_problems)]
    n_sujets = n_sujets_recent = n_confirmes = 0
    if enabled:
        from fiches.chaine import PHASES_BESOIN, _buyer_confirmed
        from sujets.models import Sujet

        sujets = Sujet.objects.filter(publie=True, hors_ligne=False, phase__in=PHASES_BESOIN)
        n_sujets = sujets.count()
        n_sujets_recent = sujets.filter(updated_at__gte=recent).count()
        n_confirmes = sum(1 for s in sujets.prefetch_related("validations__verifications") if _buyer_confirmed(s))
        details += [
            _detail("Sujets publiés au catalogue", n_sujets),
            _detail("dont sujets confirmés par un acheteur (validation vérifiée)", n_confirmes),
        ]
    total = n_problems + n_sujets
    details.append(_detail(f"Besoins mis à jour au cours des {RECENT_DAYS} derniers jours", n_recent + n_sujets_recent))
    return _indicator(
        "besoins",
        "Besoins d'acheteurs documentés et actualisés",
        valeur=total,
        unite="besoins",
        details=details,
        methode=(
            "Nombre de problématiques (verrous) publiées par des donneurs d'ordre et de sujets publiés au catalogue, hors "
            "guichet GCL-DSEC. Un sujet n'est compté comme « confirmé par un acheteur » que si une validation d'entreprise "
            "a été vérifiée par l'Incubateur. « Actualisé » : fiche modifiée au cours des 180 derniers jours."
        ),
        limites=(
            "Un sujet publié non encore validé est une piste, pas un besoin confirmé. Les sujets non confirmés ou clôturés "
            "ne sont pas comptés. Le catalogue des sujets n'est compté que lorsque le module est ouvert."
        ),
        source="Problématiques publiées et catalogue des sujets de la plateforme.",
    )


def _mpme() -> tuple[dict, dict]:
    from collections import Counter

    from pme_followup.models import PmeJourney

    journeys = list(PmeJourney.objects.select_related("entity"))
    evaluees = [j for j in journeys if j.diagnostic_closed_at]
    qualifiees = [j for j in journeys if j.first_attested_at]

    def by_sector(rows) -> list[dict]:
        counts = Counter(((j.entity.sector if j.entity else "") or "Secteur non renseigné").strip() for j in rows)
        visible = [_detail(sector, n) for sector, n in sorted(counts.items()) if n >= MIN_CELL]
        hidden = sum(n for n in counts.values() if n < MIN_CELL)
        if hidden:
            visible.append(_detail("Autres secteurs (moins de 3 MPME chacun, regroupés)", hidden))
        return visible

    common_limits = (
        "Le secteur est celui déclaré par la MPME à son inscription ; il n'est pas encore rattaché aux 12 guichets. Les "
        "secteurs de moins de 3 MPME sont regroupés pour qu'aucune entreprise ne soit identifiable."
    )
    evaluated = _indicator(
        "mpme_evaluees",
        "MPME évaluées par secteur",
        valeur=len(evaluees),
        unite="MPME",
        details=by_sector(evaluees),
        methode="Nombre de MPME du Parcours MPME dont le diagnostic IVP-MPME (grille version 4) est clôturé.",
        limites=common_limits,
        source="Suivi du Parcours MPME de l'Incubateur.",
    )
    qualified = _indicator(
        "mpme_qualifiees",
        "MPME qualifiées (Attestation GCL) par secteur",
        valeur=len(qualifiees),
        unite="MPME",
        details=by_sector(qualifiees),
        methode=(
            "Nombre de MPME ayant obtenu au moins une fois l'Attestation GCL, délivrée par l'Incubateur après le diagnostic "
            "IVP-MPME et le plan de mise à niveau (Manuel MPME)."
        ),
        limites=common_limits + " L'Attestation GCL ne remplace pas l'enregistrement auprès de l'ARSP.",
        source="Suivi du Parcours MPME de l'Incubateur (dossiers d'Attestation).",
    )
    return evaluated, qualified


def _mises_en_relation() -> dict:
    from projects.models import ProjectMentor
    from sujets.capacite_models import InvitationBinome, InvitationStatut

    equipes = ProjectMentor.objects.exclude(project__guichet__is_sensitive=True).values("project_id").distinct().count()
    binomes = InvitationBinome.objects.filter(statut=InvitationStatut.ACCEPTED, sujet__hors_ligne=False).count()
    return _indicator(
        "mises_en_relation",
        "Mises en relation réalisées",
        valeur=equipes + binomes,
        unite="mises en relation",
        details=[
            _detail("Équipes constituées autour d'un verrou (encadreur affecté au projet)", equipes),
            _detail("Binômes MPME et jeune chercheur acceptés sur un sujet", binomes),
        ],
        methode=(
            "Une mise en relation est comptée lorsqu'elle a effectivement eu lieu : projet de mémoire auquel l'Incubateur a "
            "affecté un encadreur (étape « Sélection et mise en relation » des TDR), ou invitation d'une MPME acceptée par un "
            "jeune chercheur. Les simples consultations ou candidatures ne sont pas comptées."
        ),
        limites="Les mises en relation réalisées hors de la plateforme ne sont pas comptées. Guichet GCL-DSEC exclu.",
        source="Projets et binômes enregistrés sur la plateforme.",
    )


def _offres_qualifiees() -> dict:
    from guichets.services import VALIDATED_PROJECT_STATUSES
    from projects.models import Project

    n = Project.objects.filter(status__in=VALIDATED_PROJECT_STATUSES).exclude(guichet__is_sensitive=True).count()
    return _indicator(
        "offres_qualifiees",
        "Offres locales ayant satisfait aux exigences",
        valeur=n,
        unite="solutions",
        methode=(
            "Nombre de solutions locales validées : projets dont la solution a été retenue (statut validé, en incubation ou "
            "MPME créée), après l'évaluation du Jury Spécial où l'entreprise partenaire siège avec voix délibérative."
        ),
        limites=(
            "La validation porte sur la solution technique et son intérêt pour l'acheteur ; elle ne vaut pas attribution "
            "d'un marché. Guichet GCL-DSEC exclu."
        ),
        source="Projets de la plateforme (décisions du Jury Spécial).",
    )


def _contrats(enabled: bool) -> dict:
    details = []
    total = 0
    if enabled:
        from sujets.models import Sujet, SujetPhase

        rows = Sujet.objects.filter(hors_ligne=False)
        porte = rows.filter(phase=SujetPhase.PORTE).count()
        en_cours = rows.filter(phase=SujetPhase.EN_COURS).count()
        clos = rows.filter(phase=SujetPhase.CLOTURE).count()
        total = porte + en_cours + clos
        details = [
            _detail("Sujets portés (porteur retenu)", porte),
            _detail("Sujets en cours de réalisation", en_cours),
            _detail("Sujets soutenus ou clôturés", clos),
        ]
    details.append(_detail("Commandes fermes de 36 mois signées", None))
    return _indicator(
        "contrats",
        "Contrats et projets pilotes obtenus",
        valeur=total,
        unite="projets",
        details=details,
        methode=(
            "Nombre de sujets attribués à un porteur (« Porté »), en cours de réalisation ou clôturés. Les commandes fermes "
            "de 36 mois seront comptées dès leur enregistrement sur la plateforme."
        ),
        limites=(
            "Les commandes fermes ne sont pas encore enregistrées sur la plateforme : leur nombre est publié dès que la "
            "donnée existe (publication à venir). Le catalogue des sujets n'est compté que lorsque le module est ouvert."
        ),
        source="Catalogue des sujets (phases du circuit) ; registre des commandes fermes à venir.",
    )


def _delais(enabled: bool) -> dict:
    if not enabled:
        return _indicator(
            "delais",
            "Délai entre la publication d'un besoin et sa résolution",
            unite="jours",
            methode=_DELAI_METHODE,
            limites=_DELAI_LIMITES,
            source=_DELAI_SOURCE,
        )
    from sujets.models import SujetHistorique, SujetPhase

    def durations(phases) -> list[float]:
        out = []
        first = {}
        for h in (
            SujetHistorique.objects.filter(vers_phase__in=phases, sujet__publie_le__isnull=False, sujet__hors_ligne=False)
            .select_related("sujet")
            .order_by("cree_le")
        ):
            first.setdefault(h.sujet_id, (h.sujet.publie_le, h.cree_le))
        for start, end in first.values():
            if end >= start:
                out.append((end - start).total_seconds() / 86400)
        return out

    validation = durations([SujetPhase.VALIDE, SujetPhase.FINANCE_OUVERT])
    attribution = durations([SujetPhase.PORTE])
    details = [
        _detail(
            f"Publication → validation par un acheteur ou le Programme (médiane, {len(validation)} sujets)",
            round(median(validation)) if len(validation) >= MIN_CELL else None,
        ),
        _detail(
            f"Publication → attribution à un porteur (médiane, {len(attribution)} sujets)",
            round(median(attribution)) if len(attribution) >= MIN_CELL else None,
        ),
    ]
    value = details[0]["valeur"]
    return _indicator(
        "delais",
        "Délai entre la publication d'un besoin et sa résolution",
        valeur=value,
        unite="jours (médiane, jusqu'à la validation)",
        details=details,
        methode=_DELAI_METHODE,
        limites=_DELAI_LIMITES,
        source=_DELAI_SOURCE,
    )


_DELAI_METHODE = (
    "Médiane, en jours, entre la date de publication d'un sujet et la première date à laquelle il atteint l'étape "
    "« Validé » (ou « Financé et ouvert »), puis l'étape « Porté ». Calculée sur le journal des états des sujets."
)
_DELAI_LIMITES = (
    "Une médiane n'est publiée qu'à partir de 3 sujets. Les problématiques déposées directement par les entreprises n'ont "
    "pas encore de date de résolution enregistrée et ne sont pas comptées."
)
_DELAI_SOURCE = "Journal des états du catalogue des sujets (ajout seul)."


def _a_venir() -> list[dict]:
    return [
        _indicator(
            "valeur_achats",
            "Valeur des achats attribués localement",
            a_venir=True,
            methode=(
                "Somme des contrats de sous-traitance et des commandes fermes attribués à des MPME congolaises, déclarés par "
                "les donneurs d'ordre et vérifiés sur pièces. Seul un chiffre validé sera publié."
            ),
            limites=(
                "Aucune valeur n'est publiée tant qu'elle n'a pas été vérifiée. Les montants du Programme sont publiés "
                "uniquement dans le budget de la page Transparence."
            ),
            source="Déclarations des donneurs d'ordre (Score GCL, plan triennal) ; vérification par l'Incubateur.",
        ),
        _indicator(
            "valeur_ajoutee_locale",
            "Évolution de la valeur ajoutée locale",
            a_venir=True,
            methode=(
                "Indice de Valeur Partagée (IVP) opérationnel publié par le Programme : IVP = (S + F + R + E) / CF ≥ 0,65, "
                "où S désigne les salaires versés aux jeunes diplômés et techniciens locaux, F les impôts et cotisations, "
                "R la part réinvestie en recherche et développement, E les achats auprès d'autres MPME congolaises et CF le "
                "montant total du contrat de 36 mois. Voir la page « Méthode du contenu local »."
            ),
            limites="L'indice est calculé contrat par contrat ; une évolution d'ensemble suppose plusieurs contrats exécutés.",
            source="Dossier des contenus v7.5 (commande ferme, IVP opérationnel).",
        ),
        _indicator(
            "emplois",
            "Emplois, compétences et investissements générés",
            a_venir=True,
            methode=(
                "Emplois déclarés chaque année par les MPME du Parcours MPME, selon le Dispositif de mesure d'impact "
                "(GCL-DMI-2026-01) : qui renseigne, qui vérifie et qui voit quoi, pour chaque outil de mesure."
            ),
            limites="Les déclarations annuelles des MPME sont en cours de collecte ; aucune estimation n'est publiée.",
            source="Dispositif de mesure d'impact GCL-DMI-2026-01.",
        ),
    ]


def compute(enabled: bool) -> dict:
    now = timezone.now()
    evaluated, qualified = _mpme()
    indicators = [
        _besoins(enabled, now),
        evaluated,
        qualified,
        _mises_en_relation(),
        _offres_qualifiees(),
        _contrats(enabled),
        _delais(enabled),
        *_a_venir(),
    ]
    return {
        "calcule_le": now,
        "periode": f"Depuis l'ouverture de la plateforme jusqu'au {now:%d/%m/%Y}",
        "frequence": "Indicateurs recalculés au plus toutes les heures à partir des données de la plateforme.",
        "perimetre": "11 guichets sectoriels publics ; le guichet GCL-DSEC (dispositions particulières) est exclu de tout comptage.",
        "indicateurs": indicators,
    }


def get_results() -> dict:
    from fiches.chaine import sujets_enabled

    enabled = sujets_enabled()
    key = CACHE_KEY.format(enabled=int(enabled))
    client = get_redis()
    cached = client.get(key)
    if cached:
        return json.loads(cached)
    data = json.loads(json.dumps(compute(enabled), cls=DjangoJSONEncoder))
    client.set(key, json.dumps(data), ex=CACHE_TTL)
    return data


def clear_cache() -> None:
    client = get_redis()
    for enabled in (0, 1):
        client.delete(CACHE_KEY.format(enabled=enabled))
