"""Routes /api/v1/messagerie (etudiant ou chercheur et professeur referent ; messages signales)."""

from django.urls import path

from messagerie import api

urlpatterns = [
    path("messagerie/conversations", api.ConversationListView.as_view()),
    path("messagerie/non-lus", api.UnreadView.as_view()),
    path("messagerie/conversations/<uuid:id>", api.ThreadView.as_view()),
    path("messagerie/conversations/<uuid:id>/messages", api.MessageCreateView.as_view()),
    path("messagerie/conversations/<uuid:id>/lu", api.ReadView.as_view()),
    path("messagerie/messages/<uuid:id>/piece-jointe", api.AttachmentView.as_view()),
    path("messagerie/messages/<uuid:id>/signalement", api.ReportCreateView.as_view()),
    path("messagerie/signalements", api.ReportListView.as_view()),
    path("messagerie/signalements/<uuid:id>", api.ReportDetailView.as_view()),
    path("messagerie/signalements/<uuid:id>/examen", api.ReportReviewView.as_view()),
]
