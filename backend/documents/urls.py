from django.urls import path

from documents import api, programme_api, reference_api

# `documents/download` doit preceder `documents/<str:id>`. `<str:id>` et non
# `<uuid:id>` : un identifiant mal forme repond 404 « Document introuvable. ».
urlpatterns = [
    path("documents", api.DocumentUploadView.as_view()),
    path("documents/download", api.DocumentDownloadView.as_view()),
    path("documents/<str:id>", api.DocumentDetailView.as_view()),
    path("documents/<str:id>/download-link", api.DocumentDownloadLinkView.as_view()),
]

# Espace « Mes documents » (Partie C du dossier des contenus) : bibliotheque, modeles D1 et D2,
# documents officiels et verification publique.
urlpatterns += [
    path("bibliotheque/<str:id>/fichier", programme_api.LibraryFileView.as_view()),
    path("bibliotheque/code/<str:code>/fichier", programme_api.LibraryCodeFileView.as_view()),
    path("modeles/<str:code>", programme_api.TemplateFileView.as_view()),
    path("documents-officiels/<str:id>/pdf", programme_api.OfficialPdfView.as_view()),
    path("documents-officiels/<str:id>/piece-jointe", programme_api.OfficialAttachmentView.as_view()),
    path("verification/<str:code>", programme_api.VerificationView.as_view()),
    path("admin/bibliotheque", programme_api.AdminLibraryView.as_view()),
    path("admin/bibliotheque/<str:id>", programme_api.AdminLibraryDetailView.as_view()),
    path("admin/documents-officiels", programme_api.AdminOfficialListView.as_view()),
    path("admin/documents-officiels/types", programme_api.AdminOfficialKindsView.as_view()),
    path("admin/documents-officiels/<str:id>/revocation", programme_api.AdminOfficialRevokeView.as_view()),
]

# Integration du 6 novembre 2026 : documents de reference verifiables par numero, rubriques reservees
# (Documents du Programme des bailleurs, Economiste en chef du projet).
urlpatterns += [
    path("verification/reference/<str:ref>", reference_api.ReferenceVerificationView.as_view()),
    path("admin/documents-references", reference_api.AdminReferenceListView.as_view()),
    path("documents-du-programme", reference_api.ProgrammeDocumentsView.as_view()),
    path("documents-du-programme/budget", reference_api.ProgrammeBudgetView.as_view()),
    path("economiste/documents", reference_api.EconomistDocumentsView.as_view()),
    path("guichet-brevets/lettres", reference_api.GuichetBrevetsLettersView.as_view()),
]
