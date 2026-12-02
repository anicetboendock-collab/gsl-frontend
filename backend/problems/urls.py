from django.urls import path

from problems import api

# `<str:id>` : un id mal forme doit produire le 404 « Problematique introuvable. »
# de l'ancienne API, pas un 404 de routage.
urlpatterns = [
    path("problematiques", api.ProblemListView.as_view()),
    path("problematiques/<str:id>", api.ProblemDetailView.as_view()),
    path("problematiques/<str:id>/review", api.ProblemReviewView.as_view()),
    # Verrou anonyme : acces a l'identite de l'entreprise sous engagement de confidentialite.
    path("problematiques/<str:id>/acces-identite", api.ProblemIdentityStatusView.as_view()),
    path("problematiques/<str:id>/acces-identite/engagement", api.ProblemIdentityUndertakingView.as_view()),
    path("problematiques/<str:id>/acces-identite/consulter", api.ProblemIdentityRevealView.as_view()),
    path("problematiques/<str:id>/acces-identite/journal", api.ProblemIdentityLogView.as_view()),
]
