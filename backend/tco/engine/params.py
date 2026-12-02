"""
Parametres de reference administres par le Programme GCL (versionnes en base).

`DEFAULT_PARAMS` reprend les valeurs codees en dur dans les calculateurs de reference en
vigueur (pack v3.1, version 2026.10) : il sert de repli si une cle manque. Les jeux
enregistres en base sont figes : v1 (migration 0003, premiers prototypes), v2 (migration
0005, deltas du pack v3.1). Le moteur ne lit
jamais ces valeurs directement : il recoit le jeu actif (`params`) a chaque calcul,
ce qui permet de les modifier sans changer le code (elles restent a confirmer
juridiquement).
"""

import copy

from tco.engine.jsnum import num_out

LIVRE_BLANC = "repère Livre Blanc"
INDICATIF = "repère indicatif GCL"

DEFAULT_PARAMS: dict = {
    # Surcouts de l'importation, en % du prix FOB (Livre Blanc GCL, chapitre 9 bis).
    "factors": [
        {"key": "f1", "label": "Fret international et assurance", "lo": 10, "hi": 15, "source": LIVRE_BLANC, "note": ""},
        {
            "key": "f2",
            "label": "Droits, taxes et redevances non récupérables",
            "lo": 15,
            "hi": 20,
            "source": LIVRE_BLANC,
            "note": "DDI, DGDA, OCC, OGEFREM ; TVA seulement si non récupérée",
        },
        {"key": "f3", "label": "Fret corridor jusqu'au site", "lo": 8, "hi": 12, "source": LIVRE_BLANC, "note": ""},
        {
            "key": "f4",
            "label": "Stock tampon : entreposage et manutention",
            "lo": 4,
            "hi": 6,
            "source": LIVRE_BLANC,
            "note": "coût physique du stock uniquement",
        },
        {
            "key": "f5",
            "label": "Argent immobilisé dans ce stock",
            "lo": 3,
            "hi": 5,
            "source": LIVRE_BLANC,
            "note": "coût financier du même stock, sans le compter deux fois",
        },
        {
            "key": "f6",
            "label": "Ruptures restantes malgré le stock",
            "lo": 2,
            "hi": 4,
            "source": LIVRE_BLANC,
            "note": "production perdue quand le stock ne suffit pas",
        },
        {
            "key": "f7",
            "label": "Pertes, avaries et attentes aux frontières",
            "lo": 1,
            "hi": 3,
            "source": INDICATIF,
            "note": "casse, vol, surestaries ; passage moyen à Kasumbalesa supérieur à 100 heures (TradeMark Africa, 2026)",
        },
        {
            "key": "f8",
            "label": "Contrôle qualité et lots refusés",
            "lo": 1,
            "hi": 2,
            "source": INDICATIF,
            "note": "inspection avant expédition et à l'arrivée, réexpéditions",
        },
        {
            "key": "f9",
            "label": "Argent versé avant l'expédition",
            "lo": 1,
            "hi": 3,
            "source": INDICATIF,
            "note": "acompte au fournisseur, distinct du stock",
        },
        {"key": "f10", "label": "Risque de change", "lo": 0, "hi": 3, "source": INDICATIF, "note": "0 si le prix est fixé en USD ou en CDF"},
    ],
    # Risques propres a une offre locale nouvelle, en % du prix local.
    "local_risks": [
        {
            "key": "r1",
            "label": "Retards de livraison",
            "lo": 1,
            "hi": 4,
            "source": INDICATIF,
            "note": "production perdue ou dépannage par import",
        },
        {
            "key": "r2",
            "label": "Qualité irrégulière et lots refusés",
            "lo": 1,
            "hi": 3,
            "source": INDICATIF,
            "note": "contrôles supplémentaires chez l'acheteur",
        },
        {
            "key": "r3",
            "label": "Capacité insuffisante",
            "lo": 0,
            "hi": 3,
            "source": INDICATIF,
            "note": "part du besoin à compléter par import en urgence",
        },
        {
            "key": "r4",
            "label": "Défaillance du fournisseur",
            "lo": 1,
            "hi": 4,
            "source": INDICATIF,
            "note": "faillite ou abandon : requalification d'un autre fournisseur",
        },
    ],
    # Seuil de recevabilite de l'IVP operationnel (Jury Special).
    "ivp_threshold": 0.65,
    # Coefficient de bonification IVP de la grille IVP-MPME, en %.
    "ivp_bonus_coefficient": 20,
    # Retenue sur prestataire non-resident, en % (a confirmer aupres de la DGI).
    "non_resident_withholding": 14,
    # Incertitude par defaut sur les surcouts et les risques, en +/- %.
    "default_uncertainty": 25,
    # Taux d'apprentissage par defaut d'une saisie vierge (loi de Wright), en % : 90 % depuis la v2026.10 (pack v3.1),
    # plus prudent pour une petite MPME ; les exemples gardent 85 %.
    "default_learning_rate": 90,
    # Decote de risque appliquee par l'acheteur a un nouveau fournisseur (onglet etudiants), en %.
    "etu_risk_discount": {"lo": 3, "hi": 8},
}

FACTOR_KEYS = [f"f{i}" for i in range(1, 11)]
RISK_KEYS = ["r1", "r2", "r3", "r4"]
SCALAR_KEYS = [
    "ivp_threshold",
    "ivp_bonus_coefficient",
    "non_resident_withholding",
    "default_uncertainty",
    "default_learning_rate",
]


def resolve(params: dict | None) -> dict:
    """Jeu complet : les cles absentes du jeu fourni reprennent la valeur par defaut."""
    out = copy.deepcopy(DEFAULT_PARAMS)
    if not params:
        return out
    for key in SCALAR_KEYS:
        if isinstance(params.get(key), int | float) and not isinstance(params.get(key), bool):
            out[key] = params[key]
    if isinstance(params.get("etu_risk_discount"), dict):
        out["etu_risk_discount"].update({k: v for k, v in params["etu_risk_discount"].items() if k in ("lo", "hi")})
    for group in ("factors", "local_risks"):
        given = {item.get("key"): item for item in params.get(group) or [] if isinstance(item, dict)}
        for item in out[group]:
            if item["key"] in given:
                item.update({k: v for k, v in given[item["key"]].items() if k in ("label", "lo", "hi", "source", "note")})
    return out


def factor_map(params: dict) -> dict:
    return {f["key"]: f for f in params["factors"]}


def midpoint(item: dict):
    return num_out((float(item["lo"]) + float(item["hi"])) / 2)
