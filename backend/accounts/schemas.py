"""Schemas de reponse OpenAPI des routes /auth/* et /admin/* (documentation uniquement, jamais utilises pour rendre)."""
from rest_framework import serializers

from accounts.admin_services import USER_SECRET_FIELDS
from accounts.models import (
    CompanyProfile,
    InvestorProfile,
    MentorProfile,
    PartnerProfile,
    ResearcherProfile,
    StudentProfile,
    User,
    UserRoleAssignment,
)
from core.enums import RoleName
from core.models import AuditLog
from core.openapi import doc_serializer, model_schema

TAG_AUTH = "Authentification"
TAG_ADMIN = "Administration"

# --- Authentification ----------------------------------------------------------------------------------

UserSummary = doc_serializer(
    "UserSummary",
    {
        "id": serializers.UUIDField(),
        "email": serializers.EmailField(),
        "full_name": serializers.CharField(),
        "roles": serializers.ListField(child=serializers.ChoiceField(choices=RoleName.values)),
    },
    "Utilisateur connecte (reponse de connexion et de rafraichissement).",
)

AuthSessionData = doc_serializer("AuthSessionData", {"user": UserSummary()})
AuthSession = doc_serializer(
    "AuthSession",
    {"data": AuthSessionData()},
    "Session ouverte : les cookies httpOnly `access` et `refresh` sont poses par la reponse (en-tetes Set-Cookie).",
)

RegisterResult = doc_serializer(
    "RegisterResult",
    {"message": serializers.CharField(), "user_id": serializers.UUIDField()},
    "Compte cree en statut PENDING_VERIFICATION.",
)

RoleRef = doc_serializer(
    "RoleRef",
    {
        "role": serializers.ChoiceField(choices=RoleName.values),
        "guichet_id": serializers.UUIDField(allow_null=True, help_text="Guichet de rattachement (role restreint), sinon null."),
    },
)

StudentProfileSchema = model_schema(StudentProfile, "StudentProfile")
MentorProfileSchema = model_schema(MentorProfile, "MentorProfile")
CompanyProfileSchema = model_schema(CompanyProfile, "CompanyProfile")
InvestorProfileSchema = model_schema(InvestorProfile, "InvestorProfile")
PartnerProfileSchema = model_schema(PartnerProfile, "PartnerProfile")
ResearcherProfileCenter = doc_serializer(
    "ResearcherProfileCenter",
    {"id": serializers.UUIDField(), "name": serializers.CharField(), "acronym": serializers.CharField(allow_null=True)},
)
ResearcherProfileSchema = model_schema(
    ResearcherProfile,
    "ResearcherProfile",
    extra={"research_center": ResearcherProfileCenter(allow_null=True)},
    doc="Profil chercheur : affiliation et parcours scientifique (distinct du profil étudiant).",
)

UserKyuSummary = doc_serializer(
    "UserKyuSummary",
    {
        "required": serializers.BooleanField(
            help_text="Vrai tant que le compte étudiant attend la validation de son dossier KYU : rediriger vers le parcours."
        ),
        "status": serializers.ChoiceField(
            choices=["BROUILLON", "SOUMIS", "COMPLEMENT_DEMANDE", "VALIDE", "REJETE", "CLOS", "DESACTIVE"],
            allow_null=True,
            help_text="Statut du dernier dossier KYU (vocabulaire du demandeur), null sans dossier.",
        ),
        "dossier_id": serializers.UUIDField(allow_null=True),
        "approved_agent_roles": serializers.ListField(
            child=serializers.ChoiceField(choices=["KYU_VERIFIER", "KYU_SUPERVISOR"]),
            help_text="Rôles d'agent KYU attribués ET approuvés par un superviseur.",
        ),
    },
    "État KYU du compte connecté.",
)

UserSelf = doc_serializer(
    "UserSelf",
    {
        "id": serializers.UUIDField(),
        "email": serializers.EmailField(),
        "full_name": serializers.CharField(),
        "phone": serializers.CharField(allow_null=True),
        "mfa_enabled": serializers.BooleanField(),
        "email_verified_at": serializers.DateTimeField(allow_null=True),
        "created_at": serializers.DateTimeField(),
        "roles": RoleRef(many=True),
        "student_profile": StudentProfileSchema(allow_null=True, help_text="Profil etudiant, ou null."),
        "mentor_profile": MentorProfileSchema(allow_null=True, help_text="Profil mentor (PROFESSOR/EXPERT), ou null."),
        "company_profile": CompanyProfileSchema(allow_null=True, help_text="Profil entreprise, ou null."),
        "investor_profile": InvestorProfileSchema(allow_null=True, help_text="Profil investisseur, ou null."),
        "partner_profile": PartnerProfileSchema(allow_null=True, help_text="Profil partenaire, ou null."),
        "researcher_profile": ResearcherProfileSchema(allow_null=True, help_text="Profil chercheur, ou null."),
        "kyu": UserKyuSummary(),
        "demo_features_enabled": serializers.BooleanField(
            help_text="Vrai sur le seul serveur de demonstration : le front propose alors les exemples fictifs des calculateurs."
        ),
    },
    "Profil complet de l'utilisateur connecte.",
)

MfaSetup = doc_serializer(
    "MfaSetup",
    {
        "otpauth_url": serializers.CharField(help_text="URL `otpauth://totp/...` a enregistrer dans l'application d'authentification."),
        "qr_code_data_url": serializers.CharField(help_text="QR code de l'URL otpauth, en data URL `data:image/png;base64,...`."),
    },
)

# --- Administration ------------------------------------------------------------------------------------

AdminUserListItem = model_schema(
    User,
    "AdminUserListItem",
    only=("id", "email", "full_name", "status", "created_at", "last_login_at"),
    extra={"roles": RoleRef(many=True)},
    doc="Utilisateur dans la liste d'administration (200 resultats au plus).",
)

AdminUser = model_schema(User, "AdminUser", exclude=USER_SECRET_FIELDS, doc="Compte utilisateur (sans secrets).")
RoleAssignment = model_schema(UserRoleAssignment, "RoleAssignment", doc="Attribution de role.")

AdminUserDetail = model_schema(
    User,
    "AdminUserDetail",
    exclude=USER_SECRET_FIELDS,
    extra={
        "roles": RoleAssignment(many=True),
        "student_profile": StudentProfileSchema(allow_null=True),
        "company_profile": CompanyProfileSchema(allow_null=True),
        "mentor_profile": MentorProfileSchema(allow_null=True),
    },
    doc="Compte utilisateur detaille, avec roles et profils.",
)

AuditLogUser = doc_serializer("AuditLogUser", {"full_name": serializers.CharField(), "email": serializers.EmailField()})

AuditLogEntry = model_schema(
    AuditLog,
    "AuditLogEntry",
    exclude=("prev_hash",),
    extra={"user": AuditLogUser(allow_null=True, help_text="Auteur de l'action, null pour une action systeme.")},
    doc=(
        "Entree du journal d'audit a empreintes chainees (GEN-08). `sequence` et `entryHash` remplacent "
        "l'ancienne `signature` ; l'empreinte precedente reste interne."
    ),
)

AuditLogPage = doc_serializer(
    "AuditLogPage",
    {
        "data": AuditLogEntry(many=True),
        "page": serializers.IntegerField(),
        "page_size": serializers.IntegerField(),
        "total": serializers.IntegerField(),
    },
    "Page du journal d'audit, du plus recent au plus ancien.",
)

AuditChainVerification = doc_serializer(
    "AuditChainVerification",
    {
        "intact": serializers.BooleanField(help_text="Vrai si toute la chaine d'empreintes est coherente."),
        "broken_at_sequence": serializers.IntegerField(allow_null=True, help_text="Premier maillon rompu, sinon null."),
        "entries": serializers.IntegerField(help_text="Nombre d'entrees verifiees."),
    },
    "Preuve d'integrite du journal d'audit.",
)
