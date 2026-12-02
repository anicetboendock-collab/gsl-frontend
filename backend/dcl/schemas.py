"""Schemas OpenAPI des routes /dcl (documentation uniquement, jamais utilises pour rendre une reponse)."""

from rest_framework import serializers as S

from core.openapi import doc_serializer
from dcl.enums import StatutEglise, StatutProjet, Tradition

TAG_PUBLIC = "Foi et Prospérité - Site public"
TAG_FIDELE = "Foi et Prospérité - Fidèle"
TAG_COMMUNAUTE = "Foi et Prospérité - Communauté"
TAG_GCL = "Foi et Prospérité - Back-office GCL"
TAG_KIT = "Foi et Prospérité - Kit"
TAG_PRIX = "Foi et Prospérité - Prix du Bon Berger"

J = S.JSONField

EgliseResume = doc_serializer(
    "DclEgliseResume",
    {
        "id": S.UUIDField(),
        "tradition": S.ChoiceField(choices=Tradition.values),
        "sous_entree": S.CharField(),
        "nom": S.CharField(),
        "denomination": S.CharField(),
        "ville": S.CharField(),
        "commune": S.CharField(),
        "statut": S.ChoiceField(choices=StatutEglise.values),
    },
    "Communauté de foi partenaire (résumé public).",
)
EgliseDetail = doc_serializer(
    "DclEgliseDetail",
    {
        "id": S.UUIDField(),
        "tradition": S.ChoiceField(choices=Tradition.values),
        "nom": S.CharField(),
        "statut": S.ChoiceField(choices=StatutEglise.values),
        "libelles": J(help_text="Libellés de la tradition (Église / Mosquée, pasteur / imam, culte...)."),
        "code_eglise": S.CharField(allow_null=True, help_text="Visible du pasteur, de l'Ambassadeur et du référent ; jamais public."),
        "mes_roles": S.ListField(child=S.CharField()),
        "roles": J(),
        "fonds_banque": S.CharField(required=False, help_text="Pasteur, trésorier et GCL uniquement (déchiffré)."),
    },
    "Compte « Foi et Prospérité » d'une communauté.",
)
Departement = doc_serializer(
    "DclDepartement", {"id": S.UUIDField(), "tradition": S.ChoiceField(choices=Tradition.values), "libelle": S.CharField()}
)
Configuration = doc_serializer(
    "DclConfiguration",
    {
        "active": S.BooleanField(),
        "nom_prix": S.CharField(),
        "devise_affichee": S.CharField(),
        "sabbat_horaire": S.CharField(),
        "delai_cloture_jours": S.IntegerField(),
        "sous_entrees": J(help_text="Par tradition : libellés, prochain rendez-vous mensuel et prochaine levée de fonds."),
        "contacts": J(),
    },
)
Dimanche = doc_serializer(
    "DclDimanche",
    {
        "id": S.UUIDField(allow_null=True, help_text="Nul pour une date calculée non encore planifiée."),
        "date": S.DateField(),
        "tradition": S.ChoiceField(choices=Tradition.values),
        "type": S.ChoiceField(choices=["MENSUEL", "LEVEE_FONDS"]),
        "eglise_hote": J(allow_null=True),
        "theme": S.CharField(),
        "trimestre": S.CharField(),
        "cloture_soumissions": S.DateField(allow_null=True),
        "report_dimanche": S.BooleanField(),
        "horaire": S.CharField(),
        "communautes": J(
            required=False, help_text="Détail : communautés participantes (levée de fonds : toutes les communautés actives de la tradition)."
        ),
    },
)
Montants = doc_serializer(
    "DclMontants",
    {
        "usd": S.CharField(),
        "cdf": S.CharField(),
        "equivalent_usd": S.CharField(),
        "taux_cdf_par_usd": S.CharField(allow_null=True),
        "publie_le": S.DateField(allow_null=True),
    },
    "Montant réuni (PV verrouillés et dons enregistrés), publié à J+7.",
)
ProjetResume = doc_serializer(
    "DclProjetResume",
    {
        "id": S.UUIDField(),
        "titre": S.CharField(),
        "statut": S.ChoiceField(choices=StatutProjet.values),
        "eglise": J(allow_null=True),
        "montant_cible_usd": S.CharField(allow_null=True),
        "montant_reuni_publie": J(allow_null=True),
        "reference_collecte": S.CharField(allow_null=True),
        "trimestre_collecte": S.CharField(),
    },
)
Projet = doc_serializer(
    "DclProjet",
    {
        "id": S.UUIDField(),
        "titre": S.CharField(),
        "statut": S.ChoiceField(choices=StatutProjet.values),
        "description": S.CharField(required=False),
        "business_plan_id": S.UUIDField(allow_null=True, required=False, help_text="Plan d'affaires joint (Assistant plan d'affaires)."),
        "lien_plan_affaires": S.CharField(required=False),
        "demande_validation": J(required=False, allow_null=True),
        "historique": J(required=False),
        "avis": J(required=False),
        "tranches": J(required=False),
        "jalons": J(required=False),
        "maturite": J(required=False),
    },
    "Projet : contenu selon l'appelant (porteur, communauté après l'envoi de la fiche, GCL).",
)
Transparence = doc_serializer(
    "DclTransparence",
    {
        "id": S.UUIDField(),
        "titre": S.CharField(),
        "eglise": EgliseResume(),
        "secteur": S.CharField(),
        "montant_cible_usd": S.CharField(allow_null=True),
        "montant_reuni_publie": Montants(),
        "progression_pourcent": S.IntegerField(),
        "reference_collecte": S.CharField(allow_null=True),
        "fonds_mobile_ref": S.CharField(),
        "tranches": J(),
        "jalons": J(),
        "donateurs_affiches": S.ListField(child=S.CharField(), help_text="Uniquement les donateurs ayant accepté l'affichage de leur nom."),
        "mention": S.CharField(),
        "regle_excedent": S.CharField(),
    },
)
TableauFidele = doc_serializer(
    "DclTableauDeBordFidele",
    {
        "fidele": J(),
        "libelles": J(),
        "communaute": J(),
        "qr_code_session": S.CharField(),
        "parcours_gcl": J(),
        "projets": J(),
        "mentor": S.CharField(allow_null=True),
        "contributions": J(),
        "projets_a_soutenir": J(),
        "enseignement_du_mois": J(allow_null=True),
        "lien_plan_affaires": S.CharField(),
        "mention_gratuite": S.CharField(),
    },
)
TableauEglise = doc_serializer(
    "DclTableauDeBordEglise",
    {
        "eglise": EgliseResume(),
        "libelles": J(),
        "mes_roles": S.ListField(child=S.CharField()),
        "code_eglise": S.CharField(allow_null=True, required=False),
        "rendez_vous": J(required=False),
        "fideles_inscrits": S.IntegerField(required=False),
        "membres_valides": S.IntegerField(required=False),
        "demandes_en_attente": S.IntegerField(required=False),
        "demandes_hors_delai": S.IntegerField(required=False),
        "projets_par_statut": J(required=False),
        "fiches_a_presenter": J(required=False),
        "pv_en_attente_signature": J(required=False),
        "pv_a_signer": J(required=False, help_text="Membre extérieur : seul écran disponible."),
        "tranches_deblocables": J(required=False),
        "score_bon_berger": J(required=False, allow_null=True),
        "designations_bon_berger": J(
            required=False, allow_null=True, help_text="Responsable religieux seul, après le 30 juillet 2027 : nombre de désignations reçues."
        ),
        "guide_du_mois": J(required=False, allow_null=True),
    },
)
Ressource = doc_serializer(
    "DclRessource",
    {
        "id": S.UUIDField(),
        "code": S.CharField(),
        "version": S.IntegerField(),
        "categorie": S.ChoiceField(choices=["KIT_COMMUN", "MODELE", "GUIDE_MENSUEL"]),
        "tradition": S.ChoiceField(choices=Tradition.values, allow_null=True),
        "mois_cycle": S.IntegerField(allow_null=True),
        "titre": S.CharField(),
        "references_txt": S.CharField(),
        "idee_centrale": S.CharField(),
        "theme_session": S.CharField(),
        "contenu_md": S.CharField(required=False, help_text="Absent de la version fidèle d'un guide."),
        "sections": J(required=False),
        "apres_sabbat_horaire": S.CharField(required=False),
        "statut": S.ChoiceField(choices=["BROUILLON", "A_VALIDER", "VALIDE", "ARCHIVE"]),
        "validation_religieuse": S.BooleanField(),
    },
)
Pv = doc_serializer(
    "DclPvComptage",
    {
        "id": S.UUIDField(),
        "dimanche": J(),
        "verrouille_le": S.DateTimeField(allow_null=True),
        "lignes": J(),
        "signatures": J(),
        "signe_par_moi": S.BooleanField(),
        "signatures_requises": S.IntegerField(),
    },
)
Objet = doc_serializer("DclObjet", {"id": S.UUIDField(required=False), "statut": S.CharField(required=False)}, "Résultat d'une action.")
Libre = doc_serializer("DclDonnees", {"donnees": J(required=False)}, "Données composées (voir la description de la route).")
Parametre = doc_serializer(
    "DclParametre",
    {
        "key": S.CharField(),
        "label": S.CharField(),
        "kind": S.CharField(),
        "value": J(),
        "default": J(),
        "is_default": S.BooleanField(),
        "choices": S.ListField(child=S.CharField()),
    },
)
Classement = doc_serializer(
    "DclClassement",
    {
        "edition": S.IntegerField(),
        "critere": S.ChoiceField(choices=["FIDELES_INSCRITS", "ENTREPRISES_CREEES"]),
        "date_arret": S.DateTimeField(),
        "seuil_sondage": S.CharField(),
        "nom_prix": S.CharField(),
        "sous_entrees": J(help_text="Un classement par sous-entrée, avec départage et communautés retirées."),
    },
)
Designation = doc_serializer(
    "DclDesignationBonBerger",
    {
        "edition": S.IntegerField(),
        "ouverte": S.BooleanField(),
        "cloture": S.DateTimeField(help_text="30 juillet 2027 à 23 h 59, heure de Kinshasa."),
        "questions": S.ListField(child=S.CharField()),
        "peut_designer": S.BooleanField(),
        "motif": S.CharField(allow_null=True),
        "deja_designe": S.BooleanField(),
        "designee_le": S.DateTimeField(allow_null=True),
        "eglise": EgliseResume(allow_null=True),
        "responsables": J(help_text="Responsable(s) religieux de la communauté qui a confirmé le fidèle : {id, nom}."),
    },
    "État de la désignation du fidèle (jamais ses réponses).",
)
Temoignages = doc_serializer(
    "DclTemoignagesPrix",
    {
        "edition": S.IntegerField(),
        "cloture": S.DateTimeField(allow_null=True),
        "ouverte": S.BooleanField(),
        "questions": S.ListField(child=S.CharField()),
        "tradition": S.CharField(allow_null=True),
        "sous_entree": S.CharField(allow_null=True),
        "communautes": J(help_text="Par communauté et responsable : nombre, fidèles confirmés, témoignages sans auteur."),
    },
)
SmsCode = doc_serializer(
    "DclCodeSms",
    {
        "expire_dans_secondes": S.IntegerField(),
        "renvoi_dans_secondes": S.IntegerField(),
        "demo_code": S.CharField(required=False, help_text="SMS_DEMO_ECHO uniquement."),
    },
)
Signalement = doc_serializer("DclSignalementRecu", {"reference": S.CharField(), "telephone": S.CharField()})
