"""
Routes /api/v1 du Lot 3a : comite technique et engagement de l'apport (GCL-SPEC-VAL-2026-01 §7.4, §7.5).

Toutes heritent de `sujets.api.SujetsView` : 404 `SUJETS_DISABLED` tant que `SUJETS_ENABLED` est faux, AVANT toute
authentification. Acces declare par vue (`required_permission`, refus par defaut, voir `core/permissions.py`) puis
reverifie par les services ; double authentification exigee des roles internes (comite technique).

Comite technique (lecture : `sujet:committee`, `sujet:manage`, `sujet:read-all` ; ecriture : `sujet:committee` seul) :
  GET  /comite-technique/file                         sujets sans validation au terme du delai (`tous=true` : tous)
  GET  /comite-technique/plafond                      part « validés par le Programme » parmi les sujets finances
  GET  /comite-technique/decisions                    decisions rendues
  GET  /comite-technique/decisions/{id}/pv            proces-verbal (PDF)
  GET  /comite-technique/sujets/{code}                dossier : cahier, validations, pieces, decisions, historique
  POST /comite-technique/sujets/{code}/preuves        depot d'une piece (multipart)
  GET  /comite-technique/preuves/{id}/fichier         lecture d'une piece
  POST /comite-technique/sujets/{code}/decision       decision motivee (plafond de 20 % bloquant)
Apport (lecture : personnel interne et `sujet:commit-apport` ; enveloppe : `sujet:manage` ; engagements :
`sujet:commit-apport` ou `sujet:manage`) :
  GET  /admin/sujets-apport                           enveloppe de l'exercice ouvert, file d'attente, engagements proposes
  GET, POST /admin/sujets-apport/exercices            exercices ; ouverture d'un exercice (saisie de l'enveloppe)
  PATCH /admin/sujets-apport/exercices/{id}           enveloppe, ligne budgetaire, notes ; POST .../cloture
  GET  /admin/sujets-apport/engagements               engagements (`statut`), avec le paye et le reste reserve
  POST /admin/sujets-apport/engagements/{id}/confirmation | cofinancement | annulation
  POST /admin/sujets-apport/file/ouverture            ouverture de la file par ordre de validation
  POST /admin/sujets-apport/sujets/{code}/proposition  proposition manuelle (sujet valide sans engagement)
"""

from __future__ import annotations

from urllib.parse import quote

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from contact.inputs import StrictSerializer, text
from core.errors import ForbiddenError, ValidationError
from core.internal_access import enforce_internal_mfa
from core.openapi import api_doc, doc_serializer, envelope
from core.validators import validate
from sujets import access, apport, comite
from sujets.api import SujetsView
from sujets.models import DecisionComiteType, EngagementStatut, Exercice, TypePreuve

TAG_COMITE = "Sujets (comité technique)"
TAG_APPORT = "Sujets (engagement de l'apport)"
CODE = OpenApiParameter("code", OpenApiTypes.STR, OpenApiParameter.PATH, description="Code du sujet (ex. MPE-MIN-01).")
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
LECTURE_COMITE = (access.COMMITTEE, access.MANAGE, access.READ_ALL)
LECTURE_APPORT = (*access.STAFF_PERMISSIONS, access.COMMIT_APPORT)
ENGAGER = (access.COMMIT_APPORT, access.MANAGE)
PDF = {(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="Document PDF.")}
FICHIER = {(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Pièce déposée.")}

J = serializers.JSONField
Objet = doc_serializer("SujetComiteObjet", {"data": J()}, "Objet (voir la description de l'opération).")
FileComite = doc_serializer(
    "SujetComiteFile",
    {
        "items": serializers.ListField(child=J()),
        "total": serializers.IntegerField(),
        "delai_jours": serializers.IntegerField(),
        "plafond": J(),
        "peut_decider": serializers.BooleanField(),
    },
)
Plafond = doc_serializer(
    "SujetComitePlafond",
    {
        "sujets_finances": serializers.IntegerField(),
        "programme_finances": serializers.IntegerField(),
        "programme_en_attente": serializers.IntegerField(),
        "part": serializers.FloatField(),
        "part_projetee": serializers.FloatField(),
        "plafond": serializers.FloatField(),
        "alerte": serializers.FloatField(),
        "marge": serializers.IntegerField(),
        "peut_valider": serializers.BooleanField(),
    },
)
Decision = doc_serializer("SujetComiteDecision", {"decision": J()}, "Décision du comité et son contenu figé.")
Dossier = doc_serializer("SujetComiteDossier", {"sujet": J()}, "Dossier complet du sujet examiné.")
Preuve = doc_serializer("SujetComitePreuve", {"preuve": J()})
Tableau = doc_serializer("SujetApportTableau", {"apport": J()}, "Exercice ouvert et sa situation, file d'attente, engagements proposés.")
ExerciceDoc = doc_serializer("SujetApportExercice", {"exercice": J()})
Engagement = doc_serializer("SujetApportEngagement", {"engagement": J(), "resultat": serializers.CharField(required=False)})
Ouverture = doc_serializer("SujetApportOuverture", {"ouverts": serializers.ListField(child=J())})


class ComiteDecisionInput(StrictSerializer):
    decision = serializers.ChoiceField(choices=DecisionComiteType.values)
    motif = text(5000, min_length=comite.MOTIF_MIN)
    membres = serializers.ListField(child=serializers.UUIDField(), required=False, default=list, max_length=30)


class ComitePreuveInput(StrictSerializer):
    type = serializers.ChoiceField(choices=TypePreuve.values)
    description = text(2000, required=False)
    fichier = serializers.FileField(help_text="Pièce (PDF, tableur, image), 15 Mo au plus.")


class ApportExerciceInput(StrictSerializer):
    annee = serializers.IntegerField(min_value=2024, max_value=2100)
    enveloppe_usd = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0, help_text="Obligatoire : aucun montant par défaut.")
    budget_line_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    notes = text(2000, required=False)


class ApportExercicePatchInput(StrictSerializer):
    enveloppe_usd = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0, required=False)
    budget_line_id = serializers.UUIDField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    motif = text(1000, required=False)


class ApportMotifInput(StrictSerializer):
    motif = text(1000, min_length=5)


class ApportMotifFacultatifInput(StrictSerializer):
    motif = text(1000, required=False)


class ApportCofinancementInput(StrictSerializer):
    montant_usd = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0)
    source = text(200, required=False)
    partner_id = serializers.UUIDField(required=False, allow_null=True, default=None)


class Lot3aView(SujetsView):
    """Drapeau d'abord (SujetsView), puis la declaration d'acces, puis la double authentification des roles internes."""

    def check_permissions(self, request):
        super().check_permissions(request)
        enforce_internal_mfa(self.auth)


def _file(content: bytes, content_type: str, filename: str) -> HttpResponse:
    response = HttpResponse(content, content_type=content_type)
    response["Content-Disposition"] = f"attachment; filename=\"{quote(filename, safe='-_.')}\"; filename*=UTF-8''{quote(filename, safe='')}"
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


# --- Comite technique -------------------------------------------------------------------------------------------------------


class ComiteFileView(Lot3aView):
    required_permission = {"GET": LECTURE_COMITE}

    @api_doc(
        tag=TAG_COMITE,
        operation_id="sujetsComiteFile",
        summary="Sujets à examiner par le comité technique",
        description=(
            "Comité technique, administration, coordination. Sujets publiés restés « à valider » au terme du délai de consultation "
            "(60 jours par défaut après la première invitation : campagne, relance, à défaut publication). `tous=true` : y compris "
            "les sujets dont le délai court encore. Réponses négatives, pièces déposées, état du plafond de 20 %."
        ),
        parameters=[OpenApiParameter("tous", bool, description="Inclure les sujets dont le délai n'est pas écoulé.")],
        responses={200: envelope(FileComite)},
        errors_=(403,),
    )
    def get(self, request):
        tous = (request.query_params.get("tous") or "").lower() in ("1", "true", "oui")
        return Response({"data": comite.file(self.auth, tous=tous)})


class ComitePlafondView(Lot3aView):
    required_permission = {"GET": LECTURE_COMITE}

    @api_doc(
        tag=TAG_COMITE,
        operation_id="sujetsComitePlafond",
        summary="Plafond de 20 % des sujets financés",
        description=(
            "Part des sujets « validés par le Programme » parmi les sujets financés (décision Q5), projection comptant les sujets "
            "validés par le Programme encore en attente de financement, marge avant le plafond, seuil d'alerte (18 %)."
        ),
        responses={200: envelope(Plafond)},
        errors_=(403,),
    )
    def get(self, request):
        comite._assert_read(self.auth)
        return Response({"data": comite.plafond()})


class ComiteDecisionsView(Lot3aView):
    required_permission = {"GET": LECTURE_COMITE}

    @api_doc(
        tag=TAG_COMITE,
        operation_id="sujetsComiteDecisions",
        summary="Décisions du comité technique",
        description="Comité technique, administration, coordination. 500 décisions les plus récentes.",
        responses={200: envelope(Decision, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        return Response({"data": [{"decision": d} for d in comite.decisions(self.auth)]})


class ComitePvView(Lot3aView):
    required_permission = {"GET": LECTURE_COMITE}

    @api_doc(
        tag=TAG_COMITE,
        operation_id="sujetsComitePv",
        summary="Procès-verbal d'une décision (PDF)",
        description="Généré à partir du contenu figé de la décision (empreinte SHA-256 imprimée).",
        parameters=[ID],
        responses=PDF,
        errors_=(403, 404),
    )
    def get(self, request, id):
        content, d = comite.pv_pdf(self.auth, id)
        return _file(content, "application/pdf", f"PV-{d.numero}.pdf")


class ComiteSujetView(Lot3aView):
    required_permission = {"GET": LECTURE_COMITE}

    @api_doc(
        tag=TAG_COMITE,
        operation_id="sujetsComiteDossier",
        summary="Dossier d'un sujet examiné par le comité",
        description=(
            "Cahier des charges complet (version courante et versions), validations obtenues ou refusées (blocs confidentiels C "
            "et D : comité technique et coordination seulement, doc 2 §10), pièces, décisions, historique, engagement de l'apport."
        ),
        parameters=[CODE],
        responses={200: envelope(Dossier)},
        errors_=(403, 404),
    )
    def get(self, request, code):
        return Response({"data": {"sujet": comite.dossier(self.auth, code)}})


class ComitePreuveView(Lot3aView):
    required_permission = {"POST": access.COMMITTEE}

    @api_doc(
        tag=TAG_COMITE,
        operation_id="sujetsComitePreuveDepot",
        summary="Déposer une pièce au dossier",
        description="Comité technique. Données d'importation, avis d'experts, étude de marché : document chiffré, analyse antivirale.",
        parameters=[CODE],
        request={"multipart/form-data": ComitePreuveInput},
        responses={201: envelope(Preuve)},
        errors_=(400, 403, 404, 409, 413),
    )
    def post(self, request, code):
        upload = request.FILES.get("fichier")
        if upload is None:
            raise ValidationError("Joignez la pièce.")
        fields = {k: v for k, v in request.data.items() if k != "fichier"}
        data = validate(ComitePreuveInput, {**fields, "fichier": upload})
        preuve = comite.deposer_preuve(
            self.auth, code, data=upload.read(), nom=upload.name or "piece", type_=data["type"], description=data["description"]
        )
        return Response({"data": {"preuve": comite.preuve_dict(preuve)}}, status=201)


class ComitePreuveFichierView(Lot3aView):
    required_permission = {"GET": LECTURE_COMITE}

    @api_doc(
        tag=TAG_COMITE,
        operation_id="sujetsComitePreuveFichier",
        summary="Lire une pièce du dossier",
        description="Comité technique, administration, coordination. Lecture journalisée.",
        parameters=[ID],
        responses=FICHIER,
        errors_=(403, 404, 409),
    )
    def get(self, request, id):
        content, preuve = comite.fichier_preuve(self.auth, id)
        return _file(content, preuve.document.mime_type or "application/octet-stream", preuve.document.original_name)


class ComiteDecisionView(Lot3aView):
    required_permission = {"POST": access.COMMITTEE}

    @api_doc(
        tag=TAG_COMITE,
        operation_id="sujetsComiteDecision",
        summary="Décision motivée du comité technique",
        description=(
            "Comité technique seulement. `VALIDE_PROGRAMME` (au moins une pièce ; 409 `PLAFOND_PROGRAMME` si la part des sujets "
            "validés par le Programme dépasserait 20 % des sujets financés), `NON_CONFIRME`, ou `AJOURNE` (statut inchangé). "
            "409 `DELAI_CONSULTATION_EN_COURS` avant la fin du délai ; 409 `SUJET_HORS_FILE` si le sujet n'est plus « à valider »."
        ),
        parameters=[CODE],
        request=ComiteDecisionInput,
        responses={201: envelope(Decision)},
        errors_=(400, 403, 404, 409),
    )
    def post(self, request, code):
        data = validate(ComiteDecisionInput, request.data)
        d = comite.decider(self.auth, code, decision=data["decision"], motif=data["motif"], membres=data["membres"])
        return Response({"data": {"decision": comite.decision_dict(d)}}, status=201)


# --- Apport -----------------------------------------------------------------------------------------------------------------


class ApportTableauView(Lot3aView):
    required_permission = {"GET": LECTURE_APPORT}

    @api_doc(
        tag=TAG_APPORT,
        operation_id="sujetsApportTableau",
        summary="Enveloppe de l'exercice et engagements",
        description=(
            "Personnel interne et gestion financière. Exercice ouvert (null tant que l'administrateur n'a pas saisi l'enveloppe : "
            "aucun financement possible), situation (engagé, consommé par les tranches payées, dépenses hors sujets, disponible), "
            "file d'attente par ordre de validation, engagements proposés, mention « dans la limite des ressources de l'exercice »."
        ),
        responses={200: envelope(Tableau)},
        errors_=(403,),
    )
    def get(self, request):
        return Response({"data": {"apport": apport.tableau(self.auth)}})


class ExerciceListView(Lot3aView):
    required_permission = {"GET": LECTURE_APPORT, "POST": access.MANAGE}

    @api_doc(
        tag=TAG_APPORT,
        operation_id="sujetsApportExercices",
        summary="Exercices et enveloppes",
        description="Personnel interne et gestion financière.",
        responses={200: envelope(ExerciceDoc, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        if not apport.can_read(self.auth):
            raise ForbiddenError("Réservé à l'Incubateur.")
        rows = Exercice.objects.select_related("budget_line").order_by("-annee")[:50]
        return Response({"data": [{"exercice": apport.exercice_dict(e)} for e in rows]})

    @api_doc(
        tag=TAG_APPORT,
        operation_id="sujetsApportExerciceOuvrir",
        summary="Ouvrir un exercice et saisir son enveloppe",
        description=(
            "Administrateur seulement (décision Q9 : aucun montant par défaut). Un seul exercice ouvert à la fois ; ligne "
            "budgétaire facultative du dispositif « Mémoire-projet d'entreprise » (rapprochement en lecture)."
        ),
        request=ApportExerciceInput,
        responses={201: envelope(ExerciceDoc)},
        errors_=(400, 403, 404, 409),
    )
    def post(self, request):
        data = validate(ApportExerciceInput, request.data)
        e = apport.ouvrir_exercice(
            self.auth, annee=data["annee"], enveloppe_usd=data["enveloppe_usd"], budget_line_id=data["budget_line_id"], notes=data["notes"]
        )
        return Response({"data": {"exercice": apport.exercice_dict(e)}}, status=201)


class ExerciceView(Lot3aView):
    required_permission = {"PATCH": access.MANAGE}

    @api_doc(
        tag=TAG_APPORT,
        operation_id="sujetsApportExerciceModifier",
        summary="Modifier l'enveloppe de l'exercice",
        description="Administrateur. Motif obligatoire ; 409 `ENVELOPPE_INSUFFISANTE` sous les apports déjà engagés.",
        parameters=[ID],
        request=ApportExercicePatchInput,
        responses={200: envelope(ExerciceDoc)},
        errors_=(400, 403, 404, 409),
    )
    def patch(self, request, id):
        data = validate(ApportExercicePatchInput, request.data)
        kwargs = {"enveloppe_usd": data.get("enveloppe_usd"), "notes": data.get("notes"), "motif": data.get("motif", "")}
        if "budget_line_id" in data:
            kwargs["budget_line_id"] = data["budget_line_id"]
        e = apport.modifier_exercice(self.auth, id, **kwargs)
        return Response({"data": {"exercice": apport.exercice_dict(e)}})


class ExerciceClotureView(Lot3aView):
    required_permission = {"POST": access.MANAGE}

    @api_doc(
        tag=TAG_APPORT,
        operation_id="sujetsApportExerciceCloturer",
        summary="Clôturer l'exercice",
        description="Administrateur. Les engagements confirmés restent réservés ; la file d'attente passe à l'exercice suivant.",
        parameters=[ID],
        request=ApportMotifFacultatifInput,
        responses={200: envelope(ExerciceDoc)},
        errors_=(400, 403, 404, 409),
    )
    def post(self, request, id):
        data = validate(ApportMotifFacultatifInput, request.data or {})
        e = apport.cloturer_exercice(self.auth, id, motif=data["motif"])
        return Response({"data": {"exercice": apport.exercice_dict(e)}})


class EngagementListView(Lot3aView):
    required_permission = {"GET": LECTURE_APPORT}

    @api_doc(
        tag=TAG_APPORT,
        operation_id="sujetsApportEngagements",
        summary="Engagements de l'apport",
        description="Personnel interne et gestion financière. Montant réservé, payé (tranches du suivi, lecture seule), reste réservé.",
        parameters=[OpenApiParameter("statut", str, enum=EngagementStatut.values)],
        responses={200: envelope(Engagement, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        if not apport.can_read(self.auth):
            raise ForbiddenError("Réservé à l'Incubateur.")
        statut = request.query_params.get("statut")
        statut = statut if statut in EngagementStatut.values else None
        return Response({"data": [{"engagement": e} for e in apport.engagements(statut)]})


class _EngagementAction(Lot3aView):
    required_permission = {"POST": ENGAGER}


class EngagementConfirmationView(_EngagementAction):
    @api_doc(
        tag=TAG_APPORT,
        operation_id="sujetsApportConfirmer",
        summary="Confirmer l'engagement : sujet financé et ouvert",
        description=(
            "Gestion financière ou administration. Sous verrou de l'exercice : `resultat` vaut `CONFIRME` (sujet ouvert, date limite "
            "des candidatures fixée), `EN_FILE_ENVELOPPE` (enveloppe atteinte : ouverture prévue sur l'exercice suivant) ou "
            "`EN_FILE_PRIORITE` (sujets validés plus tôt en attente). 409 `ENVELOPPE_NON_SAISIE` sans exercice ouvert."
        ),
        parameters=[ID],
        request=None,
        responses={200: envelope(Engagement)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        e, resultat = apport.confirmer(self.auth, id)
        return Response({"data": {"engagement": apport.engagement_dict(e), "resultat": resultat}})


class EngagementCofinancementView(_EngagementAction):
    @api_doc(
        tag=TAG_APPORT,
        operation_id="sujetsApportCofinancer",
        summary="Enregistrer un cofinancement",
        description="Gestion financière ou administration, avant confirmation. La part cofinancée n'est pas imputée sur l'enveloppe.",
        parameters=[ID],
        request=ApportCofinancementInput,
        responses={200: envelope(Engagement)},
        errors_=(400, 403, 404, 409),
    )
    def post(self, request, id):
        data = validate(ApportCofinancementInput, request.data)
        e = apport.cofinancer(self.auth, id, montant_usd=data["montant_usd"], source=data["source"], partner_id=data["partner_id"])
        return Response({"data": {"engagement": apport.engagement_dict(e)}})


class EngagementAnnulationView(_EngagementAction):
    @api_doc(
        tag=TAG_APPORT,
        operation_id="sujetsApportAnnuler",
        summary="Annuler un engagement (montant libéré)",
        description="Gestion financière ou administration. Un engagement confirmé : seulement avant toute candidature et tout suivi.",
        parameters=[ID],
        request=ApportMotifInput,
        responses={200: envelope(Engagement)},
        errors_=(400, 403, 404, 409),
    )
    def post(self, request, id):
        data = validate(ApportMotifInput, request.data)
        e = apport.annuler(self.auth, id, motif=data["motif"])
        return Response({"data": {"engagement": apport.engagement_dict(e)}})


class FileOuvertureView(_EngagementAction):
    @api_doc(
        tag=TAG_APPORT,
        operation_id="sujetsApportServirFile",
        summary="Ouvrir les sujets de la file d'attente",
        description="Gestion financière ou administration. Par ordre de validation, tant que le disponible le permet.",
        request=None,
        responses={200: envelope(Ouverture)},
        errors_=(403, 409),
    )
    def post(self, request):
        ouverts = apport.servir_file(self.auth)
        return Response({"data": {"ouverts": [apport.engagement_dict(e) for e in ouverts]}})


class PropositionView(_EngagementAction):
    @api_doc(
        tag=TAG_APPORT,
        operation_id="sujetsApportProposer",
        summary="Proposer l'engagement d'un sujet validé",
        description="Gestion financière ou administration. Sans effet si un engagement actif existe déjà (il est renvoyé).",
        parameters=[CODE],
        request=None,
        responses={200: envelope(Engagement)},
        errors_=(403, 404, 409),
    )
    def post(self, request, code):
        e = apport.proposer_manuel(self.auth, code)
        return Response({"data": {"engagement": apport.engagement_dict(e)}})
