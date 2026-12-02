"""
Routes du Registre GCL de la propriete reelle (Partie F) :

- /api/v1/propriete-reelle/* : declarant (MPME), beneficiaire effectif (lien a usage unique, sans compte),
  donneurs d'ordres (consultation controlee), fiche publique ;
- /api/v1/registre/* : Cellule de verification, Responsable du Registre, Comite de recours (MFA obligatoire).

Toute route repond 404 `REGISTRY_DISABLED` tant que `OWNERSHIP_REGISTRY_ENABLED` est faux (production, jusqu'a
l'adoption du reglement et l'avis juridique). Les regles sont dans `services`, les vues dans `presenters`.
"""

import datetime

from django.db.models import Q
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from applications.services import parse_uuid
from core.errors import NotFoundError, ValidationError
from core.openapi import api_doc, envelope
from core.permissions import AUTHENTICATED, ROLE_PERMISSIONS, AuthContext
from core.ratelimit import get_redis
from core.validators import validate
from core.views import ApiView
from ownership_registry import access, bods, controls, defaults, journal, params, pdf, presenters, services, stats
from ownership_registry import pieces as piece_store
from ownership_registry import schemas as s
from ownership_registry.models import (
    AgentProfile,
    AlertSignal,
    Appeal,
    AppealOutcome,
    AppealStatus,
    AuthorityTransmission,
    ConfidentialityEngagement,
    Consultation,
    ControlKind,
    DataRightsRequest,
    FlowKind,
    JournalEntry,
    JournalVerification,
    MeasureKind,
    Nature,
    OtpChannel,
    Outcome,
    PieceControl,
    RegistryCompany,
    RequestKind,
    RetentionReport,
    SectorThreshold,
    Status,
    TextCode,
    TextVersion,
)

FILE_RESPONSE = {(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier.")}


def _p(name: str, description: str = "Identifiant.") -> OpenApiParameter:
    return OpenApiParameter(name, OpenApiTypes.STR, OpenApiParameter.PATH, description=description)


ID = _p("id")


def ok(payload, status=200):
    return Response({"data": payload}, status=status)


def _file(data: bytes, name: str, mime: str = "application/pdf") -> HttpResponse:
    response = HttpResponse(data, content_type=mime)
    response["Content-Disposition"] = f'attachment; filename="{name}"'
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


NO_BODY = object()


def doc(
    tag,
    op,
    summary,
    response=s.Generic,
    *,
    request=NO_BODY,
    description="",
    parameters=None,
    errors=(),
    public=False,
    file=False,
):
    responses = FILE_RESPONSE if file else {200: envelope(response)}
    kwargs = {
        "tag": tag,
        "operation_id": op,
        "summary": summary,
        "description": description,
        "responses": responses,
        "errors_": tuple(errors),
        "parameters": parameters,
    }
    if request is not NO_BODY:
        kwargs["request"] = request
    if public:
        kwargs["auth"] = []
    return api_doc(**kwargs)


# --- Entrees ----------------------------------------------------------------------------------------------------


class RprNatureInput(serializers.Serializer):
    nature = serializers.ChoiceField(choices=Nature.values)


class RprCompanyInput(serializers.Serializer):
    name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    legal_form = serializers.CharField(max_length=120, required=False, allow_blank=True)
    rccm = serializers.CharField(max_length=60, required=False, allow_blank=True)
    id_nat = serializers.CharField(max_length=60, required=False, allow_blank=True)
    tax_number = serializers.CharField(max_length=60, required=False, allow_blank=True)
    arsp_number = serializers.CharField(max_length=60, required=False, allow_blank=True)
    head_office = serializers.CharField(max_length=300, required=False, allow_blank=True)
    main_activity = serializers.CharField(max_length=300, required=False, allow_blank=True)
    guichet = serializers.CharField(max_length=120, required=False, allow_blank=True)
    arsp_registered = serializers.BooleanField(required=False, allow_null=True)
    arsp_attestation_number = serializers.CharField(max_length=60, required=False, allow_blank=True)
    employees_total = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    employees_congolese = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    share_capital = serializers.DecimalField(max_digits=18, decimal_places=2, required=False, allow_null=True)
    capital_currency = serializers.CharField(max_length=3, required=False, allow_blank=True)
    legal_rep_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    legal_rep_function = serializers.CharField(max_length=120, required=False, allow_blank=True)
    legal_rep_phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    legal_rep_email = serializers.EmailField(required=False, allow_blank=True)


PCT = {"max_digits": 9, "decimal_places": 4, "min_value": 0, "max_value": 100}


class RprEntityInput(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField(max_length=200)
    country = serializers.CharField(max_length=2)
    registration_number = serializers.CharField(max_length=80, required=False, allow_blank=True)
    is_gcl_group = serializers.BooleanField(required=False)


class RprPersonInput(serializers.Serializer):
    id = serializers.UUIDField()
    last_name = serializers.CharField(max_length=120)
    middle_name = serializers.CharField(max_length=120, required=False, allow_blank=True)
    first_name = serializers.CharField(max_length=120, required=False, allow_blank=True)
    birth_date = serializers.DateField(required=False, allow_null=True)
    birth_place = serializers.CharField(max_length=120, required=False, allow_blank=True)
    nationalities = serializers.ListField(child=serializers.CharField(max_length=2), required=False)
    address = serializers.CharField(max_length=300, required=False, allow_blank=True)
    id_document_type = serializers.CharField(max_length=40, required=False, allow_blank=True)
    id_document_number = serializers.CharField(max_length=60, required=False, allow_blank=True)
    id_document_expiry = serializers.DateField(required=False, allow_null=True)
    function = serializers.CharField(max_length=120, required=False, allow_blank=True)
    interests = serializers.ListField(child=serializers.ChoiceField(choices=["CAPITAL", "VOTES", "CONTROLE", "DIRIGEANT"]), required=False)
    beneficial_owner_since = serializers.DateField(required=False, allow_null=True)
    is_pep = serializers.BooleanField(required=False, allow_null=True)
    pep_function = serializers.CharField(max_length=200, required=False, allow_blank=True)
    pep_period = serializers.CharField(max_length=100, required=False, allow_blank=True)
    is_effective_manager = serializers.BooleanField(required=False)
    declared_by_default = serializers.BooleanField(required=False)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)


class RprHoldingInput(serializers.Serializer):
    holder_id = serializers.UUIDField()
    held_id = serializers.UUIDField()
    capital_pct = serializers.DecimalField(**PCT)
    votes_pct = serializers.DecimalField(**PCT)
    start_date = serializers.DateField(required=False, allow_null=True)


class RprStructureInput(serializers.Serializer):
    entities = RprEntityInput(many=True, required=False)
    persons = RprPersonInput(many=True, required=False)
    holdings = RprHoldingInput(many=True, required=False)


class RprControlInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=ControlKind.values)
    beneficiary_id = serializers.UUIDField(required=False, allow_null=True)
    parties = serializers.CharField(max_length=400, required=False, allow_blank=True)
    powers = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    piece_id = serializers.UUIDField(required=False, allow_null=True)


class RprFlowInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=FlowKind.values)
    counterparty = serializers.CharField(max_length=200)
    counterparty_country = serializers.CharField(max_length=2, required=False, allow_blank=True)
    counterparty_is_shareholder = serializers.BooleanField(required=False)
    nature = serializers.CharField(max_length=300, required=False, allow_blank=True)
    annual_amount = serializers.DecimalField(max_digits=16, decimal_places=2, required=False, allow_null=True, min_value=0)
    currency = serializers.CharField(max_length=3, required=False, allow_blank=True)
    conditions = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class RprEmployeeInput(serializers.Serializer):
    person_id = serializers.UUIDField(required=False, allow_null=True)
    full_name = serializers.CharField(max_length=200)
    function = serializers.CharField(max_length=120, required=False, allow_blank=True)
    nationalities = serializers.ListField(child=serializers.CharField(max_length=2), required=False)
    capital_pct = serializers.DecimalField(**PCT)


class RprDividendInput(serializers.Serializer):
    fiscal_year = serializers.IntegerField(min_value=1990, max_value=2100)
    distributed = serializers.BooleanField()
    total_amount = serializers.DecimalField(max_digits=16, decimal_places=2, required=False, allow_null=True, min_value=0)
    congolese_amount = serializers.DecimalField(max_digits=16, decimal_places=2, required=False, allow_null=True, min_value=0)
    currency = serializers.CharField(max_length=3, required=False, allow_blank=True)
    paid_in_rdc_accounts = serializers.BooleanField(required=False, allow_null=True)
    no_distribution_reason = serializers.ChoiceField(choices=["", "PERTE", "REINVESTISSEMENT"], required=False)


class RprDeclarationPatchInput(serializers.Serializer):
    nature = serializers.ChoiceField(choices=Nature.values, required=False)
    company = RprCompanyInput(required=False)
    sector_code = serializers.CharField(max_length=60, required=False, allow_blank=True)
    sector_codes = serializers.ListField(child=serializers.CharField(max_length=60), required=False)
    answers = serializers.DictField(required=False, help_text="Clés : hasOtherControl, gclGroupParticipation, gclGroupPct, olderThanOneYear.")
    structure = RprStructureInput(required=False)
    controls = RprControlInput(many=True, required=False)
    flows = RprFlowInput(many=True, required=False)
    employees = RprEmployeeInput(many=True, required=False)
    dividends = RprDividendInput(many=True, required=False)


ANSWER_KEYS = {"hasOtherControl": bool, "gclGroupParticipation": bool, "gclGroupPct": str, "olderThanOneYear": bool}


def _answers(raw: dict) -> dict:
    out = {}
    for key, value in (raw or {}).items():
        if key not in ANSWER_KEYS:
            raise ValidationError("Réponse inconnue.")
        if value is not None and ANSWER_KEYS[key] is bool and not isinstance(value, bool):
            raise ValidationError("Réponse Oui / Non attendue.")
        out[key] = None if value is None else (str(value)[:10] if ANSWER_KEYS[key] is str else value)
    return out


class RprPieceUploadInput(serializers.Serializer):
    file = serializers.FileField(help_text="PDF, JPG ou PNG, 10 Mo au plus.")
    kind = serializers.ChoiceField(choices=list(defaults.PIECE_LABELS))
    person_id = serializers.UUIDField(required=False, allow_null=True)
    entity_id = serializers.UUIDField(required=False, allow_null=True)
    fiscal_year = serializers.IntegerField(required=False, allow_null=True)


class RprChannelInput(serializers.Serializer):
    channel = serializers.ChoiceField(choices=OtpChannel.values)


class RprSignInput(serializers.Serializer):
    code = serializers.CharField(max_length=6, min_length=6)
    text_id = serializers.UUIDField(help_text="Version exacte du texte affiché et accepté.")
    accepted = serializers.BooleanField()


class PersonTarget(serializers.Serializer):
    person_id = serializers.UUIDField(required=False, allow_null=True)


class RprReplyInput(serializers.Serializer):
    answer = serializers.CharField(max_length=10000)


class RprAppealInput(serializers.Serializer):
    grounds = serializers.CharField(max_length=10000)
    measure_id = serializers.UUIDField(required=False, allow_null=True)


class RprTextInput(serializers.Serializer):
    text = serializers.CharField(max_length=10000)


class RprRightsInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=["ACCES", "RECTIFICATION", "OPPOSITION"])
    message = serializers.CharField(max_length=5000)


class RprConsultationInput(serializers.Serializer):
    company_id = serializers.UUIDField()
    market_reference = serializers.CharField(max_length=120)
    motive = serializers.CharField(max_length=2000)


class RprEngagementInput(serializers.Serializer):
    text_id = serializers.UUIDField()
    accepted = serializers.BooleanField()


class RprAssignInput(serializers.Serializer):
    agent_id = serializers.UUIDField()


class RprAdmissibilityInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["RECEVABLE", "INCOMPLET"])
    missing = serializers.ListField(child=serializers.CharField(max_length=500), required=False)


class RprRequestInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=RequestKind.values)
    message = serializers.CharField(max_length=5000)
    due_date = serializers.DateField(required=False, allow_null=True)


class RprInstructionInput(serializers.Serializer):
    interview_report = serializers.CharField(max_length=20000, required=False, allow_blank=True)
    visit_report = serializers.CharField(max_length=20000, required=False, allow_blank=True)
    documentary_review = serializers.CharField(max_length=20000, required=False, allow_blank=True)
    cross_checks = serializers.CharField(max_length=20000, required=False, allow_blank=True)


class RprSignalRowInput(serializers.Serializer):
    code = serializers.CharField(max_length=60)
    checked = serializers.BooleanField()
    company_explanation = serializers.CharField(max_length=10000, required=False, allow_blank=True)
    appreciation = serializers.CharField(max_length=10000, required=False, allow_blank=True)


class RprSignalsInput(serializers.Serializer):
    checks = RprSignalRowInput(many=True)


class RprNomineeInput(serializers.Serializer):
    person_id = serializers.UUIDField()
    established = serializers.BooleanField()
    motivation = serializers.CharField(max_length=5000)


class RprSectorInput(serializers.Serializer):
    code = serializers.CharField(max_length=60, allow_blank=True)
    reason = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class RprProposalInput(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=[o for o in Outcome.values if o != "EN_ATTENTE"])
    motivation = serializers.CharField(max_length=10000)
    reserve_text = serializers.CharField(max_length=3000, required=False, allow_blank=True)
    reserve_deadline = serializers.DateField(required=False, allow_null=True)


class RprValidationInput(serializers.Serializer):
    approve = serializers.BooleanField()
    motivation = serializers.CharField(max_length=10000)


class RprPieceControlInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=[PieceControl.CONFORME, PieceControl.NON_CONFORME, PieceControl.A_CONTROLER])
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class RprAppealDecisionInput(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=AppealOutcome.values)
    new_outcome = serializers.ChoiceField(choices=[""] + Outcome.values, required=False)
    motivation = serializers.CharField(max_length=10000)


class RprMeasureInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=MeasureKind.values)
    facts = serializers.CharField(max_length=10000)
    target_outcome = serializers.ChoiceField(choices=["", Outcome.VERIFIEE_RESERVES, Outcome.EN_ATTENTE], required=False)
    regularisation_deadline = serializers.DateField(required=False, allow_null=True)
    exclusion_until = serializers.DateField(required=False, allow_null=True)


class RprMeasureDecisionInput(serializers.Serializer):
    apply = serializers.BooleanField()
    motivation = serializers.CharField(max_length=10000)


class RprReasonInput(serializers.Serializer):
    motivation = serializers.CharField(max_length=3000)


class RprTransmissionInput(serializers.Serializer):
    authority = serializers.CharField(max_length=200)
    reference = serializers.CharField(max_length=120)
    request_date = serializers.DateField()
    scope = serializers.CharField(max_length=5000)
    discretion = serializers.BooleanField(required=False)
    file = serializers.FileField(help_text="Demande écrite et motivée reçue (PDF, JPG ou PNG).")


class RprThresholdInput(serializers.Serializer):
    code = serializers.CharField(max_length=60)
    label = serializers.CharField(max_length=200, required=False, allow_blank=True)
    natural_person_threshold = serializers.DecimalField(
        max_digits=6, decimal_places=2, min_value=0, max_value=100, required=False, allow_null=True
    )
    worker_threshold = serializers.DecimalField(max_digits=6, decimal_places=2, min_value=0, max_value=100, required=False, allow_null=True)
    worker_general_rule = serializers.BooleanField(required=False)
    sector_legislation = serializers.BooleanField(required=False)
    valid_from = serializers.DateField(required=False, allow_null=True)
    change_reason = serializers.CharField(max_length=3000)


class RprParametersInput(serializers.Serializer):
    values = serializers.DictField(child=serializers.CharField(max_length=20))


class RprSignalCatalogInput(serializers.Serializer):
    code = serializers.RegexField(r"^[A-Z0-9_]{3,60}$")
    label = serializers.CharField(max_length=400, required=False)
    checks = serializers.CharField(max_length=300, required=False, allow_blank=True)
    active = serializers.BooleanField(required=False)
    order = serializers.IntegerField(required=False, min_value=0)


class RprPublishTextInput(serializers.Serializer):
    code = serializers.ChoiceField(choices=TextCode.values)
    version = serializers.CharField(max_length=20)
    body = serializers.CharField(max_length=20000)


class RprLinkInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=["ENTREPRISE", "PERSONNE"])
    name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    identifier = serializers.CharField(max_length=80, required=False, allow_blank=True)
    nature = serializers.CharField(max_length=200, required=False, allow_blank=True)


class RprLinksInput(serializers.Serializer):
    links = RprLinkInput(many=True)


class RprIndependenceInput(serializers.Serializer):
    independent_of_investments = serializers.BooleanField()


class RprNoteInput(serializers.Serializer):
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class RprEndInput(serializers.Serializer):
    ended_on = serializers.DateField()


# --- Base --------------------------------------------------------------------------------------------------------


# Plafonds d'acces (F1) : les controles fins restent dans `access` et `services` (dossier du declarant,
# perimetre de l'agent, recours pour le Comite, engagement de confidentialite, MFA).
DECLARE, CONSULT, INSTRUCT, MANAGE, APPEAL = access.DECLARE, access.CONSULT, access.INSTRUCT, access.MANAGE, access.APPEAL
INTERNAL = (INSTRUCT, MANAGE, APPEAL)


class RprView(ApiView):
    # Module ferme : 404 REGISTRY_DISABLED pour toute session, avant le refus par role (comportement d'origine).
    available_when_disabled = False

    def check_permissions(self, request):
        if not self.available_when_disabled and isinstance(request.user, AuthContext):
            access.assert_enabled()
        super().check_permissions(request)


class RprPublicView(ApiView):
    public = True
    anonymous_rate_limit = (30, 60)


# --- Public ------------------------------------------------------------------------------------------------------


class StateView(RprPublicView):
    @doc(
        s.TAG_PUBLIC,
        "registryState",
        "Ouverture du module",
        s.State,
        public=True,
        description="Public. Indique si le module est ouvert (drapeau OWNERSHIP_REGISTRY_ENABLED).",
    )
    def get(self, request):
        return ok({"enabled": access.enabled(), "note": defaults.PRIVATE_TOOL_NOTE})


class PublicFicheView(RprPublicView):
    @doc(
        s.TAG_PUBLIC,
        "registryPublicFiche",
        "Fiche publique d'une entreprise",
        s.PublicFiche,
        parameters=[_p("code", "Code de vérification ou numéro de l'Attestation GCL.")],
        public=True,
        description="Public (Art. 20) : dénomination, RCCM, secteur, statut et date de vérification, PCR, participation de GCL Group SAS. Aucun nom, aucune pièce.",  # noqa: E501
        errors=(404,),
    )
    def get(self, request, code):
        from documents import official
        from documents.models import OfficialDocument, OfficialDocumentKind

        access.assert_enabled()
        normalized = official.normalize_code(code)
        doc_ = (
            OfficialDocument.objects.filter(kind=OfficialDocumentKind.ATTESTATION_GCL)
            .filter(Q(verification_code=normalized) | Q(number=(code or "").strip().upper()))
            .first()
        )
        company = RegistryCompany.objects.filter(owner_id=doc_.holder_id, anonymized_at__isnull=True).first() if doc_ else None
        if company is None or services.current_declaration(company) is None:
            raise NotFoundError("Aucune fiche du Registre ne correspond à cette Attestation GCL.")
        return ok(presenters.public_fiche(company))


class ConsentView(RprPublicView):
    @doc(
        s.TAG_PUBLIC,
        "registryConsentView",
        "Lien de consentement : données du bénéficiaire",
        s.Consent,
        parameters=[_p("token", "Jeton du lien à usage unique.")],
        public=True,
        errors=(404, 410),
    )
    def get(self, request, token):
        return ok(services.consent_view(token))

    @doc(
        s.TAG_PUBLIC,
        "registryConsentSign",
        "Signer le consentement",
        s.SignatureOut,
        request=RprSignInput,
        parameters=[_p("token", "Jeton du lien.")],
        public=True,
        errors=(400, 404, 409, 410),
    )
    def post(self, request, token):
        data = validate(RprSignInput, request.data)
        if not data["accepted"]:
            raise ValidationError("Cochez l'acceptation du texte affiché.")
        sig = services.consent_sign(token, data["code"], data["text_id"])
        return ok({"id": str(sig.id), "signed_at": sig.signed_at.isoformat(), "document_hash": sig.document_hash, "channel": sig.channel}, 201)


class ConsentCodeView(RprPublicView):
    anonymous_rate_limit = (10, 60)

    @doc(
        s.TAG_PUBLIC,
        "registryConsentCode",
        "Recevoir le code de signature",
        s.OtpSent,
        request=RprChannelInput,
        parameters=[_p("token", "Jeton du lien.")],
        public=True,
        errors=(404, 409, 410, 429),
    )
    def post(self, request, token):
        return ok(services.consent_code(token, validate(RprChannelInput, request.data)["channel"]))


class ConsentRightsView(RprPublicView):
    anonymous_rate_limit = (5, 60)

    @doc(
        s.TAG_PUBLIC,
        "registryConsentRights",
        "Demande d'accès, de rectification ou d'opposition",
        request=RprRightsInput,
        parameters=[_p("token", "Jeton du lien.")],
        public=True,
        errors=(400, 404),
    )
    def post(self, request, token):
        data = validate(RprRightsInput, request.data)
        req = services.consent_rights_request(token, data["kind"], data["message"])
        return ok({"result": {"id": str(req.id), "status": req.status}}, 201)


# --- Declarant ----------------------------------------------------------------------------------------------------


def _company_json(company: RegistryCompany | None):
    if company is None:
        return None
    return {
        "id": str(company.id),
        "name": company.name,
        "rccm": company.rccm,
        "file_number": company.file_number,
        "next_annual_confirmation": company.next_annual_confirmation.isoformat() if company.next_annual_confirmation else None,
        "renewal_due": company.renewal_due.isoformat() if company.renewal_due else None,
        "suspended": bool(company.suspended_at),
        "excluded_until": company.excluded_until.isoformat() if company.excluded_until else None,
        "is_example": company.is_example,
    }


class ReferentialsView(RprView):
    required_permission = (DECLARE, INSTRUCT, MANAGE, APPEAL, CONSULT)

    @doc(
        s.TAG,
        "registryReferentials",
        "Référentiels du formulaire",
        s.Referentials,
        description="Secteurs de l'Art. 22 en vigueur (Annexe 5), pièces de l'Annexe 2, textes à signer, paramètres.",
    )
    def get(self, request):
        access.assert_access(self.auth, access.DECLARE, access.INSTRUCT, access.MANAGE, access.APPEAL, access.CONSULT)
        sectors = [
            {
                "code": t.code,
                "label": t.label,
                "group": t.group,
                "natural_person": str(t.natural_person_threshold) if t.natural_person_threshold is not None else None,
                "workers": str(t.worker_threshold) if t.worker_threshold is not None else None,
                "general_rule": t.worker_general_rule,
                "sector_legislation": t.sector_legislation,
                "mention": defaults.SECTOR_LEGISLATION_MENTION if t.sector_legislation else "",
            }
            for t in params.current_thresholds()
        ]
        return ok(
            {
                "sectors": sectors,
                "pieces": [{"kind": k, "label": label, "condition": c} for k, label, c in defaults.PIECES],
                "texts": {code.lower(): presenters.text_json(code) for code in TextCode.values},
                "parameters": params.all_parameters(),
                "mention": defaults.DISCLAIMER,
            }
        )


class MyFileView(RprView):
    required_permission = DECLARE

    def _payload(self, company):
        declarations = list(company.declarations.order_by("-version")) if company else []
        current = services.current_declaration(company) if company else None
        pending = services.open_declaration(company) if company else None
        return {
            "company": _company_json(company),
            "card": presenters.card(company),
            "declarations": [presenters.summary(d) for d in declarations],
            "current": presenters.summary(current) if current else None,
            "open": presenters.summary(pending) if pending else None,
            "measures": presenters.measures_json(company) if company else [],
            "consultations": presenters.consultations_for_company(company) if company else [],
            "texts": {"confirmation": presenters.text_json(TextCode.CONFIRMATION)},
        }

    @doc(
        s.TAG,
        "registryMyFile",
        "Mon dossier",
        s.MyFile,
        description="Représentant légal (SME, COMPANY) : entreprise, versions, carte du tableau de bord, mesures, journal des consultations (hors transmissions sous discrétion).",  # noqa: E501
    )
    def get(self, request):
        return ok(self._payload(services.own_company(self.auth)))

    @doc(
        s.TAG,
        "registryMyFileCreate",
        "Ouvrir mon dossier",
        s.MyFile,
        request=None,
        description="Crée l'entreprise au Registre, reprise des données connues du Parcours MPME.",
    )
    def post(self, request):
        return ok(self._payload(services.own_company(self.auth, create=True)), 201)


class CardView(RprView):
    # Carte des tableaux de bord : tout compte connecte (INDISPONIBLE sans `registry:declare`, voir get).
    required_permission = AUTHENTICATED
    available_when_disabled = True

    @doc(s.TAG, "registryCard", "Carte « Propriété réelle » du tableau de bord", s.Card)
    def get(self, request):
        if not access.enabled() or not access.has(self.auth, access.DECLARE):
            return ok({"status": "INDISPONIBLE", "message": "", "action": "", "next_deadline": None, "enabled": access.enabled()})
        return ok({**presenters.card(services.own_company(self.auth)), "enabled": True})


class DeclarationCreateView(RprView):
    required_permission = DECLARE

    @doc(
        s.TAG,
        "registryDeclarationCreate",
        "Nouvelle déclaration",
        s.DeclarationOut,
        request=RprNatureInput,
        errors=(409,),
        description="Étape 1 : une seule déclaration en cours par entreprise ; une mise à jour reprend la version qui fait foi.",
    )
    def post(self, request):
        d = services.create_declaration(self.auth, validate(RprNatureInput, request.data)["nature"])
        return ok(presenters.detail(d, "OWNER"), 201)


class DeclarationView(RprView):
    required_permission = DECLARE

    @doc(s.TAG, "registryDeclarationGet", "Ma déclaration", s.DeclarationOut, parameters=[ID], errors=(404,))
    def get(self, request, id):
        return ok(presenters.detail(services.own_declaration(self.auth, id), "OWNER"))

    @doc(
        s.TAG,
        "registryDeclarationSave",
        "Sauvegarde automatique du brouillon",
        s.DeclarationOut,
        request=RprDeclarationPatchInput,
        parameters=[ID],
        errors=(404, 409),
    )
    def patch(self, request, id):
        data = validate(RprDeclarationPatchInput, request.data)
        if "answers" in data:
            data["answers"] = _answers(request.data.get("answers"))
        if "structure" in data:
            data["structure"] = {k: [dict(row) for row in v] for k, v in data["structure"].items()}
        for key in ("controls", "flows", "employees", "dividends"):
            if key in data:
                data[key] = [dict(row) for row in data[key]]
        if "company" in data:
            data["company"] = {k: (str(v) if k == "share_capital" and v is not None else v) for k, v in data["company"].items()}
        services.update_declaration(self.auth, id, data)
        return ok(presenters.detail(services.own_declaration(self.auth, id), "OWNER"))


class ControlsView(RprView):
    required_permission = DECLARE

    @doc(s.TAG, "registryDeclarationControls", "Contrôles automatiques", s.Controls, parameters=[ID], errors=(404,))
    def get(self, request, id):
        return ok(controls.evaluate(services.own_declaration(self.auth, id)))


class PieceUploadView(RprView):
    required_permission = DECLARE

    @doc(
        s.TAG,
        "registryPieceUpload",
        "Téléverser une pièce",
        s.PieceOut,
        request=RprPieceUploadInput,
        parameters=[ID],
        errors=(404, 409, 413, 422, 503),
    )
    def post(self, request, id):
        data = validate(RprPieceUploadInput, request.data)
        piece = services.add_piece(
            self.auth,
            id,
            data["file"],
            data["kind"],
            person_id=data.get("person_id"),
            entity_id=data.get("entity_id"),
            fiscal_year=data.get("fiscal_year"),
        )
        return ok(
            {"id": str(piece.id), "kind": piece.kind, "sha256": piece.checksum_sha256, "identity_storage": piece.key_scope == "IDENTITE"}, 201
        )


class PieceView(RprView):
    required_permission = DECLARE

    @doc(s.TAG, "registryPieceDelete", "Retirer une pièce du brouillon", parameters=[ID], errors=(404, 409))
    def delete(self, request, id):
        services.delete_piece(self.auth, id)
        return ok({"result": "deleted"})


class PieceFileView(RprView):
    # Declarant (son dossier) ou role interne dans son perimetre : services.piece_content.
    required_permission = (DECLARE, *INTERNAL)

    @doc(
        s.TAG,
        "registryPieceFile",
        "Télécharger une pièce",
        parameters=[ID],
        file=True,
        errors=(404, 409),
        description="Déclarant (son dossier) ou rôle interne habilité, après confirmation d'absence de lien. Jamais un donneur d'ordres. Lecture journalisée.",  # noqa: E501
    )
    def get(self, request, id):
        piece, data = services.piece_content(self.auth, id)
        return _file(data, piece.original_name, piece.mime_type)


class SignatureCodeView(RprView):
    required_permission = DECLARE

    @doc(s.TAG, "registrySignatureCode", "Recevoir le code de signature", s.OtpSent, request=RprChannelInput, parameters=[ID], errors=(409, 429))
    def post(self, request, id):
        return ok(services.request_declarant_code(self.auth, id, validate(RprChannelInput, request.data)["channel"]))


class SignatureView(RprView):
    required_permission = DECLARE

    @doc(
        s.TAG,
        "registrySignatureSign",
        "Signer la déclaration sur l'honneur",
        s.SignatureOut,
        request=RprSignInput,
        parameters=[ID],
        errors=(400, 409, 429),
    )
    def post(self, request, id):
        data = validate(RprSignInput, request.data)
        if not data["accepted"]:
            raise ValidationError("Cochez l'acceptation du texte affiché.")
        sig = services.sign_declaration(self.auth, id, data["code"], data["text_id"])
        return ok({"id": str(sig.id), "signed_at": sig.signed_at.isoformat(), "document_hash": sig.document_hash, "channel": sig.channel}, 201)


class ConsentLinksView(RprView):
    required_permission = DECLARE

    @doc(
        s.TAG,
        "registryConsentLinksSend",
        "Envoyer les liens de consentement",
        s.ConsentLinks,
        request=PersonTarget,
        parameters=[ID],
        errors=(409,),
    )
    def post(self, request, id):
        data = validate(PersonTarget, request.data or {})
        return ok({"links": services.send_consent_links(self.auth, id, data.get("person_id"))})


class DepositView(RprView):
    required_permission = DECLARE

    @doc(
        s.TAG,
        "registryDeposit",
        "Déposer la déclaration",
        s.DeclarationOut,
        request=None,
        parameters=[ID],
        errors=(409,),
        description="Possible seulement lorsque tous les contrôles sont satisfaits et toutes les signatures recueillies (409 DEPOSIT_BLOCKED sinon, avec la liste).",  # noqa: E501
    )
    def post(self, request, id):
        services.deposit(self.auth, id)
        return ok(presenters.detail(services.own_declaration(self.auth, id), "OWNER"))


class ReplyView(RprView):
    required_permission = DECLARE

    @doc(
        s.TAG,
        "registryRequestReply",
        "Répondre à une demande de la Cellule",
        request=RprReplyInput,
        parameters=[ID, _p("request_id")],
        errors=(404,),
    )
    def post(self, request, id, request_id):
        services.reply_request(self.auth, id, request_id, validate(RprReplyInput, request.data)["answer"])
        return ok({"result": "answered"})


class AppealFileView(RprView):
    required_permission = DECLARE

    @doc(
        s.TAG,
        "registryAppealFile",
        "Former un recours",
        request=RprAppealInput,
        parameters=[ID],
        errors=(404, 409),
        description="Dans les 15 jours suivant la notification de la décision ou de la mesure (Art. 25).",
    )
    def post(self, request, id):
        data = validate(RprAppealInput, request.data)
        appeal = services.file_appeal(self.auth, id, data["grounds"], data.get("measure_id"))
        return ok({"result": {"id": str(appeal.id), "status": appeal.status}}, 201)


class ArspView(RprView):
    required_permission = DECLARE

    @doc(s.TAG, "registryArspDocument", "Document de préparation de la déclaration à l'ARSP", parameters=[ID], file=True, errors=(404, 409))
    def get(self, request, id):
        d = services.own_declaration(self.auth, id)
        if not d.is_current or d.outcome not in ("VERIFIEE", "VERIFIEE_RESERVES"):
            from core.errors import ConflictError

            raise ConflictError("Document disponible pour un dossier vérifié uniquement.")
        journal.record(
            "arsp.document_downloaded", object_type="Declaration", object_id=d.id, auth=self.auth, company_id=d.company_id, declaration_id=d.id
        )
        return _file(pdf.arsp_document(d), f"preparation-arsp-{d.company.file_number}.pdf")


class ObservationsView(RprView):
    required_permission = DECLARE

    @doc(s.TAG, "registryMeasureObservations", "Présenter mes observations", request=RprTextInput, parameters=[ID], errors=(404, 409))
    def post(self, request, id):
        services.submit_observations(self.auth, id, validate(RprTextInput, request.data)["text"])
        return ok({"result": "received"})


class ConfirmCodeView(RprView):
    required_permission = DECLARE

    @doc(s.TAG, "registryAnnualCode", "Code de la confirmation annuelle", s.OtpSent, request=RprChannelInput, errors=(409, 429))
    def post(self, request):
        return ok(services.request_confirmation_code(self.auth, validate(RprChannelInput, request.data)["channel"]))


class ConfirmView(RprView):
    required_permission = DECLARE

    @doc(s.TAG, "registryAnnualConfirm", "Confirmer en un clic que rien n'a changé", request=RprSignInput, errors=(400, 409))
    def post(self, request):
        data = validate(RprSignInput, request.data)
        if not data["accepted"]:
            raise ValidationError("Cochez l'acceptation du texte affiché.")
        c = services.confirm_annual(self.auth, data["code"], data["text_id"])
        return ok({"result": {"id": str(c.id), "confirmed_at": c.confirmed_at.isoformat()}}, 201)


# --- Donneurs d'ordres ------------------------------------------------------------------------------------------------


class SearchView(RprView):
    required_permission = CONSULT

    @doc(
        s.TAG_CONSULT,
        "registryCompanySearch",
        "Rechercher une MPME",
        s.Search,
        parameters=[OpenApiParameter("q", OpenApiTypes.STR, description="Dénomination, RCCM ou n° de dossier (3 caractères au moins).")],
    )
    def get(self, request):
        access.assert_access(self.auth, access.CONSULT, mfa=True)
        q = (request.query_params.get("q") or "").strip()
        if len(q) < 3:
            return ok({"results": []})
        rows = []
        for c in RegistryCompany.objects.filter(services.q_search(q), anonymized_at__isnull=True).exclude(owner_id=self.auth.user_id)[:20]:
            d = services.consultable(c)
            if d:
                rows.append({"id": str(c.id), "name": c.name, "rccm": c.rccm, "status": Outcome(d.outcome).label, "is_example": c.is_example})
        return ok({"results": rows})


def _consultation_json(c: Consultation, auth) -> dict:
    engaged = ConfidentialityEngagement.objects.filter(user_id=auth.user_id, declaration=c.declaration).exists()
    return {
        "id": str(c.id),
        "company": {"id": str(c.company_id), "name": c.company.name, "rccm": c.company.rccm, "file_number": c.company.file_number},
        "version": c.declaration.version,
        "organisation": c.organisation,
        "market_reference": c.market_reference,
        "motive": c.motive,
        "created_at": c.created_at.isoformat(),
        "engaged": engaged,
        "engagement_text": None if engaged else presenters.text_json(TextCode.ENGAGEMENT),
        "declaration": None,
    }


class ConsultationListView(RprView):
    required_permission = CONSULT

    @doc(s.TAG_CONSULT, "registryConsultationList", "Mes consultations", s.Listing)
    def get(self, request):
        access.assert_access(self.auth, access.CONSULT, mfa=True)
        rows = Consultation.objects.filter(user_id=self.auth.user_id).select_related("company", "declaration")[:100]
        return ok({"results": [_consultation_json(c, self.auth) for c in rows]})

    @doc(
        s.TAG_CONSULT,
        "registryConsultationRequest",
        "Demander une consultation",
        s.ConsultationOut,
        request=RprConsultationInput,
        errors=(404, 409),
        description="Marché ou référencement identifié obligatoire ; l'engagement de confidentialité est demandé à chaque nouvelle version.",
    )
    def post(self, request):
        data = validate(RprConsultationInput, request.data)
        c = services.request_consultation(self.auth, data["company_id"], data["market_reference"], data["motive"])
        return ok(_consultation_json(c, self.auth), 201)


class ConsultationView(RprView):
    required_permission = CONSULT

    @doc(
        s.TAG_CONSULT,
        "registryConsultationOpen",
        "Consulter la déclaration (lecture seule)",
        s.ConsultationOut,
        parameters=[ID],
        errors=(403, 404),
        description="403 ENGAGEMENT_REQUIRED tant que l'engagement de confidentialité n'est pas accepté pour cette version ; la MPME est informée.",  # noqa: E501
    )
    def get(self, request, id):
        c = services.open_consultation(self.auth, id)
        data = _consultation_json(c, self.auth)
        data["declaration"] = presenters.detail(c.declaration, "PRINCIPAL")
        return ok(data)


class EngagementView(RprView):
    required_permission = CONSULT

    @doc(
        s.TAG_CONSULT,
        "registryEngagementAccept",
        "Accepter l'engagement de confidentialité",
        s.ConsultationOut,
        request=RprEngagementInput,
        parameters=[ID],
        errors=(400, 404, 409),
    )
    def post(self, request, id):
        data = validate(RprEngagementInput, request.data)
        if not data["accepted"]:
            raise ValidationError("Cochez l'acceptation de l'engagement affiché.")
        c = services.accept_engagement(self.auth, id, data["text_id"])
        return ok(_consultation_json(c, self.auth))


class ConsultationPdfView(RprView):
    required_permission = CONSULT

    @doc(
        s.TAG_CONSULT,
        "registryConsultationPdf",
        "Export PDF en filigrane",
        parameters=[ID],
        file=True,
        errors=(403, 404),
        description="Filigrane : nom du consultant, date, « Confidentiel : usage limité au marché n° … ». Une seule MPME par export.",
    )
    def get(self, request, id):
        c = services.open_consultation(self.auth, id, export=True)
        from accounts.models import User

        name = User.objects.get(id=self.auth.user_id).full_name
        return _file(pdf.consultation_pdf(c, name), f"consultation-{c.company.file_number}.pdf")


# --- Interne ------------------------------------------------------------------------------------------------------


def _log_internal_session(auth) -> None:
    key = f"rpr:session-logged:{auth.user_id}:{auth.session_id or ''}"
    if get_redis().set(key, "1", nx=True, ex=1800):
        journal.record("internal.session", object_type="User", object_id=auth.user_id, auth=auth)


class ContextView(RprView):
    # Contexte de l'utilisateur lui-meme (roles et permissions `registry:*`, MFA) : toute session.
    required_permission = AUTHENTICATED
    available_when_disabled = True

    @doc(
        s.TAG_INTERNAL,
        "registryContext",
        "Mon contexte au Registre",
        s.Context,
        description="Sans MFA exigée (le front guide l'activation). La connexion d'un rôle interne est journalisée.",
    )
    def get(self, request):
        auth = self.auth
        perms = sorted({p for r in auth.roles for p in ROLE_PERMISSIONS.get(r, []) if p.startswith("registry:")})
        internal = any(p in perms for p in (access.INSTRUCT, access.MANAGE, access.APPEAL))
        mfa = access.mfa_ok(auth)
        if internal and mfa and access.enabled():
            _log_internal_session(auth)
        profile = AgentProfile.objects.filter(user_id=auth.user_id).first()
        return ok(
            {
                "roles": [r for r in auth.roles if r in access.INTERNAL_ROLES],
                "permissions": perms,
                "mfa_enabled": mfa,
                "independent_of_investments": bool(profile and profile.independent_of_investments),
                "declared_links": profile.declared_links if profile else [],
                "enabled": access.enabled(),
            }
        )


def _scope_qs(auth):
    qs = services.annotate_queryset_open()
    if access.is_manager(auth):
        return qs
    q = Q(pk__in=[])
    if access.is_agent(auth):
        q |= Q(assigned_agent_id=auth.user_id)
    if access.is_committee(auth):
        q |= Q(status=Status.EN_RECOURS) | Q(appeals__status=AppealStatus.DEPOSE)
    return qs.filter(q).distinct()


class DashboardView(RprView):
    required_permission = INTERNAL

    @doc(
        s.TAG_INTERNAL,
        "registryDashboard",
        "Tableau de bord de la Cellule",
        s.Dashboard,
        description="File par statut, dossiers en retard (30 jours ouvrés hors « En attente »), signaux non appréciés, échéances, recours ; Responsable : décisions à valider, demandes d'autorités, dossiers signalés.",  # noqa: E501
    )
    def get(self, request):
        auth = self.auth
        access.assert_access(auth, access.INSTRUCT, access.MANAGE, access.APPEAL)
        rows = list(_scope_qs(auth))
        summaries = [presenters.summary(d) for d in rows]
        queues: dict = {}
        for row in summaries:
            queues.setdefault(row["status"], []).append(row)
        unappreciated = [
            presenters.summary(d) | {"signals": services.unappreciated_signals(d)}
            for d in rows
            if d.status in (Status.EN_INSTRUCTION, Status.EN_ATTENTE) and services.unappreciated_signals(d)
        ]
        horizon = timezone.localdate() + datetime.timedelta(days=60)
        companies = {d.company for d in rows}
        deadlines = sorted(
            [
                {"company": c.name, "file_number": c.file_number, "kind": label, "due": due.isoformat()}
                for c in companies
                for label, due in (("Confirmation annuelle", c.next_annual_confirmation), ("Renouvellement", c.renewal_due))
                if due and due <= horizon
            ],
            key=lambda x: x["due"],
        )
        data = {
            "queues": [
                {"status": st, "label": Status(st).label, "count": len(v), "items": v}
                for st, v in sorted(queues.items(), key=lambda kv: list(Status.values).index(kv[0]))
            ],
            "late": [r for r in summaries if r["sla"]["late"]],
            "unappreciated": unappreciated,
            "deadlines": deadlines,
            "appeals": [r for r in summaries if r["status"] == Status.EN_RECOURS],
        }
        if access.is_manager(auth):
            data["to_validate"] = [r for r in summaries if r["status"] == Status.PROPOSITION]
            data["unassigned"] = [r for r in summaries if not r["assigned_agent"] and r["status"] != Status.DECISION_NOTIFIEE]
            data["transmissions"] = AuthorityTransmission.objects.count()
            data["flagged"] = [
                _company_json(c) for c in RegistryCompany.objects.filter(late_flagged_at__isnull=False, anonymized_at__isnull=True)
            ]
            last = journal_last_verification()
            data["journal"] = last
        return ok(data)


def journal_last_verification():
    v = JournalVerification.objects.first()
    return {"intact": v.intact, "verified_at": v.verified_at.isoformat(), "broken_at_sequence": v.broken_at_sequence} if v else None


class DossierListView(RprView):
    required_permission = INTERNAL

    @doc(
        s.TAG_INTERNAL,
        "registryDossierList",
        "Dossiers de mon périmètre",
        s.Listing,
        parameters=[
            OpenApiParameter("status", OpenApiTypes.STR, description="Statut."),
            OpenApiParameter("q", OpenApiTypes.STR, description="Recherche."),
        ],
    )
    def get(self, request):
        access.assert_access(self.auth, access.INSTRUCT, access.MANAGE, access.APPEAL)
        qs = _scope_qs(self.auth)
        if request.query_params.get("status"):
            qs = qs.filter(status=request.query_params["status"])
        if request.query_params.get("q"):
            q = request.query_params["q"]
            qs = qs.filter(Q(company__name__icontains=q) | Q(company__file_number__iexact=q))
        return ok({"results": [presenters.summary(d) for d in qs.order_by("-submitted_at")[:300]]})


class ConflictView(RprView):
    required_permission = INTERNAL

    @doc(
        s.TAG_INTERNAL,
        "registryConflictConfirm",
        "Confirmer l'absence de lien",
        request=None,
        parameters=[ID],
        errors=(404, 409),
        description="Art. 18 : préalable à toute ouverture du dossier ; bloqué si un lien déclaré correspond au dossier. Journalisé.",
    )
    def post(self, request, id):
        services.confirm_no_conflict(self.auth, id)
        return ok({"result": "confirmed"})


class DossierView(RprView):
    required_permission = INTERNAL

    @doc(
        s.TAG_INTERNAL,
        "registryDossierOpen",
        "Ouvrir un dossier",
        s.DeclarationOut,
        parameters=[ID],
        errors=(404, 409),
        description="409 CONFLICT_CHECK_REQUIRED tant que l'absence de lien n'est pas confirmée. Chaque ouverture est journalisée.",
    )
    def get(self, request, id):
        d = access.internal_declaration(self.auth, id)
        services.log_opened(self.auth, d)
        data = presenters.detail(d, "INTERNAL")
        data["agents"] = _agents() if access.is_manager(self.auth) else None
        return ok(data)


def _agents():
    from accounts.models import UserRoleAssignment

    out = []
    for a in UserRoleAssignment.objects.filter(role="REGISTRY_AGENT").select_related("user"):
        p = AgentProfile.objects.filter(user=a.user).first()
        out.append(
            {
                "id": str(a.user_id),
                "name": a.user.full_name,
                "mfa_enabled": a.user.mfa_enabled,
                "independent_of_investments": bool(p and p.independent_of_investments),
                "declared_links": len(p.declared_links) if p else 0,
            }
        )
    return out


def _internal_ok(auth, id):
    return ok(presenters.detail(access.internal_declaration(auth, id), "INTERNAL"))


class AssignView(RprView):
    required_permission = MANAGE

    @doc(s.TAG_MANAGER, "registryAssign", "Affecter un dossier", s.DeclarationOut, request=RprAssignInput, parameters=[ID], errors=(404, 409))
    def post(self, request, id):
        services.assign(self.auth, id, validate(RprAssignInput, request.data)["agent_id"])
        return ok({"result": "assigned"})


class AdmissibilityView(RprView):
    required_permission = INSTRUCT

    @doc(
        s.TAG_INTERNAL,
        "registryAdmissibility",
        "Contrôle de recevabilité",
        s.DeclarationOut,
        request=RprAdmissibilityInput,
        parameters=[ID],
        errors=(403, 409),
    )
    def post(self, request, id):
        data = validate(RprAdmissibilityInput, request.data)
        services.admissibility(self.auth, id, data["decision"], data.get("missing") or [])
        return _internal_ok(self.auth, id)


class RequestView(RprView):
    required_permission = INSTRUCT

    @doc(
        s.TAG_INTERNAL,
        "registryRequestCreate",
        "Demander des pièces, des explications ou un entretien",
        s.DeclarationOut,
        request=RprRequestInput,
        parameters=[ID],
        errors=(403, 409),
    )
    def post(self, request, id):
        data = validate(RprRequestInput, request.data)
        services.request_info(self.auth, id, data["kind"], data["message"], data.get("due_date"))
        return _internal_ok(self.auth, id)


class ResumeView(RprView):
    required_permission = INSTRUCT

    @doc(s.TAG_INTERNAL, "registryResume", "Reprendre l'instruction", s.DeclarationOut, request=None, parameters=[ID], errors=(403, 409))
    def post(self, request, id):
        services.resume(self.auth, id)
        return _internal_ok(self.auth, id)


class InstructionView(RprView):
    required_permission = INSTRUCT

    @doc(
        s.TAG_INTERNAL,
        "registryInstructionSave",
        "Comptes rendus d'instruction",
        s.DeclarationOut,
        request=RprInstructionInput,
        parameters=[ID],
        errors=(403, 409),
    )
    def put(self, request, id):
        services.update_instruction(self.auth, id, validate(RprInstructionInput, request.data))
        return _internal_ok(self.auth, id)


class SignalsView(RprView):
    required_permission = INSTRUCT

    @doc(
        s.TAG_INTERNAL,
        "registrySignalsSave",
        "Grille des signaux d'alerte",
        s.DeclarationOut,
        request=RprSignalsInput,
        parameters=[ID],
        errors=(400, 403, 409),
    )
    def put(self, request, id):
        services.update_signals(self.auth, id, [dict(r) for r in validate(RprSignalsInput, request.data)["checks"]])
        return _internal_ok(self.auth, id)


class SignalsRefreshView(RprView):
    required_permission = INSTRUCT

    @doc(
        s.TAG_INTERNAL,
        "registrySignalsRefresh",
        "Recalculer les signaux automatiques",
        s.DeclarationOut,
        request=None,
        parameters=[ID],
        errors=(403, 409),
    )
    def post(self, request, id):
        from django.db import transaction

        with transaction.atomic():
            d = services._instructing(self.auth, id, (Status.EN_INSTRUCTION, Status.EN_ATTENTE))
            services.refresh_signals(d)
            journal.record(
                "signals.refreshed", object_type="Declaration", object_id=d.id, auth=self.auth, company_id=d.company_id, declaration_id=d.id
            )
        return _internal_ok(self.auth, id)


class NomineeView(RprView):
    required_permission = INSTRUCT

    @doc(
        s.TAG_INTERNAL,
        "registryNomineeMark",
        "Marquer une personne « prête-nom établi »",
        s.DeclarationOut,
        request=RprNomineeInput,
        parameters=[ID],
        errors=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(RprNomineeInput, request.data)
        services.mark_nominee(self.auth, id, data["person_id"], data["established"], data["motivation"])
        return _internal_ok(self.auth, id)


class SectorView(RprView):
    required_permission = INSTRUCT

    @doc(
        s.TAG_INTERNAL,
        "registrySectorSet",
        "Secteur retenu par la Cellule",
        s.DeclarationOut,
        request=RprSectorInput,
        parameters=[ID],
        errors=(400, 403, 409),
    )
    def post(self, request, id):
        data = validate(RprSectorInput, request.data)
        services.set_sector(self.auth, id, data["code"], data.get("reason", ""))
        return _internal_ok(self.auth, id)


class ProposalView(RprView):
    required_permission = INSTRUCT

    @doc(
        s.TAG_INTERNAL,
        "registryPropose",
        "Proposition de décision",
        s.DeclarationOut,
        request=RprProposalInput,
        parameters=[ID],
        errors=(400, 403, 409),
        description="« Vérifiée » impossible tant qu'un signal coché reste sans appréciation (409 SIGNALS_UNAPPRECIATED).",
    )
    def post(self, request, id):
        data = validate(RprProposalInput, request.data)
        services.propose(self.auth, id, data["outcome"], data["motivation"], data.get("reserve_text", ""), data.get("reserve_deadline"))
        return _internal_ok(self.auth, id)


class ValidationView(RprView):
    required_permission = MANAGE

    @doc(
        s.TAG_MANAGER,
        "registryValidate",
        "Valider ou renvoyer la proposition",
        s.DeclarationOut,
        request=RprValidationInput,
        parameters=[ID],
        errors=(403, 409),
    )
    def post(self, request, id):
        data = validate(RprValidationInput, request.data)
        services.validate(self.auth, id, data["approve"], data["motivation"])
        return _internal_ok(self.auth, id)


class BodsView(RprView):
    required_permission = MANAGE

    @doc(
        s.TAG_MANAGER,
        "registryBodsExport",
        "Export BODS d'une déclaration",
        s.Bods,
        parameters=[ID],
        errors=(403, 404),
        description="Responsable du Registre uniquement ; journalisé (Art. 27).",
    )
    def get(self, request, id):
        access.assert_access(self.auth, access.MANAGE)
        d = access.internal_declaration(self.auth, id)
        journal.record("bods.exported", object_type="Declaration", object_id=d.id, auth=self.auth, company_id=d.company_id, declaration_id=d.id)
        return ok(bods.export(d))


class PieceControlView(RprView):
    required_permission = INSTRUCT

    @doc(s.TAG_INTERNAL, "registryPieceControl", "Statuer sur une pièce", request=RprPieceControlInput, parameters=[ID], errors=(403, 404, 409))
    def post(self, request, id):
        data = validate(RprPieceControlInput, request.data)
        services.set_piece_control(self.auth, id, data["status"], data.get("note", ""))
        return ok({"result": "controlled"})


class AppealListView(RprView):
    required_permission = (APPEAL, MANAGE)

    @doc(s.TAG_APPEAL, "registryAppealList", "Recours", s.Listing)
    def get(self, request):
        access.assert_access(self.auth, access.APPEAL, access.MANAGE)
        rows = Appeal.objects.select_related("declaration__company").order_by("status", "-filed_at")[:200]
        return ok(
            {
                "results": [
                    {
                        "id": str(a.id),
                        "declaration_id": str(a.declaration_id),
                        "file_number": a.declaration.company.file_number,
                        "company": a.declaration.company.name,
                        "status": a.status,
                        "filed_at": a.filed_at.isoformat(),
                        "measure_id": str(a.measure_id) if a.measure_id else None,
                        "outcome": a.outcome or None,
                    }
                    for a in rows
                ]
            }
        )


class AppealDecisionView(RprView):
    required_permission = APPEAL

    @doc(
        s.TAG_APPEAL,
        "registryAppealDecide",
        "Décision motivée du Comité",
        request=RprAppealDecisionInput,
        parameters=[ID],
        errors=(400, 403, 404, 409),
    )
    def post(self, request, id):
        data = validate(RprAppealDecisionInput, request.data)
        services.decide_appeal(self.auth, id, data["outcome"], data["motivation"], data.get("new_outcome", ""))
        return ok({"result": "decided"})


class MeasureOpenView(RprView):
    required_permission = MANAGE

    @doc(
        s.TAG_MANAGER,
        "registryMeasureOpen",
        "Engager une mesure (Art. 24)",
        request=RprMeasureInput,
        parameters=[ID],
        errors=(400, 404, 409),
        description="Suspension, retrait et exclusion : notification des faits, 15 jours d'observations, puis décision motivée. Aucune mesure automatique.",  # noqa: E501
    )
    def post(self, request, id):
        m = services.open_measure(self.auth, id, validate(RprMeasureInput, request.data))
        return ok({"result": {"id": str(m.id), "step": m.step}}, 201)


class MeasureDecisionView(RprView):
    required_permission = MANAGE

    @doc(
        s.TAG_MANAGER,
        "registryMeasureDecide",
        "Décision motivée sur la mesure",
        request=RprMeasureDecisionInput,
        parameters=[ID],
        errors=(404, 409),
    )
    def post(self, request, id):
        data = validate(RprMeasureDecisionInput, request.data)
        m = services.decide_measure(self.auth, id, data["apply"], data["motivation"])
        return ok({"result": {"id": str(m.id), "step": m.step}})


class LiftSuspensionView(RprView):
    required_permission = MANAGE

    @doc(s.TAG_MANAGER, "registrySuspensionLift", "Lever une suspension", request=RprReasonInput, parameters=[ID], errors=(404, 409))
    def post(self, request, id):
        services.lift_suspension(self.auth, id, validate(RprReasonInput, request.data)["motivation"])
        return ok({"result": "lifted"})


class RelationEndView(RprView):
    required_permission = MANAGE

    @doc(
        s.TAG_MANAGER,
        "registryRelationEnd",
        "Fin de la relation avec l'entreprise",
        request=RprEndInput,
        parameters=[ID],
        errors=(404,),
        description="Point de départ de la conservation de 5 ans (Art. 22).",
    )
    def post(self, request, id):
        access.assert_access(self.auth, access.MANAGE)
        company = RegistryCompany.objects.filter(id=parse_uuid(id)).first()
        if company is None:
            raise NotFoundError("Entreprise introuvable.")
        company.relationship_ended_on = validate(RprEndInput, request.data)["ended_on"]
        company.save(update_fields=["relationship_ended_on", "updated_at"])
        journal.record(
            "company.relationship_ended",
            object_type="RegistryCompany",
            object_id=company.id,
            auth=self.auth,
            company_id=company.id,
            payload={"endedOn": company.relationship_ended_on},
        )
        return ok({"result": "recorded"})


def _transmission_json(t: AuthorityTransmission) -> dict:
    return {
        "id": str(t.id),
        "company": t.company.name,
        "file_number": t.company.file_number,
        "authority": t.authority,
        "reference": t.reference,
        "request_date": t.request_date.isoformat(),
        "scope": t.scope,
        "discretion": t.discretion,
        "export_sha256": t.export_sha256,
        "export_seal": t.export_seal,
        "created_at": t.created_at.isoformat(),
    }


class TransmissionCreateView(RprView):
    required_permission = MANAGE

    @doc(
        s.TAG_MANAGER,
        "registryTransmissionCreate",
        "Enregistrer une demande d'autorité et générer l'export scellé",
        request=RprTransmissionInput,
        parameters=[ID],
        errors=(400, 404, 409),
    )
    def post(self, request, id):
        data = validate(RprTransmissionInput, request.data)
        t = services.create_transmission(self.auth, id, data, data.pop("file"))
        return ok({"result": _transmission_json(t)}, 201)


class TransmissionListView(RprView):
    required_permission = MANAGE

    @doc(s.TAG_MANAGER, "registryTransmissionList", "Transmissions aux autorités", s.Listing)
    def get(self, request):
        access.assert_access(self.auth, access.MANAGE)
        return ok({"results": [_transmission_json(t) for t in AuthorityTransmission.objects.select_related("company")[:200]]})


class TransmissionExportView(RprView):
    required_permission = MANAGE

    @doc(s.TAG_MANAGER, "registryTransmissionExport", "Télécharger l'export scellé", parameters=[ID], file=True, errors=(404,))
    def get(self, request, id):
        access.assert_access(self.auth, access.MANAGE)
        t = AuthorityTransmission.objects.select_related("company").filter(id=parse_uuid(id)).first()
        if t is None:
            raise NotFoundError("Transmission introuvable.")
        journal.record(
            "transmission.downloaded",
            object_type="AuthorityTransmission",
            object_id=t.id,
            auth=self.auth,
            company_id=t.company_id,
            discreet=t.discretion,
        )
        from django.conf import settings as dj

        data = piece_store.read(dj.STORAGE_BUCKET, t.export_key, "GENERAL")
        return _file(data, f"transmission-{t.company.file_number}-{t.reference}.pdf".replace("/", "-"))


def _threshold_json(t: SectorThreshold) -> dict:
    return {
        "id": str(t.id),
        "code": t.code,
        "label": t.label,
        "group": t.group,
        "natural_person": str(t.natural_person_threshold) if t.natural_person_threshold is not None else None,
        "workers": str(t.worker_threshold) if t.worker_threshold is not None else None,
        "general_rule": t.worker_general_rule,
        "sector_legislation": t.sector_legislation,
        "valid_from": t.valid_from.isoformat(),
        "valid_to": t.valid_to.isoformat() if t.valid_to else None,
        "change_reason": t.change_reason,
    }


class ThresholdsView(RprView):
    required_permission = {"GET": INTERNAL, "POST": MANAGE}

    @doc(s.TAG_MANAGER, "registryThresholds", "Table seuils_art22 et historique", s.Listing)
    def get(self, request):
        access.assert_access(self.auth, access.INSTRUCT, access.MANAGE, access.APPEAL)
        return ok(
            {"results": [_threshold_json(t) for t in SectorThreshold.objects.all()], "current": [t.code for t in params.current_thresholds()]}
        )

    @doc(
        s.TAG_MANAGER,
        "registryThresholdUpdate",
        "Nouvelle version d'une rubrique",
        request=RprThresholdInput,
        errors=(400,),
        description="Responsable du Registre uniquement ; la version en vigueur est fermée, l'historique conservé.",
    )
    def post(self, request):
        data = validate(RprThresholdInput, request.data)
        row = services.update_threshold(self.auth, data.pop("code"), data)
        return ok({"result": _threshold_json(row)}, 201)


class ParametersView(RprView):
    required_permission = {"GET": INTERNAL, "PUT": MANAGE}

    @doc(s.TAG_MANAGER, "registryParameters", "Paramètres", s.Generic)
    def get(self, request):
        access.assert_access(self.auth, access.INSTRUCT, access.MANAGE, access.APPEAL)
        return ok({"result": params.all_parameters()})

    @doc(s.TAG_MANAGER, "registryParametersUpdate", "Modifier les paramètres", request=RprParametersInput, errors=(400,))
    def put(self, request):
        return ok({"result": services.update_parameters(self.auth, validate(RprParametersInput, request.data)["values"])})


class SignalCatalogView(RprView):
    required_permission = {"GET": INTERNAL, "POST": MANAGE}

    @doc(s.TAG_MANAGER, "registrySignalCatalog", "Grille des signaux (Annexe 3)", s.Listing)
    def get(self, request):
        access.assert_access(self.auth, access.INSTRUCT, access.MANAGE, access.APPEAL)
        return ok(
            {
                "results": [
                    {
                        "code": x.code,
                        "label": x.label,
                        "checks": x.checks,
                        "automatic": x.automatic,
                        "annex3": x.annex3,
                        "active": x.active,
                        "order": x.order,
                    }
                    for x in AlertSignal.objects.all()
                ]
            }
        )

    @doc(s.TAG_MANAGER, "registrySignalSave", "Ajouter ou modifier un signal", request=RprSignalCatalogInput, errors=(400, 409))
    def post(self, request):
        data = validate(RprSignalCatalogInput, request.data)
        sig = services.save_signal(self.auth, data.pop("code"), data)
        return ok({"result": {"code": sig.code}}, 201)


class TextsView(RprView):
    required_permission = {"GET": INTERNAL, "POST": MANAGE}

    @doc(s.TAG_MANAGER, "registryTexts", "Textes de déclaration, de consentement et d'engagement", s.Listing)
    def get(self, request):
        access.assert_access(self.auth, access.INSTRUCT, access.MANAGE, access.APPEAL)
        return ok(
            {
                "results": [
                    {
                        "id": str(t.id),
                        "code": t.code,
                        "version": t.version,
                        "body": t.body,
                        "provisional": t.provisional,
                        "active": t.active,
                        "created_at": t.created_at.isoformat(),
                    }
                    for t in TextVersion.objects.order_by("code", "-created_at")
                ]
            }
        )

    @doc(s.TAG_MANAGER, "registryTextPublish", "Publier une nouvelle version d'un texte", request=RprPublishTextInput, errors=(400, 409))
    def post(self, request):
        data = validate(RprPublishTextInput, request.data)
        t = services.publish_text(self.auth, data["code"], data["version"], data["body"])
        return ok({"result": {"id": str(t.id)}}, 201)


class MyLinksView(RprView):
    required_permission = INTERNAL

    @doc(s.TAG_INTERNAL, "registryMyLinks", "Mes liens déclarés (Art. 18)", s.Generic)
    def get(self, request):
        access.assert_access(self.auth, access.INSTRUCT, access.MANAGE, access.APPEAL)
        p = AgentProfile.objects.filter(user_id=self.auth.user_id).first()
        return ok(
            {
                "result": {
                    "links": p.declared_links if p else [],
                    "updated_at": p.links_updated_at.isoformat() if p and p.links_updated_at else None,
                }
            }
        )

    @doc(s.TAG_INTERNAL, "registryMyLinksSave", "Mettre à jour mes liens déclarés", request=RprLinksInput)
    def put(self, request):
        p = services.save_own_links(self.auth, [dict(x) for x in validate(RprLinksInput, request.data)["links"]])
        return ok({"result": {"links": p.declared_links}})


class AgentsView(RprView):
    required_permission = MANAGE

    @doc(s.TAG_MANAGER, "registryAgents", "Agents de la Cellule", s.Listing)
    def get(self, request):
        access.assert_access(self.auth, access.MANAGE)
        return ok({"results": _agents()})


class AgentIndependenceView(RprView):
    required_permission = MANAGE

    @doc(
        s.TAG_MANAGER,
        "registryAgentIndependence",
        "Marquer un agent « sans lien avec les investissements »",
        request=RprIndependenceInput,
        parameters=[ID],
    )
    def put(self, request, id):
        services.set_independence(self.auth, id, validate(RprIndependenceInput, request.data)["independent_of_investments"])
        return ok({"result": "saved"})


class HabilitationsView(RprView):
    required_permission = MANAGE

    @doc(s.TAG_MANAGER, "registryHabilitations", "Revue des habilitations", s.Listing)
    def get(self, request):
        access.assert_access(self.auth, access.MANAGE)
        from ownership_registry.models import HabilitationReview

        last = HabilitationReview.objects.first()
        return ok({"results": services.habilitations(), "last_review": last.created_at.isoformat() if last else None})

    @doc(s.TAG_MANAGER, "registryHabilitationsReview", "Enregistrer la revue trimestrielle", request=RprNoteInput)
    def post(self, request):
        r = services.review_habilitations(self.auth, validate(RprNoteInput, request.data).get("note", ""))
        return ok({"result": {"id": str(r.id), "accounts": len(r.snapshot)}}, 201)


class JournalView(RprView):
    required_permission = MANAGE

    @doc(
        s.TAG_MANAGER,
        "registryJournal",
        "Journal d'audit chaîné",
        s.JournalOut,
        parameters=[OpenApiParameter("company", OpenApiTypes.STR, description="Entreprise.")],
    )
    def get(self, request):
        access.assert_access(self.auth, access.MANAGE)
        qs = JournalEntry.objects.order_by("-sequence")
        if request.query_params.get("company"):
            qs = qs.filter(company_id=request.query_params["company"])
        entries = [
            {
                "sequence": e.sequence,
                "at": e.created_at.isoformat(),
                "actor_id": str(e.actor_id) if e.actor_id else None,
                "actor_roles": e.actor_roles,
                "action": e.action,
                "object_type": e.object_type,
                "object_id": e.object_id,
                "company_id": e.company_id,
                "discreet": e.discreet,
                "payload": e.payload,
                "entry_hash": e.entry_hash,
            }
            for e in qs[:300]
        ]
        verifications = [
            {
                "intact": v.intact,
                "verified_at": v.verified_at.isoformat(),
                "broken_at_sequence": v.broken_at_sequence,
                "entries_count": v.entries_count,
            }
            for v in JournalVerification.objects.all()[:20]
        ]
        return ok({"entries": entries, "verifications": verifications})


class JournalVerifyView(RprView):
    required_permission = MANAGE

    @doc(s.TAG_MANAGER, "registryJournalVerify", "Vérifier l'intégrité du journal", s.Verification, request=None)
    def post(self, request):
        access.assert_access(self.auth, access.MANAGE)
        v = journal.run_verification(self.auth)
        return ok({"intact": v.intact, "broken_at_sequence": v.broken_at_sequence, "entries_count": v.entries_count})


class StatsView(RprView):
    required_permission = MANAGE

    @doc(s.TAG_MANAGER, "registryStats", "Statistiques agrégées (sans donnée nominative)", s.Stats)
    def get(self, request):
        access.assert_access(self.auth, access.MANAGE)
        return ok(stats.aggregates())


class RetentionView(RprView):
    required_permission = MANAGE

    @doc(s.TAG_MANAGER, "registryRetentionReports", "Rapports de conservation", s.Listing)
    def get(self, request):
        access.assert_access(self.auth, access.MANAGE)
        return ok(
            {
                "results": [
                    {
                        "id": str(r.id),
                        "run_at": r.run_at.isoformat(),
                        "anonymized_companies": r.anonymized_companies,
                        "destroyed_pieces": r.destroyed_pieces,
                    }
                    for r in RetentionReport.objects.all()[:50]
                ]
            }
        )


class DataRightsView(RprView):
    required_permission = MANAGE

    @doc(s.TAG_MANAGER, "registryDataRights", "Registre des demandes d'accès, de rectification et d'opposition", s.Listing)
    def get(self, request):
        access.assert_access(self.auth, access.MANAGE)
        return ok(
            {
                "results": [
                    {
                        "id": str(r.id),
                        "kind": r.kind,
                        "status": r.status,
                        "created_at": r.created_at.isoformat(),
                        "file_number": r.company.file_number if r.company_id else None,
                    }
                    for r in DataRightsRequest.objects.select_related("company")[:200]
                ]
            }
        )


class CompanyListView(RprView):
    required_permission = MANAGE

    @doc(s.TAG_MANAGER, "registryCompanies", "Entreprises inscrites", s.Listing)
    def get(self, request):
        access.assert_access(self.auth, access.MANAGE)
        rows = []
        for c in RegistryCompany.objects.order_by("name")[:500]:
            d = services.current_declaration(c)
            rows.append(
                {
                    **_company_json(c),
                    "outcome": d.outcome if d else None,
                    "outcome_label": Outcome(d.outcome).label if d and d.outcome else None,
                    "measures": presenters.measures_json(c),
                }
            )
        return ok({"results": rows})


