"""Schemas OpenAPI des routes /matching (documentation uniquement)."""

from rest_framework import serializers

from core.openapi import doc_serializer

TAG = "Matching"
S = serializers

Domain = doc_serializer(
    "MatchingDomain",
    {
        "code": S.CharField(),
        "label": S.CharField(),
        "related": S.ListField(child=S.CharField(), help_text="Domaines proches (comptent à moitié)."),
        "guichets": S.ListField(child=S.CharField(), help_text="Sigles des guichets sectoriels qui couvrent ce domaine."),
    },
)
Reason = doc_serializer(
    "MatchingReason",
    {
        "code": S.CharField(help_text="DOMAIN, UNIVERSITY, FILIERE, LEVEL, AVAILABILITY, PROBLEM_GUICHET, REFERENT, GUICHET..."),
        "label": S.CharField(help_text="Raison lisible, affichée telle quelle."),
        "points": S.IntegerField(help_text="Points apportés au score (0 : information)."),
    },
)
DomainSet = doc_serializer(
    "MatchingDomainSet",
    {
        "principal": S.CharField(allow_null=True),
        "principal_label": S.CharField(),
        "others": S.ListField(child=S.CharField()),
        "others_labels": S.ListField(child=S.CharField()),
        "source": S.CharField(help_text="« fiche » (déclaré), « profil » (déduit) ou vide."),
    },
)
CandidateProfile = doc_serializer(
    "MatchingCandidateProfile",
    {
        "domains": DomainSet(),
        "university": S.CharField(),
        "filiere": S.CharField(),
        "level": S.CharField(),
        "missing": S.ListField(child=S.CharField(), help_text="Informations à compléter pour de meilleures suggestions."),
        "fiche_href": S.CharField(),
    },
)
_PROFESSOR_FIELDS = {
    "id": S.UUIDField(),
    "full_name": S.CharField(),
    "title": S.CharField(),
    "organization": S.CharField(),
    "domains": S.ListField(child=S.CharField()),
    "capacity": S.IntegerField(),
    "capacity_declared": S.BooleanField(),
    "current_load": S.IntegerField(),
    "reasons": Reason(many=True),
}
ProfessorSuggestion = doc_serializer("MatchingProfessor", {**_PROFESSOR_FIELDS, "score": S.IntegerField()})
Referent = doc_serializer("MatchingReferent", dict(_PROFESSOR_FIELDS))
GuichetRef = doc_serializer("MatchingGuichetRef", {"id": S.UUIDField(), "code": S.CharField(), "name": S.CharField()})
Company = doc_serializer("MatchingCompany", {"name": S.CharField()})
ProblemSuggestion = doc_serializer(
    "MatchingProblem",
    {
        "id": S.UUIDField(),
        "title": S.CharField(),
        "is_anonymous": S.BooleanField(),
        "company": Company(),
        "guichet": GuichetRef(),
        "deadline": S.DateTimeField(allow_null=True),
        "required_skills": S.ListField(child=S.CharField()),
        "score": S.IntegerField(),
        "reasons": Reason(many=True),
    },
)
GuichetSuggestion = doc_serializer(
    "MatchingGuichet",
    {
        "id": S.UUIDField(),
        "code": S.CharField(),
        "name": S.CharField(),
        "slug": S.CharField(),
        "call_status": S.CharField(),
        "domains": S.ListField(child=S.CharField()),
        "score": S.IntegerField(),
        "reasons": Reason(many=True),
    },
)
CandidateRecommendations = doc_serializer(
    "MatchingCandidateRecommendations",
    {
        "profile": CandidateProfile(),
        "referents": Referent(many=True),
        "professors": ProfessorSuggestion(many=True),
        "problems": ProblemSuggestion(many=True),
        "guichets": GuichetSuggestion(many=True),
        "method": S.CharField(),
    },
)
StudentSuggestion = doc_serializer(
    "MatchingStudent",
    {
        "id": S.UUIDField(),
        "full_name": S.CharField(),
        "profile_type": S.ChoiceField(choices=["STUDENT", "RESEARCHER"]),
        "university": S.CharField(),
        "filiere": S.CharField(),
        "level": S.CharField(),
        "domains": S.ListField(child=S.CharField()),
        "target": S.CharField(help_text="Problématique ou guichet visé par son brouillon de candidature."),
        "interest_sent": S.BooleanField(),
        "score": S.IntegerField(),
        "reasons": Reason(many=True),
    },
)
ProfessorProfile = doc_serializer(
    "MatchingProfessorProfile",
    {
        "domains": DomainSet(),
        "capacity": S.IntegerField(),
        "capacity_declared": S.BooleanField(),
        "current_load": S.IntegerField(),
        "missing": S.ListField(child=S.CharField()),
        "fiche_href": S.CharField(),
    },
)
ProfessorSuggestions = doc_serializer(
    "MatchingProfessorSuggestions",
    {
        "profile": ProfessorProfile(),
        "students": StudentSuggestion(many=True),
        "problems": ProblemSuggestion(many=True),
        "method": S.CharField(),
    },
)
Interest = doc_serializer("MatchingInterest", {"candidate_id": S.UUIDField(), "interest_sent": S.BooleanField()})
