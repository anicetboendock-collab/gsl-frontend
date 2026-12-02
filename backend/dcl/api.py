"""
Routes /api/v1/dcl/* du module « Foi et Prospérité » (contrat du pack : 03_API_DCL.yaml, adapte aux conventions
de la plateforme : identifiants UUID, enveloppe `{"data": ...}`, cles camelCase, erreurs uniformes).

GCL ne recoit aucun paiement par cette API : elle enregistre et publie les flux (E7).
"""

from decimal import Decimal

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from accounts.api import PHONE_RE
from core.altcha import verify_solution
from core.errors import ForbiddenError, NotFoundError
from core.openapi import api_doc, envelope
from core.permissions import AUTHENTICATED, assert_permission
from core.validators import LowerEmailField, PasswordField, validate
from dcl import access, calendar, params
from dcl import schemas as s
from dcl.access import DclInternalView, DclView
from dcl.enums import (
    ActionUsage,
    CanalDon,
    CategorieRessource,
    CodeJalon,
    CriterePrix,
    DecisionAvis,
    Devise,
    NatureSignalement,
    Responsabilite,
    RoleEglise,
    Sexe,
    StatutDemande,
    StatutEglise,
    StatutProjet,
    StatutRessource,
    StatutSignalement,
    Tradition,
    TypeDimanche,
)
from dcl.models import DepartementRef, Eglise
from dcl.services import collecte, communautes, designation, fideles, kit, prix, projets, tableaux
from dcl.services.common import j, labels

ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
DEMANDE = OpenApiParameter("demande_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Demande de validation.")
UTILISATEUR = OpenApiParameter("utilisateur_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Compte du fidèle.")
RAPPORT = OpenApiParameter("rapport_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Rapport trimestriel.")
EDITION = OpenApiParameter("edition", OpenApiTypes.INT, OpenApiParameter.PATH, description="Édition du Prix (2027, 2028...).")
TRADITION_Q = OpenApiParameter("tradition", str, enum=Tradition.values, description="Sous-entrée.")
PDF = {(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="PDF.")}
PUBLIC_LIMIT = (60, 60)
# Plafonds d'acces (F1). Les routes du fidele et de la communaute sont declarees AUTHENTICATED : l'acces y est
# relationnel et relu en base a chaque appel (fiche du fidele, porteur du projet, donateur, `EgliseRole` par
# communaute via `access.get_eglise_for` : 404 sans role). Un role global (FIDELE, DCL_COMMUNITY) n'y suffirait
# pas : il est attribue en cours de session (rejoindre, designation par le pasteur, compteur exterieur pris parmi
# n'importe quels comptes) et n'entre dans le jeton qu'au rafraichissement ; il n'est pas retire a la revocation.
AMOUNT = {"max_digits": 14, "decimal_places": 2, "min_value": 0}


def ok(data, status: int = 200) -> Response:
    return Response({"data": data}, status=status)


def pdf_response(content: bytes, filename: str) -> HttpResponse:
    response = HttpResponse(content, content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def _edition(value) -> int:
    if not str(value).isdigit():
        raise NotFoundError("Édition inconnue.")
    return int(value)


def _tradition(value):
    return value if value in Tradition.values else None


# =============================================================================================================
# Entrees
# =============================================================================================================


class DclEgliseInput(serializers.Serializer):
    tradition = serializers.ChoiceField(choices=Tradition.values, help_text="Sous-entrée : Dimanche, Vendredi ou Sabbat du Contenu Local.")
    nom = serializers.CharField(max_length=200)
    denomination = serializers.CharField(max_length=200)
    activites_exclues = serializers.ListField(child=serializers.CharField(max_length=120), required=False, max_length=30)
    ville = serializers.CharField(max_length=120)
    commune = serializers.CharField(max_length=120, required=False, allow_blank=True)
    adresse = serializers.CharField(max_length=255, required=False, allow_blank=True)
    telephone = serializers.RegexField(PHONE_RE, required=False, allow_blank=True)
    courriel = serializers.EmailField(required=False, allow_blank=True)
    fuseau_horaire = serializers.ChoiceField(choices=["Africa/Kinshasa", "Africa/Lubumbashi"], required=False)
    pasteur_responsable = serializers.CharField(max_length=200, required=False, allow_blank=True, help_text="Nom du responsable religieux.")
    referent = serializers.CharField(max_length=300, required=False, allow_blank=True, help_text="Nom et téléphone du référent local.")
    tresorier = serializers.CharField(max_length=300, required=False, allow_blank=True)
    compteur_externe = serializers.CharField(
        max_length=300, required=False, allow_blank=True, help_text="Membre extérieur du comité de comptage."
    )
    fonds_banque = serializers.CharField(
        max_length=300, required=False, allow_blank=True, help_text="Compte « Fonds des Bâtisseurs » (chiffré)."
    )
    fonds_mobile_ref = serializers.CharField(max_length=60, required=False, allow_blank=True)


class DclCompteInput(serializers.Serializer):
    email = LowerEmailField()
    password = PasswordField()
    accept_terms = serializers.BooleanField(help_text="Conditions d'utilisation et politique de confidentialité.")
    # Dossier v7.5 (p. 162), comme POST /auth/register : politiques acceptees en ligne a la creation du compte.
    accept_policies = serializers.BooleanField(
        required=False,
        default=False,
        help_text=(
            "Obligatoire (vrai) : acceptation horodatée des politiques GCL-POL-COR-2026-05 et GCL-POL-ETH-2026-02 "
            "(acte d'engagement individuel)."
        ),
    )
    altcha = serializers.CharField(required=False, allow_blank=True)


def _require_account_consents(data: dict) -> None:
    from core.errors import ValidationError

    if not data["accept_terms"]:
        raise ValidationError("Acceptez les conditions d'utilisation.")
    if not data.get("accept_policies"):
        raise ValidationError("Acceptez la Politique anticorruption et la Politique de tolérance zéro (acte d'engagement individuel).")


class DclCommunauteInscriptionInput(DclEgliseInput, DclCompteInput):
    full_name = serializers.CharField(min_length=2, max_length=200, help_text="Nom du représentant (pasteur, imam, ancien ou représentant).")
    telephone_compte = serializers.RegexField(PHONE_RE, help_text="Téléphone du représentant, confirmé par SMS.")
    code_sms = serializers.CharField(max_length=6)


class DclDeclarationInput(serializers.Serializer):
    tradition = serializers.ChoiceField(choices=Tradition.values)
    eglise_id = serializers.UUIDField(required=False, allow_null=True, help_text="Communauté partenaire déclarée.")
    eglise_non_partenaire = serializers.CharField(
        max_length=200, required=False, allow_blank=True, help_text="« Ma communauté n'est pas encore partenaire »."
    )
    membre_depuis_annee = serializers.IntegerField(min_value=1900, max_value=2100)
    responsabilite = serializers.ChoiceField(choices=Responsabilite.values)
    responsabilite_autre = serializers.CharField(max_length=200, required=False, allow_blank=True)
    departements = serializers.ListField(child=serializers.UUIDField(), required=False, max_length=20)
    profession = serializers.CharField(max_length=200, required=False, allow_blank=True)
    consentement_donnees = serializers.BooleanField(help_text="Obligatoire (donnée religieuse sensible).")


class DclIdentiteInput(DclDeclarationInput):
    nom = serializers.CharField(max_length=80)
    postnom = serializers.CharField(max_length=80, required=False, allow_blank=True)
    prenom = serializers.CharField(max_length=80, required=False, allow_blank=True)
    sexe = serializers.ChoiceField(choices=Sexe.values)
    annee_naissance = serializers.IntegerField(min_value=1900, max_value=2015)
    telephone = serializers.RegexField(PHONE_RE)
    code_sms = serializers.CharField(max_length=6, help_text="Code reçu par SMS (POST /dcl/inscription/telephone).")
    commune = serializers.CharField(max_length=120)
    ville = serializers.CharField(max_length=120)


class DclInscriptionInput(DclIdentiteInput, DclCompteInput):
    pass


class DclTelephoneInput(serializers.Serializer):
    telephone = serializers.RegexField(PHONE_RE)


class DclProjetInput(serializers.Serializer):
    titre = serializers.CharField(max_length=200, required=False)
    secteur = serializers.CharField(max_length=120, required=False, allow_blank=True)
    marche_vise = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    description = serializers.CharField(max_length=10000, required=False, allow_blank=True)
    besoin_detail = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    besoin_estime_usd = serializers.DecimalField(required=False, allow_null=True, **AMOUNT)
    business_plan_id = serializers.UUIDField(
        required=False, allow_null=True, help_text="Plan d'affaires préparé avec l'Assistant plan d'affaires (facultatif)."
    )


class DclProjetCreationInput(DclProjetInput):
    titre = serializers.CharField(max_length=200)
    description = serializers.CharField(max_length=10000)


class DclPieceInput(serializers.Serializer):
    document_id = serializers.UUIDField(help_text="Pièce déposée par POST /documents.")
    libelle = serializers.CharField(max_length=200)


class DclCodeInput(serializers.Serializer):
    code_eglise = serializers.CharField(max_length=40)


class DclDepotInput(serializers.Serializer):
    code_eglise = serializers.CharField(
        max_length=40, required=False, allow_blank=True, help_text="Requis si le fidèle n'est pas encore membre validé."
    )
    confirmer_changement_communaute = serializers.BooleanField(required=False, default=False)


class DclMessageInput(serializers.Serializer):
    corps = serializers.CharField(max_length=5000)


class DclRoleEntry(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=[r.value for r in communautes.ASSIGNABLE])


class DclRolesInput(serializers.Serializer):
    roles = DclRoleEntry(many=True)


class DclAmbassadeursInput(serializers.Serializer):
    titulaire_id = serializers.UUIDField(required=False, allow_null=True)
    suppleant_id = serializers.UUIDField(required=False, allow_null=True)


class DclDecisionInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["RECOMMANDER", "REFUSER"])
    motif_refus = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class DclMotifInput(serializers.Serializer):
    motif = serializers.CharField(max_length=3000)


class DclLigneInput(serializers.Serializer):
    projet_id = serializers.UUIDField()
    devise = serializers.ChoiceField(choices=Devise.values)
    montant = serializers.DecimalField(**AMOUNT)


class DclPvInput(serializers.Serializer):
    dimanche_id = serializers.UUIDField()
    eglise_id = serializers.UUIDField()
    lignes = DclLigneInput(many=True)


class DclRectificationInput(serializers.Serializer):
    motif = serializers.CharField(max_length=3000)
    lignes = DclLigneInput(many=True)


class DclDonInput(serializers.Serializer):
    canal = serializers.ChoiceField(choices=CanalDon.values)
    devise = serializers.ChoiceField(choices=Devise.values)
    montant = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=Decimal("0.01"))
    reference_operateur = serializers.CharField(max_length=80, required=False, allow_blank=True)
    donateur_nom = serializers.CharField(max_length=200, required=False, allow_blank=True)
    donateur_contact = serializers.CharField(max_length=120, required=False, allow_blank=True)
    affichage_nom_autorise = serializers.BooleanField(required=False, default=False)
    recu_demande = serializers.BooleanField(required=False, default=False)
    recu_le = serializers.DateTimeField(required=False)


class DclImportInput(serializers.Serializer):
    contenu_csv = serializers.CharField(
        max_length=2_000_000, help_text="Relevé : date;reference_collecte;reference_operateur;montant;devise;nom;contact;affichage_nom."
    )


class DclPresenceInput(serializers.Serializer):
    qr_code = serializers.CharField(max_length=80)
    eglise_id = serializers.UUIDField()
    inscrit_sur_place = serializers.BooleanField(required=False, default=False)


class DclRapportInput(serializers.Serializer):
    trimestre = serializers.RegexField(r"^20[0-9]{2}T[1-4]$")


class DclActivationInput(serializers.Serializer):
    statut = serializers.ChoiceField(choices=[StatutEglise.ACTIVE, StatutEglise.SUSPENDUE, StatutEglise.RETIREE])
    motif = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class DclStatutInput(serializers.Serializer):
    vers = serializers.ChoiceField(choices=StatutProjet.values)
    motif = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class DclPosteInput(serializers.Serializer):
    libelle = serializers.CharField(max_length=200)
    montant_usd = serializers.DecimalField(**AMOUNT)


class DclTrancheInput(serializers.Serializer):
    rang = serializers.IntegerField(min_value=1, max_value=20)
    montant_usd = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=Decimal("0.01"))
    jalon_requis = serializers.ChoiceField(choices=CodeJalon.values, required=False, allow_null=True)
    beneficiaire_paiement = serializers.CharField(
        max_length=200, required=False, allow_blank=True, help_text="Porteur ou fournisseur (paiement direct recommandé)."
    )


class DclAvisInput(serializers.Serializer):
    viabilite = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    marche = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    conformite_loi = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    absence_prete_nom = serializers.BooleanField()
    decision = serializers.ChoiceField(choices=DecisionAvis.values)
    commentaire = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    montant_cible_usd = serializers.DecimalField(required=False, allow_null=True, **AMOUNT)
    postes_budget = DclPosteInput(many=True, required=False)
    tranches = DclTrancheInput(many=True, required=False)


class DclMentorInput(serializers.Serializer):
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)


class DclConditionInput(serializers.Serializer):
    code = serializers.CharField(max_length=40)
    remplie = serializers.BooleanField()
    commentaire = serializers.CharField(max_length=2000, required=False, allow_blank=True)


class DclMaturiteInput(serializers.Serializer):
    conditions = DclConditionInput(many=True)


class DclEmploisInput(serializers.Serializer):
    periode = serializers.DateField()
    emplois = serializers.IntegerField(min_value=0, max_value=100000)


class DclAttestationInput(serializers.Serializer):
    piece_id = serializers.UUIDField(required=False, allow_null=True, help_text="Pièce justificative (POST /documents).")
    attestation_gcl_id = serializers.UUIDField(required=False, allow_null=True, help_text="M12 : Attestation GCL valide du porteur.")
    commentaire = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class DclIdentiteVerifInput(serializers.Serializer):
    verifiee = serializers.BooleanField()


class DclRetraitDecisionInput(serializers.Serializer):
    appliquer = serializers.BooleanField()


class DclSignalementInput(serializers.Serializer):
    projet_id = serializers.UUIDField(required=False, allow_null=True)
    eglise_id = serializers.UUIDField(required=False, allow_null=True)
    nature = serializers.ChoiceField(choices=NatureSignalement.values)
    description = serializers.CharField(max_length=5000)
    contact = serializers.CharField(max_length=200, required=False, allow_blank=True)
    altcha = serializers.CharField(required=False, allow_blank=True)


class DclSignalementUpdateInput(serializers.Serializer):
    statut = serializers.ChoiceField(choices=StatutSignalement.values)
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class DclDimancheInput(serializers.Serializer):
    annee = serializers.IntegerField(min_value=2026, max_value=2100)
    mois = serializers.IntegerField(min_value=1, max_value=12)
    tradition = serializers.ChoiceField(choices=Tradition.values)
    type = serializers.ChoiceField(choices=TypeDimanche.values, required=False)
    eglise_hote_id = serializers.UUIDField(required=False, allow_null=True)
    theme = serializers.CharField(max_length=300, required=False, allow_blank=True)
    mois_cycle = serializers.IntegerField(min_value=1, max_value=12, required=False, allow_null=True)


class DclCycleEntry(serializers.Serializer):
    tradition = serializers.ChoiceField(choices=Tradition.values)
    annee = serializers.IntegerField(min_value=2026, max_value=2100)
    mois = serializers.IntegerField(min_value=1, max_value=12)
    mois_cycle = serializers.IntegerField(min_value=1, max_value=12)


class DclCycleInput(serializers.Serializer):
    entrees = DclCycleEntry(many=True)


class DclRessourceInput(serializers.Serializer):
    code = serializers.CharField(max_length=20)
    categorie = serializers.ChoiceField(choices=CategorieRessource.values)
    tradition = serializers.ChoiceField(choices=Tradition.values, required=False, allow_null=True)
    mois_cycle = serializers.IntegerField(min_value=1, max_value=12, required=False, allow_null=True)
    titre = serializers.CharField(max_length=300)
    references_txt = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    idee_centrale = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    theme_session = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    contenu_md = serializers.CharField(max_length=200_000)
    visible_fidele = serializers.BooleanField(required=False, default=False)
    fichier_id = serializers.UUIDField(required=False, allow_null=True)


class DclRessourceUpdateInput(serializers.Serializer):
    titre = serializers.CharField(max_length=300, required=False)
    references_txt = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    idee_centrale = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    theme_session = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    contenu_md = serializers.CharField(max_length=200_000, required=False)
    visible_fidele = serializers.BooleanField(required=False)
    fichier_id = serializers.UUIDField(required=False, allow_null=True)


class DclValidationInput(serializers.Serializer):
    statut = serializers.ChoiceField(choices=[StatutRessource.A_VALIDER, StatutRessource.VALIDE, StatutRessource.ARCHIVE])
    validation_religieuse = serializers.BooleanField(
        required=False, default=False, help_text="Réservé au validateur religieux (guides du Vendredi)."
    )
    commentaire = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class DclUsageInput(serializers.Serializer):
    action = serializers.ChoiceField(choices=[ActionUsage.CONSULTATION, ActionUsage.PARTAGE_WHATSAPP])
    eglise_id = serializers.UUIDField(required=False, allow_null=True)


class DclParametresInput(serializers.Serializer):
    valeurs = serializers.JSONField(help_text="Clé du paramètre -> nouvelle valeur (null : valeur par défaut du pack).")


class DclEditionInput(serializers.Serializer):
    edition = serializers.IntegerField(min_value=2026, max_value=2100)
    critere = serializers.ChoiceField(choices=CriterePrix.values)
    date_arret = serializers.DateTimeField()
    seuil_sondage = serializers.DecimalField(max_digits=4, decimal_places=2, min_value=0, max_value=1, required=False)


class DclSondageInput(serializers.Serializer):
    eglise_id = serializers.UUIDField()
    echantillon = serializers.IntegerField(min_value=1, max_value=100000)
    non_confirmes = serializers.IntegerField(min_value=0, max_value=100000)
    commentaire = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class DclDesignationInput(serializers.Serializer):
    responsable_id = serializers.UUIDField()
    reponses = serializers.ListField(
        child=serializers.CharField(max_length=2000, allow_blank=True, trim_whitespace=True),
        min_length=3,
        max_length=3,
        help_text="Réponses aux trois questions, dans l'ordre ; toutes obligatoires.",
    )


class DclDepartementInput(serializers.Serializer):
    tradition = serializers.ChoiceField(choices=Tradition.values)
    libelle = serializers.CharField(max_length=120)
    actif = serializers.BooleanField(required=False, default=True)


# =============================================================================================================
# Site public
# =============================================================================================================


class ConfigurationView(DclView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="dclConfiguration",
        summary="Paramètres publics du module",
        description=(
            "Public. Libellés des trois sous-entrées, prochaines dates (rendez-vous "
            "mensuel, levée de fonds, clôture), nom du Prix, horaire du Sabbat."
        ),
        responses={200: envelope(s.Configuration)},
    )
    def get(self, request):
        values = params.values()
        entries = []
        for t in Tradition.values:
            levee = calendar.prochaine_levee(t)
            entries.append(
                {
                    **labels(t),
                    "prochain_rendez_vous": j(calendar.prochain_mensuel(t)),
                    "prochaine_levee_fonds": j(levee["date"]),
                    "cloture_soumissions": j(levee["cloture_soumissions"]),
                    "trimestre": levee["trimestre"],
                }
            )
        return ok(
            {
                "active": True,
                "nom_prix": values["nom_prix"],
                "devise_affichee": values["devise_affichee"],
                "sabbat_horaire": values["sabbat_horaire"],
                "delai_cloture_jours": values["delai_cloture_jours"],
                "sous_entrees": entries,
                "contacts": {"programme": "+243 82 999 0005", "donnees_personnelles": "protection.donnees@generationcontenulocal.cd"},
            }
        )


class EgliseListView(DclView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="dclEglisesPubliques",
        summary="Communautés partenaires actives",
        description="Public. Liste « Ma communauté » : seules les communautés ACTIVE (A1, A4) ; jamais le code de la communauté.",
        parameters=[TRADITION_Q, OpenApiParameter("ville", str), OpenApiParameter("q", str, description="Nom, ville ou dénomination.")],
        responses={200: envelope(s.EgliseResume, many=True)},
    )
    def get(self, request):
        qp = request.query_params
        return ok(communautes.public_list(_tradition(qp.get("tradition")), qp.get("ville"), qp.get("q")))


class DepartementsView(DclView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="dclDepartements",
        summary="Départements et ministères d'une tradition",
        description="Public. Listes paramétrables par GCL (J3).",
        parameters=[TRADITION_Q],
        responses={200: envelope(s.Departement, many=True)},
    )
    def get(self, request):
        qs = DepartementRef.objects.filter(actif=True)
        if _tradition(request.query_params.get("tradition")):
            qs = qs.filter(tradition=request.query_params["tradition"])
        return ok([{"id": j(d.id), "tradition": d.tradition, "libelle": d.libelle} for d in qs])


class DimanchesView(DclView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="dclDimanches",
        summary="Calendrier des rendez-vous",
        description=(
            "Public. Rendez-vous mensuels (dernier jour de culte du mois) et levées de fonds (fin de trimestre) de l'année, par tradition."
        ),
        parameters=[TRADITION_Q, OpenApiParameter("annee", int)],
        responses={200: envelope(s.Dimanche, many=True)},
    )
    def get(self, request):
        tradition = _tradition(request.query_params.get("tradition")) or Tradition.CHRETIEN_DIMANCHE
        try:
            annee = int(request.query_params.get("annee") or calendar.today().year)
        except ValueError:
            annee = calendar.today().year
        annee = min(max(annee, 2026), 2100)
        return ok(collecte.calendar_view(tradition, annee))


class DimancheDetailView(DclView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="dclDimancheDetail",
        summary="Rendez-vous planifié",
        description="Public. Une levée de fonds n'affiche que les communautés actives de sa tradition (C5).",
        parameters=[ID],
        responses={200: envelope(s.Dimanche)},
        errors_=(404,),
    )
    def get(self, request, id):
        from applications.services import parse_uuid

        return ok(collecte.dimanche_dict(collecte.get_dimanche(parse_uuid(id)), with_participants=True))


class ProjetsPublicsView(DclView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="dclProjetsPublics",
        summary="Projets présentés aux levées de fonds",
        description="Public. Projets dont la fiche a été envoyée à la communauté : montant cible et montant réuni publié (J+7).",
        parameters=[TRADITION_Q],
        responses={200: envelope(s.ProjetResume, many=True)},
    )
    def get(self, request):
        return ok(collecte.public_projects(_tradition(request.query_params.get("tradition"))))


class TransparenceView(DclView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="dclTransparence",
        summary="Page de transparence d'un projet",
        description=(
            "Public. Montant cible, montant réuni publié à J+7 (PV verrouillés et dons enregistrés), tranches, jalons attestés, "
            "donateurs ayant accepté l'affichage de leur nom. GCL ne reçoit pas cet argent."
        ),
        parameters=[ID],
        responses={200: envelope(s.Transparence)},
        errors_=(404,),
    )
    def get(self, request, id):
        from applications.services import parse_uuid

        return ok(collecte.transparency(parse_uuid(id)))


class SignalementView(DclView):
    public = True
    anonymous_rate_limit = (10, 60)

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="dclSignaler",
        summary="Signaler un abus",
        description=(
            "Public. Pression sur les fidèles, faux agent GCL, détournement : ticket au back-office GCL (H3). Contact : +243 82 999 0005."
        ),
        request=DclSignalementInput,
        responses={201: envelope(s.Signalement)},
    )
    def post(self, request):
        data = validate(DclSignalementInput, request.data)
        if not self.auth:
            verify_solution(data.get("altcha"))
        return ok(tableaux.report_abuse(data, self.auth.user_id if self.auth else None), 201)


class TelephoneCodeView(DclView):
    public = True
    anonymous_rate_limit = (5, 60)

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="dclCodeSms",
        summary="Recevoir le code de confirmation du téléphone",
        description="Public. Code à 6 chiffres par SMS (10 minutes, 5 essais). 409 si le numéro a déjà un compte (un numéro, un compte).",
        request=DclTelephoneInput,
        responses={200: envelope(s.SmsCode)},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(DclTelephoneInput, request.data)
        return ok(fideles.send_phone_code(data["telephone"], self.auth.user_id if self.auth else None))


class InscriptionView(DclView):
    public = True
    anonymous_rate_limit = (10, 60)

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="dclInscriptionFidele",
        summary="Je suis fidèle, je m'inscris",
        description=(
            "Public. Inscription libre et gratuite : compte actif dès la confirmation du téléphone, communauté déclarée, aucun code d'Église "
            "(J1). Consentement explicite au traitement des données (donnée religieuse sensible) obligatoire (A3) ; `acceptTerms` et "
            "`acceptPolicies` (Politique anticorruption, Politique de tolérance zéro) obligatoires, 400 sinon. 409 : adresse ou numéro "
            "déjà utilisé (J2) ; 422 : téléphone non confirmé, communauté ou responsabilité manquante (J3)."
        ),
        request=DclInscriptionInput,
        responses={201: envelope(s.Objet)},
        errors_=(409, 422),
    )
    def post(self, request):
        data = validate(DclInscriptionInput, request.data)
        verify_solution(data.get("altcha"))
        _require_account_consents(data)
        result = fideles.register(data)
        return ok({"id": result["user_id"], "statut": "ACTIVE"}, 201)


class CommunauteInscriptionView(DclView):
    public = True
    anonymous_rate_limit = (10, 60)

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="dclInscriptionCommunaute",
        summary="Je représente une communauté (nouveau compte)",
        description=(
            "Public. Crée le compte du représentant (téléphone confirmé par SMS) et le compte « Foi et Prospérité » de la communauté, au "
            "statut EN_ATTENTE jusqu'à la vérification par l'Incubateur. `acceptTerms` et `acceptPolicies` obligatoires (400 sinon)."
        ),
        request=DclCommunauteInscriptionInput,
        responses={201: envelope(s.EgliseDetail)},
        errors_=(409, 422),
    )
    def post(self, request):
        from django.db import transaction

        from accounts.consent import record_consent
        from accounts.models import User
        from accounts.services import register_user
        from core.enums import UserStatus
        from politiques.services import record as record_policies

        data = validate(DclCommunauteInscriptionInput, request.data)
        verify_solution(data.get("altcha"))
        _require_account_consents(data)
        fideles.check_phone_code(data["telephone_compte"], data["code_sms"])
        with transaction.atomic():
            user_id = register_user(
                email=data["email"],
                password=data["password"],
                full_name=data["full_name"].strip(),
                role="DCL_COMMUNITY",
                phone=data["telephone_compte"],
            )
            User.objects.filter(id=user_id).update(status=UserStatus.ACTIVE)
            record_consent(user_id, context="REGISTER_DCL_COMMUNITY")
            record_policies(user_id, context="REGISTER_DCL_COMMUNITY")
            detail = communautes.create_eglise(data, user_id)
        return ok(detail, 201)


# =============================================================================================================
# Fidele
# =============================================================================================================


class FideleDashboardView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclTableauDeBordFidele",
        summary="Tableau de bord du fidèle",
        description="Ses propres données et les projets validés de sa communauté seulement (J14) ; enseignement du mois en version fidèle (K5).",
        responses={200: envelope(s.TableauFidele)},
        errors_=(404,),
    )
    def get(self, request):
        return ok(tableaux.fidele_dashboard(self.auth.user_id))


class MaCommunauteView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclMaFiche",
        summary="Ma fiche de fidèle",
        description="Identité, communauté déclarée et rattachement validé.",
        responses={200: envelope(s.Libre)},
        errors_=(404,),
    )
    def get(self, request):
        return ok(fideles.my_profile(self.auth.user_id))

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclChangerCommunaute",
        summary="Changer de communauté déclarée",
        description=(
            "Libre, à tout moment : l'ancienne déclaration est close. Un membre validé "
            "devra être validé par la nouvelle Église au prochain dépôt."
        ),
        request=DclDeclarationInput,
        responses={200: envelope(s.Libre)},
        errors_=(404, 422),
    )
    def put(self, request):
        return ok(fideles.change_community(self.auth.user_id, validate(DclDeclarationInput, request.data)))


class RejoindreView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclRejoindreParcours",
        summary="Rejoindre le parcours avec mon compte existant",
        description=(
            "Compte déjà ouvert sur la plateforme (ex. Particulier) : fiche du fidèle et communauté déclarée ; téléphone confirmé par SMS."
        ),
        request=DclIdentiteInput,
        responses={201: envelope(s.Libre)},
        errors_=(409, 422),
    )
    def post(self, request):
        return ok(fideles.join_existing(self.auth.user_id, validate(DclIdentiteInput, request.data)), 201)


class DesignationBonBergerView(DclView):
    """Note GCL-SITE-2026-11-COR 4.3 et TDR du Prix 5.3 : acces relationnel (fidele confirme), relu en base a chaque appel."""

    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclMaDesignationBonBerger",
        summary="Ma désignation pour le Prix du Bon Berger",
        description=(
            "Éligibilité (fidèle confirmé par sa communauté), responsable religieux proposé (celui de la communauté qui a "
            "confirmé le fidèle), les trois questions, et si le fidèle a déjà désigné. Ses réponses ne sont jamais renvoyées."
        ),
        responses={200: envelope(s.Designation)},
    )
    def get(self, request):
        return ok(designation.state(self.auth.user_id))

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclDesignerResponsable",
        summary="Désigner mon responsable religieux",
        description=(
            "Une seule fois par fidèle ; fidèle confirmé uniquement ; trois réponses obligatoires ; fermé le 30 juillet 2027 "
            "à 23 h 59, heure de Kinshasa (403 ensuite). Confidentiel : le responsable n'en voit que le nombre, après la clôture."
        ),
        request=DclDesignationInput,
        responses={201: envelope(s.Designation)},
        errors_=(400, 403, 409),
    )
    def post(self, request):
        data = validate(DclDesignationInput, request.data)
        return ok(designation.designate(self.auth.user_id, data["responsable_id"], data["reponses"]), 201)


class ProjetsView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclMesProjets",
        summary="Mes projets",
        description="Projets du fidèle connecté.",
        responses={200: envelope(s.ProjetResume, many=True)},
    )
    def get(self, request):
        return ok(projets.my_projects(self.auth.user_id))

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclCreerProjet",
        summary="Créer un projet (brouillon)",
        description=(
            "Tout fidèle inscrit. Gratuit : personne ne peut demander d'argent pour "
            "soumettre un projet. `businessPlanId` : plan d'affaires facultatif."
        ),
        request=DclProjetCreationInput,
        responses={201: envelope(s.Projet)},
        errors_=(422,),
    )
    def post(self, request):
        return ok(projets.create_draft(self.auth.user_id, validate(DclProjetCreationInput, request.data)), 201)


class ProjetDetailView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclProjetDetail",
        summary="Détail d'un projet",
        description="Porteur, communauté (après l'envoi de la fiche ; titre et statut avant) ou équipe GCL ; 404 pour tout autre appelant.",
        parameters=[ID],
        responses={200: envelope(s.Projet)},
        errors_=(404,),
    )
    def get(self, request, id):
        projet = projets.get_projet(id)
        return ok(projets.detail(projet, projets.viewer_scope(self.auth, projet)))

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclModifierProjet",
        summary="Modifier mon projet",
        description="Porteur, en brouillon ou à retravailler (409 sinon).",
        parameters=[ID],
        request=DclProjetInput,
        responses={200: envelope(s.Projet)},
        errors_=(404, 409),
    )
    def patch(self, request, id):
        projet = projets.get_projet(id)
        if str(projet.porteur_id) != str(self.auth.user_id):
            raise NotFoundError("Projet introuvable.")
        return ok(projets.update_draft(projet, validate(DclProjetInput, request.data)))


class ProjetPiecesView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclAjouterPiece",
        summary="Joindre une pièce au projet",
        description="Porteur. Pièce déposée au préalable par POST /documents.",
        parameters=[ID],
        request=DclPieceInput,
        responses={201: envelope(s.Objet)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        projet = projets.get_projet(id)
        if str(projet.porteur_id) != str(self.auth.user_id):
            raise NotFoundError("Projet introuvable.")
        data = validate(DclPieceInput, request.data)
        return ok(projets.add_piece(projet, data["document_id"], data["libelle"], self.auth.user_id), 201)


class VerificationCodeView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclVerifierCode",
        summary="Vérifier le code d'une Église",
        description=(
            "Fidèle connecté. Nom de l'Église et différence avec la communauté déclarée. 404 : "
            "code inconnu ou Église non active ; 429 après 5 erreurs (30 minutes)."
        ),
        request=DclCodeInput,
        responses={200: envelope(s.Libre)},
        errors_=(404,),
    )
    def post(self, request):
        return ok(fideles.verify_code_preview(self.auth.user_id, validate(DclCodeInput, request.data)["code_eglise"]))


class DepotView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclDeposerProjet",
        summary="Déposer mon projet avec le code de mon Église",
        description=(
            "Porteur. Identité vérifiée (palier 2) et projet complet requis (422). Code d'une Église ACTIVE de sa sous-entrée (404, 429) : "
            "demande de validation créée, projet ATTENTE_COMMUNAUTE (échéance J+5) ; membre déjà validé : SOUMIS sans code (J7). "
            "409 : changement de communauté à confirmer, ou demande déjà en attente."
        ),
        parameters=[ID],
        request=DclDepotInput,
        responses={200: envelope(s.Projet)},
        errors_=(404, 409, 422),
    )
    def post(self, request, id):
        data = validate(DclDepotInput, request.data)
        projet = projets.get_projet(id)
        return ok(
            projets.deposit(projet, self.auth.user_id, data.get("code_eglise") or None, data.get("confirmer_changement_communaute", False))
        )


class MessagesView(DclView):
    required_permission = AUTHENTICATED

    def _projet(self, id):
        projet = projets.get_projet(id)
        scope = projets.viewer_scope(self.auth, projet)
        if scope == "eglise":
            raise NotFoundError("Projet introuvable.")
        return projet, scope

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclMessagesProjet",
        summary="Messagerie du projet",
        description="Porteur et équipe GCL.",
        parameters=[ID],
        responses={200: envelope(s.Libre, many=True)},
        errors_=(404,),
    )
    def get(self, request, id):
        projet, _ = self._projet(id)
        return ok(projets.messages(projet))

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclEcrireMessage",
        summary="Écrire sur la messagerie du projet",
        description="Porteur et équipe GCL.",
        parameters=[ID],
        request=DclMessageInput,
        responses={201: envelope(s.Libre, many=True)},
        errors_=(404,),
    )
    def post(self, request, id):
        projet, scope = self._projet(id)
        return ok(projets.post_message(projet, self.auth.user_id, validate(DclMessageInput, request.data)["corps"], scope == "gcl"), 201)


class FicheProjetView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclFicheProjetPdf",
        summary="Fiche-projet (PDF)",
        description="Porteur, communauté destinataire, GCL. Une page, QR code de vérification vers la page de transparence.",
        parameters=[ID],
        responses=PDF,
        errors_=(404, 409),
    )
    def get(self, request, id):
        projet = projets.get_projet(id)
        projets.viewer_scope(self.auth, projet)
        return pdf_response(projets.fiche_pdf(projet), f"fiche-projet-{projet.reference_collecte or projet.id}.pdf")


class RecuDonView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_FIDELE,
        operation_id="dclRecuDon",
        summary="Reçu d'un don (PDF)",
        description="Donateur (compte rattaché au don), pasteur ou trésorier de la communauté, équipe GCL.",
        parameters=[ID],
        responses=PDF,
        errors_=(404,),
    )
    def get(self, request, id):
        from applications.services import parse_uuid

        don = collecte.get_don(parse_uuid(id))
        allowed = (
            str(don.donateur_id) == str(self.auth.user_id)
            or access.is_gcl(self.auth)
            or bool(access.effective_roles(self.auth.user_id, don.projet.eglise_id) & {RoleEglise.PASTEUR, RoleEglise.TRESORIER})
        )
        if not allowed:
            raise NotFoundError("Don introuvable.")
        return pdf_response(collecte.receipt_pdf(don), f"recu-{don.id}.pdf")


# =============================================================================================================
# Communaute
# =============================================================================================================


class CommunauteCreateView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclInscrireCommunaute",
        summary="Inscrire ma communauté",
        description="Compte connecté : l'appelant devient responsable religieux (PASTEUR) du compte, au statut EN_ATTENTE de vérification.",
        request=DclEgliseInput,
        responses={201: envelope(s.EgliseDetail)},
    )
    def post(self, request):
        return ok(communautes.create_eglise(validate(DclEgliseInput, request.data), self.auth.user_id), 201)


class MesCommunautesView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclMesCommunautes",
        summary="Mes communautés",
        description="Communautés où l'appelant a un rôle (pasteur, Ambassadeur GCL, référent, trésorier, membre extérieur).",
        responses={200: envelope(s.Libre, many=True)},
    )
    def get(self, request):
        return ok(communautes.my_communities(self.auth.user_id))


class EgliseDetailView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclEgliseDetail",
        summary="Compte de la communauté",
        description="Rôles de la communauté. 404 pour un compte sans rôle dans cette communauté (H1).",
        parameters=[ID],
        responses={200: envelope(s.EgliseDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        eglise, roles = access.get_eglise_for(self.auth, id)
        return ok(communautes.eglise_detail(eglise, roles))


class EgliseDashboardView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclTableauDeBordEglise",
        summary="Tableau de bord de la communauté",
        description="Selon le rôle ; le membre extérieur ne voit que les PV à signer (H2).",
        parameters=[ID],
        responses={200: envelope(s.TableauEglise)},
        errors_=(404,),
    )
    def get(self, request, id):
        eglise, roles = access.get_eglise_for(self.auth, id)
        return ok(tableaux.church_dashboard(eglise, roles, self.auth.user_id))


class RolesView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclRolesEglise",
        summary="Définir les rôles du compte",
        description=(
            "PASTEUR uniquement. Responsable religieux, référent, trésorier, membre extérieur "
            "(par l'adresse de connexion). Les Ambassadeurs ont leur route."
        ),
        parameters=[ID],
        request=DclRolesInput,
        responses={200: envelope(s.Libre)},
        errors_=(404, 422),
    )
    def put(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR)
        return ok(communautes.set_roles(eglise, validate(DclRolesInput, request.data)["roles"], self.auth.user_id))


class AmbassadeursView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclAmbassadeurs",
        summary="Désigner ou révoquer l'Ambassadeur GCL",
        description=(
            "PASTEUR uniquement (J9). Titulaire et suppléant ; membre validé de la communauté et identité vérifiée (422) ; null : révocation."
        ),
        parameters=[ID],
        request=DclAmbassadeursInput,
        responses={200: envelope(s.Libre)},
        errors_=(404, 422),
    )
    def put(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR)
        data = validate(DclAmbassadeursInput, request.data)
        return ok(communautes.set_ambassadors(eglise, data.get("titulaire_id"), data.get("suppleant_id"), self.auth.user_id))


class CharteView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclAccepterCharte",
        summary="Accepter la charte de l'Ambassadeur GCL",
        description="Ambassadeur désigné : ses droits d'Ambassadeur s'ouvrent après l'acceptation.",
        parameters=[ID],
        request=None,
        responses={200: envelope(s.Libre)},
        errors_=(404,),
    )
    def post(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, id)
        return ok(communautes.accept_charter(eglise, self.auth.user_id))


class CodeView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclRenouvelerCode",
        summary="Renouveler le code de l'Église",
        description="PASTEUR ou AMBASSADEUR. Les membres validés et les demandes en attente ne sont pas touchés (J11).",
        parameters=[ID],
        request=None,
        responses={200: envelope(s.Libre)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        eglise, roles = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR)
        role = RoleEglise.PASTEUR if RoleEglise.PASTEUR in roles else RoleEglise.AMBASSADEUR
        return ok(communautes.renew_code(eglise, self.auth.user_id, role))


class DemandesView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclDemandesValidation",
        summary="Membres à valider (dépôts de projets)",
        description="PASTEUR ou AMBASSADEUR. Fiche du fidèle, titre du projet, délai restant ; demandes hors délai signalées.",
        parameters=[ID, OpenApiParameter("statut", str, enum=StatutDemande.values)],
        responses={200: envelope(s.Libre, many=True)},
        errors_=(404,),
    )
    def get(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR)
        statut = request.query_params.get("statut")
        return ok(projets.church_requests(eglise, statut if statut in StatutDemande.values else None))


class DecisionView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclDecisionDemande",
        summary="Valider ou refuser la qualité de membre",
        description=(
            "PASTEUR ou AMBASSADEUR, jamais pour soi-même ni après une abstention (403). Validé : membre validé, projet SOUMIS ; refusé "
            "(motif obligatoire) : projet rendu en BROUILLON avec le motif. Inscrit au journal avec l'auteur et son rôle (J10)."
        ),
        parameters=[ID, DEMANDE],
        request=DclDecisionInput,
        responses={200: envelope(s.Objet)},
        errors_=(404, 409, 422),
    )
    def post(self, request, id, demande_id):
        eglise, roles = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR)
        data = validate(DclDecisionInput, request.data)
        return ok(projets.decide(eglise, demande_id, self.auth.user_id, roles, data["decision"], data.get("motif_refus") or ""))


class AbstentionView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclAbstention",
        summary="Me déclarer en conflit d'intérêts",
        description="PASTEUR ou AMBASSADEUR : s'abstient pour un proche ; la demande est traitée par un autre responsable.",
        parameters=[ID, DEMANDE],
        request=None,
        responses={200: envelope(s.Libre)},
        errors_=(404,),
    )
    def post(self, request, id, demande_id):
        eglise, roles = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR)
        return ok(projets.abstain(eglise, demande_id, self.auth.user_id, roles))


class LettreView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclLettreRecommandation",
        summary="Lettre de recommandation (PDF)",
        description="PASTEUR ou AMBASSADEUR, après validation ; à signer et cacheter puis verser au dossier.",
        parameters=[ID, DEMANDE],
        responses=PDF,
        errors_=(404, 409),
    )
    def get(self, request, id, demande_id):
        eglise, _ = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR)
        return pdf_response(projets.recommendation_letter(eglise, demande_id, self.auth.user_id), "lettre-recommandation.pdf")


class MembresView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclMembres",
        summary="Inscrits déclarés et membres validés",
        description=(
            "PASTEUR, AMBASSADEUR, REFERENT. Inscrits déclarés en nombres (par "
            "responsabilité et département), membres validés, fidèles à relancer."
        ),
        parameters=[ID],
        responses={200: envelope(s.Libre)},
        errors_=(404,),
    )
    def get(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR, RoleEglise.REFERENT)
        return ok(communautes.members_overview(eglise))


class RetraitView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclRetraitMembre",
        summary="Retirer un membre validé",
        description="PASTEUR ou AMBASSADEUR, avec motif ; soumis à GCL si le membre porte un projet en cours.",
        parameters=[ID, UTILISATEUR],
        request=DclMotifInput,
        responses={200: envelope(s.Objet)},
        errors_=(404,),
    )
    def post(self, request, id, utilisateur_id):
        eglise, roles = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR)
        role = RoleEglise.PASTEUR if RoleEglise.PASTEUR in roles else RoleEglise.AMBASSADEUR
        from applications.services import parse_uuid

        return ok(
            communautes.request_withdrawal(
                eglise, parse_uuid(utilisateur_id), validate(DclMotifInput, request.data)["motif"], self.auth.user_id, role
            )
        )


class EgliseProjetsView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclProjetsEglise",
        summary="Projets de mes fidèles",
        description="Rôles de la communauté sauf membre extérieur. Compteurs par statut ; fiche complète après l'envoi par GCL.",
        parameters=[ID],
        responses={200: envelope(s.Libre)},
        errors_=(404,),
    )
    def get(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR, RoleEglise.REFERENT, RoleEglise.TRESORIER)
        return ok(projets.church_projects(eglise))


class JournalView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclJournalEglise",
        summary="Journal des décisions",
        description=(
            "PASTEUR ou AMBASSADEUR. Chaque décision avec son auteur et son rôle ; récapitulatif hebdomadaire des décisions de l'Ambassadeur."
        ),
        parameters=[ID],
        responses={200: envelope(s.Libre)},
        errors_=(404,),
    )
    def get(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR)
        return ok(communautes.journal_entries(eglise))


class GuideDuMoisView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclGuideDuMois",
        summary="Guide du mois de la communauté",
        description=(
            "Rôles de la communauté. Guide de SA tradition selon le calendrier des thèmes (K3, K4) ; 404 sans guide VALIDE pour ce mois."
        ),
        parameters=[ID],
        responses={200: envelope(s.Ressource)},
        errors_=(404,),
    )
    def get(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, id)
        guide = kit.guide_of_month(eglise.tradition)
        if guide is None:
            raise NotFoundError("Aucun guide validé pour ce mois.")
        return ok(guide)


class EglisePvView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclPvEglise",
        summary="PV de comptage de la communauté",
        description="Rôles de la communauté (sauf Ambassadeur seul) ; le membre extérieur ne voit que les PV qu'il doit signer (H2).",
        parameters=[ID],
        responses={200: envelope(s.Pv, many=True)},
        errors_=(404,),
    )
    def get(self, request, id):
        eglise, roles = access.get_eglise_for(self.auth, id, *collecte.SIGNING_ROLES)
        return ok(collecte.church_pvs(eglise, self.auth.user_id, roles))


class PvCreateView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclSaisirPv",
        summary="Saisir un PV de comptage",
        description=(
            "TRESORIER, le jour de la levée de fonds : une ligne par projet et par devise "
            "(USD, CDF). Un seul PV par levée ; correction par PV rectificatif."
        ),
        request=DclPvInput,
        responses={201: envelope(s.Pv)},
        errors_=(404, 409, 422),
    )
    def post(self, request):
        data = validate(DclPvInput, request.data)
        eglise, _ = access.get_eglise_for(self.auth, data["eglise_id"], RoleEglise.TRESORIER)
        dimanche = collecte.get_dimanche(data["dimanche_id"])
        return ok(collecte.create_pv(eglise, dimanche, data["lignes"], self.auth.user_id), 201)


def _pv_for(auth, pv_id, *roles):
    from applications.services import parse_uuid

    pv = collecte.get_pv(parse_uuid(pv_id))
    eglise, effective = access.get_eglise_for(auth, pv.eglise_id, *roles)
    return pv, effective


class PvSignatureView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclSignerPv",
        summary="Signer un PV de comptage",
        description=(
            "Pasteur, trésorier, référent ou membre extérieur (jamais l'Ambassadeur : J8). Verrouillage automatique à 3 signatures dont "
            "1 membre extérieur (E1, E2) ; un PV verrouillé n'est plus modifiable (409)."
        ),
        parameters=[ID],
        request=None,
        responses={200: envelope(s.Pv)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        from applications.services import parse_uuid

        pv = collecte.get_pv(parse_uuid(id))
        _, roles = access.get_eglise_for(self.auth, pv.eglise_id)
        return ok(collecte.sign_pv(pv, self.auth.user_id, roles))


class PvRectificationView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclRectifierPv",
        summary="PV rectificatif motivé",
        description="TRESORIER. Un PV verrouillé ne se modifie jamais ; le rectificatif, une fois verrouillé, remplace ses montants.",
        parameters=[ID],
        request=DclRectificationInput,
        responses={201: envelope(s.Pv)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        pv, _ = _pv_for(self.auth, id, RoleEglise.TRESORIER)
        data = validate(DclRectificationInput, request.data)
        return ok(collecte.rectify_pv(pv, data["lignes"], data["motif"], self.auth.user_id), 201)


def _church_projet(auth, projet_id, *roles):
    projet = projets.get_projet(projet_id)
    if not projet.eglise_id:
        raise NotFoundError("Projet introuvable.")
    access.get_eglise_for(auth, projet.eglise_id, *roles)
    return projet


class DonsView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclEnregistrerDon",
        summary="Enregistrer un don Mobile Money ou un virement",
        description=(
            "TRESORIER. Le don est ENREGISTRÉ (référence de l'opérateur, montant) : la plateforme ne traite aucun paiement et GCL ne reçoit "
            "rien (E7). Nom et contact du donateur chiffrés, jamais publics sans son accord (E6)."
        ),
        parameters=[ID],
        request=DclDonInput,
        responses={201: envelope(s.Libre)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        projet = _church_projet(self.auth, id, RoleEglise.TRESORIER)
        don = collecte.record_don(projet, validate(DclDonInput, request.data), self.auth.user_id)
        return ok(collecte.don_dict(don, with_identity=True), 201)


class DonsImportView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclImporterReleve",
        summary="Importer un relevé Mobile Money (CSV)",
        description=(
            "TRESORIER. Lignes rattachées par la référence de collecte du projet ; doublons et lignes invalides rejetés avec leur motif."
        ),
        parameters=[ID],
        request=DclImportInput,
        responses={200: envelope(s.Libre)},
        errors_=(404,),
    )
    def post(self, request, id):
        projet = _church_projet(self.auth, id, RoleEglise.TRESORIER)
        return ok(collecte.import_dons(projet, validate(DclImportInput, request.data)["contenu_csv"], self.auth.user_id))


class EgliseDonsView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclDonsEglise",
        summary="Dons enregistrés de la communauté",
        description="PASTEUR ou TRESORIER.",
        parameters=[ID],
        responses={200: envelope(s.Libre, many=True)},
        errors_=(404,),
    )
    def get(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.TRESORIER)
        return ok(collecte.church_dons(eglise))


class TrancheSignatureView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclSignerTranche",
        summary="Signer une tranche",
        description="PASTEUR ou TRESORIER (jamais l'Ambassadeur). 409 si la tranche n'est pas DEBLOCABLE (jalon non attesté : F1).",
        parameters=[ID],
        request=None,
        responses={200: envelope(s.Libre)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        from applications.services import parse_uuid

        return ok(projets.sign_tranche(parse_uuid(id), self.auth))


class TrancheVersementView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclVerserTranche",
        summary="Marquer la tranche comme versée",
        description=(
            "PASTEUR ou TRESORIER, après la double signature (409 sinon : F3). Versement depuis le Fonds des Bâtisseurs, jamais par GCL."
        ),
        parameters=[ID],
        request=None,
        responses={200: envelope(s.Libre)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        from applications.services import parse_uuid

        return ok(projets.pay_tranche(parse_uuid(id), self.auth))


class PresenceView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclPresenceSession",
        summary="Enregistrer une présence à la Session",
        description=(
            "Rôle de la communauté hôte (ou participante à une levée de fonds). Scan du QR code "
            "du fidèle ; 403 QR_INVALIDE (D2) ; un fidèle compte une fois (D3)."
        ),
        parameters=[ID],
        request=DclPresenceInput,
        responses={201: envelope(s.Libre)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        from applications.services import parse_uuid

        data = validate(DclPresenceInput, request.data)
        # Un role effectif est exige : l'Ambassadeur qui n'a pas accepte la charte n'enregistre aucune presence (403).
        eglise, _ = access.get_eglise_for(self.auth, data["eglise_id"], *RoleEglise.values)
        dimanche = collecte.get_dimanche(parse_uuid(id))
        return ok(collecte.record_presence(dimanche, eglise, data["qr_code"], self.auth.user_id, data.get("inscrit_sur_place", False)), 201)


class RapportsView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclRapports",
        summary="Rapports trimestriels",
        description="Rôles de la communauté (sauf membre extérieur).",
        parameters=[ID],
        responses={200: envelope(s.Libre, many=True)},
        errors_=(404,),
    )
    def get(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR, RoleEglise.REFERENT, RoleEglise.TRESORIER)
        return ok([tableaux.report_dict(r) for r in eglise.rapports.all()])

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclGenererRapport",
        summary="Générer le rapport trimestriel",
        description="PASTEUR ou AMBASSADEUR. Indicateurs calculés par la plateforme.",
        parameters=[ID],
        request=DclRapportInput,
        responses={201: envelope(s.Libre)},
        errors_=(404,),
    )
    def post(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR)
        return ok(tableaux.generate_report(eglise, validate(DclRapportInput, request.data)["trimestre"]), 201)


class RapportAffichageView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_COMMUNAUTE,
        operation_id="dclConfirmerAffichage",
        summary="Confirmer l'affichage du rapport",
        description="PASTEUR.",
        parameters=[ID, RAPPORT],
        request=None,
        responses={200: envelope(s.Libre)},
        errors_=(404, 409),
    )
    def post(self, request, id, rapport_id):
        eglise, _ = access.get_eglise_for(self.auth, id, RoleEglise.PASTEUR)
        from applications.services import parse_uuid

        return ok(tableaux.confirm_display(eglise, parse_uuid(rapport_id), self.auth.user_id))


# =============================================================================================================
# Kit (lecture par les communautes et les fideles)
# =============================================================================================================


def _kit_audience(auth) -> tuple[set[str], bool]:
    """Traditions visibles et acces « communaute » (contenu complet, modeles) ; fidele : version courte."""
    if auth.has(access.KIT_READ):
        return set(Tradition.values), True
    church = set(Eglise.objects.filter(roles__user_id=auth.user_id, roles__revoque_le__isnull=True).values_list("tradition", flat=True))
    if church:
        return church, True
    declaration = fideles.active_declaration(auth.user_id)
    if declaration:
        return {declaration.tradition}, False
    raise ForbiddenError("Bibliothèque réservée aux communautés partenaires et aux fidèles inscrits.")


class RessourcesView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclRessources",
        summary="Bibliothèque du Kit Foi et Prospérité",
        description=(
            "Ressources VALIDE uniquement (K1), communes incluses ; communautés : contenu complet et modèles de leur tradition ; fidèles : "
            "version courte des guides (titre, références, idée centrale, thème de la Session : K5) et kit commun ouvert au fidèle."
        ),
        parameters=[
            TRADITION_Q,
            OpenApiParameter("categorie", str, enum=CategorieRessource.values),
            OpenApiParameter("mois_cycle", int),
        ],
        responses={200: envelope(s.Ressource, many=True)},
    )
    def get(self, request):
        traditions, community = _kit_audience(self.auth)
        qp = request.query_params
        filters = {
            "tradition": _tradition(qp.get("tradition")),
            "categorie": qp.get("categorie") if qp.get("categorie") in CategorieRessource.values else None,
        }
        if (qp.get("mois_cycle") or "").isdigit():
            filters["mois_cycle"] = int(qp["mois_cycle"])
        return ok(kit.visible_list(traditions=traditions, community=community, filters=filters))


class RessourceDetailView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclRessource",
        summary="Détail d'une ressource",
        description="Contenu complet pour la communauté ; version courte pour le fidèle. Consultation enregistrée (K9).",
        parameters=[ID],
        responses={200: envelope(s.Ressource)},
        errors_=(404,),
    )
    def get(self, request, id):
        traditions, community = _kit_audience(self.auth)
        r = kit.get(id)
        visible = kit.visible_list(traditions=traditions, community=community, filters={})
        match = next((x for x in visible if x["id"] == j(r.id)), None)
        if match is None:
            raise NotFoundError("Ressource introuvable.")
        kit.record_usage(r, ActionUsage.CONSULTATION, self.auth.user_id)
        return ok(match)


class RessourceUsageView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclUsageRessource",
        summary="Enregistrer un partage WhatsApp ou une consultation",
        description="Indicateur d'usage du kit (K9).",
        parameters=[ID],
        request=DclUsageInput,
        responses={201: envelope(s.Objet)},
        errors_=(404,),
    )
    def post(self, request, id):
        _kit_audience(self.auth)
        r = kit.get(id)
        data = validate(DclUsageInput, request.data)
        eglise_id = None
        if data.get("eglise_id"):
            eglise, _ = access.get_eglise_for(self.auth, data["eglise_id"])
            eglise_id = eglise.id
        kit.record_usage(r, data["action"], self.auth.user_id, eglise_id)
        return ok({"id": j(r.id), "statut": "ENREGISTRE"}, 201)


class ModelePdfView(DclView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclModelePdf",
        summary="Modèle pré-rempli pour la communauté (PDF)",
        description=(
            "Rôles de la communauté. Nom, Ambassadeur, prochaine date ; le code de la communauté "
            "n'apparaît jamais sur l'affiche (K7). Téléchargement enregistré (K9)."
        ),
        parameters=[ID, OpenApiParameter("eglise_id", OpenApiTypes.UUID, required=True)],
        responses=PDF,
        errors_=(404,),
    )
    def get(self, request, id):
        eglise, _ = access.get_eglise_for(self.auth, request.query_params.get("eglise_id") or request.query_params.get("egliseId"))
        r = kit.get(id)
        return pdf_response(kit.model_pdf(r, eglise, self.auth.user_id), f"{r.code.lower()}.pdf")


# =============================================================================================================
# Back-office GCL
# =============================================================================================================


class GclView(DclInternalView):
    required_permission = access.GCL


class GclEglisesView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclGclEglises",
        summary="Administration des communautés",
        description="`dcl:gcl`. Demandes EN_ATTENTE, communautés actives, suspendues ou retirées.",
        parameters=[OpenApiParameter("statut", str, enum=StatutEglise.values), TRADITION_Q, OpenApiParameter("q", str)],
        responses={200: envelope(s.EgliseResume, many=True)},
    )
    def get(self, request):
        qp = request.query_params
        return ok(
            communautes.gcl_list(
                qp.get("statut") if qp.get("statut") in StatutEglise.values else None, _tradition(qp.get("tradition")), qp.get("q")
            )
        )


class GclEgliseDetailView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclGclEglise",
        summary="Fiche d'une communauté (vérification)",
        description="`dcl:gcl`. Contacts déclarés et compte « Fonds des Bâtisseurs » déchiffrés pour la vérification.",
        parameters=[ID],
        responses={200: envelope(s.EgliseDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        from applications.services import parse_uuid

        eglise = Eglise.objects.filter(id=parse_uuid(id)).first() if parse_uuid(id) else None
        if eglise is None:
            raise NotFoundError("Communauté introuvable.")
        return ok(communautes.eglise_detail(eglise, set(), gcl=True))


class ActivationView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclActivationEglise",
        summary="Activer, suspendre ou retirer une communauté",
        description=(
            "`dcl:gcl`. L'activation attribue le code (ex. FP-DIM-KIN-0042) et notifie le "
            "pasteur ; une communauté suspendue ne reçoit plus de fiches (A4)."
        ),
        parameters=[ID],
        request=DclActivationInput,
        responses={200: envelope(s.EgliseDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        from applications.services import parse_uuid

        data = validate(DclActivationInput, request.data)
        return ok(communautes.set_status(parse_uuid(id), data["statut"], data.get("motif") or "", self.auth.user_id))


class GclProjetsView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclGclProjets",
        summary="File d'étude des projets",
        description="`dcl:gcl`. Filtres : statut, communauté, ville, secteur, trimestre ; alerte J-10 sur les projets soumis non étudiés.",
        parameters=[
            OpenApiParameter("statut", str, enum=StatutProjet.values),
            OpenApiParameter("eglise", OpenApiTypes.UUID),
            OpenApiParameter("ville", str),
            OpenApiParameter("secteur", str),
            OpenApiParameter("trimestre", str),
        ],
        responses={200: envelope(s.ProjetResume, many=True)},
    )
    def get(self, request):
        qp = request.query_params
        filters = {k: qp.get(k) for k in ("statut", "eglise", "ville", "secteur", "trimestre")}
        if filters["statut"] not in StatutProjet.values:
            filters["statut"] = None
        from applications.services import parse_uuid

        filters["eglise"] = parse_uuid(filters["eglise"]) if filters["eglise"] else None
        return ok(projets.gcl_queue(filters))


class StatutView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclStatutProjet",
        summary="Faire avancer le statut",
        description=(
            "`dcl:gcl`. Transitions contrôlées (409 sinon) ; MATURE exige les conditions de maturité paramétrées (F5). Historique écrit (B5)."
        ),
        parameters=[ID],
        request=DclStatutInput,
        responses={200: envelope(s.Projet)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(DclStatutInput, request.data)
        return ok(projets.gcl_transition(projets.get_projet(id), data["vers"], data.get("motif") or "", self.auth.user_id))


class AvisView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclAvisGcl",
        summary="Avis écrit de GCL",
        description=(
            "`dcl:gcl`. VALIDE (absence de prête-nom, montant cible, postes budgétaires, "
            "tranches et jalons) ou A_RETRAVAILLER (retour motivé : B3)."
        ),
        parameters=[ID],
        request=DclAvisInput,
        responses={201: envelope(s.Projet)},
        errors_=(404, 409, 422),
    )
    def post(self, request, id):
        return ok(projets.give_opinion(projets.get_projet(id), validate(DclAvisInput, request.data), self.auth.user_id), 201)


class EnvoiView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclEnvoiEglise",
        summary="Envoyer la fiche-projet à la communauté",
        description=(
            "`dcl:gcl`. Projet VALIDE uniquement (409 : B2) ; référence de collecte et trimestre attribués selon la date de clôture (B4)."
        ),
        parameters=[ID],
        request=None,
        responses={200: envelope(s.Projet)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return ok(projets.send_to_church(projets.get_projet(id), self.auth.user_id))


class MentorView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclMentor",
        summary="Attribuer le mentor",
        description="`dcl:gcl`.",
        parameters=[ID],
        request=DclMentorInput,
        responses={200: envelope(s.Libre)},
        errors_=(404, 422),
    )
    def post(self, request, id):
        return ok(projets.set_mentor(projets.get_projet(id), validate(DclMentorInput, request.data).get("email")))


class MaturiteView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclMaturite",
        summary="Conditions de maturité vérifiées",
        description="`dcl:gcl`. Conditions paramétrées (`conditionsMaturite`).",
        parameters=[ID],
        request=DclMaturiteInput,
        responses={200: envelope(s.Libre, many=True)},
        errors_=(404,),
    )
    def put(self, request, id):
        return ok(projets.set_maturity(projets.get_projet(id), validate(DclMaturiteInput, request.data)["conditions"], self.auth.user_id))


class EmploisView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclEmplois",
        summary="Emplois déclarés (trimestre)",
        description="`dcl:gcl`.",
        parameters=[ID],
        request=DclEmploisInput,
        responses={200: envelope(s.Libre)},
        errors_=(404,),
    )
    def post(self, request, id):
        data = validate(DclEmploisInput, request.data)
        return ok(projets.declare_jobs(projets.get_projet(id), data["periode"], data["emplois"]))


class AccompagnementView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclAccompagnement",
        summary="Suivi de l'accompagnement",
        description="`dcl:gcl`. Prochain jalon, échéance, retard en jours, mentor.",
        responses={200: envelope(s.Libre, many=True)},
    )
    def get(self, request):
        return ok(projets.accompaniment_board())


class AttestationJalonView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclAttesterJalon",
        summary="Attester un jalon",
        description="`dcl:gcl`. Rend la tranche liée DEBLOCABLE (F2) ; M12 : Attestation GCL valide du porteur exigée (422 : F4).",
        parameters=[ID],
        request=DclAttestationInput,
        responses={200: envelope(s.Libre)},
        errors_=(404, 409, 422),
    )
    def post(self, request, id):
        from applications.services import parse_uuid

        return ok(projets.attest_milestone(parse_uuid(id), validate(DclAttestationInput, request.data), self.auth.user_id))


class GclFidelesView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclGclFideles",
        summary="Fidèles inscrits",
        description="`dcl:gcl`. Vérification de l'identité (palier 2).",
        parameters=[OpenApiParameter("q", str), OpenApiParameter("identite", str, enum=["a_verifier", "verifiee"])],
        responses={200: envelope(s.Libre, many=True)},
    )
    def get(self, request):
        return ok(fideles.gcl_fideles(request.query_params.get("q"), request.query_params.get("identite")))


class IdentiteView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclVerifierIdentite",
        summary="Vérification de l'identité (palier 2)",
        description="`dcl:gcl`. Pièce d'identité contrôlée par GCL ; requise pour déposer un projet et pour être Ambassadeur.",
        parameters=[UTILISATEUR],
        request=DclIdentiteVerifInput,
        responses={200: envelope(s.Libre)},
        errors_=(404,),
    )
    def post(self, request, utilisateur_id):
        from applications.services import parse_uuid

        return ok(
            fideles.verify_identity(parse_uuid(utilisateur_id), validate(DclIdentiteVerifInput, request.data)["verifiee"], self.auth.user_id)
        )


class ExportView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclExportDonnees",
        summary="Export des données personnelles d'un fidèle",
        description="`dcl:gcl`. Sur demande adressée à protection.donnees@generationcontenulocal.cd (H4) ; journalisé.",
        parameters=[UTILISATEUR],
        responses={200: envelope(s.Libre)},
        errors_=(404,),
    )
    def get(self, request, utilisateur_id):
        from applications.services import parse_uuid

        return ok(fideles.export_personal_data(parse_uuid(utilisateur_id), self.auth.user_id))


class RetraitsView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclGclRetraits",
        summary="Retraits de membres soumis à GCL",
        description="`dcl:gcl`.",
        responses={200: envelope(s.Libre, many=True)},
    )
    def get(self, request):
        return ok(communautes.gcl_withdrawals())


class RetraitDecisionView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclDecisionRetrait",
        summary="Décider d'un retrait",
        description="`dcl:gcl`.",
        parameters=[ID],
        request=DclRetraitDecisionInput,
        responses={200: envelope(s.Objet)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        from applications.services import parse_uuid

        return ok(communautes.decide_withdrawal(parse_uuid(id), validate(DclRetraitDecisionInput, request.data)["appliquer"], self.auth.user_id))


class GclSignalementsView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclGclSignalements",
        summary="Signalements",
        description="`dcl:gcl`. Tickets « Signaler un abus » (H3).",
        responses={200: envelope(s.Libre, many=True)},
    )
    def get(self, request):
        return ok(tableaux.signalements())


class GclSignalementView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclTraiterSignalement",
        summary="Traiter un signalement",
        description="`dcl:gcl`.",
        parameters=[ID],
        request=DclSignalementUpdateInput,
        responses={200: envelope(s.Objet)},
        errors_=(404,),
    )
    def patch(self, request, id):
        from applications.services import parse_uuid

        data = validate(DclSignalementUpdateInput, request.data)
        return ok(tableaux.update_signalement(parse_uuid(id), data["statut"], data.get("note") or "", self.auth.user_id))


class IndicateursView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclIndicateurs",
        summary="Suivi-évaluation",
        description="`dcl:gcl`. Indicateurs du TDR ; `export=csv` pour l'export CSV.",
        parameters=[OpenApiParameter("export", str, enum=["csv"])],
        responses={200: envelope(s.Libre), (200, "text/csv"): OpenApiResponse(OpenApiTypes.STR, description="CSV.")},
    )
    def get(self, request):
        if request.query_params.get("export") == "csv":
            response = HttpResponse(tableaux.indicators_csv(), content_type="text/csv; charset=utf-8")
            response["Content-Disposition"] = 'attachment; filename="foi-et-prosperite-indicateurs.csv"'
            return response
        return ok(tableaux.indicators())


class GclDimanchesView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclPlanifierDimanche",
        summary="Planifier un rendez-vous",
        description="`dcl:gcl`. Date calculée (dernier jour de culte du mois selon la tradition) ; communauté hôte, thème, mois du cycle.",
        request=DclDimancheInput,
        responses={201: envelope(s.Dimanche)},
        errors_=(422,),
    )
    def post(self, request):
        return ok(collecte.plan_dimanche(validate(DclDimancheInput, request.data)), 201)


class GclDepartementsView(GclView):
    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclDepartementGerer",
        summary="Ajouter ou désactiver un département",
        description="`dcl:gcl`. Listes de départements par tradition.",
        request=DclDepartementInput,
        responses={200: envelope(s.Departement)},
    )
    def post(self, request):
        data = validate(DclDepartementInput, request.data)
        d, _ = DepartementRef.objects.update_or_create(
            tradition=data["tradition"], libelle=data["libelle"].strip(), defaults={"actif": data.get("actif", True)}
        )
        return ok({"id": j(d.id), "tradition": d.tradition, "libelle": d.libelle})


class CycleView(DclInternalView):
    required_permission = access.KIT_READ

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclCycle",
        summary="Calendrier des thèmes",
        description="`dcl:kit-read`. Mois civil -> mois du cycle, par tradition.",
        parameters=[TRADITION_Q, OpenApiParameter("annee", int)],
        responses={200: envelope(s.Libre, many=True)},
    )
    def get(self, request):
        annee = request.query_params.get("annee")
        return ok(kit.cycle(_tradition(request.query_params.get("tradition")), int(annee) if (annee or "").isdigit() else None))

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclFixerCycle",
        summary="Fixer le calendrier des thèmes",
        description="`dcl:gcl`. Toutes les communautés d'une tradition traitent le même thème le même mois.",
        request=DclCycleInput,
        responses={200: envelope(s.Libre, many=True)},
    )
    def put(self, request):
        assert_permission(self.auth, access.GCL)
        return ok(kit.set_cycle(validate(DclCycleInput, request.data)["entrees"]))


class GclRessourcesView(DclInternalView):
    required_permission = access.KIT_READ

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclGclRessources",
        summary="Bibliothèque (back-office)",
        description="`dcl:kit-read`. Toutes les versions ; filtres catégorie, tradition, mois du cycle, statut (« À valider »).",
        parameters=[
            OpenApiParameter("categorie", str, enum=CategorieRessource.values),
            TRADITION_Q,
            OpenApiParameter("mois_cycle", int),
            OpenApiParameter("statut", str, enum=StatutRessource.values),
        ],
        responses={200: envelope(s.Ressource, many=True)},
    )
    def get(self, request):
        qp = request.query_params
        return ok(kit.back_office_list({k: qp.get(k) for k in ("categorie", "tradition", "mois_cycle", "statut") if qp.get(k)}))

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclCreerRessource",
        summary="Créer une ressource (brouillon)",
        description="`dcl:gcl`. Contenu chargé par l'équipe éditoriale (jamais codé en dur) ; nouvelle version si le code existe.",
        request=DclRessourceInput,
        responses={201: envelope(s.Ressource)},
    )
    def post(self, request):
        assert_permission(self.auth, access.GCL)
        return ok(kit.create(validate(DclRessourceInput, request.data), self.auth.user_id), 201)


class GclRessourceView(DclInternalView):
    required_permission = access.GCL

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclModifierRessource",
        summary="Modifier une ressource",
        description=(
            "`dcl:gcl`. Une ressource VALIDE n'est jamais modifiée : une nouvelle version "
            "A_VALIDER est créée ; l'ancienne reste visible jusqu'à sa validation."
        ),
        parameters=[ID],
        request=DclRessourceUpdateInput,
        responses={200: envelope(s.Ressource)},
        errors_=(404,),
    )
    def patch(self, request, id):
        return ok(kit.update(kit.get(id), validate(DclRessourceUpdateInput, request.data), self.auth.user_id))


class ValidationRessourceView(DclInternalView):
    required_permission = access.KIT_READ

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclValiderRessource",
        summary="Changer le statut d'une ressource",
        description=(
            "`dcl:kit-read`. A_VALIDER, VALIDE (équipe GCL), ARCHIVE ; la version VALIDE précédente passe ARCHIVE (K8). Guide du Vendredi : "
            "validation religieuse enregistrée exigée (422 : K2), case réservée au validateur religieux (403)."
        ),
        parameters=[ID],
        request=DclValidationInput,
        responses={200: envelope(s.Ressource)},
        errors_=(404, 409, 422),
    )
    def post(self, request, id):
        data = validate(DclValidationInput, request.data)
        return ok(
            kit.set_status(kit.get(id), data["statut"], data.get("validation_religieuse", False), data.get("commentaire") or "", self.auth)
        )


class KitStatsView(DclInternalView):
    required_permission = access.KIT_READ

    @api_doc(
        tag=s.TAG_KIT,
        operation_id="dclStatistiquesKit",
        summary="Statistiques d'usage du kit",
        description="`dcl:kit-read`. Consultations, téléchargements et partages, par tradition.",
        responses={200: envelope(s.Libre)},
    )
    def get(self, request):
        return ok(kit.usage_stats())


class ParametresView(DclInternalView):
    required_permission = access.GCL

    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclParametres",
        summary="Paramètres du module",
        description=(
            "`dcl:gcl`. Points ouverts du pack (délais, options, horaire du Sabbat, nom du "
            "Prix, devise, conditions de maturité) et valeurs par défaut."
        ),
        responses={200: envelope(s.Parametre, many=True)},
    )
    def get(self, request):
        return ok(params.describe())

    @api_doc(
        tag=s.TAG_GCL,
        operation_id="dclModifierParametres",
        summary="Modifier les paramètres",
        description="`dcl:configure` (administrateur GCL), sans redéploiement ; journalisé.",
        request=DclParametresInput,
        responses={200: envelope(s.Parametre, many=True)},
        errors_=(404,),
    )
    def put(self, request):
        assert_permission(self.auth, access.CONFIGURE)
        values = validate(DclParametresInput, request.data)["valeurs"]
        if not isinstance(values, dict):
            from core.errors import ValidationError

            raise ValidationError("Objet attendu.")
        return ok(params.set_values(values, self.auth.user_id))


class EditionsView(DclInternalView):
    required_permission = access.PRIX_READ

    @api_doc(
        tag=s.TAG_PRIX,
        operation_id="dclEditionsPrix",
        summary="Règles du Prix par édition",
        description="`dcl:prix-read`.",
        responses={200: envelope(s.Libre, many=True)},
    )
    def get(self, request):
        return ok(prix.editions())

    @api_doc(
        tag=s.TAG_PRIX,
        operation_id="dclFixerEdition",
        summary="Fixer la règle d'une édition",
        description="`dcl:configure`. Critère (fidèles inscrits, entreprises créées), date d'arrêt, seuil du sondage.",
        request=DclEditionInput,
        responses={200: envelope(s.Libre, many=True)},
    )
    def put(self, request):
        assert_permission(self.auth, access.CONFIGURE)
        return ok(prix.set_edition(validate(DclEditionInput, request.data)))


class ClassementView(DclInternalView):
    required_permission = access.PRIX_READ

    @api_doc(
        tag=s.TAG_PRIX,
        operation_id="dclClassementPrix",
        summary="Classement du Prix du Bon Berger",
        description=(
            "`dcl:prix-read` (jury indépendant, suivi-évaluation). Calculé uniquement à partir des données de la "
            "plateforme, un classement par sous-entrée (G3) ; aucune saisie manuelle du score (G6)."
        ),
        parameters=[EDITION, TRADITION_Q],
        responses={200: envelope(s.Classement)},
        errors_=(404,),
    )
    def get(self, request, edition):
        return ok(prix.ranking(_edition(edition), _tradition(request.query_params.get("tradition"))))


class TemoignagesView(DclInternalView):
    required_permission = access.PRIX_TEMOIGNAGES

    @api_doc(
        tag=s.TAG_PRIX,
        operation_id="dclTemoignagesPrix",
        summary="Témoignages des fidèles (désignations)",
        description=(
            "`dcl:prix-temoignages` (Comité du Prix). Réponses des fidèles aux trois questions, par communauté et par "
            "responsable désigné, sans l'identité de leurs auteurs ; lecture journalisée."
        ),
        parameters=[EDITION, TRADITION_Q],
        responses={200: envelope(s.Temoignages)},
        errors_=(404,),
    )
    def get(self, request, edition):
        return ok(designation.testimonies(_edition(edition), _tradition(request.query_params.get("tradition")), self.auth.user_id))


class SondageView(GclView):
    @api_doc(
        tag=s.TAG_PRIX,
        operation_id="dclSondagePrix",
        summary="Résultat du sondage de contrôle",
        description="`dcl:gcl`. Au-delà du seuil de cas non confirmés, la communauté est retirée du classement de l'édition (G5).",
        parameters=[EDITION],
        request=DclSondageInput,
        responses={200: envelope(s.Classement)},
        errors_=(404,),
    )
    def post(self, request, edition):
        data = validate(DclSondageInput, request.data)
        return ok(
            prix.record_survey(
                _edition(edition),
                data["eglise_id"],
                data["echantillon"],
                data["non_confirmes"],
                data.get("commentaire") or "",
                self.auth.user_id,
            )
        )
