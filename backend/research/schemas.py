"""Schemas de reponse OpenAPI des routes d'encadrement et des centres de recherche (documentation uniquement)."""
from rest_framework import serializers

from core.openapi import doc_serializer, model_schema
from research.models import InvitationKind, ResearchCenter, ResearchCenterStatus

TAG_SUPERVISION = "Encadrement des mémoires"
TAG_CENTERS = "Centres de recherche"
TAG_INSTITUTIONS = "Comptes Institutions"
INVITED_ROLES = ["PROFESSOR", "RESEARCH_CENTER", "INSTITUTION"]
INVITED_ROLES += ["PARRAIN"]

SupervisorSearchItem = doc_serializer(
    "SupervisorSearchItem",
    {
        "id": serializers.UUIDField(),
        "full_name": serializers.CharField(),
        "title": serializers.CharField(allow_null=True),
        "organization": serializers.CharField(allow_null=True),
        "department": serializers.CharField(allow_null=True),
    },
    "Encadreur (professeur) proposé au candidat ; jamais son adresse e-mail.",
)

ResearchCenterSearchItem = doc_serializer(
    "ResearchCenterSearchItem",
    {
        "id": serializers.UUIDField(),
        "name": serializers.CharField(),
        "acronym": serializers.CharField(allow_null=True),
        "university_name": serializers.CharField(allow_null=True),
        "city": serializers.CharField(allow_null=True),
        "status": serializers.ChoiceField(choices=ResearchCenterStatus.values),
    },
    "Centre de recherche vérifié proposé au candidat.",
)

ResearchCenterUniversity = doc_serializer("ResearchCenterUniversity", {"id": serializers.UUIDField(), "name": serializers.CharField()})
ResearchCenterMemberItem = doc_serializer(
    "ResearchCenterMemberItem",
    {
        "id": serializers.UUIDField(),
        "user_id": serializers.UUIDField(),
        "full_name": serializers.CharField(),
        "role_label": serializers.CharField(),
        "email": serializers.EmailField(required=False, help_text="Vue administrateur uniquement."),
    },
)

ResearchCenterDetail = model_schema(
    ResearchCenter,
    "ResearchCenterDetail",
    exclude=("normalized_name", "created_by", "verified_by"),
    extra={
        "university": ResearchCenterUniversity(allow_null=True),
        "members": ResearchCenterMemberItem(many=True),
    },
    doc="Centre de recherche et ses membres habilités à répondre aux demandes.",
)

AdminCenterCount = doc_serializer("AdminCenterCount", {"members": serializers.IntegerField(), "endorsements": serializers.IntegerField()})
AdminCenterInvitation = doc_serializer(
    "AdminCenterInvitation",
    {
        "id": serializers.UUIDField(),
        "email": serializers.EmailField(),
        "invited_name": serializers.CharField(),
        "expires_at": serializers.DateTimeField(),
    },
)
AdminResearchCenter = model_schema(
    ResearchCenter,
    "AdminResearchCenter",
    exclude=("normalized_name", "created_by", "verified_by"),
    extra={
        "university": ResearchCenterUniversity(allow_null=True),
        "members": ResearchCenterMemberItem(many=True),
        "_count": AdminCenterCount(),
        "pending_invitations": AdminCenterInvitation(many=True),
    },
    doc="Centre de recherche (vue administrateur) : membres, demandes reçues, invitations en attente.",
)

PublicInvitation = doc_serializer(
    "PublicInvitation",
    {
        "kind": serializers.ChoiceField(choices=InvitationKind.values),
        "role": serializers.ChoiceField(choices=INVITED_ROLES, help_text="Rôle du compte créé avec ce lien."),
        "invited_name": serializers.CharField(),
        "email_hint": serializers.CharField(help_text="Adresse invitée, masquée (ex. « j***@unikin.ac.cd »)."),
        "center_name": serializers.CharField(allow_null=True),
        "center_acronym": serializers.CharField(allow_null=True),
        "organization_name": serializers.CharField(allow_null=True, help_text="Invitation d'une institution : nom de l'institution."),
        "inviter_name": serializers.CharField(),
        "problem_title": serializers.CharField(allow_null=True),
        "guichet_name": serializers.CharField(allow_null=True),
        "expires_at": serializers.DateTimeField(),
    },
    "Invitation valide, telle que la montre la page d'inscription.",
)

InvitationAccepted = doc_serializer(
    "InvitationAccepted",
    {
        "kind": serializers.ChoiceField(choices=InvitationKind.values),
        "role": serializers.ChoiceField(choices=INVITED_ROLES),
    },
)

InstitutionInvitationAccount = doc_serializer(
    "InstitutionInvitationAccount", {"id": serializers.UUIDField(), "full_name": serializers.CharField(), "email": serializers.EmailField()}
)
InstitutionInvitation = doc_serializer(
    "InstitutionInvitation",
    {
        "id": serializers.UUIDField(),
        "email": serializers.EmailField(),
        "invited_name": serializers.CharField(help_text="Nom de la personne de contact."),
        "contact_title": serializers.CharField(allow_null=True, help_text="Fonction de la personne de contact."),
        "organization_name": serializers.CharField(allow_null=True, help_text="Nom de l'institution."),
        "expires_at": serializers.DateTimeField(),
        "accepted_at": serializers.DateTimeField(allow_null=True),
        "revoked_at": serializers.DateTimeField(allow_null=True),
        "created_at": serializers.DateTimeField(),
        "status": serializers.ChoiceField(choices=["PENDING", "ACCEPTED", "EXPIRED", "REVOKED"]),
        "invited_by_name": serializers.CharField(),
        "accepted_by": InstitutionInvitationAccount(allow_null=True),
        "has_account": serializers.BooleanField(help_text="Un compte existe déjà à cette adresse."),
        "institution_type": serializers.ChoiceField(choices=["AUTORITE", "ACHETEUR_PUBLIC"], allow_null=True),
    },
    "Invitation d'une institution (vue administrateur).",
)
InstitutionAccount = doc_serializer(
    "InstitutionAccount",
    {
        "id": serializers.UUIDField(),
        "email": serializers.EmailField(),
        "full_name": serializers.CharField(),
        "status": serializers.CharField(),
        "created_at": serializers.DateTimeField(),
        "last_login_at": serializers.DateTimeField(allow_null=True),
        "organization_name": serializers.CharField(allow_null=True),
        "institution_type": serializers.ChoiceField(choices=["AUTORITE", "ACHETEUR_PUBLIC"], allow_null=True),
        "institution_type_validated_at": serializers.DateTimeField(allow_null=True),
    },
    "Compte « Institutions » et nom de son institution.",
)
