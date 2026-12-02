"""Routes /api/v1 : chaque application expose ses routes via son propre `urls.py`."""
from django.urls import include, path

urlpatterns = [
    path("", include("core.urls")),
    path("", include("accounts.urls")),
    path("", include("accounts.admin_urls")),
    path("", include("guichets.urls")),
    path("", include("applications.urls")),
    path("", include("problems.urls")),
    path("", include("articles.urls")),
    path("", include("documents.urls")),
    path("", include("notifications.urls")),
    path("", include("reporting.urls")),
    path("", include("arbitrage.urls")),
    path("", include("collecte.urls")),
    path("", include("ussd.urls")),
    path("", include("doleances.urls")),
    path("", include("kyu.urls")),
    path("", include("research.urls")),
    path("", include("tco.urls")),
    # Agenda public des evenements (fiche B10) et son administration.
    path("", include("projects.urls")),
    path("", include("technologies.urls")),
    path("", include("contact.urls")),
    # Tableaux de bord : messages de bienvenue et espace « Mes documents » (Partie C).
    path("", include("dashboards.urls")),
    # Suivi et evaluation des boursiers : convention, livrables, avis, versements par livrable.
    path("", include("followup.urls")),
    # Tableaux de bord internes de l'Incubateur (dossier v3.1) : suivi du Parcours MPME et des jurys.
    path("", include("pme_followup.urls")),
    path("", include("juries.urls")),
    # Transparence financiere (Partie E) : tableaux de bord internes et espace partenaire.
    path("", include("finance.urls")),
    # Fiches d'enregistrement des profils (« Ma fiche d'enregistrement », cadre reserve a GCL).
    path("", include("registration.urls")),
    # Module « Foi et Prospérité » : Dimanche, Vendredi et Sabbat du Contenu Local.
    path("", include("dcl.urls")),
    # Assistant plan d'affaires du parcours Foi et Prospérité.
    path("", include("dcl_assistant.urls")),
    # Dossier v7.5 : ecoute et soutien, acceptation des politiques, Particuliers, Parrains.
    path("", include("ecoute.urls")),
    path("", include("politiques.urls")),
    path("", include("particuliers.urls")),
    path("", include("parrains.urls")),
    # Registre GCL de la propriete reelle des MPME (Partie F) : /propriete-reelle/* et /registre/*.
    path("", include("ownership_registry.urls")),
    # Plan d'integration du 6 novembre 2026 : messagerie d'encadrement et matching explicable.
    path("", include("messagerie.urls")),
    path("", include("matching.urls")),
    # Manifeste des Transformateurs et Pionniers Industriels du Congo : signatures publiques et validation.
    path("", include("manifeste.urls")),
    # Module Sujets (livrable du 7 novembre 2026) : catalogue des 464 cahiers des charges, administration du routage.
    path("", include("sujets.urls")),
    # Analyse du 9 novembre 2026 : chaine des guichets, signalement d'une fiche, resultats du Programme.
    path("", include("fiches.urls")),
    # Specification GCL-CLS-2026-01-DEV : exemplaires numerotes des classeurs, depots, verification publique.
    path("", include("classeurs.urls")),
    # Appel GCL-EF-2027-AC : candidatures en ligne au Bootcamp Elle Fournit et consultation par le comite de selection.
    path("", include("elle_fournit.urls")),
    # Note GCL-SITE-2026-11-AO : offres d'emploi, de stage et de volontariat, appels d'offres du Programme.
    path("", include("appels_offres.urls")),
    # Demande du 19 novembre 2026 : fiches « Le Conseil d'Administration » et « Rencontrer notre équipe » (page Gouvernance).
    path("", include("equipe.urls")),
    path("", include("carrieres.urls")),
    # Note GCL-SITE-2026-11-RIT : compteur des visites arrivees par ?canal= (Guichet Brevets, Reserve des ingenieurs).
    path("", include("canaux.urls")),
    # Note GCL-SITE-2026-11-DOC : module « Documents » (/documentaire/*).
    path("", include("gestion_documentaire.urls")),
    # Note GCL-SITE-2026-11-RIT : Reserve des ingenieurs (dossier de l'ingenieur, ecran minimal de l'administration).
    path("", include("reserve_ingenieurs.urls")),
]
