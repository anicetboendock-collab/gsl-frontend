"""
Onglet « Service ou consultance » (bloc `GCL:service`, identique dans les deux
prototypes ; seul le drapeau MPME change les intitules et l'argumentaire).

TCO_service = H x (1 + somme g_i) + M : H = honoraires, g_i = retenue fiscale
(calculee en brut), frais bancaires, change, reprises, cout de l'acompte ; M = couts
fixes (mobilisation, sejour, attente, arrets, supervision, rappels, risques).
Depuis la v2026.10 (pack v3.1), le cout de l'acompte utilise le taux d'actualisation commun
(l'onglet n'a plus de taux propre) et l'actualisation pluriannuelle applique g_l au
prestataire local, g_i aux autres.
"""

from tco.engine import schema as sc
from tco.engine.finance import cdf_advice, cdf_loss, fin_note, pv, pv0, rates
from tco.engine.jsnum import div, jmax, jmin, js_str, n, nf, nf2, usd

NATURES = [
    "Consultance, étude ou audit",
    "Service technique ou maintenance",
    "Ingénierie ou assistance technique",
    "Formation",
    "Prestation récurrente (gardiennage, restauration, nettoyage, transport)",
    "Numérique et logiciels",
]
ORIGINES = ["Prestataire local (RDC)", "Prestataire étranger avec équipe en RDC", "Prestataire étranger non-résident"]
LOCAL = "Prestataire local (RDC)"
CATS = [
    ("hon", "Honoraires", "navy"),
    ("fis", "Fiscalité et frais financiers", "violet"),
    ("mob", "Mobilisation et séjour", "copper"),
    ("del", "Attente et arrêts", "alert"),
    ("qua", "Supervision et reprises", "copper-2"),
    ("dep", "Dépendance, non-conformité et défaillance", "slate"),
]


def heads(pme: bool) -> list[str]:
    return ["Votre offre", "Offre concurrente"] if pme else ["Offre A", "Offre B"]


def names(pme: bool) -> list[str]:
    return ["Votre entreprise", "Concurrent"] if pme else ["Prestataire A", "Prestataire B"]


def groups(params: dict, pme: bool) -> list:
    ret = nf(params["non_resident_withholding"])
    return [
        (
            "Identification",
            [
                sc.text("nom", "Nom du prestataire"),
                sc.select("origine", "Implantation", ORIGINES),
                sc.field("ivp", "Score IVP-MPME", hint="sur 100, issu de la grille IVP", unit="/100", step=1, min=0, max=100),
                sc.field("local", "Part des dépenses réalisées en RDC", unit="%", step=5, min=0, max=100),
            ],
        ),
        (
            "Honoraires",
            [
                sc.field("jh", "Jours-homme facturés", unit="j", step=1, min=0),
                sc.money("tj", "Tarif journalier", unit="USD/j", step=50, min=0),
                sc.money("forfait", "Forfait ou frais fixes facturés", hint="logiciels, licences, matériel refacturé", step=500, min=0),
            ],
        ),
        (
            "Mobilisation et séjour",
            [
                sc.field("interv", "Intervenants mobilisés", unit="pers.", step=1, min=0),
                sc.field("voy", "Allers-retours au total", hint="toutes personnes et rotations confondues", unit="nb", step=1, min=0),
                sc.money("billet", "Billet aller-retour", hint="par voyage", step=100, min=0),
                sc.money("tloc", "Transport jusqu'au site", hint="par voyage : vol intérieur, route, escorte", step=50, min=0),
                sc.money("visa", "Visas, permis de travail, autorisations", hint="par intervenant", step=50, min=0),
                sc.field("jsite", "Jours-personne sur site", unit="j", step=1, min=0),
                sc.money("sejour", "Hébergement et per diem", hint="par jour et par personne", unit="USD/j", step=10, min=0),
                sc.money("secu", "Sécurité et assurances", hint="total de la mission", step=500, min=0),
            ],
        ),
        (
            "Fiscalité et paiement",
            [
                sc.field(
                    "ret",
                    "Retenue sur prestataire non-résident",
                    hint=(
                        f"{ret} % du montant brut (PwC, Tax Summaries, revu en avril 2026) ; 0 pour un prestataire établi en RDC, ou "
                        "résident de Belgique ou d'Afrique du Sud si la convention fiscale l'exonère"
                    ),
                    unit="%",
                    step=0.5,
                    min=0,
                    max=50,
                ),
                sc.select(
                    "brut",
                    "Retenue prise en charge par le client",
                    ["Oui", "Non"],
                    hint="« Oui » si le contrat prévoit des honoraires nets de retenue",
                ),
                sc.field("fb", "Frais bancaires de transfert", hint="en % des honoraires", unit="%", step=0.5, min=0, max=20),
                sc.field("chg", "Risque de change", hint="0 si honoraires en USD ou en CDF fixe", unit="%", step=0.5, min=0, max=50),
                sc.field("ac", "Acompte à la signature", hint="en % des honoraires", unit="%", step=5, min=0, max=100),
            ],
        ),
        (
            "Délais et disponibilité",
            [
                sc.field("delai", "Délai de mobilisation", hint="de la commande à l'arrivée sur site", unit="sem.", step=1, min=0),
                sc.field("duree", "Durée de la mission", unit="sem.", step=1, min=0),
                sc.field("urg", "Interventions urgentes prévisibles", hint="pendant le contrat", unit="nb", step=1, min=0),
                sc.field("arrh", "Délai d'arrivée en urgence", hint="de l'appel à la présence sur site", unit="h", step=1, min=0),
            ],
        ),
        (
            "Qualité, dépendance et conformité",
            [
                sc.field(
                    "sup", "Supervision par le personnel interne", hint="accompagnement, interprétariat, accès au site", unit="j", step=1, min=0
                ),
                sc.field("rep", "Reprises et corrections des livrables", hint="en % des honoraires", unit="%", step=1, min=0, max=100),
                sc.money(
                    "rappel",
                    "Missions de rappel après la fin du contrat",
                    hint="savoir-faire non transféré aux équipes locales",
                    step=1000,
                    min=0,
                ),
                sc.field("rprob", "Probabilité de non-conformité contenu local", unit="%", step=1, min=0, max=100),
                sc.money(
                    "rmont", "Coût estimé en cas de non-conformité", hint="sanction, remplacement du prestataire, retard", step=1000, min=0
                ),
                sc.field(
                    "dprob",
                    "Probabilité de défaillance du prestataire",
                    hint="à renseigner pour chaque offre : abandon, compétences insuffisantes, livrables inutilisables",
                    unit="%",
                    step=1,
                    min=0,
                    max=100,
                ),
                sc.money(
                    "dmont", "Coût en cas de défaillance", hint="nouvelle consultation, retard du projet, production perdue", step=1000, min=0
                ),
            ],
        ),
    ]


def _offer_fields(params: dict) -> list:
    return [f for _, fields in groups(params, False) for f in fields]


def form_schema(params: dict, pme: bool = False) -> dict:
    unc = nf(params["default_uncertainty"])
    gr = groups(params, pme)
    for _, fields in gr:
        for f in fields:
            if f["key"] == "nom":
                f["placeholder"] = " / ".join(names(pme))
    return {
        "title": "Service, maintenance ou consultance",
        "intro": (
            "Comparez votre prestation à celle d'un concurrent étranger sur le coût complet pour votre client, et non sur le seul tarif "
            "journalier."
            if pme
            else "Comparez deux offres de service sur leur coût complet pour l'entreprise, et non sur le seul tarif journalier."
        )
        + (
            " Un prestataire non-résident ne paie ni fret ni douane, mais il génère d'autres coûts : mobilisation, séjour, formalités, "
            "fiscalité non récupérable, délais d'arrivée, supervision et dépendance après son départ."
        ),
        "sections": [
            sc.fields_section(
                "prestation",
                "La prestation",
                [
                    sc.text("objet", "Objet de la prestation", placeholder="Ex. : audit de maintenance des broyeurs, Kolwezi"),
                    sc.select("nature", "Nature de la prestation", NATURES),
                    sc.text("client", "Client / donneur d'ordres", placeholder="Nom de l'entreprise"),
                    sc.money("arret", "Coût d'une heure d'arrêt", hint="USD, production perdue", step=50, min=0),
                    sc.money("attente", "Coût d'une semaine d'attente", hint="USD, travaux ou décisions retardés", step=500, min=0),
                    sc.money(
                        "interne",
                        "Coût d'une journée du personnel interne",
                        hint="USD, temps passé à encadrer le prestataire",
                        unit="USD/j",
                        step=10,
                        min=0,
                    ),
                    sc.field("livr", "Nombre de livrables", hint="rapports, interventions ou lots attendus", unit="nb", step=1, min=1),
                    sc.field(
                        "coef",
                        "Coefficient de bonification IVP",
                        hint=f"% (grille IVP : {nf(params['ivp_bonus_coefficient'])} % ; préférence GCL, base légale à confirmer)",
                        unit="%",
                        step=1,
                        min=0,
                        max=100,
                    ),
                    sc.field(
                        "ans",
                        "Durée du contrat",
                        hint="années ; 1 pour une mission ponctuelle, davantage pour une prestation récurrente",
                        unit="ans",
                        step=1,
                        min=0,
                        max=20,
                    ),
                    sc.field(
                        "u",
                        "Incertitude sur les coûts cachés",
                        hint=f"± % ; {unc} % par défaut, 10 % si les chiffres sont vérifiés",
                        unit="%",
                        step=5,
                        min=0,
                        max=100,
                    ),
                ],
            ),
            sc.matrix_section(
                "offres",
                "Les deux offres",
                "offers",
                heads(pme),
                [{"title": t, "fields": f} for t, f in gr],
                lead="Montants en dollars américains, hors taxes récupérables. Laissez les honoraires à zéro pour ignorer une colonne.",
            ),
        ],
    }


def _blank_offer(params: dict, i: int) -> dict:
    o = {"nom": "", "origine": LOCAL if i == 0 else "Prestataire étranger non-résident", "brut": "Oui"}
    for f in _offer_fields(params):
        if f["type"] == "number":
            o[f["key"]] = 0
    return o


def blank(params: dict, pme: bool = False) -> dict:
    return {
        "settings": {
            "objet": "",
            "nature": NATURES[0],
            "client": "",
            "arret": 0,
            "attente": 0,
            "interne": 0,
            "livr": 1,
            "coef": params["ivp_bonus_coefficient"],
            "u": params["default_uncertainty"],
            "ans": 1,
        },
        "offers": [_blank_offer(params, 0), _blank_offer(params, 1)],
    }


def example(params: dict, pme: bool = False) -> dict:
    return {
        "settings": {
            "objet": "Audit et plan de maintenance des broyeurs (exemple fictif)",
            "nature": "Service technique ou maintenance",
            "client": "Exemple",
            "arret": 500,
            "attente": 3000,
            "interne": 150,
            "livr": 4,
            "coef": 20,
            "u": 25,
            "ans": 1,
        },
        "offers": [
            {
                "nom": "Votre entreprise (exemple)" if pme else "Bureau local A",
                "origine": LOCAL,
                "ivp": 85,
                "local": 90,
                "jh": 40,
                "tj": 550,
                "forfait": 0,
                "interv": 2,
                "voy": 4,
                "billet": 0,
                "tloc": 150,
                "visa": 0,
                "jsite": 40,
                "sejour": 80,
                "secu": 500,
                "ret": 0,
                "brut": "Non",
                "fb": 0.5,
                "chg": 0,
                "ac": 30,
                "delai": 1,
                "duree": 6,
                "urg": 1,
                "arrh": 6,
                "sup": 8,
                "rep": 10,
                "rappel": 0,
                "rprob": 0,
                "rmont": 0,
                "dprob": 10,
                "dmont": 15000,
            },
            {
                "nom": "Concurrent étranger (exemple)" if pme else "Cabinet étranger B",
                "origine": "Prestataire étranger non-résident",
                "ivp": 0,
                "local": 10,
                "jh": 40,
                "tj": 1200,
                "forfait": 0,
                "interv": 2,
                "voy": 4,
                "billet": 1500,
                "tloc": 400,
                "visa": 900,
                "jsite": 40,
                "sejour": 250,
                "secu": 2000,
                "ret": params["non_resident_withholding"],
                "brut": "Oui",
                "fb": 1.5,
                "chg": 0,
                "ac": 30,
                "delai": 4,
                "duree": 6,
                "urg": 1,
                "arrh": 48,
                "sup": 10,
                "rep": 5,
                "rappel": 8000,
                "rprob": 25,
                "rmont": 20000,
                "dprob": 3,
                "dmont": 30000,
            },
        ],
    }


def calc(o: dict, s: dict, finances: dict) -> dict:
    h = n(o["jh"]) * n(o["tj"]) + n(o["forfait"])
    t = jmin(n(o["ret"]), 95) / 100
    ret = h * t / (1 - t) if o["brut"] == "Oui" and t > 0 else 0
    bank, chg, rew = h * n(o["fb"]) / 100, h * n(o["chg"]) / 100, h * n(o["rep"]) / 100
    acomp = h * n(o["ac"]) / 100 * rates(finances)["r"] * (n(o["delai"]) + n(o["duree"])) / 52
    mob = n(o["voy"]) * (n(o["billet"]) + n(o["tloc"])) + n(o["interv"]) * n(o["visa"])
    sej = n(o["jsite"]) * n(o["sejour"]) + n(o["secu"])
    att = n(o["delai"]) * n(s["attente"])
    arr = n(o["urg"]) * n(o["arrh"]) * n(s["arret"])
    sup = n(o["sup"]) * n(s["interne"])
    rap, rsk, dfl = n(o["rappel"]), n(o["rprob"]) / 100 * n(o["rmont"]), n(o["dprob"]) / 100 * n(o["dmont"])
    g = ret + bank + chg + rew + acomp
    m = mob + sej + att + arr + sup + rap + rsk + dfl
    tco = h + g + m
    items = [
        ("Retenue fiscale prise en charge", ret),
        ("Frais bancaires", bank),
        ("Risque de change", chg),
        ("Reprises des livrables", rew),
        ("Coût de l'acompte", acomp),
        ("Billets, transport et formalités", mob),
        ("Hébergement, per diem et sécurité", sej),
        ("Attente de mobilisation", att),
        ("Arrêts en attendant l'intervenant", arr),
        ("Supervision interne", sup),
        ("Missions de rappel", rap),
        ("Risque de non-conformité", rsk),
        ("Risque de défaillance du prestataire", dfl),
    ]
    return {
        "H": h,
        "R": ret,
        "g": g,
        "M": m,
        "tco": tco,
        "sg": g / h if h > 0 else 0,
        "mult": tco / h if h > 0 else 0,
        "items": items,
        "cat": {"hon": h, "fis": ret + bank + chg + acomp, "mob": mob + sej, "del": att + arr, "qua": sup + rew, "dep": rap + rsk + dfl},
        "ivpT": tco * (1 - n(o["ivp"]) / 100 * n(s["coef"]) / 100),
        "loc": tco * n(o["local"]) / 100,
        "unit": tco / jmax(1, n(s["livr"])),
    }


def compute(hyp: dict, finances: dict, params: dict, pme: bool = False) -> dict:
    s, offers = hyp["settings"], hyp["offers"]
    hd, nmz = heads(pme), names(pme)
    rs = [calc(o, s, finances) for o in offers]
    act = [i for i in (0, 1) if rs[i]["H"] > 0]

    def nm(i):
        return offers[i]["nom"] or nmz[i]

    if not act:
        return {
            "results": {},
            "rows": [],
            "report": [
                {"type": "note", "text": ("Saisissez au moins les jours-homme et le tarif journalier d'une offre, ou chargez l'exemple.")}
            ],
        }
    report: list[dict] = [
        {"type": "paragraph", "text": f"{s['objet'] or 'Prestation'} : {s['nature']}" + (f", {s['client']}" if s["client"] else "")}
    ]
    results: dict = {"offers": []}
    if len(act) == 2:
        a, b = rs
        best = 0 if a["tco"] <= b["tco"] else 1
        oth = 1 - best
        hb = 0 if a["H"] <= b["H"] else 1
        gap = rs[oth]["tco"] - rs[best]["tco"]
        report.append(
            {
                "type": "verdict",
                "tone": "ok",
                "text": (f"{nm(best)} : coût complet le plus bas, {usd(gap)} de moins ({nf(div(gap, rs[oth]['tco']) * 100)} %)."),
            }
        )
        if hb != best:
            report.append(
                {
                    "type": "paragraph",
                    "text": (
                        f"Sur les seuls honoraires, {nm(hb)} paraît moins cher de {usd(rs[1 - hb]['H'] - rs[hb]['H'])}. Une fois les coûts "
                        "cachés "
                        "comptés, le classement s'inverse : le tarif journalier ne suffit pas pour choisir un prestataire."
                    ),
                }
            )
        else:
            report.append(
                {"type": "paragraph", "text": f"{nm(best)} est aussi le moins cher sur les honoraires ; les coûts cachés creusent l'écart."}
            )
        uu = jmin(n(s["u"]), 100) / 100
        bw = rs[best]["H"] + (rs[best]["tco"] - rs[best]["H"]) * (1 + uu)
        ow = rs[oth]["H"] + (rs[oth]["tco"] - rs[oth]["H"]) * (1 - uu)
        robust = bw <= ow
        if robust:
            report.append(
                {
                    "type": "paragraph",
                    "tone": "ok",
                    "text": (
                        f"Résultat robuste. Même si les coûts cachés de {nm(best)} sont sous-estimés de {nf(uu * 100)} % et ceux de l'autre "
                        "offre "
                        f"surestimés d'autant, le classement ne change pas ({usd(bw)} contre {usd(ow)})."
                    ),
                }
            )
        else:
            report.append(
                {
                    "type": "paragraph",
                    "tone": "ko",
                    "text": (
                        f"Résultat fragile. Avec une incertitude de ± {nf(uu * 100)} % sur les coûts cachés, le classement pourrait s'inverser "
                        f"({usd(bw)} contre {usd(ow)} dans le cas le moins favorable). Faites vérifier les hypothèses les plus lourdes "
                        "avant de décider."
                    ),
                }
            )
        results.update({"bestIndex": best, "gap": gap, "robust": robust, "worstCaseBest": bw, "worstCaseOther": ow})
    for i in act:
        r = rs[i]
        report.append({"type": "heading", "text": f"{hd[i]} : {nm(i)}"})
        report.append(
            {
                "type": "formula",
                "text": (f"TCO_service = H × (1 + Σ gᵢ) + M = {usd(r['H'])} × (1 + {nf2(r['sg'])}) + {usd(r['M'])} = {usd(r['tco'])}"),
            }
        )
        livr = jmax(1, n(s["livr"]))
        report.append(
            {
                "type": "kpis",
                "items": [
                    {"label": f"coût complet, soit {nf2(r['mult'])} fois les honoraires", "value": r["tco"], "unit": "USD"},
                    {"label": f"coût par livrable ({nf(livr)} livrable{'s' if n(s['livr']) > 1 else ''})", "value": r["unit"], "unit": "USD"},
                    {"label": "TCO évalué IVP (comparaison uniquement)", "value": r["ivpT"], "unit": "USD"},
                    {"label": "valeur dépensée en RDC", "value": r["loc"], "unit": "USD"},
                ],
            }
        )
    ans = n(s["ans"])
    rows = []
    for i in act:
        r = rs[i]
        rows += [
            [f"{hd[i]} : honoraires", r["H"], "USD"],
            [f"{hd[i]} : facteurs proportionnels (Σg)", r["sg"], ""],
            [f"{hd[i]} : coûts fixes (M)", r["M"], "USD"],
            [f"{hd[i]} : TCO", r["tco"], "USD"],
            [f"{hd[i]} : coût par livrable", r["unit"], "USD"],
            [f"{hd[i]} : TCO évalué IVP", r["ivpT"], "USD"],
        ]
    discounted = {}
    if ans > 1:
        report.append({"type": "heading", "text": f"Sur {nf(ans)} ans de contrat (valeurs actualisées)"})
        kp = []
        for i in act:
            f = rates(finances)
            v = pv0(rs[i]["tco"], ans, finances, f["gl"] if offers[i]["origine"] == LOCAL else f["gi"])
            discounted[i] = v
            rows.append([f"{hd[i]} : TCO actualisé sur {js_str(ans)} ans", v, "USD"])
            kp.append({"label": f"{hd[i]} : coût complet actualisé", "value": v, "unit": "USD"})
        report.append({"type": "kpis", "items": kp})
    loss = 0.0
    li = next((i for i in act if offers[i]["origine"] == LOCAL), None)
    if li is not None:
        yrs = ans if ans > 1 else n(offers[li]["duree"]) / 52
        if yrs > 0:
            rev_y = rs[li]["H"] if ans > 1 else rs[li]["H"] / yrs
            loss = cdf_loss(rev_y, yrs, finances)
            if loss > 0:
                report += cdf_advice(loss, pv(rev_y, yrs, finances), finances)
                rows.append(["Perte de change actualisée du prestataire local (CDF fixe)", loss, "USD"])
    report.append({"type": "note", "text": fin_note(finances)})
    report.append({"type": "heading", "text": "Décomposition du coût complet"})
    report.append(
        {
            "type": "stacked-bars",
            "categories": [{"key": k, "label": label, "color": color} for k, label, color in CATS],
            "series": [{"label": hd[i], "values": dict(rs[i]["cat"]), "total": rs[i]["tco"]} for i in act],
        }
    )

    def hidden(i):
        return sorted([x for x in rs[i]["items"] if x[1] > 0], key=lambda x: -x[1])[:4]

    if len(act) == 2:
        f = 1 if offers[1]["origine"] != LOCAL else (0 if offers[0]["origine"] != LOCAL else None)
        if f is not None and hidden(f):
            report.append({"type": "heading", "text": "Argumentaire pour votre client" if pme else "Ce que le tarif journalier ne montre pas"})
            intro = f"Face à {nm(f)}, rappelez à votre client que" if pme else f"Pour {nm(f)},"
            report.append(
                {
                    "type": "paragraph",
                    "text": (
                        f"{intro} le coût complet dépasse les honoraires de {usd(rs[f]['tco'] - rs[f]['H'])} "
                        f"(+{nf((rs[f]['mult'] - 1) * 100)} %). "
                        "Les principaux postes :"
                    ),
                }
            )
            report.append({"type": "list", "items": [f"{label} : {usd(v)}" for label, v in hidden(f)]})
            if pme:
                report.append(
                    {
                        "type": "paragraph",
                        "text": (
                            "Ajoutez à cet argument ce qui ne se chiffre pas facilement : vos équipes restent après la mission, le "
                            "savoir-faire se "
                            "transmet au personnel du client et la prestation contribue à sa conformité contenu local."
                        ),
                    }
                )
    report.append({"type": "heading", "text": "Méthode de calcul"})
    report.append(
        {
            "type": "list",
            "items": [
                "TCO_service = H × (1 + Σ gᵢ) + M, où H est le montant des honoraires (jours-homme × tarif journalier + forfait).",
                "Facteurs gᵢ, proportionnels aux honoraires : retenue fiscale sur prestataire non-résident prise en charge par le client "
                "(calculée "
                "en brut : H × t / (1 − t)), frais bancaires de transfert, risque de change, reprises et corrections des livrables, coût "
                "de l'acompte "
                "(acompte × taux d'actualisation × durée entre paiement et livraison).",
                "Coûts fixes M : mobilisation (allers-retours × billet et transport jusqu'au site, visas et permis par intervenant), "
                "séjour (jours "
                "sur site × hébergement et per diem, sécurité et assurances), attente (délai de mobilisation × coût d'une semaine "
                "d'attente), arrêts "
                "(interventions urgentes × délai d'arrivée × coût d'une heure d'arrêt), supervision interne, missions de rappel après le "
                "départ du "
                "prestataire, risque de non-conformité contenu local (probabilité × coût).",
                "Coût par livrable = TCO ÷ nombre de livrables : c'est la bonne unité de comparaison en consultance, plutôt que le tarif "
                "journalier.",
                "TCO évalué IVP = TCO × (1 − IVP/100 × coefficient), pour comparer les offres uniquement ; le montant contractuel reste le "
                "prix réel. "
                "Valeur locale = TCO × part des dépenses réalisées en RDC.",
                "Conformité. Les activités relevant de la sous-traitance sont réservées aux entreprises éligibles au sens de la législation "
                "sur la sous-traitance ; en cas de doute, l'avis de l'ARSP fait foi. La retenue sur les services rendus par des non-résidents "
                f"est de {nf(params['non_resident_withholding'])} % du montant brut (PwC, Tax Summaries, revu le 21 avril 2026) ; les "
                "conventions avec la Belgique et l'Afrique du Sud exonèrent en général les prestataires résidents de ces pays. Le calcul en "
                "brut, quand le client prend la retenue à sa charge, reste à confirmer auprès de la DGI.",
            ],
        }
    )
    report.append(
        {
            "type": "note",
            "text": (
                "Résultats indicatifs : ils dépendent entièrement des hypothèses saisies et ne constituent ni une attestation de "
                "conformité ni un "
                "avis fiscal ou juridique. Taux de retenue et éligibilité à confirmer auprès de la DGI et de l'ARSP."
            ),
        }
    )
    for i in act:
        r = rs[i]
        results["offers"].append(
            {
                "index": i,
                "name": nm(i),
                "fees": r["H"],
                "withholding": r["R"],
                "proportional": r["g"],
                "proportionalRate": r["sg"],
                "fixed": r["M"],
                "tco": r["tco"],
                "multiple": r["mult"],
                "perDeliverable": r["unit"],
                "evalTco": r["ivpT"],
                "local": r["loc"],
                "categories": r["cat"],
                "discountedTco": discounted.get(i),
            }
        )
    results["localCdfLoss"] = loss
    return {"results": results, "rows": rows, "report": report}
