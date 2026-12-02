"""
Routes /api/v1 du Lot 2b (cote MPME et start-up, mise en relation) ; toutes heritent de `SujetsView` : 404
`SUJETS_DISABLED` tant que le module est ferme, controle fait avant l'authentification.

MPME (`sujet:capacity`) :
- GET /pme/sujets (« Sujets pour votre entreprise », routage ou `elargir`), GET et PUT /pme/sujets/profil (« Services
  et compétences »), GET /pme/sujets/mes-sujets (porteur et donneur d'ordre), GET /pme/sujets/invitations ;
- GET /pme/sujets/{code}, PUT et DELETE /pme/sujets/{code}/capacite (« Nous pouvons réaliser ce sujet » ou « Proposer
  d'accueillir le projet »), GET /pme/sujets/{code}/chercheurs, POST /pme/sujets/{code}/invitations,
  POST /pme/sujets/invitations/{id}/annulation, GET et POST /pme/sujets/{code}/candidature.
Jeune chercheur (STUDENT, RESEARCHER) : GET /binomes/invitations, POST /binomes/invitations/{id}/reponse.
Liste d'attente (`sujet:follow`) : POST et DELETE /sujets/{code}/suivi.
Fiche (toute session) : GET /sujets/{code}/capacites (nombre d'entreprises capables, sans identite).
Personnel : GET /admin/sujets/{code}/capacites. Candidature d'une MPME : GET /pme/sujets/candidatures/{id}
(entreprise, evaluateurs du guichet, responsable du suivi ; participation : entreprise et responsable du suivi seulement).
"""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework import serializers
from rest_framework.response import Response

from contact.inputs import StrictSerializer, text
from core.openapi import api_doc, doc_serializer, envelope
from core.permissions import AUTHENTICATED
from core.validators import validate
from sujets import candidatures, capacite
from sujets.api import SujetsView
from sujets.models import InvitationStatut, ManifestationStatut, NiveauInvestissement, ParticipationNature
from sujets.schemas import _SUMMARY, SujetDetail

TAG = "Sujets (MPME et mise en relation)"
CODE = OpenApiParameter("code", OpenApiTypes.STR, OpenApiParameter.PATH, description="Code du sujet (ex. MPE-BOI-02).")
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
CAPACITY = "sujet:capacity"

# --- Entrees ------------------------------------------------------------------------------------------------------------


class MpmeProfilCapaciteInput(StrictSerializer):
    domaines = serializers.ListField(child=serializers.CharField(max_length=40), max_length=20, required=False, default=list)
    guichets = serializers.ListField(child=serializers.CharField(max_length=20), max_length=12, required=False, default=list)
    provinces = serializers.ListField(
        child=serializers.CharField(max_length=60), max_length=26, required=False, default=list, help_text="Provinces (liste des 26)."
    )
    services = text(3000, required=False)
    equipements = text(3000, required=False)
    effectif = serializers.IntegerField(min_value=0, max_value=1_000_000, required=False, allow_null=True, default=None)
    references = text(3000, required=False)


class MpmeCapaciteInput(StrictSerializer):
    description = text(3000, min_length=10)
    equipements = text(3000, required=False)
    personnel = text(3000, required=False)
    references = text(3000, required=False)
    piece_ids = serializers.ListField(child=serializers.UUIDField(), max_length=5, required=False, default=list)
    accord_transmission = serializers.BooleanField(required=False, default=False)


class MpmeInvitationBinomeInput(StrictSerializer):
    chercheur_id = serializers.UUIDField(help_text="Etudiant-chercheur qui suit le sujet (GET /pme/sujets/{code}/chercheurs).")
    message = text(1500, required=False)


class BinomeReponseInput(StrictSerializer):
    decision = serializers.ChoiceField(choices=["ACCEPT", "DECLINE"])


class MpmeCandidatureInput(StrictSerializer):
    capitaux_congolais = serializers.BooleanField(help_text="Société à capitaux congolais (Loi n° 26/017, art. 3, pt 24).")
    implantation_province = serializers.CharField(
        max_length=60, required=False, allow_blank=True, default="", help_text="Province d'implantation (obligatoire pour un sujet provincial)."
    )
    capacite_technique = text(5000, min_length=10)
    programme_travail = text(8000, min_length=10)
    laboratoire_essai = text(300, required=False)
    motivation = text(3000, required=False)
    invitation_ids = serializers.ListField(
        child=serializers.UUIDField(), max_length=10, required=False, default=list, help_text="Binômes acceptés retenus (tous si vide)."
    )
    piece_reference_ids = serializers.ListField(child=serializers.UUIDField(), max_length=10, required=False, default=list)
    participation_montant = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0, required=False, allow_null=True, default=None)
    participation_nature = serializers.ChoiceField(choices=ParticipationNature.values, required=False, allow_blank=True, default="")
    tresorerie = text(2000, required=False)
    piece_tresorerie_ids = serializers.ListField(child=serializers.UUIDField(), max_length=10, required=False, default=list)


# --- Documentation ------------------------------------------------------------------------------------------------------

Routage = doc_serializer(
    "SujetMpmeRoutage",
    {
        "source": serializers.ChoiceField(choices=["DECLARATION", "FICHE_ENTREPRISE", "AUCUNE"]),
        "domaines": serializers.ListField(child=serializers.CharField()),
        "guichets": serializers.ListField(child=serializers.CharField()),
        "provinces": serializers.ListField(child=serializers.CharField()),
    },
)
Profil = doc_serializer(
    "SujetProfilCapacite",
    {
        "declare": serializers.BooleanField(),
        "domaines": serializers.ListField(child=serializers.CharField()),
        "guichets": serializers.ListField(child=serializers.CharField()),
        "provinces": serializers.ListField(child=serializers.CharField()),
        "services": serializers.CharField(),
        "equipements": serializers.CharField(),
        "effectif": serializers.IntegerField(allow_null=True),
        "references": serializers.CharField(),
        "updatedAt": serializers.DateTimeField(allow_null=True),
        "routage": Routage(),
        "entreprise": doc_serializer(
            "SujetMpmeEntreprise",
            {name: serializers.CharField() for name in ("nom", "secteur", "territoire", "rccm")},
        )(),
    },
    "Déclaration « Services et compétences » (facultative) et clés de routage effectivement utilisées.",
)
Piece = doc_serializer("SujetPiece", {"id": serializers.UUIDField(), "name": serializers.CharField()})
Manifestation = doc_serializer(
    "SujetManifestationCapacite",
    {
        "id": serializers.UUIDField(),
        "sujetCode": serializers.CharField(),
        "nature": serializers.ChoiceField(choices=["REALISATION", "ACCUEIL"]),
        "entrepriseNom": serializers.CharField(),
        "description": serializers.CharField(),
        "equipements": serializers.CharField(),
        "personnel": serializers.CharField(),
        "references": serializers.CharField(),
        "accordTransmission": serializers.BooleanField(),
        "statut": serializers.ChoiceField(choices=ManifestationStatut.values),
        "createdAt": serializers.DateTimeField(),
        "updatedAt": serializers.DateTimeField(),
        "pieces": Piece(many=True, required=False),
    },
)
ActionsMpme = doc_serializer(
    "SujetActionsMpme",
    {name: serializers.BooleanField() for name in ("realiser", "accueillir", "retirer", "inviter", "candidater", "valider")},
    "Actions de la MPME (vérifiées de nouveau par chaque route).",
)
_MPME = {
    **_SUMMARY,
    "statutMpme": serializers.ChoiceField(choices=["A_VALIDER", "VALIDE", "OUVERT", "ATTRIBUE", "NON_CONFIRME"]),
    "statutMpmeLabel": serializers.CharField(),
    "entrepriseAccueil": serializers.BooleanField(help_text="Sujet léger : mention « entreprise d'accueil »."),
    "porteursMpme": serializers.BooleanField(help_text="Sujet moyen ou lourd ouvert aux MPME en binôme avec un jeune chercheur."),
    "entreprisesCapables": serializers.IntegerField(),
    "maCapacite": Manifestation(allow_null=True),
    "maCandidature": doc_serializer("SujetMpmeCandidatureRef", {"id": serializers.UUIDField(), "status": serializers.CharField()})(
        allow_null=True
    ),
    "actionsMpme": ActionsMpme(),
}
MpmeItem = doc_serializer("SujetMpmeItem", _MPME)
MpmeList = doc_serializer(
    "SujetMpmeList",
    {
        "items": MpmeItem(many=True),
        "total": serializers.IntegerField(),
        "page": serializers.IntegerField(),
        "pageSize": serializers.IntegerField(),
        "elargi": serializers.BooleanField(),
        "routage": Routage(),
    },
)
Chercheur = doc_serializer(
    "SujetChercheurResume",
    {
        "id": serializers.UUIDField(),
        "fullName": serializers.CharField(),
        "profil": serializers.CharField(),
        "niveau": serializers.CharField(allow_null=True),
        "filiere": serializers.CharField(allow_null=True),
        "domaines": serializers.ListField(child=serializers.CharField()),
        "invitation": serializers.ChoiceField(choices=InvitationStatut.values, allow_null=True, required=False),
    },
    "Profil résumé, sans coordonnées.",
)
Invitation = doc_serializer(
    "SujetInvitationBinome",
    {
        "id": serializers.UUIDField(),
        "sujet": doc_serializer(
            "SujetInvitationSujet",
            {
                "code": serializers.CharField(),
                "titre": serializers.CharField(),
                "niveau": serializers.CharField(),
                "statut": serializers.CharField(),
            },
        )(),
        "entreprise": doc_serializer("SujetInvitationEntreprise", {"id": serializers.UUIDField(), "nom": serializers.CharField()})(),
        "chercheur": serializers.JSONField(help_text="Profil résumé (pour la MPME) ou identité réduite (pour le chercheur)."),
        "message": serializers.CharField(),
        "statut": serializers.ChoiceField(choices=InvitationStatut.values),
        "conversationId": serializers.UUIDField(allow_null=True, help_text="Conversation BINOME, une fois l'invitation acceptée."),
        "createdAt": serializers.DateTimeField(),
        "decidedAt": serializers.DateTimeField(allow_null=True),
    },
)
MpmeDetail = doc_serializer(
    "SujetMpmeDetail",
    {
        **_MPME,
        "fiche": SujetDetail(),
        "mesInvitations": Invitation(many=True),
        "messageCapacite": serializers.CharField(),
    },
)
CapaciteResult = doc_serializer(
    "SujetCapaciteResult",
    {"manifestation": Manifestation(), "message": serializers.CharField(), "entreprisesCapables": serializers.IntegerField()},
)
Compte = doc_serializer("SujetCapacitesCompte", {"code": serializers.CharField(), "entreprisesCapables": serializers.IntegerField()})
CompteSeul = doc_serializer("SujetCapacitesRetrait", {"entreprisesCapables": serializers.IntegerField()})
Suivi = doc_serializer("SujetSuivi", {"suivi": serializers.BooleanField(), "code": serializers.CharField()})
Personne = doc_serializer("SujetPersonneRef", {"id": serializers.UUIDField(), "fullName": serializers.CharField()})
Participation = doc_serializer(
    "SujetCandidatureParticipation",
    {
        "montant": serializers.CharField(allow_null=True),
        "nature": serializers.ChoiceField(choices=ParticipationNature.values, allow_null=True),
        "tresorerie": serializers.CharField(allow_null=True),
        "piecesTresorerie": Piece(many=True),
        "mention": serializers.CharField(),
    },
    "Confidentiel : entreprise et responsable du suivi seulement ; jamais le Jury Spécial ni les évaluateurs.",
)
Candidature = doc_serializer(
    "SujetCandidatureEntreprise",
    {
        "id": serializers.UUIDField(help_text="Identifiant de la candidature (applications)."),
        "sujet": doc_serializer("SujetCandidatureSujet", {"code": serializers.CharField(), "titre": serializers.CharField()})(),
        "guichet": doc_serializer("SujetCandidatureGuichet", {"code": serializers.CharField(), "name": serializers.CharField()})(),
        "status": serializers.CharField(),
        "submittedAt": serializers.DateTimeField(allow_null=True),
        "decisionComment": serializers.CharField(allow_null=True),
        "entrepriseNom": serializers.CharField(),
        "rccm": serializers.CharField(),
        "siege": serializers.CharField(),
        "capitauxCongolais": serializers.BooleanField(),
        "implantationProvince": serializers.CharField(allow_null=True),
        "capaciteTechnique": serializers.CharField(),
        "programmeTravail": serializers.CharField(),
        "laboratoireEssai": serializers.CharField(),
        "jeunesChercheurs": Personne(many=True),
        "piecesReferences": Piece(many=True),
        "confidentielVisible": serializers.BooleanField(),
        "participation": Participation(allow_null=True),
    },
)
CandidatureResult = doc_serializer("SujetCandidatureResult", {"candidature": Candidature(), "message": serializers.CharField()})
Capacites = doc_serializer(
    "SujetMesCapacite", {**Manifestation._declared_fields, "sujetTitre": serializers.CharField(), "sujetStatut": serializers.CharField()}
)
MesSujets = doc_serializer(
    "SujetMesSujetsMpme",
    {
        "capacites": Capacites(many=True),
        "candidatures": doc_serializer(
            "SujetMesCandidatures",
            {
                "id": serializers.UUIDField(),
                "sujetCode": serializers.CharField(),
                "sujetTitre": serializers.CharField(),
                "status": serializers.CharField(),
                "submittedAt": serializers.DateTimeField(allow_null=True),
            },
        )(many=True),
        "invitations": Invitation(many=True),
        "donneurOrdre": doc_serializer(
            "SujetMpmeDonneurOrdre", {"peutValider": serializers.BooleanField(), "lien": serializers.CharField(allow_null=True)}
        )(),
    },
    "Une même entreprise peut être porteur et donneur d'ordre, sur des sujets différents.",
)

LIST_PARAMS = [
    OpenApiParameter("elargir", bool, description="Tout le catalogue publié au lieu des sujets routés."),
    OpenApiParameter("q", str, description="Mot-clé (code ou titre)."),
    OpenApiParameter("niveau", str, enum=NiveauInvestissement.values),
    OpenApiParameter("statut", str, enum=["A_VALIDER", "OUVERT"]),
    OpenApiParameter("guichet", str, description="Guichet de suivi (GCL-MVCS ou MVCS)."),
    OpenApiParameter("province", str),
    OpenApiParameter("page", int),
    OpenApiParameter("pageSize", int, description="Défaut : 25, au plus 100."),
]


def _data(value, status=200):
    return Response({"data": value}, status=status)


# --- Vues MPME ----------------------------------------------------------------------------------------------------------


class MpmeSujetListView(SujetsView):
    required_permission = CAPACITY

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeList",
        summary="Sujets pour votre entreprise",
        description=(
            "`sujet:capacity`. Routage : compétences du sujet ∩ compétences déclarées, ou guichet déclaré ; province du sujet "
            "déclarée ou « toutes provinces ». Sans déclaration : secteur de la fiche entreprise. Lourds et moyens d'abord, "
            "légers avec la mention « entreprise d'accueil ». `elargir=true` : tout le catalogue publié."
        ),
        parameters=LIST_PARAMS,
        responses={200: envelope(MpmeList)},
        errors_=(403,),
    )
    def get(self, request):
        return _data(capacite.list_for_mpme(self.auth, request.query_params))


class MpmeProfilView(SujetsView):
    required_permission = CAPACITY

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeProfil",
        summary="Services et compétences de l'entreprise",
        description="`sujet:capacity`. Déclaration facultative ; clés de routage effectivement utilisées.",
        responses={200: envelope(Profil)},
        errors_=(403,),
    )
    def get(self, request):
        capacite.require_mpme(self.auth)
        return _data(capacite.profil_dict(self.auth.user_id))

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeProfilUpdate",
        summary="Déclarer ses services et compétences",
        description="`sujet:capacity`. Domaines du référentiel unique, guichets (hors DSEC), provinces ; journal d'audit.",
        request=MpmeProfilCapaciteInput,
        responses={200: envelope(Profil)},
        errors_=(400, 403),
    )
    def put(self, request):
        return _data(capacite.save_profil(self.auth, validate(MpmeProfilCapaciteInput, request.data)))


class MesSujetsView(SujetsView):
    required_permission = CAPACITY

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeMesSujets",
        summary="Mes sujets (porteur et donneur d'ordre)",
        description="`sujet:capacity`. Déclarations de capacité, candidatures, invitations ; lien vers la validation si le compte valide aussi.",
        responses={200: envelope(MesSujets)},
        errors_=(403,),
    )
    def get(self, request):
        return _data(capacite.mes_sujets(self.auth))


class InvitationsEnvoyeesView(SujetsView):
    required_permission = CAPACITY

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeInvitations",
        summary="Invitations de binôme envoyées",
        description="`sujet:capacity`.",
        responses={200: envelope(Invitation, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        return _data(capacite.invitations_envoyees(self.auth))


class InvitationAnnulationView(SujetsView):
    required_permission = CAPACITY

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeInvitationCancel",
        summary="Annuler une invitation ou mettre fin à un binôme",
        description=(
            "`sujet:capacity`, invitation de l'appelant seulement (404 sinon). Refusé si le jeune chercheur est associé à une "
            "candidature en cours. Fin du dernier binôme accepté : conversation en lecture seule."
        ),
        parameters=[ID],
        request=None,
        responses={200: envelope(Invitation)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):  # noqa: A002 (nom du parametre de route)
        return _data(capacite.annuler(self.auth, id))


class MpmeSujetDetailView(SujetsView):
    required_permission = CAPACITY

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeRetrieve",
        summary="Un sujet vu par la MPME",
        description="`sujet:capacity`. Fiche, statut affiché, nombre d'entreprises capables, sa déclaration, ses invitations, ses actions.",
        parameters=[CODE],
        responses={200: envelope(MpmeDetail)},
        errors_=(403, 404),
    )
    def get(self, request, code):
        return _data(capacite.detail_for_mpme(self.auth, code))


class CapaciteView(SujetsView):
    required_permission = CAPACITY

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeCapacite",
        summary="Nous pouvons réaliser ce sujet",
        description=(
            "`sujet:capacity`. Avant l'ouverture (sujets moyens et lourds) : équipements, personnel, références, pièces "
            "facultatives, accord de transmission du profil aux valideurs. Sujet léger : « Proposer d'accueillir le projet ». "
            "Guichet DSEC : 409 `SUJET_HORS_LIGNE`. Réponse : message de confirmation (doc 2 §9.5)."
        ),
        parameters=[CODE],
        request=MpmeCapaciteInput,
        responses={200: envelope(CapaciteResult)},
        errors_=(400, 403, 404, 409),
    )
    def put(self, request, code):
        return _data(capacite.declarer_capacite(self.auth, code, validate(MpmeCapaciteInput, request.data)))

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeCapaciteRetirer",
        summary="Retirer sa déclaration de capacité",
        description="`sujet:capacity`.",
        parameters=[CODE],
        responses={200: envelope(CompteSeul)},
        errors_=(403, 404),
    )
    def delete(self, request, code):
        return _data(capacite.retirer_capacite(self.auth, code))


class ChercheursView(SujetsView):
    required_permission = CAPACITY

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeChercheurs",
        summary="Étudiants-chercheurs qui suivent le sujet",
        description="`sujet:capacity`. Sujets moyens et lourds ouverts aux MPME. Profil résumé, sans coordonnées.",
        parameters=[CODE],
        responses={200: envelope(Chercheur, many=True)},
        errors_=(403, 404, 409),
    )
    def get(self, request, code):
        return _data(capacite.chercheurs_du_sujet(self.auth, code))


class InviterView(SujetsView):
    required_permission = CAPACITY

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeInviter",
        summary="Inviter un jeune chercheur à former un binôme",
        description=(
            "`sujet:capacity`. Le chercheur doit suivre le sujet (aucune recherche de comptes). Notification « Invitation à "
            "former un binôme » ; 30 invitations par jour au plus."
        ),
        parameters=[CODE],
        request=MpmeInvitationBinomeInput,
        responses={201: envelope(Invitation)},
        errors_=(400, 403, 404, 409),
    )
    def post(self, request, code):
        return _data(capacite.inviter(self.auth, code, validate(MpmeInvitationBinomeInput, request.data)), 201)


class CandidatureView(SujetsView):
    required_permission = CAPACITY

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeCandidature",
        summary="Ma candidature sur ce sujet",
        description="`sujet:capacity`. `null` si aucune.",
        parameters=[CODE],
        responses={200: envelope(Candidature)},
        errors_=(403, 404),
    )
    def get(self, request, code):
        return _data(candidatures.ma_candidature(self.auth, code))

    @api_doc(
        tag=TAG,
        operation_id="sujetsMpmeCandidater",
        summary="Candidater comme porteur",
        description=(
            "`sujet:capacity`. Sujet ouvert, moyen ou lourd, porteurs admis comprenant les MPME, hors DSEC. Au moins un jeune "
            "chercheur associé (invitation acceptée) de moins de 40 ans à la date du dépôt (409 `JEUNE_CHERCHEUR_REQUIS` ou "
            "`JEUNE_CHERCHEUR_INELIGIBLE`). Crée la candidature dans le circuit existant (guichet de suivi du sujet). "
            "Participation et trésorerie : facultatives, chiffrées, jamais montrées au jury ni aux évaluateurs."
        ),
        parameters=[CODE],
        request=MpmeCandidatureInput,
        responses={201: envelope(CandidatureResult)},
        errors_=(400, 403, 404, 409),
    )
    def post(self, request, code):
        return _data(candidatures.deposer(self.auth, code, validate(MpmeCandidatureInput, request.data)), 201)


class CandidatureDetailView(SujetsView):
    # Tout autre compte (dont le Jury Special) doit recevoir 404, pas 403 : controle objet dans candidatures.detail.
    required_permission = AUTHENTICATED

    @api_doc(
        tag=TAG,
        operation_id="sujetsCandidatureEntreprise",
        summary="Candidature d'une MPME porteuse",
        description=(
            "Entreprise, évaluateurs habilités sur le guichet, responsable du suivi du sujet ; 404 pour tout autre compte "
            "(dont le Jury Spécial). Participation : entreprise et responsable du suivi seulement. Lecture d'un tiers journalisée."
        ),
        parameters=[ID],
        responses={200: envelope(Candidature)},
        errors_=(404,),
    )
    def get(self, request, id):  # noqa: A002
        return _data(candidatures.detail(self.auth, id))


# --- Jeune chercheur, liste d'attente, fiche, personnel ------------------------------------------------------------------


class InvitationsRecuesView(SujetsView):
    required_permission = ("role:STUDENT", "role:RESEARCHER")  # capacite.CHERCHEUR_ROLES

    @api_doc(
        tag=TAG,
        operation_id="sujetsBinomeInvitations",
        summary="Invitations de binôme reçues",
        description="Étudiants-chercheurs (STUDENT, RESEARCHER). Les invitations annulées par l'entreprise ne sont pas listées.",
        responses={200: envelope(Invitation, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        return _data(capacite.invitations_recues(self.auth))


class InvitationReponseView(SujetsView):
    required_permission = ("role:STUDENT", "role:RESEARCHER")  # invite seulement : capacite.repondre

    @api_doc(
        tag=TAG,
        operation_id="sujetsBinomeRepondre",
        summary="Accepter ou refuser une invitation de binôme",
        description=(
            "Le chercheur invité seulement (404 sinon). Acceptée : ouverture (ou réouverture) de la conversation BINOME dans la "
            "messagerie, lisible des deux seuls participants ; l'entreprise est prévenue."
        ),
        parameters=[ID],
        request=BinomeReponseInput,
        responses={200: envelope(Invitation)},
        errors_=(400, 404, 409),
    )
    def post(self, request, id):  # noqa: A002
        data = validate(BinomeReponseInput, request.data)
        return _data(capacite.repondre(self.auth, id, data["decision"]))


class SuiviView(SujetsView):
    required_permission = "sujet:follow"

    @api_doc(
        tag=TAG,
        operation_id="sujetsSuivre",
        summary="Suivre ce sujet (liste d'attente)",
        description="`sujet:follow`. Prévenu à l'ouverture ; la MPME peut inviter les étudiants-chercheurs qui suivent un sujet.",
        parameters=[CODE],
        request=None,
        responses={200: envelope(Suivi)},
        errors_=(403, 404, 409),
    )
    def post(self, request, code):
        return _data(capacite.suivre(self.auth, code))

    @api_doc(
        tag=TAG,
        operation_id="sujetsNePlusSuivre",
        summary="Ne plus suivre ce sujet",
        description="`sujet:follow`.",
        parameters=[CODE],
        responses={200: envelope(Suivi)},
        errors_=(403, 404),
    )
    def delete(self, request, code):
        return _data(capacite.ne_plus_suivre(self.auth, code))


class CapacitesCompteView(SujetsView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=TAG,
        operation_id="sujetsCapacitesCompte",
        summary="Nombre d'entreprises capables",
        description="Toute session. Indiqué aux donneurs d'ordre sur la fiche (doc 2 §5.2) ; aucune identité.",
        parameters=[CODE],
        responses={200: envelope(Compte)},
        errors_=(404,),
    )
    def get(self, request, code):
        return _data(capacite.compte_public(self.auth, code))


class CapacitesStaffView(SujetsView):
    required_permission = ("sujet:manage", "sujet:read-all", "sujet:officer", "sujet:committee")

    @api_doc(
        tag=TAG,
        operation_id="sujetsAdminCapacites",
        summary="Déclarations de capacité d'un sujet",
        description="Personnel de l'Incubateur. `accordTransmission` : profil transmissible aux valideurs. Lecture journalisée.",
        parameters=[CODE],
        responses={200: envelope(Manifestation, many=True)},
        errors_=(403, 404),
    )
    def get(self, request, code):
        return _data(capacite.list_capacites_staff(self.auth, code))
