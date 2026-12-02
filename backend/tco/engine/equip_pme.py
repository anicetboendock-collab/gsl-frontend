"""
Onglet « Equipement » de l'argumentaire MPME (prototype `argumentaire_tco_pme_gcl.html`,
fonctions `compute()` et `render()` du script principal) : votre offre face a
l'offre importee, sur le cout complet de possession actualise.
"""

from tco.engine import schema as sc
from tco.engine.finance import MAX_YEARS, cdf_loss
from tco.engine.jsnum import div, jmax, jround, kusd_fixed, n, nf, nf1, pw, usd

COLUMNS = ["Votre offre", "Offre importée"]
COLUMN_SUBLABELS = ["Fournisseur établi en RDC", "Livraison depuis l'étranger"]
COLUMN_COLORS = ["malachite", "copper"]

GROUPS = [
    (
        "Coûts initiaux",
        [
            sc.money("prix", "Prix d'achat", step=1000, min=0),
            sc.money(
                "init",
                "Importation, transport et mise en service",
                hint="fret, droits non récupérables, dédouanement, installation, formation",
                step=500,
                min=0,
            ),
        ],
    ),
    (
        "Coûts annuels",
        [
            sc.money("maint", "Maintenance et main-d'œuvre", unit="USD/an", step=500, min=0),
            sc.money("pieces", "Pièces de rechange", unit="USD/an", step=500, min=0),
            sc.money("autres", "Énergie et autres coûts annuels", unit="USD/an", step=500, min=0),
        ],
    ),
    (
        "Service après-vente",
        [
            sc.field("pannes", "Pannes attendues par an", unit="nb", step=0.5, min=0),
            sc.field("sav", "Délai d'intervention du technicien", hint="de l'appel à l'arrivée sur site", unit="h", step=1, min=0),
            sc.field("rep", "Durée moyenne de réparation", unit="h", step=1, min=0),
            sc.field("appro", "Délai de livraison des pièces", unit="jours", step=1, min=0),
        ],
    ),
    (
        "Délais, paiement et risques",
        [
            sc.field("delai", "Délai de livraison et de mise en service", hint="de la commande au démarrage", unit="sem.", step=1, min=0),
            sc.field("acompte", "Acompte exigé à la commande", hint="en % du prix d'achat", unit="%", step=5, min=0),
            sc.field("pertes", "Pertes, avaries et attentes aux frontières", hint="en % du prix d'achat", unit="%", step=0.5, min=0),
            sc.field("change", "Risque de change", hint="marge en % du prix ; 0 si prix en USD ou en CDF fixe", unit="%", step=0.5, min=0),
            sc.field(
                "dprob",
                "Probabilité de défaillance du fournisseur",
                hint="sur la durée : à renseigner aussi pour votre offre, l'acheteur le fera",
                unit="%",
                step=1,
                min=0,
            ),
            sc.money(
                "dmont", "Coût en cas de défaillance", hint="remplacement du fournisseur, requalification, production perdue", step=1000, min=0
            ),
        ],
    ),
]
OFFER_FIELDS = [f for _, fields in GROUPS for f in fields]
KEYS = [f["key"] for f in OFFER_FIELDS]

CATS = [
    ("acq", "Prix d'achat", "navy"),
    ("init", "Importation & mise en service", "navy-2"),
    ("exp", "Maintenance, pièces & énergie", "copper-2"),
    ("arr", "Arrêts de production", "alert"),
    ("stk", "Stock de pièces immobilisé", "copper-3"),
    ("del", "Délais, acompte, pertes, change et défaillance", "violet"),
]

EXAMPLE = {
    "settings": {
        "pme": "Atelier Kolwezi SARL (exemple fictif)",
        "arsp": "ARSP/KAT/2026/0000",
        "client": "Société minière X",
        "ref": "",
        "objet": "Fourniture et maintenance d'une pompe de process 250 kW",
        "ivp": 92,
        "local": 65,
        "horizon": 7,
        "arret": 800,
        "coef": 20,
        "attente": 6000,
    },
    "offers": [
        {
            "prix": 182000,
            "init": 14000,
            "maint": 14000,
            "pieces": 12000,
            "autres": 95000,
            "pannes": 3,
            "sav": 6,
            "rep": 10,
            "appro": 7,
            "delai": 6,
            "acompte": 20,
            "pertes": 0,
            "change": 0,
            "dprob": 8,
            "dmont": 60000,
        },
        {
            "prix": 148000,
            "init": 48000,
            "maint": 21000,
            "pieces": 16000,
            "autres": 92000,
            "pannes": 3,
            "sav": 96,
            "rep": 12,
            "appro": 90,
            "delai": 26,
            "acompte": 40,
            "pertes": 2,
            "change": 4,
            "dprob": 3,
            "dmont": 80000,
        },
    ],
}


def form_schema(params: dict) -> dict:
    return {
        "title": "Argumentaire TCO : équipement",
        "intro": (
            "Montrez à l'acheteur, chiffres à l'appui, que votre offre lui coûte moins cher sur la durée qu'une offre importée, même si "
            "votre prix d'achat est plus élevé. Le document produit se joint à votre soumission."
        ),
        "sections": [
            sc.fields_section(
                "entreprise",
                "Votre entreprise et le marché visé",
                [
                    sc.text("pme", "Raison sociale de la MPME", placeholder="Ex. : Atelier Kolwezi SARL"),
                    sc.text("arsp", "N° d'enregistrement ARSP", placeholder="Ex. : ARSP/KAT/2026/…"),
                    sc.text("client", "Client visé", placeholder="Nom du donneur d'ordres"),
                    sc.text("ref", "Référence de l'appel d'offres", placeholder="Facultatif"),
                    sc.text("objet", "Objet du marché", placeholder="Ex. : fourniture et maintenance de pompes de process"),
                    sc.field("ivp", "Score IVP-MPME de votre entreprise", hint="sur 100", unit="/100", step=1, min=0, max=100),
                    sc.field("local", "Part de vos dépenses réalisées en RDC", hint="%", unit="%", step=5, min=0, max=100),
                ],
                lead="Ces informations apparaissent en tête de l'argumentaire.",
            ),
            sc.fields_section(
                "hypotheses",
                "Hypothèses de calcul",
                [
                    sc.field("horizon", "Durée d'analyse", hint="années", unit="ans", step=1, min=1, max=30),
                    sc.money("arret", "Coût d'une heure d'arrêt chez le client", hint="USD", step=50, min=0),
                    sc.money("attente", "Coût d'une semaine d'attente de l'équipement chez le client", hint="USD", step=500, min=0),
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
                    "Le coût d'une heure d'arrêt est propre au client : utilisez une valeur qu'il vous a communiquée ou une estimation "
                    "prudente, et dites-le-lui. Actualisation et inflation : paramètres financiers communs."
                ),
            ),
            sc.matrix_section(
                "offres",
                "Votre offre face à l'offre importée",
                "offers",
                COLUMNS,
                [{"title": title, "fields": fields} for title, fields in GROUPS],
                lead=(
                    "Pour l'offre importée, utilisez des valeurs de marché vérifiables : prix catalogue, délais habituels de livraison, "
                    "conditions de garantie publiées. L'acheteur pourra les contrôler."
                ),
            ),
        ],
    }


def blank(params: dict) -> dict:
    return {
        "settings": {
            "pme": "",
            "arsp": "",
            "client": "",
            "ref": "",
            "objet": "",
            "ivp": 0,
            "local": 0,
            "horizon": 5,
            "arret": 0,
            "attente": 0,
            "coef": params["ivp_bonus_coefficient"],
        },
        "offers": [{k: 0 for k in KEYS} for _ in COLUMNS],
    }


def example(params: dict) -> dict:
    return EXAMPLE


def compute_offer(o: dict, s: dict, local: bool = False) -> dict:
    """`compute(o, s, loc)` : l'offre de la MPME (`local`) est indexee sur l'inflation des couts locaux `infl_local`."""
    big_n = min(int(jmax(1, jround(n(s["horizon"])))), MAX_YEARS)
    r = n(s["taux"]) / 100
    g = n(s["infl_local"]) / 100 if local else n(s["infl"]) / 100
    p = n(o["prix"])
    c = {
        "acq": p,
        "init": n(o["init"]),
        "exp": 0.0,
        "arr": 0.0,
        "stk": 0.0,
        "del": n(o["delai"]) * n(s["attente"])
        + p * n(o["acompte"]) / 100 * r * n(o["delai"]) / 52
        + p * n(o["pertes"]) / 100
        + p * n(o["change"]) / 100
        + n(o["dprob"]) / 100 * n(o["dmont"]),
    }
    hours = n(o["pannes"]) * (n(o["sav"]) + n(o["rep"]))
    y = {
        "exp": n(o["maint"]) + n(o["pieces"]) + n(o["autres"]),
        "arr": hours * n(s["arret"]),
        "stk": n(o["pieces"]) * n(o["appro"]) / 365 * r,
    }
    for t in range(1, big_n + 1):
        f = div(pw(1 + g, t - 1), pw(1 + r, t))
        for k, v in y.items():
            c[k] += v * f
    tco = 0.0
    for v in c.values():
        tco += v
    return {"c": c, "tco": tco, "hours": hours, "N": big_n}


def compute(hyp: dict, finances: dict, params: dict) -> dict:
    s = dict(hyp["settings"], taux=finances["r"], infl=finances["g"], infl_local=finances.get("gl", finances["g"]))
    me_o, im_o = hyp["offers"]
    if n(me_o["prix"]) <= 0 or n(im_o["prix"]) <= 0:
        return {
            "results": {},
            "rows": [],
            "report": [
                {
                    "type": "note",
                    "text": (
                        "Saisissez au moins le prix d'achat de votre offre et celui de l'offre importée pour générer l'argumentaire, ou chargez "
                        "l'exemple pour voir le résultat."
                    ),
                }
            ],
        }
    me, im = compute_offer(me_o, s, True), compute_offer(im_o, s)
    gap = im["tco"] - me["tco"]
    win = gap > 0
    pd = div(n(me_o["prix"]) - n(im_o["prix"]), n(im_o["prix"])) * 100
    eval_me = me["tco"] * (1 - n(s["ivp"]) / 100 * n(s["coef"]) / 100)
    report: list[dict] = []

    head = [
        x
        for x in (
            s["pme"] or "Votre entreprise",
            f"N° ARSP : {s['arsp']}" if s["arsp"] else "",
            "Argumentaire de coût complet de possession",
            f"À l'attention de {s['client']}" if s["client"] else "",
            f"Réf. : {s['ref']}" if s["ref"] else "",
            f"Objet : {s['objet']}" if s["objet"] else "",
        )
        if x
    ]
    report.append({"type": "heading", "text": head[0]})
    report.append({"type": "paragraph", "text": " · ".join(head[1:])})
    if not win:
        report.append(
            {
                "type": "note",
                "text": (
                    "Note interne : avec ces hypothèses, votre offre n'est pas la plus économique en coût complet. Avant de soumettre, regardez "
                    "les postes ci-dessous où l'écart joue contre vous : délai d'intervention, coût de maintenance ou prix d'achat."
                ),
            }
        )
    scen = [
        ("coût de l'heure d'arrêt divisé par deux", {"arret": n(s["arret"]) * 0.5}),
        ("coût de l'heure d'arrêt + 50 %", {"arret": n(s["arret"]) * 1.5}),
        ("taux d'actualisation + 4 points", {"taux": n(s["taux"]) + 4}),
        ("taux d'actualisation − 4 points", {"taux": jmax(0, n(s["taux"]) - 4)}),
        ("durée − 2 ans", {"horizon": jmax(1, n(s["horizon"]) - 2)}),
        ("durée + 2 ans", {"horizon": n(s["horizon"]) + 2}),
        ("coût d'attente nul", {"attente": 0}),
        ("inflation des coûts importés doublée", {"infl": n(s["infl"]) * 2}),
    ]
    inv = []
    for label, mod in scen:
        ss = dict(s, **mod)
        if (compute_offer(im_o, ss)["tco"] > compute_offer(me_o, ss, True)["tco"]) != win:
            inv.append(label)
    internal = (
        f"résultat fragile : la conclusion s'inverse si {' ; '.join(inv)}. Préparez les justificatifs de ces hypothèses avant de soumettre."
        if inv
        else f"résultat robuste : la conclusion reste la même dans les {len(scen)} scénarios de sensibilité testés."
    )
    loss = cdf_loss(n(me_o["maint"]) + n(me_o["pieces"]), me["N"], finances) if finances["pay"] == "CDF_fixe" else 0.0
    if loss > 0:
        internal += (
            f" Payé en CDF à prix fixe, vous perdriez environ {kusd_fixed(loss)} en valeur actualisée sur la maintenance et les pièces : "
            "prévoyez une clause d'indexation."
        )
    report.append({"type": "note", "text": f"Note interne : {internal}"})
    if win:
        if pd > 0.5:
            price_txt = f"alors que notre prix d'achat est supérieur de {nf(pd)} %"
        elif pd < -0.5:
            price_txt = f"avec en plus un prix d'achat inférieur de {nf(-pd)} %"
        else:
            price_txt = "à prix d'achat équivalent"
        report.append({"type": "verdict", "tone": "ok", "text": f"Sur {me['N']} ans, notre offre vous fait économiser {kusd_fixed(gap)}."})
        report.append(
            {
                "type": "paragraph",
                "text": (f"Son coût complet de possession est de {usd(me['tco'])}, contre {usd(im['tco'])} pour l'offre importée, {price_txt}."),
            }
        )
    else:
        report.append(
            {"type": "verdict", "tone": "ko", "text": f"Sur {me['N']} ans, notre offre coûte {kusd_fixed(-gap)} de plus en coût complet."}
        )
        report.append(
            {
                "type": "paragraph",
                "text": (f"Coût complet de possession : {usd(me['tco'])} pour notre offre, {usd(im['tco'])} pour l'offre importée."),
            }
        )

    report.append(
        {
            "type": "stacked-bars",
            "title": "Décomposition du coût complet",
            "categories": [{"key": k, "label": label, "color": color} for k, label, color in CATS],
            "series": [
                {
                    "label": COLUMNS[i],
                    "sublabel": COLUMN_SUBLABELS[i],
                    "values": {k: r["c"][k] for k, _, _ in CATS},
                    "total": r["tco"],
                    "note": f"dont prix d'achat {nf(div(r['c']['acq'], r['tco']) * 100)} %",
                }
                for i, r in enumerate((me, im))
            ],
        }
    )

    items = []
    dh = im["hours"] - me["hours"]
    darr = im["c"]["arr"] - me["c"]["arr"]
    if abs(darr) >= 1:
        items.append(
            (
                darr,
                (
                    f"d'arrêts de production évités : notre technicien intervient en {nf(n(me_o['sav']))} h au lieu de {nf(n(im_o['sav']))} h, "
                    f"soit {nf1(dh)} heures d'arrêt en moins chaque année."
                )
                if dh > 0
                else f"de coût d'arrêts de production supplémentaire : {nf1(-dh)} heures d'arrêt de plus par an que l'offre importée.",
            )
        )
    dinit = im["c"]["init"] - me["c"]["init"]
    if abs(dinit) >= 1:
        items.append(
            (
                dinit,
                "de frais d'importation, de transport et de mise en service en moins : l'équipement est déjà en RDC."
                if dinit > 0
                else "de frais de mise en service supplémentaires.",
            )
        )
    dexp = im["c"]["exp"] - me["c"]["exp"]
    if abs(dexp) >= 1:
        items.append(
            (
                dexp,
                "de maintenance, pièces et énergie en moins sur la période."
                if dexp > 0
                else "de maintenance, pièces et énergie en plus sur la période.",
            )
        )
    dstk = im["c"]["stk"] - me["c"]["stk"]
    if abs(dstk) >= 1:
        items.append(
            (
                dstk,
                (
                    f"de trésorerie libérée : nos pièces sont livrées en {nf(n(me_o['appro']))} jours au lieu de {nf(n(im_o['appro']))}, ce qui "
                    "réduit le stock de sécurité à financer."
                )
                if dstk > 0
                else "de stock de pièces supplémentaire à financer.",
            )
        )
    ddel = im["c"]["del"] - me["c"]["del"]
    if abs(ddel) >= 1:
        items.append(
            (
                ddel,
                (
                    f"de délais, d’acompte, de pertes en transit et de risque de change évités : notre équipement est opérationnel en "
                    f"{nf(n(me_o['delai']))} semaines au lieu de {nf(n(im_o['delai']))}, sans acompte élevé ni exposition au change."
                )
                if ddel > 0
                else "de coûts liés aux délais, à l’acompte, aux pertes ou au change en plus.",
            )
        )
    dacq = im["c"]["acq"] - me["c"]["acq"]
    if abs(dacq) >= 1:
        items.append((dacq, "d'économie dès l'achat." if dacq > 0 else "de prix d'achat supplémentaire, compensé par les postes ci-dessus."))
    items.sort(key=lambda it: -it[0])
    reasons = [f"{'− ' if v < 0 else '+ '}{kusd_fixed(abs(v))} {t}" for v, t in items]
    if n(s["ivp"]) > 0:
        reasons.append(
            f"IVP {nf(n(s['ivp']))}/100 : avec la bonification IVP (coefficient {nf(n(s['coef']))} %), notre coût complet évalué pour la "
            f"comparaison des offres est de {usd(eval_me)}. Le montant contractuel reste notre prix réel."
        )
    if n(s["local"]) > 0:
        reasons.append(
            f"{kusd_fixed(me['tco'] * n(s['local']) / 100)} dépensés en RDC sur la période ({nf(n(s['local']))} % de nos coûts) : emplois, "
            "sous-traitants et fiscalité congolaise, au service de vos engagements de contenu local."
        )
    report.append({"type": "heading", "text": "D'où vient la différence"})
    report.append({"type": "list", "items": reasons})

    report.append({"type": "heading", "text": "Hypothèses retenues"})
    report.append(
        {
            "type": "table",
            "columns": ["Paramètre", "Notre offre", "Offre importée"],
            "rows": [[f["label"], f"{nf(n(me_o[f['key']]))} {f['unit']}", f"{nf(n(im_o[f['key']]))} {f['unit']}"] for f in OFFER_FIELDS],
        }
    )
    report.append(
        {
            "type": "note",
            "text": (
                f"Calcul sur {me['N']} ans, taux d'actualisation {nf1(n(s['taux']))} %, inflation {nf1(n(s['infl']))} % par an, coût d'une "
                f"heure d'arrêt {usd(n(s['arret']))}. Coût des arrêts = pannes par an × (délai d'intervention + durée de réparation) × coût "
                "horaire d'arrêt. Stock immobilisé = pièces annuelles × délai de livraison ÷ 365 × taux d'actualisation. Les valeurs de l'offre "
                "importée sont des estimations de marché établies par le soumissionnaire ; l'acheteur est invité à les vérifier et à les "
                "remplacer par ses propres données. Méthodologie TCO du Programme Génération Contenu Local (outil privé, ne valant ni "
                "attestation de conformité ni avis juridique ou financier)."
            ),
        }
    )

    rows = [
        ["Votre offre : TCO actualisé", me["tco"], "USD"],
        ["Offre importée : TCO actualisé", im["tco"], "USD"],
        ["Économie pour le client", im["tco"] - me["tco"], "USD"],
        ["Votre offre : TCO évalué IVP", me["tco"] * (1 - n(s["ivp"]) / 100 * n(s["coef"]) / 100), "USD"],
    ]
    results = {
        "horizon": me["N"],
        "win": win,
        "gap": gap,
        "priceDifferencePct": pd,
        "evalTco": eval_me,
        "localValue": me["tco"] * n(s["local"]) / 100,
        "offers": [{"name": COLUMNS[i], "tco": r["tco"], "hours": r["hours"], "categories": r["c"]} for i, r in enumerate((me, im))],
        "reasons": [{"value": v, "text": t} for v, t in items],
        "sensitivityInversions": inv,
        "cdfLoss": loss,
    }
    return {"results": results, "rows": rows, "report": report}
