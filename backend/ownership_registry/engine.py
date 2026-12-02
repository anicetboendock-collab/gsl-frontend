"""
Moteur de calcul du Registre (Partie F §4 ; reglement GCL-RPR-2026-01, Art. 6 et 16, Annexe 4).

Fonctions pures, sans base de donnees : la structure de detention est un graphe d'entites (l'entreprise,
les societes intermediaires) et de personnes physiques reliees par des detentions (% du capital, % des
votes). La participation d'une personne est la somme, sur tous les chemins qui la relient a l'entreprise,
du produit des pourcentages le long du chemin ; capital et votes sont calcules separement, le seuil de
declaration s'applique au plus eleve des deux.

Trois indicateurs, calcules et affiches separement, jamais additionnes :
1. societe a capitaux congolais : parts directes des personnes physiques congolaises + parts directes des
   personnes morales congolaises (immatriculees en RDC), une personne morale n'etant comptee (pour la
   totalite de sa part) que si elle est elle-meme detenue a 51 % au moins par des Congolais personnes
   physiques (calcul par transparence, hors prete-noms) ;
2. part congolaise reelle (PCR) : participations directes et indirectes des seules personnes physiques
   congolaises ;
3. part des travailleurs congolais : somme des parts des salaries congolais declares (section F bis).

Une personne qui a plusieurs nationalites dont la congolaise est comptee comme congolaise et signalee ;
les parts d'une personne marquee « prete-nom etabli » sont exclues des trois indicateurs.
"""

from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

HUNDRED = Decimal("100")
TOLERANCE = Decimal("0.01")
CENT = Decimal("0.01")
CONGO = "CD"


class StructureError(Exception):
    """Structure de detention inexploitable (boucle) : le calcul est refuse avec un message explicite."""

    def __init__(self, code: str, message: str, details: dict | None = None):
        super().__init__(message)
        self.code, self.message, self.details = code, message, details or {}


@dataclass
class EntityNode:
    id: str
    name: str
    country: str = CONGO
    is_subject: bool = False
    is_gcl_group: bool = False


@dataclass
class PersonNode:
    id: str
    name: str
    nationalities: list = field(default_factory=list)
    nominee: bool = False
    controller: bool = False
    effective_manager: bool = False

    @property
    def congolese(self) -> bool:
        return CONGO in (self.nationalities or [])

    @property
    def dual(self) -> bool:
        return self.congolese and len(set(self.nationalities)) > 1


@dataclass
class HoldingEdge:
    holder_id: str
    held_id: str
    capital: Decimal
    votes: Decimal


@dataclass
class Employee:
    name: str
    nationalities: list
    capital: Decimal
    person_id: str | None = None


@dataclass
class Structure:
    entities: list
    persons: list
    holdings: list
    employees: list = field(default_factory=list)

    def __post_init__(self):
        self.entity_by_id = {e.id: e for e in self.entities}
        self.person_by_id = {p.id: p for p in self.persons}
        self.holders_of: dict[str, list[HoldingEdge]] = {}
        for h in self.holdings:
            self.holders_of.setdefault(h.held_id, []).append(h)

    @property
    def subject(self) -> EntityNode:
        subjects = [e for e in self.entities if e.is_subject]
        if len(subjects) != 1:
            raise StructureError("SUBJECT", "La structure doit comporter exactement une entreprise déclarante.")
        return subjects[0]

    def label(self, node_id: str) -> str:
        node = self.entity_by_id.get(node_id) or self.person_by_id.get(node_id)
        return node.name if node else node_id


def q2(value: Decimal) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def fmt(value: Decimal | None) -> str:
    """Affichage a deux decimales, virgule francaise (« 61,00 % »)."""
    if value is None:
        return "-"
    return f"{q2(value):.2f}".replace(".", ",") + " %"


# --- Controles de structure ---------------------------------------------------------------------------------


def find_cycle(structure: Structure) -> list[str] | None:
    """Premiere boucle de detention entre entites (A detient B qui detient A), ou None."""
    graph: dict[str, list[str]] = {}
    for h in structure.holdings:
        if h.holder_id in structure.entity_by_id:
            graph.setdefault(h.held_id, []).append(h.holder_id)  # detenu -> detenteurs
    state: dict[str, int] = {}
    stack: list[str] = []

    def visit(node: str) -> list[str] | None:
        state[node] = 1
        stack.append(node)
        for nxt in graph.get(node, []):
            if state.get(nxt) == 1:
                return stack[stack.index(nxt) :] + [nxt]
            if state.get(nxt) is None:
                found = visit(nxt)
                if found:
                    return found
        stack.pop()
        state[node] = 2
        return None

    for node in list(graph):
        if state.get(node) is None:
            found = visit(node)
            if found:
                return found
    return None


def cycle_message(structure: Structure, cycle: list[str]) -> str:
    names = [structure.label(n) for n in cycle]
    # cycle = [X, Y, ..., X] dans le sens « detenu -> detenteur » : on l'enonce dans le sens de la detention.
    names = list(reversed(names))
    phrase = " qui détient ".join(names)
    return f"Structure en boucle refusée : {phrase}. Une société ne peut pas se détenir elle-même, directement ou par une chaîne."


def assert_acyclic(structure: Structure) -> None:
    cycle = find_cycle(structure)
    if cycle:
        raise StructureError("CYCLE", cycle_message(structure, cycle), {"cycle": [structure.label(n) for n in cycle]})


def structure_issues(structure: Structure) -> list[dict]:
    """
    Controles des etapes 3 et 4 : totaux de 100 % (tolerance 0,01) en capital et en votes pour l'entreprise et
    chaque societe de la chaine ; chaque branche se termine par des personnes physiques ; pas de boucle.
    """
    issues: list[dict] = []

    def add(step: int, code: str, message: str, **extra):
        issues.append({"step": step, "code": code, "message": message, **extra})

    cycle = find_cycle(structure)
    if cycle:
        add(4, "CYCLE", cycle_message(structure, cycle))
        return issues
    try:
        subject = structure.subject
    except StructureError as exc:
        add(3, exc.code, exc.message)
        return issues
    for h in structure.holdings:
        for value, label in ((h.capital, "capital"), (h.votes, "droits de vote")):
            if value < 0 or value > HUNDRED:
                add(3, "PCT_RANGE", f"{structure.label(h.holder_id)} : pourcentage de {label} hors de 0 à 100 %.")
        if h.holder_id == h.held_id:
            add(4, "CYCLE", f"Structure en boucle refusée : {structure.label(h.held_id)} ne peut pas se détenir elle-même.")
    # Entites atteintes depuis l'entreprise, en remontant les detenteurs.
    reached, todo = set(), [subject.id]
    while todo:
        node = todo.pop()
        if node in reached:
            continue
        reached.add(node)
        holders = structure.holders_of.get(node, [])
        step = 3 if node == subject.id else 4
        if not holders:
            if node == subject.id:
                add(3, "NO_SHAREHOLDER", "Déclarez les associés directs de l'entreprise.")
            else:
                entity = structure.entity_by_id[node]
                country = "étrangère " if entity.country != CONGO else ""
                add(
                    4,
                    "OPEN_BRANCH",
                    f"La chaîne s'arrête à la société {country}« {entity.name} » : déclarez ses associés jusqu'aux personnes physiques (Art. 8).",  # noqa: E501
                    entity_id=node,
                )
            continue
        for attr, label in (("capital", "du capital"), ("votes", "des droits de vote")):
            total = sum((getattr(h, attr) for h in holders), Decimal("0"))
            if abs(total - HUNDRED) > TOLERANCE:
                add(
                    step,
                    "TOTAL",
                    f"{structure.label(node)} : le total {label} des associés est de {fmt(total)} ; il doit être égal à 100 % (tolérance 0,01).",
                    entity_id=node,
                )
        for h in holders:
            if h.holder_id in structure.entity_by_id:
                todo.append(h.holder_id)
    for e in structure.entities:
        if e.id not in reached and not e.is_subject:
            add(4, "ORPHAN", f"La société « {e.name} » n'est reliée à aucune chaîne de détention de l'entreprise.", entity_id=e.id)
    return issues


# --- Participations effectives ----------------------------------------------------------------------------------


def _paths(structure: Structure, target: str) -> list[dict]:
    """Tous les chemins personne -> ... -> cible : liste des maillons et produits (fractions) capital / votes."""
    assert_acyclic(structure)
    out: list[dict] = []

    def walk(node: str, chain: list[str], cap: Decimal, vot: Decimal):
        for h in structure.holders_of.get(node, []):
            c, v = cap * h.capital / HUNDRED, vot * h.votes / HUNDRED
            if h.holder_id in structure.person_by_id:
                out.append({"person_id": h.holder_id, "via": list(chain), "capital": c, "votes": v})
            elif h.holder_id in structure.entity_by_id:
                walk(h.holder_id, chain + [h.holder_id], c, v)

    walk(target, [], Decimal("1"), Decimal("1"))
    return out


def participations(structure: Structure, target: str | None = None) -> dict[str, dict]:
    target = target or structure.subject.id
    result: dict[str, dict] = {}
    for path in _paths(structure, target):
        row = result.setdefault(
            path["person_id"],
            {"capital": Decimal("0"), "votes": Decimal("0"), "direct_capital": Decimal("0"), "direct_votes": Decimal("0"), "paths": []},
        )
        cap, vot = path["capital"] * HUNDRED, path["votes"] * HUNDRED
        row["capital"] += cap
        row["votes"] += vot
        if not path["via"]:
            row["direct_capital"] += cap
            row["direct_votes"] += vot
        row["paths"].append({"via": [structure.label(e) for e in path["via"]], "capital": cap, "votes": vot})
    return result


def congolese_natural_share(structure: Structure, entity_id: str) -> Decimal:
    """Part du capital d'une entite detenue, par transparence, par des Congolais personnes physiques (hors prete-noms)."""
    total = Decimal("0")
    for pid, row in participations(structure, entity_id).items():
        person = structure.person_by_id[pid]
        if person.congolese and not person.nominee:
            total += row["capital"]
    return total


@dataclass
class Indicators:
    indicator1: Decimal
    pcr: Decimal
    workers: Decimal
    indicator1_detail: list
    pcr_detail: list
    workers_detail: list
    dual_nationals: list
    excluded_nominees: list


def indicators(structure: Structure, *, indicator1_threshold: Decimal = Decimal("51")) -> Indicators:
    subject = structure.subject
    parts = participations(structure, subject.id)
    i1, i1_detail = Decimal("0"), []
    for h in structure.holders_of.get(subject.id, []):
        if h.holder_id in structure.person_by_id:
            person = structure.person_by_id[h.holder_id]
            counted = person.congolese and not person.nominee
            reason = "prête-nom établi : exclu" if person.nominee else ("congolais" if person.congolese else "non congolais")
        else:
            entity = structure.entity_by_id[h.holder_id]
            share = congolese_natural_share(structure, entity.id) if entity.country == CONGO else Decimal("0")
            counted = entity.country == CONGO and share >= indicator1_threshold
            if entity.country != CONGO:
                reason = "personne morale étrangère"
            else:
                reason = f"personne morale congolaise détenue à {fmt(share)} par des Congolais personnes physiques"
                reason += " : comptée pour la totalité de sa part" if counted else " : non comptée (moins de 51 %)"
        if counted:
            i1 += h.capital
        i1_detail.append({"holder": structure.label(h.holder_id), "capital": h.capital, "counted": counted, "reason": reason})
    pcr, pcr_detail, duals, nominees = Decimal("0"), [], [], []
    for pid, row in parts.items():
        person = structure.person_by_id[pid]
        if person.nominee:
            nominees.append(person.name)
        if person.dual:
            duals.append(person.name)
        counted = person.congolese and not person.nominee
        if counted:
            pcr += row["capital"]
        pcr_detail.append(
            {
                "person_id": pid,
                "name": person.name,
                "congolese": person.congolese,
                "dual_nationality": person.dual,
                "nominee": person.nominee,
                "direct": row["direct_capital"],
                "indirect": row["capital"] - row["direct_capital"],
                "total": row["capital"],
                "counted": counted,
            }
        )
    nominee_ids = {p.id for p in structure.persons if p.nominee}
    workers, workers_detail = Decimal("0"), []
    for e in structure.employees:
        congolese = CONGO in (e.nationalities or [])
        excluded = e.person_id in nominee_ids
        counted = congolese and not excluded
        if counted:
            workers += e.capital
        workers_detail.append({"name": e.name, "capital": e.capital, "congolese": congolese, "counted": counted})
    return Indicators(i1, pcr, workers, i1_detail, pcr_detail, workers_detail, duals, nominees)


# --- Personnes a declarer obligatoirement (Art. 6) ------------------------------------------------------------


def mandatory_persons(structure: Structure, threshold: Decimal = Decimal("5")) -> list[dict]:
    """
    Personnes a declarer, avec le ou les motifs : seuil atteint (capital ou votes, le plus eleve), controle par
    d'autres moyens, Congolais detenant une participation (quel qu'en soit le niveau) ; a defaut de toute personne
    repondant a ces criteres, le ou les dirigeants effectifs (« declare a defaut »).
    """
    parts = participations(structure)
    out: dict[str, dict] = {}
    for pid, row in parts.items():
        person = structure.person_by_id[pid]
        reasons = []
        if max(row["capital"], row["votes"]) >= threshold:
            reasons.append("SEUIL")
        if person.congolese and (row["capital"] > 0 or row["votes"] > 0):
            reasons.append("CONGOLAIS")
        if reasons:
            out[pid] = {"person_id": pid, "name": person.name, "reasons": reasons, "capital": row["capital"], "votes": row["votes"]}
    for person in structure.persons:
        if person.controller:
            row = out.setdefault(
                person.id, {"person_id": person.id, "name": person.name, "reasons": [], "capital": Decimal("0"), "votes": Decimal("0")}
            )
            row["reasons"].append("CONTROLE")
    if not out:
        for person in structure.persons:
            if person.effective_manager:
                out[person.id] = {
                    "person_id": person.id,
                    "name": person.name,
                    "reasons": ["DEFAUT"],
                    "capital": Decimal("0"),
                    "votes": Decimal("0"),
                }
    return list(out.values())


REASON_LABELS = {
    "SEUIL": "Participation effective au moins égale au seuil de déclaration",
    "CONGOLAIS": "Personne de nationalité congolaise détenant une participation (prise en compte dans la PCR)",
    "CONTROLE": "Contrôle par d'autres moyens",
    "DEFAUT": "Dirigeant effectif déclaré à défaut",
}


def suggested_outcome(i: Indicators, *, indicator1_threshold: Decimal, pcr_threshold: Decimal | None, worker_threshold: Decimal | None) -> str:
    """
    Proposition indicative : tous les indicateurs concernes atteints -> « Verifiee » ; sinon « Verifiee avec
    reserves » (point a regulariser dans un delai fixe, Art. 17 et Annexe 4). L'agent decide.
    """
    reached = [i.indicator1 >= indicator1_threshold]
    if pcr_threshold is not None:
        reached.append(i.pcr >= pcr_threshold)
    if worker_threshold is not None:
        reached.append(i.workers >= worker_threshold)
    return "VERIFIEE" if all(reached) else "VERIFIEE_RESERVES"
