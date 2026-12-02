"""
Routes /api/v1 de l'application `fiches` (analyse et recommandations du 9 novembre 2026).

Public :
- GET  /fiches/guichets                 : date de mise a jour et nombre de besoins de chaque guichet (§9) ;
- GET  /fiches/guichets/<slug>          : chaine besoin, exigences, offre locale, ecart, actions, opportunites (§3) ;
- POST /fiches/signalements             : « Signaler une fiche obsolète ou erronée » (§7) ;
- GET  /fiches/resultats                : resultats du Programme, avec periode, methode et limites (§8).
Administration (`fiche-report:manage`, ou `fiche-report:read-routed` pour le responsable de suivi destinataire) :
- GET   /admin/fiches/signalements ;
- PATCH /admin/fiches/signalements/<id>.
"""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from contact import services as contact_services
from core.openapi import api_doc, doc_serializer, envelope
from core.validators import validate
from core.views import ApiView
from fiches import chaine, resultats, signalements
from fiches.catalog import ReportStatus
from fiches.inputs import FicheReportInput, FicheReportUpdateInput

TAG_PUBLIC = "Fiches publiques"
TAG_ADMIN = "Fiches publiques (administration)"
READ_LIMIT = (120, 60)
SUBMIT_LIMIT = (5, 600)

_str = serializers.CharField
_null_str = lambda **kw: serializers.CharField(allow_null=True, **kw)  # noqa: E731

GuichetHead = doc_serializer(
    "FicheGuichetHead",
    {"code": _str(), "slug": _str(), "name": _str(), "isSensitive": serializers.BooleanField()},
)
GuichetSummaryRow = doc_serializer(
    "FicheGuichetSummary",
    {
        "code": _str(),
        "slug": _str(),
        "name": _str(),
        "isSensitive": serializers.BooleanField(),
        "misAJourLe": serializers.DateTimeField(allow_null=True),
        "besoinsConfirmes": serializers.IntegerField(allow_null=True, help_text="Nul pour GCL-DSEC."),
        "pistes": serializers.IntegerField(allow_null=True, help_text="Nul pour GCL-DSEC."),
    },
)
Besoin = doc_serializer(
    "FicheBesoin",
    {
        "source": _str(help_text="PROBLEME, SUJET ou TDR."),
        "sourceLabel": _str(),
        "reference": _str(help_text="Identifiant du verrou, code du sujet ou paragraphe du TDR."),
        "titre": _str(),
        "acheteur": _null_str(help_text="Nom de l'entreprise (verrou non anonyme seulement)."),
        "statutLabel": _str(),
        "confirmation": _str(help_text="CONFIRME (besoin confirme par un acheteur) ou PISTE (piste a confirmer)."),
        "confirmationLabel": _str(),
        "misAJourLe": serializers.DateTimeField(allow_null=True),
        "echeance": serializers.DateTimeField(allow_null=True),
        "ouvert": serializers.BooleanField(),
        "lien": _null_str(),
        "province": _null_str(required=False),
        "nature": _str(required=False),
        "niveau": _str(required=False),
    },
)
Responsable = doc_serializer(
    "FicheResponsable",
    {
        "designe": serializers.BooleanField(),
        "fonction": _str(),
        "contactPath": _str(help_text="Formulaire du site, jamais un contact personnel."),
    },
)
SousGuichet = doc_serializer("FicheTdrSousGuichet", {"nom": _str(), "objectif": _str(), "exemples": _str()})
Tdr = doc_serializer(
    "FicheTdr",
    {
        "reference": _str(),
        "version": _str(),
        "contexte": serializers.ListField(child=_str()),
        "objectifs": serializers.ListField(child=_str()),
        "sousGuichets": SousGuichet(many=True),
        "entreprisesConcernees": _str(),
    },
)
Gouvernance = doc_serializer(
    "FicheGouvernance",
    {"dispositions": serializers.ListField(child=_str()), "problematiques": _str(), "acheteurs": _str()},
)
Besoins = doc_serializer(
    "FicheBesoins",
    {
        "confirmes": Besoin(many=True),
        "pistes": Besoin(many=True),
        "pistesTdr": Besoin(many=True),
        "pistesTdrIntro": _str(),
        "totalConfirmes": serializers.IntegerField(),
        "totalPistes": serializers.IntegerField(),
        "nombreProblematiques": serializers.IntegerField(),
        "nombreSujets": serializers.IntegerField(),
    },
)
Exigences = doc_serializer(
    "FicheExigences",
    {
        "programme": serializers.ListField(child=_str()),
        "acheteurs": _str(),
        "volumesPrix": _str(),
        "livraisonCalendrier": _str(),
        "commandePublique": _str(),
    },
)
OffreLocale = doc_serializer(
    "FicheOffreLocale",
    {"mpmeDeclarees": serializers.IntegerField(allow_null=True), "masque": serializers.BooleanField(), "note": _str()},
)
Ecart = doc_serializer(
    "FicheEcart",
    {
        "imports": _null_str(),
        "contexte": serializers.ListField(child=_str()),
        "objectifs": serializers.ListField(child=_str()),
        "capacitesLocales": _str(),
    },
)
Actions = doc_serializer(
    "FicheActions",
    {"apresJury": _str(), "accesMarche": _str(), "laureats": serializers.ListField(child=_str()), "gratuite": _str()},
)
Evenement = doc_serializer(
    "FicheEvenement", {"id": _str(), "nom": _str(), "type": _str(), "ville": _str(), "debut": serializers.DateTimeField()}
)
AppelCandidatures = doc_serializer("FicheAppelCandidatures", {"ouvert": serializers.BooleanField(), "periode": _null_str()})
Opportunites = doc_serializer(
    "FicheOpportunites",
    {
        "sujetsOuverts": Besoin(many=True),
        "verrousOuverts": Besoin(many=True),
        "appelCandidatures": AppelCandidatures(),
        "appelProblematiques": _str(),
        "participer": doc_serializer("FicheParticiper", {"profil": _str(), "demarche": _str()})(many=True),
        "evenements": Evenement(many=True),
    },
)
Chaine = doc_serializer(
    "FicheGuichetChaine",
    {
        "guichet": GuichetHead(),
        "sujetsActifs": serializers.BooleanField(help_text="Module Sujets ouvert (SUJETS_ENABLED)."),
        "responsable": Responsable(),
        "tdr": Tdr(allow_null=True),
        "informationACompleter": _str(),
        "misAJourLe": serializers.DateTimeField(allow_null=True),
        "gouvernance": Gouvernance(allow_null=True, help_text="GCL-DSEC seulement."),
        "besoins": Besoins(allow_null=True),
        "exigences": Exigences(allow_null=True),
        "offreLocale": OffreLocale(allow_null=True, help_text="Nul si le module Sujets est ferme ou pour GCL-DSEC."),
        "ecart": Ecart(allow_null=True),
        "actions": Actions(allow_null=True),
        "opportunites": Opportunites(allow_null=True),
    },
    "Chaine du besoin a la capacite d'un guichet ; GCL-DSEC : informations generales seulement.",
)
Detail = doc_serializer("FicheResultatDetail", {"label": _str(), "valeur": serializers.IntegerField(allow_null=True)})
Indicateur = doc_serializer(
    "FicheResultatIndicateur",
    {
        "cle": _str(),
        "titre": _str(),
        "valeur": serializers.IntegerField(allow_null=True, help_text="Nul : donnees en cours de constitution ou publication a venir."),
        "unite": _str(),
        "details": Detail(many=True),
        "statut": _str(help_text="PUBLIE, EN_CONSTITUTION ou A_VENIR."),
        "message": _null_str(),
        "methode": _str(),
        "limites": _str(),
        "source": _str(),
    },
)
Resultats = doc_serializer(
    "FicheResultats",
    {
        "calculeLe": serializers.DateTimeField(),
        "periode": _str(),
        "frequence": _str(),
        "perimetre": _str(),
        "indicateurs": Indicateur(many=True),
    },
)
Receipt = doc_serializer("FicheReportReceipt", {"reference": _str(), "destinataire": _str(help_text="Fonction du destinataire.")})
AdminReport = doc_serializer(
    "FicheReportAdmin",
    {
        "id": serializers.UUIDField(),
        "reference": _str(),
        "pagePath": _str(),
        "pageKind": _str(),
        "pageKindLabel": _str(),
        "objectRef": _str(),
        "guichetCode": _null_str(),
        "reason": _str(),
        "reasonLabel": _str(),
        "description": _str(),
        "contactName": _str(),
        "contactEmail": _str(),
        "routedToLabel": _str(),
        "routedToName": _null_str(),
        "status": _str(),
        "statusLabel": _str(),
        "adminNotes": _str(),
        "closedAt": serializers.DateTimeField(allow_null=True),
        "createdAt": serializers.DateTimeField(),
        "updatedAt": serializers.DateTimeField(),
    },
)
SLUG = OpenApiParameter("slug", OpenApiTypes.STR, OpenApiParameter.PATH, description="Slug (gcl-mvcs) ou code (GCL-MVCS) du guichet.")
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant du signalement.")


class GuichetSummariesView(ApiView):
    public = True
    anonymous_rate_limit = READ_LIMIT

    @api_doc(
        tag=TAG_PUBLIC,
        operation_id="fichesGuichetsList",
        summary="Les 12 guichets : date de mise a jour et besoins",
        description="Public, 120 requetes/min/IP. GCL-DSEC : date seulement, aucun compteur.",
        responses={200: envelope(GuichetSummaryRow, many=True)},
    )
    def get(self, request):
        return Response({"data": chaine.summaries()})


class GuichetChaineView(ApiView):
    public = True
    anonymous_rate_limit = READ_LIMIT

    @api_doc(
        tag=TAG_PUBLIC,
        operation_id="fichesGuichetChaine",
        summary="Chaine du besoin a la capacite d'un guichet",
        description=(
            "Public, 120 requetes/min/IP. Besoins (verrous publies, sujets publies ; « Besoin confirmé par un acheteur » "
            "distingue de « Piste à confirmer »), exigences et actions (TDR), offre locale (compteur agrege, case de moins de "
            "3 masquee), opportunites. Module Sujets ferme : verrous et TDR seulement. GCL-DSEC : informations generales."
        ),
        parameters=[SLUG],
        responses={200: envelope(Chaine)},
        errors_=(404,),
    )
    def get(self, request, slug):
        return Response({"data": chaine.chain(slug)})


class ResultatsView(ApiView):
    public = True
    anonymous_rate_limit = READ_LIMIT

    @api_doc(
        tag=TAG_PUBLIC,
        operation_id="fichesResultats",
        summary="Resultats du Programme",
        description=(
            "Public, 120 requetes/min/IP ; calcul mis en cache une heure. Chaque indicateur porte sa methode, ses limites et "
            "sa source ; sans donnee, `valeur` est nulle et `statut` vaut EN_CONSTITUTION (jamais un zero) ; aucun montant."
        ),
        responses={200: envelope(Resultats)},
    )
    def get(self, request):
        return Response({"data": resultats.get_results()})


class ReportSubmitView(ApiView):
    public = True
    anonymous_rate_limit = SUBMIT_LIMIT

    @api_doc(
        tag=TAG_PUBLIC,
        operation_id="fichesSignalementCreate",
        summary="Signaler une fiche obsolete ou erronee",
        description=(
            "Public. Preuve de travail `altcha`, 5 envois / 10 min / IP sur la route et 20 envois / heure / IP tous "
            "formulaires publics confondus ; champ piege `website` (rempli : reponse identique, rien n'est enregistre). "
            "Route vers le responsable de suivi du guichet de la page, sinon vers l'Incubateur. Courriel de contact "
            "facultatif ; s'il est donne, `consent` doit valoir `true`."
        ),
        request=FicheReportInput,
        responses={201: OpenApiResponse(envelope(Receipt), description="Signalement enregistre.")},
    )
    def post(self, request):
        data = validate(FicheReportInput, request.data)
        if not contact_services.guard_public_submission(data):
            return Response({"data": {"reference": signalements.fake_reference(), "destinataire": signalements.INCUBATEUR}}, status=201)
        report = signalements.submit(data)
        return Response({"data": {"reference": report.reference, "destinataire": report.routed_to_label}}, status=201)


ADMIN_ACCESS = (signalements.MANAGE, signalements.READ_ROUTED)


class AdminReportListView(ApiView):
    required_permission = ADMIN_ACCESS

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="adminFichesSignalementsList",
        summary="Signalements de fiches",
        description=(
            "`fiche-report:manage` (tous) ou `fiche-report:read-routed` (responsable de suivi : signalements qui lui sont "
            "routes). 500 au plus, les plus recents d'abord ; filtres `status`, `guichet` (code), `q`."
        ),
        parameters=[
            OpenApiParameter("status", str, enum=ReportStatus.values, description="Statut."),
            OpenApiParameter("guichet", str, description="Code du guichet (GCL-MVCS)."),
            OpenApiParameter("q", str, description="Reference, page ou texte."),
        ],
        responses={200: envelope(AdminReport, many=True)},
    )
    def get(self, request):
        p = request.query_params
        return Response({"data": signalements.admin_list(self.auth, status=p.get("status"), guichet=p.get("guichet"), q=p.get("q"))})


class AdminReportView(ApiView):
    required_permission = {"PATCH": ADMIN_ACCESS}

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="adminFichesSignalementUpdate",
        summary="Traiter un signalement de fiche",
        description="Memes droits que la liste ; statut et notes internes ; decision journalisee.",
        parameters=[ID],
        request=FicheReportUpdateInput,
        responses={200: envelope(AdminReport)},
        errors_=(404,),
    )
    def patch(self, request, id):
        data = validate(FicheReportUpdateInput, request.data)
        return Response({"data": signalements.update(self.auth, id, data)})
