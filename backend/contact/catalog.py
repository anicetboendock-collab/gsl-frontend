"""
Referentiels des formulaires publics (dossier des contenus v3.1, fiches B1 a B21).

Les libelles affiches sont repris mot pour mot du dossier (fiche B12 pour le
formulaire de contact). Les valeurs techniques sont stables : le front, les
tests et la table de routage en dependent.
"""

from django.db import models

DEFAULT_ROUTING_EMAIL = "contact@generationcontenulocal.cd"
SUPPORT_EMAIL = "support@generationcontenulocal.cd"
DATA_PROTECTION_EMAIL = "protection.donnees@generationcontenulocal.cd"
# Dossier v3.1 (fiche B12) : partenaires et donateurs (M. Kevin NGUNZA), sponsoring des evenements
# (M. Joel TSHILUMBA, responsable des evenements).
PARTNERSHIPS_EMAIL = "partenariats@generationcontenulocal.cd"
SPONSORING_EMAIL = "sponsoring@generationcontenulocal.cd"

ACKNOWLEDGMENT_DELAY = "Nous répondons sous 5 jours ouvrables."


class Audience(models.TextChoices):
    """Colonne « Vous êtes… » de la fiche B12."""

    ETUDIANT = "ETUDIANT", "Étudiant ou chercheur"
    PME = "PME", "MPME"
    DONNEUR_ORDRE = "DONNEUR_ORDRE", "Entreprise donneuse d'ordre"
    DETENTEUR = "DETENTEUR", "Détenteur de technologie"
    UNIVERSITE = "UNIVERSITE", "Université ou laboratoire"
    INVESTISSEUR = "INVESTISSEUR", "Investisseur ou partenaire financier"
    SPONSOR = "SPONSOR", "Entreprise souhaitant sponsoriser un événement"
    PRESSE = "PRESSE", "Presse"
    UTILISATEUR = "UTILISATEUR", "Utilisateur de la plateforme"
    AUTRE = "AUTRE", "Autre"


class Subject(models.TextChoices):
    """
    Colonne « Objet du message » de la fiche B12, plus les objets pre-remplis par
    les boutons « Signaler un abus » (B5, B12), « Signaler un manquement » (B13)
    et la rubrique « Vos données personnelles » (B12, coordonnees).
    """

    ETUDIANT = "ETUDIANT", "Candidature, sujets de recherche, Campus Tour, bourse"
    PME = "PME", "Parcours MPME, référencement fournisseur"
    DONNEUR_ORDRE = "DONNEUR_ORDRE", "Dépôt d'un verrou, co-incubation, Pack Maturité 2027, diagnostic"
    DETENTEUR = "DETENTEUR", "Guichet international, transfert de technologie"
    UNIVERSITE = "UNIVERSITE", "Accueil du Campus Tour, encadrement, partenariat de recherche"
    INVESTISSEUR = "INVESTISSEUR", "Investissement, financement de projets"
    # Objet « Sponsoring d'un événement » (B12, note d'integration ; mode d'emploi, section 7).
    SPONSORING = (
        "SPONSORING",
        "Sponsoring du lancement, des ateliers, des journées fournisseurs, du Campus Tour ou du Local Content Share Award "
        "(Trophées du Contenu Local)",
    )
    PRESSE = "PRESSE", "Demande d'information, interview"
    TECHNIQUE = "TECHNIQUE", "Question technique : compte, mot de passe, formulaire, document"
    AUTRE = "AUTRE", "Toute autre demande"
    ABUS = "ABUS", "Signaler un abus"
    MANQUEMENT = "MANQUEMENT", "Signaler un manquement"
    DONNEES = "DONNEES", "Vos données personnelles"
    # Dossier v7.5, fiche B17 (note d'integration) : « Donneurs d'ordre : adhérer à la convention ».
    CFD_CONVENTION = "CFD_CONVENTION", "Donneur d'ordre : convention Cash-Flow Direct"


# Objets traites de facon confidentielle (B12 « Votre signalement reste confidentiel », B13).
CONFIDENTIAL_SUBJECTS = {Subject.ABUS, Subject.MANQUEMENT}


class FormKind(models.TextChoices):
    """Formulaires publics autres que le contact, l'abonnement et la demande d'invitation."""

    PACK_MATURITE = "PACK_MATURITE", "Pack Maturité 2027"
    DEMANDE_PRESENTATION = "DEMANDE_PRESENTATION", "Demande de présentation du Pack Maturité 2027"
    DIAGNOSTIC = "DIAGNOSTIC", "Demande de diagnostic"
    RENDEZ_VOUS_INVESTISSEUR = "RENDEZ_VOUS_INVESTISSEUR", "Prise de rendez-vous investisseur"
    PRESENTATION_PROGRAMME = "PRESENTATION_PROGRAMME", "Demande de la présentation du Programme"
    CAMPUS_TOUR = "CAMPUS_TOUR", "Inviter le Campus Tour dans mon université"
    AMBASSADEUR = "AMBASSADEUR", "Devenir ambassadeur"
    NMVF = "NMVF", "Candidature au NMVF"
    PARTENARIAT = "PARTENARIAT", "Proposer un partenariat"
    # Dossier v7.5, fiche B8 : simple inscription, sans engagement ni collecte d'argent.
    CFD_INVESTISSEUR = "CFD_INVESTISSEUR", "Être informé de l'ouverture aux investisseurs de Cash-Flow Direct"


# Segment d'URL public de chaque formulaire : /api/v1/formulaires/<slug>.
FORM_SLUGS = {
    FormKind.PACK_MATURITE: "pack-maturite",
    FormKind.DEMANDE_PRESENTATION: "demande-presentation",
    FormKind.DIAGNOSTIC: "diagnostic",
    FormKind.RENDEZ_VOUS_INVESTISSEUR: "rendez-vous-investisseur",
    FormKind.PRESENTATION_PROGRAMME: "presentation-programme",
    FormKind.CAMPUS_TOUR: "campus-tour",
    FormKind.AMBASSADEUR: "ambassadeur",
    FormKind.NMVF: "nmvf",
    FormKind.PARTENARIAT: "partenariat",
    FormKind.CFD_INVESTISSEUR: "cash-flow-direct-investisseurs",
}


class RoutingScope(models.TextChoices):
    SUBJECT = "SUBJECT", "Objet du formulaire de contact"
    FORM = "FORM", "Formulaire public"


# Code de routage des demandes d'invitation aux evenements (portee FORM).
INVITATION_ROUTING_CODE = "INVITATION"
# Fiches d'enregistrement Contributeur santé et Partenaire/Sponsor (portee FORM, `contact.soutiens_catalog`).
SUPPORT_ROUTING_CODES = {
    "CONTRIBUTION_SANTE": "Fiche Contributeur santé (FE-GCL-CONTRIBUTEUR-SANTE-2026)",
    "PARTENAIRE_SPONSOR": "Fiche Partenaire et Sponsor (FE-GCL-PARTENAIRE-2026)",
}


# Note GCL-SITE-2026-11-TRA : « Signaler une sollicitation suspecte » (portee FORM), transmis a la Coordination Generale.
SOLICITATION_ROUTING_CODE = "SOLLICITATION"
SOLICITATION_LABEL = "Signaler une sollicitation suspecte"

# Note GCL-SITE-2026-11-CAR : formulaire de candidature de la page « Carrières et engagement » (portee FORM, `carrieres`).
CAREER_ROUTING_CODE = "CANDIDATURE_CARRIERE"
CAREER_LABEL = "Candidature (page Carrières et engagement)"
CAREER_EMAIL = "carriere@generationcontenulocal.cd"


def default_routing_email(scope: str, code: str) -> str:
    """
    Valeurs par defaut (mode d'emploi, section 7, et fiche B12 du dossier v3.1) : support@, partenariats@
    et sponsoring@ sont fixes ; les autres objets vont a contact@ en attendant les adresses de la direction.
    """
    if scope == RoutingScope.SUBJECT and code == Subject.TECHNIQUE:
        return SUPPORT_EMAIL
    if scope == RoutingScope.SUBJECT and code == Subject.DONNEES:
        return DATA_PROTECTION_EMAIL
    if scope == RoutingScope.SUBJECT and code == Subject.INVESTISSEUR:
        return PARTNERSHIPS_EMAIL
    if scope == RoutingScope.SUBJECT and code == Subject.SPONSORING:
        return SPONSORING_EMAIL
    # Investisseurs de Cash-Flow Direct : meme boite que l'objet « Investisseur ou partenaire financier ».
    if scope == RoutingScope.FORM and code == FormKind.CFD_INVESTISSEUR:
        return PARTNERSHIPS_EMAIL
    # Contributeurs et partenaires : « Contact partenaires et donateurs » (fiche B12, M. Kevin NGUNZA).
    if scope == RoutingScope.FORM and code in SUPPORT_ROUTING_CODES:
        return PARTNERSHIPS_EMAIL
    if scope == RoutingScope.FORM and code == CAREER_ROUTING_CODE:
        return CAREER_EMAIL
    return DEFAULT_ROUTING_EMAIL


def routing_catalog() -> list[tuple[str, str, str]]:
    """(portee, code, libelle) de toutes les lignes de la table de routage."""
    rows = [(RoutingScope.SUBJECT.value, s.value, s.label) for s in Subject]
    rows += [(RoutingScope.FORM.value, k.value, k.label) for k in FormKind]
    rows.append((RoutingScope.FORM.value, INVITATION_ROUTING_CODE, "Demande d'invitation à un événement"))
    rows += [(RoutingScope.FORM.value, code, label) for code, label in SUPPORT_ROUTING_CODES.items()]
    rows.append((RoutingScope.FORM.value, SOLICITATION_ROUTING_CODE, SOLICITATION_LABEL))
    rows.append((RoutingScope.FORM.value, CAREER_ROUTING_CODE, CAREER_LABEL))
    return rows


class MessageStatus(models.TextChoices):
    NEW = "NEW", "Nouveau"
    IN_PROGRESS = "IN_PROGRESS", "En cours"
    CLOSED = "CLOSED", "Clos"


class NewsletterList(models.TextChoices):
    ACTUALITES = "ACTUALITES", "Actualités du Programme"
    AGENDA = "AGENDA", "Agenda des événements"
    # Formulaire « Être averti de la publication » de la page /index-lso (specification GCL-LSO-2026-01-DEV, section 7).
    INDEX_LSO = "INDEX_LSO", "Ouverture de l'index public LSO"


class SubscriptionStatus(models.TextChoices):
    PENDING = "PENDING", "En attente de confirmation"
    CONFIRMED = "CONFIRMED", "Confirmé"
    UNSUBSCRIBED = "UNSUBSCRIBED", "Désinscrit"


class InvitationStatus(models.TextChoices):
    PENDING = "PENDING", "En attente"
    ACCEPTED = "ACCEPTED", "Acceptée"
    REFUSED = "REFUSED", "Refusée"


# Zones regionales du NMVF (fiche B4, « Le programme en chiffres »).
NMVF_ZONES = ["Zone Orientale", "Espace Katanga", "Kivu", "Espace Grand Kasaï", "Espace Congo Ouest"]

# Types d'investisseurs (fiche B8, « À qui s'adresse cette page »).
INVESTOR_TYPES = [
    "Investisseurs à impact et fonds de capital-investissement",
    "Institutions de financement du développement",
    "Banques et institutions financières",
    "Investisseurs de la diaspora congolaise",
    "Entreprises et fondations",
    "Autre",
]

# Investisseurs de Cash-Flow Direct (fiche B8 v7.5, tableau « Qui peut investir, et comment ? »).
CFD_INVESTOR_TYPES = [
    "Banques et institutions financières",
    "Fonds de capital-risque, d'impact et de capital-investissement",
    "Institutions de financement du développement",
    "Diaspora congolaise",
    "Particuliers",
]

# Les 26 provinces de la RDC (formulaire Campus Tour, fiche B9).
PROVINCES = [
    "Bas-Uele",
    "Équateur",
    "Haut-Katanga",
    "Haut-Lomami",
    "Haut-Uele",
    "Ituri",
    "Kasaï",
    "Kasaï-Central",
    "Kasaï-Oriental",
    "Kinshasa",
    "Kongo-Central",
    "Kwango",
    "Kwilu",
    "Lomami",
    "Lualaba",
    "Mai-Ndombe",
    "Maniema",
    "Mongala",
    "Nord-Kivu",
    "Nord-Ubangi",
    "Sankuru",
    "Sud-Kivu",
    "Sud-Ubangi",
    "Tanganyika",
    "Tshopo",
    "Tshuapa",
]

COMPANY_STATUSES = [
    "Projet sans société constituée",
    "Société en cours de constitution",
    "Société constituée (MPME)",
    "MPME produisant sous licence",
]

PARTNERSHIP_TYPES = [
    "Accueillir une étape du Campus Tour",
    "Organiser une journée fournisseurs",
    "Organiser un atelier contenu local",
    "Autre",
]

ORGANIZATION_TYPES = ["Entreprise", "Université", "Institution", "Autre"]
