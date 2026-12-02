from django.urls import path

from parrains import api

urlpatterns = [
    path("parrain/tableau-de-bord", api.DashboardView.as_view()),
    path("parrain/acte-acceptation", api.AcceptanceView.as_view()),
    path("parrain/college", api.CollegeView.as_view()),
    path("parrain/college/documents/<uuid:id>/fichier", api.CollegeFileView.as_view()),
    path("parrain/engagement", api.EngagementView.as_view()),
    path("parrain/declarations", api.DeclarationsView.as_view()),
    path("parrain/frais", api.ExpensesView.as_view()),
    path("admin/parrains", api.AdminListView.as_view()),
    path("admin/parrains/college", api.AdminCollegeView.as_view()),
    path("admin/parrains/college/reunions", api.AdminMeetingView.as_view()),
    path("admin/parrains/college/documents", api.AdminCollegeDocumentView.as_view()),
    path("admin/parrains/college/documents/<uuid:id>/fichier", api.AdminCollegeFileView.as_view()),
    path("admin/parrains/frais", api.AdminExpensesView.as_view()),
    path("admin/parrains/frais/<uuid:id>/decision", api.AdminExpenseDecisionView.as_view()),
    path("admin/parrains/<uuid:id>", api.AdminDetailView.as_view()),
    path("admin/parrains/<uuid:id>/statut", api.AdminStatusView.as_view()),
]
