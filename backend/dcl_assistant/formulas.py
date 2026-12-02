"""
Calculettes de l'assistant (section 3 du document de conception) : formules appliquées par la plateforme.

Source de vérité des calculs : ce module. Il est reproduit à l'identique, ligne à ligne, dans
`src/lib/plan-affaires/formulas.ts` pour le retour instantané à l'écran ; le serveur recalcule toujours
et seul son résultat est enregistré, imprimé et transmis à l'étude GCL. Le test
`tests/test_formulas_parity.py` exécute la version TypeScript sur l'exemple de l'atelier de couture
(section 6) et sur des cas variés, et vérifie que les deux versions rendent les mêmes chiffres et les
mêmes phrases.

3.1 Coût de revient unitaire = somme des matières et fournitures d'une unité ;
    marge unitaire = prix de vente − coût de revient ; taux de marge = marge ÷ prix × 100.
3.2 Besoin total = matériel + stock de départ + frais de démarrage + fonds de roulement ;
    montant demandé = besoin total − apport éventuel (zéro si aucun apport) ;
    fonds de roulement proposé = somme des déficits de trésorerie des premiers mois, arrondie au-dessus,
    au moins un mois de charges fixes.
3.3 Charges fixes mensuelles = charges déclarées (loyer, énergie, salaires, autres) + rémunération du porteur ;
    seuil (unités par mois) = charges fixes ÷ marge unitaire moyenne, arrondi au-dessus.
3.4 Encaissements du mois = ventes du mois × prix (avec la saisonnalité déclarée) ;
    décaissements du mois = achats de matières pour les ventes du mois + charges fixes ;
    trésorerie fin de mois = trésorerie du mois précédent + encaissements − décaissements (mois 1 : fonds de roulement).

Choix d'application (le document ne les fixe pas) :
- ventes « au début » pour les mois 1 à 6, « après six mois » à partir du mois 7 (ventes du début si absentes) ;
- marge unitaire moyenne pondérée par les ventes prévues au début (moyenne simple si aucune vente prévue) ;
- saisonnalité : coefficient en % d'un mois habituel par mois du calendrier, appliqué aux quantités vendues ;
  le mois 1 du plan est celui de la date de démarrage (janvier si elle manque) ;
- « somme des déficits des premiers mois » : creux le plus bas de la trésorerie cumulée en partant de zéro ;
  « arrondie au-dessus » : au multiple supérieur du pas d'arrondi (paramètre, 100 par défaut) ;
- montants arrondis au centime à la sortie ; seuil arrondi à l'unité supérieure après neutralisation des
  erreurs d'arrondi binaire (1e-6).
"""

from __future__ import annotations

import math

MONTHS = 24
MAX_PRODUCTS = 5
NNBSP = " "
EPS = 1e-9


# --- Arithmétique (identique à la version TypeScript) -----------------------------------------------


def num(value) -> float | None:
    """Nombre saisi ou None (vide, texte illisible, non fini)."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int | float):
        x = float(value)
    else:
        text = str(value).strip().replace(NNBSP, "").replace(" ", "").replace(" ", "").replace(",", ".")
        if not text:
            return None
        try:
            x = float(text)
        except ValueError:
            return None
    return x if math.isfinite(x) else None


def z(value) -> float:
    x = num(value)
    return 0.0 if x is None else x


def round2(x: float) -> float:
    sign = -1.0 if x < 0 else 1.0
    return sign * math.floor(abs(x) * 100 + 0.5 + EPS) / 100


def ceil_safe(x: float) -> int:
    """Arrondi à l'entier supérieur, sans compter les erreurs d'arrondi binaire (1.1 / 0.1 = 11)."""
    return int(math.ceil(math.floor(x * 1e6 + 0.5) / 1e6))


def ceil_to(x: float, step: float) -> float:
    if step <= 0:
        return round2(x)
    return ceil_safe(x / step) * step


def total(lines) -> float:
    return sum(z(line.get("montant")) for line in (lines or []) if isinstance(line, dict))


# --- Mise en forme (identique à la version TypeScript) ---------------------------------------------


def fmt_number(x: float | None) -> str:
    if x is None:
        return "-"
    v = round2(x)
    negative = v < 0
    cents = int(math.floor(abs(v) * 100 + 0.5))
    whole, dec = divmod(cents, 100)
    digits = str(whole)
    groups = []
    while len(digits) > 3:
        groups.insert(0, digits[-3:])
        digits = digits[:-3]
    groups.insert(0, digits)
    text = NNBSP.join(groups)
    if dec:
        text += "," + f"{dec:02d}".rstrip("0")
    return ("-" if negative and cents else "") + text


def fmt_money(x: float | None, currency: str) -> str:
    return "-" if x is None else f"{fmt_number(x)} {currency}"


def lower_first(text: str) -> str:
    text = (text or "").strip()
    if len(text) >= 2 and text[1].isupper():
        return text  # sigle
    return text[:1].lower() + text[1:]


_STOP_WORDS = ("de", "du", "des", "à", "au", "aux", "pour", "en")


def _plural_word(word: str) -> str:
    lower = word.lower()
    if lower.endswith(("s", "x", "z")):
        return word
    if lower.endswith(("au", "eu")):
        return word + "x"
    if lower.endswith("al") and lower not in ("bal", "festival", "récital", "carnaval", "chacal"):
        return word[:-2] + "aux"
    return word + "s"


def plural(label: str, count: float) -> str:
    """« Pièce » → « pièces » ; « Contrat mensuel » → « contrats mensuels » ; « Tête de bétail » → « têtes de bétail »."""
    text = lower_first(label or "unité")
    if abs(count) <= 1:
        return text
    words = text.split(" ")
    out = []
    stop = False
    for word in words:
        if not stop and (word.lower() in _STOP_WORDS or word.lower().startswith(("d’", "d'"))):
            stop = True
        out.append(word if stop or not word else _plural_word(word))
    return " ".join(out)


# --- Calculs --------------------------------------------------------------------------------------


def _calendar_month(start_month: int, m: int) -> int:
    return (start_month - 1 + m - 1) % 12 + 1


def _start_month(date_text) -> int:
    if isinstance(date_text, str) and len(date_text) >= 7 and date_text[4] == "-":
        try:
            month = int(date_text[5:7])
        except ValueError:
            return 1
        if 1 <= month <= 12:
            return month
    return 1


def _coefficient(inputs: dict, calendar_month: int) -> float:
    if not inputs.get("saison_varie"):
        return 1.0
    coefs = inputs.get("saison_coefficients") or {}
    value = num(coefs.get(str(calendar_month)))
    return 1.0 if value is None else max(value, 0.0) / 100


def compute(inputs: dict, params: dict, templates: dict | None = None) -> dict:
    """
    `inputs` : réponses chiffrées (voir `questionnaire.formula_inputs`) ; `params` : bornes, taux du jour, seuils ;
    `templates` : phrases des calculettes (`calc.*`, `alert.*`), dans la langue de l'interface.
    """
    tpl = templates or {}
    currency = inputs.get("devise") or "USD"
    products_in = [p for p in (inputs.get("produits") or []) if isinstance(p, dict)][:MAX_PRODUCTS]
    step3_competitor = num(inputs.get("prix_concurrents"))
    gap_limit = z(params.get("ecart_prix_pct"))

    # 3.1 Coût de revient, marge, taux de marge
    products = []
    for index, p in enumerate(products_in):
        cost = total(p.get("couts"))
        price = num(p.get("prix_vente"))
        margin = None if price is None else price - cost
        rate = None if price is None or price <= 0 or margin is None else margin / price * 100
        start = z(p.get("ventes_debut"))
        later_raw = num(p.get("ventes_6_mois"))
        later = start if later_raw is None else later_raw
        competitor = num(p.get("prix_concurrents"))
        if competitor is None and index == 0:
            competitor = step3_competitor
        alerts = []
        name = (p.get("nom") or "").strip() or f"Produit {index + 1}"
        if price is not None and price < cost - EPS:
            alerts.append(
                {
                    "code": "PRIX_SOUS_COUT",
                    "text": tpl.get("alert.prix_sous_cout", "").format(
                        produit=name, prix=fmt_money(price, currency), cout=fmt_money(cost, currency)
                    ),
                }
            )
        gap = None
        if price is not None and competitor is not None and competitor > 0:
            gap = abs(price - competitor) / competitor * 100
            if gap > gap_limit + EPS:
                alerts.append(
                    {
                        "code": "PRIX_CONCURRENTS",
                        "text": tpl.get("alert.prix_concurrents", "").format(
                            produit=name,
                            prix=fmt_money(price, currency),
                            concurrent=fmt_money(competitor, currency),
                            ecart=fmt_number(gap),
                        ),
                    }
                )
        sentence = None
        if price is not None and margin is not None:
            sentence = tpl.get("calc.marge_phrase", "").format(
                produit=lower_first(name), prix=fmt_money(price, currency), marge=fmt_money(margin, currency)
            )
        products.append(
            {
                "index": index,
                "nom": name,
                "unite": (p.get("unite") or "").strip(),
                "cout_revient": round2(cost),
                "prix_vente": None if price is None else round2(price),
                "marge": None if margin is None else round2(margin),
                "taux_marge": None if rate is None else round2(rate),
                "ventes_debut": round2(start),
                "ventes_6_mois": round2(later),
                "prix_concurrents": None if competitor is None else round2(competitor),
                "ecart_concurrents_pct": None if gap is None else round2(gap),
                "phrase": sentence,
                "alertes": alerts,
                "_cost": cost,
                "_price": z(price),
                "_start": start,
                "_later": later,
            }
        )

    # 3.3 Charges fixes et seuil de rentabilité
    pay = z(inputs.get("remuneration_porteur"))
    fixed = total(inputs.get("charges")) + pay
    priced = [p for p in products if p["prix_vente"] is not None]
    planned = sum(p["_start"] for p in priced)
    if planned > 0:
        avg_margin = sum((p["_price"] - p["_cost"]) * p["_start"] for p in priced) / planned
    elif priced:
        avg_margin = sum(p["_price"] - p["_cost"] for p in priced) / len(priced)
    else:
        avg_margin = None
    threshold = None
    if avg_margin is not None and avg_margin > EPS:
        threshold = ceil_safe(fixed / avg_margin) if fixed > 0 else 0
    result_start = sum((p["_price"] - p["_cost"]) * p["_start"] for p in priced) - fixed
    result_later = sum((p["_price"] - p["_cost"]) * p["_later"] for p in priced) - fixed

    # 3.4 Plan de trésorerie (flux du mois, sans fonds de roulement)
    start_month = _start_month(inputs.get("date_demarrage"))
    flows = []
    for m in range(1, MONTHS + 1):
        coef = _coefficient(inputs, _calendar_month(start_month, m))
        sales = purchases = 0.0
        for p in priced:
            units = (p["_start"] if m <= 6 else p["_later"]) * coef
            sales += units * p["_price"]
            purchases += units * p["_cost"]
        flows.append((m, sales, purchases))

    # 3.2 Fonds de roulement proposé : creux de la trésorerie cumulée (départ à zéro), au moins un mois de charges fixes
    cumulative, trough = 0.0, 0.0
    for _, sales, purchases in flows:
        cumulative += sales - purchases - fixed
        trough = min(trough, cumulative)
    rounding = z(params.get("arrondi_fonds_roulement"))
    proposed_fdr = ceil_to(max(-trough, fixed), rounding) if max(-trough, fixed) > EPS else 0.0
    declared_fdr = num(inputs.get("fonds_roulement"))
    fdr = proposed_fdr if declared_fdr is None else declared_fdr

    months = []
    cash = fdr
    lowest = None
    first_covered = None
    for m, sales, purchases in flows:
        outflow = purchases + fixed
        result = sales - outflow
        cash += result
        if first_covered is None and result >= -EPS:
            first_covered = m
        if lowest is None or cash < lowest:
            lowest = cash
        months.append(
            {
                "mois": m,
                "encaissements": round2(sales),
                "achats": round2(purchases),
                "decaissements": round2(outflow),
                "resultat": round2(result),
                "tresorerie_fin": round2(cash),
                "negatif": cash < -0.005,
            }
        )
    negative_months = [row["mois"] for row in months if row["negatif"]]
    alerts = []
    cash_proposal = None
    if negative_months and lowest is not None:
        cash_proposal = ceil_to(fdr - lowest, rounding)
        alerts.append(
            {
                "code": "TRESORERIE_NEGATIVE",
                "mois": negative_months[0],
                "text": tpl.get("alert.tresorerie_negative", "").format(
                    mois=negative_months[0],
                    montant=fmt_money(next(r["tresorerie_fin"] for r in months if r["negatif"]), currency),
                    propose=fmt_money(cash_proposal, currency),
                ),
            }
        )

    # 3.2 Besoin de démarrage et montant demandé
    equipment, stock, costs = total(inputs.get("materiel")), total(inputs.get("stock")), total(inputs.get("frais"))
    owned = sum(z(line.get("montant")) for line in (inputs.get("materiel") or []) if isinstance(line, dict) and line.get("deja"))
    need = equipment + stock + costs + fdr
    contribution = max(z(inputs.get("apport_montant")), 0.0)
    requested = max(need - contribution, 0.0)

    # 1.5 Fourchette du montant demandé (USD, ou CDF au taux du jour fixé par GCL)
    low, high = z(params.get("montant_min_usd")), z(params.get("montant_max_usd"))
    rate = num(params.get("taux_cdf_usd"))
    requested_usd = requested if currency == "USD" else (requested / rate if rate and rate > 0 else None)
    if requested_usd is None:
        band = "TAUX_MANQUANT"
    elif requested_usd < low - EPS:
        band = "EN_DESSOUS"
    elif requested_usd > high + EPS:
        band = "AU_DESSUS"
    else:
        band = "DANS_FOURCHETTE"
    bounds_local = (
        {"min": round2(low), "max": round2(high)}
        if currency == "USD"
        else ({"min": round2(low * rate), "max": round2(high * rate)} if rate and rate > 0 else None)
    )

    # Phrase du seuil (3.3, complétée comme dans l'exemple de la section 6)
    threshold_sentence = None
    if threshold is not None and priced:
        unit_label = (priced[0]["unite"] or priced[0]["nom"]) if len(priced) == 1 else "unité"
        units_text = plural(unit_label, threshold)
        if planned >= threshold - EPS:
            gap_units = planned - threshold
            suite = tpl.get("calc.seuil_ok", "").format(ecart=fmt_number(gap_units), unites=plural(unit_label, gap_units))
        elif first_covered is not None:
            suite = tpl.get("calc.seuil_plus_tard", "").format(mois=first_covered)
        else:
            suite = tpl.get("calc.seuil_ko", "")
        threshold_sentence = tpl.get("calc.seuil_phrase", "").format(
            seuil=fmt_number(threshold),
            unites=units_text,
            remuneration=tpl.get("calc.seuil_remuneration", "") if pay > 0 else "",
            ventes=fmt_number(planned),
            suite=suite,
        )

    by_month = {row["mois"]: row for row in months}
    statement = []
    for m in (1, 6, 12, 24):
        row = by_month[m]
        statement.append(
            {
                "mois": m,
                "ventes": row["encaissements"],
                "achats": row["achats"],
                "marge_brute": round2(row["encaissements"] - row["achats"]),
                "charges_fixes": round2(fixed),
                "dont_remuneration": round2(pay),
                "resultat": row["resultat"],
            }
        )

    for p in products:
        for key in ("_cost", "_price", "_start", "_later"):
            p.pop(key)

    return {
        "devise": currency,
        "produits": products,
        "marge_moyenne": None if avg_margin is None else round2(avg_margin),
        "charges_fixes": round2(fixed),
        "remuneration_porteur": round2(pay),
        "seuil_unites": threshold,
        "ventes_prevues_debut": round2(planned),
        "resultat_mensuel_debut": round2(result_start),
        "resultat_mensuel_6_mois": round2(result_later),
        "phrase_seuil": threshold_sentence,
        "premier_mois_couverture": first_covered,
        "besoin": {
            "materiel": round2(equipment),
            "materiel_deja_possede": round2(owned),
            "stock": round2(stock),
            "frais": round2(costs),
            "fonds_roulement": round2(fdr),
            "fonds_roulement_propose": round2(proposed_fdr),
            "fonds_roulement_modifie": declared_fdr is not None,
            "total": round2(need),
            "apport": round2(contribution),
            "montant_demande": round2(requested),
        },
        "fourchette": {
            "statut": band,
            "montant_demande_usd": None if requested_usd is None else round2(requested_usd),
            "min_usd": round2(low),
            "max_usd": round2(high),
            "bornes_devise": bounds_local,
            "taux_cdf_usd": rate,
        },
        "tresorerie": months,
        "mois_negatifs": negative_months,
        "fonds_roulement_conseille": None if cash_proposal is None else round2(cash_proposal),
        "compte_exploitation": statement,
        "alertes": alerts,
    }
