"""
Onglet « Equipement » du calculateur donneur d'ordre (prototype `calculateur_tco_gcl.html`,
fonctions `compute()` et `render()` du script principal).

TCO actualise = couts initiaux + somme actualisee des couts annuels indexes sur
l'inflation - valeur residuelle actualisee ; TCO evalue IVP = TCO x (1 - IVP/100 x coef/100).
Le taux d'actualisation et l'inflation sont ceux des parametres financiers communs : l'inflation
des couts importes g_i pour les offres importees ou etrangeres, celle des couts locaux g_l pour
une offre « Fournisseur local (RDC) » (v2026.10, pack v3.1).
"""

from tco.engine import schema as sc
from tco.engine.finance import MAX_YEARS, cdf_advice, cdf_loss, pv
from tco.engine.jsnum import div, fmt, jmax, jround, kusd_short, n, nf, nf1, pw, usd

N_OFF = 3
COLUMNS = ["Offre 1", "Offre 2", "Offre 3"]
OFFER_COLORS = ["malachite", "navy-2", "copper"]
FILIERES = [
    "Mines & métallurgie",
    "Hydrocarbures",
    "Télécoms & numérique",
    "Banques, assurances & fintech",
    "BTP & infrastructures",
    "Énergie, eau & services publics",
    "Transport, logistique & ports",
    "Agro-industrie & distribution",
    "Santé & pharmacie",
]
ORIGINES = ["Fournisseur local (RDC)", "Importateur établi en RDC", "Fournisseur étranger"]
LOCAL = ORIGINES[0]

GROUPS = [
    (
        "Identification",
        [
            sc.text("nom", "Nom du fournisseur", placeholder="Fournisseur"),
            sc.select("origine", "Implantation", ORIGINES),
            sc.field("ivp", "Score IVP-MPME", hint="sur 100, issu de la grille IVP", unit="/100", step=1, min=0, max=100),
            sc.field("local", "Part des dépenses réalisées en RDC", unit="%", step=5, min=0, max=100),
        ],
    ),
    (
        "Coûts initiaux",
        [
            sc.money("prix", "Prix d'achat", step=1000, min=0),
            sc.money("fret", "Fret et assurance transport", step=500, min=0),
            sc.field(
                "droits", "Droits et taxes d'importation non récupérables", hint="en % du prix d'achat", unit="%", step=0.5, min=0, max=100
            ),
            sc.money("dedouan", "Frais de dédouanement et de transit", step=500, min=0),
            sc.field("pertes", "Pertes, avaries et attentes aux frontières", hint="en % du prix d'achat", unit="%", step=0.5, min=0, max=100),
            sc.money("install", "Installation et mise en service", step=500, min=0),
            sc.money("form", "Formation des équipes", step=500, min=0),
        ],
    ),
    (
        "Délais et conditions de paiement",
        [
            sc.field("delai", "Délai de livraison et de mise en service", hint="de la commande au démarrage", unit="sem.", step=1, min=0),
            sc.field("acompte", "Acompte versé à la commande", hint="en % du prix d'achat", unit="%", step=5, min=0, max=100),
            sc.field(
                "change", "Risque de change", hint="marge en % du prix, 0 si prix en USD ou en CDF fixe", unit="%", step=0.5, min=0, max=100
            ),
        ],
    ),
    (
        "Coûts d'exploitation annuels",
        [
            sc.money("maint", "Maintenance préventive et main-d'œuvre", unit="USD/an", step=500, min=0),
            sc.money("pieces", "Pièces de rechange", unit="USD/an", step=500, min=0),
            sc.money("energie", "Énergie et consommables", unit="USD/an", step=1000, min=0),
            sc.field("garantie", "Durée de la garantie", hint="pièces de rechange couvertes", unit="ans", step=0.5, min=0),
        ],
    ),
    (
        "Disponibilité et service après-vente",
        [
            sc.field("pannes", "Pannes par an", unit="nb", step=0.5, min=0),
            sc.field("sav", "Délai d'intervention du SAV", hint="de l'appel à l'arrivée du technicien", unit="h", step=1, min=0),
            sc.field("rep", "Durée moyenne de réparation", unit="h", step=1, min=0),
            sc.field("appro", "Délai d'approvisionnement des pièces", unit="jours", step=1, min=0),
        ],
    ),
    (
        "Risque et fin de vie",
        [
            sc.field("rprob", "Probabilité de non-conformité contenu local", hint="estimation annuelle", unit="%", step=1, min=0, max=100),
            sc.money("rmont", "Coût estimé en cas de non-conformité", hint="sanctions, remplacement, retards", step=1000, min=0),
            sc.field(
                "dprob",
                "Probabilité de défaillance du fournisseur",
                hint="sur la durée d'analyse : faillite, capacité insuffisante, livraison non conforme ; à appliquer à toutes les offres",
                unit="%",
                step=1,
                min=0,
                max=100,
            ),
            sc.money(
                "dmont", "Coût en cas de défaillance", hint="remplacement du fournisseur, requalification, production perdue", step=1000, min=0
            ),
            sc.field("vie", "Durée de vie de l'équipement", hint="0 = au moins égale à la durée d'analyse", unit="ans", step=1, min=0),
            sc.field("resid", "Valeur résiduelle en fin de période", hint="en % du prix d'achat", unit="%", step=1, min=0, max=100),
            sc.money("demant", "Démantèlement et élimination en fin de vie", step=500, min=0),
        ],
    ),
]
OFFER_FIELDS = [f for _, fields in GROUPS for f in fields]
NUM_KEYS = [f["key"] for f in OFFER_FIELDS if f["type"] == "number"]

CATS = [
    ("acq", "Prix d'achat", "navy"),
    ("imp", "Importation & mise en service", "navy-2"),
    ("exp", "Maintenance & pièces", "copper"),
    ("ene", "Énergie & consommables", "copper-2"),
    ("arr", "Arrêts de production", "alert"),
    ("stk", "Stock immobilisé", "copper-3"),
    ("rsk", "Risques (non-conformité, change, défaillance)", "violet"),
    ("att", "Attente de livraison", "blue"),
    ("fin", "Coût de l'acompte", "slate"),
    ("ren", "Renouvellement de l'équipement", "navy"),
    ("fdv", "Démantèlement en fin de vie", "slate"),
]

EXAMPLE = {
    "settings": {
        "objet": "Pompe de process 250 kW, exemple fictif",
        "filiere": "Mines & métallurgie",
        "client": "Exemple",
        "horizon": 7,
        "arret": 800,
        "attente": 6000,
        "coef": 20,
    },
    "offers": [
        {
            "nom": "Atelier A",
            "dprob": 8,
            "dmont": 60000,
            "origine": "Fournisseur local (RDC)",
            "ivp": 92,
            "local": 65,
            "prix": 182000,
            "fret": 3000,
            "droits": 5,
            "dedouan": 0,
            "install": 8000,
            "form": 3000,
            "maint": 14000,
            "pieces": 12000,
            "energie": 95000,
            "pannes": 3,
            "sav": 6,
            "rep": 10,
            "appro": 7,
            "rprob": 2,
            "rmont": 50000,
            "resid": 10,
            "pertes": 0,
            "delai": 6,
            "acompte": 20,
            "change": 0,
            "garantie": 1,
            "vie": 0,
            "demant": 5000,
        },
        {
            "nom": "Importateur B",
            "dprob": 5,
            "dmont": 60000,
            "origine": "Importateur établi en RDC",
            "ivp": 55,
            "local": 30,
            "prix": 165000,
            "fret": 9000,
            "droits": 10,
            "dedouan": 4500,
            "install": 9000,
            "form": 4000,
            "maint": 16000,
            "pieces": 14000,
            "energie": 95000,
            "pannes": 3,
            "sav": 24,
            "rep": 10,
            "appro": 30,
            "rprob": 10,
            "rmont": 50000,
            "resid": 10,
            "pertes": 1,
            "delai": 12,
            "acompte": 30,
            "change": 2,
            "garantie": 1,
            "vie": 0,
            "demant": 5000,
        },
        {
            "nom": "Fabricant C",
            "dprob": 3,
            "dmont": 80000,
            "origine": "Fournisseur étranger",
            "ivp": 0,
            "local": 8,
            "prix": 148000,
            "fret": 18000,
            "droits": 10,
            "dedouan": 6000,
            "install": 15000,
            "form": 9000,
            "maint": 21000,
            "pieces": 16000,
            "energie": 92000,
            "pannes": 3,
            "sav": 96,
            "rep": 12,
            "appro": 90,
            "rprob": 25,
            "rmont": 50000,
            "resid": 10,
            "pertes": 2,
            "delai": 26,
            "acompte": 40,
            "change": 4,
            "garantie": 2,
            "vie": 0,
            "demant": 8000,
        },
    ],
}

METHOD = [
    "TCO actualisé = coûts initiaux + somme, sur la durée d'analyse, des coûts annuels indexés sur l'inflation et actualisés − valeur "
    "résiduelle actualisée.",
    "Coûts initiaux : prix d'achat, fret, droits et taxes d'importation non récupérables (en % du prix), frais de dédouanement, "
    "installation et mise en service, formation des équipes.",
    "Coût des arrêts = nombre de pannes par an × (délai d'intervention du service après-vente + durée de réparation) × coût d'une heure "
    "d'arrêt. C'est souvent là que se joue l'avantage d'un fournisseur implanté localement.",
    "Stock immobilisé = pièces de rechange annuelles × délai d'approvisionnement ÷ 365 × taux d'actualisation : le coût de l'argent bloqué "
    "dans le stock de sécurité.",
    "Risque de non-conformité = probabilité estimée × montant estimé des sanctions ou surcoûts (requalification de contrat, remplacement "
    "du prestataire, retards). Ces deux valeurs sont des hypothèses à fixer par le client ; l'outil ne présume d'aucun barème légal.",
    "TCO évalué IVP = TCO × (1 − IVP/100 × coefficient). Cet abattement sert uniquement à comparer les offres, conformément à la grille "
    "IVP-MPME : le montant contractuel reste le prix réel.",
    "Valeur locale = TCO hors valeur résiduelle × part des dépenses réalisées en RDC.",
]
DISCLAIMER = (
    "Outil méthodologique privé du Programme Génération Contenu Local. Les résultats dépendent entièrement des hypothèses saisies et ne "
    "constituent ni une attestation de conformité ni un avis juridique ou financier. Les données de l'exemple sont fictives."
)


def form_schema(params: dict) -> dict:
    return {
        "title": "Équipement : coût sur le cycle de vie",
        "intro": (
            "Comparez jusqu'à trois offres sur toute la durée de vie d'un équipement ou d'un contrat : achat, importation, maintenance, "
            "arrêts de production, stock immobilisé et risque de non-conformité."
        ),
        "sections": [
            sc.fields_section(
                "cadre",
                "Cadre de l'analyse",
                [
                    sc.text("objet", "Objet de l'achat", placeholder="Ex. : pompe de process 250 kW, usine de Kolwezi"),
                    sc.select("filiere", "Filière", FILIERES),
                    sc.text("client", "Client / donneur d'ordres", placeholder="Nom de l'entreprise"),
                    sc.field("horizon", "Durée d'analyse", hint="en années", unit="ans", step=1, min=1, max=30),
                    sc.money("arret", "Coût d'une heure d'arrêt", hint="USD, production perdue", step=50, min=0),
                    sc.money(
                        "attente",
                        "Coût d'une semaine d'attente de l'équipement",
                        hint="USD, solution provisoire ou production perdue",
                        step=500,
                        min=0,
                    ),
                    sc.field(
                        "coef",
                        "Coefficient de bonification IVP",
                        hint=f"% (grille IVP : {nf(params['ivp_bonus_coefficient'])} % ; préférence GCL, base légale à confirmer)",
                        unit="%",
                        step=1,
                        min=0,
                        max=100,
                    ),
                ],
                lead=(
                    "Ces paramètres s'appliquent à toutes les offres. Les coûts annuels sont actualisés au taux indiqué dans les paramètres "
                    "financiers communs et indexés sur l'inflation des coûts importés, ou sur celle des coûts locaux pour un fournisseur "
                    "local (RDC)."
                ),
            ),
            sc.matrix_section(
                "offres",
                "Les offres à comparer",
                "offers",
                COLUMNS,
                [{"title": title, "fields": fields} for title, fields in GROUPS],
                lead=(
                    "Laissez le prix d'achat à zéro pour ignorer une colonne. Tous les montants sont en dollars américains, "
                    "hors taxes récupérables."
                ),
            ),
        ],
    }


def _blank_offer() -> dict:
    o = {"nom": "", "origine": "Fournisseur local (RDC)"}
    o.update({k: 0 for k in NUM_KEYS})
    return o


def blank(params: dict) -> dict:
    return {
        "settings": {
            "objet": "",
            "filiere": "Mines & métallurgie",
            "client": "",
            "horizon": 7,
            "arret": 0,
            "attente": 0,
            "coef": params["ivp_bonus_coefficient"],
        },
        "offers": [_blank_offer() for _ in range(N_OFF)],
    }


def example(params: dict) -> dict:
    return EXAMPLE


def compute_offer(o: dict, s: dict) -> dict:
    """Port de `compute(o, s)` ; `s` porte aussi `taux`, `infl` (couts importes) et `infl_local` (couts locaux), en %."""
    big_n = int(jmax(1, jround(n(s["horizon"]))))
    big_n = min(big_n, MAX_YEARS)
    r = n(s["taux"]) / 100
    g = n(s["infl_local"]) / 100 if o["origine"] == LOCAL else n(s["infl"]) / 100
    h_arr = n(s["arret"])
    prix = n(o["prix"])
    init_imp = n(o["fret"]) + prix * n(o["droits"]) / 100 + n(o["dedouan"]) + n(o["install"]) + n(o["form"]) + prix * n(o["pertes"]) / 100
    c = {
        "acq": prix,
        "imp": init_imp,
        "exp": 0.0,
        "ene": 0.0,
        "arr": 0.0,
        "stk": 0.0,
        "rsk": prix * n(o["change"]) / 100 + n(o["dprob"]) / 100 * n(o["dmont"]),
        "att": n(o["delai"]) * n(s["attente"]),
        "fin": prix * n(o["acompte"]) / 100 * r * n(o["delai"]) / 52,
        "ren": 0.0,
        "fdv": 0.0,
    }
    hours_down = n(o["pannes"]) * (n(o["sav"]) + n(o["rep"]))
    gar = n(o["garantie"])
    cum = [c["acq"] + c["imp"] + c["rsk"] + c["att"] + c["fin"]]
    vie = jround(n(o["vie"]))
    for t in range(1, big_n + 1):
        f = div(pw(1 + g, t - 1), pw(1 + r, t))
        pieces_y = 0 if t <= gar else n(o["pieces"])
        yearly = {
            "exp": n(o["maint"]) + pieces_y,
            "ene": n(o["energie"]),
            "arr": hours_down * h_arr,
            "stk": n(o["pieces"]) * n(o["appro"]) / 365 * r,
            "rsk": n(o["rprob"]) / 100 * n(o["rmont"]),
        }
        y = 0.0
        for k, v in yearly.items():
            v = v * f
            c[k] += v
            y += v
        if vie > 0 and t % vie == 0 and t < big_n:
            v = div((prix + init_imp + n(o["delai"]) * n(s["attente"]) + n(o["demant"])) * pw(1 + g, t), pw(1 + r, t))
            c["ren"] += v
            y += v
        cum.append(cum[t - 1] + y)
    resid_pct = n(o["resid"]) / 100
    residual = div(prix * resid_pct, pw(1 + r, big_n))
    c["fdv"] = div(n(o["demant"]), pw(1 + r, big_n))
    cum[big_n] += c["fdv"] - residual
    gross = 0.0
    for v in c.values():
        gross += v
    tco = gross - residual
    eval_tco = tco * (1 - n(o["ivp"]) / 100 * n(s["coef"]) / 100)
    return {
        "c": c,
        "residual": residual,
        "gross": gross,
        "tco": tco,
        "evalTco": eval_tco,
        "cum": cum,
        "hoursDown": hours_down,
        "local": gross * n(o["local"]) / 100,
        "N": big_n,
    }


def _sort_key(value: float):
    return value


def compute(hyp: dict, finances: dict, params: dict) -> dict:
    s = dict(hyp["settings"], taux=finances["r"], infl=finances["g"], infl_local=finances.get("gl", finances["g"]))
    act = []
    for i, o in enumerate(hyp["offers"]):
        if n(o["prix"]) > 0:
            act.append({"o": o, "i": i, "name": (o["nom"] or f"Offre {i + 1}").strip()})
    if not act:
        return {
            "results": {"offers": []},
            "rows": [],
            "report": [
                {
                    "type": "note",
                    "text": (
                        "Saisissez au moins un prix d'achat dans le tableau des offres pour afficher la comparaison, ou chargez l'exemple "
                        "pour voir le fonctionnement."
                    ),
                }
            ],
        }
    for x in act:
        x["r"] = compute_offer(x["o"], s)
    by_tco = sorted(act, key=lambda x: x["r"]["tco"])
    by_eval = sorted(act, key=lambda x: x["r"]["evalTco"])
    best, best_e = by_tco[0], by_eval[0]
    cheapest = sorted(act, key=lambda x: n(x["o"]["prix"]))[0]
    mx = jmax(*[x["r"]["gross"] for x in act])
    report: list[dict] = []

    if len(act) > 1:
        gap = by_tco[1]["r"]["tco"] - best["r"]["tco"]
        report.append(
            {
                "type": "verdict",
                "tone": "ok",
                "text": (
                    f"{best['name']} présente le coût complet le plus bas sur {best['r']['N']} ans : {usd(best['r']['tco'])}, "
                    f"soit {kusd_short(gap)} de moins que {by_tco[1]['name']}."
                ),
            }
        )
        sub = []
        if cheapest["i"] != best["i"]:
            sub.append(
                f"L'offre la moins chère à l'achat ({cheapest['name']}) n'est pas la plus économique sur la durée : elle coûte "
                f"{kusd_short(cheapest['r']['tco'] - best['r']['tco'])} de plus en coût complet."
            )
        if best_e["i"] != best["i"]:
            sub.append(f"Après bonification IVP, le classement change : {best_e['name']} arrive en tête.")
        else:
            sub.append("Le classement est confirmé après bonification IVP.")
        report.append({"type": "paragraph", "text": " ".join(sub)})
    else:
        report.append(
            {"type": "verdict", "tone": "neutral", "text": f"Coût complet de {best['name']} sur {best['r']['N']} ans : {usd(best['r']['tco'])}."}
        )
        report.append({"type": "paragraph", "text": "Ajoutez une deuxième offre pour obtenir une comparaison."})

    report.append(
        {
            "type": "stacked-bars",
            "title": "Décomposition du coût complet par offre",
            "categories": [{"key": k, "label": label, "color": color} for k, label, color in CATS],
            "series": [
                {
                    "label": x["name"],
                    "sublabel": x["o"]["origine"],
                    "values": {k: x["r"]["c"][k] for k, _, _ in CATS},
                    "total": x["r"]["gross"],
                    "note": f"prix d'achat : {nf(div(x['r']['c']['acq'], x['r']['gross']) * 100)} %",
                    "highlight": x is best and len(act) > 1,
                }
                for x in act
            ],
        }
    )
    avg_share = 0.0
    for x in act:
        avg_share += div(x["r"]["c"]["acq"], x["r"]["gross"])
    avg_share = avg_share / len(act) * 100
    report.append(
        {
            "type": "paragraph",
            "text": (
                f"En moyenne, le prix d'achat ne représente que {nf(avg_share)} % du coût complet. Le reste (exploitation, arrêts, stock, "
                "risque) n'apparaît pas sur la facture mais pèse sur le résultat."
            ),
        }
    )

    report.append({"type": "heading", "text": "Indicateurs par offre"})
    kpis = []
    for x in act:
        kpis.append(
            {"label": f"{x['name']} : TCO évalué après bonification IVP ({nf(n(x['o']['ivp']))}/100)", "value": x["r"]["evalTco"], "unit": "USD"}
        )
        kpis.append({"label": f"{x['name']} : heures d'arrêt par an", "value": x["r"]["hoursDown"], "unit": "h"})
        kpis.append({"label": f"{x['name']} : valeur locale générée", "value": x["r"]["local"], "unit": "USD", "tone": "ok"})
    report.append({"type": "kpis", "items": kpis})

    report.append({"type": "heading", "text": "Décomposition détaillée (valeurs actualisées)"})
    rows = [[label, *[usd(x["r"]["c"][k]) for x in act]] for k, label, _ in CATS]
    rows.append(["Valeur résiduelle", *[f"− {usd(x['r']['residual'])}" for x in act]])
    rows.append(["TCO actualisé", *[usd(x["r"]["tco"]) for x in act]])
    rows.append(["TCO évalué après bonification IVP", *[usd(x["r"]["evalTco"]) for x in act]])
    rows.append(["Valeur locale générée en RDC", *[usd(x["r"]["local"]) for x in act]])
    report.append({"type": "table", "columns": ["Poste de coût", *[x["name"] for x in act]], "rows": rows})

    sensitivity = []
    if len(act) > 1:
        scen = [
            ("Hypothèses de base", {}),
            ("Coût de l'heure d'arrêt divisé par deux", {"arret": n(s["arret"]) * 0.5}),
            ("Coût de l'heure d'arrêt augmenté de 50 %", {"arret": n(s["arret"]) * 1.5}),
            ("Taux d'actualisation + 4 points", {"taux": n(s["taux"]) + 4}),
            ("Taux d'actualisation − 4 points", {"taux": jmax(0, n(s["taux"]) - 4)}),
            ("Durée d'analyse − 2 ans", {"horizon": jmax(1, n(s["horizon"]) - 2)}),
            ("Durée d'analyse + 2 ans", {"horizon": n(s["horizon"]) + 2}),
            ("Coût d'attente de l'équipement nul", {"attente": 0}),
            ("Inflation des coûts importés doublée", {"infl": n(s["infl"]) * 2}),
        ]
        report.append({"type": "heading", "text": "Analyse de sensibilité"})
        report.append(
            {
                "type": "paragraph",
                "text": (
                    "Le classement résiste-t-il quand on modifie les hypothèses les plus incertaines ? Chaque ligne recalcule le TCO de toutes "
                    "les offres avec une seule hypothèse modifiée."
                ),
            }
        )
        table = []
        inv = []
        for label, mod in scen:
            ss = dict(s, **mod)
            rr = sorted(({"x": x, "t": compute_offer(x["o"], ss)["tco"]} for x in act), key=lambda z: z["t"])
            same = rr[0]["x"]["i"] == best["i"]
            if not same:
                inv.append(label)
            lead = rr[1]["t"] - rr[0]["t"]
            sensitivity.append({"scenario": label, "bestIndex": rr[0]["x"]["i"], "lead": lead, "unchanged": same})
            table.append([label, rr[0]["x"]["name"], kusd_short(lead), "Oui" if same else "Non"])
        report.append(
            {
                "type": "table",
                "columns": ["Scénario", "Offre la moins coûteuse", "Avance sur la suivante", "Classement inchangé ?"],
                "rows": table,
            }
        )
        if inv:
            many = len(inv) > 1
            report.append(
                {
                    "type": "paragraph",
                    "tone": "ko",
                    "text": (
                        f"Résultat fragile : le classement s'inverse dans {len(inv)} scénario{'s' if many else ''} ({' ; '.join(inv)}). "
                        f"Documentez en priorité {'ces hypothèses' if many else 'cette hypothèse'} avant de décider."
                    ),
                }
            )
        else:
            report.append(
                {"type": "paragraph", "tone": "ok", "text": f"Résultat robuste : le classement est inchangé dans les {len(scen)} scénarios."}
            )

    # Risque de change d'un fournisseur local paye en CDF a prix fixe, sur ses paiements annuels de maintenance et de pieces.
    cdf_losses = []
    if finances["pay"] == "CDF_fixe":
        for x in act:
            if x["o"]["origine"] != LOCAL:
                continue
            rev = n(x["o"]["maint"]) + n(x["o"]["pieces"])
            big_n = x["r"]["N"]
            loss = cdf_loss(rev, big_n, finances)
            if loss > 0:
                advice = cdf_advice(loss, pv(rev, big_n, finances), finances)[0]
                report.append(
                    {
                        "type": "paragraph",
                        "tone": "ko",
                        "text": f"{x['name']} : {advice['text']} Le calcul porte sur les paiements annuels de maintenance et de pièces.",
                    }
                )
                cdf_losses.append({"index": x["i"], "loss": loss})

    report.append({"type": "heading", "text": "Coût cumulé année après année"})
    report.append(
        {
            "type": "paragraph",
            "text": (
                "Le point de croisement des courbes indique l'année à partir de laquelle une offre plus chère à l'achat devient plus économique."
            ),
        }
    )
    report.append(
        {
            "type": "line-chart",
            "xLabel": "Années (0 = achat)",
            "yLabel": "Coût cumulé actualisé (USD)",
            "lines": [
                {"label": x["name"], "points": [[t, v] for t, v in enumerate(x["r"]["cum"])], "style": "solid", "color": OFFER_COLORS[x["i"]]}
                for x in act
            ],
            "markers": [],
            "bands": [],
        }
    )
    report.append({"type": "heading", "text": "Méthode de calcul"})
    report.append({"type": "list", "items": METHOD})
    report.append({"type": "note", "text": DISCLAIMER})

    csv_rows = []
    for x in act:
        r, nm = x["r"], x["name"]
        csv_rows += [
            [f"{nm} : TCO actualisé", r["tco"], "USD"],
            [f"{nm} : TCO évalué IVP", r["evalTco"], "USD"],
            [f"{nm} : valeur dépensée en RDC", r["local"], "USD"],
            [f"{nm} : heures d'arrêt par an", r["hoursDown"], "h"],
        ]
    results = {
        "horizon": best["r"]["N"],
        "bestIndex": best["i"],
        "bestEvalIndex": best_e["i"],
        "cheapestIndex": cheapest["i"],
        "averagePurchaseShare": avg_share,
        "maxGross": mx,
        "offers": [
            {
                "index": x["i"],
                "name": x["name"],
                "tco": x["r"]["tco"],
                "evalTco": x["r"]["evalTco"],
                "gross": x["r"]["gross"],
                "residual": x["r"]["residual"],
                "local": x["r"]["local"],
                "hoursDown": x["r"]["hoursDown"],
                "categories": x["r"]["c"],
                "cumulative": x["r"]["cum"],
            }
            for x in act
        ],
        "sensitivity": sensitivity,
        "sensitivityRobust": all(x["unchanged"] for x in sensitivity) if sensitivity else None,
        "localCdfLosses": cdf_losses,
    }
    return {"results": results, "rows": csv_rows, "report": report}


__all__ = ["form_schema", "blank", "example", "compute", "nf1", "fmt"]
