"""Routes /api/v1/kyu/* (contrat : docs/kyu/contrat-api.md)."""

from django.urls import path

from kyu import api_applicant as a
from kyu import api_review as r

urlpatterns = [
    # Inscription et referentiels publics
    path("kyu/inscription", a.RegisterView.as_view()),
    path("kyu/inscription/renvoi-lien", a.ResendLinkView.as_view()),
    path("kyu/verification-email", a.EmailCheckView.as_view()),
    path("kyu/referentiels/configuration", a.ConfigurationView.as_view()),
    path("kyu/referentiels/nationalites", a.NationalitiesView.as_view()),
    path("kyu/referentiels/divisions", a.DivisionsView.as_view()),
    # Demandeur
    path("kyu/demandeur/dossier", a.DossierView.as_view()),
    path("kyu/demandeur/statut", a.StatusView.as_view()),
    path("kyu/demandeur/politique-donnees", a.DataPolicyView.as_view()),
    path("kyu/demandeur/telephone/code", a.PhoneCodeView.as_view()),
    path("kyu/demandeur/telephone/verification", a.PhoneVerifyView.as_view()),
    path("kyu/demandeur/identite", a.IdentityView.as_view()),
    path("kyu/demandeur/parcours", a.AcademicView.as_view()),
    path("kyu/demandeur/universites", a.UniversitySearchView.as_view()),
    path("kyu/demandeur/video/defi", a.ChallengeView.as_view()),
    path("kyu/demandeur/televersements", a.UploadInitView.as_view()),
    path("kyu/demandeur/televersements/<uuid:upload_id>", a.UploadStatusView.as_view()),
    path("kyu/demandeur/televersements/<uuid:upload_id>/morceaux/<int:index>", a.UploadChunkView.as_view()),
    path("kyu/demandeur/televersements/<uuid:upload_id>/finalisation", a.UploadCompleteView.as_view()),
    path("kyu/demandeur/pieces/<uuid:piece_id>", a.PieceDeleteView.as_view()),
    path("kyu/demandeur/pieces/<uuid:piece_id>/contenu", a.PieceContentView.as_view()),
    path("kyu/demandeur/soumission", a.SubmitView.as_view()),
    path("kyu/demandeur/nouveau-dossier", a.NewDossierView.as_view()),
    path("kyu/demandeur/recours", a.AppealView.as_view()),
    # Cle de securite
    path("kyu/webauthn/enregistrement/options", r.WebAuthnRegisterOptionsView.as_view()),
    path("kyu/webauthn/enregistrement", r.WebAuthnRegisterView.as_view()),
    path("kyu/webauthn/authentification/options", r.WebAuthnAuthOptionsView.as_view()),
    path("kyu/webauthn/authentification", r.WebAuthnAuthView.as_view()),
    path("kyu/webauthn/cles", r.WebAuthnKeysView.as_view()),
    # Revue
    path("kyu/revue/file", r.QueueView.as_view()),
    path("kyu/revue/prendre", r.TakeNextView.as_view()),
    path("kyu/revue/dossiers/<uuid:id>", r.ReviewDossierView.as_view()),
    path("kyu/revue/dossiers/<uuid:id>/verrou", r.LockView.as_view()),
    path("kyu/revue/dossiers/<uuid:id>/conflit", r.ConflictView.as_view()),
    path("kyu/revue/dossiers/<uuid:id>/grille/<str:point>", r.GridView.as_view()),
    path("kyu/revue/dossiers/<uuid:id>/alertes/<uuid:alert_id>/examen", r.AlertReviewView.as_view()),
    path("kyu/revue/dossiers/<uuid:id>/decision", r.DecisionView.as_view()),
    path("kyu/revue/dossiers/<uuid:id>/universite", r.UniversityDecisionView.as_view()),
    path("kyu/revue/dossiers/<uuid:id>/pieces/<uuid:piece_id>/contenu", r.PieceRenderView.as_view()),
    # Supervision
    path("kyu/supervision/file", r.SupervisionQueueView.as_view()),
    path("kyu/supervision/dossiers/<uuid:id>/contre-validation", r.CounterValidationView.as_view()),
    path("kyu/supervision/dossiers/<uuid:id>/reaffectation", r.ReassignView.as_view()),
    path("kyu/supervision/dossiers/<uuid:id>/revocation", r.RevokeView.as_view()),
    path("kyu/supervision/dossiers/<uuid:id>/recours", r.AppealDecisionView.as_view()),
    path("kyu/supervision/exclusions", r.ExclusionListView.as_view()),
    path("kyu/supervision/exclusions/<uuid:entry_id>/retrait", r.ExclusionRemoveView.as_view()),
    path("kyu/supervision/agents", r.AgentsView.as_view()),
    path("kyu/supervision/agents/<uuid:assignment_id>/approbation", r.AgentApproveView.as_view()),
    path("kyu/tableau-de-bord", r.DashboardView.as_view()),
    # Administration
    path("kyu/admin/parametres", r.ParametersView.as_view()),
    path("kyu/admin/parametres/<str:key>", r.ParameterView.as_view()),
    path("kyu/admin/divisions", r.AdminDivisionsView.as_view()),
    path("kyu/admin/divisions/<uuid:division_id>", r.AdminDivisionView.as_view()),
    path("kyu/admin/agents", r.AdminAgentsView.as_view()),
    path("kyu/admin/agents/<uuid:user_id>/cles-securite", r.AdminAgentKeysView.as_view()),
    path("kyu/admin/universites", r.AdminUniversitiesView.as_view()),
]
