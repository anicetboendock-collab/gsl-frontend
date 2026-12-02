"""
Modele de donnees du module « Foi et Prospérité » (pack developpeur, 02_Modele_de_donnees.sql),
adapte aux conventions de la plateforme : identifiants UUID, tables prefixees `dcl_`, comptes
`accounts.User`, pieces `documents.Document`, Attestation GCL `documents.OfficialDocument`.

GCL ne detient jamais les fonds : les tables enregistrent et publient les flux (PV de comptage,
dons Mobile Money ou virements declares par le tresorier), aucune ne decrit un paiement a GCL.

Tables en ajout seul imposees par la base : journal de la communaute, historique des statuts, avis GCL,
lignes et signatures des PV (migration 0002), tentatives de code et usages du kit (migration 0003).
"""

import uuid

from django.db import models
from django.db.models import Q

from dcl.enums import (
    ActionUsage,
    CanalDon,
    CategorieRessource,
    CodeJalon,
    CriterePrix,
    DecisionAvis,
    Devise,
    NatureSignalement,
    RangAmbassadeur,
    Responsabilite,
    RoleEglise,
    Sexe,
    StatutDemande,
    StatutEglise,
    StatutProjet,
    StatutRessource,
    StatutRetrait,
    StatutSignalement,
    StatutTranche,
    Tradition,
    TypeDimanche,
)

USER = "accounts.User"
AMOUNT = {"max_digits": 14, "decimal_places": 2}


def _uuid():
    return models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)


class DclParameter(models.Model):
    """Valeur fixee par l'administrateur GCL ; absente = valeur par defaut du pack (dcl.params)."""

    key = models.CharField(max_length=60, primary_key=True)
    value = models.TextField()
    updated_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "dcl_parametres"


class PrixEdition(models.Model):
    """Regle du Prix du Bon Berger par edition (un classement par sous-entree)."""

    edition = models.PositiveSmallIntegerField(primary_key=True)
    critere = models.CharField(max_length=24, choices=CriterePrix.choices)
    date_arret = models.DateTimeField()
    seuil_sondage = models.DecimalField(max_digits=4, decimal_places=2, default=0.10)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "dcl_prix_editions"
        ordering = ["edition"]


# --- Communautes de foi partenaires (compte « Foi et Prospérité ») ------------------------------------------


class Eglise(models.Model):
    id = _uuid()
    tradition = models.CharField(max_length=24, choices=Tradition.choices)
    nom = models.CharField(max_length=200)
    denomination = models.CharField(max_length=200)
    activites_exclues = models.JSONField(default=list, blank=True)
    ville = models.CharField(max_length=120)
    commune = models.CharField(max_length=120, blank=True, default="")
    adresse = models.CharField(max_length=255, blank=True, default="")
    telephone = models.CharField(max_length=30, blank=True, default="")
    courriel = models.CharField(max_length=255, blank=True, default="")
    fuseau_horaire = models.CharField(max_length=40, default="Africa/Kinshasa")
    # Intitule et numero du compte bancaire « Fonds des Batisseurs » : chiffres (AES-256-GCM).
    fonds_banque_chiffre = models.TextField(blank=True, default="")
    # Reference marchand Mobile Money du Fonds : affichee aux donateurs avec la reference de collecte.
    fonds_mobile_ref = models.CharField(max_length=60, blank=True, default="")
    # Contacts declares a l'inscription (referent, tresorier, membre exterieur), chiffres : ils n'ont pas
    # forcement de compte ; le pasteur leur attribue ensuite un role par leur adresse de connexion.
    contacts_chiffres = models.TextField(blank=True, default="")
    numero = models.PositiveIntegerField(null=True, blank=True, unique=True)
    code_eglise = models.CharField(max_length=40, null=True, blank=True, unique=True)
    code_eglise_maj_le = models.DateTimeField(null=True, blank=True)
    statut = models.CharField(max_length=16, choices=StatutEglise.choices, default=StatutEglise.EN_ATTENTE)
    motif_statut = models.TextField(blank=True, default="")
    active_le = models.DateTimeField(null=True, blank=True)
    active_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    statut_maj_le = models.DateTimeField(null=True, blank=True)
    cree_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_eglises"
        ordering = ["nom"]
        indexes = [models.Index(fields=["tradition", "statut"]), models.Index(fields=["ville"])]


class EgliseRole(models.Model):
    id = _uuid()
    eglise = models.ForeignKey(Eglise, on_delete=models.CASCADE, related_name="roles")
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="dcl_roles")
    role = models.CharField(max_length=20, choices=RoleEglise.choices)
    depuis = models.DateTimeField(auto_now_add=True)
    designe_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    rang = models.CharField(max_length=12, choices=RangAmbassadeur.choices, blank=True, default="")
    charte_acceptee_le = models.DateTimeField(null=True, blank=True)
    revoque_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "dcl_eglise_roles"
        constraints = [
            models.UniqueConstraint(fields=["eglise", "user", "role"], condition=Q(revoque_le__isnull=True), name="dcl_role_unique_actif"),
            models.UniqueConstraint(
                fields=["eglise", "rang"],
                condition=Q(revoque_le__isnull=True, role="AMBASSADEUR"),
                name="dcl_un_ambassadeur_par_rang",
            ),
        ]


class DepartementRef(models.Model):
    """Departements et ministeres proposes, par tradition (parametrables par GCL)."""

    id = _uuid()
    tradition = models.CharField(max_length=24, choices=Tradition.choices)
    libelle = models.CharField(max_length=120)
    ordre = models.PositiveSmallIntegerField(default=0)
    actif = models.BooleanField(default=True)

    class Meta:
        db_table = "dcl_departements"
        ordering = ["tradition", "ordre", "libelle"]
        constraints = [models.UniqueConstraint(fields=["tradition", "libelle"], name="dcl_departement_unique")]


class FideleProfil(models.Model):
    """Fiche du fidele : identite complementaire, telephone confirme, verification d'identite (palier 2), QR code."""

    id = _uuid()
    user = models.OneToOneField(USER, on_delete=models.CASCADE, related_name="dcl_profil")
    nom = models.CharField(max_length=80)
    postnom = models.CharField(max_length=80, blank=True, default="")
    prenom = models.CharField(max_length=80, blank=True, default="")
    sexe = models.CharField(max_length=1, choices=Sexe.choices)
    annee_naissance = models.PositiveSmallIntegerField()
    commune = models.CharField(max_length=120)
    ville = models.CharField(max_length=120)
    # Un numero = un compte : empreinte HMAC du numero normalise (jamais le numero en clair ici).
    telephone_empreinte = models.CharField(max_length=64, unique=True)
    telephone_confirme_le = models.DateTimeField()
    identite_verifiee_le = models.DateTimeField(null=True, blank=True)
    identite_verifiee_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    # Jeton opaque du QR code de Session (controle d'acces a l'entree).
    qr_jeton = models.CharField(max_length=64, unique=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_fideles"


class DeclarationCommunaute(models.Model):
    """Communaute declaree a l'inscription (libre, sans code ni validation)."""

    id = _uuid()
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="dcl_declarations")
    tradition = models.CharField(max_length=24, choices=Tradition.choices)
    eglise = models.ForeignKey(Eglise, null=True, blank=True, on_delete=models.PROTECT, related_name="declarations")
    eglise_non_partenaire = models.CharField(max_length=200, blank=True, default="")
    membre_depuis_annee = models.PositiveSmallIntegerField()
    responsabilite = models.CharField(max_length=32, choices=Responsabilite.choices)
    responsabilite_autre = models.CharField(max_length=200, blank=True, default="")
    departements = models.ManyToManyField(DepartementRef, blank=True, related_name="declarations", db_table="dcl_declaration_departements")
    profession = models.CharField(max_length=200, blank=True, default="")
    # Consentement explicite (donnee religieuse sensible) : toujours vrai, date conservee.
    consentement_donnees = models.BooleanField()
    consentement_le = models.DateTimeField()
    declaree_le = models.DateTimeField(auto_now_add=True)
    jusqu_au = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "dcl_declarations"
        constraints = [
            models.UniqueConstraint(fields=["user"], condition=Q(jusqu_au__isnull=True), name="dcl_declaration_une_active"),
            models.CheckConstraint(condition=Q(consentement_donnees=True), name="dcl_declaration_consentement"),
            models.CheckConstraint(condition=Q(eglise__isnull=False) | ~Q(eglise_non_partenaire=""), name="dcl_declaration_communaute"),
        ]


class DemandeAdhesion(models.Model):
    """Demande de validation de la qualite de membre, creee au depot d'un projet avec le code de l'Eglise."""

    id = _uuid()
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="dcl_demandes")
    eglise = models.ForeignKey(Eglise, on_delete=models.PROTECT, related_name="demandes")
    declaration = models.ForeignKey(DeclarationCommunaute, on_delete=models.PROTECT, related_name="demandes")
    projet = models.ForeignKey("dcl.Projet", on_delete=models.CASCADE, related_name="demandes")
    code_saisi = models.CharField(max_length=40)
    statut = models.CharField(max_length=16, choices=StatutDemande.choices, default=StatutDemande.EN_ATTENTE)
    soumise_le = models.DateTimeField()
    echeance_le = models.DateTimeField()
    relance_le = models.DateTimeField(null=True, blank=True)
    escalade_le = models.DateTimeField(null=True, blank=True)
    # Responsables qui se sont declares en conflit d'interets (proche) : ils ne peuvent pas decider.
    abstentions = models.JSONField(default=list, blank=True)
    decide_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    decide_role = models.CharField(max_length=20, choices=RoleEglise.choices, blank=True, default="")
    decide_le = models.DateTimeField(null=True, blank=True)
    motif_refus = models.TextField(blank=True, default="")
    lettre_generee_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "dcl_demandes_adhesion"
        ordering = ["soumise_le"]
        indexes = [models.Index(fields=["eglise", "statut"])]
        constraints = [
            models.UniqueConstraint(fields=["user", "eglise"], condition=Q(statut="EN_ATTENTE"), name="dcl_demande_une_en_attente"),
            # On ne se valide pas soi-meme.
            models.CheckConstraint(condition=Q(decide_par__isnull=True) | ~Q(decide_par=models.F("user")), name="dcl_demande_pas_soi_meme"),
        ]


class FideleEglise(models.Model):
    """Membre valide : cree a la validation de la demande (statut RECOMMANDE)."""

    id = _uuid()
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="dcl_rattachements")
    eglise = models.ForeignKey(Eglise, on_delete=models.PROTECT, related_name="membres")
    demande = models.OneToOneField(DemandeAdhesion, on_delete=models.PROTECT, related_name="membre")
    depuis = models.DateTimeField()
    jusqu_au = models.DateTimeField(null=True, blank=True)
    motif_fin = models.TextField(blank=True, default="")
    # Compte annule pour fraude (exclu du Prix).
    annule_fraude = models.BooleanField(default=False)

    class Meta:
        db_table = "dcl_membres"
        constraints = [models.UniqueConstraint(fields=["user"], condition=Q(jusqu_au__isnull=True), name="dcl_un_rattachement_actif")]


class DemandeRetrait(models.Model):
    """Retrait d'un membre valide par l'Eglise ; soumis a GCL s'il porte un projet en cours."""

    id = _uuid()
    membre = models.ForeignKey(FideleEglise, on_delete=models.CASCADE, related_name="retraits")
    motif = models.TextField()
    demande_par = models.ForeignKey(USER, on_delete=models.PROTECT, related_name="+")
    statut = models.CharField(max_length=12, choices=StatutRetrait.choices)
    decide_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    decide_le = models.DateTimeField(null=True, blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_retraits"
        ordering = ["-cree_le"]


class JournalEglise(models.Model):
    """Journal des decisions de la communaute (ajout seul) : recommandations, refus, code, Ambassadeurs, retraits."""

    id = _uuid()
    eglise = models.ForeignKey(Eglise, on_delete=models.PROTECT, related_name="journal")
    auteur = models.ForeignKey(USER, on_delete=models.PROTECT, related_name="+")
    auteur_role = models.CharField(max_length=20, choices=RoleEglise.choices)
    action = models.CharField(max_length=40)
    objet_id = models.CharField(max_length=36, blank=True, default="")
    detail = models.TextField(blank=True, default="")
    le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_journal_eglise"
        ordering = ["-le"]


class CodeTentative(models.Model):
    """Tentatives de saisie du code d'Eglise (anti-abus, ajout seul impose par la base, migration 0003)."""

    id = _uuid()
    # PROTECT (et non SET_NULL) : la mise a NULL serait une modification, refusee par le declencheur.
    user = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    ip_empreinte = models.CharField(max_length=64, blank=True, default="")
    appareil = models.CharField(max_length=120, blank=True, default="")
    reussie = models.BooleanField()
    le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_code_tentatives"
        indexes = [models.Index(fields=["user", "le"])]


# --- Projets des fideles ----------------------------------------------------------------------------------


class Projet(models.Model):
    id = _uuid()
    porteur = models.ForeignKey(USER, on_delete=models.PROTECT, related_name="dcl_projets")
    # Fixee au depot avec le code de l'Eglise (le brouillon n'est rattache a aucune communaute).
    eglise = models.ForeignKey(Eglise, null=True, blank=True, on_delete=models.PROTECT, related_name="projets")
    titre = models.CharField(max_length=200)
    secteur = models.CharField(max_length=120, blank=True, default="")
    marche_vise = models.TextField(blank=True, default="")
    description = models.TextField()
    besoin_detail = models.TextField(blank=True, default="")
    porteur_femme = models.BooleanField(null=True, blank=True)
    porteur_jeune = models.BooleanField(null=True, blank=True)
    besoin_estime_usd = models.DecimalField(null=True, blank=True, **AMOUNT)
    montant_cible_usd = models.DecimalField(null=True, blank=True, **AMOUNT)
    reference_collecte = models.CharField(max_length=40, null=True, blank=True, unique=True)
    trimestre_collecte = models.CharField(max_length=8, blank=True, default="")
    statut = models.CharField(max_length=24, choices=StatutProjet.choices, default=StatutProjet.BROUILLON)
    motif_retour = models.TextField(blank=True, default="")
    # Branchement de l'« Assistant plan d'affaires » (application `dcl_assistant`) : identifiant du plan
    # d'affaires joint par le fidele, sans contrainte de cle etrangere (module independant).
    business_plan_id = models.UUIDField(null=True, blank=True)
    mentor = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="dcl_projets_mentores")
    soumis_le = models.DateTimeField(null=True, blank=True)
    valide_le = models.DateTimeField(null=True, blank=True)
    envoye_eglise_le = models.DateTimeField(null=True, blank=True)
    finance_le = models.DateTimeField(null=True, blank=True)
    premiere_tranche_le = models.DateTimeField(null=True, blank=True)
    mature_le = models.DateTimeField(null=True, blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)
    maj_le = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "dcl_projets"
        ordering = ["-cree_le"]
        indexes = [models.Index(fields=["eglise", "statut"]), models.Index(fields=["statut"])]


class ProjetPiece(models.Model):
    id = _uuid()
    projet = models.ForeignKey(Projet, on_delete=models.CASCADE, related_name="pieces")
    document = models.ForeignKey("documents.Document", on_delete=models.PROTECT, related_name="+")
    libelle = models.CharField(max_length=200)
    ajoute_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_projet_pieces"


class ProjetStatutHistorique(models.Model):
    """Historique des statuts (ajout seul) : auteur, date et motif de chaque changement."""

    id = _uuid()
    projet = models.ForeignKey(Projet, on_delete=models.PROTECT, related_name="historique")
    de = models.CharField(max_length=24, choices=StatutProjet.choices, blank=True, default="")
    vers = models.CharField(max_length=24, choices=StatutProjet.choices)
    par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    motif = models.TextField(blank=True, default="")
    le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_projet_historique"
        ordering = ["le"]


class ProjetAvisGcl(models.Model):
    """Avis ecrit de GCL (ajout seul)."""

    id = _uuid()
    projet = models.ForeignKey(Projet, on_delete=models.PROTECT, related_name="avis")
    viabilite = models.TextField(blank=True, default="")
    marche = models.TextField(blank=True, default="")
    conformite_loi = models.TextField(blank=True, default="")
    absence_prete_nom = models.BooleanField()
    decision = models.CharField(max_length=16, choices=DecisionAvis.choices)
    commentaire = models.TextField(blank=True, default="")
    redige_par = models.ForeignKey(USER, on_delete=models.PROTECT, related_name="+")
    le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_projet_avis"
        ordering = ["-le"]


class ProjetPosteBudget(models.Model):
    id = _uuid()
    projet = models.ForeignKey(Projet, on_delete=models.CASCADE, related_name="postes_budget")
    libelle = models.CharField(max_length=200)
    montant_usd = models.DecimalField(**AMOUNT)

    class Meta:
        db_table = "dcl_projet_postes_budget"
        constraints = [models.CheckConstraint(condition=Q(montant_usd__gte=0), name="dcl_poste_positif")]


class ProjetMessage(models.Model):
    """Messagerie du projet : echanges entre le porteur et l'equipe GCL."""

    id = _uuid()
    projet = models.ForeignKey(Projet, on_delete=models.CASCADE, related_name="messages")
    auteur = models.ForeignKey(USER, on_delete=models.PROTECT, related_name="+")
    de_gcl = models.BooleanField(default=False)
    corps = models.TextField()
    le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_projet_messages"
        ordering = ["le"]


class ProjetMaturite(models.Model):
    """Verification par GCL d'une condition de maturite parametree (dcl.params `conditions_maturite`)."""

    id = _uuid()
    projet = models.ForeignKey(Projet, on_delete=models.CASCADE, related_name="maturite")
    condition = models.CharField(max_length=40)
    remplie = models.BooleanField()
    commentaire = models.TextField(blank=True, default="")
    verifie_par = models.ForeignKey(USER, on_delete=models.PROTECT, related_name="+")
    le = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "dcl_projet_maturite"
        constraints = [models.UniqueConstraint(fields=["projet", "condition"], name="dcl_maturite_unique")]


# --- Calendrier des rendez-vous -----------------------------------------------------------------------------


def _jour_culte_condition() -> Q:
    return (
        Q(tradition="CHRETIEN_DIMANCHE", date__iso_week_day=7)
        | Q(tradition="MUSULMAN_VENDREDI", date__iso_week_day=5)
        | Q(tradition="ADVENTISTE_SABBAT", date__iso_week_day=6)
        | Q(tradition="ADVENTISTE_SABBAT", report_dimanche=True, date__iso_week_day=7)
    )


class Dimanche(models.Model):
    """Rendez-vous planifie (mensuel ou levee de fonds) ; la date respecte le jour de culte de la tradition (base)."""

    id = _uuid()
    date = models.DateField()
    tradition = models.CharField(max_length=24, choices=Tradition.choices)
    type = models.CharField(max_length=12, choices=TypeDimanche.choices)
    eglise_hote = models.ForeignKey(Eglise, null=True, blank=True, on_delete=models.PROTECT, related_name="dimanches_hote")
    theme = models.CharField(max_length=300, blank=True, default="")
    mois_cycle = models.PositiveSmallIntegerField(null=True, blank=True)
    trimestre = models.CharField(max_length=8, blank=True, default="")
    cloture_soumissions = models.DateField(null=True, blank=True)
    report_dimanche = models.BooleanField(default=False)
    j7_notifie_le = models.DateTimeField(null=True, blank=True)
    publication_notifiee_le = models.DateTimeField(null=True, blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_dimanches"
        ordering = ["date"]
        constraints = [
            models.UniqueConstraint(fields=["date", "tradition", "type"], name="dcl_dimanche_unique"),
            models.CheckConstraint(condition=_jour_culte_condition(), name="dcl_dimanche_jour_culte"),
            models.CheckConstraint(condition=Q(mois_cycle__isnull=True) | Q(mois_cycle__gte=1, mois_cycle__lte=12), name="dcl_dimanche_cycle"),
        ]


class PresenceSession(models.Model):
    id = _uuid()
    dimanche = models.ForeignKey(Dimanche, on_delete=models.PROTECT, related_name="presences")
    eglise = models.ForeignKey(Eglise, on_delete=models.PROTECT, related_name="presences")
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="dcl_presences")
    scanne_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    scanne_le = models.DateTimeField(auto_now_add=True)
    inscrit_sur_place = models.BooleanField(default=False)

    class Meta:
        db_table = "dcl_presences"
        constraints = [models.UniqueConstraint(fields=["dimanche", "eglise", "user"], name="dcl_presence_unique")]


# --- Collecte et comptage -----------------------------------------------------------------------------------


class PvComptage(models.Model):
    id = _uuid()
    dimanche = models.ForeignKey(Dimanche, on_delete=models.PROTECT, related_name="pvs")
    eglise = models.ForeignKey(Eglise, on_delete=models.PROTECT, related_name="pvs")
    saisi_par = models.ForeignKey(USER, on_delete=models.PROTECT, related_name="+")
    saisi_le = models.DateTimeField(auto_now_add=True)
    verrouille_le = models.DateTimeField(null=True, blank=True)
    rectifie_pv = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="rectifications")
    motif_rectification = models.TextField(blank=True, default="")
    # Remplace par un PV rectificatif verrouille : ses montants ne comptent plus.
    remplace_le = models.DateTimeField(null=True, blank=True)
    alerte_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "dcl_pv_comptage"
        ordering = ["-saisi_le"]


class PvLigne(models.Model):
    id = _uuid()
    pv = models.ForeignKey(PvComptage, on_delete=models.PROTECT, related_name="lignes")
    projet = models.ForeignKey(Projet, on_delete=models.PROTECT, related_name="lignes_pv")
    devise = models.CharField(max_length=3, choices=Devise.choices)
    montant = models.DecimalField(**AMOUNT)

    class Meta:
        db_table = "dcl_pv_lignes"
        constraints = [
            models.UniqueConstraint(fields=["pv", "projet", "devise"], name="dcl_pv_ligne_unique"),
            models.CheckConstraint(condition=Q(montant__gte=0), name="dcl_pv_ligne_positive"),
        ]


class PvSignature(models.Model):
    id = _uuid()
    pv = models.ForeignKey(PvComptage, on_delete=models.PROTECT, related_name="signatures")
    user = models.ForeignKey(USER, on_delete=models.PROTECT, related_name="+")
    externe = models.BooleanField()
    role = models.CharField(max_length=20, choices=RoleEglise.choices)
    signe_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_pv_signatures"
        constraints = [models.UniqueConstraint(fields=["pv", "user"], name="dcl_pv_signature_unique")]


class Don(models.Model):
    """Don hors especes (Mobile Money, virement) ENREGISTRE par le tresorier : la plateforme ne traite aucun paiement."""

    id = _uuid()
    projet = models.ForeignKey(Projet, on_delete=models.PROTECT, related_name="dons")
    canal = models.CharField(max_length=16, choices=CanalDon.choices)
    devise = models.CharField(max_length=3, choices=Devise.choices)
    montant = models.DecimalField(**AMOUNT)
    reference_operateur = models.CharField(max_length=80, blank=True, default="")
    # Nom et contact du donateur chiffres ; jamais publics sans `affichage_nom_autorise`.
    donateur_nom_chiffre = models.TextField(blank=True, default="")
    donateur_contact_chiffre = models.TextField(blank=True, default="")
    donateur = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="dcl_dons")
    affichage_nom_autorise = models.BooleanField(default=False)
    recu_demande = models.BooleanField(default=False)
    recu_le = models.DateTimeField()
    source = models.CharField(max_length=12, default="SAISIE")
    saisi_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_dons"
        ordering = ["-recu_le"]
        constraints = [
            models.CheckConstraint(condition=Q(montant__gt=0), name="dcl_don_positif"),
            models.UniqueConstraint(
                fields=["projet", "reference_operateur"], condition=~Q(reference_operateur=""), name="dcl_don_reference_unique"
            ),
        ]


# --- Accompagnement : jalons et tranches --------------------------------------------------------------------


class Jalon(models.Model):
    id = _uuid()
    projet = models.ForeignKey(Projet, on_delete=models.CASCADE, related_name="jalons")
    code = models.CharField(max_length=4, choices=CodeJalon.choices)
    echeance = models.DateField(null=True, blank=True)
    atteste_le = models.DateTimeField(null=True, blank=True)
    atteste_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    piece = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    attestation_gcl = models.ForeignKey("documents.OfficialDocument", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    commentaire = models.TextField(blank=True, default="")
    rappel_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "dcl_jalons"
        ordering = ["echeance"]
        constraints = [models.UniqueConstraint(fields=["projet", "code"], name="dcl_jalon_unique")]


class Tranche(models.Model):
    id = _uuid()
    projet = models.ForeignKey(Projet, on_delete=models.CASCADE, related_name="tranches")
    rang = models.PositiveSmallIntegerField()
    montant_usd = models.DecimalField(**AMOUNT)
    jalon_requis = models.ForeignKey(Jalon, null=True, blank=True, on_delete=models.PROTECT, related_name="tranches")
    beneficiaire_paiement = models.CharField(max_length=200)
    statut = models.CharField(max_length=12, choices=StatutTranche.choices, default=StatutTranche.PREVUE)
    signe_pasteur_le = models.DateTimeField(null=True, blank=True)
    signe_pasteur_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    signe_tresorier_le = models.DateTimeField(null=True, blank=True)
    signe_tresorier_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    versee_le = models.DateTimeField(null=True, blank=True)
    versee_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        db_table = "dcl_tranches"
        ordering = ["rang"]
        constraints = [
            models.UniqueConstraint(fields=["projet", "rang"], name="dcl_tranche_rang_unique"),
            models.CheckConstraint(condition=Q(montant_usd__gt=0), name="dcl_tranche_positive"),
            models.CheckConstraint(
                condition=~Q(statut="VERSEE") | Q(signe_pasteur_le__isnull=False, signe_tresorier_le__isnull=False),
                name="dcl_tranche_double_signature",
            ),
        ]


class EmploiDeclare(models.Model):
    id = _uuid()
    projet = models.ForeignKey(Projet, on_delete=models.CASCADE, related_name="emplois")
    periode = models.DateField(help_text="Premier jour du trimestre.")
    emplois = models.PositiveIntegerField()

    class Meta:
        db_table = "dcl_emplois"
        constraints = [models.UniqueConstraint(fields=["projet", "periode"], name="dcl_emploi_unique")]


# --- Rapports, Prix et signalements -------------------------------------------------------------------------


class RapportTrimestriel(models.Model):
    id = _uuid()
    eglise = models.ForeignKey(Eglise, on_delete=models.PROTECT, related_name="rapports")
    trimestre = models.CharField(max_length=8)
    indicateurs = models.JSONField(default=dict)
    genere_le = models.DateTimeField(auto_now_add=True)
    affiche_le = models.DateTimeField(null=True, blank=True)
    affiche_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    class Meta:
        db_table = "dcl_rapports"
        ordering = ["-trimestre"]
        constraints = [models.UniqueConstraint(fields=["eglise", "trimestre"], name="dcl_rapport_unique")]


class SondagePrix(models.Model):
    """Controle par sondage avant publication des finalistes (specification §8.3)."""

    id = _uuid()
    edition = models.ForeignKey(PrixEdition, on_delete=models.PROTECT, related_name="sondages")
    eglise = models.ForeignKey(Eglise, on_delete=models.PROTECT, related_name="sondages")
    echantillon = models.PositiveIntegerField()
    non_confirmes = models.PositiveIntegerField()
    commentaire = models.TextField(blank=True, default="")
    saisi_par = models.ForeignKey(USER, on_delete=models.PROTECT, related_name="+")
    le = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "dcl_prix_sondages"
        constraints = [
            models.UniqueConstraint(fields=["edition", "eglise"], name="dcl_sondage_unique"),
            models.CheckConstraint(condition=Q(non_confirmes__lte=models.F("echantillon")), name="dcl_sondage_coherent"),
        ]


class DesignationBonBerger(models.Model):
    """
    Designation du responsable religieux par un fidele confirme (TDR du Prix, section 5.3 ; note GCL-SITE-2026-11-COR,
    4.3) : une seule par fidele et par edition, uniquement le responsable de la communaute qui a confirme le fidele,
    trois reponses obligatoires. Confidentielle : les reponses sont chiffrees ; le responsable ne voit, apres la
    cloture, que le nombre de designations recues ; seul le Comite du Prix lit les temoignages, sans leur auteur.
    """

    id = _uuid()
    edition = models.ForeignKey(PrixEdition, on_delete=models.PROTECT, related_name="designations")
    fidele = models.ForeignKey(USER, on_delete=models.PROTECT, related_name="+")
    # Rattachement (FideleEglise) qui rendait le fidele eligible au moment de la designation.
    membre = models.ForeignKey(FideleEglise, on_delete=models.PROTECT, related_name="designations")
    eglise = models.ForeignKey(Eglise, on_delete=models.PROTECT, related_name="designations")
    responsable = models.ForeignKey(USER, on_delete=models.PROTECT, related_name="+")
    # Reponses aux trois questions (AES-256-GCM).
    reponse_1_chiffree = models.TextField()
    reponse_2_chiffree = models.TextField()
    reponse_3_chiffree = models.TextField()
    designee_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_designations_bon_berger"
        ordering = ["designee_le"]
        indexes = [models.Index(fields=["edition", "eglise", "responsable"])]
        constraints = [
            models.UniqueConstraint(fields=["edition", "fidele"], name="dcl_designation_une_par_fidele"),
            models.CheckConstraint(condition=~Q(fidele=models.F("responsable")), name="dcl_designation_pas_soi_meme"),
        ]


class Signalement(models.Model):
    """« Signaler un abus » : ticket du back-office GCL (description et contact chiffres)."""

    id = _uuid()
    reference = models.CharField(max_length=24, unique=True)
    projet = models.ForeignKey(Projet, null=True, blank=True, on_delete=models.SET_NULL, related_name="signalements")
    eglise = models.ForeignKey(Eglise, null=True, blank=True, on_delete=models.SET_NULL, related_name="signalements")
    nature = models.CharField(max_length=16, choices=NatureSignalement.choices)
    description_chiffree = models.TextField()
    contact_chiffre = models.TextField(blank=True, default="")
    auteur = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    statut = models.CharField(max_length=16, choices=StatutSignalement.choices, default=StatutSignalement.OUVERT)
    note_traitement = models.TextField(blank=True, default="")
    traite_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)
    maj_le = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "dcl_signalements"
        ordering = ["-cree_le"]


# --- Kit Foi et Prospérité ----------------------------------------------------------------------------------


class RessourceKit(models.Model):
    """Ressource du kit, chargee par l'equipe editoriale (jamais codee en dur) ; une version par ligne."""

    id = _uuid()
    code = models.CharField(max_length=20)
    version = models.PositiveSmallIntegerField(default=1)
    categorie = models.CharField(max_length=16, choices=CategorieRessource.choices)
    tradition = models.CharField(max_length=24, choices=Tradition.choices, null=True, blank=True)
    mois_cycle = models.PositiveSmallIntegerField(null=True, blank=True)
    titre = models.CharField(max_length=300)
    references_txt = models.TextField(blank=True, default="")
    idee_centrale = models.TextField(blank=True, default="")
    theme_session = models.TextField(blank=True, default="")
    contenu_md = models.TextField()
    fichier = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    visible_fidele = models.BooleanField(default=False)
    statut = models.CharField(max_length=12, choices=StatutRessource.choices, default=StatutRessource.BROUILLON)
    valide_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    valide_le = models.DateTimeField(null=True, blank=True)
    validation_religieuse = models.BooleanField(default=False)
    validation_religieuse_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    validation_religieuse_le = models.DateTimeField(null=True, blank=True)
    commentaire = models.TextField(blank=True, default="")
    cree_par = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_ressources"
        ordering = ["categorie", "tradition", "mois_cycle", "code", "-version"]
        constraints = [
            models.UniqueConstraint(fields=["code", "version"], name="dcl_ressource_version_unique"),
            models.UniqueConstraint(fields=["code"], condition=Q(statut="VALIDE"), name="dcl_ressource_un_valide"),
            models.CheckConstraint(
                condition=(Q(categorie="GUIDE_MENSUEL", mois_cycle__isnull=False, tradition__isnull=False))
                | (~Q(categorie="GUIDE_MENSUEL") & Q(mois_cycle__isnull=True)),
                name="dcl_ressource_guide",
            ),
            models.CheckConstraint(condition=Q(mois_cycle__isnull=True) | Q(mois_cycle__gte=1, mois_cycle__lte=12), name="dcl_ressource_cycle"),
            models.CheckConstraint(
                condition=~Q(statut="VALIDE") | Q(valide_par__isnull=False, valide_le__isnull=False), name="dcl_ressource_validee_par"
            ),
            models.CheckConstraint(
                condition=~Q(statut="VALIDE", tradition="MUSULMAN_VENDREDI", categorie="GUIDE_MENSUEL") | Q(validation_religieuse=True),
                name="dcl_ressource_validation_religieuse",
            ),
        ]


class CycleCalendrier(models.Model):
    """Planning annuel GCL : mois civil -> mois du cycle des guides, par tradition."""

    id = _uuid()
    tradition = models.CharField(max_length=24, choices=Tradition.choices)
    annee = models.PositiveSmallIntegerField()
    mois = models.PositiveSmallIntegerField()
    mois_cycle = models.PositiveSmallIntegerField()

    class Meta:
        db_table = "dcl_cycle_calendrier"
        constraints = [
            models.UniqueConstraint(fields=["tradition", "annee", "mois"], name="dcl_cycle_unique"),
            models.CheckConstraint(condition=Q(mois__gte=1, mois__lte=12, mois_cycle__gte=1, mois_cycle__lte=12), name="dcl_cycle_bornes"),
        ]


class RessourceUsage(models.Model):
    """Usages du kit (telechargement, partage) : ajout seul impose par la base (migration 0003)."""

    id = _uuid()
    ressource = models.ForeignKey(RessourceKit, on_delete=models.PROTECT, related_name="usages")
    eglise = models.ForeignKey(Eglise, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    user = models.ForeignKey(USER, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    action = models.CharField(max_length=20, choices=ActionUsage.choices)
    le = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dcl_ressource_usages"
