"""
Enumerations du module « Foi et Prospérité » (pack developpeur, 02_Modele_de_donnees.sql).

Valeurs reprises a l'identique du pack (stockees en base, exposees par l'API). « Église » (`eglise`)
designe toute communaute de foi partenaire, « Dimanche » (`dimanche`) tout jour de rendez-vous.
"""

from django.db import models


class Tradition(models.TextChoices):
    CHRETIEN_DIMANCHE = "CHRETIEN_DIMANCHE", "Dimanche du Contenu Local"
    MUSULMAN_VENDREDI = "MUSULMAN_VENDREDI", "Vendredi du Contenu Local"
    ADVENTISTE_SABBAT = "ADVENTISTE_SABBAT", "Sabbat du Contenu Local"


# Jour ISO du culte : 7 = dimanche, 5 = vendredi, 6 = samedi (specification §9).
JOUR_CULTE = {Tradition.CHRETIEN_DIMANCHE: 7, Tradition.MUSULMAN_VENDREDI: 5, Tradition.ADVENTISTE_SABBAT: 6}
# Segment du code de l'Eglise (FP-DIM-KIN-0042) et de l'URL publique de la sous-entree.
CODE_SOUS_ENTREE = {Tradition.CHRETIEN_DIMANCHE: "DIM", Tradition.MUSULMAN_VENDREDI: "VEN", Tradition.ADVENTISTE_SABBAT: "SAB"}


class StatutEglise(models.TextChoices):
    EN_ATTENTE = "EN_ATTENTE", "En attente de vérification"
    ACTIVE = "ACTIVE", "Active"
    SUSPENDUE = "SUSPENDUE", "Suspendue"
    RETIREE = "RETIREE", "Retirée"


class RoleEglise(models.TextChoices):
    PASTEUR = "PASTEUR", "Responsable religieux"
    AMBASSADEUR = "AMBASSADEUR", "Ambassadeur GCL"
    REFERENT = "REFERENT", "Référent local"
    TRESORIER = "TRESORIER", "Trésorier"
    COMPTEUR_EXTERNE = "COMPTEUR_EXTERNE", "Membre extérieur du comité de comptage"


class RangAmbassadeur(models.TextChoices):
    TITULAIRE = "TITULAIRE", "Titulaire"
    SUPPLEANT = "SUPPLEANT", "Suppléant"


class Responsabilite(models.TextChoices):
    MEMBRE_SIMPLE = "MEMBRE_SIMPLE", "Membre simple"
    RESPONSABLE_DEPARTEMENT = "RESPONSABLE_DEPARTEMENT", "Responsable de département"
    COMITE_CONSEIL = "COMITE_CONSEIL", "Membre d'un comité ou du conseil"
    SERVITEUR_OUVRIER = "SERVITEUR_OUVRIER", "Serviteur ou ouvrier"
    RESPONSABLE_RELIGIEUX_ADJOINT = "RESPONSABLE_RELIGIEUX_ADJOINT", "Responsable religieux adjoint"
    AUTRE = "AUTRE", "Autre"


class Sexe(models.TextChoices):
    F = "F", "Femme"
    M = "M", "Homme"


class StatutProjet(models.TextChoices):
    BROUILLON = "BROUILLON", "Brouillon"
    ATTENTE_COMMUNAUTE = "ATTENTE_COMMUNAUTE", "En attente de votre communauté"
    SOUMIS = "SOUMIS", "Soumis"
    EN_ETUDE = "EN_ETUDE", "En étude"
    EN_STRUCTURATION = "EN_STRUCTURATION", "En structuration"
    VALIDE = "VALIDE", "Validé"
    A_RETRAVAILLER = "A_RETRAVAILLER", "À retravailler"
    ENVOYE_EGLISE = "ENVOYE_EGLISE", "Envoyé à la communauté"
    EN_COLLECTE = "EN_COLLECTE", "Présenté à la levée de fonds"
    FINANCE = "FINANCE", "Financé"
    PARTIELLEMENT_FINANCE = "PARTIELLEMENT_FINANCE", "Partiellement financé"
    EN_ACCOMPAGNEMENT = "EN_ACCOMPAGNEMENT", "En accompagnement"
    MATURE = "MATURE", "Mature"
    ABANDONNE = "ABANDONNE", "Abandonné"


# Projets « valides par GCL » (vue v_indicateurs_eglise du pack).
STATUTS_NON_VALIDES = {
    StatutProjet.BROUILLON,
    StatutProjet.ATTENTE_COMMUNAUTE,
    StatutProjet.SOUMIS,
    StatutProjet.EN_ETUDE,
    StatutProjet.EN_STRUCTURATION,
    StatutProjet.A_RETRAVAILLER,
    StatutProjet.ABANDONNE,
}
STATUTS_FINANCES = {StatutProjet.FINANCE, StatutProjet.EN_ACCOMPAGNEMENT, StatutProjet.MATURE}
# Statuts visibles publiquement (page de transparence) : fiche envoyee a l'Eglise et au-dela.
STATUTS_PUBLICS = {
    StatutProjet.ENVOYE_EGLISE,
    StatutProjet.EN_COLLECTE,
    StatutProjet.FINANCE,
    StatutProjet.PARTIELLEMENT_FINANCE,
    StatutProjet.EN_ACCOMPAGNEMENT,
    StatutProjet.MATURE,
}


class TypeDimanche(models.TextChoices):
    MENSUEL = "MENSUEL", "Rendez-vous mensuel"
    LEVEE_FONDS = "LEVEE_FONDS", "Levée de fonds trimestrielle"


class CanalDon(models.TextChoices):
    MOBILE_MONEY = "MOBILE_MONEY", "Mobile Money"
    VIREMENT = "VIREMENT", "Virement"


class Devise(models.TextChoices):
    USD = "USD", "Dollar américain"
    CDF = "CDF", "Franc congolais"


class CodeJalon(models.TextChoices):
    M3 = "M3", "M3 : Entreprise formalisée, compte de l'entreprise ouvert"
    M6 = "M6", "M6 : Activité démarrée, premiers clients"
    M12 = "M12", "M12 : Diagnostic IVP-MPME classe A ou B, Attestation GCL"
    M18 = "M18", "M18 : Référencement chez un donneur d'ordres, premier marché"
    M24 = "M24", "M24 : Bilan de maturité"


JALON_MOIS = {CodeJalon.M3: 3, CodeJalon.M6: 6, CodeJalon.M12: 12, CodeJalon.M18: 18, CodeJalon.M24: 24}


class StatutTranche(models.TextChoices):
    PREVUE = "PREVUE", "Prévue"
    DEBLOCABLE = "DEBLOCABLE", "Déblocable"
    VERSEE = "VERSEE", "Versée"
    ANNULEE = "ANNULEE", "Annulée"


class StatutDemande(models.TextChoices):
    EN_ATTENTE = "EN_ATTENTE", "En attente"
    RECOMMANDE = "RECOMMANDE", "Membre validé"
    REFUSE = "REFUSE", "Refusée"
    ESCALADE = "ESCALADE", "Hors délai, signalée"
    CLOS = "CLOS", "Close"


class DecisionAvis(models.TextChoices):
    VALIDE = "VALIDE", "Validé"
    A_RETRAVAILLER = "A_RETRAVAILLER", "À retravailler"


class CategorieRessource(models.TextChoices):
    KIT_COMMUN = "KIT_COMMUN", "Kit commun"
    MODELE = "MODELE", "Modèle"
    GUIDE_MENSUEL = "GUIDE_MENSUEL", "Guide mensuel"


class StatutRessource(models.TextChoices):
    BROUILLON = "BROUILLON", "Brouillon"
    A_VALIDER = "A_VALIDER", "À valider"
    VALIDE = "VALIDE", "Validé"
    ARCHIVE = "ARCHIVE", "Archivé"


class ActionUsage(models.TextChoices):
    CONSULTATION = "CONSULTATION", "Consultation"
    TELECHARGEMENT = "TELECHARGEMENT", "Téléchargement"
    PARTAGE_WHATSAPP = "PARTAGE_WHATSAPP", "Partage WhatsApp"


class CriterePrix(models.TextChoices):
    FIDELES_INSCRITS = "FIDELES_INSCRITS", "Fidèles inscrits et validés"
    ENTREPRISES_CREEES = "ENTREPRISES_CREEES", "Entreprises créées"


class NatureSignalement(models.TextChoices):
    PRESSION = "PRESSION", "Pression sur les fidèles"
    FAUX_AGENT = "FAUX_AGENT", "Faux agent GCL"
    DETOURNEMENT = "DETOURNEMENT", "Détournement"
    AUTRE = "AUTRE", "Autre"


class StatutSignalement(models.TextChoices):
    OUVERT = "OUVERT", "Ouvert"
    EN_TRAITEMENT = "EN_TRAITEMENT", "En traitement"
    CLOS = "CLOS", "Clos"


class StatutRetrait(models.TextChoices):
    SOUMIS_GCL = "SOUMIS_GCL", "Soumis à GCL"
    APPLIQUE = "APPLIQUE", "Appliqué"
    REJETE = "REJETE", "Rejeté par GCL"


class SabbatHoraire(models.TextChoices):
    APRES_COUCHER_SOLEIL = "APRES_COUCHER_SOLEIL", "Le samedi soir, après le coucher du soleil"
    DIMANCHE = "DIMANCHE", "Le lendemain (dimanche)"


# Libelles selon la tradition (specification §0.1).
LIBELLES = {
    Tradition.CHRETIEN_DIMANCHE: {
        "eglise": "Église",
        "pasteur": "Pasteur / prêtre",
        "dimanche": "Dimanche du Contenu Local",
        "jour": "dimanche",
        "culte": "Culte",
        "kit": "Kit Pasteur",
        "contribution": "Don",
        "slug": "dimanche-du-contenu-local",
    },
    Tradition.MUSULMAN_VENDREDI: {
        "eglise": "Mosquée / communauté",
        "pasteur": "Imam",
        "dimanche": "Vendredi du Contenu Local",
        "jour": "vendredi",
        "culte": "Prière du vendredi",
        "kit": "Kit de l'Imam",
        "contribution": "Aumône volontaire (sadaqa)",
        "slug": "vendredi-du-contenu-local",
    },
    Tradition.ADVENTISTE_SABBAT: {
        "eglise": "Église adventiste",
        "pasteur": "Pasteur / ancien",
        "dimanche": "Sabbat du Contenu Local",
        "jour": "samedi",
        "culte": "Culte du sabbat",
        "kit": "Kit Pasteur adventiste",
        "contribution": "Don",
        "slug": "sabbat-du-contenu-local",
    },
}
