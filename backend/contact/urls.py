"""Routes /api/v1 du module contact (formulaires publics et administration)."""

from django.urls import path

from contact import api, sollicitations_api, soutiens_api
from contact.catalog import FORM_SLUGS

# Chemins statiques avant les chemins a identifiant (`export`, `attributaires`, `evenements`).
urlpatterns = [
    path("contact/messages", api.ContactMessageView.as_view()),
    path("formulaires/newsletter", api.NewsletterSubscribeView.as_view()),
    path("formulaires/newsletter/confirmer", api.NewsletterConfirmView.as_view()),
    path("formulaires/newsletter/desinscrire", api.NewsletterUnsubscribeView.as_view()),
    path("formulaires/pack-maturite/telechargement", api.PackDownloadView.as_view()),
    path("formulaires/pack-maturite/disponibilite", api.PackAvailabilityView.as_view()),
    # Fiches Contributeur santé (FE-GCL-CONTRIBUTEUR-SANTE-2026) et Partenaire/Sponsor (FE-GCL-PARTENAIRE-2026).
    path("formulaires/contribution-sante", soutiens_api.ContributionSubmitView.as_view()),
    path("formulaires/contribution-sante/parametres", soutiens_api.ContributionSettingsView.as_view()),
    path("formulaires/contribution-sante/contributeurs", soutiens_api.PublicContributorsView.as_view()),
    path("formulaires/contribution-sante/attestation", soutiens_api.AttestationDownloadView.as_view()),
    path("formulaires/partenaire-sponsor", soutiens_api.PartnerSubmitView.as_view()),
    path("formulaires/pieces", soutiens_api.PiecesView.as_view()),
    # Note GCL-SITE-2026-11-TRA : « Signaler une sollicitation suspecte » (page Transparence et équité).
    path("formulaires/sollicitation-suspecte", sollicitations_api.SolicitationSubmitView.as_view()),
    path("formulaires/evenements/<str:id>", api.InvitationEventView.as_view()),
    path("formulaires/evenements/<str:id>/invitation", api.InvitationRequestView.as_view()),
    *[path(f"formulaires/{slug}", api.FORM_VIEWS[kind].as_view()) for kind, slug in FORM_SLUGS.items()],
    path("admin/messages", api.AdminMessageListView.as_view()),
    path("admin/messages/attributaires", api.AdminMessageAssignablesView.as_view()),
    path("admin/messages/<str:id>", api.AdminMessageDetailView.as_view()),
    path("admin/formulaires", api.AdminSubmissionListView.as_view()),
    path("admin/formulaires/export", api.AdminSubmissionExportView.as_view()),
    path("admin/formulaires/<str:id>", api.AdminSubmissionDetailView.as_view()),
    path("admin/pack-maturite", api.AdminPackView.as_view()),
    path("admin/sollicitations", sollicitations_api.AdminSolicitationListView.as_view()),
    path("admin/sollicitations/<str:id>", sollicitations_api.AdminSolicitationDetailView.as_view()),
    path("admin/sollicitations/<str:id>/piece-jointe", sollicitations_api.AdminSolicitationAttachmentView.as_view()),
    path("admin/abonnements", api.AdminSubscriptionListView.as_view()),
    path("admin/abonnements/export", api.AdminSubscriptionExportView.as_view()),
    path("admin/invitations", api.AdminInvitationListView.as_view()),
    path("admin/invitations/evenements", api.AdminInvitationEventsView.as_view()),
    path("admin/invitations/<str:id>/decision", api.AdminInvitationDecisionView.as_view()),
    path("admin/routage", api.AdminRoutingView.as_view()),
    path("admin/contributeurs-sante", soutiens_api.AdminContributionListView.as_view()),
    path("admin/contributeurs-sante/export", soutiens_api.AdminContributionExportView.as_view()),
    path("admin/contributeurs-sante/parametres", soutiens_api.AdminContributionSettingsView.as_view()),
    path("admin/contributeurs-sante/<str:id>", soutiens_api.AdminContributionDetailView.as_view()),
    path("admin/contributeurs-sante/<str:id>/decision", soutiens_api.AdminContributionDecisionView.as_view()),
    path("admin/contributeurs-sante/<str:id>/attestation", soutiens_api.AdminContributionAttestationView.as_view()),
    path("admin/contributeurs-sante/<str:id>/demande-pieces", soutiens_api.AdminContributionPiecesRequestView.as_view()),
    path("admin/contributeurs-sante/<str:id>/pieces", soutiens_api.AdminContributionPiecesUploadView.as_view()),
    path("admin/partenaires-sponsors", soutiens_api.AdminPartnerListView.as_view()),
    path("admin/partenaires-sponsors/export", soutiens_api.AdminPartnerExportView.as_view()),
    path("admin/partenaires-sponsors/<str:id>", soutiens_api.AdminPartnerDetailView.as_view()),
    path("admin/partenaires-sponsors/<str:id>/coordonnees-versement", soutiens_api.AdminPartnerPaymentView.as_view()),
    path("admin/partenaires-sponsors/<str:id>/decision", soutiens_api.AdminPartnerDecisionView.as_view()),
    path("admin/partenaires-sponsors/<str:id>/demande-pieces", soutiens_api.AdminPartnerPiecesRequestView.as_view()),
    path("admin/partenaires-sponsors/<str:id>/pieces", soutiens_api.AdminPartnerPiecesUploadView.as_view()),
]
