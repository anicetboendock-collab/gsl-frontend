"""
Routes publiques d'inscription et routes du demandeur : /api/v1/kyu/inscription, /kyu/referentiels/*, /kyu/demandeur/*.

Toutes les routes du demandeur restent accessibles avant validation (`kyu_gate_exempt`,
KYU-INS-11) et n'exposent jamais une alerte, un motif ou une donnee interne (KYU-AUT-02).
"""

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from accounts.consent import AcceptTermsField, record_consent
from core.altcha import verify_solution
from core.audit import write_audit_log
from core.openapi import Message, api_doc, envelope
from core.storage import retrieve_decrypted_document
from core.validators import LowerEmailField, PasswordField, validate
from core.views import ApiView
from kyu import params, services, uploads
from kyu import schemas as s
from kyu.admin_services import list_divisions
from kyu.enums import ALLOWED_MIME_BY_KIND, MAX_ATTESTATION_PAGES, MAX_TRANSCRIPTS, SINGLE_SLOT_KINDS, STEP_BY_KIND, PieceKind
from kyu.universities import search
from kyu.validation import is_disposable_email, nationalities

DEVICE_HEADER = OpenApiParameter(
    "X-Device-Id",
    str,
    OpenApiParameter.HEADER,
    required=False,
    description="Identifiant aléatoire de l'appareil (16 à 128 caractères [A-Za-z0-9_-]), généré une fois et gardé par le front.",
)
NAME_HELP = "Lettres, espaces, tirets, apostrophes."
PUBLIC_LIMIT = (60, 60)


def _device(request) -> str | None:
    return request.META.get("HTTP_X_DEVICE_ID")


# --- Public -----------------------------------------------------------------------------------------



UPLOAD_RATE_LIMIT = (600, 60)

class KyuRegisterInput(serializers.Serializer):
    email = LowerEmailField()
    phone = serializers.CharField(max_length=30, help_text="E.164, +243 par défaut (« 0812345678 » accepté).")
    password = PasswordField()
    accept_data_policy = serializers.BooleanField()
    accept_terms = AcceptTermsField()
    accept_policies = serializers.BooleanField(
        required=False, help_text="Vrai : acceptation des politiques GCL-POL-COR-2026-05 et GCL-POL-ETH-2026-02."
    )
    altcha = serializers.CharField(required=False, allow_blank=True)

    def validate_accept_data_policy(self, value):
        if value is not True:
            raise serializers.ValidationError("L'acceptation de la politique de traitement des données est obligatoire.")
        return value


class RegisterView(ApiView):
    public = True
    anonymous_rate_limit = (10, 60)

    @api_doc(
        tag=s.TAG_KYU_PUBLIC,
        operation_id="kyuRegister",
        summary="Créer un compte étudiant (étape 1 du KYU)",
        description=(
            "KYU-INS-01 à 03, SEC-02, SEC-04 : e-mail (domaines jetables refusés : 400 DISPOSABLE_EMAIL), téléphone, mot de "
            "passe (12 caractères, 4 classes, absent de la liste locale de mots de passe compromis), acceptation de la politique "
            "de données, preuve anti-robot `altcha`. Limite SEUIL_INSCRIPTIONS par IP et par appareil (`X-Device-Id`) et par "
            "heure : 429 RATE_LIMITED. Envoie le lien de confirmation (VALIDITE_LIEN) ; la connexion est refusée "
            "(403 EMAIL_NOT_VERIFIED) tant qu'il n'est pas suivi."
        ),
        parameters=[DEVICE_HEADER],
        request=KyuRegisterInput,
        responses={201: OpenApiResponse(s.RegisterKyuResult, description="Compte et dossier brouillon créés.")},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(KyuRegisterInput, request.data)
        verify_solution(data.get("altcha"))
        user_id = services.register_applicant(
            email=data["email"], password=data["password"], phone=data["phone"], accept_data_policy=True, device_id=_device(request)
        )
        record_consent(user_id, context="REGISTER_KYU")
        if data.get("accept_policies"):
            from politiques.services import record as record_policies

            record_policies(user_id, context="REGISTER_KYU")
        return Response({"message": "Compte créé. Confirmez votre adresse e-mail pour continuer.", "user_id": user_id}, status=201)


class KyuResendLinkInput(serializers.Serializer):
    email = LowerEmailField()
    altcha = serializers.CharField(required=False, allow_blank=True)


class ResendLinkView(ApiView):
    public = True
    anonymous_rate_limit = (5, 60)

    @api_doc(
        tag=s.TAG_KYU_PUBLIC,
        operation_id="kyuResendVerificationLink",
        summary="Renvoyer le lien de confirmation de l'e-mail",
        description="Réponse identique que le compte existe ou non (anti-énumération). Preuve `altcha`. Public ; 5 requêtes/min/IP.",
        request=KyuResendLinkInput,
        responses={200: Message},
    )
    def post(self, request):
        data = validate(KyuResendLinkInput, request.data)
        verify_solution(data.get("altcha"))
        services.resend_verification(data["email"])
        return Response({"message": "Si un compte en attente existe pour cet e-mail, un nouveau lien a été envoyé."})


class EmailCheckView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_KYU_PUBLIC,
        operation_id="kyuEmailCheck",
        summary="Vérifier qu'un e-mail n'est pas jetable",
        description="KYU-INS-03 : contrôle à la saisie (liste locale). Ne révèle jamais l'existence d'un compte. Public ; 60/min/IP.",
        parameters=[OpenApiParameter("email", str, required=True, description="Adresse saisie.")],
        responses={200: envelope(s.EmailCheck)},
    )
    def get(self, request):
        email = (request.query_params.get("email") or "").strip().lower()
        try:
            validate_email(email)
            valid = True
        except DjangoValidationError:
            valid = False
        return Response({"data": {"valid": valid, "disposable": valid and is_disposable_email(email)}})


class ConfigurationView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_KYU_PUBLIC,
        operation_id="kyuConfiguration",
        summary="Paramètres publics du parcours KYU",
        description="Types de pièce, années terminales, natures de pièces et formats, tailles et résolutions, déclaration sur l'honneur.",
        responses={200: envelope(s.PublicConfig)},
    )
    def get(self, request):
        kinds = {
            k.value: {
                "label": k.label,
                "mime_types": list(ALLOWED_MIME_BY_KIND[k]),
                "step": STEP_BY_KIND[k],
                "max_slots": 1 if k in SINGLE_SLOT_KINDS else MAX_ATTESTATION_PAGES if k == PieceKind.ATTESTATION else MAX_TRANSCRIPTS,
                "camera_only": k not in (PieceKind.ATTESTATION, PieceKind.TRANSCRIPT),
            }
            for k in PieceKind
        }
        return Response(
            {
                "data": {
                    "id_types": params.id_types(),
                    "terminal_levels": params.terminal_levels(selectable_only=True),
                    "piece_kinds": kinds,
                    "max_file_size_bytes": params.get_param("TAILLE_MAX_FICHIER"),
                    "min_piece_resolution_px": params.get_param("RESOLUTION_MIN_PIECE"),
                    "video_duration_seconds": params.get_param("DUREE_VIDEO"),
                    "age_min": params.get_param("AGE_MIN"),
                    "expiry_margin_days": params.get_param("MARGE_EXPIRATION"),
                    "chunk_size_bytes": uploads.CHUNK_SIZE,
                    "declaration_version": services.DECLARATION_VERSION,
                    "declaration_text": services.DECLARATION_TEXT,
                }
            }
        )


class NationalitiesView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_KYU_PUBLIC,
        operation_id="kyuNationalities",
        summary="Nationalités (ISO 3166-1, noms français)",
        responses={200: envelope(s.Country, many=True)},
    )
    def get(self, request):
        return Response({"data": nationalities()})


class DivisionsView(ApiView):
    public = True
    anonymous_rate_limit = (120, 60)

    @api_doc(
        tag=s.TAG_KYU_PUBLIC,
        operation_id="kyuDivisions",
        summary="Référentiel administratif (provinces, villes/territoires, communes/secteurs/chefferies)",
        description=(
            "Sans `parentId` : les provinces. Avec : les subdivisions actives du parent. `childrenCount` = 0 pour une ville ou un "
            "territoire : saisir `communeText` (référentiel partiel, à valider)."
        ),
        parameters=[OpenApiParameter("parentId", OpenApiTypes.UUID, required=False, description="Division parente.")],
        responses={200: envelope(s.Division, many=True)},
    )
    def get(self, request):
        parent = request.query_params.get("parentId") or None
        try:
            return Response({"data": list_divisions(parent)})
        except Exception:  # identifiant mal forme
            return Response({"data": []})


# --- Demandeur ------------------------------------------------------------------------------------------


class ApplicantView(ApiView):
    required_permission = "kyu:apply"
    kyu_gate_exempt = True


class DossierView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuApplicantDossier",
        summary="Mon dossier KYU et ses étapes",
        description="Données saisies, pièces (métadonnées), étapes 1 à 7 avec leurs champs manquants, pièces modifiables, déclaration.",
        responses={200: envelope(s.ApplicantDossier)},
        errors_=(404,),
    )
    def get(self, request):
        return Response({"data": services.applicant_view(self.auth.user_id)})


class StatusView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuApplicantStatus",
        summary="Statut de mon dossier",
        description="KYU-NOT-04 : même statut que les notifications, sans aucun détail supplémentaire (ni alerte ni motif).",
        responses={200: envelope(s.ApplicantStatusSchema)},
        errors_=(404,),
    )
    def get(self, request):
        return Response({"data": services.applicant_status(services.current_dossier(self.auth.user_id))})


class DataPolicyView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuAcceptDataPolicy",
        summary="Accepter la politique de traitement des données",
        description="KYU-INS-01, pour un compte créé par POST /auth/register sans acceptation. Aucun corps.",
        request=None,
        responses={200: Message},
        errors_=(409,),
    )
    def post(self, request):
        services.accept_data_policy(self.auth.user_id)
        return Response({"message": "Politique de traitement des données acceptée."})


class KyuPhoneCodeInput(serializers.Serializer):
    phone = serializers.CharField(max_length=30, required=False, help_text="Nouveau numéro ; par défaut celui de l'inscription.")


class PhoneCodeView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuPhoneSendCode",
        summary="Recevoir le code de vérification du téléphone",
        description=(
            "KYU-INS-04 : code à 6 chiffres par SMS, valable 10 min, 5 essais. Renvoi possible après 60 s, 5 envois/heure "
            "(429 OTP_RESEND_TOO_SOON). `demoCode` n'est présent que si SMS_DEMO_ECHO=true (démonstration)."
        ),
        request=KyuPhoneCodeInput,
        responses={200: envelope(s.OtpSent)},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(KyuPhoneCodeInput, request.data)
        return Response({"data": services.send_phone_code(self.auth.user_id, data.get("phone"))})


class KyuPhoneCodeVerifyInput(serializers.Serializer):
    code = serializers.RegexField(r"^[0-9]{6}$")


class PhoneVerifyView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuPhoneVerify",
        summary="Vérifier le téléphone",
        description="Codes d'erreur : OTP_INVALID, OTP_EXPIRED, OTP_TOO_MANY_ATTEMPTS (429).",
        request=KyuPhoneCodeVerifyInput,
        responses={200: Message},
        errors_=(409,),
    )
    def post(self, request):
        services.verify_phone(self.auth.user_id, validate(KyuPhoneCodeVerifyInput, request.data)["code"])
        return Response({"message": "Téléphone vérifié."})


def _text(min_len, max_len, help_text=""):
    return serializers.CharField(min_length=min_len, max_length=max_len, required=False, allow_blank=True, help_text=help_text)


class KyuIdentityInput(serializers.Serializer):
    last_name = _text(2, 60, NAME_HELP)
    post_name = _text(2, 60, "Si présent sur la pièce. " + NAME_HELP)
    first_names = _text(2, 80, NAME_HELP)
    sex = serializers.ChoiceField(choices=["M", "F"], required=False)
    birth_date = serializers.DateField(required=False, allow_null=True)
    birth_place = _text(2, 80)
    nationality = serializers.CharField(min_length=2, max_length=2, required=False, help_text="ISO 3166-1 alpha-2.")
    province_id = serializers.UUIDField(required=False, allow_null=True)
    city_id = serializers.UUIDField(required=False, allow_null=True)
    commune_id = serializers.UUIDField(required=False, allow_null=True)
    commune_text = _text(2, 80, "Seulement si la ville/le territoire n'a aucune subdivision au référentiel.")
    address = _text(10, 200)
    id_type = serializers.CharField(max_length=32, required=False)
    id_number = _text(3, 40)
    id_issue_date = serializers.DateField(required=False, allow_null=True)
    id_expiry_date = serializers.DateField(required=False, allow_null=True)
    id_issuing_authority = _text(2, 120)
    id_issue_place = _text(2, 80)

    def validate(self, attrs):
        from kyu.validation import is_valid_name

        for field, (lo, hi) in {"last_name": (2, 60), "post_name": (2, 60), "first_names": (2, 80)}.items():
            if attrs.get(field) and not is_valid_name(attrs[field], lo, hi):
                raise serializers.ValidationError({field: NAME_HELP})
        return attrs


class IdentityView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuApplicantIdentity",
        summary="Enregistrer l'identité, la localisation et la pièce d'identité (étape 2)",
        description=(
            "Saisie manuelle, enregistrement partiel possible (brouillon). Seuls les champs fournis changent. Exige l'étape 1 "
            "complète (409 KYU_STEP_LOCKED) et un dossier brouillon (409 KYU_DOSSIER_LOCKED)."
        ),
        request=KyuIdentityInput,
        responses={200: envelope(s.ApplicantDossier)},
        errors_=(404, 409),
    )
    def patch(self, request):
        data = validate(KyuIdentityInput, request.data)
        services.update_identity(self.auth.user_id, dict(data))
        return Response({"data": services.applicant_view(self.auth.user_id)})


class KyuNewUniversityInput(serializers.Serializer):
    name = serializers.CharField(min_length=3, max_length=200, help_text="Nom officiel.")
    acronym = serializers.CharField(max_length=40, required=False, allow_blank=True)
    founded_year = serializers.IntegerField(min_value=1800, max_value=2100)
    official_code = serializers.CharField(min_length=2, max_length=80, help_text="Numéro ou code officiel d'identification.")
    province_id = serializers.UUIDField()
    city_id = serializers.UUIDField()
    commune_id = serializers.UUIDField(required=False, allow_null=True)
    commune_text = serializers.CharField(max_length=80, required=False, allow_blank=True)
    address = serializers.CharField(min_length=10, max_length=255)
    official_email = serializers.EmailField()
    website = serializers.URLField(max_length=255)
    phone = serializers.RegexField(r"^\+?[0-9\s-]{8,20}$")


class KyuAcademicInput(serializers.Serializer):
    university_id = serializers.UUIDField(required=False)
    new_university = KyuNewUniversityInput(required=False, help_text="Fiche nouvelle, après une recherche infructueuse (KYU-UNI-01).")
    faculty = _text(2, 150)
    department = _text(2, 150)
    level = serializers.CharField(max_length=32, required=False, allow_blank=True)
    student_number = _text(2, 40)
    academic_year = serializers.RegexField(r"^\d{4}-\d{4}$", required=False)

    def validate(self, attrs):
        if attrs.get("university_id") and attrs.get("new_university"):
            raise serializers.ValidationError("universityId ou newUniversity, pas les deux.")
        return attrs


class AcademicView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuApplicantAcademic",
        summary="Enregistrer l'établissement et le parcours (étape 5)",
        description=(
            "Établissement du référentiel (`universityId`) ou fiche nouvelle (`newUniversity`, statut « À vérifier », invisible "
            "des autres demandeurs). La fiche nouvelle exige une recherche préalable par GET /kyu/demandeur/universites "
            "(409 KYU_STEP_LOCKED sinon)."
        ),
        request=KyuAcademicInput,
        responses={200: envelope(s.ApplicantDossier)},
        errors_=(404, 409),
    )
    def patch(self, request):
        data = validate(KyuAcademicInput, request.data)
        if data.get("new_university"):
            data["new_university"] = dict(data["new_university"])
        services.update_academic(self.auth.user_id, dict(data))
        return Response({"data": services.applicant_view(self.auth.user_id)})


class UniversitySearchView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuApplicantUniversitySearch",
        summary="Rechercher son établissement",
        description="KYU-UNI-01/02 : par nom, sigle ou ville ; fiches vérifiées, plus la fiche proposée par le demandeur lui-même.",
        parameters=[OpenApiParameter("q", str, required=False, description="Nom, sigle ou ville.")],
        responses={200: envelope(s.UniversityBrief, many=True)},
    )
    def get(self, request):
        services.mark_university_search(self.auth.user_id)
        return Response({"data": search(self.auth.user_id, request.query_params.get("q") or "")})


class ChallengeView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuApplicantVideoChallenge",
        summary="Tirer un geste pour la vidéo de présence",
        description="KYU-VID-01/06 : nouveau geste à chaque tentative, valable VALIDITE_DEFI_VIDEO minutes, à usage unique. Aucun corps.",
        request=None,
        responses={201: OpenApiResponse(envelope(s.Challenge), description="Geste tiré.")},
        errors_=(404, 409),
    )
    def post(self, request):
        c = services.issue_video_challenge(self.auth.user_id)
        return Response(
            {
                "data": {
                    "challenge_id": str(c.id),
                    "gesture": c.gesture,
                    "gesture_label": c.gesture_label,
                    "issued_at": c.issued_at,
                    "expires_at": c.expires_at,
                    "duration_seconds": params.get_param("DUREE_VIDEO"),
                }
            },
            status=201,
        )


class KyuUploadInitInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=PieceKind.values)
    slot = serializers.IntegerField(
        min_value=1, max_value=MAX_TRANSCRIPTS, required=False, help_text="Page d'attestation ou rang du relevé (1 par défaut)."
    )
    academic_year = serializers.RegexField(r"^\d{4}-\d{4}$", required=False, help_text="Obligatoire pour un relevé de cotes.")
    size_bytes = serializers.IntegerField(min_value=1)
    sha256 = serializers.RegexField(r"^[0-9a-fA-F]{64}$", help_text="SHA-256 du fichier original complet.")
    mime_type = serializers.ChoiceField(choices=["image/jpeg", "application/pdf", "video/mp4", "video/webm"])
    challenge_id = serializers.UUIDField(required=False, help_text="Vidéo : geste tiré juste avant l'enregistrement.")
    declared_duration_ms = serializers.IntegerField(required=False, min_value=0, max_value=120000)
    declared_has_audio = serializers.BooleanField(required=False)


class UploadInitView(ApplicantView):
    # Un dossier compte une vingtaine de pieces en morceaux de 512 Kio : compteur et limite propres.
    authenticated_rate_limit = UPLOAD_RATE_LIMIT
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuUploadInit",
        summary="Ouvrir un téléversement reprenable",
        description=(
            "KYU-CAP-06 : annonce la pièce (nature, taille <= TAILLE_MAX_FICHIER sinon 413, type, SHA-256). Renvoie l'identifiant, "
            "la taille des morceaux et leur nombre. En complément, seules les pièces demandées sont acceptées (409 KYU_DOSSIER_LOCKED). "
            "Vidéo : `challengeId` frais et non utilisé (409 KYU_CHALLENGE_INVALID)."
        ),
        request=KyuUploadInitInput,
        responses={201: OpenApiResponse(envelope(s.UploadStatus), description="Téléversement ouvert (24 h).")},
        errors_=(404, 409, 413),
    )
    def post(self, request):
        data = validate(KyuUploadInitInput, request.data)
        d = services.current_dossier(self.auth.user_id)
        services.assert_piece_editable(d, data["kind"])
        return Response({"data": uploads.init_upload(d, dict(data))}, status=201)


UPLOAD_ID = OpenApiParameter("upload_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant du téléversement.")


class UploadStatusView(ApplicantView):
    # Un dossier compte une vingtaine de pieces en morceaux de 512 Kio : compteur et limite propres.
    authenticated_rate_limit = UPLOAD_RATE_LIMIT
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuUploadStatus",
        summary="État d'un téléversement (reprise après coupure)",
        parameters=[UPLOAD_ID],
        responses={200: envelope(s.UploadStatus)},
        errors_=(404,),
    )
    def get(self, request, upload_id):
        return Response({"data": uploads.get_status(services.current_dossier(self.auth.user_id), upload_id)})


class UploadChunkView(ApplicantView):
    # Un dossier compte une vingtaine de pieces en morceaux de 512 Kio : compteur et limite propres.
    authenticated_rate_limit = UPLOAD_RATE_LIMIT
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuUploadChunk",
        summary="Envoyer un morceau",
        description=(
            "Corps binaire brut (`application/octet-stream`) du morceau `index` (0..totalChunks-1), de taille `chunkSize` sauf le "
            "dernier. En-tête facultatif `X-Chunk-Sha256` (vérifié). Renvoyer un morceau déjà reçu le remplace."
        ),
        parameters=[
            UPLOAD_ID,
            OpenApiParameter("index", int, OpenApiParameter.PATH, description="Numéro du morceau, à partir de 0."),
            OpenApiParameter("X-Chunk-Sha256", str, OpenApiParameter.HEADER, required=False, description="SHA-256 du morceau."),
        ],
        request={"application/octet-stream": OpenApiTypes.BINARY},
        responses={200: envelope(s.UploadStatus)},
        errors_=(400, 404),
    )
    def put(self, request, upload_id, index):
        d = services.current_dossier(self.auth.user_id)
        return Response({"data": uploads.put_chunk(d, upload_id, int(index), request.body, request.META.get("HTTP_X_CHUNK_SHA256"))})


class UploadCompleteView(ApplicantView):
    # Un dossier compte une vingtaine de pieces en morceaux de 512 Kio : compteur et limite propres.
    authenticated_rate_limit = UPLOAD_RATE_LIMIT
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuUploadComplete",
        summary="Finaliser un téléversement",
        description=(
            "Réassemble, vérifie l'empreinte (400 KYU_UPLOAD_CHECKSUM), le type réel par signature binaire (400 "
            "KYU_FILE_TYPE_MISMATCH), la taille, la résolution des pièces photographiées (400 KYU_RESOLUTION_TOO_LOW), la durée "
            "et l'absence d'audio des vidéos quand le conteneur les rend lisibles (400 KYU_VIDEO_INVALID), puis l'antivirus "
            "AVANT stockage (422 KYU_FILE_QUARANTINED). La nouvelle pièce remplace la précédente du même emplacement. Aucun corps."
        ),
        parameters=[UPLOAD_ID],
        request=None,
        responses={201: OpenApiResponse(envelope(s.PieceBrief), description="Pièce enregistrée.")},
        errors_=(404, 409, 413),
    )
    def post(self, request, upload_id):
        d = services.current_dossier(self.auth.user_id)
        piece = uploads.complete_upload(d, upload_id, self.auth.user_id)
        return Response({"data": services._piece_brief(piece)}, status=201)


PIECE_ID = OpenApiParameter("piece_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la pièce.")


class PieceDeleteView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuApplicantPieceDelete",
        summary="Retirer une pièce (brouillon)",
        parameters=[PIECE_ID],
        responses={200: Message},
        errors_=(404, 409),
    )
    def delete(self, request, piece_id):
        services.delete_piece(self.auth.user_id, piece_id)
        return Response({"message": "Pièce retirée."})


class PieceContentView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuApplicantPieceContent",
        summary="Revoir sa pièce (récapitulatif)",
        description="KYU-INS-07 : contenu neutralisé de sa propre pièce, affiché dans le navigateur (`no-store`). Consultation tracée.",
        parameters=[PIECE_ID],
        responses={(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="JPEG, PDF ou vidéo.")},
        errors_=(404,),
    )
    def get(self, request, piece_id):
        piece = services.owner_piece(self.auth.user_id, piece_id)
        data = retrieve_decrypted_document(piece.storage_key)
        write_audit_log(
            user_id=self.auth.user_id,
            action="kyu.piece_viewed_by_owner",
            resource_type="KyuDossier",
            resource_id=piece.dossier_id,
            after={"pieceId": str(piece.id), "kind": piece.kind},
        )
        response = HttpResponse(data, content_type=piece.mime_type)
        response["Cache-Control"] = "no-store"
        response["Content-Disposition"] = "inline"
        response["X-Content-Type-Options"] = "nosniff"
        return response


class KyuSubmitInput(serializers.Serializer):
    totp_code = serializers.RegexField(r"^[0-9]{6}$", help_text="Code de l'application d'authentification (re-authentification, KYU-INS-09).")
    declaration_accepted = serializers.BooleanField()
    declaration_version = serializers.CharField(max_length=20)

    def validate_declaration_accepted(self, value):
        if value is not True:
            raise serializers.ValidationError("La déclaration sur l'honneur doit être signée.")
        return value


class SubmitView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuApplicantSubmit",
        summary="Soumettre le dossier (T1) ou le complément (T6)",
        description=(
            "Exige un code TOTP (400 TOTP_INVALID), la déclaration sur l'honneur signée dans sa version courante, et passe les "
            "contrôles bloquants AUTO-01 à 03 : 400 KYU_SUBMISSION_BLOCKED avec `error.details.issues` (champs et pièces à "
            "corriger). Signature conservée : version du texte, horodatage, IP, navigateur, SHA-256 (déclaration + instantané)."
        ),
        parameters=[DEVICE_HEADER],
        request=KyuSubmitInput,
        responses={200: envelope(s.ApplicantStatusSchema)},
        errors_=(404, 409),
    )
    def post(self, request):
        data = validate(KyuSubmitInput, request.data)
        d = services.submit(
            self.auth.user_id, totp_code=data["totp_code"], declaration_version=data["declaration_version"], device_id=_device(request)
        )
        return Response({"data": services.applicant_status(d)})


class NewDossierView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuApplicantNewDossier",
        summary="Commencer un nouveau dossier",
        description=(
            "Après un dossier clos, validé (modification d'identité, KYU-DON-03) ou rejeté une fois DELAI_RESOUMISSION écoulé, "
            "jamais pour un demandeur exclu (KYU-NOT-03) : 403 KYU_RESUBMISSION_FORBIDDEN. Les données saisies sont reprises, "
            "pas les pièces. Aucun corps."
        ),
        parameters=[DEVICE_HEADER],
        request=None,
        responses={201: OpenApiResponse(envelope(s.ApplicantDossier), description="Nouveau brouillon.")},
        errors_=(404,),
    )
    def post(self, request):
        services.start_new_dossier(self.auth.user_id, _device(request))
        return Response({"data": services.applicant_view(self.auth.user_id)}, status=201)


class KyuAppealInput(serializers.Serializer):
    text = serializers.CharField(min_length=20, max_length=2000)


class AppealView(ApplicantView):
    @api_doc(
        tag=s.TAG_KYU_APPLICANT,
        operation_id="kyuApplicantAppeal",
        summary="Déposer un recours après un rejet",
        description="Un seul recours écrit (20 à 2000 caractères) dans DELAI_RECOURS après le rejet ; examiné par un superviseur.",
        request=KyuAppealInput,
        responses={201: OpenApiResponse(envelope(s.Appeal), description="Recours enregistré.")},
        errors_=(404, 409),
    )
    def post(self, request):
        appeal = services.file_appeal(self.auth.user_id, validate(KyuAppealInput, request.data)["text"])
        return Response({"data": {"filed_at": appeal.filed_at, "state": "EN_COURS"}}, status=201)
