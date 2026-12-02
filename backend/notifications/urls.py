from django.urls import path

from notifications import api

urlpatterns = [
    path("notifications", api.NotificationListView.as_view()),
    # read-all AVANT <str:id>/read pour eviter le conflit de routage Django.
    path("notifications/read-all", api.NotificationReadAllView.as_view()),
    path("notifications/<str:id>/read", api.NotificationReadView.as_view()),
]
