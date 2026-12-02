from django.urls import path

from gestion_documentaire import api

# `<path:reference>` : une référence peut contenir des barres obliques (GCL/CA/PV/2026/04). Les routes à suffixe
# précèdent la route de la fiche seule, qui accepterait sinon tout le reste du chemin.
urlpatterns = [
    path("documentaire/fiches/<path:reference>/v/<str:numero>/pdf", api.PdfView.as_view()),
    path("documentaire/fiches/<path:reference>/v/<str:numero>/lecture", api.LectureView.as_view()),
    path("documentaire/fiches/<path:reference>/v/<str:numero>/source", api.SourceView.as_view()),
    path("documentaire/fiches/<path:reference>/v/<str:numero>/accuse", api.AccuseView.as_view()),
    path("documentaire/fiches/<path:reference>/v/<str:numero>", api.FicheVersionView.as_view()),
    path("documentaire/fiches/<path:reference>/pdf", api.PdfVigueurView.as_view()),
    path("documentaire/fiches/<path:reference>", api.FicheView.as_view()),
    path("documentaire/espaces/<str:espace>", api.EspaceView.as_view()),
    path("documentaire/recherche", api.RechercheView.as_view()),
    path("documentaire/verifier/<path:reference>/<str:numero>/<str:code>", api.VerificationView.as_view()),
    path("documentaire/registre", api.RegistreView.as_view()),
    path("documentaire/registre/<uuid:id>", api.RegistreFicheView.as_view()),
    path("documentaire/registre/<uuid:id>/droits", api.DroitsView.as_view()),
    path("documentaire/registre/<uuid:id>/titulaires", api.TitulairesView.as_view()),
    path("documentaire/registre/<uuid:id>/versions", api.DeposerVersionView.as_view()),
    path("documentaire/registre/<uuid:id>/accuses", api.AccusesView.as_view()),
    path("documentaire/versions/<uuid:id>/statut", api.StatutView.as_view()),
    path("documentaire/comptes", api.ComptesView.as_view()),
    path("documentaire/journal", api.JournalView.as_view()),
    path("documentaire/referentiel", api.ReferentielView.as_view()),
]
