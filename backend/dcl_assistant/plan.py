"""
Le plan d'affaires simplifié (section 4) et la fiche financière (section 5), construits à partir des réponses
et des calculs : la même structure sert l'aperçu à l'écran et le PDF.

« Chaque section reprend les réponses du fidèle, reformulées si besoin sans rien ajouter » : le texte d'une
réponse est celui du fidèle, ou la reformulation qu'il a approuvée tant que sa réponse n'a pas changé depuis.
Toute information absente reste signalée « à compléter » (section 8.1).
"""

from __future__ import annotations

import hashlib

from dcl_assistant import formulas
from dcl_assistant.locales import t
from dcl_assistant.questionnaire import LEGAL_FORM_UNKNOWN, MILESTONES, proposed_milestones

REFORMULATIONS_KEY = "_reformulations"


def text_hash(text: str | None) -> str:
    return hashlib.sha256((text or "").encode("utf-8")).hexdigest()


def reference(plan_id) -> str:
    """Référence du plan, la même à l'écran et sur le PDF : 8 premiers caractères de son UUID stable, en majuscules."""
    return str(plan_id).replace("-", "")[:8].upper()


def resolved_text(answers: dict, key: str) -> str | None:
    """Réponse du fidèle, ou reformulation approuvée de CETTE réponse (une réponse modifiée depuis l'annule)."""
    raw = answers.get(key)
    approved = (answers.get(REFORMULATIONS_KEY) or {}).get(key)
    if raw and approved and approved.get("source_hash") == text_hash(raw):
        return approved.get("text")
    return raw


def _cap(text: str) -> str:
    return text[:1].upper() + text[1:]


def sentences(*parts: str | None) -> str:
    """Phrases jointes proprement : majuscule initiale, un seul point final, jamais « . ; » entre deux éléments."""
    out = []
    for part in parts:
        text = (part or "").strip().rstrip(";,:").rstrip()
        if not text:
            continue
        if text[-1] not in ".!?…":
            text += "."
        out.append(_cap(text))
    return " ".join(out)


def _date_fr(iso: str | None) -> str | None:
    if not iso:
        return None
    y, m, d = iso[:10].split("-")
    return f"{d}/{m}/{y}"


def build(answers: dict, computed: dict, *, owner_name: str, community: str | None, date_iso: str, language: str | None = None) -> dict:
    tc = t("assistant.to_complete", language)
    cur = computed.get("devise") or "USD"
    money = lambda x: formulas.fmt_money(x, cur)  # noqa: E731
    val = lambda key: resolved_text(answers, key) or tc  # noqa: E731

    def opt(group: str, code: str | None) -> str:
        return t(f"opt.{group}.{code}", language) if code else tc

    header = {
        "title": t("plan.header", language),
        "project": answers.get("nom_projet") or tc,
        "owner": owner_name or tc,
        "community": community or tc,
        "city": answers.get("lieu_ville") or tc,
        "date": _date_fr(date_iso),
    }
    sections: list[dict] = []

    # 1. Le porteur
    lines = [("Métier ou activité actuelle", val("metier_actuel"))]
    if answers.get("activite_existante"):
        since = answers.get("activite_depuis") or tc
        sales = answers.get("ventes_actuelles_mois")
        lines.append(("Activité existante", f"depuis {since} ; ventes actuelles : {money(sales) if sales is not None else tc} par mois"))
    lines += [("Ce que j’ai appris", val("apprentissages")), ("Ma motivation", val("motivation"))]
    sections.append({"number": 1, "title": t("plan.s1", language), "lines": lines})

    # 2. Le projet en une phrase
    existing = answers.get("activite_existante")
    nature = t("plan.activite_existante" if existing else "plan.activite_nouvelle", language) if existing is not None else tc
    sections.append({"number": 2, "title": t("plan.s2", language), "lines": [(None, sentences(val("phrase_projet"), nature))]})

    # 3. Mes clients et mon marché
    clients = ", ".join(opt("client", c) for c in answers.get("types_clients") or []) or tc
    place = ", ".join(x for x in (answers.get("lieu_commune"), answers.get("lieu_ville")) if x) or tc
    promises = answers.get("promesses")
    promise_text = (val("promesses_detail") if promises else "aucune pour l’instant") if promises is not None else tc
    big = answers.get("grande_entreprise")
    big_text = (val("grande_entreprise_detail") if big else "non") if big is not None else tc
    competitor_price = answers.get("prix_concurrents_texte") or (
        money(answers.get("prix_concurrents")) if answers.get("prix_concurrents") is not None else tc
    )
    sections.append(
        {
            "number": 3,
            "title": t("plan.s3", language),
            "lines": [
                ("Mes clients", clients),
                ("Où", place),
                (
                    "Clients prévus par mois au début",
                    formulas.fmt_number(answers["clients_par_mois"]) if answers.get("clients_par_mois") is not None else tc,
                ),
                ("Promesses de commande", promise_text),
                ("Grande entreprise ou marché public", big_text),
                ("Pôle ou zone économique", answers.get("pole_zone") or tc),
                ("Mes concurrents", val("concurrents")),
                ("Leurs prix", competitor_price),
                ("Ma différence", val("pourquoi_chez_vous")),
            ],
        }
    )

    # 4. Ce que je vends
    rows = []
    for p in computed.get("produits") or []:
        sales = formulas.fmt_number(p["ventes_debut"])
        if p.get("ventes_6_mois") is not None and p["ventes_6_mois"] != p["ventes_debut"]:
            sales += f" (puis {formulas.fmt_number(p['ventes_6_mois'])} après six mois)"
        rows.append([p["nom"], money(p["cout_revient"]), money(p.get("prix_vente")), money(p.get("marge")), sales])
    sections.append(
        {
            "number": 4,
            "title": t("plan.s4", language),
            "table": {"columns": t("plan.s4.cols", language).split("|"), "rows": rows or [[tc, "", "", "", ""]]},
            "lines": [(None, p["phrase"]) for p in computed.get("produits") or [] if p.get("phrase")],
        }
    )

    # 5. Comment je vais travailler
    work = answers.get("lieu_travail")
    work_text = ", ".join(x for x in (opt("lieu", work) if work else None, resolved_text(answers, "lieu_travail_detail")) if x) or tc
    jobs = answers.get("emplois_total")
    jobs_text = tc if jobs is None else f"{jobs} emploi{'s' if jobs > 1 else ''}"
    details = []
    for key, label in (
        ("emplois_temps_plein", "à temps plein"),
        ("emplois_temps_partiel", "à temps partiel"),
        ("emplois_apprentis", "apprentis"),
    ):
        if answers.get(key):
            details.append(f"{answers[key]} {label}")
    for key, label in (("emplois_femmes", "femmes"), ("emplois_jeunes", "jeunes")):
        if answers.get(key) is not None:
            details.append(f"dont {answers[key]} {label}")
    if details:
        jobs_text += " (" + ", ".join(details) + ")"
    form = answers.get("forme_juridique")
    form_text = tc if not form else (t("opt.forme.JE_NE_SAIS_PAS", language) if form == LEGAL_FORM_UNKNOWN else form)
    sections.append(
        {
            "number": 5,
            "title": t("plan.s5", language),
            "lines": [
                ("Lieu", work_text),
                ("Équipe", val("equipe_detail")),
                ("Emplois créés", jobs_text),
                ("Forme juridique envisagée", form_text),
                ("Fournisseurs", val("fournisseurs")),
            ],
        }
    )

    # 6. Mon besoin de financement
    need = computed.get("besoin") or {}
    band = computed.get("fourchette") or {}
    s6_lines = []
    if need.get("apport"):
        detail = answers.get("apport_detail")
        s6_lines.append(("Mon apport", f"{money(need['apport'])}{f' ({detail})' if detail else ''}"))
    if band.get("statut") == "DANS_FOURCHETTE":
        s6_lines.append((None, f"Montant demandé : {money(need.get('montant_demande'))} ({t('alert.montant_dans_fourchette', language)})."))
    sections.append(
        {
            "number": 6,
            "title": t("plan.s6", language),
            "table": {
                "columns": t("plan.s6.cols", language).split("|"),
                "rows": [
                    [
                        money(need.get("materiel")),
                        money(need.get("stock")),
                        money(need.get("frais")),
                        money(need.get("fonds_roulement")),
                        money(need.get("total")),
                        money(need.get("apport")),
                        money(need.get("montant_demande")),
                    ]
                ],
            },
            "lines": s6_lines,
            "highlight_contribution": bool(need.get("apport")),
        }
    )

    # 7. Mes chiffres clés
    statement = {row["mois"]: row for row in computed.get("compte_exploitation") or []}
    sales_text = " · ".join(f"mois {m} : {money(statement[m]['ventes'])}" for m in (1, 6, 12, 24) if m in statement)
    threshold = computed.get("seuil_unites")
    first = computed.get("premier_mois_couverture")
    priced = [p for p in computed.get("produits") or [] if p.get("prix_vente") is not None]
    unit_label = (priced[0]["unite"] or priced[0]["nom"]) if len(priced) == 1 else "unité"
    sections.append(
        {
            "number": 7,
            "title": t("plan.s7", language),
            "lines": [
                (t("plan.s7.ventes", language), sales_text or tc),
                (_cap(t("plan.s7.charges", language)), f"{money(computed.get('charges_fixes'))} par mois"),
                (
                    _cap(t("plan.s7.seuil", language)),
                    tc if threshold is None else f"{formulas.fmt_number(threshold)} {formulas.plural(unit_label, threshold)} par mois",
                ),
                (_cap(t("plan.s7.premier_mois", language)), tc if first is None else f"mois {first}"),
                *([(None, computed["phrase_seuil"])] if computed.get("phrase_seuil") else []),
            ],
        }
    )

    # 8. Mes risques et mes solutions
    risks = []
    for r in answers.get("risques") or []:
        label = r.get("libelle") or (t(f"opt.risque.{r.get('type')}", language) if r.get("type") != "AUTRE" else "")
        if label:
            risks.append([label[:1].upper() + label[1:], r.get("solution") or tc])
    sections.append(
        {"number": 8, "title": t("plan.s8", language), "table": {"columns": t("plan.s8.cols", language).split("|"), "rows": risks or [[tc, tc]]}}
    )

    # 9. Mon calendrier
    proposed = proposed_milestones(answers.get("date_demarrage"))
    chosen = answers.get("jalons") or {}
    calendar_lines = []
    for code in MILESTONES:
        when = chosen.get(code) or proposed.get(code)
        calendar_lines.append((f"{code} {t(f'jalon.{code}', language)}", _date_fr(when) or tc))
    sections.append({"number": 9, "title": t("plan.s9", language), "lines": calendar_lines})

    # 10. Mes engagements
    sections.append({"number": 10, "title": t("plan.s10", language), "lines": [(None, t("plan.s10.text", language))]})

    # Fiche financière
    def detail(lines_key):
        items = [line.get("libelle") for line in answers.get(lines_key) or [] if line.get("libelle") and line.get("montant")]
        return ", ".join(items) or "-"

    contribution_detail = answers.get("apport_detail") or ("-" if not need.get("apport") else tc)
    fiche_51 = [
        [t("fiche.materiel", language), detail("materiel"), money(need.get("materiel"))],
        [t("fiche.stock", language), detail("stock"), money(need.get("stock"))],
        [t("fiche.frais", language), detail("frais"), money(need.get("frais"))],
        [t("fiche.fdr", language), t("fiche.fdr.detail", language), money(need.get("fonds_roulement"))],
        [t("fiche.besoin", language), "", money(need.get("total"))],
        [t("fiche.apport", language), contribution_detail, money(need.get("apport"))],
        [t("fiche.montant", language), "", money(need.get("montant_demande"))],
    ]
    rubriques = [
        ("fiche.ventes", "ventes"),
        ("fiche.achats", "achats"),
        ("fiche.marge_brute", "marge_brute"),
        ("fiche.charges_fixes", "charges_fixes"),
        ("fiche.dont_remuneration", "dont_remuneration"),
        ("fiche.resultat", "resultat"),
    ]
    fiche_52 = [[t(label, language)] + [money(statement[m][key]) if m in statement else "-" for m in (1, 6, 12, 24)] for label, key in rubriques]
    cash = [
        {
            "cells": [str(row["mois"]), money(row["encaissements"]), money(row["decaissements"]), money(row["tresorerie_fin"])],
            "negative": row["negatif"],
        }
        for row in computed.get("tresorerie") or []
    ]
    return {
        "header": header,
        "sections": sections,
        "fiche": {
            "title": t("fiche.title", language),
            "s51": {"title": t("fiche.51", language), "columns": t("fiche.51.cols", language).split("|"), "rows": fiche_51},
            "s52": {"title": t("fiche.52", language), "columns": t("fiche.52.cols", language).split("|"), "rows": fiche_52},
            "s53": {
                "title": t("fiche.53", language),
                "columns": t("fiche.53.cols", language).split("|"),
                "extract": [c for c in cash if int(c["cells"][0]) in (1, 2, 3, 24)],
                "rows": cash,
                "note": t("calc.tresorerie_rouge", language),
            },
        },
        "footer": t("plan.footer", language),
    }
