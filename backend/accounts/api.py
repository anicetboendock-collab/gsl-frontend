"""Routes /api/v1/auth/* — meme contrat que l'ancienne API (reponses, codes, limites de debit)."""
import base64
import io

import jwt
import qrcode
from django.conf import settings
from drf_spectacular.utils import OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from accounts import schemas as s
from accounts import services
from accounts.consent import AcceptTermsField, record_consent
from accounts.models import ResearcherDegree, ResearcherGrade, User
from core.altcha import verify_solution
from core.cookies import clear_session_cookies, set_session_cookies
from core.errors import NotFoundError, UnauthorizedError
from core.openapi import Message, api_doc, envelope
from core.permissions import AUTHENTICATED
from core.serialization import model_dict
from core.tokens import verify_refresh_token
from core.validators import LowerEmailField, PasswordField, validate
from core.views import ApiView

PHONE_RE = r"^\+?[0-9\s-]{8,20}$"
SELF_REGISTRABLE_ROLES = [
    "STUDENT", "RESEARCHER", "COMPANY", "INVESTOR", "PARTNER", "PROFESSOR", "EXPERT", "SME", "PRINCIPAL",
    # Detenteur de technologie (Guichet international) ; laboratoire ou centre de recherche (centre PENDING).
    "TECH_HOLDER", "RESEARCH_CENTER",
    # Particuliers (dossier v7.5, p. 207) : fiche FE-GCL-PARTICULIER-2026 remplie ensuite dans l'espace.
    "PARTICULIER",
    # Reserve des ingenieurs (note GCL-SITE-2026-11-RIT) : fiche FE-GCL-INGENIEUR-2026 remplie ensuite dans l'espace.
    "RESERVE_ENGINEER",
    # INSTITUTION (dossier v3.1, Partie C) n'y figure pas : ces comptes sont ouverts uniquement par
    # l'administration, sur invitation nominative (research.services.admin_invite_institution).
]  # fmt: skip
# Type d'organisation d'un detenteur de technologie (technologies.models.HolderType).
HOLDER_TYPES = ["INDUSTRIAL_COMPANY", "INVENTOR", "FOREIGN_RESEARCH", "TRANSFER_AGENCY"]


class RegisterInput(serializers.Serializer):
    email = LowerEmailField()
    password = PasswordField()
    full_name = serializers.CharField(min_length=2, max_length=200)
    phone = serializers.RegexField(PHONE_RE, required=False, allow_blank=True)
    role = serializers.ChoiceField(
        choices=SELF_REGISTRABLE_ROLES, required=False, help_text="Obligatoire, sauf avec `invitationToken` (le rôle est alors imposé)."
    )
    altcha = serializers.CharField(required=False, allow_blank=True)
    accept_data_policy = serializers.BooleanField(
        required=False, help_text="Rôle STUDENT : acceptation de la politique de traitement des données (KYU-INS-01)."
    )
    invitation_token = serializers.CharField(
        min_length=32,
        max_length=128,
        required=False,
        help_text=(
            "Lien d'invitation (encadreur, centre de recherche ou institution) : rôle PROFESSOR, RESEARCH_CENTER ou "
            "INSTITUTION imposé, adresse obligatoirement celle invitée ; compte actif d'emblée (l'invitation reçue vaut "
            "vérification de l'adresse)."
        ),
    )
    accept_terms = AcceptTermsField()
    # Dossier v7.5 (p. 162) : Politique anticorruption et Politique de tolerance zero, acceptees en ligne.
    accept_policies = serializers.BooleanField(
        required=False,
        help_text="Vrai : acceptation horodatee des politiques GCL-POL-COR-2026-05 et GCL-POL-ETH-2026-02 (acte d'engagement individuel).",
    )
    organization = serializers.CharField(
        min_length=2,
        max_length=200,
        required=False,
        help_text=(
            "Rôle RESEARCH_CENTER : nom du laboratoire ou du centre (obligatoire). Rôle TECH_HOLDER : organisation "
            "(entreprise, université, agence), facultative. Invitation d'une institution : nom de l'institution, "
            "pré-rempli avec celui de l'invitation (facultatif : celui de l'invitation est conservé sinon)."
        ),
    )
    organization_acronym = serializers.CharField(max_length=40, required=False, allow_blank=True, help_text="Sigle du laboratoire.")
    holder_type = serializers.ChoiceField(choices=HOLDER_TYPES, required=False, help_text="Rôle TECH_HOLDER : type d'organisation.")
    country = serializers.CharField(max_length=100, required=False, allow_blank=True, help_text="Rôle TECH_HOLDER : pays.")

    def validate(self, attrs):
        if not attrs.get("role") and not attrs.get("invitation_token"):
            raise serializers.ValidationError({"role": "Profil requis."})
        if attrs.get("role") == "RESEARCH_CENTER" and not attrs.get("invitation_token") and not attrs.get("organization"):
            raise serializers.ValidationError({"organization": "Nom du laboratoire ou du centre requis."})
        return attrs


class LoginInput(serializers.Serializer):
    email = LowerEmailField()
    password = serializers.CharField(min_length=1, max_length=128, trim_whitespace=False)
    mfa_code = serializers.RegexField(r"^[0-9]{6}$", required=False)


class EmailInput(serializers.Serializer):
    email = LowerEmailField()
    altcha = serializers.CharField(required=False, allow_blank=True)


class TokenInput(serializers.Serializer):
    token = serializers.CharField(min_length=32, max_length=128)


class ConfirmResetInput(TokenInput):
    new_password = PasswordField()


class CodeInput(serializers.Serializer):
    code = serializers.RegexField(r"^[0-9]{6}$")


class ChangePasswordInput(serializers.Serializer):
    current_password = serializers.CharField(min_length=1, max_length=128, trim_whitespace=False)
    new_password = PasswordField()


def _record_policies(user_id, data: dict, context: str) -> None:
    if data.get("accept_policies"):
        from politiques.services import record

        record(user_id, context=context)


class RegisterView(ApiView):
    public = True
    anonymous_rate_limit = (10, 60)

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authRegister",
        summary="Creer un compte",
        description=(
            "Cree un compte en statut PENDING_VERIFICATION et envoie un email de verification. "
            "Rôles auto-inscriptibles uniquement. Rôle STUDENT : parcours KYU (domaines d'e-mail jetables refusés "
            "-> 400 DISPOSABLE_EMAIL, limite SEUIL_INSCRIPTIONS par IP et par appareil `X-Device-Id`, dossier KYU "
            "brouillon créé ; voir aussi POST /kyu/inscription). Preuve de travail anti-robot `altcha` exigée lorsque "
            "la protection est active (defi : GET /anti-robot/defi). Rôle RESEARCHER : profil chercheur créé, sans KYU. "
            "Avec `invitationToken` (lien reçu par e-mail, voir GET /invitations/{token}) : rôle imposé, compte actif, "
            "demandes d'encadrement rattachées (400 si l'invitation est invalide ou si l'adresse diffère). "
            "Rôle TECH_HOLDER : profil de détenteur de technologie créé (organisation, type, pays). Rôle "
            "RESEARCH_CENTER : laboratoire ou centre créé en attente de vérification (PENDING), dont le compte devient "
            "le responsable. Rôle INSTITUTION : jamais en inscription libre (400), uniquement par l'invitation de "
            "l'administration ; profil d'organisation créé au nom de l'institution. Rôle RESERVE_ENGINEER (Réserve des "
            "ingénieurs) : la fiche FE-GCL-INGENIEUR-2026 est remplie ensuite dans l'espace /ingenieur. `acceptTerms` (vrai) obligatoire "
            "sur toute inscription : le consentement est journalisé avec la version des textes. Public ; "
            "10 requetes/min/IP."
        ),
        request=RegisterInput,
        responses={201: OpenApiResponse(s.RegisterResult, description="Compte cree.")},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(RegisterInput, request.data)
        verify_solution(data.get("altcha"))
        if data.get("invitation_token"):
            from research.services import register_with_invitation

            user_id = register_with_invitation(
                raw_token=data["invitation_token"],
                email=data["email"],
                password=data["password"],
                full_name=data["full_name"].strip(),
                phone=(data.get("phone") or "").strip() or None,
                organization=data.get("organization"),
            )
            record_consent(user_id, context="REGISTER_INVITATION")
            _record_policies(user_id, data, "REGISTER_INVITATION")
            return Response({"message": "Compte créé. Vous pouvez vous connecter.", "user_id": user_id}, status=201)
        if data["role"] == "STUDENT":
            # Tout nouvel etudiant passe par le KYU : compte + dossier brouillon (kyu.services).
            from kyu.services import register_applicant

            user_id = register_applicant(
                email=data["email"],
                password=data["password"],
                phone=(data.get("phone") or "").strip() or None,
                accept_data_policy=bool(data.get("accept_data_policy")),
                device_id=request.META.get("HTTP_X_DEVICE_ID"),
            )
            record_consent(user_id, context="REGISTER")
            _record_policies(user_id, data, "REGISTER")
            return Response({"message": "Compte créé. Vérifiez votre e-mail pour l'activer.", "user_id": user_id}, status=201)
        user_id = services.register_user(
            email=data["email"],
            password=data["password"],
            full_name=data["full_name"].strip(),
            role=data["role"],
            phone=(data.get("phone") or "").strip() or None,
            profile={
                k: (data.get(k) or "").strip() or None
                for k in ("organization", "organization_acronym", "holder_type", "country")
            },
        )
        record_consent(user_id, context="REGISTER")
        _record_policies(user_id, data, "REGISTER")
        return Response({"message": "Compte cree. Verifiez votre email pour l'activer.", "user_id": user_id}, status=201)


class LoginView(ApiView):
    public = True
    anonymous_rate_limit = (settings.LOGIN_RATE_LIMIT_PER_MINUTE, 60)

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authLogin",
        summary="Se connecter",
        description=(
            "Authentifie l'utilisateur et pose les cookies de session httpOnly (access + refresh). "
            "Si la MFA est activee et qu'aucun `mfaCode` n'est fourni, repond 401 MFA_REQUIRED. "
            "Public ; 5 requetes/min/IP (AUTH-08), verrouillage du compte apres echecs repetes (423)."
        ),
        request=LoginInput,
        responses={200: OpenApiResponse(s.AuthSession, description="Connecte ; cookies de session poses.")},
        errors_=(401, 423),
    )
    def post(self, request):
        data = validate(LoginInput, request.data)
        # Pas de preuve de travail ici : la connexion est protegee par la limite
        # par IP et le verrouillage de compte, et doit rester utilisable par l'app mobile.
        result = services.login_user(email=data["email"], password=data["password"], mfa_code=data.get("mfa_code"))
        response = Response({"data": {"user": result.user}})
        set_session_cookies(response, result.access_token, result.refresh_token)
        return response


class RefreshView(ApiView):
    public = True
    anonymous_rate_limit = (30, 60)

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authRefresh",
        summary="Rafraichir la session",
        description=(
            "Echange le cookie httpOnly de rafraichissement (`gcl_refresh_token`, `__Host-gcl_refresh_token` en production) "
            "contre une nouvelle paire access/refresh (rotation). Aucun corps. La reutilisation d'un jeton deja consomme "
            "revoque toute la famille de jetons (detection de vol de session). Public ; 30 requetes/min/IP."
        ),
        request=None,
        responses={200: OpenApiResponse(s.AuthSession, description="Session rafraichie ; nouveaux cookies poses.")},
        errors_=(401,),
    )
    def post(self, request):
        raw = request.COOKIES.get(settings.REFRESH_TOKEN_COOKIE_NAME)
        if not raw:
            raise UnauthorizedError("Aucune session active.")
        result = services.refresh_session(raw)
        response = Response({"data": {"user": result.user}})
        set_session_cookies(response, result.access_token, result.refresh_token)
        return response


class LogoutView(ApiView):
    required_permission = AUTHENTICATED  # donnees propres : self.auth.user_id
    kyu_gate_exempt = True

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authLogout",
        summary="Se deconnecter",
        description="Revoque le jeton de rafraichissement courant et expire les cookies de session. Aucun corps.",
        request=None,
        responses={200: OpenApiResponse(Message, description="Deconnecte.")},
    )
    def post(self, request):
        refresh_id = None
        raw = request.COOKIES.get(settings.REFRESH_TOKEN_COOKIE_NAME)
        if raw:
            try:
                refresh_id = verify_refresh_token(raw)["jti"]
            except jwt.PyJWTError:
                pass
        services.logout_user(self.auth.user_id, refresh_id, auth=self.auth)
        response = Response({"message": "Deconnecte."})
        clear_session_cookies(response)
        return response


class MeView(ApiView):
    required_permission = AUTHENTICATED  # donnees propres : self.auth.user_id
    kyu_gate_exempt = True

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authMe",
        summary="Profil de l'utilisateur connecte",
        responses={200: envelope(s.UserSelf)},
        errors_=(404,),
    )
    def get(self, request):
        user = (
            User.objects.select_related(
                "student_profile",
                "mentor_profile",
                "company_profile",
                "investor_profile",
                "partner_profile",
                "researcher_profile__research_center",
            )
            .prefetch_related("roles")
            .filter(id=self.auth.user_id)
            .first()
        )
        if not user:
            raise NotFoundError("Utilisateur introuvable.")

        def profile(name):
            obj = getattr(user, name, None)
            return model_dict(obj) if obj else None

        return Response(
            {
                "data": {
                    "id": str(user.id),
                    "email": user.email,
                    "full_name": user.full_name,
                    "phone": user.phone,
                    "mfa_enabled": user.mfa_enabled,
                    "email_verified_at": model_dict(user, only=("email_verified_at",))["email_verified_at"],
                    "created_at": model_dict(user, only=("created_at",))["created_at"],
                    "roles": [
                        {"role": r.role, "guichet_id": str(r.guichet_id) if r.guichet_id else None} for r in user.roles.all()
                    ],
                    "student_profile": profile("student_profile"),
                    "mentor_profile": profile("mentor_profile"),
                    "company_profile": profile("company_profile"),
                    "investor_profile": profile("investor_profile"),
                    "partner_profile": profile("partner_profile"),
                    "researcher_profile": (
                        services.researcher_profile_dict(user.researcher_profile)
                        if getattr(user, "researcher_profile", None)
                        else None
                    ),
                    "kyu": _kyu_summary(user.id),
                    # Exemples fictifs des calculateurs : serveur de demonstration uniquement (Partie C).
                    "demo_features_enabled": settings.DEMO_FEATURES_ENABLED,
                }
            }
        )


def _kyu_summary(user_id) -> dict:
    """Etat KYU du compte : le front redirige vers le parcours tant que `required` est vrai."""
    from kyu.agents import approved_roles
    from kyu.enums import APPLICANT_STATUS_BY_STATUS
    from kyu.gate import OPEN, gate_state
    from kyu.services import latest_dossier

    dossier = latest_dossier(user_id)
    return {
        "required": bool(dossier) and gate_state(user_id) != OPEN,
        "status": APPLICANT_STATUS_BY_STATUS[dossier.status].value if dossier else None,
        "dossier_id": str(dossier.id) if dossier else None,
        "approved_agent_roles": sorted(approved_roles(user_id)),
    }


class VerifyEmailView(ApiView):
    public = True
    anonymous_rate_limit = (10, 60)

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authVerifyEmail",
        summary="Verifier l'adresse email",
        description="Consomme le jeton recu par email a l'inscription. Public ; 10 requetes/min/IP.",
        request=TokenInput,
        responses={200: Message},
    )
    def post(self, request):
        services.verify_email(validate(TokenInput, request.data)["token"])
        return Response({"message": "Email verifie avec succes."})


class PasswordResetRequestView(ApiView):
    public = True
    anonymous_rate_limit = (5, 60)

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authPasswordResetRequest",
        summary="Demander une reinitialisation de mot de passe",
        description=(
            "AUTH-04 : reponse identique que l'email existe ou non (anti-enumeration). Preuve de travail `altcha` "
            "exigee lorsque la protection est active. Public ; 5 requetes/min/IP."
        ),
        request=EmailInput,
        responses={200: Message},
    )
    def post(self, request):
        data = validate(EmailInput, request.data)
        verify_solution(data.get("altcha"))
        services.request_password_reset(data["email"])
        return Response({"message": "Si un compte existe avec cet email, un lien de reinitialisation a ete envoye."})


class PasswordResetConfirmView(ApiView):
    public = True
    anonymous_rate_limit = (10, 60)

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authPasswordResetConfirm",
        summary="Confirmer une reinitialisation de mot de passe",
        description="Consomme le jeton recu par email et definit le nouveau mot de passe. Public ; 10 requetes/min/IP.",
        request=ConfirmResetInput,
        responses={200: Message},
    )
    def post(self, request):
        data = validate(ConfirmResetInput, request.data)
        services.confirm_password_reset(data["token"], data["new_password"])
        return Response({"message": "Mot de passe reinitialise avec succes."})


class ChangePasswordView(ApiView):
    required_permission = AUTHENTICATED  # donnees propres : self.auth.user_id
    kyu_gate_exempt = True

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authChangePassword",
        summary="Changer son mot de passe",
        description=(
            "Exige le mot de passe actuel. AUTH-10 : revoque tous les jetons actifs et expire les cookies de la "
            "session courante ; l'utilisateur doit se reconnecter."
        ),
        request=ChangePasswordInput,
        responses={200: Message},
    )
    def post(self, request):
        data = validate(ChangePasswordInput, request.data)
        services.change_password(self.auth.user_id, data["current_password"], data["new_password"])
        response = Response({"message": "Mot de passe modifie. Veuillez vous reconnecter."})
        clear_session_cookies(response)
        return response


class MfaSetupView(ApiView):
    required_permission = AUTHENTICATED  # donnees propres : self.auth.user_id
    kyu_gate_exempt = True

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authMfaSetup",
        summary="Initier l'activation de la double authentification (MFA)",
        description=(
            "Genere un secret TOTP et retourne l'URL otpauth et son QR code. La MFA n'est active qu'apres "
            "confirmation par POST /auth/mfa/verify. Aucun corps."
        ),
        request=None,
        responses={200: s.MfaSetup},
    )
    def post(self, request):
        from kyu.services import assert_can_enroll_totp

        assert_can_enroll_totp(self.auth.user_id)  # KYU-INS-04/05 : telephone verifie avant le TOTP
        otpauth_url = services.begin_mfa_setup(self.auth.user_id)
        buffer = io.BytesIO()
        qrcode.make(otpauth_url).save(buffer, format="PNG")
        data_url = "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()
        return Response({"otpauth_url": otpauth_url, "qr_code_data_url": data_url})


class MfaVerifyView(ApiView):
    required_permission = AUTHENTICATED  # donnees propres : self.auth.user_id
    kyu_gate_exempt = True

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authMfaVerify",
        summary="Confirmer l'activation de la MFA",
        description="Valide un code TOTP genere a partir du secret de POST /auth/mfa/setup et active la MFA.",
        request=CodeInput,
        responses={200: Message},
    )
    def post(self, request):
        services.confirm_mfa_setup(self.auth.user_id, validate(CodeInput, request.data)["code"])
        return Response({"message": "MFA active avec succes."})


class ResearcherProfileInput(serializers.Serializer):
    institution = serializers.CharField(max_length=200, required=False, allow_blank=True, allow_null=True)
    research_center_id = serializers.UUIDField(required=False, allow_null=True, help_text="Centre de recherche vérifié.")
    grade = serializers.ChoiceField(choices=ResearcherGrade.values, required=False, allow_null=True)
    highest_degree = serializers.ChoiceField(choices=ResearcherDegree.values, required=False, allow_null=True)
    research_domains = serializers.ListField(
        child=serializers.CharField(min_length=1, max_length=120), max_length=15, required=False, allow_null=True
    )
    orcid = serializers.RegexField(r"^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$", required=False, allow_blank=True, allow_null=True)
    years_of_experience = serializers.IntegerField(min_value=0, max_value=70, required=False, allow_null=True)
    bio = serializers.CharField(max_length=3000, required=False, allow_blank=True, allow_null=True)


class ResearcherProfileView(ApiView):
    # Le service relit aussi le role en base (_assert_researcher).
    required_permission = "role:RESEARCHER"

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authResearcherProfileRetrieve",
        summary="Profil chercheur",
        description="Compte au rôle RESEARCHER uniquement (403 sinon) : affiliation et parcours scientifique.",
        responses={200: envelope(s.ResearcherProfileSchema)},
        errors_=(403,),
    )
    def get(self, request):
        return Response({"data": services.get_researcher_profile(self.auth.user_id)})

    @api_doc(
        tag=s.TAG_AUTH,
        operation_id="authResearcherProfileUpdate",
        summary="Modifier son profil chercheur",
        description=(
            "Compte au rôle RESEARCHER uniquement (403 sinon). Champs absents inchangés ; `researchCenterId` doit "
            "désigner un centre vérifié (404 sinon). Aucune donnée d'inscription universitaire (réservée à l'étudiant)."
        ),
        request=ResearcherProfileInput,
        responses={200: envelope(s.ResearcherProfileSchema)},
        errors_=(403, 404),
    )
    def patch(self, request):
        data = validate(ResearcherProfileInput, request.data)
        return Response({"data": services.update_researcher_profile(self.auth.user_id, data)})


# ---------------------------------------------------------------------------
# Élévation JIT (AUTH-11) : double validation et expiration forcée.
# ---------------------------------------------------------------------------

class AdminElevationRequestInput(serializers.Serializer):
    ticket_ref = serializers.CharField(max_length=64)
    reason = serializers.CharField(max_length=500)


class AdminElevationApproveInput(serializers.Serializer):
    elevation_id = serializers.UUIDField()


class ElevationRequestView(ApiView):
    """AUTH-11 : demande d'élévation JIT pour un administrateur."""

    required_permission = "admin:elevate"

    @api_doc(
        tag="Administration",
        operation_id="adminElevationRequest",
        summary="Demander une élévation JIT",
        description=(
            "Un administrateur soumet une demande d'élévation temporaire avec un ticket de référence. "
            "Un second administrateur doit approuver via POST /auth/elevation/approve. "
            "L'élévation expire après 30 minutes."
        ),
        request=AdminElevationRequestInput,
        responses={201: OpenApiResponse(description="Demande créée.")},
        errors_=(400, 403),
    )
    def post(self, request):
        from accounts.models import AdminElevation
        from core.audit import write_audit_log
        data = validate(AdminElevationRequestInput, request.data)
        user = User.objects.get(id=self.auth.user_id)
        elevation = AdminElevation.objects.create(
            user=user,
            ticket_ref=data["ticket_ref"],
            reason=data["reason"],
        )
        write_audit_log(
            user_id=user.id,
            action="admin.elevation.requested",
            resource_type="AdminElevation",
            resource_id=elevation.id,
        )
        return Response(
            {
                "data": {
                    "id": str(elevation.id),
                    "ticket_ref": elevation.ticket_ref,
                    "created_at": elevation.created_at.isoformat(),
                }
            },
            status=201,
        )


class ElevationApproveView(ApiView):
    """AUTH-11 : approbation d'une élévation JIT par un second administrateur."""

    required_permission = "admin:elevate"

    @api_doc(
        tag="Administration",
        operation_id="adminElevationApprove",
        summary="Approuver une élévation JIT",
        description=(
            "Un second administrateur (différent du demandeur) approuve la demande. "
            "L'élévation est valide 30 minutes à partir de l'approbation."
        ),
        request=AdminElevationApproveInput,
        responses={200: OpenApiResponse(description="Élévation approuvée.")},
        errors_=(400, 403, 404),
    )
    def post(self, request):
        from datetime import timedelta

        from accounts.models import AdminElevation
        from core.audit import write_audit_log
        from core.errors import ForbiddenError
        from django.utils import timezone

        data = validate(AdminElevationApproveInput, request.data)
        try:
            elevation = AdminElevation.objects.get(id=data["elevation_id"])
        except AdminElevation.DoesNotExist:
            raise NotFoundError("Demande d'élévation introuvable.")
        if str(elevation.user_id) == self.auth.user_id:
            raise ForbiddenError("Un administrateur ne peut pas approuver sa propre demande.")
        if elevation.granted_at is not None:
            raise ForbiddenError("Cette élévation a déjà été approuvée.")
        approver = User.objects.get(id=self.auth.user_id)
        now = timezone.now()
        elevation.approved_by = approver
        elevation.granted_at = now
        elevation.expires_at = now + timedelta(minutes=30)
        elevation.save(update_fields=["approved_by", "granted_at", "expires_at"])
        write_audit_log(
            user_id=approver.id,
            action="admin.elevation.approved",
            resource_type="AdminElevation",
            resource_id=elevation.id,
        )
        return Response(
            {
                "data": {
                    "id": str(elevation.id),
                    "granted_at": elevation.granted_at.isoformat(),
                    "expires_at": elevation.expires_at.isoformat(),
                }
            }
        )


class ElevationListView(ApiView):
    """AUTH-11 : liste des élévations en attente (pour validation par un second admin)."""

    required_permission = "admin:elevate"

    @api_doc(
        tag="Administration",
        operation_id="adminElevationList",
        summary="Élévations en attente",
        description="Liste les demandes non encore approuvées ni révoquées.",
        responses={200: OpenApiResponse(description="Liste des élévations en attente.")},
        errors_=(403,),
    )
    def get(self, request):
        from accounts.models import AdminElevation

        pending = (
            AdminElevation.objects.filter(granted_at__isnull=True, revoked_at__isnull=True)
            .select_related("user")
            .order_by("-created_at")
        )
        return Response(
            {
                "data": [
                    {
                        "id": str(e.id),
                        "user": {
                            "id": str(e.user_id),
                            "full_name": e.user.full_name,
                            "email": e.user.email,
                        },
                        "ticket_ref": e.ticket_ref,
                        "reason": e.reason,
                        "created_at": e.created_at.isoformat(),
                    }
                    for e in pending
                ]
            }
        )
