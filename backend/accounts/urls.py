from django.urls import path

from accounts import api

urlpatterns = [
    path("auth/register", api.RegisterView.as_view()),
    path("auth/login", api.LoginView.as_view()),
    path("auth/refresh", api.RefreshView.as_view()),
    path("auth/logout", api.LogoutView.as_view()),
    path("auth/me", api.MeView.as_view()),
    path("auth/profil-chercheur", api.ResearcherProfileView.as_view()),
    path("auth/verify-email", api.VerifyEmailView.as_view()),
    path("auth/password-reset/request", api.PasswordResetRequestView.as_view()),
    path("auth/password-reset/confirm", api.PasswordResetConfirmView.as_view()),
    path("auth/change-password", api.ChangePasswordView.as_view()),
    path("auth/mfa/setup", api.MfaSetupView.as_view()),
    path("auth/mfa/verify", api.MfaVerifyView.as_view()),
    # AUTH-11 : élévation JIT — demande, approbation, liste.
    path("auth/elevation/request", api.ElevationRequestView.as_view()),
    path("auth/elevation/approve", api.ElevationApproveView.as_view()),
    path("auth/elevation/pending", api.ElevationListView.as_view()),
]
