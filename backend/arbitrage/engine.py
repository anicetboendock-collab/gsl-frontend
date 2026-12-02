"""
Moteur d'arbitrage — fonctions pures, sans acces a la base (Cahier V3.6, MoU §10).

Sequence de traitement d'un donneur d'ordre (l'ordre compte : un verrou
declenche n'est jamais efface par une moyenne favorable) :

1. Sas d'integrite IIAC : verrou de grille ou score < 35 → rejet immediat et
   blocage ; 35 a 59 → instruction conditionnelle, audit forensic requis avant
   toute commande ferme ; >= 60 → instruction debloquee.
2. Verrou RSE 0,3 % : dotation en retard de plus de 6 mois → le pilier PCL
   cible est ramene a zero avant tout calcul.
3. Verrou de grille PCL (achats locaux PCL3.2 ou paiement en especes PCL5.1 a
   zero) → disqualification du plan, classe D.
4. Veto communautaire : IAC < 35 → licence gelee, derogations bloquees, classe D.
5. Detecteur de discordance : PCL − IAC >= 30 → discordance majeure,
   suspension et convocation de l'audit IGF.
6. Score LSO = 0,50 × PCL + 0,50 × IAC, classe A (>= 85), B (>= 60), C (>= 35).

Les seuils viennent d'un `Thresholds` versionne : aucun nombre magique ici.
"""
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

TWO_PLACES = Decimal("0.01")


def q(value) -> Decimal:
    return Decimal(str(value)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class Thresholds:
    class_a_min: Decimal = Decimal("85")
    class_b_min: Decimal = Decimal("60")
    class_c_min: Decimal = Decimal("35")
    iiac_reject_below: Decimal = Decimal("35")
    iiac_clear_from: Decimal = Decimal("60")
    iac_veto_below: Decimal = Decimal("35")
    discordance_min_gap: Decimal = Decimal("30")
    lso_weight_pcl: Decimal = Decimal("0.5")
    lso_weight_iac: Decimal = Decimal("0.5")
    rse_max_delay_months: int = 6
    rse_zeroed_pcl_pillar: str = "P4"

    @classmethod
    def from_model(cls, ts) -> "Thresholds":
        return cls(**{f: getattr(ts, f) for f in cls.__dataclass_fields__})


# --- Notation d'une grille ------------------------------------------------------


@dataclass(frozen=True)
class CriterionDef:
    ref: str
    pillar: str
    max_points: Decimal
    sheet_row: int
    is_lock: bool = False


@dataclass
class GridResult:
    total: Decimal
    pillar_scores: dict[str, Decimal]
    classification: str
    disqualified: bool
    lock_reasons: list[str] = field(default_factory=list)
    sumproduct_checksum: Decimal = Decimal("0")


class ScoreError(ValueError):
    pass


def classify(score: Decimal, t: Thresholds) -> str:
    if score >= t.class_a_min:
        return "A"
    if score >= t.class_b_min:
        return "B"
    if score >= t.class_c_min:
        return "C"
    return "D"


def score_grid(
    criteria: list[CriterionDef],
    scores: dict[str, Decimal],
    t: Thresholds,
    *,
    pillar_minimums: dict[str, Decimal] | None = None,
    zeroed_pillars: frozenset[str] = frozenset(),
) -> GridResult:
    """
    Somme des notes par critere, verrous de grille et classe.

    Toute note doit etre renseignee et comprise entre 0 et le maximum du critere.
    `zeroed_pillars` ramene a zero les piliers vises par un verrou externe
    (ex. RSE) : la note saisie est conservee, seule la note retenue change.
    """
    missing = [c.ref for c in criteria if c.ref not in scores]
    if missing:
        raise ScoreError(f"Notes manquantes : {', '.join(missing)}")
    unknown = set(scores) - {c.ref for c in criteria}
    if unknown:
        raise ScoreError(f"Criteres inconnus : {', '.join(sorted(unknown))}")

    pillar_scores: dict[str, Decimal] = {}
    lock_reasons: list[str] = []
    checksum = Decimal("0")
    for c in criteria:
        raw = Decimal(str(scores[c.ref]))
        if raw < 0 or raw > c.max_points:
            raise ScoreError(f"Note hors bareme pour {c.ref} (0 a {c.max_points}).")
        retained = Decimal("0") if c.pillar in zeroed_pillars else raw
        pillar_scores[c.pillar] = pillar_scores.get(c.pillar, Decimal("0")) + retained
        checksum += raw * c.sheet_row
        if c.is_lock and raw == 0:
            lock_reasons.append(f"Critere verrou {c.ref} a zero.")

    for pillar, minimum in (pillar_minimums or {}).items():
        if pillar_scores.get(pillar, Decimal("0")) < Decimal(str(minimum)):
            lock_reasons.append(f"Pilier {pillar} sous le minimum requis ({minimum}).")

    total = q(sum(pillar_scores.values(), Decimal("0")))
    disqualified = bool(lock_reasons)
    return GridResult(
        total=total,
        pillar_scores={k: q(v) for k, v in pillar_scores.items()},
        classification="DISQUALIFIE" if disqualified else classify(total, t),
        disqualified=disqualified,
        lock_reasons=lock_reasons,
        sumproduct_checksum=q(checksum),
    )


# --- Sas d'integrite ----------------------------------------------------------------

GATE_REJECTED = "REJECTED"
GATE_CONDITIONAL = "CONDITIONAL"
GATE_CLEARED = "CLEARED"


def integrity_gate(iiac_score: Decimal, iiac_disqualified: bool, t: Thresholds) -> str:
    if iiac_disqualified or iiac_score < t.iiac_reject_below:
        return GATE_REJECTED
    if iiac_score < t.iiac_clear_from:
        return GATE_CONDITIONAL
    return GATE_CLEARED


# --- Decision LSO -------------------------------------------------------------------


@dataclass
class Lock:
    code: str
    message: str
    authority: str


@dataclass
class LsoDecision:
    outcome: str
    classification: str
    integrity_gate: str
    forensic_audit_required: bool
    lso_score: Decimal | None
    pcl_score_effective: Decimal
    locks: list[Lock]
    rationale: list[str]


LOCK_IIAC = Lock("DISJONCTEUR_IIAC", "Elimination d'office des appels d'offres, blocage du compte.", "CENAREF / IGF")
LOCK_PCL = Lock("VERROU_CONTENU_LOCAL", "Plan de contenu local disqualifie : score nul et non avenu.", "ARSP")
LOCK_VETO = Lock("VETO_COMMUNAUTAIRE", "Rejet de la licence, interdiction de signer des avenants miniers.", "Chefferies / societe civile")
LOCK_DISCORDANCE = Lock(
    "DISCORDANCE", "Rapport de discordance, suspension des derogations, audit contradictoire IGF.", "ARSP / Ministere des Mines"
)
LOCK_RSE = Lock(
    "VERROU_RSE",
    "Dotation RSE 0,3 % en retard : pilier concerne ramene a zero (Art. 258 bis, Code minier).",
    "Ministere des Mines et Ministere d'Etat aux Affaires Sociales",
)


def decide_lso(
    *,
    iiac: GridResult,
    pcl_criteria: list[CriterionDef],
    pcl_scores: dict[str, Decimal],
    pcl_pillar_minimums: dict[str, Decimal] | None,
    iac: GridResult | None,
    rse_overdue: bool,
    t: Thresholds,
) -> LsoDecision:
    rationale: list[str] = []
    locks: list[Lock] = []

    gate = integrity_gate(iiac.total, iiac.disqualified, t)
    if gate == GATE_REJECTED:
        reason = "; ".join(iiac.lock_reasons) or f"IIAC {iiac.total} < {t.iiac_reject_below}"
        rationale.append(f"Sas d'integrite : rejet ({reason}).")
        pcl = score_grid(pcl_criteria, pcl_scores, t, pillar_minimums=pcl_pillar_minimums)
        return LsoDecision("INTEGRITY_REJECTED", "D", gate, False, None, pcl.total, [LOCK_IIAC], rationale)
    forensic = gate == GATE_CONDITIONAL
    rationale.append(
        f"Sas d'integrite : IIAC {iiac.total}, instruction "
        + ("conditionnelle : audit forensic requis avant toute commande ferme." if forensic else "debloquee.")
    )

    zeroed = frozenset({t.rse_zeroed_pcl_pillar}) if rse_overdue else frozenset()
    if rse_overdue:
        locks.append(LOCK_RSE)
        rationale.append(f"Verrou RSE : pilier PCL {t.rse_zeroed_pcl_pillar} ramene a zero.")
    pcl = score_grid(pcl_criteria, pcl_scores, t, pillar_minimums=pcl_pillar_minimums, zeroed_pillars=zeroed)

    # Tous les verrous applicables sont consignes ; l'issue suit l'ordre de
    # precedence (contenu local > veto > discordance), jamais une moyenne.
    if pcl.disqualified:
        locks.append(LOCK_PCL)
        rationale.append("Verrou contenu local : " + "; ".join(pcl.lock_reasons))
    if iac is None:
        if pcl.disqualified:
            return LsoDecision("PCL_DISQUALIFIED", "D", gate, forensic, None, pcl.total, locks, rationale)
        raise ScoreError("Aucune campagne IAC recevable : la decision LSO ne peut pas etre rendue.")

    vetoed = iac.total < t.iac_veto_below
    if vetoed:
        locks.append(LOCK_VETO)
        rationale.append(f"Veto communautaire : IAC {iac.total} < {t.iac_veto_below}.")
    gap = pcl.total - iac.total
    discordant = gap >= t.discordance_min_gap
    if discordant:
        locks.append(LOCK_DISCORDANCE)
        rationale.append(f"Discordance majeure : PCL − IAC = {q(gap)} >= {t.discordance_min_gap}.")

    if pcl.disqualified:
        return LsoDecision("PCL_DISQUALIFIED", "D", gate, forensic, None, pcl.total, locks, rationale)
    if vetoed:
        return LsoDecision("COMMUNITY_VETO", "D", gate, forensic, None, pcl.total, locks, rationale)

    lso = q(t.lso_weight_pcl * pcl.total + t.lso_weight_iac * iac.total)
    classification = classify(lso, t)
    rationale.append(
        f"Score LSO = {t.lso_weight_pcl} × {pcl.total} + {t.lso_weight_iac} × {iac.total} = {lso} (classe {classification})."
    )
    if discordant:
        return LsoDecision("DISCORDANCE", classification, gate, forensic, lso, pcl.total, locks, rationale)
    return LsoDecision("LICENSED", classification, gate, forensic, lso, pcl.total, locks, rationale)


# --- Histogramme bi-axial PCL / IAC (Cahier V3.6 §3.2) ---------------------------------

# Correspondance proposee entre piliers PCL (engagements declares) et piliers IAC
# (constat citoyen), a valider par la Coordination ; surchargeable en base
# (parametre `lso_axes`). L'axe « Ensemble » compare les deux totaux.
DEFAULT_AXES = [
    {"label": "Emploi et recrutement des jeunes", "pcl": ["P2"], "iac": ["P3"]},
    {"label": "Réalisations RSE et vigilance sociale", "pcl": ["P5"], "iac": ["P2"]},
]
AXIS_CONFORM_FROM = Decimal("75")


def _share(pillars: dict[str, Decimal], maxima: dict[str, Decimal], codes: list[str] | None) -> Decimal:
    keys = codes if codes is not None else list(maxima)
    total_max = sum((Decimal(str(maxima[k])) for k in keys), Decimal("0"))
    if total_max == 0:
        return Decimal("0")
    return q(sum((Decimal(str(pillars.get(k, 0))) for k in keys), Decimal("0")) * 100 / total_max)


def compare_axes(
    axes: list[dict],
    pcl_pillars: dict[str, Decimal],
    pcl_max: dict[str, Decimal],
    iac_pillars: dict[str, Decimal],
    iac_max: dict[str, Decimal],
    t: Thresholds,
) -> list[dict]:
    """
    Pour chaque axe : part declaree (PCL) et part constatee (IAC) en %, ecart et
    statut. Le statut suit l'exemple du Cahier : conforme si le terrain confirme
    au moins 75 %, sous surveillance en deca, critique sous le seuil de veto.
    """
    rows = []
    for axis in [*axes, {"label": "Ensemble", "pcl": None, "iac": None}]:
        pcl = _share(pcl_pillars, pcl_max, axis["pcl"])
        iac = _share(iac_pillars, iac_max, axis["iac"])
        if iac < t.iac_veto_below:
            status = "CRITIQUE"
        elif iac < AXIS_CONFORM_FROM:
            status = "SOUS_SURVEILLANCE"
        else:
            status = "CONFORME"
        rows.append(
            {
                "label": axis["label"],
                "pclPercent": str(pcl),
                "iacPercent": str(iac),
                "gap": str(q(pcl - iac)),
                "status": status,
                "discordant": pcl - iac >= t.discordance_min_gap,
            }
        )
    return rows
