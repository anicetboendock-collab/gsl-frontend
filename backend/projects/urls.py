from django.urls import path

from projects import events_api

urlpatterns = [
    path("evenements", events_api.PublicEventListView.as_view()),
    path("evenements/<str:id>", events_api.PublicEventDetailView.as_view()),
    path("admin/evenements", events_api.AdminEventListView.as_view()),
    path("admin/evenements/<str:id>", events_api.AdminEventDetailView.as_view()),
]
