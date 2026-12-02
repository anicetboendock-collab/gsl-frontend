"""
Fiche de viabilite des etudiants-chercheurs (prototype `viabilite_chercheurs_gcl.html`).

Quatre conditions : acceptable par l'acheteur (P x (1 + decote) <= TCO de reference),
rentable a produire (courbe d'apprentissage de Wright sur la commande ferme),
recevable par le Jury Special (IVP operationnel >= seuil) et interessant pour
l'entreprise (economies annuelles qui remboursent le budget de recherche).
Depuis la v2026.10 (pack v3.1) : economie actualisee avec g_i sur le cout de reference et g_l
sur le prix local, point de controle a mi-parcours, IVP complementaire hors fiscalite.
"""

import copy

from tco.engine import schema as sc
from tco.engine.finance import cdf_advice, cdf_loss, fin_note, pv, rates
from tco.engine.intrant import DUTY_COMPONENTS_NOTE, FREIGHT_BENCHMARKS_NOTE, _r, _round_points, duty_band_f2, duty_band_presets, learning_points
from tco.engine.jsnum import div, jceil, jmax, jmin, jround, kusd, log2, n, nf, nf1, nf2, pw, usd
from tco.engine.params import midpoint

NATURES = [
    {"value": "bien", "label": "Bien ou intrant importé"},
    {"value": "serv", "label": "Service, maintenance ou consultance assuré par un prestataire étranger"},
]
TRL = [
    {"value": "1", "label": "TRL 1 : principe observé"},
    {"value": "2", "label": "TRL 2 : concept formulé"},
    {"value": "3", "label": "TRL 3 : preuve de concept"},
    {"value": "4", "label": "TRL 4 : validé en laboratoire"},
    {"value": "5", "label": "TRL 5 : validé en environnement représentatif"},
    {"value": "6", "label": "TRL 6 : démonstrateur"},
    {"value": "7", "label": "TRL 7 : prototype en conditions réelles"},
    {"value": "8", "label": "TRL 8 : système qualifié"},
    {"value": "9", "label": "TRL 9 : éprouvé en exploitation"},
]
BIEN = {"field": "settings.nat", "equals": "bien"}
SERV = {"field": "settings.nat", "equals": "serv"}

EXAMPLES = {
    "bien": {
        "ent": "Société minière X (exemple fictif)",
        "verrou": "Formulation locale d'un réactif de flottation importé",
        "unite": "tonne",
        "fob": 2400,
        "vol": 600,
        "tcod": 0,
        "fu1": 0,
        "fu3": 0,
        "rk": 5,
        "u": 25,
        "f1": 12.5,
        "f2": 17.5,
        "f3": 10,
        "f4": 5,
        "f5": 4,
        "f6": 3,
        "trl": "4",
        "pv": 3400,
        "c0": 6200,
        "q0": 20,
        "r": 85,
        "part": 50,
        "dur": 36,
        "emp": 18,
        "sal": 450,
        "f": 12,
        "rr": 5,
        "e": 40,
        "bud": 120000,
        "rdur": 12,
        "labo": "Laboratoire de chimie industrielle (exemple)",
        "port": "Binôme étudiant-chercheur (exemple)",
        "enc": "Professeur référent (exemple)",
    },
    "serv": {
        "ent": "Société minière X (exemple fictif)",
        "verrou": "Maintenance prédictive des broyeurs par analyse vibratoire, assurée aujourd'hui par un cabinet étranger",
        "unite": "intervention",
        "nat": "serv",
        "rk": 8,
        "u": 25,
        "h": 18000,
        "ret": 14,
        "fb": 1.5,
        "ac": 1,
        "rep": 3,
        "mob": 4500,
        "att": 6000,
        "sup": 750,
        "rap": 1500,
        "vol": 12,
        "tcod": 0,
        "trl": "5",
        "pv": 15000,
        "c0": 22000,
        "q0": 2,
        "r": 85,
        "part": 50,
        "dur": 36,
        "emp": 4,
        "sal": 900,
        "f": 12,
        "rr": 5,
        "e": 10,
        "bud": 60000,
        "rdur": 9,
        "labo": "Laboratoire de génie mécanique (exemple)",
        "port": "Binôme étudiant-chercheur (exemple)",
        "enc": "Professeur référent (exemple)",
    },
}
VARIANTS = [{"id": "bien", "label": "Bien ou intrant importé"}, {"id": "serv", "label": "Service assuré par un prestataire étranger"}]


def form_schema(params: dict) -> dict:
    thr = nf2(params["ivp_threshold"])
    rk = params["etu_risk_discount"]
    ret = nf(params["non_resident_withholding"])
    unc = nf(params["default_uncertainty"])
    lr = params["default_learning_rate"]
    factors = [sc.range_field(f, hint=f"{f['source']} : {nf(f['lo'])} à {nf(f['hi'])} %") for f in params["factors"]]
    return {
        "title": "Fiche de viabilité : étudiants-chercheurs",
        "intro": (
            "Vous voulez répondre au verrou technique d'une entreprise ? Vérifiez en quatre étapes que votre solution peut être achetée, "
            f"produite, rentable pour l'entreprise et conforme au seuil IVP du Jury Spécial ({thr}). La fiche obtenue alimente la section 8 "
            "de votre mémoire de projet."
        ),
        "sections": [
            sc.fields_section(
                "verrou",
                "1. Le verrou de l'entreprise",
                [
                    sc.text("ent", "Entreprise demandeuse", placeholder="Nom du donneur d'ordres"),
                    sc.text("verrou", "Intitulé du verrou", placeholder="Ex. : substituer un réactif importé par une formulation locale"),
                    sc.text("unite", "Unité", placeholder="tonne, pièce, litre…"),
                    sc.select("nat", "Nature du verrou", NATURES),
                    sc.money("fob", "Prix FOB de l'importé", hint="USD par unité", unit="USD/unité", step=10, min=0, visibleWhen=BIEN),
                    sc.field("vol", "Besoin annuel de l'entreprise", hint="unités par an", unit="unités/an", step=10, min=0),
                    sc.money(
                        "tcod",
                        "TCO rendu site communiqué par l'entreprise",
                        hint="facultatif : remplace le calcul ci-dessous",
                        unit="USD/unité",
                        step=10,
                        min=0,
                    ),
                ],
                lead=(
                    "Ce que l'entreprise importe aujourd'hui et combien cela lui coûte réellement, une fois rendu sur son site. "
                    "Demandez-lui ces "
                    "chiffres : ce sont eux qui fixent le prix maximal de votre solution."
                ),
            ),
            sc.fields_section(
                "surcouts",
                "Surcoûts de l'importation, en % du prix FOB (Livre Blanc, chapitre 9 bis)",
                [
                    *factors,
                    sc.money("fu1", "Fret international et assurance", hint="USD par unité", unit="USD/unité", step=5, min=0),
                    sc.money("fu3", "Fret corridor jusqu'au site", hint="USD par unité", unit="USD/unité", step=5, min=0),
                ],
                lead=(
                    "Le fret dépend du poids, pas de la valeur : pour la chaux, l'acide ou le ciment, il peut dépasser 50 % du prix FOB. "
                    "S'il est "
                    "renseigné en dollars par unité, il remplace la ligne en %. Calculer f₂ selon la bande tarifaire du produit : boutons "
                    "« f₂ : droit 5, 10 ou 20 % ». " + DUTY_COMPONENTS_NOTE + " " + FREIGHT_BENCHMARKS_NOTE
                ),
                visibleWhen=BIEN,
            ),
            sc.fields_section(
                "prestataire",
                "Coût réel du prestataire étranger, par unité (mission, intervention ou livrable)",
                [
                    sc.money("h", "Honoraires du prestataire étranger", hint="USD par unité", unit="USD/unité", step=100, min=0),
                    sc.field(
                        "ret",
                        "Retenue sur prestataire non-résident",
                        hint=(
                            f"% ; {ret} % du montant brut (PwC, 2026) ; 0 si elle reste à sa charge ou si une convention fiscale l'exonère "
                            "(Belgique, Afrique du Sud)"
                        ),
                        unit="%",
                        step=0.5,
                        min=0,
                        max=50,
                    ),
                    sc.field("fb", "Frais bancaires et risque de change", hint="% des honoraires", unit="%", step=0.5, min=0, max=50),
                    sc.field("ac", "Coût de l'acompte", hint="% des honoraires", unit="%", step=0.5, min=0, max=50),
                    sc.field("rep", "Reprises et corrections des livrables", hint="% des honoraires", unit="%", step=0.5, min=0, max=100),
                    sc.money(
                        "mob",
                        "Mobilisation et séjour",
                        hint="USD par unité : billets, visas, hébergement, sécurité",
                        unit="USD/unité",
                        step=100,
                        min=0,
                    ),
                    sc.money(
                        "att",
                        "Attente et arrêts",
                        hint="USD par unité : production perdue avant l'arrivée de l'expert",
                        unit="USD/unité",
                        step=100,
                        min=0,
                    ),
                    sc.money(
                        "sup", "Supervision interne", hint="USD par unité : temps du personnel de l'entreprise", unit="USD/unité", step=50, min=0
                    ),
                    sc.money(
                        "rap",
                        "Dépendance",
                        hint="USD par unité : missions de rappel, savoir-faire non transféré",
                        unit="USD/unité",
                        step=100,
                        min=0,
                    ),
                ],
                lead=(
                    "Un prestataire étranger ne paie ni fret ni douane, mais l'entreprise supporte d'autres coûts : retenue fiscale, "
                    "mobilisation, "
                    "séjour, délais d'arrivée, supervision et dépendance. Demandez ces chiffres à l'entreprise ou estimez-les avec le "
                    "calculateur "
                    "TCO, onglet « Service ou consultance »."
                ),
                visibleWhen=SERV,
            ),
            sc.fields_section(
                "solution",
                "2. Votre solution",
                [
                    sc.select("trl", "Niveau de maturité actuel (TRL)", TRL),
                    sc.money("pv", "Prix de vente proposé à l'entreprise", hint="USD par unité, rendu site", unit="USD/unité", step=10, min=0),
                    sc.money(
                        "c0", "Coût de production actuel", hint="USD par unité, prototype ou série pilote", unit="USD/unité", step=10, min=0
                    ),
                    sc.field("q0", "Volume déjà produit ou prévu en pilote", hint="unités cumulées (minimum 1)", unit="unités", step=1, min=1),
                    sc.field(
                        "r",
                        "Taux d'apprentissage",
                        hint=f"% ({nf(lr)} % = −{nf(100 - lr)} % à chaque doublement)",
                        unit="%",
                        step=1,
                        min=50,
                        max=99,
                    ),
                    sc.field(
                        "rk",
                        "Décote de risque appliquée par l'acheteur",
                        hint=f"% de votre prix ; repère indicatif GCL : {nf(rk['lo'])} à {nf(rk['hi'])} % pour un nouveau fournisseur "
                        "(retards, qualité, défaillance)",
                        unit="%",
                        step=0.5,
                        min=0,
                        max=50,
                        range={"lo": rk["lo"], "hi": rk["hi"], "source": "repère indicatif GCL"},
                    ),
                    sc.field("u", "Incertitude sur les chiffres", hint=f"± % ; {unc} % par défaut", unit="%", step=5, min=0, max=100),
                    sc.field("part", "Part du besoin couverte par la commande ferme", hint="%", unit="%", step=5, min=0, max=100),
                    sc.field("dur", "Durée de la commande ferme", hint="mois (marché réservé : 36)", unit="mois", step=1, min=1, max=120),
                ],
                lead=(
                    "Le prix que vous proposerez, et le coût de production de votre prototype ou de votre série pilote. Votre coût baissera à "
                    "mesure que vous produirez : c'est la courbe d'apprentissage."
                ),
            ),
            sc.fields_section(
                "ivp",
                "3. IVP opérationnel prévisionnel de votre future MPME",
                [
                    sc.field("emp", "Emplois locaux créés", hint="jeunes diplômés et techniciens", unit="pers.", step=1, min=0),
                    sc.money("sal", "Salaire mensuel brut moyen", hint="USD", step=10, min=0),
                    sc.field("f", "F : fiscalité et cotisations", hint="% de CF : DGI, DGDA, DGRAD, CNSS", unit="%", step=0.5, min=0, max=100),
                    sc.field("rr", "R : R&D et redevance au Fonds Révolvant de Bourses", hint="% de CF", unit="%", step=0.5, min=0, max=100),
                    sc.field("e", "E : achats d'intrants auprès de MPME locales", hint="% de CF", unit="%", step=0.5, min=0, max=100),
                ],
                lead=(
                    f"IVP = (S + F + R + E) / CF, seuil de recevabilité {thr}. CF est le montant de la commande ferme, calculé à partir de "
                    "l'étape 2. Le Jury Spécial vérifie chaque variable lors de la soutenance."
                ),
            ),
            sc.fields_section(
                "budget",
                "4. Le budget de recherche demandé",
                [
                    sc.money("bud", "Budget de recherche et de prototypage", hint="USD", step=1000, min=0),
                    sc.field("rdur", "Durée de la recherche", hint="mois", unit="mois", step=1, min=0),
                    sc.text(
                        "labo",
                        "Laboratoire ou centre de recherche d'accueil",
                        placeholder="Ex. : laboratoire de chimie, Université de Lubumbashi",
                    ),
                    sc.text("port", "Porteur(s) du projet", placeholder="Nom de l'étudiant-chercheur ou du chercheur indépendant"),
                    sc.text("enc", "Encadreur scientifique", placeholder="Nom et grade"),
                ],
                lead=(
                    "Ce qu'il faut financer pour passer de votre niveau actuel au prototype qualifié : laboratoire, matériaux, essais, bourses. "
                    "L'outil le compare aux économies que votre solution procurera à l'entreprise."
                ),
            ),
        ],
        "presets": [
            {
                "id": "mid",
                "label": "Utiliser le milieu des fourchettes du Livre Blanc",
                "path": "settings",
                "values": {f["key"]: midpoint(f) for f in params["factors"]},
                "visibleWhen": BIEN,
            }
        ],
        "resultPresets": [dict(p, visibleWhen=BIEN) for p in duty_band_presets()],
        "variants": VARIANTS,
    }


def blank(params: dict) -> dict:
    s = {"ent": "", "verrou": "", "unite": "", "nat": "bien", "fob": 0, "vol": 0, "tcod": 0}
    s.update({f["key"]: 0 for f in params["factors"]})
    s.update(
        {
            "fu1": 0,
            "fu3": 0,
            "h": 0,
            "ret": 0,
            "fb": 0,
            "ac": 0,
            "rep": 0,
            "mob": 0,
            "att": 0,
            "sup": 0,
            "rap": 0,
            "rk": 0,
            "u": params["default_uncertainty"],
            "trl": "3",
            "pv": 0,
            "c0": 0,
            "q0": 1,
            "r": params["default_learning_rate"],
            "part": 50,
            "dur": 36,
            "emp": 0,
            "sal": 0,
            "f": 0,
            "rr": 0,
            "e": 0,
            "bud": 0,
            "rdur": 0,
            "labo": "",
            "port": "",
            "enc": "",
        }
    )
    return {"settings": s}


def example(params: dict, variant: str | None = None) -> dict:
    ex = copy.deepcopy(EXAMPLES["serv" if variant == "serv" else "bien"])
    ex["u"] = params["default_uncertainty"]
    # Taux d'apprentissage : celui de l'exemple du calculateur (85 %) ; le defaut des parametres (90 %) vaut pour la saisie vierge.
    if variant == "serv":
        ex["ret"] = params["non_resident_withholding"]
    return {"settings": ex}


def compute(hyp: dict, finances: dict, params: dict) -> dict:
    s = hyp["settings"]
    thr = float(params["ivp_threshold"])
    serv = s["nat"] == "serv"
    ref = "du prestataire étranger" if serv else "de l'importé"
    fob = n(s["h"]) if serv else n(s["fob"])
    pv_ = n(s["pv"])
    c0 = n(s["c0"])
    if (fob <= 0 and n(s["tcod"]) <= 0) or pv_ <= 0:
        need = "les honoraires du prestataire étranger" if serv else "le prix FOB de l'importé"
        return {
            "results": {"dutyBandF2": duty_band_f2(s)},
            "rows": [],
            "report": [
                {
                    "type": "note",
                    "text": (
                        f"Renseignez au minimum {need} (ou le TCO communiqué par l'entreprise) et votre prix de vente proposé pour obtenir "
                        "la fiche de "
                        "viabilité. Vous pouvez aussi charger l'exemple."
                    ),
                }
            ],
        }
    u = " / " + (s["unite"] or ("mission" if serv else "unité"))
    tr = jmin(n(s["ret"]), 95) / 100
    fu = 0 if serv else (n(s["fu1"]) if n(s["fu1"]) > 0 else 0) + (n(s["fu3"]) if n(s["fu3"]) > 0 else 0)
    if serv:
        sf = (tr / (1 - tr) if tr > 0 else 0) + (n(s["fb"]) + n(s["ac"]) + n(s["rep"])) / 100
    else:
        total = 0.0
        for f in params["factors"]:
            skip = (f["key"] == "f1" and n(s["fu1"]) > 0) or (f["key"] == "f3" and n(s["fu3"]) > 0)
            total += 0 if skip else n(s[f["key"]])
        sf = total / 100
    m = n(s["mob"]) + n(s["att"]) + n(s["sup"]) + n(s["rap"]) if serv else fu
    tco = n(s["tcod"]) if n(s["tcod"]) > 0 else fob * (1 + sf) + m
    rk = n(s["rk"]) / 100
    uu = jmin(n(s["u"]), 100) / 100
    tloc = pv_ * (1 + rk)
    ceil = div(tco, 1 + rk)
    filt = tloc <= tco
    if n(s["tcod"]) > 0:
        robust = pv_ * (1 + rk * (1 + uu)) <= tco
    else:
        robust = pv_ * (1 + rk * (1 + uu)) <= fob * (1 + sf * (1 - uu)) + m * (1 - uu)
    vol = n(s["vol"])
    part = n(s["part"]) / 100
    dur = jmax(1, jround(n(s["dur"])))
    vm = vol * part / 12
    big_v = vm * dur
    cf = pv_ * big_v
    r = n(s["r"]) / 100
    q0 = jmax(1, n(s["q0"]))
    b = -log2(r) if 0 < r < 1 else 0
    c1 = c0 * pw(q0, b)

    def cost(q):
        return c1 * pw(q, -b)

    qr = m_r = cost_end = learn_ok = mid_check = None
    loss = 0.0
    if c0 > 0 and b > 0:
        qr = q0 if c0 <= pv_ else pw(div(c1, pv_), 1 / b)
        m_r = 0 if qr <= q0 else (jceil((qr - q0) / vm) if vm > 0 else None)
        if qr > q0:
            loss = c1 / (1 - b) * (pw(qr, 1 - b) - pw(q0, 1 - b)) - pv_ * (qr - q0)
        cost_end = cost(q0 + big_v)
        learn_ok = m_r is not None and m_r <= dur
    loss_start = loss
    s_val = n(s["emp"]) * n(s["sal"]) * dur
    ivp_s = s_val / cf if cf > 0 else 0
    ivp_f, ivp_r, ivp_e = n(s["f"]) / 100, n(s["rr"]) / 100, n(s["e"]) / 100
    ivp = ivp_s + ivp_f + ivp_r + ivp_e
    ivp_ok = cf > 0 and ivp >= thr
    gain_u = tco - tloc
    gain_y = gain_u * vol * part
    gain_tot = gain_u * big_v
    bud = n(s["bud"])
    payback = bud / gain_y if gain_y > 0 and bud > 0 else None
    ent_ok = gain_y > 0 and (bud <= 0 or payback <= dur / 12)

    learn_known = c0 > 0 and b > 0
    if learn_known:
        learn_detail = (
            "coût déjà inférieur au prix"
            if m_r == 0
            else (f"coût sous le prix au mois {nf(m_r)}" if learn_ok else "coût encore au-dessus du prix en fin de commande")
        )
    else:
        learn_detail = "renseignez coût actuel et apprentissage"
    if gain_y > 0:
        ent_detail = (
            f"budget de recherche remboursé en {nf1(payback)} an(s) d'économies" if payback is not None else f"{kusd(gain_y)} d'économies par an"
        )
    else:
        ent_detail = "aucune économie au prix proposé" if vol > 0 else "renseignez le besoin annuel"
    checks = [
        {
            "ok": filt,
            "title": "Acceptable par l'acheteur",
            "detail": (f"prix, décote de risque comprise, ≤ coût réel {ref} ({kusd(tco)}{u})" + ("" if robust else ", résultat fragile"))
            if filt
            else f"prix supérieur de {usd(tloc - tco)}{u} au coût réel {ref}, décote de risque comprise",
        },
        {"ok": learn_ok if learn_known else None, "title": "Rentable à produire", "detail": learn_detail},
        {
            "ok": ivp_ok if cf > 0 else None,
            "title": "Recevable par le Jury Spécial",
            "detail": f"IVP prévisionnel {nf2(ivp)} (seuil {nf2(thr)})" if cf > 0 else "renseignez le besoin annuel de l'entreprise",
        },
        {"ok": ent_ok if gain_y > 0 else (False if vol > 0 else None), "title": "Intéressant pour l'entreprise", "detail": ent_detail},
    ]
    met = sum(1 for c in checks if c["ok"] is True)
    all_ok = met == 4
    trl = n(s["trl"])

    head = [f"Fiche de viabilité : {s['verrou'] or 'projet de recherche'}"]
    meta = [
        x
        for x in (
            s["port"],
            f"Encadreur : {s['enc']}" if s["enc"] else "",
            s["labo"],
            f"Verrou soumis par {s['ent']}" if s["ent"] else "",
            f"Maturité actuelle : TRL {nf(trl)}",
        )
        if x
    ]
    report: list[dict] = [{"type": "heading", "text": head[0]}, {"type": "paragraph", "text": " · ".join(meta)}]
    report.append(
        {
            "type": "verdict",
            "tone": "ok" if all_ok else "ko",
            "text": (
                "Les quatre conditions sont réunies : le projet est présentable au Jury Spécial."
                if all_ok
                else f"Le projet n'est pas encore prêt : {4 - met} condition(s) à travailler."
            ),
        }
    )
    report.append(
        {
            "type": "list",
            "items": [f"{'✓' if c['ok'] is True else ('✗' if c['ok'] is False else '–')} {c['title']} : {c['detail']}" for c in checks],
        }
    )
    if trl < 4:
        report.append(
            {
                "type": "note",
                "text": (
                    f"À TRL {nf(trl)}, les coûts de production sont encore très incertains : présentez-les au Jury sous forme de fourchettes et "
                    "indiquez comment vous les affinerez."
                ),
            }
        )

    report.append({"type": "heading", "text": "1. Votre prix plafond"})
    if n(s["tcod"]) > 0:
        report.append({"type": "formula", "text": f"TCO_import communiqué par l'entreprise = {usd(tco)}{u}"})
    elif serv:
        report.append({"type": "formula", "text": f"TCO_service = H × (1 + Σ gᵢ) + M = {usd(fob)} × (1 + {nf2(sf)}) + {usd(m)} = {usd(tco)}{u}"})
    else:
        report.append({"type": "formula", "text": f"TCO_import = P_FOB × (1 + Σ fᵢ) = {usd(fob)} × (1 + {nf2(sf)}) = {usd(tco)}{u}"})
    intro = (
        f"C'est le prix maximal que l'entreprise peut accepter sans perdre d'argent : votre prix de vente doit rester en dessous (règle "
        f"P_local ≤ TCO_{'service' if serv else 'import'}). L'entreprise applique aussi une décote de risque de {nf1(rk * 100)} % à un "
        f"fournisseur nouveau : votre prix maximal est donc de {usd(ceil)}{u}. "
    )
    if filt:
        fragile = (
            ""
            if robust
            else (
                f"Attention, résultat fragile : avec une incertitude de ± {nf(uu * 100)} % sur les chiffres, votre prix pourrait dépasser le "
                "coût réel de l'importé. Faites confirmer les chiffres par l'entreprise. "
            )
        )
        above = (
            (
                f", alors qu'il est supérieur de {nf((pv_ / fob - 1) * 100)} % "
                f"{'aux honoraires affichés du prestataire étranger' if serv else 'au prix FOB affiché'}"
            )
            if fob > 0 and pv_ > fob
            else ""
        )
        tail = (
            f"{fragile}Votre prix de {usd(pv_)}{u}, décote comprise ({usd(tloc)}), laisse une marge de {usd(tco - tloc)} à l'entreprise{above}."
        )
    else:
        tail = f"Votre prix de {usd(pv_)}{u} est trop élevé : il faut le ramener sous {usd(ceil)}."
    report.append({"type": "paragraph", "tone": None if filt else "ko", "text": intro + tail})
    if report[-1]["tone"] is None:
        del report[-1]["tone"]

    report.append({"type": "heading", "text": "2. Votre courbe d'apprentissage"})
    if learn_known:
        report.append(
            {
                "type": "formula",
                "text": (
                    f"C(Q) = C₁ × Q⁻ᵇ, b = −log₂({nf2(r)}) = {nf2(b)} ; volume de rentabilité Qᵣ = (C₁ / P_vente)^(1/b) = "
                    f"{nf(jceil(qr))} unités cumulées"
                ),
            }
        )
        month_label = "Dès le départ" if m_r == 0 else ((f"Mois {nf(m_r)}" if m_r <= dur else "Non atteint") if m_r is not None else "-")
        kp = [
            {"label": f"unités par mois garanties par la commande ferme ({nf(big_v)} au total)", "value": vm, "unit": "unités/mois"},
            {
                "label": f"{month_label} : coût de production inférieur au prix de vente",
                "value": m_r if m_r is not None else 0,
                "unit": "mois",
                "tone": "ok" if learn_ok else "ko",
            },
            {"label": "pertes de démarrage à financer avant d'être rentable", "value": loss, "unit": "USD"},
        ]
        report.append({"type": "kpis", "items": kp})
        if learn_ok:
            report.append(
                {
                    "type": "paragraph",
                    "text": (
                        f"En fin de commande ferme, votre coût unitaire pourrait descendre vers {usd(cost_end)}{u}. Les pertes de démarrage "
                        "sont à "
                        "prévoir dans votre plan de financement (bourse, Cash-Flow Direct, apport du donneur d'ordres en co-incubation)."
                    ),
                }
            )
        else:
            report.append(
                {
                    "type": "paragraph",
                    "text": (
                        "Avec ce volume, votre coût ne passe pas sous votre prix pendant la commande ferme. Pistes : augmenter la part du "
                        "besoin "
                        "couverte, réduire le coût du pilote, ou revoir le procédé."
                    ),
                }
            )
        if vm > 0 and m_r and m_r > 0:
            mid = jmax(1, jround(dur / 2))
            mid_cost = cost(q0 + vm * mid)
            report.append(
                {
                    "type": "note",
                    "text": (
                        f"Point de contrôle à mi-parcours (mois {nf(mid)}) : votre coût unitaire devrait être d'environ {usd(mid_cost)}{u}. "
                        "S'il dépasse ce niveau de plus de 10 %, prévenez votre encadreur et l'entreprise : l'apprentissage est plus lent "
                        "que prévu."
                    ),
                }
            )
            mid_check = {"month": mid, "unitCost": mid_cost}
        report.append(_chart(cost, q0, jmax(q0 + big_v, (qr or q0) * 1.2, q0 * 2), pv_, tco, qr, q0 + big_v, ref))
    else:
        report.append(
            {
                "type": "note",
                "text": ("Renseignez votre coût de production actuel et un taux d'apprentissage inférieur à 100 % pour tracer la courbe."),
            }
        )

    report.append({"type": "heading", "text": "3. IVP opérationnel prévisionnel"})
    if cf > 0:
        report.append(
            {
                "type": "formula",
                "text": (
                    f"IVP = (S + F + R + E) / CF, avec CF = {kusd(cf)} et S = {kusd(s_val)} : {nf2(ivp_s)} + {nf2(ivp_f)} + {nf2(ivp_r)} + "
                    f"{nf2(ivp_e)} = {nf2(ivp)}"
                ),
            }
        )
        report.append(
            {
                "type": "note",
                "text": (
                    f"Indicateur complémentaire, hors fiscalité : (S + R + E) / CF = {nf2(ivp_s + ivp_r + ivp_e)}. Il neutralise la "
                    "composante F, qui augmente avec les impôts payés sans traduire une valeur créée ; le Jury Spécial reste juge du seuil."
                ),
            }
        )
        report.append(
            {
                "type": "gauge",
                "label": "Composition de l'IVP",
                "value": ivp,
                "threshold": thr,
                "max": jmax(ivp, thr) * 1.12,
                "segments": [
                    {"label": "S : salaires locaux", "value": ivp_s, "color": "blue"},
                    {"label": "F : fiscalité et cotisations", "value": ivp_f, "color": "navy"},
                    {"label": "R : R&D et Fonds Révolvant", "value": ivp_r, "color": "violet"},
                    {"label": "E : achats locaux", "value": ivp_e, "color": "malachite"},
                ],
            }
        )
        if not ivp_ok:
            miss = thr - ivp
            report.append(
                {
                    "type": "paragraph",
                    "tone": "ko",
                    "text": (
                        f"Il manque {nf2(miss)} point d'IVP, soit environ {kusd(miss * cf)} de valeur locale supplémentaire sur la commande "
                        ": par "
                        f"exemple {nf(jceil(miss * cf / jmax(1, n(s['sal'])) / dur))} emplois locaux de plus au salaire indiqué, ou davantage "
                        "d'intrants achetés à des MPME locales."
                    ),
                }
            )
        else:
            report.append(
                {
                    "type": "paragraph",
                    "tone": "ok",
                    "text": (
                        "Le seuil de recevabilité est atteint. Préparez les justificatifs de chaque variable : le Jury Spécial les "
                        "vérifie et peut "
                        "corriger le calcul lors de la soutenance."
                    ),
                }
            )
    else:
        report.append(
            {
                "type": "note",
                "text": ("Renseignez le besoin annuel de l'entreprise et la part couverte pour calculer le montant de la commande ferme (CF)."),
            }
        )

    report.append({"type": "heading", "text": "4. Ce que votre solution rapporte à l'entreprise"})
    report.append(
        {
            "type": "kpis",
            "items": [
                {
                    "label": f"économie par {s['unite'] or 'unité'} pour l'entreprise",
                    "value": gain_u,
                    "unit": "USD",
                    "tone": "ok" if gain_u > 0 else "ko",
                },
                {"label": "économie par an sur la part couverte", "value": gain_y, "unit": "USD"},
                {"label": f"économie totale sur {nf(dur)} mois de commande ferme", "value": gain_tot, "unit": "USD"},
            ],
        }
    )
    if bud > 0:
        if payback is not None:
            report.append(
                {
                    "type": "paragraph",
                    "text": (
                        f"Le budget de recherche demandé ({usd(bud)}{' sur ' + nf(n(s['rdur'])) + ' mois' if n(s['rdur']) > 0 else ''}) est "
                        "couvert "
                        f"par {nf1(payback)} an(s) d'économies. C'est l'argument à présenter à l'entreprise pour qu'elle co-finance votre "
                        "recherche "
                        "dans le cadre de la co-incubation."
                    ),
                }
            )
        else:
            report.append(
                {
                    "type": "paragraph",
                    "tone": "ko",
                    "text": (
                        "Au prix proposé, l'entreprise ne fait pas d'économie : elle n'a pas d'intérêt économique à financer la recherche. "
                        "Revoyez le "
                        "prix ou le procédé."
                    ),
                }
            )
    yrs = dur / 12
    f_rates = rates(finances)
    v_s = pv(tco * vol * part, yrs, finances, f_rates["gi"]) - pv(tloc * vol * part, yrs, finances, f_rates["gl"])
    rev_y = pv_ * vm * 12
    cdf = cdf_loss(rev_y, yrs, finances)
    if gain_y != 0:
        kp = [
            {
                "label": f"économie actualisée pour l'entreprise sur {nf(dur)} mois",
                "value": v_s,
                "unit": "USD",
                "tone": "ok" if v_s > 0 else "ko",
            }
        ]
        if cdf > 0:
            kp.append({"label": "perte de change actualisée de votre future MPME, payée en CDF fixe", "value": cdf, "unit": "USD", "tone": "ko"})
        report.append({"type": "kpis", "items": kp})
        report += cdf_advice(cdf, pv(rev_y, yrs, finances), finances)
        report.append({"type": "note", "text": fin_note(finances)})
    report.append(
        {
            "type": "note",
            "text": (
                "Valeurs prévisionnelles établies par le porteur de projet. Formules : TCO_import = P_FOB × (1 + Σf) pour un bien, "
                "TCO_service = "
                "H × (1 + Σg) + M pour un service, et règle P_local × (1 + décote de risque) ≤ TCO (doctrine du Livre Blanc GCL, chapitre "
                "9 bis, et "
                f"non norme légale) ; courbe d'apprentissage de Wright ; IVP opérationnel (S+F+R+E)/CF, seuil {nf2(thr)}, utilisé par le Jury "
                "Spécial. Outil méthodologique privé du Programme Génération Contenu Local ; base légale du volet recherche : Loi n° "
                "26/031 du "
                "6 août 2026. Les données de l'exemple sont fictives."
            ),
        }
    )
    rows = [
        ["TCO de référence (import ou prestataire étranger)", tco, "USD/unité"],
        ["Votre prix de vente", pv_, "USD/unité"],
        ["Votre prix, décote de risque comprise", tloc, "USD/unité"],
        ["Prix maximal acceptable", ceil, "USD/unité"],
        ["Résultat robuste", "oui" if robust else "non", ""],
        ["Volume de rentabilité", "" if qr is None else jceil(qr), "unités cumulées"],
        ["Mois de rentabilité", "" if m_r is None else m_r, ""],
        ["Pertes de démarrage", loss_start, "USD"],
        ["Commande ferme (CF)", cf, "USD"],
        ["IVP prévisionnel", ivp, ""],
        ["Économie par an pour l'entreprise", gain_y, "USD"],
        ["Économie actualisée sur la commande ferme", v_s, "USD"],
        ["Perte de change actualisée (CDF fixe)", cdf, "USD"],
        ["Conditions réunies", f"{met} sur 4", ""],
    ]
    results = {
        "nature": "serv" if serv else "bien",
        "referenceTco": tco,
        "price": pv_,
        "priceWithRisk": tloc,
        "maxPrice": ceil,
        "filterPassed": filt,
        "robust": robust,
        "breakEvenVolume": qr,
        "breakEvenMonth": m_r,
        "startupLosses": loss_start,
        "firmOrder": cf,
        "ivp": ivp,
        "ivpComponents": {"S": ivp_s, "F": ivp_f, "R": ivp_r, "E": ivp_e},
        "ivpExcludingTax": ivp_s + ivp_r + ivp_e,
        "midCheck": mid_check,
        "dutyBandF2": duty_band_f2(s),
        "ivpThreshold": thr,
        "ivpPassed": ivp_ok,
        "gainPerUnit": gain_u,
        "gainPerYear": gain_y,
        "gainTotal": gain_tot,
        "payback": payback,
        "discountedGain": v_s,
        "cdfLoss": cdf,
        "checks": [{"title": c["title"], "ok": c["ok"], "detail": c["detail"]} for c in checks],
        "conditionsMet": met,
    }
    return {"results": results, "rows": rows, "report": report}


def _chart(cost, q0, qmax, price, tco, qr, q_end, ref) -> dict:
    n0 = jmax(1, q0)
    lines = [
        {"label": "votre coût de production", "points": _round_points(learning_points(cost, q0, qmax)), "style": "solid", "color": "malachite"},
        {"label": f"prix plafond (TCO {ref})", "points": _round_points([[n0, tco], [qmax, tco]]), "style": "dashed", "color": "copper"},
        {"label": "votre prix de vente", "points": _round_points([[n0, price], [qmax, price]]), "style": "solid", "color": "navy"},
    ]
    markers = [{"x": _r(qr), "label": f"rentable dès {nf(jceil(qr))}"}] if qr and n0 < qr <= qmax else []
    bands = [{"from": _r(n0), "to": _r(q_end), "label": "commande ferme"}] if n0 < q_end <= qmax else []
    return {
        "type": "line-chart",
        "xLabel": "volume cumulé produit (unités)",
        "yLabel": "coût de production (USD)",
        "lines": lines,
        "markers": markers,
        "bands": bands,
    }
