"""Reponses completes et valides d'une fiche (tests et seed de demonstration)."""

from registration.definitions.base import CHECKBOX, CHOICE, DATE, EMAIL, MATRIX, MULTI, NUMBER, PHONE, TABLE, TEXTAREA, FicheDefinition

READONLY_SOURCES = ("user.email", "fiche.candidate_status")
# Cases facultatives laissees decochees (elles leveraient une exigence ou n'ont pas a l'etre).
UNCHECKED = ("sans_sujet",)


def _choice(field) -> str:
    """« Non » si possible (aucune exigence conditionnelle levee), sinon la premiere case sans zone libre."""
    values = [o.value for o in field.options]
    if "NON" in values:
        return "NON"
    plain = [o.value for o in field.options if not o.precision]
    return plain[0] if plain else values[0]


def sample_answers(definition: FicheDefinition, *, skip_sources: tuple[str, ...] = (), overrides: dict | None = None) -> dict:
    """Toutes les reponses de la fiche ; `skip_sources` : prefixes de sources a ne pas envoyer (KYU en lecture seule...)."""
    answers: dict = {}
    for f in definition.all_fields():
        if f.source in READONLY_SOURCES or (f.source and f.source.startswith(skip_sources)) or f.name in UNCHECKED:
            continue
        if f.type == CHECKBOX:
            answers[f.name] = True
        elif f.type == CHOICE:
            answers[f.name] = _choice(f)
        elif f.type == MULTI:
            answers[f.name] = [f.options[0].value]
        elif f.type == NUMBER:
            low = f.minimum or 0
            answers[f.name] = 2005 if low >= 1900 else max(low, min(2, f.maximum or 2))
        elif f.type == DATE:
            answers[f.name] = "1996-04-18"
        elif f.type == EMAIL:
            answers[f.name] = "contact@exemple.cd"
        elif f.type == PHONE:
            answers[f.name] = "+243812345678"
        elif f.type == MATRIX:
            answers[f.name] = {r.name: {c.name: c.options[0].value for c in f.columns} for r in f.rows}
        elif f.type == TABLE:
            answers[f.name] = {r.name: (3 if r.input == NUMBER else "En cours de structuration") for r in f.rows}
        elif f.type == TEXTAREA:
            answers[f.name] = f"Réponse détaillée : {f.label[:60]}."
        else:
            answers[f.name] = f"Réponse : {f.label[:40]}"
    for d in definition.declarations:
        answers[d.name] = True
    answers.update(overrides or {})
    return answers


def slots(definition: FicheDefinition) -> list[str]:
    return [d.code for d in definition.documents]
