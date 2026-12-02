"""
Routes /api/v1 des formulaires publics (dossier des contenus v1.8) et de leur administration.

Public : POST /contact/messages, POST /formulaires/<formulaire>, abonnements
(POST /formulaires/newsletter, /confirmer, /desinscrire), demandes d'invitation
(GET/POST /formulaires/evenements/<id>[/invitation]) et telechargement du Pack
Maturite 2027. Chaque envoi public exige la preuve de travail ALTCHA, respecte
une limite par route et une limite globale par IP, et ignore silencieusement
un envoi dont le champ piege `website` est rempli.

Administration : permission `contact:manage`.
"""

from urllib.parse import quote

from django.conf import settings
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework.response import Response

from contact import schemas as s
from contact import services
from contact.catalog import (
    FORM_SLUGS,
    FormKind,
    InvitationStatus,
    MessageStatus,
    NewsletterList,
    Subject,
    SubscriptionStatus,
)
from contact.inputs import (
    FORM_INPUTS,
    ContactMessageInput,
    InvitationDecisionInput,
    InvitationRequestInput,
    MessageUpdateInput,
    NewsletterSubscribeInput,
    NewsletterTokenInput,
    RoutingUpdateInput,
    SubmissionUpdateInput,
)
from contact.models import ContactMessage, EventInvitationRequest, FormSubmission
from core.errors import PayloadTooLargeError, ValidationError
from core.openapi import Message, api_doc, envelope
from core.validators import validate
from core.views import ApiView

PUBLIC_SUBMIT_LIMIT = (5, 600)
PUBLIC_TOKEN_LIMIT = (20, 600)
PUBLIC_READ_LIMIT = (60, 60)
LIST_LIMIT = 500

PROTECTION = (
    "Public. Preuve de travail `altcha` exigee (defi : GET /anti-robot/defi) ; 5 envois / 10 min / IP sur la route et "
    "20 envois / heure / IP tous formulaires confondus. `consent` doit valoir `true`. Champ piege `website` : s'il est "
    "rempli, la reponse est identique mais rien n'est enregistre ni envoye. Texte brut uniquement (toute balise HTML est "
    "refusee), cles inconnues refusees."
)

ID_PARAM = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")


def _file_response(content: bytes, content_type: str, filename: str, cache: str = "no-store") -> HttpResponse:
    response = HttpResponse(content, content_type=content_type)
    response["Content-Disposition"] = f"attachment; filename=\"{quote(filename, safe='-_.!~*()')}\"; filename*=UTF-8''{quote(filename, safe='')}"
    response["Cache-Control"] = cache
    response["X-Content-Type-Options"] = "nosniff"
    return response


class PublicSubmitView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_SUBMIT_LIMIT


# --- Contact (B12) ----------------------------------------------------------------------------------------------------


class ContactMessageView(PublicSubmitView):
    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="contactMessageCreate",
        summary="Envoyer un message au Programme",
        description=(
            "Formulaire « Écrivez-nous » (B12). Le message est route vers l'adresse interne de son objet (table de "
            "routage) ; l'expediteur recoit un accuse de reception (« Nous répondons sous 5 jours ouvrables. »). " + PROTECTION
        ),
        request=ContactMessageInput,
        responses={201: OpenApiResponse(envelope(s.Receipt), description="Message enregistre.")},
    )
    def post(self, request):
        data = validate(ContactMessageInput, request.data)
        if not services.guard_public_submission(data):
            return Response({"data": {"reference": services.fake_reference(ContactMessage)}}, status=201)
        message = services.submit_contact(data)
        return Response({"data": {"reference": message.reference}}, status=201)


# --- Formulaires publics --------------------------------------------------------------------------------------------------


def _camel(slug: str) -> str:
    return "".join(part.title() for part in slug.split("-"))


def _form_view(kind: FormKind) -> type[ApiView]:
    input_class = FORM_INPUTS[kind]
    extra = (
        " Pack Maturite 2027 : si le PDF est publie, la reponse porte `downloadUrl` (lien signe, 30 jours) ; sinon la "
        "demande est conservee et le PDF est envoye par courriel des sa publication."
        if kind == FormKind.PACK_MATURITE
        else ""
    )

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id=f"formulaires{_camel(FORM_SLUGS[kind])}Create",
        summary=f"Formulaire : {kind.label}",
        description=f"Demande routee vers l'adresse interne du formulaire ; accuse de reception a l'expediteur.{extra} {PROTECTION}",
        request=input_class,
        responses={201: OpenApiResponse(envelope(s.FormReceipt), description="Demande enregistree.")},
    )
    def post(self, request):
        data = validate(input_class, request.data)
        if not services.guard_public_submission(data):
            fake = {"reference": services.fake_reference(FormSubmission)}
            if kind == FormKind.PACK_MATURITE:
                fake.update(pack_available=False, download_url=None)
            return Response({"data": fake}, status=201)
        submission, extra_data = services.submit_form(kind, data)
        return Response({"data": {"reference": submission.reference, **extra_data}}, status=201)

    return type(f"{_camel(FORM_SLUGS[kind])}FormView", (PublicSubmitView,), {"post": post, "__module__": __name__})


FORM_VIEWS = {kind: _form_view(kind) for kind in FormKind}


class PackDownloadView(ApiView):
    public = True
    anonymous_rate_limit = (30, 60)

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesPackMaturiteDownload",
        summary="Telecharger le Pack Maturite 2027",
        description=(
            "Public, 30 requetes/min/IP. `jeton` : lien signe recu apres le formulaire (valable 30 jours). 404 si le "
            "jeton est invalide ou expire, ou si aucun PDF n'est publie."
        ),
        parameters=[OpenApiParameter("jeton", str, required=True, description="Jeton signe du lien de telechargement.")],
        responses={(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="PDF publie.")},
        errors_=(404,),
    )
    def get(self, request):
        content, document = services.resolve_pack_download(request.query_params.get("jeton"))
        return _file_response(content, document.mime_type, document.original_name, cache="private, max-age=300")


class PackAvailabilityView(ApiView):
    public = True
    anonymous_rate_limit = (60, 60)

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesPackMaturiteAvailability",
        summary="Disponibilite du Pack Maturite 2027",
        description=(
            "Public, 60 requetes/min/IP. `available` : un PDF est publie (le bouton « Télécharger le Pack Maturité 2027 "
            "(PDF) » du site mene alors au formulaire, qui remet le PDF apres saisie du nom, de l'entreprise et du courriel)."
        ),
        responses={200: envelope(s.PackAvailability)},
    )
    def get(self, request):
        return Response({"data": services.pack_availability()})


# --- Abonnements (B1, B10) --------------------------------------------------------------------------------------------------


class NewsletterSubscribeView(PublicSubmitView):
    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="newsletterSubscribe",
        summary="S'abonner aux actualites ou a l'agenda par courriel",
        description=(
            "Double consentement : un lien de confirmation (7 jours) est envoye ; rien n'est diffuse avant le clic. Seuls "
            "l'adresse et le consentement sont conserves (plus nom et organisation facultatifs pour la liste INDEX_LSO). "
            "Reponse identique que l'adresse soit deja inscrite ou non. " + PROTECTION
        ),
        request=NewsletterSubscribeInput,
        responses={202: OpenApiResponse(envelope(Message), description="Courriel de confirmation envoye.")},
    )
    def post(self, request):
        data = validate(NewsletterSubscribeInput, request.data)
        if services.guard_public_submission(data):
            services.subscribe(data["list"], data["email"], data.get("full_name", ""), data.get("organization", ""))
        return Response({"data": {"message": "Un courriel de confirmation vous a été envoyé."}}, status=202)


class NewsletterConfirmView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_TOKEN_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="newsletterConfirm",
        summary="Confirmer un abonnement",
        description="Public, 20 requetes / 10 min / IP. Jeton du lien de confirmation (7 jours). Idempotent.",
        request=NewsletterTokenInput,
        responses={200: envelope(s.SubscriptionState)},
        errors_=(404,),
    )
    def post(self, request):
        data = validate(NewsletterTokenInput, request.data)
        subscription = services.confirm_subscription(data["token"])
        return Response({"data": {"list": subscription.list, "status": subscription.status}})


class NewsletterUnsubscribeView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_TOKEN_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="newsletterUnsubscribe",
        summary="Se desinscrire",
        description="Public, 20 requetes / 10 min / IP. Jeton du lien de desinscription (sans expiration). Idempotent.",
        request=NewsletterTokenInput,
        responses={200: envelope(s.SubscriptionState)},
        errors_=(404,),
    )
    def post(self, request):
        data = validate(NewsletterTokenInput, request.data)
        subscription = services.unsubscribe(data["token"])
        return Response({"data": {"list": subscription.list, "status": subscription.status}})


# --- Demandes d'invitation (B10) -------------------------------------------------------------------------------------------


class InvitationEventView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesEvenementDetail",
        summary="Resume d'un evenement ouvert aux demandes d'invitation",
        description="Public, 60 requetes/min/IP. 404 si l'evenement est inconnu, passe, annule ou termine.",
        parameters=[ID_PARAM],
        responses={200: envelope(s.PublicEvent)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.event_json(services.open_event(id))})


class InvitationRequestView(PublicSubmitView):
    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesInvitationCreate",
        summary="Demander une invitation a un evenement",
        description=(
            "Formulaire « Demander une invitation » (B10) : nom, institution, fonction, courriel, motif. La demande est "
            "validee par le Programme, qui envoie l'invitation nominative. 404 si l'evenement n'est pas ouvert. Une "
            "demande deja en attente pour la meme adresse n'est pas dupliquee. " + PROTECTION
        ),
        parameters=[ID_PARAM],
        request=InvitationRequestInput,
        responses={201: OpenApiResponse(envelope(s.Receipt), description="Demande enregistree.")},
        errors_=(404,),
    )
    def post(self, request, id):
        data = validate(InvitationRequestInput, request.data)
        event = services.open_event(id)
        if not services.guard_public_submission(data):
            return Response({"data": {"reference": services.fake_reference(EventInvitationRequest)}}, status=201)
        invitation = services.request_invitation(event, data)
        return Response({"data": {"reference": invitation.reference}}, status=201)


# --- Administration ------------------------------------------------------------------------------------------------------


class AdminView(ApiView):
    required_permission = "contact:manage"


class AdminMessageListView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContactMessagesList",
        summary="Lister les messages de contact",
        description=f"Permission `contact:manage`. {LIST_LIMIT} messages au plus, les plus recents d'abord.",
        parameters=[
            OpenApiParameter("subject", str, enum=Subject.values, description="Filtre par objet."),
            OpenApiParameter("status", str, enum=MessageStatus.values, description="Filtre par statut."),
            OpenApiParameter("q", str, description="Recherche : nom, courriel ou reference."),
        ],
        responses={200: envelope(s.ContactMessageSchema, many=True)},
    )
    def get(self, request):
        q = request.query_params
        qs = services.list_messages(q.get("subject"), q.get("status"), (q.get("q") or "").strip()[:100])
        return Response({"data": [services.message_json(m) for m in qs[:LIST_LIMIT]]})


class AdminMessageAssignablesView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContactAssignables",
        summary="Administrateurs attribuables",
        description="Permission `contact:manage`. Administrateurs actifs auxquels un message peut etre attribue.",
        responses={200: envelope(s.Assignable, many=True)},
    )
    def get(self, request):
        return Response({"data": services.assignable_users()})


class AdminMessageDetailView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContactMessageDetail",
        summary="Detail d'un message",
        description="Permission `contact:manage`.",
        parameters=[ID_PARAM],
        responses={200: envelope(s.ContactMessageSchema)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.message_json(services.get_message(id))})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContactMessageUpdate",
        summary="Attribuer, router, annoter ou clore un message",
        description=(
            "Permission `contact:manage`. `assignedToId` : administrateur actif (null pour retirer) ; un message NEW "
            "attribue passe IN_PROGRESS. `status: CLOSED` clot le message. Chaque modification compte comme un echange "
            "(point de depart de la duree de conservation de 2 ans). 409 si le message a ete anonymise."
        ),
        parameters=[ID_PARAM],
        request=MessageUpdateInput,
        responses={200: envelope(s.ContactMessageSchema)},
        errors_=(404, 409),
    )
    def patch(self, request, id):
        data = validate(MessageUpdateInput, request.data)
        return Response({"data": services.message_json(services.update_message(id, data, self.auth.user_id))})


KIND_PARAM = OpenApiParameter("kind", str, enum=FormKind.values, description="Filtre par formulaire.")
STATUS_PARAM = OpenApiParameter("status", str, enum=MessageStatus.values, description="Filtre par statut.")


class AdminSubmissionListView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminFormSubmissionsList",
        summary="Lister les demandes des formulaires publics",
        description=f"Permission `contact:manage`. {LIST_LIMIT} demandes au plus, les plus recentes d'abord.",
        parameters=[KIND_PARAM, STATUS_PARAM],
        responses={200: envelope(s.FormSubmissionSchema, many=True)},
    )
    def get(self, request):
        qs = services.list_submissions(request.query_params.get("kind"), request.query_params.get("status"))
        return Response({"data": [services.submission_json(x) for x in qs[:LIST_LIMIT]]})


class AdminSubmissionExportView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminFormSubmissionsExport",
        summary="Exporter les demandes en CSV",
        description="Permission `contact:manage`. Point-virgule, UTF-8 avec BOM ; formules neutralisees (Excel).",
        parameters=[KIND_PARAM, STATUS_PARAM],
        responses={(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier CSV.")},
    )
    def get(self, request):
        kind = request.query_params.get("kind")
        content = services.submissions_csv(kind, request.query_params.get("status"))
        name = f"formulaires-{FORM_SLUGS.get(kind, 'tous') if kind in FormKind.values else 'tous'}.csv"
        return _file_response(content, "text/csv; charset=utf-8", name)


class AdminSubmissionDetailView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminFormSubmissionUpdate",
        summary="Changer le statut ou les notes d'une demande",
        description="Permission `contact:manage`. 409 si la demande a ete anonymisee.",
        parameters=[ID_PARAM],
        request=SubmissionUpdateInput,
        responses={200: envelope(s.FormSubmissionSchema)},
        errors_=(404, 409),
    )
    def patch(self, request, id):
        data = validate(SubmissionUpdateInput, request.data)
        return Response({"data": services.submission_json(services.update_submission(id, data, self.auth.user_id))})


class AdminPackView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminPackMaturiteStatus",
        summary="Etat du Pack Maturite 2027",
        description="Permission `contact:manage`. PDF publie et nombre de demandes en attente.",
        responses={200: envelope(s.PackStatus)},
    )
    def get(self, request):
        return Response({"data": services.pack_status()})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminPackMaturitePublish",
        summary="Publier le PDF du Pack Maturite 2027",
        description=(
            "Permission `contact:manage`. Multipart, champ `file` (PDF, 50 Mo au plus) : verifie, neutralise, chiffre et "
            "analyse comme tout document. Des que le PDF est utilisable, chaque demande en attente recoit son lien par "
            "courriel (tache `contact.tasks.dispatch_pack_maturity`, rejouee chaque heure)."
        ),
        request={"multipart/form-data": s.PackUploadForm},
        responses={201: OpenApiResponse(envelope(s.PackStatus), description="PDF publie.")},
        errors_=(413,),
    )
    def post(self, request):
        try:
            content_length = int(request.META.get("CONTENT_LENGTH") or 0)
        except ValueError:
            content_length = 0
        if content_length > settings.MAX_UPLOAD_SIZE_BYTES:
            raise PayloadTooLargeError()
        upload = request.FILES.get("file")
        if upload is None:
            raise ValidationError("Aucun fichier fourni.")
        return Response({"data": services.publish_pack(upload.read(), upload.name, self.auth.user_id)}, status=201)


LIST_PARAM = OpenApiParameter("list", str, enum=NewsletterList.values, description="Filtre par liste.")
SUB_STATUS_PARAM = OpenApiParameter("status", str, enum=SubscriptionStatus.values, description="Filtre par statut.")


class AdminSubscriptionListView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminNewsletterSubscriptionsList",
        summary="Lister les abonnements par courriel",
        description="Permission `contact:manage`. 1 000 abonnements au plus, les plus recents d'abord.",
        parameters=[LIST_PARAM, SUB_STATUS_PARAM],
        responses={200: envelope(s.SubscriptionSchema, many=True)},
    )
    def get(self, request):
        qs = services.list_subscriptions(request.query_params.get("list"), request.query_params.get("status"))
        return Response({"data": [services.subscription_json(x) for x in qs[:1000]]})


class AdminSubscriptionExportView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminNewsletterSubscriptionsExport",
        summary="Exporter les abonnements en CSV",
        description="Permission `contact:manage`. Par defaut, les abonnements confirmes seulement (`status`).",
        parameters=[LIST_PARAM, SUB_STATUS_PARAM],
        responses={(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier CSV.")},
    )
    def get(self, request):
        status = request.query_params.get("status") or SubscriptionStatus.CONFIRMED
        content = services.subscriptions_csv(request.query_params.get("list"), status)
        return _file_response(content, "text/csv; charset=utf-8", "abonnements.csv")


class AdminInvitationEventsView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminInvitationEvents",
        summary="Evenements et demandes d'invitation",
        description="Permission `contact:manage`. 200 evenements au plus, les plus recents d'abord, avec leurs compteurs.",
        responses={200: envelope(s.EventInvitationSummary, many=True)},
    )
    def get(self, request):
        return Response({"data": services.events_with_invitations()})


class AdminInvitationListView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminInvitationRequestsList",
        summary="Lister les demandes d'invitation",
        description=f"Permission `contact:manage`. {LIST_LIMIT} demandes au plus.",
        parameters=[
            OpenApiParameter("eventId", OpenApiTypes.UUID, description="Filtre par evenement."),
            OpenApiParameter("status", str, enum=InvitationStatus.values, description="Filtre par statut."),
        ],
        responses={200: envelope(s.InvitationRequestSchema, many=True)},
    )
    def get(self, request):
        qs = services.list_invitations(request.query_params.get("eventId"), request.query_params.get("status"))
        return Response({"data": [services.invitation_json(x) for x in qs[:LIST_LIMIT]]})


class AdminInvitationDecisionView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminInvitationDecide",
        summary="Accepter ou refuser une demande d'invitation",
        description=(
            "Permission `contact:manage`. ACCEPTED envoie l'invitation nominative par courriel ; REFUSED envoie une "
            "reponse courtoise. 409 si la demande a deja ete traitee."
        ),
        parameters=[ID_PARAM],
        request=InvitationDecisionInput,
        responses={200: envelope(s.InvitationRequestSchema)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(InvitationDecisionInput, request.data)
        invitation = services.decide_invitation(id, data["decision"], data.get("admin_notes"), self.auth.user_id)
        return Response({"data": services.invitation_json(invitation)})


class AdminRoutingView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContactRoutingList",
        summary="Table de routage des messages",
        description="Permission `contact:manage`. Une ligne par objet du contact et par formulaire, avec l'adresse par defaut.",
        responses={200: envelope(s.RoutingRow, many=True)},
    )
    def get(self, request):
        return Response({"data": services.list_routing()})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContactRoutingUpdate",
        summary="Modifier la table de routage",
        description="Permission `contact:manage`. Lignes inconnues refusees ; chaque changement est journalise.",
        request=RoutingUpdateInput,
        responses={200: envelope(s.RoutingRow, many=True)},
    )
    def put(self, request):
        data = validate(RoutingUpdateInput, request.data)
        return Response({"data": services.update_routing(data["rules"], self.auth.user_id)})
