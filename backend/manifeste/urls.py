from django.urls import path

from manifeste import api

urlpatterns = [
    path("manifeste/signatures", api.SignatureSubmitView.as_view()),
    path("manifeste/signatures/confirmer", api.SignatureConfirmView.as_view()),
    path("manifeste/signataires", api.SignatoriesView.as_view()),
    path("admin/manifeste/signatures", api.AdminSignatureListView.as_view()),
    path("admin/manifeste/signatures/<str:id>/valider", api.AdminSignatureValidateView.as_view()),
    path("admin/manifeste/signatures/<str:id>/rejeter", api.AdminSignatureRejectView.as_view()),
]
