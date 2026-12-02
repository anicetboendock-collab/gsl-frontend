from django.urls import path

from applications import api

# `<str:id>` et non `<uuid:id>` : un identifiant mal forme doit repondre 404
# « Candidature introuvable. » dans l'enveloppe JSON, comme l'ancienne API.
urlpatterns = [
    path("candidatures", api.ApplicationListView.as_view()),
    path("candidatures/<str:id>", api.ApplicationDetailView.as_view()),
    path("candidatures/<str:id>/submit", api.ApplicationSubmitView.as_view()),
    path("candidatures/<str:id>/review", api.ApplicationReviewView.as_view()),
    path("encadrements", api.EndorsementRequestListView.as_view()),
    path("encadrements/<str:id>", api.EndorsementRequestDetailView.as_view()),
    path("encadrements/<str:id>/decision", api.EndorsementDecisionView.as_view()),
]
