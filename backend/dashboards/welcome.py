"""
Messages de bienvenue des tableaux de bord (dossier des contenus v7.5 du 30 octobre 2026, Partie C,
p. 141 a 152 ; v1.8 et v3.1 auparavant) et messages de presentation (`presentation`).

- Message de premiere connexion : texte du dossier a l'identique, elements entre accolades
  remplis par la plateforme ; affiche une seule fois par utilisateur et par espace
  (`WelcomeState`), puis accessible par « Revoir le message de bienvenue ».
- Message des connexions suivantes : court, calcule a partir de l'etat reel de l'utilisateur
  par un moteur de regles propre a chaque espace, qui renvoie l'etape actuelle, l'action
  attendue et le lien vers la page ou l'accomplir.
"""

import datetime
import logging
from dataclasses import dataclass

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone

from accounts.models import User
from core import cellule_ecoute
from core.permissions import AuthContext
from dashboards import catalog
from dashboards.documents import TO_SUBMIT, piece_states
from dashboards.models import PieceStatus, WelcomeState
from dashboards.presentation import fill, presentation_message
from dashboards.spaces import Space
from documents.official import company_name_of

logger = logging.getLogger("dashboards")

# Pages des detenteurs de technologies creees par l'espace /detenteur.
DETENTEUR_TECHNOLOGY_HREF = "/detenteur/technologie"
DETENTEUR_PROBLEMS_HREF = "/detenteur/verrous"
DETENTEUR_NDA_HREF = "/detenteur/accord-confidentialite"

# Cellule d'ecoute du Programme (note GCL-SITE-2026-11-SM) : numero dedie, WhatsApp 24 h/24.
_ECOUTE = f"{cellule_ecoute.PHONE}, {cellule_ecoute.PHONE_INTL} · {cellule_ecoute.EMAIL}"

FIRST_LOGIN = {
    "candidat": {
        "title": "Bienvenue dans Génération Contenu Local, {prenom} !",
        "paragraphs": [
            "Vous venez de faire un pas que beaucoup n'osent pas faire : croire que votre recherche peut devenir une entreprise.",
            "Ici, votre mémoire n'est pas un simple exercice pour obtenir un diplôme. Il peut répondre à un besoin réel d'une "
            "entreprise congolaise, devenir un prototype, puis une MPME qui produit au pays ce que nous achetons aujourd'hui ailleurs.",
            "Nous vous le disons dès aujourd'hui : ici, vous avez une obligation de résultats. Chaque étape a une échéance, votre "
            "bourse est versée au fil des livrables validés, et votre projet sera jugé par le Jury Spécial sur des preuves : un "
            "prototype qui fonctionne, un niveau de maturité technologique (TRL) atteint, une solution qu'une entreprise accepte "
            "d'acheter. Les bonnes intentions ne suffiront pas ; seuls les résultats comptent.",
            "Le chemin ne sera pas facile. Il y aura des essais qui échouent, des délais serrés, des moments de doute, de fatigue et "
            "parfois de découragement. Nous le savons, et c'est pourquoi nous mettons à votre service tous les moyens nécessaires à "
            "votre réussite : votre directeur de mémoire et votre tuteur en entreprise, l'accès aux laboratoires partenaires, votre "
            "bourse, les bootcamps, les guides et les outils de la plateforme, et l'équipe de l'Incubateur.",
            "Vous disposez aussi d'une cellule d'écoute en santé mentale : des psychologues et des assistants sociaux vous écoutent "
            f"24 h/24 sur WhatsApp, gratuitement et en toute confidentialité ({_ECOUTE}). Ce que "
            "vous leur confiez n'a aucun lien avec votre évaluation ni avec votre bourse. Demander de l'aide n'est pas un aveu de "
            "faiblesse : c'est une décision de chercheur.",
            "Dans la rubrique « Vos outils », vous trouverez le calculateur de viabilité, les grille TRL et modèle de DTI de votre "
            "mémoire, l'évaluation anonyme de votre encadrement et la rubrique « Signaler » : pour chacun, ce qu'il mesure, qui voit "
            "vos résultats et à quoi il vous sert.",
        ],
        "steps": [
            "Complétez votre profil : filière, université, domaines d'intérêt.",
            "Explorez les verrous : les besoins réels exprimés par les entreprises dans votre filière.",
            "Lisez vos trois guides : « Les marchés qui vous attendent », « Les obstacles qui vous attendent » et le Guide de "
            "l'étudiant-chercheur.",
            "Choisissez votre sujet et invitez votre encadreur à vous rejoindre sur la plateforme.",
        ],
        "closing": "De l'université à chef d'entreprise : fini le « J'ai l'honneur de solliciter un emploi ».",
        "buttons": [("Compléter mon profil", "{base}/profil"), ("Explorer les verrous", "{base}/problematiques")],
    },
    "pme": {
        "title": "Bienvenue dans Génération Contenu Local, {entreprise} !",
        "paragraphs": [
            "Votre entreprise rejoint un réseau de MPME congolaises qui veulent devenir les fournisseurs des grandes entreprises du pays.",
            "Micro-entreprise, petite ou moyenne entreprise ou start-up : le Parcours s'adapte à votre taille et à votre stade de "
            "développement. Si votre entreprise vient de naître, notamment d'un mémoire-projet d'entreprise ou du Bootcamp industriel "
            "NMVF, vous bénéficiez d'un accompagnement au démarrage : structuration juridique, propriété réelle dès la création, "
            "premier client, protection de votre propriété intellectuelle et préparation aux financements.",
            "Les donneurs d'ordre cherchent des entreprises congolaises réelles, conformes et fiables. Le Parcours MPME, entièrement "
            "gratuit, vous aide à le devenir et à le prouver : diagnostic, mise à niveau, Attestation GCL et accompagnement pour "
            "intégrer les circuits fournisseurs des grandes entreprises.",
            "Chaque étape franchie vous rapproche des marchés. Nous avançons avec vous, à votre rythme.",
            "Dans la rubrique « Vos outils », vous trouverez la Grille IVP-MPME, le Registre de la propriété réelle (RPR), "
            "l'argumentaire TCO, le Baromètre des fournisseurs (BDF), la Fiche environnement et qualité (FEQ) et l'Indice "
            "d'intégrité (IIT) : pour chacun, ce qu'il mesure, qui le remplit, qui voit vos résultats et à quoi il vous sert.",
        ],
        "steps": [
            "Complétez la fiche de votre entreprise : activité, capacités, références, documents légaux.",
            "Lancez votre diagnostic IVP-MPME pour connaître votre classe et vos points forts.",
            "Consultez les verrous de votre secteur : les produits et services que les entreprises veulent acheter localement.",
            "Préparez votre argumentaire TCO pour montrer à vos clients ce que votre offre leur fait économiser.",
        ],
        "closing": "Produire ici ce que nous achetons ailleurs.",
        "buttons": [("Compléter ma fiche", "{base}#fiche-entreprise"), ("Lancer mon diagnostic", "{base}/evaluations")],
    },
    "donneur-ordre": {
        "title": "Bienvenue dans Génération Contenu Local, {entreprise} !",
        "paragraphs": [
            "Merci de rejoindre le Programme. Votre engagement est décisif : sans le besoin exprimé par une entreprise, aucun "
            "chercheur ne trouve son sujet et aucune MPME ne trouve son marché.",
            "Ce tableau de bord vous aide à transformer vos obligations de contenu local en avantage : identifier ce que vous "
            "pourriez acheter localement, comparer vos achats sur leur coût réel, mesurer votre progression et faire émerger les "
            "fournisseurs congolais dont vous avez besoin.",
            "Toutes les informations que vous nous confiez sont traitées de manière confidentielle.",
            "Dans la rubrique « Vos outils », vous trouverez le calculateur TCO, la Matrice IIAC, le Classeur ISF, la grille du Score "
            "GCL qui fonde le Label, l'Indice d'intégrité (IIT) et vos résultats aux deux baromètres (BDF et IAC) : pour chacun, ce "
            "qu'il mesure, qui le remplit et qui voit quoi.",
        ],
        "steps": [
            "Complétez le profil de votre entreprise et désignez vos interlocuteurs : achats, contenu local, technique.",
            "Déposez vos premiers verrous : les produits ou services que vous importez et que vous accepteriez d'acheter localement.",
            "Évaluez votre plan de conformité au contenu local avec notre grille.",
            "Découvrez les MPME déjà évaluées dans vos catégories d'achat.",
        ],
        "closing": "De la responsabilité à la performance.",
        "buttons": [("Déposer un verrou", "{base}/problematiques/nouvelle"), ("Évaluer ma conformité", "PCL")],
    },
    "encadreur": {
        "title": "Bienvenue dans Génération Contenu Local, Professeur {nom} !",
        "paragraphs": [
            "Derrière chaque projet qui réussit, il y a un encadreur qui a cru en un étudiant et l'a guidé avec exigence.",
            "Votre rôle est central dans la Triade d'Innovation : vous aidez vos étudiants à transformer un besoin réel d'entreprise "
            "en un projet de recherche rigoureux, jusqu'au prototype et devant le Jury Spécial.",
            "Ce tableau de bord vous permet de suivre vos étudiants, de valider leurs étapes et d'échanger avec les laboratoires et "
            "les entreprises.",
            "Le Programme attend de chaque Triade d'innovation une obligation de résultats : des étapes validées dans les délais, un "
            "prototype évalué sur l'échelle de maturité technologique (TRL) et une solution défendue sur preuves devant le Jury "
            "Spécial. Votre validation conditionne le versement des tranches de bourse de vos étudiants ; votre exigence fait leur "
            "réussite.",
            "Le chemin ne sera pas facile, ni pour vos étudiants ni pour vous : l'enseignement, l'encadrement et les attentes de "
            "l'entreprise se cumulent. Nous mettons à votre service tous les moyens nécessaires : le Manuel de méthodologie, la "
            "grille TRL et le modèle de DTI, l'accès aux laboratoires partenaires, le tuteur en entreprise et l'appui de l'Incubateur.",
            "La cellule d'écoute en santé mentale du Programme vous est ouverte, comme à vos étudiants : psychologues et assistants "
            f"sociaux, 24 h/24 sur WhatsApp, en toute confidentialité ({_ECOUTE}). Si vous voyez "
            "l'un de vos étudiants en difficulté, orientez-le vers elle ; vous pouvez aussi l'appeler pour demander conseil.",
            "Dans la rubrique « Vos outils », vous trouverez le calculateur de viabilité de vos étudiants, les grille TRL et modèle de "
            "DTI et la moyenne anonyme de l'évaluation de votre encadrement.",
        ],
        "steps": [
            "Complétez votre profil : grade, institution, domaines d'expertise.",
            "Acceptez les invitations de vos étudiants ou proposez des sujets issus des verrous.",
            "Consultez le Manuel de méthodologie du mémoire-projet d'entreprise.",
            "Indiquez le laboratoire avec lequel vous travaillez.",
        ],
        "closing": "Derrière chaque bâtisseur, un encadreur.",
        "buttons": [("Compléter mon profil", "{base}/profil"), ("Voir mes étudiants", "{base}/encadrements")],
    },
    "laboratoire": {
        "title": "Bienvenue dans Génération Contenu Local, {laboratoire} !",
        "paragraphs": [
            "Les idées ne deviennent des produits qu'en passant par le laboratoire. Votre équipement, vos méthodes et votre "
            "expérience sont indispensables aux projets du Programme.",
            "En rejoignant la Triade d'Innovation, votre laboratoire accueille des étudiants-chercheurs, travaille sur des besoins "
            "réels d'entreprises et contribue à la naissance d'une industrie congolaise fondée sur la science.",
            "Ce tableau de bord vous permet de présenter vos capacités, de recevoir des projets et de suivre les travaux qui vous sont confiés.",
            "Les projets que vous accueillez sont soumis à une obligation de résultats : des essais réalisés dans les délais "
            "convenus, des rapports déposés à chaque jalon et des mesures fiables, qui permettent d'évaluer chaque solution sur "
            "l'échelle de maturité technologique (TRL) et au Jury Spécial de juger sur preuves.",
            "Le chemin ne sera pas facile : vos équipements et vos équipes sont souvent sollicités au-delà de leurs capacités. Nous "
            "mettons à votre service tous les moyens nécessaires : la prise en charge des analyses commandées par le Programme, la "
            "mise en relation avec les entreprises, la valorisation de vos capacités et l'appui de l'Incubateur.",
            "La cellule d'écoute en santé mentale du Programme est à la disposition de vos chercheurs, de vos techniciens et des "
            "étudiants-chercheurs que vous accueillez : psychologues et assistants sociaux, 24 h/24 sur WhatsApp, en toute "
            f"confidentialité ({_ECOUTE}).",
            "Dans la rubrique « Vos outils », vous trouverez le calculateur de viabilité des projets accueillis, les grille TRL et "
            "modèle de DTI et les indicateurs agrégés de votre laboratoire.",
        ],
        "steps": [
            "Complétez la fiche de votre laboratoire : équipements, domaines, capacités d'accueil.",
            "Indiquez les analyses et essais que vous pouvez réaliser.",
            "Consultez les verrous qui correspondent à vos domaines.",
            "Associez vos chercheurs et encadreurs à votre fiche.",
        ],
        "closing": "Produire ici ce que nous achetons ailleurs.",
        "buttons": [("Compléter ma fiche", "{base}/profil"), ("Voir les verrous de mes domaines", "{base}/verrous")],
    },
    "detenteur": {
        "title": "Bienvenue dans Génération Contenu Local, {nom_detenteur} !",
        "paragraphs": [
            "Merci de votre intérêt pour la République démocratique du Congo. Votre technologie a fait ses preuves ailleurs ; elle "
            "peut maintenant être produite ici, sous licence, par une entreprise congolaise.",
            "Le Guichet de transfert de technologie vous met en relation avec des besoins industriels réels et avec des MPME capables "
            "de produire, dans un cadre conforme à la réglementation congolaise. Les conditions de chaque transfert sont définies au "
            "cas par cas.",
            "Toutes les informations techniques que vous nous confiez sont traitées de manière confidentielle.",
            "Dans la rubrique « Vos outils », vous trouverez le calculateur TCO de production locale, la grille TRL et l'accès au "
            "Registre de la propriété réelle de vos futurs licenciés.",
        ],
        "steps": [
            "Complétez votre profil et celui de votre organisation.",
            "Présentez votre technologie : maturité, applications, références industrielles.",
            "Consultez les verrous des entreprises congolaises qui pourraient en avoir besoin.",
            "Indiquez vos conditions de licence et de transfert.",
        ],
        "closing": "Votre technologie, produite au Congo, par des Congolais.",
        "buttons": [("Présenter ma technologie", DETENTEUR_TECHNOLOGY_HREF), ("Consulter les verrous", DETENTEUR_PROBLEMS_HREF)],
    },
    # Dossier v7.5 : profils Particuliers et Parrains (roles crees par un autre lot ; pages de l'espace a confirmer).
    "particulier": {
        "title": "Bienvenue dans Génération Contenu Local, {prenom} !",
        "paragraphs": [
            "Vous n'êtes ni étudiant, ni chef d'entreprise, ni représentant d'une institution, et pourtant vous avez votre place ici. "
            "Le contenu local est l'affaire de chaque Congolais, au pays comme dans la diaspora.",
            "Selon ce que vous avez choisi, cet espace vous permet de soutenir la recherche congolaise par un don, de présenter un "
            "projet d'entreprise avec votre communauté de foi, d'être orienté vers le bon parcours si vous avez une idée, de mettre "
            "vos compétences au service des jeunes, ou d'accompagner votre enfant dans le Guichet Adolescent.",
            "Vos informations personnelles sont traitées de manière confidentielle et ne sont jamais publiées sans votre accord.",
            "Dans la rubrique « Vos outils », vous pouvez vérifier les Attestations et les Labels, consulter les indicateurs d'impact "
            "du Programme et signaler un problème.",
        ],
        "steps": [
            "Complétez votre profil et choisissez vos usages : don, Foi et Prospérité, idée de projet, mentorat, parent ou tuteur.",
            "Lisez la brochure « De l'auditoire à l'usine » et la synthèse du Plan stratégique.",
            "Selon votre usage : faire un don, déposer votre projet, présenter votre idée, proposer vos compétences ou autoriser la "
            "participation de votre enfant.",
            "Activez vos notifications pour suivre vos dons, votre projet ou votre mentorat.",
        ],
        "closing": "Le contenu local, l'affaire de chaque Congolais.",
        "buttons": [("Compléter mon profil", "{base}/profil"), ("Choisir mes usages", "{base}/profil#usages")],
    },
    "parrain": {
        "title": "Bienvenue dans le Collège des Parrains, {titre_nom}.",
        "paragraphs": [
            "Merci d'avoir accepté de mettre votre crédit moral et votre réseau au service de Génération Contenu Local. Votre "
            "engagement aide le Programme à durer au-delà des circonstances et à rester fidèle à sa mission.",
            "Cet espace vous permet de suivre le Programme, de préparer les réunions du Collège, de rendre compte de vos actions sur "
            "vos fronts d'engagement et de gérer vos déclarations et vos frais.",
            "Conformément à la Charte du Collège, vous n'avez accès à aucun dossier individuel : cette règle protège les personnes "
            "accompagnées comme elle vous protège vous-même.",
            "Dans la rubrique « Vos outils », vous trouverez les indicateurs d'impact du Programme et le bilan anonymisé des plaintes "
            "et signalements.",
        ],
        "steps": [
            "Vérifiez votre profil et vos fronts d'engagement.",
            "Signez en ligne l'acte d'acceptation et les actes d'engagement des politiques de tolérance zéro.",
            "Déposez votre déclaration d'intérêts.",
            "Consultez l'agenda de la prochaine réunion du Collège.",
        ],
        "closing": "Ouvrir les portes, jamais les forcer.",
        "buttons": [("Compléter mon profil", "{base}/profil"), ("Déclarer mes intérêts", "{base}/documents")],
    },
}

PCL_EVALUATIONS_HREF = "/tableau-de-bord/donneur-ordre/evaluations"


@dataclass
class Next:
    """Etape actuelle, action attendue (facultative pour les espaces a « information prioritaire ») et lien."""

    stage: str
    action: str | None
    href: str
    label: str


# --- Noms --------------------------------------------------------------------------------------------------


def first_name(user: User) -> str:
    return (user.full_name or "").split(" ")[0] or user.full_name


PROFESSOR_PREFIXES = {"pr", "pr.", "prof", "prof.", "professeur", "dr", "dr.", "docteur"}


def family_name(user: User) -> str:
    words = [w for w in (user.full_name or "").split() if w.lower() not in PROFESSOR_PREFIXES]
    if len(words) <= 1:
        return words[0] if words else user.full_name
    return " ".join(words[1:])


def laboratory_of(user: User):
    from research.models import ResearchCenterMember

    member = ResearchCenterMember.objects.select_related("center").filter(user_id=user.id).order_by("created_at").first()
    return member.center if member else None


def holder_display_name(user: User) -> str:
    """{Nom} du detenteur : son organisation si elle est connue (fiche detenteur), sinon son nom."""
    try:
        from technologies.models import TechHolderProfile

        profile = TechHolderProfile.objects.filter(user_id=user.id).first()
        if profile and profile.organization:
            return profile.organization
    except Exception:  # module technologies indisponible
        logger.exception("Profil du detenteur indisponible")
    return user.full_name


def placeholders(user: User, space: Space) -> dict:
    values = {"prenom": first_name(user), "nom": family_name(user)}
    if space.welcome in ("pme", "donneur-ordre"):
        values["entreprise"] = company_name_of(user) or user.full_name
    if space.welcome == "laboratoire":
        center = laboratory_of(user)
        values["laboratoire"] = center.name if center else user.full_name
    if space.welcome == "detenteur":
        values["nom_detenteur"] = holder_display_name(user)
    if space.profile == "partenaire":
        values["partenaire"] = partner_display_name(user)
    if space.profile == "institution":
        values["institution"] = company_name_of(user) or user.full_name
    if space.profile == "parrain":
        # {Titre} {Nom} : le titre fait partie du nom enregistre par l'equipe du Programme (« Mgr … », « Pr … »).
        values["titre_nom"] = user.full_name
    return values


def partner_display_name(user: User) -> str:
    """{Nom du partenaire} : organisation du profil partenaire, sinon le nom du compte."""
    from accounts.models import PartnerProfile

    profile = PartnerProfile.objects.filter(user_id=user.id).first()
    return (profile.organization_name if profile and profile.organization_name else "") or user.full_name


# --- Message de premiere connexion -------------------------------------------------------------------------


def first_login_message(user: User, space: Space, roles) -> dict | None:
    """None pour un espace sans message de bienvenue dans le dossier (partenaires, institutions)."""
    if not space.welcome:
        return None
    text = FIRST_LOGIN[space.welcome]
    values = placeholders(user, space)
    buttons = []
    for label, href in text["buttons"]:
        if href == "PCL":
            # La grille du plan de conformite est un outil du donneur d'ordre (moteur d'arbitrage).
            if "PRINCIPAL" not in roles:
                continue
            href = PCL_EVALUATIONS_HREF
        buttons.append({"label": label, "href": href.replace("{base}", space.base)})
    return {
        "title": fill(text["title"], values),
        "paragraphs": text["paragraphs"],
        "steps_intro": "Pour bien commencer :",
        "steps": text["steps"],
        "closing": text["closing"],
        "buttons": buttons,
    }


# --- Moteur de regles des connexions suivantes ---------------------------------------------------------------


def _pct(filled: int, total: int) -> int:
    return round(100 * filled / total) if total else 100


def _completeness(obj, fields: list[tuple[str, str]]) -> tuple[int, str | None]:
    """(pourcentage, action du premier champ manquant)."""
    missing = []
    for name, action in fields:
        value = getattr(obj, name, None) if obj is not None else None
        if value in (None, "", [], {}):
            missing.append(action)
    return _pct(len(fields) - len(missing), len(fields)), (missing[0] if missing else None)


def _pieces(user: User, space: Space) -> list[dict]:
    try:
        return piece_states(user, space)
    except Exception:
        logger.exception("Pieces indisponibles")
        return []


def _correction(pieces: list[dict]) -> dict | None:
    return next((p for p in pieces if p["status"] == PieceStatus.CORRECTION), None)


def _status_of(pieces: list[dict], code: str) -> str | None:
    piece = next((p for p in pieces if p["code"] == code), None)
    return piece["status"] if piece else None


STUDENT_FIELDS = [
    ("university_id", "indiquer votre université"),
    ("faculty", "indiquer votre faculté"),
    ("program", "indiquer votre filière"),
    ("level", "indiquer votre niveau d'études"),
    ("skills", "indiquer vos domaines d'intérêt"),
    ("bio", "présenter votre parcours en quelques lignes"),
]
RESEARCHER_FIELDS = [
    ("institution", "indiquer votre institution"),
    ("research_domains", "indiquer votre domaine de recherche"),
    ("grade", "indiquer votre grade"),
    ("highest_degree", "indiquer votre diplôme le plus élevé"),
    ("bio", "présenter votre parcours en quelques lignes"),
]
MENTOR_FIELDS = [
    ("title", "indiquer votre grade"),
    ("organization", "indiquer votre institution"),
    ("department", "indiquer votre département"),
    ("expertise_areas", "indiquer vos domaines d'expertise"),
]
CENTER_FIELDS = [
    ("acronym", "indiquer le sigle de votre laboratoire"),
    ("university_id", "indiquer votre institution de tutelle"),
    ("city", "indiquer votre ville"),
    ("province", "indiquer votre province"),
    ("contact_email", "indiquer une adresse de contact"),
    ("description", "présenter vos domaines et capacités d'accueil"),
]


def _profile_completeness(user: User, space: Space) -> tuple[int, str | None]:
    if space.code == "chercheur":
        return _completeness(getattr(user, "researcher_profile", None), RESEARCHER_FIELDS)
    return _completeness(getattr(user, "student_profile", None), STUDENT_FIELDS)


def _registration_next(user: User, kind: str) -> Next | None:
    """« Compléter ma fiche d'enregistrement » tant que la fiche du profil n'est pas soumise (ou si elle est ajournée)."""
    try:
        from registration.services import next_step, roles_of
    except ImportError:  # module des fiches absent
        return None
    step = next_step(user.id, kind, roles_of(user.id))
    return Next(*step) if step else None


def _current_endorsement(application, kind: str):
    return application.endorsements.filter(kind=kind).exclude(status="CANCELLED").select_related("user").order_by("-created_at").first()


def rules_candidat(user: User, space: Space) -> Next:
    from applications.models import Application

    base = space.base
    # Dossier de suivi ouvert (convention signee) : l'etape est celle des livrables (followup.welcome).
    from followup.welcome import scholar_step

    step = scholar_step(user, base)
    if step:
        return Next(*step)
    pieces = _pieces(user, space)
    correction = _correction(pieces)
    if correction:
        return Next(f"votre pièce « {correction['label']} » est à corriger", "la déposer à nouveau", f"{base}/documents", "Mes documents")
    fiche = _registration_next(user, "ETUDIANT")
    if fiche:
        return fiche
    applications = list(Application.objects.filter(user_id=user.id).select_related("problem").order_by("-created_at"))
    active = [a for a in applications if a.status != "REJECTED"]
    pct, missing = _profile_completeness(user, space)
    if not active and pct < 100 and missing:
        return Next(f"votre profil est complet à {pct} %", missing, f"{base}/profil", "Compléter mon profil")
    if not active:
        stage = "votre candidature n'a pas été retenue" if applications else "vous n'avez pas encore choisi votre sujet"
        return Next(stage, "explorer les verrous et choisir votre sujet", f"{base}/problematiques", "Explorer les verrous")
    app = active[0]
    app_href = f"{base}/candidatures/{app.id}"
    if app.status == "DRAFT":
        supervisor = _current_endorsement(app, "SUPERVISOR")
        if supervisor is None:
            return Next(
                "votre candidature est en préparation",
                "inviter votre encadreur à vous rejoindre sur la plateforme",
                app_href,
                "Ouvrir ma candidature",
            )
        if supervisor.status == "PENDING":
            return Next(
                "votre candidature attend l'accord de votre encadreur",
                "suivre sa réponse depuis votre candidature",
                app_href,
                "Ouvrir ma candidature",
            )
        if supervisor.status == "DECLINED":
            return Next("votre encadreur a décliné votre demande", "choisir un autre encadreur", app_href, "Ouvrir ma candidature")
        return Next("votre candidature est prête", "la soumettre", app_href, "Ouvrir ma candidature")
    if app.status in ("SUBMITTED", "UNDER_REVIEW"):
        if _status_of(pieces, "plan-recherche") == TO_SUBMIT:
            return Next(
                "votre candidature est en cours d'examen",
                "préparer votre plan de recherche avec le modèle D1",
                f"{base}/documents",
                "Mes documents",
            )
        return Next("votre candidature est en cours d'examen", "suivre son examen", app_href, "Ouvrir ma candidature")
    if app.status == "INCOMPLETE":
        return Next("votre candidature est incomplète", "la compléter", app_href, "Ouvrir ma candidature")
    # Candidature validee : le sujet est retenu.
    if _status_of(pieces, "plan-recherche") == TO_SUBMIT:
        return Next(
            "votre sujet est validé",
            "déposer votre plan de recherche avant votre rencontre avec l'encadreur",
            f"{base}/documents",
            "Mes documents",
        )
    from tco.models import TcoDossier

    dossier = TcoDossier.objects.filter(owner_id=user.id, tool="ETU", application_id=app.id).order_by("-updated_at").first()
    if dossier is None:
        return Next(
            "votre plan de recherche est déposé",
            "estimer l'intérêt économique de votre solution avec le calculateur de viabilité",
            f"{base}/viabilite",
            "Calculateur de viabilité",
        )
    dossier_href = f"{base}/viabilite/{dossier.id}"
    if dossier.status == "CHANGES_REQUESTED":
        return Next("le Jury Spécial demande une correction de votre fiche de viabilité", "la corriger", dossier_href, "Ouvrir ma fiche")
    if dossier.status == "DRAFT":
        return Next(
            "votre fiche de viabilité est en préparation", "la compléter et la soumettre au Jury Spécial", dossier_href, "Ouvrir ma fiche"
        )
    return Next("votre dossier est prêt pour le Jury Spécial", "préparer votre soutenance", dossier_href, "Ouvrir ma fiche")


def _score(evaluation) -> str:
    value = evaluation.total_score
    if value is None:
        return "-"
    text = f"{float(value):.1f}".rstrip("0").rstrip(".")
    return text.replace(".", ",")


def _latest_evaluation(entity, grid_code: str):
    if entity is None:
        return None
    return entity.evaluations.filter(grid__code=grid_code).exclude(status="SUPERSEDED").order_by("-created_at").first()


def _matching_problems(sector: str) -> int:
    from problems.models import Problem

    since = timezone.now() - datetime.timedelta(days=30)
    words = [w for w in sector.replace("&", " ").replace(",", " ").split() if len(w) >= 4]
    if not words:
        return 0
    match = Q()
    for word in words:
        match |= Q(guichet__name__icontains=word) | Q(title__icontains=word) | Q(description__icontains=word)
    return Problem.objects.filter(match, status="PUBLISHED", confidentiality="PUBLIC", created_at__gte=since).count()


def rules_pme(user: User, space: Space) -> Next:
    from arbitrage.models import EvaluatedEntity

    base = space.base
    entity = EvaluatedEntity.objects.filter(owner_id=user.id, kind="SME").order_by("created_at").first()
    if entity is None:
        return Next(
            "la fiche de votre entreprise reste à créer",
            "compléter la fiche de votre entreprise",
            f"{base}#fiche-entreprise",
            "Compléter ma fiche",
        )
    pieces = _pieces(user, space)
    corrections = [p for p in pieces if p["status"] == PieceStatus.CORRECTION]
    if corrections:
        n = len(corrections)
        return Next(
            f"il vous reste {n} point{'s' if n > 1 else ''} à corriger pour l'Attestation GCL",
            f"déposer à nouveau « {corrections[0]['label']} »",
            f"{base}/documents",
            "Mes documents",
        )
    evaluation = _latest_evaluation(entity, "IVP")
    if evaluation is None:
        return Next(
            "votre diagnostic IVP-MPME n'est pas encore lancé", "lancer votre diagnostic", f"{base}/evaluations", "Lancer mon diagnostic"
        )
    eval_href = f"{base}/evaluations/{evaluation.id}"
    if evaluation.status == "DRAFT":
        return Next("votre diagnostic IVP-MPME est en cours", "le terminer et le soumettre", eval_href, "Reprendre mon diagnostic")
    classe = "D (verrou)" if evaluation.is_disqualified else (evaluation.classification or "-")
    missing = [p for p in pieces if p["status"] == TO_SUBMIT and not p["optional"]]
    if evaluation.status != "VALIDATED":
        stage = f"votre diagnostic est soumis : classe {classe}, {_score(evaluation)}/100, en attente de validation"
    else:
        stage = f"votre diagnostic est terminé : classe {classe}, {_score(evaluation)}/100"
    if missing:
        return Next(stage, f"déposer « {missing[0]['label']} »", f"{base}/documents", "Mes documents")
    matching = _matching_problems(entity.sector or "")
    if matching:
        return Next(
            f"{matching} nouveau{'x' if matching > 1 else ''} verrou{'s' if matching > 1 else ''} "
            f"correspond{'ent' if matching > 1 else ''} à votre activité",
            "les consulter et manifester votre intérêt",
            f"{base}/verrous",
            "Consulter les verrous",
        )
    from tco.models import TcoDossier

    if not TcoDossier.objects.filter(owner_id=user.id, tool="PME").exists():
        return Next(stage, "préparer votre argumentaire TCO", f"{base}/tco", "Argumentaire TCO")
    from documents.models import OfficialDocument

    if OfficialDocument.objects.filter(holder_id=user.id, kind="PLAN_MISE_A_NIVEAU").exists():
        return Next(stage, "consulter votre plan de mise à niveau", f"{base}/documents", "Mes documents")
    return Next(stage, "consulter vos résultats et votre historique", f"{base}/evaluations", "Mes auto-évaluations")


def rules_donneur_ordre(user: User, space: Space, roles) -> Next:
    from problems.models import Problem

    base = space.base
    pieces = _pieces(user, space)
    correction = _correction(pieces)
    if correction:
        return Next(f"votre pièce « {correction['label']} » est à corriger", "la déposer à nouveau", f"{base}/documents", "Mes documents")
    fiche = _registration_next(user, "DONNEUR_ORDRES")
    if fiche:
        return fiche
    problems = list(
        Problem.objects.filter(company__user_id=user.id)
        .annotate(proposals=Count("applications", filter=Q(applications__status__in=["SUBMITTED", "UNDER_REVIEW", "VALIDATED"])))
        .order_by("-created_at")
    )
    if not problems:
        return Next("aucun verrou n'est encore déposé", "déposer votre premier verrou", f"{base}/problematiques/nouvelle", "Déposer un verrou")
    with_proposals = [p for p in problems if p.status == "PUBLISHED" and p.proposals]
    if with_proposals:
        top = with_proposals[0]
        return Next(
            f"votre verrou « {top.title} » a reçu {top.proposals} proposition{'s' if top.proposals > 1 else ''} de projets",
            "les examiner",
            f"{base}/problematiques/{top.id}",
            "Voir le verrou",
        )
    from tco.models import TcoShare

    shared = TcoShare.objects.filter(recipient_id=user.id, revoked_at__isnull=True).count()
    if shared:
        return Next(
            f"{shared} argumentaire{'s' if shared > 1 else ''} TCO de MPME {'vous ont été partagés' if shared > 1 else 'vous a été partagé'}",
            "les consulter",
            f"{base}/tco",
            "Calculateur TCO",
        )
    if "PRINCIPAL" in roles:
        from arbitrage.models import EvaluatedEntity

        entity = EvaluatedEntity.objects.filter(owner_id=user.id, kind="PRINCIPAL").order_by("created_at").first()
        evaluation = _latest_evaluation(entity, "PCL")
        if evaluation is None:
            return Next(
                "votre plan de conformité n'est pas encore évalué",
                "évaluer votre conformité avec la grille",
                PCL_EVALUATIONS_HREF,
                "Évaluer ma conformité",
            )
        eval_href = f"{PCL_EVALUATIONS_HREF}/{evaluation.id}"
        if evaluation.status == "DRAFT":
            return Next(
                "l'évaluation de votre plan de conformité est en cours", "la terminer et la soumettre", eval_href, "Reprendre l'évaluation"
            )
        return Next(f"votre plan de conformité est à {_score(evaluation)}/100", "consulter les recommandations", eval_href, "Voir l'évaluation")
    in_review = next((p for p in problems if p.status in ("SUBMITTED", "UNDER_REVIEW")), None)
    if in_review:
        return Next(
            f"votre verrou « {in_review.title} » est en cours d'examen par le Programme",
            "suivre son examen",
            f"{base}/problematiques/{in_review.id}",
            "Voir le verrou",
        )
    published = sum(1 for p in problems if p.status == "PUBLISHED")
    return Next(
        f"{published} verrou{'s' if published > 1 else ''} publié{'s' if published > 1 else ''}",
        "suivre les propositions des chercheurs",
        f"{base}/problematiques",
        "Mes verrous",
    )


def rules_encadreur(user: User, space: Space) -> tuple[int, Next]:
    from applications.models import ApplicationEndorsement
    from dashboards.models import PieceSubmission

    base = space.base
    accepted = ApplicationEndorsement.objects.filter(kind="SUPERVISOR", status="ACCEPTED", user_id=user.id).exclude(
        application__status="REJECTED"
    )
    followed_ids = set(accepted.values_list("application__user_id", flat=True))
    pending = ApplicationEndorsement.objects.filter(kind="SUPERVISOR", status="PENDING", user_id=user.id).count()
    if pending:
        verb = "attendent" if pending > 1 else "attend"
        return len(followed_ids), Next(
            f"{pending} étudiant{'s' if pending > 1 else ''} {verb} votre validation de sujet",
            None,
            f"{base}/encadrements",
            "Voir les demandes",
        )
    from followup.welcome import supervisor_to_review, to_review_sentence

    to_review = supervisor_to_review(user)
    if to_review:
        return len(followed_ids), Next(to_review_sentence(to_review), "donner votre avis", f"{base}/suivi", "Suivi des boursiers")
    plan = (
        PieceSubmission.objects.select_related("user")
        .filter(user_id__in=followed_ids, profile="candidat", piece_code="plan-recherche", status=PieceStatus.IN_REVIEW)
        .order_by("-created_at")
        .first()
    )
    if plan:
        return len(followed_ids), Next(
            f"Le plan de recherche de {first_name(plan.user)} a été déposé",
            "le relire",
            f"{base}/documents#travaux-etudiants",
            "Relire le plan",
        )
    from tco.models import TcoDossier

    submitted = (
        TcoDossier.objects.select_related("owner")
        .filter(owner_id__in=followed_ids, tool="ETU", status="SUBMITTED", application__endorsements__in=accepted)
        .order_by("-submitted_at")
        .first()
    )
    if submitted:
        return len(followed_ids), Next(
            f"La fiche de viabilité de {first_name(submitted.owner)} est soumise au Jury Spécial",
            "la consulter",
            f"{base}/viabilite/{submitted.id}",
            "Voir la fiche",
        )
    fiche = _registration_next(user, "ENCADREUR")
    if fiche:
        return len(followed_ids), Next(fiche.stage[:1].upper() + fiche.stage[1:], fiche.action, fiche.href, fiche.label)
    pct, missing = _completeness(getattr(user, "mentor_profile", None), MENTOR_FIELDS)
    if pct < 100 and missing:
        return len(followed_ids), Next(f"Votre profil est complet à {pct} %", missing, f"{base}/profil", "Compléter mon profil")
    return len(followed_ids), Next("Aucune action n'est en attente", None, f"{base}/encadrements", "Voir mes étudiants")


def rules_laboratoire(user: User, space: Space) -> tuple[int, Next]:
    from applications.models import ApplicationEndorsement

    base = space.base
    center = laboratory_of(user)
    if center is None:
        return 0, Next(
            "Votre laboratoire n'est pas encore rattaché à votre compte", "compléter sa fiche", f"{base}/profil", "Compléter ma fiche"
        )
    projects = (
        ApplicationEndorsement.objects.filter(kind="RESEARCH_CENTER", status="ACCEPTED", research_center_id=center.id)
        .exclude(application__status="REJECTED")
        .count()
    )
    pending = ApplicationEndorsement.objects.filter(kind="RESEARCH_CENTER", status="PENDING", research_center_id=center.id).count()
    if pending:
        info = (
            "Une nouvelle demande d'accueil d'étudiant-chercheur attend votre réponse"
            if pending == 1
            else f"{pending} nouvelles demandes d'accueil d'étudiants-chercheurs attendent votre réponse"
        )
        return projects, Next(info, None, f"{base}/demandes", "Voir les demandes")
    from followup.welcome import center_to_review, to_review_sentence

    to_review = center_to_review(center)
    if to_review:
        return projects, Next(to_review_sentence(to_review), "donner l'avis du laboratoire", f"{base}/suivi", "Suivi des boursiers")
    pieces = _pieces(user, space)
    correction = _correction(pieces)
    if correction:
        return projects, Next(
            f"Votre pièce « {correction['label']} » est à corriger", "la déposer à nouveau", f"{base}/documents", "Mes documents"
        )
    fiche = _registration_next(user, "LABORATOIRE")
    if fiche:
        return projects, Next(fiche.stage[:1].upper() + fiche.stage[1:], fiche.action, fiche.href, fiche.label)
    fields_pct, missing_field = _completeness(center, CENTER_FIELDS)
    equipment_missing = _status_of(pieces, "equipements") == TO_SUBMIT
    total = len(CENTER_FIELDS) + 1
    filled = round(fields_pct * len(CENTER_FIELDS) / 100) + (0 if equipment_missing else 1)
    pct = _pct(filled, total)
    if pct < 100:
        if equipment_missing:
            return projects, Next(
                f"Votre fiche est complète à {pct} %", "ajouter la liste de vos équipements", f"{base}/documents", "Mes documents"
            )
        return projects, Next(f"Votre fiche est complète à {pct} %", missing_field, f"{base}/profil", "Compléter ma fiche")
    return projects, Next("Aucune action n'est en attente", None, f"{base}/demandes", "Voir les demandes")


def rules_detenteur(user: User, space: Space) -> Next:
    base = space.base
    pieces = _pieces(user, space)
    try:
        from technologies import services as tech
        from technologies.models import Technology, TechnologyMatch
    except ImportError:  # module technologies absent : seules les pieces sont suivies
        tech = None
    if tech is not None and tech.current_acceptance(user.id) is None and _status_of(pieces, "accord-confidentialite") == TO_SUBMIT:
        return Next(
            "Votre accord de confidentialité n'est pas encore signé",
            "le signer, avant tout autre dépôt",
            DETENTEUR_NDA_HREF,
            "Signer l'accord de confidentialité",
        )
    correction = _correction(pieces)
    if correction:
        return Next(f"Votre pièce « {correction['label']} » est à corriger", "la déposer à nouveau", f"{base}/documents", "Mes documents")
    if tech is None:
        return Next("Aucune action n'est en attente", None, f"{base}/documents", "Mes documents")
    technologies = list(Technology.objects.filter(owner_id=user.id).order_by("-updated_at"))
    if not technologies:
        return Next(
            "Votre technologie n'est pas encore présentée", "présenter votre technologie", DETENTEUR_TECHNOLOGY_HREF, "Présenter ma technologie"
        )
    matches = TechnologyMatch.objects.filter(technology__owner_id=user.id, technology__match_published_at__isnull=False).count()
    if matches:
        return Next(
            f"Votre technologie correspond à {matches} verrou{'s' if matches > 1 else ''} déposé{'s' if matches > 1 else ''}",
            "consulter les besoins",
            DETENTEUR_PROBLEMS_HREF,
            "Consulter les verrous",
        )
    latest = technologies[0]
    if latest.status in ("SUBMITTED", "UNDER_REVIEW"):
        return Next("Votre dossier technique est en cours d'examen par le Guichet", None, DETENTEUR_TECHNOLOGY_HREF, "Ma technologie")
    if latest.status == "DRAFT":
        return Next(
            f"Votre fiche « {latest.title} » est en brouillon",
            "la compléter et la soumettre au Guichet",
            DETENTEUR_TECHNOLOGY_HREF,
            "Ma technologie",
        )
    return Next("Aucune action n'est en attente", None, DETENTEUR_PROBLEMS_HREF, "Consulter les verrous")


def rules_documents_only(user: User, space: Space) -> Next:
    """
    Particuliers et parrains (dossier v7.5) : en attendant les modules de leurs usages (dons, Foi et Prosperite,
    mentorat, College), l'information prioritaire vient de « Mes documents » : recu de don recent, piece a
    corriger, premiere piece obligatoire a deposer.
    """
    from documents.models import OfficialDocument

    base = space.base
    if space.profile == "particulier":
        receipt = (
            OfficialDocument.objects.filter(
                holder_id=user.id, kind="ATTESTATION_DON", issued_at__gte=timezone.now() - datetime.timedelta(days=30)
            )
            .order_by("-issued_at")
            .first()
        )
        if receipt:
            day = timezone.localtime(receipt.issued_at).strftime("%d/%m/%Y")
            return Next(f"Votre reçu de don du {day} est disponible dans « Mes documents »", None, f"{base}/documents", "Mes documents")
    pieces = _pieces(user, space)
    correction = _correction(pieces)
    if correction:
        return Next(f"Votre pièce « {correction['label']} » est à corriger", "la déposer à nouveau", f"{base}/documents", "Mes documents")
    missing = next((p for p in pieces if p["status"] == TO_SUBMIT and not p["optional"] and p["can_upload"]), None)
    if missing:
        return Next(
            f"Votre pièce « {missing['label']} » reste à déposer", "la déposer dans « Mes documents »", f"{base}/documents", "Mes documents"
        )
    return Next("Aucune action n'est en attente", None, f"{base}/documents", "Mes documents")


def _sentence(text: str) -> str:
    text = text.strip()
    return text if text.endswith((".", "!", "?")) else text + "."


def subsequent_message(user: User, space: Space, roles) -> dict | None:
    kind = space.welcome
    if not kind and space.profile == "institution":
        # Pas de message des connexions suivantes dans le dossier pour les institutions : seul le rappel
        # de la fiche d'enregistrement (FE-GCL-DONNEUR-ORDRES-2026) s'affiche, tant qu'elle n'est pas soumise.
        nxt = _registration_next(user, "DONNEUR_ORDRES")
        if nxt is None:
            return None
        institution = placeholders(user, space)["institution"]
        text = f"Bon retour, {institution}. Votre parcours : {nxt.stage}. Prochaine action : {nxt.action}."
        return {"text": text, "stage": nxt.stage, "action": nxt.action, "link": {"label": nxt.label, "href": nxt.href}}
    if not kind:
        return None
    values = placeholders(user, space)
    if kind == "candidat":
        nxt = rules_candidat(user, space)
        text = f"Bon retour, {values['prenom']}. Votre projet avance : {nxt.stage}. Prochaine action : {nxt.action}."
    elif kind == "pme":
        nxt = rules_pme(user, space)
        text = f"Bon retour, {values['entreprise']}. Votre parcours : {nxt.stage}. Prochaine action : {nxt.action}."
    elif kind == "donneur-ordre":
        nxt = rules_donneur_ordre(user, space, roles)
        text = f"Bon retour, {values['prenom']}. {values['entreprise']} : {nxt.stage}. Prochaine action : {nxt.action}."
    elif kind == "encadreur":
        followed, nxt = rules_encadreur(user, space)
        info = nxt.stage + (f". Prochaine action : {nxt.action}" if nxt.action else "")
        text = f"Bon retour, Professeur {values['nom']}. Vous suivez {followed} étudiant{'s' if followed > 1 else ''}. {_sentence(info)}"
    elif kind == "laboratoire":
        projects, nxt = rules_laboratoire(user, space)
        info = nxt.stage + (f". Prochaine action : {nxt.action}" if nxt.action else "")
        text = f"Bon retour, {values['laboratoire']}. {projects} projet{'s' if projects > 1 else ''} en cours. {_sentence(info)}"
    elif kind == "detenteur":
        nxt = rules_detenteur(user, space)
        info = nxt.stage + (f". Prochaine action : {nxt.action}" if nxt.action else "")
        text = f"Bon retour, {values['nom_detenteur']}. {_sentence(info)}"
    elif kind in ("particulier", "parrain"):
        nxt = rules_documents_only(user, space)
        info = nxt.stage + (f". Prochaine action : {nxt.action}" if nxt.action else "")
        name = values["prenom"] if kind == "particulier" else values.get("titre_nom", user.full_name)
        text = f"Bon retour, {name}. {_sentence(info)}"
    else:
        return None
    return {"text": text, "stage": nxt.stage, "action": nxt.action, "link": {"label": nxt.label, "href": nxt.href}}


# --- Etat d'affichage -----------------------------------------------------------------------------------------


def welcome(auth: AuthContext, space: Space) -> dict:
    user = User.objects.select_related("student_profile", "researcher_profile", "mentor_profile", "company_profile").get(id=auth.user_id)
    seen = WelcomeState.objects.filter(user_id=user.id, space=space.code).first()
    return {
        "space": space.code,
        "first_login": seen is None,
        "first_seen_at": seen.first_seen_at.isoformat() if seen else None,
        "presentation": presentation_message(space.profile, placeholders(user, space)),
        "welcome": first_login_message(user, space, auth.roles),
        "short": subsequent_message(user, space, auth.roles),
    }


def mark_seen(auth: AuthContext, space: Space) -> None:
    try:
        with transaction.atomic():
            WelcomeState.objects.get_or_create(user_id=auth.user_id, space=space.code)
    except IntegrityError:  # double clic : l'etat existe deja
        pass


__all__ = ["welcome", "mark_seen", "catalog"]
