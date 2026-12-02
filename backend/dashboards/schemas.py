"""Schemas OpenAPI des routes /tableau-de-bord (documentation uniquement)."""

from rest_framework import serializers

from core.openapi import doc_serializer
from dashboards.models import PieceStatus
from dashboards.spaces import SPACES
from documents.programme_schemas import OfficialDocument

TAG = "Tableaux de bord"
SPACE_VALUES = list(SPACES)
PIECE_STATUS_VALUES = ["TO_SUBMIT", "PROVIDED", *[s for s in PieceStatus.values if s != PieceStatus.REPLACED]]

Link = doc_serializer("DashboardLink", {"label": serializers.CharField(), "href": serializers.CharField()})
FirstLogin = doc_serializer(
    "WelcomeFirstLogin",
    {
        "title": serializers.CharField(),
        "paragraphs": serializers.ListField(child=serializers.CharField()),
        "stepsIntro": serializers.CharField(),
        "steps": serializers.ListField(child=serializers.CharField()),
        "closing": serializers.CharField(),
        "buttons": Link(many=True),
    },
    "Message de premiere connexion (texte du dossier, accolades remplies).",
)
Presentation = doc_serializer(
    "WelcomePresentation",
    {
        "heading": serializers.CharField(help_text="Tableau de bord concerne (« Tableau de bord MPME »...)."),
        "title": serializers.CharField(),
        "paragraphs": serializers.ListField(child=serializers.CharField()),
        "itemsIntro": serializers.CharField(),
        "items": serializers.ListField(child=serializers.CharField()),
        "closing": serializers.CharField(),
        "signature": serializers.CharField(),
    },
    "Message de presentation du profil (dossier v3.1) : premiere connexion, puis lien « A propos de mon espace ».",
)
Short = doc_serializer(
    "WelcomeShort",
    {
        "text": serializers.CharField(help_text="Message complet des connexions suivantes."),
        "stage": serializers.CharField(help_text="Etape actuelle (ou information prioritaire)."),
        "action": serializers.CharField(allow_null=True, help_text="Action attendue ; null si l'information suffit."),
        "link": Link(),
    },
)
Welcome = doc_serializer(
    "DashboardWelcome",
    {
        "space": serializers.ChoiceField(choices=SPACE_VALUES),
        "firstLogin": serializers.BooleanField(help_text="Vrai tant que le message de premiere connexion n'a pas ete affiche."),
        "firstSeenAt": serializers.DateTimeField(allow_null=True),
        "presentation": Presentation(allow_null=True, help_text="Null pour les detenteurs de technologies (aucun message prevu)."),
        "welcome": FirstLogin(allow_null=True, help_text="Null pour les partenaires et les institutions (aucun message prevu)."),
        "short": Short(allow_null=True, help_text="Null pour les partenaires et les institutions."),
    },
)

PieceDocument = doc_serializer(
    "PieceDocument",
    {
        "id": serializers.UUIDField(),
        "originalName": serializers.CharField(),
        "sizeBytes": serializers.IntegerField(),
        "mimeType": serializers.CharField(),
        "scanStatus": serializers.CharField(),
        "createdAt": serializers.DateTimeField(),
    },
)
Piece = doc_serializer(
    "RequiredPiece",
    {
        "code": serializers.CharField(),
        "label": serializers.CharField(),
        "nature": serializers.ChoiceField(choices=["admin", "travaux"]),
        "optional": serializers.BooleanField(),
        "formats": serializers.ListField(child=serializers.CharField()),
        "formatsLabel": serializers.CharField(),
        "maxBytes": serializers.IntegerField(),
        "maxSizeLabel": serializers.CharField(),
        "status": serializers.ChoiceField(choices=PIECE_STATUS_VALUES),
        "statusLabel": serializers.CharField(),
        "reason": serializers.CharField(allow_null=True, help_text="Motif de la correction demandee."),
        "reuseLabel": serializers.CharField(allow_null=True, help_text="Piece deja fournie ailleurs (KYU, accord donne sur la plateforme...)."),
        "canUpload": serializers.BooleanField(),
        "lockedReason": serializers.CharField(allow_null=True),
        "hint": serializers.CharField(allow_null=True),
        "download": Link(allow_null=True, help_text="Fiche ou formulaire a telecharger pour preparer la piece."),
        "purpose": serializers.ListField(
            child=serializers.CharField(), allow_null=True, help_text="Encadre « A quoi sert ce document ? » (MPME, donneurs d'ordre)."
        ),
        "document": PieceDocument(allow_null=True),
        "submittedAt": serializers.DateTimeField(allow_null=True),
        "reviewedAt": serializers.DateTimeField(allow_null=True),
    },
)
Companion = doc_serializer(
    "ConsultCompanion",
    {
        "code": serializers.CharField(),
        "title": serializers.CharField(),
        "status": serializers.ChoiceField(choices=["AVAILABLE", "COMING_SOON"]),
        "href": serializers.CharField(allow_null=True),
    },
)
ConsultItem = doc_serializer(
    "ConsultItem",
    {
        "code": serializers.CharField(),
        "title": serializers.CharField(),
        "kind": serializers.ChoiceField(choices=["library", "public", "tool", "template", "link", "request"]),
        "status": serializers.ChoiceField(
            choices=["AVAILABLE", "COMING_SOON", "ON_REQUEST"], help_text="COMING_SOON : « A paraitre » ; ON_REQUEST : « Sur demande »."
        ),
        "href": serializers.CharField(allow_null=True),
        "fileName": serializers.CharField(required=False),
        "version": serializers.CharField(required=False, allow_null=True),
        "companion": Companion(allow_null=True),
        "links": Link(many=True, help_text="Autres fichiers de la ligne."),
        "purpose": serializers.ListField(child=serializers.CharField(), allow_null=True),
    },
)
OfficialSection = doc_serializer(
    "OfficialSection",
    {
        "kind": serializers.CharField(),
        "label": serializers.CharField(),
        "purpose": serializers.ListField(child=serializers.CharField(), allow_null=True),
        "documents": OfficialDocument(many=True),
    },
)
Officials = doc_serializer("OfficialSections", {"sections": OfficialSection(many=True), "others": OfficialDocument(many=True)})
StudentWork = doc_serializer(
    "StudentWork",
    {
        "id": serializers.UUIDField(),
        "studentName": serializers.CharField(),
        "pieceLabel": serializers.CharField(),
        "pieceCode": serializers.CharField(),
        "status": serializers.CharField(),
        "statusLabel": serializers.CharField(),
        "fileName": serializers.CharField(),
        "submittedAt": serializers.DateTimeField(),
        "href": serializers.CharField(),
    },
    "Travail depose par un etudiant suivi (encadreur, centre d'accueil).",
)
MyDocuments = doc_serializer(
    "MyDocuments",
    {
        "space": serializers.ChoiceField(choices=SPACE_VALUES),
        "profile": serializers.CharField(),
        "onceMessage": serializers.CharField(allow_null=True, help_text="« Vous remplissez une fois, vous vous en servez partout. »"),
        "purposeSheet": Link(allow_null=True, help_text="Fiche « A quoi servent nos documents ? » (PDF)."),
        "consult": ConsultItem(many=True),
        "pieces": Piece(many=True),
        "official": Officials(),
        "studentWorks": StudentWork(many=True, allow_null=True),
    },
    "Espace « Mes documents » : A consulter, A deposer, Mes documents officiels.",
)

# --- Rubrique « Vos outils » (dossier v7.5) -------------------------------------------------------------

ToolRubrique = doc_serializer("ToolRubrique", {"label": serializers.CharField(), "text": serializers.CharField()})
ToolCard = doc_serializer(
    "ToolCard",
    {
        "code": serializers.CharField(),
        "title": serializers.CharField(help_text="Sigle ou nom de l'outil (titre de la carte)."),
        "subtitle": serializers.CharField(allow_null=True, help_text="Signification (sous-titre)."),
        "fullTitle": serializers.CharField(),
        "rubriques": ToolRubrique(many=True),
        "sigles": serializers.ListField(child=serializers.CharField()),
        "href": serializers.CharField(allow_null=True, help_text="Lien direct vers l'outil sur la plateforme."),
        "hrefLabel": serializers.CharField(allow_null=True),
        "downloads": Link(many=True),
        "integrated": serializers.BooleanField(help_text="Faux : « Outil en cours d'integration »."),
        "indicativeNotice": serializers.CharField(allow_null=True),
        "status": serializers.CharField(allow_null=True, help_text="Statut personnel (derniere evaluation, dossiers)."),
        "updatedOn": serializers.DateField(),
        "isNew": serializers.BooleanField(help_text="Badge « Nouveau » (30 jours apres une modification)."),
    },
)
GlossaryEntry = doc_serializer(
    "GlossaryEntry",
    {
        "sigle": serializers.CharField(),
        "meaning": serializers.CharField(),
        "measures": serializers.CharField(),
        "audience": serializers.CharField(),
    },
)
YourTools = doc_serializer(
    "YourTools",
    {
        "space": serializers.ChoiceField(choices=SPACE_VALUES),
        "profile": serializers.CharField(),
        "welcome": doc_serializer(
            "YourToolsWelcome",
            {
                "title": serializers.CharField(),
                "paragraphs": serializers.ListField(child=serializers.CharField()),
                "rule": serializers.CharField(),
            },
        )(allow_null=True),
        "glossary": GlossaryEntry(many=True),
        "cards": ToolCard(many=True),
    },
    "Rubrique « Vos outils » d'un tableau de bord.",
)

Submission = doc_serializer(
    "PieceSubmission",
    {
        "id": serializers.UUIDField(),
        "userId": serializers.UUIDField(),
        "userName": serializers.CharField(),
        "userEmail": serializers.CharField(),
        "profile": serializers.CharField(),
        "pieceCode": serializers.CharField(),
        "pieceLabel": serializers.CharField(),
        "status": serializers.ChoiceField(choices=PieceStatus.values),
        "statusLabel": serializers.CharField(),
        "reason": serializers.CharField(allow_null=True),
        "document": PieceDocument(),
        "reviewedByName": serializers.CharField(allow_null=True),
        "reviewedAt": serializers.DateTimeField(allow_null=True),
        "createdAt": serializers.DateTimeField(),
    },
)


# --- Tableau de bord Institutions (dossier v3.1) --------------------------------------------------------------

Cell = doc_serializer(
    "AggregateCell",
    {
        "label": serializers.CharField(),
        "value": serializers.IntegerField(allow_null=True, help_text="Null si la case est masquee (moins de 3 elements)."),
        "masked": serializers.BooleanField(),
    },
)
GuichetRef = doc_serializer("InstitutionGuichetRef", {"code": serializers.CharField(), "name": serializers.CharField()})
OwnProblemFollowup = doc_serializer(
    "InstitutionOwnProblem",
    {
        "id": serializers.UUIDField(),
        "title": serializers.CharField(),
        "status": serializers.CharField(),
        "guichet": GuichetRef(),
        "isPublicInstitution": serializers.BooleanField(),
        "proposals": serializers.IntegerField(help_text="Candidatures recues (hors brouillons)."),
        "retained": serializers.IntegerField(help_text="Candidatures retenues par le Programme."),
        "researchProjects": serializers.IntegerField(help_text="Projets de recherche en cours."),
        "validatedSolutions": serializers.IntegerField(help_text="Projets termines (solutions validees)."),
        "createdAt": serializers.DateTimeField(),
    },
)
InstitutionOwn = doc_serializer(
    "InstitutionOwnProblems",
    {
        "total": serializers.IntegerField(),
        "published": serializers.IntegerField(),
        "inReview": serializers.IntegerField(),
        "proposals": serializers.IntegerField(),
        "researchProjects": serializers.IntegerField(),
        "validatedSolutions": serializers.IntegerField(),
        "problems": OwnProblemFollowup(many=True),
    },
)
InstitutionNational = doc_serializer(
    "InstitutionNationalIndicators",
    {
        "generatedAt": serializers.DateTimeField(),
        "minCell": serializers.IntegerField(help_text="Taille minimale d'une case publiee."),
        "guichets": GuichetRef(many=True),
        "researchProjects": doc_serializer(
            "InstitutionResearchProjects",
            {
                "total": serializers.IntegerField(),
                "inProgress": serializers.IntegerField(),
                "completed": serializers.IntegerField(),
                "byGuichet": Cell(many=True),
                "byProvince": Cell(many=True),
                "byUniversity": Cell(many=True),
            },
        )(),
        "smes": doc_serializer(
            "InstitutionSmes",
            {
                "accompanied": serializers.IntegerField(),
                "diagnosed": serializers.IntegerField(),
                "attested": serializers.IntegerField(help_text="MPME titulaires d'une Attestation GCL valide."),
                "byClass": Cell(many=True),
            },
        )(),
        "enterprises": doc_serializer("InstitutionEnterprises", {"created": serializers.IntegerField(), "jobs": serializers.IntegerField()})(),
        "subcontractingContracts": serializers.IntegerField(allow_null=True, help_text="Null tant que non enregistre."),
        "problems": doc_serializer(
            "InstitutionProblems",
            {
                "total": serializers.IntegerField(),
                "publicInstitutions": serializers.IntegerField(),
                "byGuichet": Cell(many=True),
                "byStatus": Cell(many=True),
            },
        )(),
    },
)
InstitutionDashboard = doc_serializer(
    "InstitutionDashboard",
    {"own": InstitutionOwn(), "national": InstitutionNational()},
    "Suivi des verrous de l'institution (nombres seulement) et indicateurs nationaux agreges.",
)
