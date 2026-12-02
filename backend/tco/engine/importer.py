"""
Onglet « MPME importatrice » du prototype MPME (script `GCLImport`) : importer mieux
que le client, puis localiser.

TCO_direct = P_FOB x (1 + somme f_i client) ;
C_PME = P_FOB,PME x (1 + somme f_i PME) x (1 + frais de structure) x (1 + taux x duree a financer / 365) ;
P_max = TCO_direct / (1 + surcouts residuels) ; prix propose = (C_PME + P_max) / 2.
IVP operationnel de chaque etape de localisation = (S + F + R + E) / CF.
"""

import copy

from tco.engine import schema as sc
from tco.engine.finance import cdf_advice, cdf_loss, fin_note, pv
from tco.engine.jsnum import div, jmax, jmin, kusd, n, nf, nf1, nf2, usd
from tco.engine.params import midpoint

WHY = {
    "f1": "fret groupé pour plusieurs clients",
    "f3": "camions complets, transitaire négocié",
    "f4": "votre stock en RDC remplace le sien",
    "f5": "stock mutualisé entre clients",
    "f6": "stock disponible sur place",
    "f7": "maîtrise du passage aux frontières",
    "f8": "contrôle avant expédition organisé",
    "f9": "conditions négociées avec le fabricant",
    "f10": "couverture sur un volume plus large",
}
STAGES = [("t", "Import et revente"), ("a", "Conditionnement, assemblage ou finition"), ("b", "Fabrication locale")]
STAGE_TITLES = ["Aujourd'hui", "Étape 2", "Étape 3"]
STAGE_ORDINALS = ["", "étape 2", "étape 3"]
COST_COLUMNS = ["Client seul", "Vous"]

EXAMPLE = {
    "settings": {
        "nom": "Revêtements de broyeur en acier au manganèse (exemple fictif)",
        "unite": "tonne",
        "client": "Société minière X (exemple)",
        "fob": 3200,
        "vol": 120,
        "fobp": 3300,
        "struct": 5,
        "res": 1,
        "prix": 0,
        "rot": 90,
        "taux": 18,
        "u": 25,
        "ans": 3,
    },
    "costs": [
        {"f1": 12.5, "f2": 17.5, "f3": 10, "f4": 6, "f5": 5, "f6": 4, "f7": 3, "f8": 2, "f9": 3, "f10": 1, "u1": 350, "u3": 250},
        {"f1": 9, "f2": 17.5, "f3": 7, "f4": 2, "f5": 2, "f6": 1, "f7": 1, "f8": 1, "f9": 1, "f10": 0.5, "u1": 170, "u3": 140},
    ],
    "stages": [
        {"act": "Import et revente", "an": 0, "part": 15, "emp": 4, "sal": 700, "f": 10, "r": 0, "e": 3},
        {"act": "Usinage de finition et rechargement par soudure", "an": 2, "part": 35, "emp": 10, "sal": 750, "f": 12, "r": 1, "e": 10},
        {"act": "Fonderie locale sous licence", "an": 3, "part": 70, "emp": 28, "sal": 800, "f": 14, "r": 3, "e": 30},
    ],
}


def _cost_fields(params: dict) -> list:
    out = []
    for f in params["factors"]:
        why = f" ; vous : {WHY[f['key']]}" if f["key"] in WHY else ""
        hint = f"repère Livre Blanc ou GCL : {nf(f['lo'])} à {nf(f['hi'])} %{why}"
        out.append(sc.range_field(f, hint=hint))
    return out


def form_schema(params: dict) -> dict:
    thr = nf2(params["ivp_threshold"])
    unc = nf(params["default_uncertainty"])
    return {
        "title": "MPME importatrice : importer mieux que le client",
        "intro": (
            "Votre entreprise n'a pas encore les moyens de produire localement et doit importer ce qu'elle livre. Votre argument n'est pas "
            "« je produis ici », mais « j'importe à votre place, et je vous coûte moins cher que si vous importiez vous-même ». Cet onglet "
            "vérifie si c'est vrai, calcule votre marge possible et trace votre chemin vers la production locale."
        ),
        "warning": (
            "Transparence obligatoire. Déclarez l'origine importée des biens livrés. Une entreprise qui se présente comme productrice alors "
            "qu'elle revend de l'importé, ou qui sert de prête-nom à un fournisseur étranger, s'expose aux sanctions de la législation sur "
            "la sous-traitance et au contrôle de l'ARSP. Selon une analyse publiée par Deloitte (2020), l'ARSP tend à considérer tout "
            "fournisseur de biens comme un sous-traitant : la revente entre donc probablement dans le champ de la loi, avec ses obligations. "
            "Demandez une confirmation écrite à l'ARSP. L'importation est une étape, pas une fin : la trajectoire de localisation en est la "
            "preuve."
        ),
        "sections": [
            sc.fields_section(
                "produit",
                "Le produit et le client",
                [
                    sc.text("nom", "Produit livré", placeholder="Ex. : revêtements de broyeur en acier au manganèse"),
                    sc.text("unite", "Unité", placeholder="tonne, pièce, litre…"),
                    sc.text("client", "Client / donneur d'ordres", placeholder="Nom de l'entreprise"),
                    sc.money("fob", "Prix FOB chez le fabricant étranger", hint="USD par unité", unit="USD/unité", step=10, min=0),
                    sc.field("vol", "Besoin annuel du client", hint="unités par an", unit="unités/an", step=1, min=0),
                    sc.money(
                        "fobp",
                        "Votre prix FOB chez le même fabricant",
                        hint="USD par unité ; souvent plus élevé, car le client obtient des remises de volume. 0 = même prix",
                        unit="USD/unité",
                        step=10,
                        min=0,
                    ),
                ],
            ),
            sc.matrix_section(
                "surcouts",
                "Les surcoûts d'importation : le client seul, ou vous",
                "costs",
                COST_COLUMNS,
                [
                    {"title": "Surcoût (% du FOB)", "fields": _cost_fields(params)},
                    {
                        "title": "Fret en dollars par unité",
                        "fields": [
                            sc.money(
                                "u1",
                                "Fret international en dollars",
                                hint="en USD par unité ; remplace la ligne en % si renseigné",
                                unit="USD/unité",
                                step=5,
                                min=0,
                            ),
                            sc.money(
                                "u3",
                                "Fret corridor en dollars",
                                hint="en USD par unité ; remplace la ligne en % si renseigné",
                                unit="USD/unité",
                                step=5,
                                min=0,
                            ),
                        ],
                    },
                ],
                lead=(
                    "En % du prix FOB, sauf les deux dernières lignes : pour un produit lourd, saisissez le fret en dollars par unité, il "
                    "remplace "
                    "alors la ligne en %. Si le client importe lui-même, il supporte tous ces surcoûts. Vous pouvez en réduire plusieurs : fret "
                    "groupé pour plusieurs clients, stock tenu en RDC, maîtrise du dédouanement, paiement local. Les droits et taxes restent en "
                    "général identiques."
                ),
            ),
            sc.fields_section(
                "offre",
                "Votre offre",
                [
                    sc.field(
                        "struct",
                        "Vos frais de structure et de distribution",
                        hint="% de votre coût d'achat rendu : entrepôt, personnel, assurance (le financement se saisit à part)",
                        unit="%",
                        step=0.5,
                        min=0,
                        max=100,
                    ),
                    sc.field(
                        "res",
                        "Surcoûts restant au client s'il achète chez vous",
                        hint="% de votre prix : réception, contrôle, petit stock de sécurité, risque de retard ou de défaillance de votre part",
                        unit="%",
                        step=0.5,
                        min=0,
                        max=50,
                    ),
                    sc.money(
                        "prix",
                        "Votre prix de vente rendu site",
                        hint="USD par unité, laissez 0 pour obtenir une proposition",
                        unit="USD/unité",
                        step=10,
                        min=0,
                    ),
                    sc.field(
                        "rot",
                        "Durée à financer",
                        hint="jours entre votre paiement au fabricant et le paiement du client",
                        unit="jours",
                        step=5,
                        min=0,
                    ),
                    sc.field(
                        "taux",
                        "Taux de votre crédit bancaire",
                        hint="% par an ; souvent plus de 15 % en RDC",
                        unit="%",
                        step=0.5,
                        min=0,
                        max=100,
                    ),
                    sc.field("u", "Incertitude sur les surcoûts", hint=f"± % ; {unc} % par défaut", unit="%", step=5, min=0, max=100),
                    sc.field(
                        "ans",
                        "Durée du contrat",
                        hint="années ; actualisation et devise selon les paramètres financiers communs",
                        unit="ans",
                        step=1,
                        min=0,
                        max=20,
                    ),
                ],
            ),
            sc.matrix_section(
                "trajectoire",
                "Trajectoire de localisation",
                "stages",
                STAGE_TITLES,
                [
                    {
                        "title": "Étape",
                        "fields": [
                            sc.text("act", "Activité réalisée en RDC"),
                            sc.field("an", "Échéance", hint="année de mise en œuvre", unit="an", step=1, min=0),
                            sc.field("part", "Part de la valeur produite en RDC", unit="%", step=5, min=0, max=100),
                            sc.field("emp", "Emplois locaux", unit="pers.", step=1, min=0),
                            sc.money("sal", "Salaire mensuel brut moyen", step=10, min=0),
                            sc.field(
                                "f", "F : fiscalité et cotisations", hint="% du CA : DGI, DGDA, DGRAD, CNSS", unit="%", step=0.5, min=0, max=100
                            ),
                            sc.field("r", "R : R&D et formation", unit="%", step=0.5, min=0, max=100),
                            sc.field("e", "E : achats auprès de MPME locales", hint="% du CA", unit="%", step=0.5, min=0, max=100),
                        ],
                    }
                ],
                lead=(
                    "Ce que vous ferez localement, étape par étape. L'outil calcule l'IVP opérationnel (S + F + R + E) / CF et la valeur locale "
                    f"à chaque étape, sur la base de votre chiffre d'affaires annuel avec ce client. Repère du Programme : {thr}."
                ),
            ),
        ],
        "presets": [
            {
                "id": "mid",
                "label": "Client : milieu des fourchettes du Livre Blanc",
                "path": "costs[0]",
                "values": {f["key"]: midpoint(f) for f in params["factors"]},
            }
        ],
    }


def blank(params: dict) -> dict:
    cost = {f["key"]: 0 for f in params["factors"]}
    cost.update({"u1": 0, "u3": 0})
    return {
        "settings": {
            "nom": "",
            "unite": "",
            "client": "",
            "fob": 0,
            "vol": 0,
            "fobp": 0,
            "struct": 0,
            "res": 0,
            "prix": 0,
            "rot": 0,
            "taux": 0,
            "u": params["default_uncertainty"],
            "ans": 3,
        },
        "costs": [dict(cost), dict(cost)],
        "stages": [{"act": act, "an": [0, 2, 3][i], "part": 0, "emp": 0, "sal": 0, "f": 0, "r": 0, "e": 0} for i, (_, act) in enumerate(STAGES)],
    }


def example(params: dict) -> dict:
    ex = copy.deepcopy(EXAMPLE)
    ex["settings"]["u"] = params["default_uncertainty"]
    return ex


def compute(hyp: dict, finances: dict, params: dict) -> dict:
    st = hyp["settings"]
    costs = {"c": hyp["costs"][0], "p": hyp["costs"][1]}
    factors = params["factors"]
    thr = float(params["ivp_threshold"])
    u = " / " + (st["unite"] or "unité")
    fob, vol = n(st["fob"]), n(st["vol"])
    if fob <= 0:
        return {
            "results": {},
            "rows": [],
            "report": [
                {
                    "type": "note",
                    "text": ("Saisissez le prix FOB chez le fabricant étranger et les surcoûts d'importation, ou chargez l'exemple."),
                }
            ],
        }
    fobp = n(st["fobp"]) if n(st["fobp"]) > 0 else fob
    res = n(st["res"]) / 100
    uu = jmin(n(st["u"]), 100) / 100
    fin = n(st["taux"]) / 100 * n(st["rot"]) / 365

    def val(g, key, base):
        uk = "u1" if key == "f1" else ("u3" if key == "f3" else None)
        return n(costs[g][uk]) if uk and n(costs[g][uk]) > 0 else base * n(costs[g][key]) / 100

    def side(g, base, k):
        total = 0.0
        for f in factors:
            total += val(g, f["key"], base)
        return base + total * k

    direct = side("c", fob, 1)
    sc_ = direct / fob - 1
    landed = side("p", fobp, 1)
    sp = landed / fobp - 1

    def cost_k(k):
        return side("p", fobp, k) * (1 + n(st["struct"]) / 100 * k) * (1 + fin * k)

    cost = cost_k(1)
    pmax = div(direct, 1 + res)
    robust = cost_k(1 + uu) <= div(side("c", fob, 1 - uu), 1 + res * (1 + uu))
    prop = (cost + pmax) / 2 if cost < pmax else None
    prix = n(st["prix"]) if n(st["prix"]) > 0 else (prop or pmax)
    tco_c = prix * (1 + res)
    gain_c = direct - tco_c
    marge = prix - cost
    report: list[dict] = [{"type": "paragraph", "text": (st["nom"] or "Produit") + (f" : {st['client']}" if st["client"] else "")}]
    if cost >= pmax:
        status = "cannot-beat"
        report.append(
            {
                "type": "verdict",
                "tone": "ko",
                "text": (
                    f"Vous ne pouvez pas battre l'import direct : votre coût de revient ({usd(cost)}{u}) dépasse votre prix plafond "
                    f"({usd(pmax)}{u})."
                ),
            }
        )
        report.append(
            {
                "type": "paragraph",
                "text": (
                    f"Il faut réduire vos surcoûts d'environ {usd(cost - pmax)}{u} : grouper davantage de clients sur un même conteneur, "
                    "négocier le "
                    "transitaire, réduire vos frais de structure. Sinon, ce produit n'est pas une bonne cible pour une revente : passez "
                    "directement à "
                    "une étape de transformation locale, ou choisissez un autre produit."
                ),
            }
        )
    elif prix > pmax:
        status = "price-too-high"
        report.append(
            {"type": "verdict", "tone": "ko", "text": "Votre prix est trop élevé : le client paierait moins cher en important lui-même."}
        )
        report.append(
            {
                "type": "paragraph",
                "text": (
                    f"Ramenez votre prix sous {usd(pmax)}{u}. Un prix de {usd(prop or 0)}{u} partage l'économie à parts égales entre le "
                    "client et vous."
                ),
            }
        )
    elif prix < cost:
        status = "below-cost"
        report.append(
            {"type": "verdict", "tone": "ko", "text": f"Votre prix est inférieur à votre coût de revient : vous perdriez {usd(cost - prix)}{u}."}
        )
    else:
        status = "winning"
        report.append(
            {
                "type": "verdict",
                "tone": "ok",
                "text": (
                    f"Offre gagnante : le client économise {usd(gain_c)}{u} par rapport à l'import direct, et vous gagnez {usd(marge)}{u}."
                ),
            }
        )
        if robust:
            report.append(
                {
                    "type": "paragraph",
                    "tone": "ok",
                    "text": (
                        f"Résultat robuste : votre offre reste gagnante même si vos surcoûts sont sous-estimés de {nf(uu * 100)} % et ceux "
                        "du client "
                        "surestimés d'autant."
                    ),
                }
            )
        else:
            report.append(
                {
                    "type": "paragraph",
                    "tone": "ko",
                    "text": (
                        f"Résultat fragile : avec une incertitude de ± {nf(uu * 100)} %, l'import direct pourrait redevenir moins cher pour "
                        "le client. "
                        "Faites confirmer vos coûts de fret et de financement avant de vous engager sur un prix ferme."
                    ),
                }
            )
        if n(st["prix"]) <= 0:
            report.append(
                {
                    "type": "paragraph",
                    "text": (
                        f"Prix proposé par l'outil : {usd(prix)}{u}, à mi-chemin entre votre coût de revient et votre prix plafond. "
                        "Saisissez votre "
                        "propre prix pour tester d'autres partages."
                    ),
                }
            )
    report.append({"type": "formula", "text": f"TCO_direct = {usd(fob)} × (1 + {nf2(sc_)}) = {usd(direct)}{u}"})
    report.append(
        {
            "type": "formula",
            "text": (f"C_PME = {usd(fobp)} × (1 + {nf2(sp)}) × (1 + {nf2(n(st['struct']) / 100)}) × (1 + {nf2(fin)}) = {usd(cost)}{u}"),
        }
    )
    report.append({"type": "formula", "text": f"P_max = {usd(direct)} ÷ (1 + {nf2(res)}) = {usd(pmax)}{u}"})
    report.append(
        {
            "type": "kpis",
            "items": [
                {"label": f"coût réel si le client importe lui-même{u}", "value": direct, "unit": "USD"},
                {"label": f"votre prix{'' if n(st['prix']) > 0 else ' (proposé)'}{u}", "value": prix, "unit": "USD"},
                {"label": f"économie du client{u}", "value": gain_c, "unit": "USD", "tone": "ok" if gain_c > 0 else "ko"},
                {
                    "label": f"votre marge{u} ({nf1(marge / prix * 100 if prix > 0 else 0)} %)",
                    "value": marge,
                    "unit": "USD",
                    "tone": "ok" if marge > 0 else "ko",
                },
            ],
        }
    )
    if vol > 0:
        w = st["unite"] or "unité"
        word = w + "s" if vol > 1 and not w.endswith(("s", "x")) else w
        report.append(
            {
                "type": "paragraph",
                "text": (
                    f"Sur {nf(vol)} {word} par an : {kusd(gain_c * vol)} d'économies pour le client et {kusd(marge * vol)} de marge pour vous ; "
                    f"chiffre d'affaires annuel {kusd(prix * vol)}."
                ),
            }
        )
    ans = n(st["ans"])
    rows = [
        ["Coût réel de l'import direct pour le client", direct, "USD/unité"],
        ["Votre coût de revient", cost, "USD/unité"],
        ["Votre prix plafond", pmax, "USD/unité"],
        ["Votre prix", prix, "USD/unité"],
        ["Économie du client", gain_c, "USD/unité"],
        ["Votre marge", marge, "USD/unité"],
        ["Résultat robuste (± incertitude)", "oui" if robust else "non", ""],
    ]
    results = {
        "status": status,
        "directCost": direct,
        "pmeCost": cost,
        "maxPrice": pmax,
        "proposedPrice": prop,
        "price": prix,
        "clientSaving": gain_c,
        "margin": marge,
        "robust": robust,
        "financingRate": fin,
    }
    if vol > 0 and ans > 0:
        v_c, v_m = pv(gain_c * vol, ans, finances), pv(marge * vol, ans, finances)
        rev, loss = pv(prix * vol, ans, finances), cdf_loss(prix * vol, ans, finances)
        report.append({"type": "heading", "text": f"Sur la durée du contrat ({nf(ans)} an{'s' if ans > 1 else ''}, valeurs actualisées)"})
        kp = [
            {"label": "économie actualisée du client", "value": v_c, "unit": "USD", "tone": "ok" if v_c > 0 else "ko"},
            {"label": "votre marge actualisée", "value": v_m, "unit": "USD", "tone": "ok" if v_m > 0 else "ko"},
        ]
        if loss > 0:
            kp.append(
                {
                    "label": "votre marge actualisée après perte de change",
                    "value": v_m - loss,
                    "unit": "USD",
                    "tone": "ok" if v_m - loss > 0 else "ko",
                }
            )
        report.append({"type": "kpis", "items": kp})
        report += cdf_advice(loss, rev, finances)
        report.append({"type": "note", "text": fin_note(finances)})
        rows += [
            ["Économie actualisée du client sur le contrat", v_c, "USD"],
            ["Votre marge actualisée sur le contrat", v_m, "USD"],
            ["Perte de change actualisée (paiement en CDF fixe)", loss, "USD"],
        ]
        results.update({"contractClientSaving": v_c, "contractMargin": v_m, "contractCdfLoss": loss})
    if fobp > fob:
        report.append(
            {
                "type": "note",
                "text": (
                    f"Votre prix FOB est supérieur de {nf1((fobp / fob - 1) * 100)} % à celui du client ({usd(fobp - fob)}{u}) : c'est le "
                    "prix de son "
                    "volume d'achat. Le financement de votre stock et de vos acomptes coûte "
                    f"{usd(landed * (1 + n(st['struct']) / 100) * fin)}{u}."
                ),
            }
        )
    diffs = [(f, val("c", f["key"], fob) - val("p", f["key"], fobp)) for f in factors]
    diffs = sorted([d for d in diffs if d[1] > 0], key=lambda d: -d[1])[:4]
    if diffs:
        report.append({"type": "heading", "text": "Argumentaire pour votre client"})
        report.append({"type": "paragraph", "text": "En achetant chez vous plutôt qu'en important lui-même, le client évite notamment :"})
        report.append(
            {"type": "list", "items": [f"{f['label']} : {usd(v)}{u}" + (f" ({WHY[f['key']]})" if f["key"] in WHY else "") for f, v in diffs]}
        )
        report.append(
            {
                "type": "paragraph",
                "text": (
                    "Ajoutez ce qui ne se chiffre pas facilement : un interlocuteur sur place, un paiement en RDC, une facture conforme et une "
                    "entreprise congolaise qui compte dans son propre rapport de contenu local."
                ),
            }
        )
    ca = prix * vol
    report.append({"type": "heading", "text": "Trajectoire de localisation"})
    stages_out = []
    if ca <= 0:
        report.append({"type": "note", "text": "Indiquez le besoin annuel du client pour calculer l'IVP et la valeur locale à chaque étape."})
    else:
        for i, z in enumerate(hyp["stages"]):
            s_val = n(z["emp"]) * n(z["sal"]) * 12
            ivp = s_val / ca + (n(z["f"]) + n(z["r"]) + n(z["e"])) / 100
            # Indicateur complementaire hors fiscalite (sans la composante F), affiche depuis la v2026.10.
            hf = s_val / ca + (n(z["r"]) + n(z["e"])) / 100
            stages_out.append({"i": i, "z": z, "ivp": ivp, "hf": hf, "loc": ca * n(z["part"]) / 100})
        scale = jmax(1, *[r["ivp"] for r in stages_out]) * 1.05
        for r in stages_out:
            z = r["z"]
            title = STAGE_TITLES[r["i"]] + (f", année {nf(n(z['an']))}" if r["i"] and n(z["an"]) > 0 else "")
            report.append(
                {
                    "type": "gauge",
                    "label": f"{title} : {z['act'] or '-'} ; IVP {nf2(r['ivp'])} ; valeur locale {kusd(r['loc'])} par an "
                    f"({nf(n(z['part']))} %) · {nf(n(z['emp']))} emplois · hors fiscalité {nf2(r['hf'])}",
                    "value": r["ivp"],
                    "threshold": thr,
                    "max": scale,
                    "segments": [{"label": "IVP", "value": r["ivp"], "color": "malachite" if r["ivp"] >= thr else "copper"}],
                }
            )
        first = next((r for r in stages_out if r["ivp"] >= thr), None)
        if stages_out[0]["ivp"] < thr:
            lead = (
                f"Aujourd'hui, en important et revendant, votre IVP est de {nf2(stages_out[0]['ivp'])}, sous le repère de {nf2(thr)} : "
                "c'est normal pour une activité de revente."
            )
        else:
            lead = f"Votre IVP dépasse déjà {nf2(thr)}."
        if first and first["i"] > 0:
            year = f" (année {nf(n(first['z']['an']))})" if n(first["z"]["an"]) > 0 else ""
            tail = (
                f"Le repère est atteint à l'{STAGE_ORDINALS[first['i']]}{year}. Présentez cette trajectoire au donneur d'ordres : elle "
                "l'aide à démontrer sa propre progression en contenu local et justifie un contrat de plusieurs années."
            )
        elif first:
            tail = ""
        else:
            tail = (
                "Avec ces hypothèses, le repère n'est pas atteint : ajoutez une étape de transformation plus poussée, davantage d'emplois "
                "ou d'achats locaux."
            )
        report.append({"type": "paragraph", "text": f"{lead} {tail}"})
        results["stages"] = [
            {"ivp": r["ivp"], "ivpExcludingTax": r["hf"], "localValue": r["loc"], "meetsThreshold": r["ivp"] >= thr} for r in stages_out
        ]
        results["thresholdStage"] = first["i"] if first else None
    report.append({"type": "heading", "text": "Méthode de calcul"})
    report.append(
        {
            "type": "list",
            "items": [
                "Import direct par le client : TCO_direct = P_FOB × (1 + Σ fᵢ client).",
                "Votre coût de revient : C_PME = P_FOB,PME × (1 + Σ fᵢ PME) × (1 + frais de structure) × (1 + taux × durée à financer ÷ 365). "
                "Votre prix FOB peut être plus élevé que celui du client ; le fret saisi en USD par unité s'ajoute au lieu d'un pourcentage.",
                "Ce que le client paie en achetant chez vous : TCO_client = P_PME × (1 + surcoûts résiduels).",
                "Votre prix plafond : P_max = TCO_direct ÷ (1 + surcoûts résiduels). Vous gagnez le marché si C_PME ≤ P_PME ≤ P_max. "
                "L'écart entre "
                "P_max et C_PME est l'économie totale que vous créez ; le prix proposé par défaut la partage à parts égales entre le "
                "client et vous.",
                "IVP opérationnel = (S + F + R + E) / CF, avec CF = votre chiffre d'affaires annuel avec ce client, S = emplois locaux × "
                "salaire "
                "mensuel × 12, F, R et E en % de CF. Valeur locale = CF × part de la valeur produite en RDC.",
            ],
        }
    )
    report.append(
        {
            "type": "note",
            "text": (
                "Résultats indicatifs : ils dépendent entièrement des hypothèses saisies et ne constituent ni une attestation de "
                "conformité ni un "
                "avis juridique ou fiscal. L'éligibilité d'une activité de revente au titre de la sous-traitance est appréciée par l'ARSP."
            ),
        }
    )
    return {"results": results, "rows": rows, "report": report}
