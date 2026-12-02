"""
Routes /api/v1 du Lot 1 : validation en ligne, proposition de sujets, verification et administration du catalogue.

Toutes heritent de `sujets.api.SujetsView` : 404 `SUJETS_DISABLED` tant que `SUJETS_ENABLED` est faux, avant toute
authentification. Chaque action est verifiee cote serveur (`sujets.access`, `sujets.validation`), en plus de la
permission generique de la vue.

Espace du donneur d'ordre et de l'institution (`sujet:validate`, `sujet:institution-validate`) :
  POST /sujets/{code}/validation/ouverture       affichage du cahier complet (horodate) et contexte du formulaire
  PUT  /sujets/{code}/validation/brouillon       brouillon enregistre automatiquement
  POST /sujets/{code}/validation                 envoi (questionnaire GCL-VAL-CDC-2026-01, blocs A a F)
  POST /sujets/{code}/validation-institutionnelle accorder ou refuser, avec motif
  GET  /sujets/espace/a-valider                  rubrique « Sujets à valider » (filtres, elargir)
  GET  /sujets/espace/institution                sujets a validation institutionnelle du domaine de l'institution
  POST /sujets/espace/validation-groupee         avis global sur plusieurs sujets
  GET  /sujets/espace/mes-validations            « Mes validations et mes sujets »
  GET  /sujets/espace/validations/{id}           et POST .../complement, .../lettre/code, .../lettre ; GET .../lettre/pdf
  POST /sujets/espace/confirmations/{id}/ouverture et POST /sujets/espace/confirmations/{id}
  GET  /sujets/espace/proches, /sujets/espace/secteur, /sujets/espace/questionnaire
  POST /sujets/espace/propositions ; GET /sujets/espace/propositions/{code} ; POST .../ajustements
Public : GET /sujets/{code}/indicateurs (compteurs, sans donnee confidentielle).
Administration : GET /admin/sujets, GET /admin/sujets/{code}/fiche, POST /admin/sujets/{code}/publication,
  POST /admin/sujets/{code}/versions, GET et POST /admin/sujets/{code}/relance, file de verification
  (/admin/sujets/verification/validations, /propositions, /verrous).
"""

from __future__ import annotations

from django.db.models import Count, Q
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from contact.inputs import StrictSerializer, text
from core.audit import write_audit_log
from core.errors import ForbiddenError, NotFoundError
from core.openapi import api_doc, doc_serializer, envelope
from core.serialization import to_json_value
from core.validators import validate
from sujets import access, administration, letters, notify, presenters, proposals, workflow
from sujets import validation as val
from sujets.api import LIST_FILTERS, MAX_PAGE_SIZE, PublicSujetsView, SujetsView, _bool, _int
from sujets.models import (
    DecisionVerification,
    PropositionStatut,
    ReponseConfirmation,
    Sujet,
    SujetHistorique,
    SujetProblemLink,
    TypeValidation,
    Validation,
    VersionAConfirmer,
)
from sujets.routing import responsable_for

TAG = "Sujets (validation)"
TAG_ADMIN = "Sujets (administration)"
CODE = OpenApiParameter("code", OpenApiTypes.STR, OpenApiParameter.PATH, description="Code du sujet (ex. MPE-MIN-01).")
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
PROBLEM = OpenApiParameter("problemId", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la problématique (verrou).")
PDF_RESPONSE = {(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier PDF.")}

# --- Entrees ----------------------------------------------------------------------------------------------------------


def _opt(n: int):
    return text(n, required=False)


def _choice(choices, **kw):
    return serializers.ChoiceField(choices=list(choices), **kw)


class SujetMpmeInput(StrictSerializer):
    nom = text(200)
    province = _opt(60)
    contact = _opt(200)


class _SujetReponses(StrictSerializer):
    q2 = _opt(3000)
    q3 = _choice(val.Q3, required=False, allow_blank=True)
    q5 = _opt(5000)
    q6 = _opt(3000)
    q7 = _opt(500)
    q8 = _opt(500)
    q9 = _opt(500)
    q10 = _opt(500)
    q11 = _opt(3000)
    q12 = _choice(val.Q12, required=False, allow_blank=True)
    q12_autre = _opt(200)
    q13 = serializers.ListField(child=_choice(val.Q13), required=False, max_length=7)
    q13_autre = _opt(200)
    q14 = serializers.ListField(child=_choice(val.Q14), required=False, max_length=7)
    q15 = SujetMpmeInput(many=True, required=False, max_length=10)
    q15_relations = _opt(2000)
    commentaires = _opt(3000)
    contact_telephone = _opt(30)
    contact_courriel = serializers.EmailField(required=False, allow_blank=True)


class SujetValidationInput(_SujetReponses):
    version_id = serializers.UUIDField()
    affichage_id = serializers.UUIDField(help_text="Affichage du cahier renvoyé par `POST .../validation/ouverture`.")
    avis = _choice(val.AVIS_DONNEUR_ORDRE)
    q1 = _choice(val.Q1)
    q4 = _choice(val.Q4)
    nom_autorise = serializers.BooleanField(default=False)
    absence_conflit = serializers.BooleanField(help_text="Déclaration d'absence de conflit d'intérêts ; `false` : validation refusée (409).")
    societes_groupe = serializers.ListField(child=serializers.CharField(max_length=200), required=False, max_length=20)
    engagement_accepte = serializers.BooleanField(default=False, help_text="Obligatoire (vrai) pour un avis favorable.")
    signataire_nom = text(200)
    signataire_fonction = text(200)


class SujetInstitutionInput(StrictSerializer):
    version_id = serializers.UUIDField()
    affichage_id = serializers.UUIDField()
    avis = _choice(val.AVIS_INSTITUTION)
    motif = text(3000, min_length=3)
    fondement = _opt(1000)
    nom_autorise = serializers.BooleanField(default=False)
    absence_conflit = serializers.BooleanField()
    engagement_accepte = serializers.BooleanField(default=False)
    signataire_nom = text(200)
    signataire_fonction = text(200)


class SujetBrouillonInput(_SujetReponses):
    type = _choice([TypeValidation.DONNEUR_ORDRE, TypeValidation.INSTITUTIONNELLE], default=TypeValidation.DONNEUR_ORDRE)
    avis = serializers.CharField(required=False, allow_blank=True, max_length=28)
    q1 = _choice(val.Q1, required=False, allow_blank=True)
    q4 = _choice(val.Q4, required=False, allow_blank=True)
    motif = _opt(3000)
    fondement = _opt(1000)
    nom_autorise = serializers.BooleanField(required=False)
    signataire_nom = _opt(200)
    signataire_fonction = _opt(200)


class SujetOuvertureInput(StrictSerializer):
    type = _choice([TypeValidation.DONNEUR_ORDRE, TypeValidation.INSTITUTIONNELLE], default=TypeValidation.DONNEUR_ORDRE)


class SujetGroupItemInput(StrictSerializer):
    code = serializers.CharField(max_length=40)
    version_id = serializers.UUIDField()
    affichage_id = serializers.UUIDField()
    avis = _choice(val.AVIS_DONNEUR_ORDRE)
    q1 = _choice(val.Q1)
    q4 = _choice(val.Q4)


class SujetGroupInput(StrictSerializer):
    items = SujetGroupItemInput(many=True, min_length=1, max_length=50)
    nom_autorise = serializers.BooleanField(default=False)
    absence_conflit = serializers.BooleanField()
    societes_groupe = serializers.ListField(child=serializers.CharField(max_length=200), required=False, max_length=20)
    engagement_accepte = serializers.BooleanField(default=False)
    signataire_nom = text(200)
    signataire_fonction = text(200)


class SujetComplementInput(_SujetReponses):
    pass


class SujetConfirmationInput(StrictSerializer):
    reponse = _choice([ReponseConfirmation.ACCEPTEE, ReponseConfirmation.REFUSEE])
    commentaire = _opt(3000)
    affichage_id = serializers.UUIDField()


class SujetCodeInput(StrictSerializer):
    canal = _choice(["EMAIL", "SMS"], default="EMAIL")


class SujetSignatureInput(StrictSerializer):
    signataire_nom = text(200)
    signataire_fonction = text(200)
    confirmation = serializers.BooleanField()
    code = serializers.RegexField(r"^\d{6}$")


class SujetPropositionInput(StrictSerializer):
    titre = text(400, min_length=5)
    problematique = text(5000, min_length=20)
    livrable = text(3000, min_length=10)
    produit_actuel = _opt(3000)
    specifications = _opt(5000)
    province = _opt(60)
    disciplines = _opt(500)
    guichet_code = serializers.CharField(required=False, allow_blank=True, max_length=20)
    nature = _choice(["ETUDE", "PROTOTYPE_PILOTE"], required=False)
    engagements = serializers.ListField(child=_choice(proposals.ENGAGEMENTS_PROPOSES), required=False, max_length=5)
    volume = _opt(500)
    prix = _opt(500)
    anonyme = serializers.BooleanField(default=False)
    absence_conflit = serializers.BooleanField()


class SujetReponseAjustementsInput(StrictSerializer):
    decision = _choice(["ACCEPTER", "REFUSER"])
    commentaire = _opt(2000)


class SujetCahierInput(StrictSerializer):
    titre = serializers.CharField(required=False, max_length=400)
    verrou = serializers.CharField(required=False, allow_blank=True, max_length=10000)
    specifications = serializers.CharField(required=False, allow_blank=True, max_length=10000)
    criteres_trl = serializers.CharField(required=False, allow_blank=True, max_length=10000)
    nomenclature_bom = serializers.CharField(required=False, allow_blank=True, max_length=10000)
    protocole_essai = serializers.CharField(required=False, allow_blank=True, max_length=10000)
    problematique = serializers.CharField(required=False, allow_blank=True, max_length=10000)
    livrable = serializers.CharField(required=False, allow_blank=True, max_length=10000)
    methode_terrain = serializers.CharField(required=False, allow_blank=True, max_length=10000)
    profil_candidats = serializers.CharField(required=False, allow_blank=True, max_length=10000)
    porteurs_admis = serializers.CharField(required=False, allow_blank=True, max_length=10000)


class SujetVersionInput(StrictSerializer):
    cahier = SujetCahierInput()
    changements = text(2000, min_length=3)


class SujetAjustementsInput(StrictSerializer):
    cahier = SujetCahierInput(required=False)
    niveau = _choice(["LEGER", "MOYEN", "LOURD"], required=False)
    nature = _choice(["ETUDE", "PROTOTYPE_PILOTE"], required=False)
    guichet_code = serializers.CharField(required=False, max_length=20)
    province = serializers.CharField(required=False, allow_blank=True, max_length=60)
    message = text(3000, min_length=3)


class SujetDecisionPropositionInput(StrictSerializer):
    decision = _choice(["RECEVABLE", "NON_RECEVABLE"])
    code = serializers.CharField(required=False, allow_blank=True, max_length=40)
    niveau = _choice(["LEGER", "MOYEN", "LOURD"], required=False)
    nature = _choice(["ETUDE", "PROTOTYPE_PILOTE"], required=False)
    guichet_code = serializers.CharField(required=False, max_length=20)
    motif = _opt(3000)


class SujetVerificationInput(StrictSerializer):
    decision = _choice(DecisionVerification.values)
    motif = _opt(3000)


class SujetPublicationInput(StrictSerializer):
    publie = serializers.BooleanField()
    motif = text(1000, min_length=3)


class SujetRelanceInput(StrictSerializer):
    user_ids = serializers.ListField(child=serializers.UUIDField(), required=False, max_length=200, default=list)
    emails = serializers.ListField(child=serializers.EmailField(), required=False, max_length=200, default=list)


class SujetRapprochementInput(StrictSerializer):
    code = serializers.CharField(max_length=40)
    motif = _opt(1000)


class SujetTransformationInput(StrictSerializer):
    code = serializers.CharField(max_length=40)
    titre = _opt(400)
    problematique = _opt(10000)
    specifications = _opt(10000)
    livrable = _opt(10000)
    profil_candidats = _opt(2000)
    guichet_code = serializers.CharField(required=False, allow_blank=True, max_length=20)
    province = _opt(60)
    nature = _choice(["ETUDE", "PROTOTYPE_PILOTE"], required=False)
    niveau = _choice(["LEGER", "MOYEN", "LOURD"], required=False)
    motif = _opt(1000)


# --- Documentation (aucun serializer n'est utilise pour rendre) ------------------------------------------------------

J = serializers.JSONField
Obj = doc_serializer("SujetValidationObject", {"data": J()}, "Objet JSON (voir la description de l'opération).")
ValidationDoc = doc_serializer(
    "SujetValidation",
    {
        "id": serializers.UUIDField(),
        "numero": serializers.CharField(help_text="VAL-2026-000123"),
        "sujet": J(),
        "version": serializers.CharField(),
        "versionCourante": serializers.CharField(allow_null=True),
        "empreinte": serializers.CharField(),
        "afficheLe": serializers.DateTimeField(allow_null=True, help_text="Heure de l'affichage du cahier complet avant l'envoi."),
        "type": serializers.CharField(),
        "avis": serializers.CharField(),
        "avisLabel": serializers.CharField(),
        "origine": serializers.CharField(),
        "creeLe": serializers.DateTimeField(),
        "statutVerification": serializers.CharField(help_text="EN_ATTENTE, CONFIRMEE, PRECISION_DEMANDEE, REJETEE ou REMPLACEE."),
        "verifications": J(),
        "nomAutorise": serializers.BooleanField(),
        "signataireNom": serializers.CharField(),
        "signataireFonction": serializers.CharField(),
        "absenceConflitDeclaree": serializers.BooleanField(),
        "engagementTexte": serializers.CharField(),
        "reponses": J(help_text="Blocs A, B, E, F."),
        "confidentiel": J(
            allow_null=True, help_text="Blocs C et D : valideur, responsable du suivi, comité technique, coordonnateur ; sinon null."
        ),
        "confidentielMasque": serializers.BooleanField(),
        "lettre": J(allow_null=True),
        "lettrePossible": serializers.BooleanField(),
        "invitations": J(),
        "valideur": J(allow_null=True, help_text="Personnel de l'Incubateur seulement."),
    },
)
Accuse = doc_serializer(
    "SujetValidationAccuse",
    {"numero": serializers.CharField(), "message": serializers.CharField(help_text="Texte de doc 2 §9.5."), "validation": ValidationDoc()},
)
Ouverture = doc_serializer(
    "SujetValidationOuverture",
    {
        "sujet": J(),
        "cahier": J(),
        "affichage": J(help_text="{id, versionId, afficheLe} : à renvoyer avec l'envoi."),
        "type": serializers.CharField(),
        "brouillon": J(allow_null=True),
        "engagementTexte": serializers.CharField(),
        "questionnaire": J(),
        "compteVerifie": serializers.BooleanField(),
        "mesValidations": ValidationDoc(many=True),
    },
)
ListeSujets = doc_serializer(
    "SujetEspaceListe",
    {
        "items": J(),
        "total": serializers.IntegerField(),
        "page": serializers.IntegerField(),
        "pageSize": serializers.IntegerField(),
        "routage": serializers.CharField(),
    },
)
Indicateurs = doc_serializer(
    "SujetIndicateurs",
    {
        "validations": serializers.IntegerField(),
        "entreprises": serializers.IntegerField(),
        "institutions": serializers.IntegerField(),
        "mentions": serializers.ListField(child=serializers.CharField()),
        "enVerification": serializers.IntegerField(),
        "mpmeCapables": serializers.IntegerField(allow_null=True),
        "etudiantsInteresses": serializers.IntegerField(allow_null=True),
        "proposition": serializers.CharField(allow_null=True),
        "procedureHorsLigne": serializers.CharField(allow_null=True),
    },
)
Group = doc_serializer("SujetValidationGroupee", {"resultats": J(), "envoyees": serializers.IntegerField()})
Mes = doc_serializer(
    "SujetMesValidations",
    {"validations": ValidationDoc(many=True), "propositions": J(), "verrous": J(), "confirmations": J(), "lettres": J()},
)
Invitation = doc_serializer(
    "SujetVersionAConfirmer",
    {
        "id": serializers.UUIDField(),
        "sujetCode": serializers.CharField(),
        "version": serializers.CharField(),
        "echeance": serializers.DateTimeField(),
        "reponse": serializers.CharField(allow_null=True),
    },
)
Code = doc_serializer(
    "SujetLettreCode",
    {
        "canal": serializers.CharField(),
        "destination": serializers.CharField(),
        "expireDans": serializers.IntegerField(),
        "renvoiDans": serializers.IntegerField(),
    },
)
Lettre = doc_serializer(
    "SujetLettreSignee", {"numero": serializers.CharField(), "signeLe": serializers.DateTimeField(), "empreinte": serializers.CharField()}
)
PropositionDoc = doc_serializer(
    "SujetProposition",
    {
        "code": serializers.CharField(),
        "statut": serializers.CharField(),
        "cahier": J(allow_null=True),
        "sujet": J(),
        "confidentiel": J(allow_null=True),
        "auteur": J(allow_null=True),
        "ajustements": J(allow_null=True),
    },
)
PropositionCree = doc_serializer("SujetPropositionCree", {"proposition": PropositionDoc(), "sujetsProches": J(), "sujetsSecteur": J()})
AdminRow = doc_serializer(
    "SujetAdminLigne",
    {
        "code": serializers.CharField(),
        "statut": serializers.CharField(),
        "phase": serializers.CharField(),
        "validations": serializers.IntegerField(),
        "enAttente": serializers.IntegerField(),
        "versionAConfirmer": serializers.BooleanField(),
        "responsable": serializers.CharField(allow_null=True),
    },
)
AdminList = doc_serializer(
    "SujetAdminListe",
    {
        "items": AdminRow(many=True),
        "total": serializers.IntegerField(),
        "page": serializers.IntegerField(),
        "pageSize": serializers.IntegerField(),
        "parStatut": J(),
    },
)
AdminFiche = doc_serializer(
    "SujetAdminFiche",
    {
        "sujet": J(),
        "versions": J(),
        "historique": J(),
        "validations": ValidationDoc(many=True),
        "proposition": J(allow_null=True),
        "verrous": J(),
        "relances": J(),
        "indicateurs": Indicateurs(),
        "relanceCandidats": J(),
    },
)
Relance = doc_serializer("SujetRelance", {"envoyees": serializers.IntegerField()})
Candidats = doc_serializer(
    "SujetRelanceCandidat",
    {
        "userId": serializers.UUIDField(),
        "fullName": serializers.CharField(),
        "email": serializers.CharField(),
        "motifs": serializers.ListField(child=serializers.CharField()),
    },
)
VersionCree = doc_serializer("SujetVersionCree", {"version": J(), "invitations": serializers.IntegerField()})
Verrou = doc_serializer(
    "SujetVerrou",
    {
        "id": serializers.UUIDField(),
        "title": serializers.CharField(),
        "company": serializers.CharField(),
        "sujets": J(),
        "suggestions": serializers.ListField(child=serializers.CharField()),
    },
)
Lien = doc_serializer("SujetVerrouLien", {"code": serializers.CharField(), "kind": serializers.CharField()})


# --- Espace donneur d'ordre et institution ---------------------------------------------------------------------------


class ActionView(SujetsView):
    """Routes d'action : session obligatoire ; chaque vue declare sa permission, le service verifie l'objet (proprietaire)."""


class OuvertureView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsValidationOuverture",
        summary="Afficher le cahier complet et ouvrir le formulaire de validation",
        description=(
            "Enregistre l'heure de l'affichage du cahier des charges COMPLET de la version courante (condition de l'envoi : "
            "aucune validation sans affichage préalable). Renvoie le cahier, l'affichage, le brouillon, le questionnaire "
            "GCL-VAL-CDC-2026-01 et le texte d'engagement. 409 `SUJET_HORS_LIGNE` (DSEC, procédure hors ligne), "
            "`SUJET_NON_VALIDABLE`, `VALIDATION_INSTITUTIONNELLE_REQUISE`."
        ),
        parameters=[CODE],
        request=SujetOuvertureInput,
        responses={200: envelope(Ouverture)},
        errors_=(403, 404, 409),
    )
    def post(self, request, code):
        data = validate(SujetOuvertureInput, request.data)
        return Response({"data": val.ouvrir(self.auth, code, data["type"])})


class BrouillonView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsValidationBrouillon",
        summary="Enregistrer le brouillon du formulaire",
        description="Enregistrement automatique ; réponses des blocs C et D chiffrées. Supprimé à l'envoi.",
        parameters=[CODE],
        request=SujetBrouillonInput,
        responses={200: envelope(Obj)},
        errors_=(403, 404, 409),
    )
    def put(self, request, code):
        data = dict(validate(SujetBrouillonInput, request.data))
        type_ = data.pop("type")
        return Response({"data": val.enregistrer_brouillon(self.auth, code, type_, data)})


class ValidationSubmitView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsValidationSubmit",
        summary="Valider un sujet (donneur d'ordre)",
        description=(
            "Questionnaire en six blocs (obligatoires : q. 1, q. 4, avis global, déclaration d'absence de conflit d'intérêts, "
            "signataire). Rattachée à la version affichée (409 `VERSION_PERIMEE` si elle n'est plus courante, `CAHIER_NON_AFFICHE` "
            "sans affichage préalable), horodatée, immuable. 409 `CONFLIT_INTERETS`, `VALIDATION_EXISTANTE`. Accusé : texte de doc 2 §9.5."
        ),
        parameters=[CODE],
        request=SujetValidationInput,
        responses={201: envelope(Accuse)},
        errors_=(403, 404, 409),
    )
    def post(self, request, code):
        data = validate(SujetValidationInput, request.data)
        return Response({"data": val.soumettre(self.auth, code, data)}, status=201)


class InstitutionSubmitView(ActionView):
    required_permission = access.INSTITUTION_VALIDATE

    @api_doc(
        tag=TAG,
        operation_id="sujetsValidationInstitutionnelle",
        summary="Accorder ou refuser la validation institutionnelle",
        description="Permission `sujet:institution-validate` ; sujets marqués « validation institutionnelle requise ». Motif obligatoire.",
        parameters=[CODE],
        request=SujetInstitutionInput,
        responses={201: envelope(Accuse)},
        errors_=(403, 404, 409),
    )
    def post(self, request, code):
        data = validate(SujetInstitutionInput, request.data)
        return Response({"data": val.soumettre(self.auth, code, data, type_=TypeValidation.INSTITUTIONNELLE)}, status=201)


class IndicateursView(PublicSujetsView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsIndicateurs",
        summary="Indicateurs publics d'un sujet",
        description=(
            "Validations confirmées (nom seulement avec accord, sinon le secteur), MPME capables et étudiants "
            "intéressés (Lot 2b). Aucune donnée confidentielle."
        ),
        parameters=[CODE],
        responses={200: envelope(Indicateurs)},
        errors_=(404,),
    )
    def get(self, request, code):
        sujet = access.visible_queryset(self.auth).filter(code=code).first()
        if sujet is None:
            raise NotFoundError("Sujet introuvable.")
        return Response({"data": val.indicateurs_publics(sujet)})


def _filtered(qs, p):
    if p.get("q"):
        term = p["q"].strip()[:100]
        qs = qs.filter(Q(code__icontains=term) | Q(version_courante__titre__icontains=term))
    if p.get("guichet"):
        code = p["guichet"].upper()
        qs = qs.filter(guichet__code=code if code.startswith("GCL-") else f"GCL-{code}")
    if p.get("province"):
        qs = qs.filter(Q(province=p["province"]) | Q(province=""))
    for param, field in (
        ("filiere", "filiere"),
        ("niveau", "niveau"),
        ("nature", "nature"),
        ("statut", "statut"),
        ("phase", "phase"),
        ("recueil", "recueil"),
    ):
        if p.get(param):
            qs = qs.filter(**{field: p[param]})
    for param, field in (("institutionRequise", "institution_requise"), ("publie", "publie")):
        value = _bool(p.get(param))
        if value is not None:
            qs = qs.filter(**{field: value})
    return qs


def _page(request, qs, row):
    p = request.query_params
    page, size = _int(p.get("page"), 1), _int(p.get("pageSize"), 25, MAX_PAGE_SIZE)
    total = qs.count()
    rows = list(qs.order_by("code")[(page - 1) * size : page * size])
    return [row(x) for x in rows], total, page, size


def _mine(auth, sujets):
    rows = Validation.objects.filter(user_id=auth.user_id, sujet__in=sujets).prefetch_related("verifications").order_by("cree_le")
    out = {}
    for v in rows:
        out[v.sujet_id] = {"numero": v.numero, "avis": v.avis, "statut_verification": val.statut_verification(v), "type": v.type}
    return out


class AValiderView(ActionView):
    required_permission = access.VALIDATE

    @api_doc(
        tag=TAG,
        operation_id="sujetsAValider",
        summary="Rubrique « Sujets à valider »",
        description=(
            "Sujets proposés selon le profil déclaré (routage du Lot 2a lorsqu'il est livré ; à défaut, guichets du secteur de "
            "la fiche) ; `elargir=true` : tout le catalogue. Filtres du catalogue. Chaque ligne porte la validation de l'appelant."
        ),
        parameters=[*LIST_FILTERS, OpenApiParameter("elargir", bool)],
        responses={200: envelope(ListeSujets)},
    )
    def get(self, request):
        from sujets import routing

        p = request.query_params
        mode = "catalogue"
        base = access.visible_queryset(self.auth).filter(publie=True)
        # Secteur inconnu : catalogue entier plutot qu'une liste vide.
        if not _bool(p.get("elargir")) and routing.secteur_principal(self.auth):
            base, mode = routing.for_principal(self.auth), "secteur"
        qs = _filtered(base.select_related("guichet", "version_courante"), p)
        items, total, page, size = _page(request, qs, presenters.summary)
        mine = _mine(self.auth, [i["id"] for i in items])
        import uuid as _uuid

        for item in items:
            item["ma_validation"] = mine.get(_uuid.UUID(item["id"]))
            item["validable"] = item["statut"] in access.VALIDATION_STATUTS and not item["hors_ligne"]
        return Response({"data": {"items": items, "total": total, "page": page, "page_size": size, "routage": mode}})


class InstitutionListView(ActionView):
    required_permission = access.INSTITUTION_VALIDATE

    @api_doc(
        tag=TAG,
        operation_id="sujetsInstitutionList",
        summary="Sujets à validation institutionnelle de l'institution",
        description=(
            "Sujets marqués « validation institutionnelle requise » du domaine de compétence : institutions désignées sur le sujet "
            "(ou routage du Lot 2a) ; `elargir=true` : tous les sujets marqués."
        ),
        parameters=[*LIST_FILTERS, OpenApiParameter("elargir", bool)],
        responses={200: envelope(ListeSujets)},
    )
    def get(self, request):
        from sujets import routing

        p = request.query_params
        base = access.visible_queryset(self.auth).filter(publie=True, institution_requise=True)
        mode = "catalogue"
        # Aucune designation : tous les sujets marques plutot qu'une liste vide.
        if not _bool(p.get("elargir")):
            designes = routing.for_institution(self.auth)
            if designes.exists():
                base, mode = designes, "designation"
        qs = _filtered(base.select_related("guichet", "version_courante").distinct(), p)
        items, total, page, size = _page(request, qs, presenters.summary)
        mine = _mine(self.auth, [i["id"] for i in items])
        import uuid as _uuid

        for item in items:
            item["ma_validation"] = mine.get(_uuid.UUID(item["id"]))
            item["validable"] = item["statut"] in access.VALIDATION_STATUTS and not item["hors_ligne"]
        return Response({"data": {"items": items, "total": total, "page": page, "page_size": size, "routage": mode}})


class GroupeeView(ActionView):
    required_permission = access.VALIDATE

    @api_doc(
        tag=TAG,
        operation_id="sujetsValidationGroupee",
        summary="Validation groupée (avis global sur plusieurs sujets)",
        description=(
            "Chaque ligne exige l'affichage préalable de son cahier ; chaque ligne devient une validation distincte (résultat par ligne)."
        ),
        request=SujetGroupInput,
        responses={200: envelope(Group)},
    )
    def post(self, request):
        return Response({"data": val.soumettre_groupee(self.auth, validate(SujetGroupInput, request.data))})


class MesValidationsView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsMesValidations",
        summary="Mes validations et mes sujets",
        description=(
            "Historique des validations de l'appelant, sujets proposés, sujets issus de ses verrous, versions à confirmer, lettres d'intérêt."
        ),
        responses={200: envelope(Mes)},
    )
    def get(self, request):
        from sujets.models import LettreInteret, PropositionSujet

        rows = (
            Validation.objects.filter(user_id=self.auth.user_id)
            .select_related("sujet", "version", "sujet__version_courante")
            .prefetch_related("verifications", "complements")
            .order_by("-cree_le")
        )
        invitations = VersionAConfirmer.objects.filter(validation__user_id=self.auth.user_id).select_related(
            "validation", "validation__sujet", "validation__version", "version"
        )
        props = (
            PropositionSujet.objects.filter(auteur_id=self.auth.user_id)
            .select_related("sujet", "sujet__version_courante", "auteur")
            .order_by("-cree_le")
        )
        lettres = LettreInteret.objects.filter(validation__user_id=self.auth.user_id).select_related("validation__sujet")
        return Response(
            {
                "data": {
                    "validations": [val.validation_dict(v, self.auth) for v in rows],
                    "propositions": [proposals.proposition_dict(p, self.auth) for p in props],
                    "verrous": proposals.mes_sujets_lies(self.auth),
                    "confirmations": [val.invitation_dict(i) for i in invitations],
                    "lettres": [
                        {
                            "numero": lt.numero,
                            "validation_id": str(lt.validation_id),
                            "sujet_code": lt.validation.sujet.code,
                            "signe_le": to_json_value(lt.signe_le),
                        }
                        for lt in lettres
                    ],
                }
            }
        )


class MaValidationView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsMaValidation",
        summary="Une de mes validations",
        parameters=[ID],
        responses={200: envelope(ValidationDoc)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": val.get_own(self.auth, id)})


class ComplementView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsValidationComplement",
        summary="Compléter une validation envoyée",
        description="Questions facultatives complétées plus tard (ajout daté ; la validation elle-même n'est jamais modifiée).",
        parameters=[ID],
        request=SujetComplementInput,
        responses={200: envelope(ValidationDoc)},
        errors_=(404,),
    )
    def post(self, request, id):
        return Response({"data": val.completer(self.auth, id, validate(SujetComplementInput, request.data))})


class ConfirmationOuvertureView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsConfirmationOuverture",
        summary="Afficher la nouvelle version à confirmer",
        description="Enregistre l'affichage de la nouvelle version (condition de la réponse) ; renvoie aussi la version validée.",
        parameters=[ID],
        request=None,
        responses={200: envelope(Obj)},
        errors_=(404,),
    )
    def post(self, request, id):
        return Response({"data": val.ouvrir_confirmation(self.auth, id)})


class ConfirmationView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsConfirmationRepondre",
        summary="Accepter ou refuser une nouvelle version du cahier",
        description="Sans réponse sous sept jours, la version est réputée acceptée (tâche périodique, motif « acceptation tacite »).",
        parameters=[ID],
        request=SujetConfirmationInput,
        responses={200: envelope(Invitation)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(SujetConfirmationInput, request.data)
        return Response({"data": val.repondre_confirmation(self.auth, id, data["reponse"], data.get("commentaire", ""), data["affichage_id"])})


class LettreCodeView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsLettreCode",
        summary="Recevoir le code de signature de la lettre d'intérêt",
        description="Code à usage unique (6 chiffres, 10 minutes) par courriel ou SMS. 429 si trop de demandes.",
        parameters=[ID],
        request=SujetCodeInput,
        responses={200: envelope(Code)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": letters.envoyer_code(self.auth, id, validate(SujetCodeInput, request.data)["canal"])})


class LettreView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsLettreSigner",
        summary="Signer la lettre d'intérêt",
        description="Nom, fonction, case de confirmation et code à usage unique. Lettre figée (ajout seul), sans engagement d'achat.",
        parameters=[ID],
        request=SujetSignatureInput,
        responses={201: envelope(Lettre)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": letters.signer(self.auth, id, validate(SujetSignatureInput, request.data))}, status=201)


class LettrePdfView(ActionView):
    """Valideur proprietaire (`sujet:validate`) ou personnel de l'Incubateur : verifie dans `initial` et sur l'objet."""

    required_permission = (access.VALIDATE, *access.STAFF_PERMISSIONS)

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not (access.has(self.auth, access.VALIDATE) or access.is_staff(self.auth)):
            raise ForbiddenError("Lettre réservée au valideur et à l'Incubateur.")

    @api_doc(
        tag=TAG,
        operation_id="sujetsLettrePdf",
        summary="Lettre d'intérêt (PDF)",
        description="Lettre signée, ou projet non signé. Valideur, ou personnel de l'Incubateur.",
        parameters=[ID],
        responses=PDF_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        validation = Validation.objects.select_related("sujet", "version").filter(id=id).first()
        if validation is None or (str(validation.user_id) != self.auth.user_id and not access.is_staff(self.auth)):
            raise NotFoundError("Validation introuvable.")
        content, name = letters.pdf(validation)
        write_audit_log(action="sujet.lettre.read", resource_type="sujet_validation", resource_id=validation.id, user_id=self.auth.user_id)
        response = HttpResponse(content, content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{name}"'
        return response


class ProchesView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsProches",
        summary="Sujets proches d'un texte",
        description="Pendant la saisie d'un sujet ou d'un verrou : sujets du catalogue les plus proches (mots-clés, guichet, province).",
        parameters=[OpenApiParameter("q", str), OpenApiParameter("guichet", str), OpenApiParameter("province", str)],
        responses={200: envelope(Obj)},
    )
    def get(self, request):
        p = request.query_params
        return Response(
            {"data": proposals.sujets_proches(self.auth, (p.get("q") or "")[:2000], guichet=p.get("guichet"), province=p.get("province"))}
        )


class SecteurView(ActionView):
    required_permission = access.VALIDATE

    @api_doc(tag=TAG, operation_id="sujetsSecteur", summary="Sujets identifiés pour mon secteur", responses={200: envelope(Obj)})
    def get(self, request):
        return Response({"data": proposals.sujets_secteur(self.auth)})


class QuestionnaireView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG, operation_id="sujetsQuestionnaire", summary="Questionnaire de validation (GCL-VAL-CDC-2026-01)", responses={200: envelope(Obj)}
    )
    def get(self, request):
        return Response({"data": val.questionnaire()})


class PropositionListView(ActionView):
    required_permission = access.VALIDATE

    @api_doc(
        tag=TAG,
        operation_id="sujetsProposer",
        summary="Proposer un sujet (« Je rédige mon sujet »)",
        description=(
            "Voie 1 de doc 2 §4.3 (la voie 2 est le dépôt de verrou existant, `POST /problematiques`). Obligatoires : intitulé, "
            "problématique, livrable, déclaration d'absence de conflit d'intérêts. Volume et prix chiffrés. Le sujet entre au "
            "statut « Proposé » (revue de recevabilité sous dix jours ouvrés). Renvoie les sujets proches et ceux du secteur."
        ),
        request=SujetPropositionInput,
        responses={201: envelope(PropositionCree)},
        errors_=(409,),
    )
    def post(self, request):
        return Response({"data": proposals.proposer(self.auth, validate(SujetPropositionInput, request.data))}, status=201)


class PropositionView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsMaProposition",
        summary="Une de mes propositions",
        parameters=[CODE],
        responses={200: envelope(PropositionDoc)},
        errors_=(404,),
    )
    def get(self, request, code):
        return Response({"data": proposals.get_own_proposition(self.auth, code)})


class PropositionAjustementsView(ActionView):
    required_permission = access.VALIDATE  # objet propre : filtre par auteur dans le service

    @api_doc(
        tag=TAG,
        operation_id="sujetsPropositionRepondre",
        summary="Accepter ou refuser les ajustements proposés",
        parameters=[CODE],
        request=SujetReponseAjustementsInput,
        responses={200: envelope(PropositionDoc)},
        errors_=(404, 409),
    )
    def post(self, request, code):
        data = validate(SujetReponseAjustementsInput, request.data)
        return Response({"data": proposals.repondre_ajustements(self.auth, code, data["decision"], data.get("commentaire", ""))})


# --- Administration ----------------------------------------------------------------------------------------------------


class StaffView(SujetsView):
    required_permission = access.STAFF_PERMISSIONS

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not access.is_staff(self.auth):
            raise ForbiddenError("Réservé à l'Incubateur.")


class VerifierView(StaffView):
    """Lecture : personnel interne ; ecriture : `sujet:manage` ou `sujet:officer` (verification, revue, verrous)."""

    required_permission = {"GET": access.STAFF_PERMISSIONS, "POST": (access.MANAGE, access.OFFICER)}

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method != "GET" and not val.can_verify(self.auth):
            raise ForbiddenError("Action réservée à l'administration et aux responsables de suivi.")


class AdminListView(StaffView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminList",
        summary="Catalogue des sujets (administration)",
        description=(
            "Personnel interne. Tous les sujets, publiés ou non, avec leurs états, validations en attente et "
            "versions à confirmer. Filtre `aVerifier=true`."
        ),
        parameters=[*LIST_FILTERS, OpenApiParameter("publie", bool), OpenApiParameter("aVerifier", bool)],
        responses={200: envelope(AdminList)},
    )
    def get(self, request):
        p = request.query_params
        qs = _filtered(Sujet.objects.select_related("guichet", "version_courante"), p).annotate(
            nb_validations=Count("validations", distinct=True)
        )
        if _bool(p.get("aVerifier")):
            qs = qs.filter(statut__in=["VALIDATION_RECUE", "A_MODIFIER", "PROPOSE_ENTREPRISE"])
        par_statut = dict(qs.order_by().values_list("statut").annotate(n=Count("id")))
        pending_inv = set(VersionAConfirmer.objects.filter(reponse__isnull=True).values_list("validation__sujet_id", flat=True))

        def row(s):
            data = presenters.summary(s)
            en_attente = sum(1 for v in s.validations.prefetch_related("verifications") if val.statut_verification(v) == "EN_ATTENTE")
            resp = responsable_for(s)
            data.update(
                validations=s.nb_validations,
                en_attente=en_attente,
                version_a_confirmer=s.id in pending_inv,
                responsable=resp.full_name if resp else None,
                version=s.version_courante.numero if s.version_courante_id else None,
            )
            return data

        items, total, page, size = _page(request, qs, row)
        return Response({"data": {"items": items, "total": total, "page": page, "page_size": size, "par_statut": par_statut}})


class AdminFicheView(StaffView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminFiche",
        summary="Fiche d'administration d'un sujet",
        description=(
            "Versions complètes, historique, validations (blocs C et D seulement pour le responsable du suivi, "
            "le comité technique et le coordonnateur), proposition, verrous, relances."
        ),
        parameters=[CODE],
        responses={200: envelope(AdminFiche)},
        errors_=(404,),
    )
    def get(self, request, code):
        sujet = administration.get_sujet(code)
        validations = (
            sujet.validations.select_related("sujet", "version", "user", "sujet__version_courante")
            .prefetch_related("verifications", "complements")
            .order_by("cree_le")
        )
        from sujets.models import PropositionSujet

        proposition = PropositionSujet.objects.select_related("sujet", "sujet__version_courante", "auteur").filter(sujet=sujet).first()
        rows = SujetHistorique.objects.filter(sujet=sujet).select_related("version", "acteur").order_by("cree_le")
        return Response(
            {
                "data": {
                    "sujet": presenters.detail(sujet, self.auth),
                    "versions": [presenters.version_dict(v) for v in sujet.versions.order_by("rang")],
                    "historique": [presenters.history_dict(r) for r in rows],
                    "validations": [val.validation_dict(v, self.auth) for v in validations],
                    "proposition": proposals.proposition_dict(proposition, self.auth) if proposition else None,
                    "verrous": [
                        {
                            "problem_id": str(link.problem_id),
                            "title": link.problem.title,
                            "kind": link.kind,
                            "cree_le": to_json_value(link.cree_le),
                        }
                        for link in SujetProblemLink.objects.filter(sujet=sujet).select_related("problem")
                    ],
                    "relances": [{"cree_le": to_json_value(r.cree_le), "destinataires": len(r.destinataires)} for r in sujet.relances.all()],
                    "indicateurs": val.indicateurs_publics(sujet),
                    "relance_candidats": notify.relance_candidats(sujet),
                }
            }
        )


class PublicationView(SujetsView):
    required_permission = access.MANAGE

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminPublication",
        summary="Publier ou retirer un sujet",
        description=(
            "Permission `sujet:manage`. Aucune notification n'est envoyée à la publication (décision Q11). "
            "Retrait refusé (409) dès qu'une validation existe."
        ),
        parameters=[CODE],
        request=SujetPublicationInput,
        responses={200: envelope(Obj)},
        errors_=(404, 409),
    )
    def post(self, request, code):
        data = validate(SujetPublicationInput, request.data)
        administration.get_sujet(code)
        if data["publie"]:
            workflow.publier(code, acteur_id=self.auth.user_id, motif=data["motif"])
        else:
            workflow.depublier(code, acteur_id=self.auth.user_id, motif=data["motif"])
        return Response({"data": presenters.detail(administration.get_sujet(code), self.auth)})


class NouvelleVersionView(SujetsView):
    required_permission = (access.MANAGE, access.OFFICER)  # val.can_verify

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not val.can_verify(self.auth):
            raise ForbiddenError("Mise à jour du cahier réservée à l'Incubateur.")

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminVersion",
        summary="Créer une nouvelle version du cahier",
        description=(
            "`sujet:manage` ou `sujet:officer`. Version en ajout seul (1.1, 1.2...) ; les valideurs sont invités "
            "à la confirmer (acceptation tacite sous sept jours)."
        ),
        parameters=[CODE],
        request=SujetVersionInput,
        responses={201: envelope(VersionCree)},
        errors_=(403, 404),
    )
    def post(self, request, code):
        data = validate(SujetVersionInput, request.data)
        administration.get_sujet(code)
        return Response({"data": val.nouvelle_version(self.auth, code, dict(data["cahier"]), data["changements"])}, status=201)


class RelanceView(SujetsView):
    required_permission = (access.MANAGE, access.OFFICER)  # val.can_verify

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not val.can_verify(self.auth):
            raise ForbiddenError("Relance réservée à l'Incubateur.")

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminRelanceCandidats",
        summary="Valideurs en attente d'un sujet",
        parameters=[CODE],
        responses={200: envelope(Candidats, many=True)},
        errors_=(404,),
    )
    def get(self, request, code):
        return Response({"data": notify.relance_candidats(administration.get_sujet(code))})

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminRelancer",
        summary="Relancer une validation en attente par courriel",
        description="Texte de doc 2 §9.4. Comptes (cloche et courriel) et adresses sans compte (courriel seul).",
        parameters=[CODE],
        request=SujetRelanceInput,
        responses={200: envelope(Relance)},
        errors_=(404,),
    )
    def post(self, request, code):
        data = validate(SujetRelanceInput, request.data)
        return Response({"data": notify.relancer(code, [str(u) for u in data["user_ids"]], data["emails"], self.auth.user_id)})


class VerificationListView(StaffView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminValidations",
        summary="File de vérification des validations",
        description="Doc 2 §7.3. Filtres `statut` (EN_ATTENTE, CONFIRMEE, PRECISION_DEMANDEE, REJETEE, REMPLACEE) et `code`.",
        parameters=[OpenApiParameter("statut", str), OpenApiParameter("code", str)],
        responses={200: envelope(ValidationDoc, many=True)},
    )
    def get(self, request):
        p = request.query_params
        return Response({"data": val.file_verification(self.auth, p.get("statut"), p.get("code"))})


class VerificationView(VerifierView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminValidation",
        summary="Validation (vue de l'Incubateur)",
        parameters=[ID],
        responses={200: envelope(ValidationDoc)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": val.get_for_staff(self.auth, id)})

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminVerifier",
        summary="Confirmer, demander une précision ou rejeter",
        description=(
            "`sujet:manage` ou `sujet:officer`. Confirmation refusée (409) si le compte n'est pas vérifié (`COMPTE_NON_VERIFIE`) ou en "
            "cas de conflit d'intérêts ; motif obligatoire sinon. Le statut du sujet suit la règle d'ouverture (double validation si requise)."
        ),
        parameters=[ID],
        request=SujetVerificationInput,
        responses={200: envelope(ValidationDoc)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(SujetVerificationInput, request.data)
        return Response({"data": val.verifier(self.auth, id, data["decision"], data.get("motif", ""))})


class PropositionsAdminView(StaffView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminPropositions",
        summary="Revue de recevabilité des sujets proposés",
        parameters=[OpenApiParameter("statut", str, enum=PropositionStatut.values)],
        responses={200: envelope(PropositionDoc, many=True)},
    )
    def get(self, request):
        return Response({"data": proposals.list_propositions(self.auth, request.query_params.get("statut"))})


class PropositionAjusterView(VerifierView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminPropositionAjuster",
        summary="Proposer des ajustements à l'auteur",
        parameters=[CODE],
        request=SujetAjustementsInput,
        responses={200: envelope(PropositionDoc)},
        errors_=(404, 409),
    )
    def post(self, request, code):
        return Response({"data": proposals.proposer_ajustements(self.auth, code, validate(SujetAjustementsInput, request.data))})


class PropositionDecisionView(VerifierView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminPropositionDecider",
        summary="Déclarer un sujet proposé recevable ou non",
        description=(
            "Recevable : code dans la série du guichet (suggéré si vide), publication, validation par son "
            "auteur. Non recevable : « Non confirmé » (motif obligatoire)."
        ),
        parameters=[CODE],
        request=SujetDecisionPropositionInput,
        responses={200: envelope(PropositionDoc)},
        errors_=(404, 409),
    )
    def post(self, request, code):
        return Response({"data": proposals.decider(self.auth, code, validate(SujetDecisionPropositionInput, request.data))})


class VerrousAdminView(StaffView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminVerrous",
        summary="Verrous déposés et sujets liés",
        description="Voie 2 : verrous déposés (fonction existante), sujets liés et suggestions.",
        responses={200: envelope(Verrou, many=True)},
    )
    def get(self, request):
        return Response({"data": proposals.list_verrous(self.auth)})


class RapprocherView(VerifierView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminRapprocher",
        summary="Rapprocher un verrou d'un sujet existant",
        parameters=[PROBLEM],
        request=SujetRapprochementInput,
        responses={200: envelope(Lien)},
        errors_=(404, 409),
    )
    def post(self, request, problemId):  # noqa: N803
        data = validate(SujetRapprochementInput, request.data)
        return Response({"data": proposals.rapprocher(self.auth, problemId, data["code"], data.get("motif", ""))})


class TransformerView(VerifierView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="sujetsAdminTransformer",
        summary="Transformer un verrou en nouveau cahier des charges",
        description="Sujet publié « à valider » ; le déposant est invité à le valider en ligne.",
        parameters=[PROBLEM],
        request=SujetTransformationInput,
        responses={201: envelope(Lien)},
        errors_=(404, 409),
    )
    def post(self, request, problemId):  # noqa: N803
        return Response({"data": proposals.transformer(self.auth, problemId, validate(SujetTransformationInput, request.data))}, status=201)
