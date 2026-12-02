"""Entrees validees et serializers de DOCUMENTATION (OpenAPI) du module Sujets : aucun n'est utilise pour rendre."""

from rest_framework import serializers

from contact.inputs import StrictSerializer, text
from core.openapi import doc_serializer
from sujets.models import Nature, NiveauInvestissement, PorteeRegle, Porteurs, Recueil, SourceDerivee, SujetPhase, SujetStatut, VersionSource

TAG = "Sujets"
TAG_ADMIN = "Sujets (administration)"

# --- Entrees ----------------------------------------------------------------------------------------------------------


class SujetCorrectionInput(StrictSerializer):
    guichet_code = serializers.CharField(
        required=False,
        allow_null=True,
        max_length=20,
        help_text="Code d'un des 12 guichets (GCL-MVCS ou MVCS) ; null : rattachement automatique.",
    )
    institution_requise = serializers.BooleanField(
        required=False, allow_null=True, help_text="null : retour aux règles de validation institutionnelle."
    )
    institution_label = serializers.CharField(required=False, allow_blank=True, max_length=200)
    motif = text(1000, min_length=3)


class FiliereGuichetInput(StrictSerializer):
    guichet_code = serializers.CharField(max_length=20)


class RegleInstitutionnelleInput(StrictSerializer):
    portee = serializers.ChoiceField(choices=PorteeRegle.values)
    valeur = serializers.CharField(max_length=32, help_text="Code de filière (SANTE) ou de guichet (GCL-HCRC).")
    active = serializers.BooleanField(required=False, default=True)
    institution_label = serializers.CharField(required=False, allow_blank=True, default="", max_length=200)


class ResponsableInput(StrictSerializer):
    user_id = serializers.UUIDField(allow_null=True, help_text="Compte FOLLOWUP_OFFICER actif ; null : retire l'affectation.")


# --- Documentation ---------------------------------------------------------------------------------------------------

SujetGuichet = doc_serializer(
    "SujetGuichet",
    {"id": serializers.UUIDField(), "code": serializers.CharField(), "name": serializers.CharField(), "isSensitive": serializers.BooleanField()},
)
_SUMMARY = {
    "id": serializers.UUIDField(),
    "code": serializers.CharField(),
    "titre": serializers.CharField(),
    "recueil": serializers.ChoiceField(choices=Recueil.values),
    "recueilLibelle": serializers.CharField(),
    "filiere": serializers.CharField(allow_null=True),
    "filiereLabel": serializers.CharField(allow_null=True),
    "guichetCode": serializers.CharField(help_text="Code du catalogue : MVCS... ou TRANSVERSAL."),
    "guichet": SujetGuichet(allow_null=True, help_text="Guichet de suivi (rattachement pour TRANSVERSAL)."),
    "guichetSource": serializers.ChoiceField(choices=SourceDerivee.values),
    "province": serializers.CharField(allow_null=True, help_text="null : toutes provinces."),
    "nature": serializers.ChoiceField(choices=Nature.values),
    "niveau": serializers.ChoiceField(choices=NiveauInvestissement.values),
    "apportUsd": serializers.IntegerField(),
    "porteursCode": serializers.ChoiceField(choices=Porteurs.values),
    "domaines": serializers.ListField(child=serializers.CharField()),
    "niveauxAdmis": serializers.ListField(child=serializers.CharField()),
    "institutionRequise": serializers.BooleanField(),
    "horsLigne": serializers.BooleanField(help_text="Guichet sensible (DSEC) : validation et candidature hors ligne seulement."),
    "lot5Detaille": serializers.BooleanField(),
    "statut": serializers.ChoiceField(choices=SujetStatut.values),
    "statutLabel": serializers.CharField(),
    "phase": serializers.ChoiceField(choices=SujetPhase.values),
    "phaseLabel": serializers.CharField(),
    "publie": serializers.BooleanField(),
}
SujetSummary = doc_serializer("SujetSummary", _SUMMARY)
SujetCatalogueItem = doc_serializer(
    "SujetCatalogueItem",
    {
        **_SUMMARY,
        "dateLimiteCandidature": serializers.DateField(
            allow_null=True, help_text="Date limite des candidatures, fixée à l'ouverture du sujet ; null si aucune."
        ),
    },
)
SujetList = doc_serializer(
    "SujetList",
    {
        "items": SujetCatalogueItem(many=True),
        "total": serializers.IntegerField(),
        "page": serializers.IntegerField(),
        "pageSize": serializers.IntegerField(),
    },
)
Cahier = doc_serializer(
    "SujetCahier",
    {
        "id": serializers.UUIDField(),
        "numero": serializers.CharField(),
        "empreinte": serializers.CharField(help_text="SHA-256 du contenu canonique de la version."),
        "source": serializers.ChoiceField(choices=VersionSource.values),
        "changements": serializers.CharField(),
        "creeLe": serializers.DateTimeField(),
        **{
            name: serializers.CharField()
            for name in (
                "titre",
                "verrou",
                "specifications",
                "criteresTrl",
                "nomenclatureBom",
                "protocoleEssai",
                "problematique",
                "livrable",
                "methodeTerrain",
                "profilCandidats",
                "porteursAdmis",
            )
        },
    },
    "Version courante du cahier des charges (en ajout seul : jamais modifiée).",
)
VersionItem = doc_serializer(
    "SujetVersionItem",
    {
        "numero": serializers.CharField(),
        "empreinte": serializers.CharField(),
        "source": serializers.ChoiceField(choices=VersionSource.values),
        "creeLe": serializers.DateTimeField(),
    },
)
Actions = doc_serializer(
    "SujetActions",
    {name: serializers.BooleanField() for name in ("valider", "validerInstitution", "candidater", "porter", "suivre", "administrer")},
    "Actions permises à l'appelant (vérifiées de nouveau par chaque route d'action).",
)
Person = doc_serializer("SujetPerson", {"id": serializers.UUIDField(), "fullName": serializers.CharField()})
SujetDetail = doc_serializer(
    "SujetDetail",
    {
        **_SUMMARY,
        "recueilPage": serializers.IntegerField(allow_null=True),
        "filiereRattachement": serializers.CharField(allow_null=True),
        "disciplines": serializers.ListField(child=serializers.CharField()),
        "niveauxChefEquipe": serializers.ListField(child=serializers.CharField()),
        "licenceConditionnelle": serializers.BooleanField(),
        "competences": serializers.ListField(child=serializers.CharField()),
        "institutionLabel": serializers.CharField(allow_null=True),
        "institutionSource": serializers.ChoiceField(choices=SourceDerivee.values),
        "acheteurs": serializers.CharField(),
        "publieLe": serializers.DateTimeField(allow_null=True),
        "cahier": Cahier(allow_null=True),
        "versions": VersionItem(many=True),
        "responsable": Person(allow_null=True, help_text="Personnel interne seulement."),
        "actions": Actions(),
    },
)
HistoryItem = doc_serializer(
    "SujetHistoryItem",
    {
        "id": serializers.UUIDField(),
        "evenement": serializers.CharField(),
        "deStatut": serializers.CharField(allow_null=True),
        "versStatut": serializers.CharField(),
        "dePhase": serializers.CharField(allow_null=True),
        "versPhase": serializers.CharField(),
        "publie": serializers.BooleanField(),
        "version": serializers.CharField(allow_null=True),
        "acteur": serializers.CharField(allow_null=True),
        "motif": serializers.CharField(),
        "details": serializers.JSONField(),
        "creeLe": serializers.DateTimeField(),
    },
)
Choice = doc_serializer("SujetChoice", {"value": serializers.CharField(), "label": serializers.CharField()})
GuichetChoice = doc_serializer(
    "SujetGuichetChoice", {"value": serializers.CharField(), "label": serializers.CharField(), "isSensitive": serializers.BooleanField()}
)
QuestionLibelle = doc_serializer(
    "SujetQuestionLibelle",
    {
        "cle": serializers.CharField(help_text="Clé de la réponse (q1, q2..., commentaires)."),
        "bloc": serializers.CharField(allow_blank=True),
        "libelle": serializers.CharField(),
        "choix": Choice(many=True),
    },
    "Libellé d'une question du questionnaire de validation et de ses choix.",
)
Referentiels = doc_serializer(
    "SujetReferentiels",
    {
        "filieres": Choice(many=True),
        "guichets": GuichetChoice(many=True),
        "domaines": Choice(many=True),
        "niveaux": Choice(many=True),
        "natures": Choice(many=True),
        "porteurs": Choice(many=True),
        "recueils": Choice(many=True),
        "statuts": Choice(many=True),
        "phases": Choice(many=True),
        "niveauxEtudes": Choice(many=True),
        "provinces": serializers.ListField(child=serializers.CharField()),
        "questionnaire": QuestionLibelle(many=True),
        "echeances": Choice(many=True),
    },
)
FiliereGuichetItem = doc_serializer(
    "SujetFiliereGuichet",
    {
        "filiere": serializers.CharField(),
        "filiereLabel": serializers.CharField(),
        "guichetCode": serializers.CharField(allow_null=True),
        "guichetName": serializers.CharField(allow_null=True),
        "sujetsTransversaux": serializers.IntegerField(),
    },
)
RegleItem = doc_serializer(
    "SujetRegleInstitutionnelle",
    {
        "id": serializers.UUIDField(),
        "portee": serializers.ChoiceField(choices=PorteeRegle.values),
        "valeur": serializers.CharField(),
        "valeurLabel": serializers.CharField(),
        "institutionLabel": serializers.CharField(),
        "active": serializers.BooleanField(),
    },
)
ResponsableItem = doc_serializer(
    "SujetResponsableGuichet",
    {
        "guichetCode": serializers.CharField(),
        "guichetName": serializers.CharField(),
        "userId": serializers.UUIDField(allow_null=True),
        "userName": serializers.CharField(allow_null=True),
        "sujets": serializers.IntegerField(),
    },
)
Recalcul = doc_serializer("SujetRecalcul", {"sujetsModifies": serializers.ListField(child=serializers.CharField())})
