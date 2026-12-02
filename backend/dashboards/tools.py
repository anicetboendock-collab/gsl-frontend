"""
Rubrique « Vos outils » de chaque tableau de bord (dossier des contenus v7.5, Partie C, p. 167 a 206).

Les textes (message d'accueil, glossaire, cartes et leurs sept rubriques) sont dans `tools_texts.py` et
`GLOSSARY` ci-dessous ; ce module y ajoute ce qui depend de la plateforme et de l'utilisateur :

- lien direct vers l'outil quand il existe sur la plateforme (calculateurs TCO et de viabilite, grille
  IVP-MPME, grille du plan de conformite, page publique /verifier, indicateurs nationaux) et fichiers de
  reference telechargeables (classeurs vierges, notes methodologiques) ; sinon la carte affiche
  « Outil en cours d'integration » (`integrated` faux) ;
- statut personnel quand il existe (derniere evaluation et classe, dossiers TCO enregistres) ;
- badge « Nouveau » pendant 30 jours apres la derniere modification de la carte (`UPDATED_ON`) ;
- regles d'affichage : chaque utilisateur ne voit que les outils de son profil ; les institutions
  « autorites » n'ont pas les outils d'achat (classeurs ISF et IIAC), reserves aux acheteurs publics.
"""

import datetime
import logging
from dataclasses import dataclass

from django.conf import settings
from django.utils import timezone

from accounts.models import User
from core.permissions import AuthContext
from dashboards import catalog
from dashboards.presentation import fill
from dashboards.spaces import Space
from dashboards.tools_texts import COMMON_RULE, RUBRIQUES, TOOL_CARDS, TOOLS_WELCOME

logger = logging.getLogger("dashboards")

TCO_INDICATIVE_NOTICE = "Outil indicatif, en attente de revue indépendante"
LIBRARY_FILE = "/api/v1/bibliotheque/code/{code}/fichier"
NEW_FOR_DAYS = 30
# Date de la version des textes de chaque carte : toute modification d'un outil, d'un seuil ou d'une regle
# d'acces est reportee dans la carte et cette date avancee (badge « Nouveau » pendant 30 jours).
DOSSIER_V75 = datetime.date(2026, 10, 30)
UPDATED_ON: dict[str, datetime.date] = {}

# Glossaire des sigles (affiche dans chaque tableau de bord), p. 168-169 : sigle, signification, ce que ca mesure, pour qui.
GLOSSARY: tuple[tuple[str, str, str, str], ...] = (
    (
        "TCO",
        "Total Cost of Ownership : coût total de possession",
        "Le coût réel, rendu site, d'un produit importé comparé au produit local (10 facteurs, dont pertes aux frontières, "
        "contrôle qualité, acompte, change)",
        "Acheteurs, MPME, étudiants, détenteurs de technologies",
    ),
    (
        "IVP",
        "Indice de Valeur Partagée = (S + F + R + E) / CF",
        "La part d'un contrat qui reste dans l'économie congolaise ; seuil recommandé : 0,65",
        "MPME, donneurs d'ordre, étudiants (section 9 du mémoire)",
    ),
    (
        "IVP-MPME",
        "Grille de diagnostic de la MPME (version 4)",
        "Le niveau de la MPME sur 100 points et 5 piliers ; classes A à D ; fonde l'Attestation GCL",
        "MPME, auditeurs, Jury Spécial",
    ),
    (
        "Score GCL",
        "Grille IVP : Plan de conformité au contenu local",
        "La conformité d'un grand donneur d'ordre sur 100 points (4 piliers de 25) ; fonde le Label Génération Contenu Local",
        "Donneurs d'ordre, auditeurs",
    ),
    (
        "ISF",
        "Indice de Solidité et de Fiabilité des sous-traitants",
        "La note d'un fournisseur sur 100 : conformité, finances, capacité, exécution, valeur locale",
        "Donneurs d'ordre et acheteurs publics",
    ),
    (
        "IIAC",
        "Matrice d'Intégration industrielle, d'Absorption et de Capacité",
        "Les achats qu'une entreprise peut localiser, combien et quand, sur trois ans",
        "Donneurs d'ordre et acheteurs publics",
    ),
    (
        "IIT",
        "Indice d'intégrité et de transparence (ancien « IIAC » anticorruption)",
        "Le risque de corruption, de prête-nom ou de fraude, sur 100 points ; agit comme un disjoncteur avant toute commande ferme",
        "Entreprises candidates ; auditeur indépendant",
    ),
    (
        "IAC",
        "Baromètre citoyen d'acceptabilité communautaire",
        "Ce que vivent les communautés riveraines d'un site, sur 100 points ; la classe de chaque site est publiée",
        "Riverains, donneurs d'ordre, autorités, public",
    ),
    (
        "RPR",
        "Registre GCL de la propriété réelle des MPME",
        "Qui possède réellement la MPME : chaîne de détention, part congolaise réelle, dividendes",
        "MPME, donneurs d'ordre, investisseurs",
    ),
    (
        "BDF",
        "Baromètre des fournisseurs",
        "La note que les MPME donnent anonymement à leurs grands clients : paiement, contrat, intégrité, accompagnement, dialogue",
        "MPME, donneurs d'ordre",
    ),
    (
        "QSP",
        "Questionnaire anonyme des salariés des MPME",
        "Ce que vivent les salariés : salaire à temps, contrat, CNSS, sécurité, formation, respect",
        "Salariés, auditeurs",
    ),
    (
        "FEQ",
        "Fiche annuelle environnement et qualité de la MPME",
        "Énergie, eau, déchets, CO2 du gazole, lots refusés, réclamations, durée de vie des produits",
        "MPME attestées",
    ),
    (
        "RUP",
        "Registre unique des plaintes et signalements",
        "Le nombre de plaintes, leur nature et les délais de réponse du Programme",
        "Tous ; bilan public anonymisé",
    ),
    (
        "SIM",
        "Classeur de suivi d'impact du Programme",
        "Ce que deviennent les bénéficiaires à 12, 24 et 36 mois : emplois, entreprises, importations remplacées, territoires",
        "Programme ; indicateurs agrégés pour tous",
    ),
    (
        "TRL",
        "Technology Readiness Level : niveau de maturité technologique (1 à 9) ; outil : Grille GCL-TRL-2026-01",
        "L'avancement d'une solution : TRL 5 au dépôt du mémoire, TRL 6 avant la commande ferme",
        "Étudiants, encadreurs, laboratoires, détenteurs de technologies",
    ),
    (
        "DTI",
        "Dossier technique d'industrialisation ; outil : Modèle et classeur GCL-DTI-2026-01",
        "Comment la solution sera produite ou délivrée de façon répétable, sûre et maîtrisée",
        "Étudiants, encadreurs, laboratoires, MPME",
    ),
)

# Sigles du glossaire concernes par chaque carte (le glossaire complet reste accessible depuis chacune).
SIGLES: dict[str, tuple[str, ...]] = {
    "viabilite": ("TCO",),
    "trl-dti": ("TRL", "DTI"),
    "rup": ("RUP",),
    "rup-bilan": ("RUP",),
    "ivp-mpme": ("IVP-MPME",),
    "rpr": ("RPR",),
    "tco-mpme": ("TCO",),
    "bdf": ("BDF",),
    "feq": ("FEQ",),
    "qsp": ("QSP",),
    "iit": ("IIT",),
    "isf-mpme": ("ISF",),
    "tco-donneur-ordre": ("TCO",),
    "iiac": ("IIAC",),
    "isf": ("ISF",),
    "score-gcl": ("Score GCL", "IVP"),
    "bdf-resultats": ("BDF",),
    "iac-resultats": ("IAC",),
    "confrontations": ("Score GCL", "BDF", "IAC"),
    "sim-laboratoire": ("SIM",),
    "sim": ("SIM",),
    "tco-detenteur": ("TCO",),
    "verification": ("IAC",),
    "iac-rapports": ("IAC",),
    "outils-achat": ("TCO", "ISF", "IIAC", "IIT"),
}

TCO_CARDS = ("viabilite", "tco-mpme", "tco-donneur-ordre", "tco-detenteur")
# Cartes reservees aux acheteurs publics dans le tableau de bord Institutions.
BUYER_ONLY = ("outils-achat",)


@dataclass(frozen=True)
class Download:
    label: str
    code: str  # code de bibliotheque (fichier protege) ou adresse d'un fichier public

    def json(self) -> dict:
        href = self.code if self.code.startswith("/") else LIBRARY_FILE.format(code=self.code)
        return {"label": self.label, "href": href}


NOTE_TCO = Download("Note méthodologique des calculateurs TCO (version 2026.10)", "note-methodologique-tco")
NOTE_TCO_PUBLIC = Download(
    "Note méthodologique des calculateurs TCO (version 2026.10)", catalog.public_file("Note_Methodologique_Calculateurs_TCO_GCL_v2026.10.pdf")
)
GRILLE_TRL = Download("Grille TRL (GCL-TRL-2026-01, Excel vierge)", "grille-trl")
MODELE_DTI = Download("Modèle de DTI (GCL-DTI-2026-01, Word)", "modele-dti")
CLASSEUR_DTI = Download("Classeur DTI (GCL-DTI-2026-01, Excel vierge)", "classeur-dti")
NOTE_ISF = Download(*catalog.NOTE_ISF)
NOTE_IIAC = Download(*catalog.NOTE_IIAC)
REGLEMENT_RPR = Download(
    "Règlement du Registre (GCL-RPR-2026-01)", catalog.public_file("Reglement_Registre_GCL_Propriete_Reelle_PME_GCL-RPR-2026-01.pdf")
)
DISPOSITIF_DMI = Download(
    "Dispositif de mesure, de suivi d'impact et de redevabilité (GCL-DMI-2026-01)",
    catalog.public_file("Dispositif_Mesure_Impact_GCL-DMI-2026-01.pdf"),
)
MANUEL_AUDIT = Download(
    "Manuel d'audit du diagnostic MPME (GCL-AUD-PME-2026-01)", catalog.public_file("Manuel_Audit_Diagnostic_PME_GCL-AUD-PME-2026-01.pdf")
)


@dataclass(frozen=True)
class Access:
    """Lien direct et fichiers d'une carte, pour un profil."""

    href: str = ""
    label: str = ""
    downloads: tuple[Download, ...] = ()
    # Role requis pour le lien direct (grille du plan de conformite : PRINCIPAL).
    role: str = ""


PCL_EVALUATIONS_HREF = "/tableau-de-bord/donneur-ordre/evaluations"

ACCESS: dict[tuple[str, str], Access] = {
    ("candidat", "viabilite"): Access("{base}/viabilite", "Ouvrir le calculateur"),
    ("candidat", "trl-dti"): Access(downloads=(GRILLE_TRL, MODELE_DTI, CLASSEUR_DTI)),
    ("encadreur", "viabilite"): Access("{base}/viabilite", "Consulter les simulations"),
    ("encadreur", "trl-dti"): Access(downloads=(GRILLE_TRL, MODELE_DTI, CLASSEUR_DTI)),
    ("laboratoire", "viabilite"): Access("{base}/viabilite", "Consulter les simulations"),
    ("laboratoire", "trl-dti"): Access(downloads=(GRILLE_TRL, MODELE_DTI, CLASSEUR_DTI)),
    ("detenteur", "tco-detenteur"): Access("{base}/tco", "Ouvrir le calculateur"),
    ("detenteur", "trl-dti"): Access(downloads=(GRILLE_TRL,)),
    ("detenteur", "rpr"): Access(downloads=(REGLEMENT_RPR,)),
    ("pme", "ivp-mpme"): Access(
        "{base}/evaluations",
        "Ouvrir mon diagnostic",
        downloads=(Download("Grille IVP-MPME (version 4, Excel vierge)", "classeur-ivp-mpme-v4"), MANUEL_AUDIT),
    ),
    ("pme", "tco-mpme"): Access("{base}/tco", "Ouvrir l'argumentaire"),
    ("pme", "rpr"): Access("{base}/propriete-reelle", "Ma déclaration au Registre", downloads=(REGLEMENT_RPR,)),
    ("pme", "bdf"): Access(downloads=(Download("Baromètre des fournisseurs (GCL-BDF-2026-01, Excel vierge)", "barometre-fournisseurs"),)),
    (
        "pme",
        "feq",
    ): Access(downloads=(Download("Fiche environnement et qualité (GCL-FEQ-2026-01, Excel vierge)", "fiche-environnement-qualite"),)),
    ("pme", "isf-mpme"): Access(downloads=(NOTE_ISF,)),
    ("donneur-ordre", "tco-donneur-ordre"): Access("{base}/tco", "Ouvrir le calculateur", downloads=(NOTE_TCO,)),
    ("donneur-ordre", "iiac"): Access(downloads=(Download("Classeur IIAC (GCL-IIAC-2026-01, Excel vierge)", "classeur-iiac"), NOTE_IIAC)),
    ("donneur-ordre", "isf"): Access(downloads=(Download("Classeur ISF (GCL-ISF-2026-01, Excel vierge)", "classeur-isf"), NOTE_ISF)),
    ("donneur-ordre", "score-gcl"): Access(
        PCL_EVALUATIONS_HREF,
        "Évaluer ma conformité",
        downloads=(Download("Classeur IVP : Plan de conformité (Excel vierge)", "classeur-pcl"),),
        role="PRINCIPAL",
    ),
    ("donneur-ordre", "rpr"): Access("{base}/propriete-reelle", "Consulter le Registre", downloads=(REGLEMENT_RPR,), role="PRINCIPAL"),
    # Rubrique « Signaler » (RUP) : ouvre la fenetre de signalement du tableau de bord ; Registre de la propriete reelle.
    ("candidat", "rup"): Access("{base}?signaler=1", "Signaler"),
    ("pme", "rup"): Access("{base}?signaler=1", "Signaler"),
    ("donneur-ordre", "rup"): Access("{base}?signaler=1", "Signaler"),
    ("encadreur", "rup"): Access("{base}?signaler=1", "Signaler"),
    ("laboratoire", "rup"): Access("{base}?signaler=1", "Signaler"),
    ("particulier", "rup"): Access("{base}?signaler=1", "Signaler"),
    ("parrain", "rup-bilan"): Access("{base}", "Voir le bilan anonymisé"),
    ("partenaire", "verification"): Access("/verifier", "Vérifier un document"),
    ("partenaire", "rpr"): Access(downloads=(REGLEMENT_RPR,)),
    ("partenaire", "sim"): Access(downloads=(DISPOSITIF_DMI,)),
    ("institution", "verification"): Access("/verifier", "Vérifier un document"),
    ("institution", "sim"): Access("{base}/indicateurs", "Voir les indicateurs nationaux", downloads=(DISPOSITIF_DMI,)),
    ("institution", "outils-achat"): Access(
        downloads=(
            Download("Classeur ISF (GCL-ISF-2026-01, Excel vierge)", "classeur-isf"),
            Download("Classeur IIAC (GCL-IIAC-2026-01, Excel vierge)", "classeur-iiac"),
            NOTE_TCO_PUBLIC,
            NOTE_ISF,
            NOTE_IIAC,
        )
    ),
    ("particulier", "verification"): Access("/verifier", "Vérifier un document"),
    ("particulier", "sim"): Access(downloads=(DISPOSITIF_DMI,)),
    ("parrain", "verification"): Access("/verifier", "Vérifier un document"),
    ("parrain", "sim"): Access(downloads=(DISPOSITIF_DMI,)),
}


TITLES_WITH_COLON = frozenset({"Outils d'achat des acheteurs publics : TCO, ISF, IIAC, IIT"})


def split_title(title: str) -> tuple[str, str | None]:
    """« Une carte par outil ... avec le sigle en titre et sa signification en sous-titre »."""
    # Le separateur « sigle : signification » remplace le tiret long du dossier ; ces deux-points-ci font partie du titre.
    if " : " in title and title not in TITLES_WITH_COLON:
        head, tail = title.split(" : ", 1)
        return head, tail
    return title, None


# --- Statut personnel -------------------------------------------------------------------------------------


def _fmt_date(value) -> str:
    return timezone.localtime(value).strftime("%d/%m/%Y") if isinstance(value, datetime.datetime) else value.strftime("%d/%m/%Y")


def _tco_status(user: User, tool: str) -> str | None:
    from tco.models import TcoDossier

    dossiers = TcoDossier.objects.filter(owner_id=user.id, tool=tool)
    count = dossiers.count()
    if not count:
        return None
    last = dossiers.order_by("-updated_at").first()
    return (
        f"{count} dossier{'s' if count > 1 else ''} enregistré{'s' if count > 1 else ''} ; dernière mise à jour le {_fmt_date(last.updated_at)}"
    )


def _evaluation_status(user: User, entity_kind: str, grid_code: str) -> str | None:
    from arbitrage.models import EvaluatedEntity

    entity = EvaluatedEntity.objects.filter(owner_id=user.id, kind=entity_kind).order_by("created_at").first()
    if entity is None:
        return None
    evaluation = entity.evaluations.filter(grid__code=grid_code).exclude(status="SUPERSEDED").order_by("-created_at").first()
    if evaluation is None:
        return None
    parts = [f"Dernière évaluation du {_fmt_date(evaluation.created_at)}"]
    if evaluation.status == "DRAFT":
        parts.append("en cours")
    else:
        if getattr(evaluation, "classification", None):
            parts.append(f"classe {evaluation.classification}")
        if evaluation.total_score is not None:
            score = f"{float(evaluation.total_score):.1f}".rstrip("0").rstrip(".").replace(".", ",")
            parts.append(f"{score}/100")
    return " : ".join([parts[0], ", ".join(parts[1:])]) if len(parts) > 1 else parts[0]


def personal_status(user: User, profile: str, code: str, roles) -> str | None:
    """Statut personnel affiche sur la carte quand il existe ; rien sinon (jamais de donnee d'un autre utilisateur)."""
    try:
        if code == "viabilite" and profile == "candidat":
            return _tco_status(user, "ETU")
        if code == "tco-mpme":
            return _tco_status(user, "PME")
        if code in ("tco-donneur-ordre", "tco-detenteur"):
            return _tco_status(user, "DO")
        if code == "ivp-mpme" and profile == "pme":
            return _evaluation_status(user, "SME", "IVP")
        if code == "score-gcl" and "PRINCIPAL" in roles:
            return _evaluation_status(user, "PRINCIPAL", "PCL")
    except Exception:  # module indisponible : la carte s'affiche sans statut
        logger.exception("Statut de l'outil %s indisponible", code)
    return None


# --- Rubrique ---------------------------------------------------------------------------------------------


def _profile_values(user: User, space: Space) -> dict:
    from dashboards.welcome import placeholders

    return placeholders(user, space)


def tool_cards(user: User, space: Space, roles, today: datetime.date | None = None) -> list[dict]:
    today = today or timezone.localdate()
    profile = space.profile
    buyer = profile != "institution" or catalog.institution_audience(user) == catalog.ACHETEUR
    cards = []
    for code, title, rows in TOOL_CARDS.get(profile, []):
        if code in BUYER_ONLY and not buyer:
            continue
        access = ACCESS.get((profile, code), Access())
        href = access.href.replace("{base}", space.base) if access.href and (not access.role or access.role in roles) else None
        # Registre de la propriete reelle ferme (production, avant adoption du reglement) : documents seulement.
        if code == "rpr" and not getattr(settings, "OWNERSHIP_REGISTRY_ENABLED", False):
            href = None
        downloads = [d.json() for d in access.downloads]
        updated = UPDATED_ON.get(code, DOSSIER_V75)
        heading, subtitle = split_title(title)
        cards.append(
            {
                "code": code,
                "title": heading,
                "subtitle": subtitle,
                "full_title": title,
                "rubriques": [{"label": label, "text": text} for label, text in zip(RUBRIQUES, rows, strict=True)],
                "sigles": list(SIGLES.get(code, ())),
                "href": href,
                "href_label": access.label or None if href else None,
                "downloads": downloads,
                "integrated": bool(href or downloads),
                "indicative_notice": TCO_INDICATIVE_NOTICE if code in TCO_CARDS else None,
                "status": personal_status(user, profile, code, roles),
                "updated_on": updated.isoformat(),
                "is_new": today < updated + datetime.timedelta(days=NEW_FOR_DAYS),
            }
        )
    return cards


def your_tools(auth: AuthContext, space: Space) -> dict:
    user = User.objects.select_related("company_profile").get(id=auth.user_id)
    welcome = TOOLS_WELCOME.get(space.profile)
    values = _profile_values(user, space)
    return {
        "space": space.code,
        "profile": space.profile,
        "welcome": ({"title": fill(welcome["title"], values), "paragraphs": welcome["paragraphs"], "rule": COMMON_RULE} if welcome else None),
        "glossary": [{"sigle": s, "meaning": m, "measures": w, "audience": a} for s, m, w, a in GLOSSARY],
        "cards": tool_cards(user, space, auth.roles),
    }
