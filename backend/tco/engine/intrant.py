"""
Onglet « Intrant ou fourniture recurrente » (bloc `GCL:intrant`, identique dans les
prototypes donneur d'ordre et MPME) : filtre TCO du Livre Blanc (chapitre 9 bis),
fourchette d'incertitude, economie sur la commande ferme et courbe d'apprentissage.

TCO_import = P_FOB x (1 + somme f_i) (le fret saisi en USD par unite remplace f1/f3) ;
TCO_local = P_local x (1 + somme r_i) ; filtre satisfait si TCO_local <= TCO_import.
Sur la commande ferme, le cout de l'importe est indexe sur l'inflation des couts importes g_i,
celui de l'offre locale sur l'inflation des couts locaux g_l (moteur commun v2026.10).
"""

import math

from tco.engine import schema as sc
from tco.engine.finance import cdf_advice, cdf_loss, fin_note, pv, rates
from tco.engine.jsnum import div, jceil, jmax, jmin, jround, log2, n, nf, nf1, nf2, pw, usd
from tco.engine.params import midpoint

SCALARS = ["nom", "unite", "fob", "ploc", "fu1", "fu3", "u", "q0", "r", "vm", "dur"]

EXAMPLE = {
    "settings": {
        "nom": "Réactif de flottation (exemple fictif)",
        "unite": "tonne",
        "fob": 2400,
        "ploc": 5200,
        "f1": 12.5,
        "f2": 17.5,
        "f3": 10,
        "f4": 5,
        "f5": 4,
        "f6": 3,
        "f7": 2,
        "f8": 1.5,
        "f9": 2,
        "f10": 1,
        "fu1": 0,
        "fu3": 0,
        "r1": 2,
        "r2": 1.5,
        "r3": 1,
        "r4": 2,
        "u": 25,
        "q0": 50,
        "r": 85,
        "vm": 25,
        "dur": 36,
    },
}

# Aide au calcul de f2 a partir des composantes publiees des droits et taxes (PwC, Tax Summaries RDC) :
# droit de douane selon la bande tarifaire + 6,08 % de la valeur CAF (redevance administrative 2 %, OCC 1,5 %,
# OGEFREM 0,58 %, FPI 2 %), inspection 1,5 % du FOB ; valeur CAF ~ FOB x (1 + fret international).
DUTY_BANDS = [5, 10, 20]
DUTY_COMPONENTS_NOTE = (
    "Composantes publiées (PwC, Tax Summaries RDC) : droit de douane selon la bande tarifaire (5, 10 ou 20 % de la valeur CAF), "
    "redevance administrative 2 %, OCC 1,5 %, OGEFREM 0,58 % et FPI 2 % de la valeur CAF, inspection 1,5 % de la valeur FOB. La TVA de "
    "16 % n'est pas comptée si elle est récupérée. Taux à vérifier pour chaque produit auprès de la DGDA."
)
FREIGHT_BENCHMARKS_NOTE = (
    "Repères publics, non institutionnels, à confirmer par des cotations de transitaires : depuis Kolwezi, environ 90 à 120 € par tonne "
    "par le rail de Lobito (environ 8 jours) et 150 à 200 € par tonne par la route vers Durban ou Dar es Salaam (lobitocorridor.com, "
    "2026). Temps moyen de passage à Kasumbalesa supérieur à 100 heures (TradeMark Africa, juin 2026)."
)


def duty_band_f2(s: dict) -> dict:
    """Valeur de f2 proposee par les boutons « droit 5/10/20 % » du prototype, pour chaque bande tarifaire."""
    fob = n(s["fob"])
    fi = n(s["fu1"]) / fob if n(s["fu1"]) > 0 and fob > 0 else n(s["f1"]) / 100
    return {str(band): jround(((band + 6.08) * (1 + fi) + 1.5) * 10) / 10 for band in DUTY_BANDS}


def duty_band_presets(path: str = "settings") -> list[dict]:
    """Boutons du formulaire : la valeur vient de `results.dutyBandF2` du dernier calcul (elle depend de f1, fu1 et du FOB)."""
    return [
        {
            "id": f"f2-{band}",
            "label": f"f₂ : droit {band} %",
            "hint": "Calculer f₂ selon la bande tarifaire du produit. " + DUTY_COMPONENTS_NOTE,
            "path": path,
            "field": "f2",
            "result": ["dutyBandF2", str(band)],
        }
        for band in DUTY_BANDS
    ]


HYPOTHESES_NOTE = (
    "Hypothèses : le prix local suit l'évolution du coût unitaire de production ; un taux d'apprentissage de 85 % est courant en industrie "
    "de série, 90 % est plus prudent pour une petite MPME ; la loi de Wright ignore les investissements par paliers (nouvelle ligne, nouveau "
    "four). Les risques de l'offre locale et les facteurs f7 à f10 sont des repères indicatifs GCL. La règle P_local ≤ TCO_import est une "
    "doctrine du Livre Blanc GCL, non une norme légale. Résultats indicatifs, sans valeur d'attestation."
)


def _range_hint(item: dict) -> str:
    return f"{item['source']} : {nf(item['lo'])} à {nf(item['hi'])} %" + (f" ; {item['note']}" if item.get("note") else "")


def form_schema(params: dict) -> dict:
    factors = [sc.range_field(f, hint=_range_hint(f)) for f in params["factors"]]
    risks = [sc.range_field(r, hint=_range_hint(r)) for r in params["local_risks"]]
    unc = nf(params["default_uncertainty"])
    return {
        "title": "Intrant ou fourniture récurrente",
        "intro": (
            "Formule du Livre Blanc GCL (chapitre 9 bis) : le prix local se compare au coût total de l'importé rendu site, jamais à son "
            "prix FOB. Pour rester honnête, l'outil compte aussi les risques propres à une offre locale nouvelle, et affiche une fourchette "
            "plutôt qu'un chiffre unique."
        ),
        "sections": [
            sc.fields_section(
                "intrant",
                "Intrant et prix",
                [
                    sc.text("nom", "Intrant", placeholder="Ex. : réactif de flottation"),
                    sc.text("unite", "Unité", placeholder="tonne, pièce, litre…"),
                    sc.money("fob", "Prix FOB de l'importé", hint="USD par unité", unit="USD/unité", step=10, min=0),
                    sc.money("ploc", "Prix local rendu site", hint="USD par unité, offre de la MPME", unit="USD/unité", step=10, min=0),
                ],
            ),
            sc.fields_section(
                "surcouts",
                "Surcoûts de l'importation, en % du prix FOB",
                factors,
                lead="Calculer f₂ selon la bande tarifaire du produit : boutons « f₂ : droit 5, 10 ou 20 % ». " + DUTY_COMPONENTS_NOTE,
            ),
            sc.fields_section(
                "fret",
                "Fret en dollars par unité, recommandé pour les produits lourds ou bon marché",
                [
                    sc.money("fu1", "Fret international et assurance", hint="USD par unité", unit="USD/unité", step=5, min=0),
                    sc.money("fu3", "Fret corridor jusqu'au site", hint="USD par unité", unit="USD/unité", step=5, min=0),
                ],
                lead=(
                    "Le fret dépend du poids et du volume, pas de la valeur. Pour la chaux, l'acide, le ciment ou le soufre, il peut dépasser "
                    "50 % du prix FOB : saisissez-le ici, il remplace alors la ligne correspondante en %. Laissez 0 pour garder le pourcentage. "
                    + FREIGHT_BENCHMARKS_NOTE
                ),
            ),
            sc.fields_section(
                "risques",
                "Risques de l'offre locale, en % du prix local",
                [
                    *risks,
                    sc.field(
                        "u",
                        "Incertitude sur les surcoûts et les risques",
                        hint=f"± % ; {unc} % par défaut, 10 % si les chiffres sont vérifiés",
                        unit="%",
                        step=5,
                        min=0,
                        max=100,
                    ),
                ],
                lead=(
                    "Un acheteur prudent applique une décote à un fournisseur qu'il ne connaît pas encore. Les compter rend l'analyse crédible. "
                    "Ils diminuent avec l'historique de livraisons, une certification ou une garantie de bonne exécution."
                ),
            ),
            sc.fields_section(
                "apprentissage",
                "Courbe d'apprentissage et commande ferme",
                [
                    sc.field("q0", "Volume déjà produit par la MPME", hint="unités cumulées (minimum 1)", unit="unités", step=1, min=1),
                    sc.field(
                        "r",
                        "Taux d'apprentissage",
                        hint="% (85 % en industrie de série ; 90 % est plus prudent pour une petite MPME)",
                        unit="%",
                        step=1,
                        min=50,
                        max=99,
                    ),
                    sc.field("vm", "Volume garanti par la commande ferme", hint="unités par mois", unit="unités/mois", step=1, min=0),
                    sc.field("dur", "Durée de la commande ferme", hint="mois", unit="mois", step=1, min=1, max=120),
                ],
            ),
        ],
        "presets": [
            {
                "id": "mid",
                "label": "Utiliser le milieu des fourchettes de référence",
                "hint": "À remplacer par les valeurs réelles dès qu'elles sont connues.",
                "path": "settings",
                "values": {item["key"]: midpoint(item) for item in [*params["factors"], *params["local_risks"]]},
            }
        ],
        "resultPresets": duty_band_presets(),
    }


def blank(params: dict) -> dict:
    s = {"nom": "", "unite": "", "fob": 0, "ploc": 0}
    s.update({f["key"]: 0 for f in params["factors"]})
    s.update({"fu1": 0, "fu3": 0})
    s.update({r["key"]: 0 for r in params["local_risks"]})
    s.update({"u": params["default_uncertainty"], "q0": 1, "r": params["default_learning_rate"], "vm": 0, "dur": 36})
    return {"settings": s}


def example(params: dict) -> dict:
    return EXAMPLE


def import_cost(s: dict, factors: list, fob: float, k: float) -> float:
    """`importCost(fob, k)` : k multiplie les surcouts (1 = median)."""
    pct = 0.0
    absolute = 0.0
    for f in factors:
        if f["key"] == "f1" and n(s["fu1"]) > 0:
            absolute += n(s["fu1"])
        elif f["key"] == "f3" and n(s["fu3"]) > 0:
            absolute += n(s["fu3"])
        else:
            pct += n(s[f["key"]])
    return fob * (1 + pct / 100 * k) + absolute * k


def learning_points(c_fn, q0: float, qmax: float, count: int = 80) -> list:
    n0 = jmax(1, q0)
    pts = []
    for i in range(count + 1):
        q = n0 + (qmax - n0) * i / count
        pts.append([q, c_fn(q)])
    return pts


def compute(hyp: dict, finances: dict, params: dict) -> dict:
    s = hyp["settings"]
    factors, risks = params["factors"], params["local_risks"]
    u = f" / {s['unite']}" if s["unite"] else " / unité"
    fob, pl = n(s["fob"]), n(s["ploc"])
    if fob <= 0 or pl <= 0:
        return {
            "results": {"dutyBandF2": duty_band_f2(s)},
            "rows": [],
            "report": [
                {
                    "type": "note",
                    "text": (
                        "Saisissez le prix FOB de l'importé et le prix local rendu site pour appliquer le filtre TCO, ou chargez l'exemple."
                    ),
                }
            ],
        }
    un = jmin(n(s["u"]), 100) / 100
    tco = import_cost(s, factors, fob, 1)
    sf = tco / fob - 1
    sr = 0.0
    for r in risks:
        sr += n(s[r["key"]])
    sr = sr / 100
    tloc = pl * (1 + sr)
    tco_lo, tco_hi = import_cost(s, factors, fob, 1 - un), import_cost(s, factors, fob, 1 + un)
    tloc_lo, tloc_hi = pl * (1 + sr * (1 - un)), pl * (1 + sr * (1 + un))
    passed, worst, best = tloc <= tco, tloc_hi <= tco_lo, tloc_lo <= tco_hi
    ceil = div(tco, 1 + sr)
    vs_fob = (pl / fob - 1) * 100
    report: list[dict] = [
        {"type": "paragraph", "text": f"{s['nom'] or 'Intrant'} : filtre TCO du Jury Spécial"},
        {"type": "formula", "text": f"TCO_import = P_FOB × (1 + Σ fᵢ) = {usd(fob)} × (1 + {nf2(sf)}) = {usd(tco)}{u}"},
        {"type": "formula", "text": f"TCO_local = P_local × (1 + Σ rᵢ) = {usd(pl)} × (1 + {nf2(sr)}) = {usd(tloc)}{u}"},
    ]
    if passed and worst:
        report.append(
            {
                "type": "verdict",
                "tone": "ok",
                "text": (
                    "Filtre satisfait, et le résultat est robuste : même dans le cas le moins favorable, l'offre locale reste moins chère."
                ),
            }
        )
    elif passed:
        report.append({"type": "verdict", "tone": "ok", "text": "Filtre satisfait dans le cas médian, mais le résultat est fragile."})
        report.append(
            {
                "type": "paragraph",
                "text": (
                    f"Avec une incertitude de ± {nf(un * 100)} %, l'offre locale pourrait coûter plus cher que l'importé si les surcoûts "
                    "d'importation sont au bas de la fourchette et les risques locaux au haut. Faites vérifier les chiffres par l'acheteur "
                    "ou un "
                    "transitaire avant de vous engager."
                ),
            }
        )
    else:
        report.append(
            {
                "type": "verdict",
                "tone": "ko",
                "text": (f"Filtre non satisfait aujourd'hui : l'offre locale dépasse le TCO de l'importé de {usd(tloc - tco)}{u}."),
            }
        )
        if best:
            report.append(
                {
                    "type": "paragraph",
                    "text": (
                        "Dans le cas le plus favorable de la fourchette, le filtre serait satisfait : le résultat dépend des chiffres réels, à "
                        "faire confirmer."
                    ),
                }
            )
    if passed and vs_fob > 0:
        report.append(
            {
                "type": "paragraph",
                "text": (
                    f"Le prix local est supérieur de {nf(vs_fob)} % au prix FOB affiché, mais inférieur au coût réel de l'importé rendu "
                    "site, une "
                    "fois les risques de l'offre locale comptés. C'est pourquoi le prix FOB ne doit jamais servir de référence."
                ),
            }
        )
    report.append(
        {
            "type": "kpis",
            "items": [
                {"label": f"coût réel de l'importé{u} : {usd(tco_lo)} – {usd(tco_hi)} (médian)", "value": tco, "unit": "USD"},
                {
                    "label": f"coût réel de l'offre locale{u} : {usd(tloc_lo)} – {usd(tloc_hi)} (médian)",
                    "value": tloc,
                    "unit": "USD",
                    "tone": "ok" if passed else "ko",
                },
                {"label": f"prix local maximal acceptable{u}", "value": ceil, "unit": "USD"},
            ],
        }
    )
    g4 = n(s["f4"]) + n(s["f5"]) + n(s["f6"]) + n(s["f9"])
    if g4 > 18:
        report.append(
            {
                "type": "note",
                "text": (
                    f"⚠ Stock, argent immobilisé, ruptures et acompte totalisent {nf1(g4)} % du FOB, au-dessus des repères. Vérifiez qu'un même "
                    "coût n'est pas compté deux fois : le stock tampon sert justement à éviter les ruptures."
                ),
            }
        )
    if n(s["fu1"]) > 0 or n(s["fu3"]) > 0:
        parts = []
        if n(s["fu1"]) > 0:
            parts.append(f"international {usd(n(s['fu1']))} ({nf(n(s['fu1']) / fob * 100)} % du FOB)")
        if n(s["fu3"]) > 0:
            parts.append(f"corridor {usd(n(s['fu3']))} ({nf(n(s['fu3']) / fob * 100)} % du FOB)")
        report.append({"type": "note", "text": f"Fret saisi en dollars par unité : {' ; '.join(parts)}."})

    rows = [
        ["TCO de l'importé (médian)", tco, "USD/unité"],
        ["TCO de l'importé (bas)", tco_lo, "USD/unité"],
        ["TCO de l'importé (haut)", tco_hi, "USD/unité"],
        ["TCO de l'offre locale (médian)", tloc, "USD/unité"],
        ["TCO de l'offre locale (bas)", tloc_lo, "USD/unité"],
        ["TCO de l'offre locale (haut)", tloc_hi, "USD/unité"],
        ["Prix local maximal acceptable", ceil, "USD/unité"],
        ["Filtre TCO satisfait", "oui" if passed else "non", ""],
        ["Résultat robuste", "oui" if passed and worst else "non", ""],
    ]
    results = {
        "tcoImport": tco,
        "tcoImportLow": tco_lo,
        "tcoImportHigh": tco_hi,
        "tcoLocal": tloc,
        "tcoLocalLow": tloc_lo,
        "tcoLocalHigh": tloc_hi,
        "maxLocalPrice": ceil,
        "sumFactors": sf,
        "sumRisks": sr,
        "filterPassed": passed,
        "robust": passed and worst,
        "dutyBandF2": duty_band_f2(s),
    }

    vm0 = n(s["vm"])
    yrs = jmax(1, jround(n(s["dur"]))) / 12
    if vm0 > 0:
        vy = vm0 * 12
        d = tco - tloc
        f = rates(finances)
        v = pv(vy * tco, yrs, finances, f["gi"]) - pv(vy * tloc, yrs, finances, f["gl"])
        raw = vy * d * yrs
        rev = pv(vy * pl, yrs, finances)
        loss = cdf_loss(vy * pl, yrs, finances)
        report.append({"type": "heading", "text": f"Sur la durée de la commande ferme ({nf1(yrs)} an{'s' if yrs > 1 else ''}, au prix actuel)"})
        kp = [
            {
                "label": f"{'économie' if v >= 0 else 'surcoût'} actualisé pour l'acheteur",
                "value": v,
                "unit": "USD",
                "tone": "ok" if v >= 0 else "ko",
            },
            {"label": "même montant, non actualisé", "value": raw, "unit": "USD"},
        ]
        if loss > 0:
            kp.append({"label": "perte de change actualisée pour la MPME payée en CDF fixe", "value": loss, "unit": "USD", "tone": "ko"})
        report.append({"type": "kpis", "items": kp})
        report += cdf_advice(loss, rev, finances)
        report.append(
            {
                "type": "note",
                "text": f"{fin_note(finances)} L'effet de la courbe d'apprentissage n'est pas inclus ici : il est traité ci-dessous.",
            }
        )
        rows += [
            ["Économie actualisée pour l'acheteur sur la commande ferme", v, "USD"],
            ["Même montant non actualisé", raw, "USD"],
            ["Perte de change actualisée de la MPME (CDF fixe)", loss, "USD"],
        ]
        results.update({"orderSavingsDiscounted": v, "orderSavingsRaw": raw, "orderCdfLoss": loss})

    r = n(s["r"]) / 100
    q0 = jmax(1, n(s["q0"]))
    vm = n(s["vm"])
    dur = jmax(1, jround(n(s["dur"])))
    lbl = "TCO de l'importé" if passed else "prix local maximal acceptable"
    report.append({"type": "heading", "text": "Courbe d'apprentissage (loi de Wright)"})
    if not (0 < r < 1):
        report.append({"type": "note", "text": "Indiquez un taux d'apprentissage inférieur à 100 % pour calculer le volume de rupture."})
        report.append({"type": "note", "text": HYPOTHESES_NOTE})
        return {"results": results, "rows": rows, "report": report}
    b = -log2(r)
    c1 = pl * pw(q0, b)

    def cost(q):
        return c1 * pw(q, -b)

    report.append(
        {
            "type": "formula",
            "text": (f"C(Q) = C₁ × Q⁻ᵇ avec b = −log₂({nf2(r)}) = {nf2(b)} ; C₁ = {usd(c1)} (déduit du prix actuel à {nf(q0)} unités)"),
        }
    )
    results["learningExponent"] = b
    if passed:
        q_end = q0 + vm * dur
        report.append(
            {
                "type": "paragraph",
                "text": (
                    f"La MPME est déjà compétitive. Si la commande ferme porte sur {nf(vm * dur)} unités, son coût unitaire pourrait "
                    "descendre vers "
                    f"{usd(cost(jmax(q_end, q0)))}{u} en fin de contrat, ce qui renforce la marge de sécurité."
                ),
            }
        )
        report.append(_chart(cost, q0, jmax(q_end, q0 * 2), tco, fob, None, q_end, lbl))
        results["unitCostEndOfOrder"] = cost(jmax(q_end, q0))
    else:
        qs = pw(div(c1, ceil), 1 / b)
        need = qs - q0
        vol = vm * dur
        learn = c1 / (1 - b) * (pw(qs, 1 - b) - pw(q0, 1 - b)) - ceil * (qs - q0)
        report.append(
            {
                "type": "formula",
                "text": (f"Q* = (C₁ / P_max)^(1/b) = {nf(jceil(qs))} unités cumulées, avec P_max = TCO_import ÷ (1 + Σ rᵢ) = {usd(ceil)}"),
            }
        )
        kp = [{"label": "unités encore à produire pour atteindre Q*", "value": jceil(need), "unit": "unités"}]
        month = None
        if vm > 0:
            month = jceil(need / vm)
            reached = month <= dur
            kp.append(
                {
                    "label": (
                        f"Mois {nf(month)} : compétitivité atteinte pendant la commande ferme de {nf(dur)} mois"
                        if reached
                        else f"Non atteint : en {nf(dur)} mois, la commande ferme ne suffit pas"
                    ),
                    "value": month,
                    "unit": "mois",
                    "tone": "ok" if reached else "ko",
                }
            )
        kp.append({"label": "coût total de l'apprentissage : surcoût cumulé jusqu'à Q*", "value": learn, "unit": "USD"})
        report.append({"type": "kpis", "items": kp})
        if vm <= 0:
            report.append({"type": "note", "text": "Indiquez le volume mensuel de la commande ferme."})
        else:
            if month <= dur:
                report.append(
                    {
                        "type": "paragraph",
                        "text": (
                            "La commande ferme ne supprime pas l'écart de coût initial ; elle finance le chemin qui y met fin. Avec "
                            f"{nf(vm)} unités "
                            f"par mois, la MPME atteint le prix maximal acceptable vers le mois {nf(month)}. Ce résultat suppose que "
                            "l'apprentissage "
                            "se produise réellement : prévoyez un point de contrôle à mi-parcours."
                        ),
                    }
                )
            else:
                report.append(
                    {
                        "type": "paragraph",
                        "text": (
                            f"Avec ces paramètres, la commande ferme ne suffit pas. Il faudrait garantir environ {nf(jceil(need / dur))} "
                            "unités par "
                            f"mois sur {nf(dur)} mois, ou réduire le coût de départ (procédé, échelle, intrants locaux)."
                        ),
                    }
                )
            mid = jmax(1, jround(dur / 2))
            mid_cost = cost(q0 + vm * mid)
            report.append(
                {
                    "type": "note",
                    "text": (
                        f"Point de contrôle à mi-parcours (mois {nf(mid)}) : le coût unitaire attendu est d'environ {usd(mid_cost)}{u}. "
                        "S'il dépasse ce niveau de plus de 10 %, l'apprentissage est plus lent que prévu : revoyez le plan de production "
                        "ou le volume de la commande ferme."
                    ),
                }
            )
            results.update({"midCheckMonth": mid, "midCheckUnitCost": mid_cost})
        report.append(_chart(cost, q0, jmax(qs * 1.25, q0 + vol), ceil, fob, qs, q0 + vol, lbl))
        results.update({"breakEvenVolume": qs, "unitsToProduce": need, "breakEvenMonth": month, "learningCost": learn})
    report.append({"type": "note", "text": HYPOTHESES_NOTE})
    return {"results": results, "rows": rows, "report": report}


def _chart(cost, q0, qmax, ref, fob, qs, q_end, ref_label) -> dict:
    """Equivalent de `chart()` : cout local selon le volume cumule, ligne de reference, prix FOB, Q* et periode de commande."""
    n0 = jmax(1, q0)
    ymin = jmin(fob, cost(qmax)) * 0.9
    pts = learning_points(cost, q0, qmax)
    lines = [
        {"label": "coût local", "points": _round_points(pts), "style": "solid", "color": "malachite"},
        {"label": ref_label, "points": _round_points([[n0, ref], [qmax, ref]]), "style": "dashed", "color": "copper"},
    ]
    if fob >= ymin:
        lines.append({"label": "prix FOB affiché", "points": _round_points([[n0, fob], [qmax, fob]]), "style": "dashed", "color": "slate"})
    markers = [{"x": _r(qs), "label": f"Q* = {nf(jceil(qs))}"}] if qs and qs <= qmax else []
    bands = [{"from": _r(n0), "to": _r(q_end), "label": "période de la commande ferme"}] if q_end and n0 < q_end <= qmax else []
    return {
        "type": "line-chart",
        "xLabel": "volume cumulé produit (unités)",
        "yLabel": "coût unitaire (USD)",
        "lines": lines,
        "markers": markers,
        "bands": bands,
    }


def _r(x):
    return round(x, 2) if isinstance(x, float) and math.isfinite(x) else x


def _round_points(pts):
    return [[_r(float(x)), _r(float(y))] for x, y in pts]
