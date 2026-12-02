from django.urls import path

from sujets import (
    api,
    api_capacite,  # Lot 2b
    api_routing,  # Lot 2a
)

# Lot 0 : lecture et administration du routage. Les Lots 1 a 3 ajoutent leurs routes ici (une ligne par route).
urlpatterns = [
    path("sujets", api.SujetListView.as_view()),
    path("sujets/referentiels", api.ReferentielsView.as_view()),
    path("sujets/<str:code>", api.SujetDetailView.as_view()),
    path("admin/sujets/rattachements", api.FiliereGuichetListView.as_view()),
    path("admin/sujets/rattachements/<str:filiere>", api.FiliereGuichetView.as_view()),
    path("admin/sujets/regles-institutionnelles", api.RegleListView.as_view()),
    path("admin/sujets/responsables", api.ResponsableListView.as_view()),
    path("admin/sujets/responsables/<str:guichetCode>", api.ResponsableView.as_view()),
    path("admin/sujets/<str:code>", api.AdminSujetView.as_view()),
    path("admin/sujets/<str:code>/historique", api.SujetHistoryView.as_view()),
    # Lot 2b : cote MPME et start-up, liste d'attente, mise en relation (routes litterales avant `pme/sujets/<code>`).
    path("pme/sujets", api_capacite.MpmeSujetListView.as_view()),
    path("pme/sujets/profil", api_capacite.MpmeProfilView.as_view()),
    path("pme/sujets/mes-sujets", api_capacite.MesSujetsView.as_view()),
    path("pme/sujets/invitations", api_capacite.InvitationsEnvoyeesView.as_view()),
    path("pme/sujets/invitations/<str:id>/annulation", api_capacite.InvitationAnnulationView.as_view()),
    path("pme/sujets/candidatures/<str:id>", api_capacite.CandidatureDetailView.as_view()),
    path("pme/sujets/<str:code>", api_capacite.MpmeSujetDetailView.as_view()),
    path("pme/sujets/<str:code>/capacite", api_capacite.CapaciteView.as_view()),
    path("pme/sujets/<str:code>/chercheurs", api_capacite.ChercheursView.as_view()),
    path("pme/sujets/<str:code>/invitations", api_capacite.InviterView.as_view()),
    path("pme/sujets/<str:code>/candidature", api_capacite.CandidatureView.as_view()),
    path("binomes/invitations", api_capacite.InvitationsRecuesView.as_view()),
    path("binomes/invitations/<str:id>/reponse", api_capacite.InvitationReponseView.as_view()),
    path("sujets/<str:code>/suivi", api_capacite.SuiviView.as_view()),
    path("sujets/<str:code>/capacites", api_capacite.CapacitesCompteView.as_view()),
    path("admin/sujets/<str:code>/capacites", api_capacite.CapacitesStaffView.as_view()),
    # Lot 2a : routage vers les tableaux de bord, candidature etudiant sur sujet, propositions d'appui, partenaires.
    path("sujets-routage/admin/portefeuilles", api_routing.PortefeuillesView.as_view()),
    path("sujets-routage/<str:espace>", api_routing.RoutageListView.as_view()),
    path("sujets-routage/<str:code>/candidature", api_routing.CandidatureSujetView.as_view()),
    path("sujets-routage/<str:code>/appui/<str:nature>", api_routing.AppuiView.as_view()),
    path("admin/sujets-partenaires", api_routing.PartenaireListView.as_view()),
    path("admin/sujets-partenaires/<str:id>", api_routing.PartenaireView.as_view()),
]

# --- Lot 1 : catalogue et circuit de validation (sujets/api_validation.py) ; chemins a deux segments au moins, pour ne
# jamais etre captures par `sujets/<code>` ou `admin/sujets/<code>`. ---
from sujets import api_validation as v1  # noqa: E402

urlpatterns += [
    path("sujets/<str:code>/indicateurs", v1.IndicateursView.as_view()),
    path("sujets/<str:code>/validation/ouverture", v1.OuvertureView.as_view()),
    path("sujets/<str:code>/validation/brouillon", v1.BrouillonView.as_view()),
    path("sujets/<str:code>/validation", v1.ValidationSubmitView.as_view()),
    path("sujets/<str:code>/validation-institutionnelle", v1.InstitutionSubmitView.as_view()),
    path("sujets/espace/a-valider", v1.AValiderView.as_view()),
    path("sujets/espace/institution", v1.InstitutionListView.as_view()),
    path("sujets/espace/validation-groupee", v1.GroupeeView.as_view()),
    path("sujets/espace/mes-validations", v1.MesValidationsView.as_view()),
    path("sujets/espace/validations/<uuid:id>", v1.MaValidationView.as_view()),
    path("sujets/espace/validations/<uuid:id>/complement", v1.ComplementView.as_view()),
    path("sujets/espace/validations/<uuid:id>/lettre/code", v1.LettreCodeView.as_view()),
    path("sujets/espace/validations/<uuid:id>/lettre", v1.LettreView.as_view()),
    path("sujets/espace/validations/<uuid:id>/lettre/pdf", v1.LettrePdfView.as_view()),
    path("sujets/espace/confirmations/<uuid:id>/ouverture", v1.ConfirmationOuvertureView.as_view()),
    path("sujets/espace/confirmations/<uuid:id>", v1.ConfirmationView.as_view()),
    path("sujets/espace/proches", v1.ProchesView.as_view()),
    path("sujets/espace/secteur", v1.SecteurView.as_view()),
    path("sujets/espace/questionnaire", v1.QuestionnaireView.as_view()),
    path("sujets/espace/propositions", v1.PropositionListView.as_view()),
    path("sujets/espace/propositions/<str:code>", v1.PropositionView.as_view()),
    path("sujets/espace/propositions/<str:code>/ajustements", v1.PropositionAjustementsView.as_view()),
    path("admin/sujets", v1.AdminListView.as_view()),
    path("admin/sujets/verification/validations", v1.VerificationListView.as_view()),
    path("admin/sujets/verification/validations/<uuid:id>", v1.VerificationView.as_view()),
    path("admin/sujets/verification/propositions", v1.PropositionsAdminView.as_view()),
    path("admin/sujets/verification/propositions/<str:code>/ajustements", v1.PropositionAjusterView.as_view()),
    path("admin/sujets/verification/propositions/<str:code>/decision", v1.PropositionDecisionView.as_view()),
    path("admin/sujets/verification/verrous", v1.VerrousAdminView.as_view()),
    path("admin/sujets/verification/verrous/<uuid:problemId>/rapprocher", v1.RapprocherView.as_view()),
    path("admin/sujets/verification/verrous/<uuid:problemId>/transformer", v1.TransformerView.as_view()),
    path("admin/sujets/<str:code>/fiche", v1.AdminFicheView.as_view()),
    path("admin/sujets/<str:code>/publication", v1.PublicationView.as_view()),
    path("admin/sujets/<str:code>/versions", v1.NouvelleVersionView.as_view()),
    path("admin/sujets/<str:code>/relance", v1.RelanceView.as_view()),
]

# --- Lot 3b : tableau de suivi, export au format du fichier 7, indicateurs, campagnes d'invitation (sujets/api_suivi.py) ;
# prefixes distincts (`admin/sujets-suivi`, `admin/sujets-campagnes`, `sujets-campagnes`, `sujets-indicateurs`). ---
from sujets import api_suivi as s3b  # noqa: E402

urlpatterns += [
    path("admin/sujets-suivi", s3b.SuiviListView.as_view()),
    path("admin/sujets-suivi/synthese", s3b.SuiviSyntheseView.as_view()),
    path("admin/sujets-suivi/indicateurs", s3b.SuiviIndicateursView.as_view()),
    path("admin/sujets-suivi/export/xlsx", s3b.SuiviExportXlsxView.as_view()),
    path("admin/sujets-suivi/export/csv", s3b.SuiviExportCsvView.as_view()),
    path("admin/sujets-suivi/appuis", s3b.AppuiListView.as_view()),
    path("admin/sujets-suivi/<str:code>/observations", s3b.ObservationView.as_view()),
    path("admin/sujets-campagnes", s3b.CampagneListView.as_view()),
    path("admin/sujets-campagnes/modele-csv", s3b.CampagneModeleView.as_view()),
    path("admin/sujets-campagnes/<uuid:id>", s3b.CampagneDetailView.as_view()),
    path("admin/sujets-campagnes/<uuid:id>/destinataires", s3b.CampagneDestinatairesView.as_view()),
    path("admin/sujets-campagnes/<uuid:id>/lancement", s3b.CampagneLancementView.as_view()),
    path("admin/sujets-campagnes/<uuid:id>/annulation", s3b.CampagneAnnulationView.as_view()),
    path("sujets-indicateurs", s3b.IndicateursAgregesView.as_view()),
    path("sujets-campagnes/jeton/<str:token>", s3b.JetonView.as_view()),
    path("sujets-campagnes/jeton/<str:token>/utilisation", s3b.JetonUtilisationView.as_view()),
    path("sujets-campagnes/desinscription/<str:token>", s3b.DesinscriptionView.as_view()),
]

# --- Lot 3a : comite technique et engagement de l'apport (sujets/api_comite.py) ; prefixes distincts
# (`comite-technique/`, `admin/sujets-apport`). ---
from sujets import api_comite as c3a  # noqa: E402

urlpatterns += [
    path("comite-technique/file", c3a.ComiteFileView.as_view()),
    path("comite-technique/plafond", c3a.ComitePlafondView.as_view()),
    path("comite-technique/decisions", c3a.ComiteDecisionsView.as_view()),
    path("comite-technique/decisions/<uuid:id>/pv", c3a.ComitePvView.as_view()),
    path("comite-technique/sujets/<str:code>", c3a.ComiteSujetView.as_view()),
    path("comite-technique/sujets/<str:code>/preuves", c3a.ComitePreuveView.as_view()),
    path("comite-technique/sujets/<str:code>/decision", c3a.ComiteDecisionView.as_view()),
    path("comite-technique/preuves/<uuid:id>/fichier", c3a.ComitePreuveFichierView.as_view()),
    path("admin/sujets-apport", c3a.ApportTableauView.as_view()),
    path("admin/sujets-apport/exercices", c3a.ExerciceListView.as_view()),
    path("admin/sujets-apport/exercices/<uuid:id>", c3a.ExerciceView.as_view()),
    path("admin/sujets-apport/exercices/<uuid:id>/cloture", c3a.ExerciceClotureView.as_view()),
    path("admin/sujets-apport/engagements", c3a.EngagementListView.as_view()),
    path("admin/sujets-apport/engagements/<uuid:id>/confirmation", c3a.EngagementConfirmationView.as_view()),
    path("admin/sujets-apport/engagements/<uuid:id>/cofinancement", c3a.EngagementCofinancementView.as_view()),
    path("admin/sujets-apport/engagements/<uuid:id>/annulation", c3a.EngagementAnnulationView.as_view()),
    path("admin/sujets-apport/file/ouverture", c3a.FileOuvertureView.as_view()),
    path("admin/sujets-apport/sujets/<str:code>/proposition", c3a.PropositionView.as_view()),
]
