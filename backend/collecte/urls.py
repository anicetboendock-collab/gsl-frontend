from django.urls import path

from collecte import api

urlpatterns = [
    path("collecte/campagnes", api.CampaignListView.as_view()),
    path("collecte/campagnes/<str:id>", api.CampaignDetailView.as_view()),
    path("collecte/campagnes/<str:id>/statut", api.CampaignStatusView.as_view()),
    path("collecte/campagnes/<str:id>/enqueteurs", api.CampaignSurveyorView.as_view()),
    path("collecte/campagnes/<str:id>/iac", api.CampaignIacView.as_view()),
    path("collecte/photos", api.PhotoUploadView.as_view()),
    path("collecte/synchronisation", api.SyncView.as_view()),
]
