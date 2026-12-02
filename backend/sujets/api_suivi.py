"""
Routes /api/v1 du Lot 3b : tableau de suivi, export au format du fichier 7, indicateurs, campagnes d'invitation.

Toutes heritent de `sujets.api.SujetsView` : 404 `SUJETS_DISABLED` tant que `SUJETS_ENABLED` est faux, AVANT toute
authentification. Acces verifie cote serveur dans chaque vue (jamais par le seul masquage du front) :

Personnel interne (`sujet:manage`, `sujet:read-all`, `sujet:committee` : tous les sujets ; `sujet:officer` : les
sujets de ses guichets et ceux dont il est responsable par surcharge) :
  GET  /admin/sujets-suivi                       lignes du tableau (colonnes A a T + etat, validations, responsable)
  GET  /admin/sujets-suivi/synthese              feuille « Synthèse » et portefeuilles par responsable
  GET  /admin/sujets-suivi/indicateurs           indicateurs de doc 2 §7.6 (JSON pour les tableaux de bord)
  GET  /admin/sujets-suivi/export/xlsx           classeur au format du fichier 7 ; /export/csv : CSV (point-virgule)
  GET  /admin/sujets-suivi/appuis                offres d'appui (encadreur, porteur, accueil, contribution) des sujets
  PUT  /admin/sujets-suivi/{code}/observations   colonnes Q et S (`sujet:manage`, ou `sujet:officer` dans sa portee)
  GET, POST /admin/sujets-campagnes              liste ; creation (multipart, fichier CSV, base legale obligatoire)
  GET  /admin/sujets-campagnes/modele-csv        modele du fichier de contacts
  GET  /admin/sujets-campagnes/{id}              et .../destinataires ; POST .../lancement, .../annulation
Institutions et partenaires (et personnel interne) :
  GET  /sujets-indicateurs                       indicateurs agreges, sans DSEC ni donnee confidentielle
Public (declare explicitement, limite de debit par adresse IP) :
  GET  /sujets-campagnes/jeton/{token}           lien personnel : sujets proposes ; POST .../utilisation (compte valideur)
  GET, POST /sujets-campagnes/desinscription/{token}  desinscription en un clic (POST : RFC 8058)
"""

from __future__ import annotations

from urllib.parse import quote

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from contact.inputs import StrictSerializer, text
from core.audit import write_audit_log
from core.errors import ForbiddenError, NotFoundError, PayloadTooLargeError, ValidationError
from core.openapi import api_doc, doc_serializer, envelope
from core.serialization import to_json_value
from core.validators import validate
from sujets import access, campagnes, indicateurs, suivi_export
from sujets.api import SujetsView
from sujets.api_routing import CONTRIBUTIONS
from sujets.models import BaseLegale, CampagneLien, ObservationSuivi, PorteurRetenu
from sujets.routage_models import NatureAppui, PropositionAppui, StatutAppui

TAG = "Sujets (suivi et campagnes)"
CODE = OpenApiParameter("code", OpenApiTypes.STR, OpenApiParameter.PATH, description="Code du sujet (ex. MPE-MIN-01).")
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la campagne.")
TOKEN = OpenApiParameter("token", OpenApiTypes.STR, OpenApiParameter.PATH, description="Jeton personnel reçu par courriel.")
PUBLIC_TOKEN_LIMIT = (30, 60)
FILTRES = [
    OpenApiParameter("q", str, description="Mot-clé (code ou titre)."),
    OpenApiParameter("guichet", str, description="Guichet de suivi (GCL-MVCS ou MVCS) ou TRANSVERSAL."),
    OpenApiParameter("guichetCode", str, description="Code guichet du catalogue (dont TRANSVERSAL)."),
    OpenApiParameter("responsable", OpenApiTypes.UUID, description="Responsable de suivi (identifiant du compte)."),
    OpenApiParameter("statutSuivi", str, enum=list(suivi_export.STATUTS_SUIVI), description="Colonne M du tableau."),
    OpenApiParameter("statut", str, description="Statut machine (GCL-SPEC-VAL-2026-01 §3)."),
    OpenApiParameter("phase", str, description="Phase affichée (GCL-SPEC-DASH-2026-01 §5)."),
    OpenApiParameter("province", str, description="Province exacte, ou « Toutes provinces »."),
    OpenApiParameter("niveau", str, enum=["LEGER", "MOYEN", "LOURD"]),
    OpenApiParameter("recueil", str, enum=["R189", "R275", "PROPOSITION"]),
]
# Politique d'acces declaree (core/permissions.py, refus par defaut) ; les services refont les controles fins
# (portee de guichet du responsable de suivi, campagnes creees par lui, compte valideur pour le jeton).
STAFF = access.STAFF_PERMISSIONS  # sujet:manage, sujet:read-all, sujet:officer, sujet:committee
GESTION = (access.MANAGE, access.OFFICER)
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

# --- Documentation -------------------------------------------------------------------------------------------------

J = serializers.JSONField
_STR = serializers.CharField
LigneSuivi = doc_serializer(
    "SujetSuiviLigne",
    {
        **{k: _STR(allow_blank=True, help_text=h) for k, h in zip(suivi_export.CLES, suivi_export.EN_TETES, strict=True)},
        "apport_usd": serializers.IntegerField(help_text="Apport de l'Incubateur (USD)."),
        "participation_usd": _STR(allow_null=True, help_text="Participation de l'entreprise : rôles habilités seulement, sinon null."),
        "statut_suivi": _STR(help_text="Code de la colonne M : VALIDE, VALIDE_MODIFICATIONS, VALIDE_PROGRAMME, NON_CONFIRME, A_VALIDER."),
        "statut": _STR(),
        "phase": _STR(),
        "publie": serializers.BooleanField(),
        "hors_ligne": serializers.BooleanField(),
        "guichet_suivi": _STR(allow_null=True),
        "institution_requise": serializers.BooleanField(),
        "validations_entreprise": serializers.IntegerField(),
        "validations_institution": serializers.IntegerField(),
        "validations_en_attente": serializers.IntegerField(),
        "responsable_id": serializers.UUIDField(allow_null=True),
        "responsable": _STR(allow_null=True),
    },
    "Une ligne du tableau de suivi : colonnes A à T du fichier 7, plus l'état, les validations et le responsable.",
)
ListeSuivi = doc_serializer("SujetSuiviListe", {"items": LigneSuivi(many=True), "total": serializers.IntegerField()})
Synthese = doc_serializer("SujetSuiviSynthese", {"synthese": J()}, "Feuille « Synthèse » et portefeuilles (voir la description).")
Indicateurs = doc_serializer("SujetSuiviIndicateurs", {"indicateurs": J()}, "Indicateurs (voir la description).")
Campagne = doc_serializer("SujetCampagne", {"campagne": J()}, "Campagne d'invitation (voir la description).")
Destinataire = doc_serializer(
    "SujetCampagneDestinataire",
    {
        "id": serializers.UUIDField(),
        "organisation": _STR(),
        "email_masque": _STR(),
        "type_contact": _STR(),
        "province": _STR(),
        "compte_existant": serializers.BooleanField(),
        "statut": _STR(),
        "envoyee_le": serializers.DateTimeField(allow_null=True),
        "relances": serializers.IntegerField(),
        "consultee_le": serializers.DateTimeField(allow_null=True),
        "utilisee_le": serializers.DateTimeField(allow_null=True),
        "expire_le": serializers.DateTimeField(allow_null=True),
    },
)
InvitationPublique = doc_serializer("SujetCampagneInvitationPublique", {"invitation": J()}, "Campagne, organisation et sujets proposés.")
Utilisation = doc_serializer("SujetCampagneUtilisation", {"redirection": _STR(), "sujets": serializers.ListField(child=_STR())})
Desinscription = doc_serializer("SujetCampagneDesinscription", {"desinscrit": serializers.BooleanField()})
CSV_RESPONSE = {(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier CSV.")}
XLSX_RESPONSE = {(200, XLSX): OpenApiResponse(OpenApiTypes.BINARY, description="Classeur Excel au format du fichier 7.")}


Appui = doc_serializer(
    "SujetSuiviAppui",
    {
        "id": serializers.UUIDField(),
        "sujet": doc_serializer("SujetSuiviAppuiSujet", {"code": _STR(), "titre": _STR(), "guichet": _STR(allow_null=True)})(),
        "nature": serializers.ChoiceField(choices=NatureAppui.values),
        "nature_label": _STR(),
        "statut": serializers.ChoiceField(choices=StatutAppui.values),
        "statut_label": _STR(),
        "contributions": doc_serializer("SujetSuiviAppuiContribution", {"value": _STR(), "label": _STR()})(many=True),
        "message": _STR(allow_blank=True),
        "acteur": doc_serializer(
            "SujetSuiviAppuiActeur",
            {"id": serializers.UUIDField(), "full_name": _STR(), "email": _STR(), "organisation": _STR(allow_blank=True)},
        )(),
        "cree_le": serializers.DateTimeField(),
        "modifie_le": serializers.DateTimeField(),
    },
    "Offre d'appui d'un acteur sur un sujet (elle n'attribue rien : le responsable de suivi prend contact).",
)
ListeAppuis = doc_serializer("SujetSuiviAppuiListe", {"items": Appui(many=True), "total": serializers.IntegerField()})
FILTRES_APPUIS = [
    OpenApiParameter("sujet", str, description="Code d'un sujet : ses offres seulement."),
    OpenApiParameter("nature", str, enum=NatureAppui.values),
    OpenApiParameter("statutAppui", str, enum=[*StatutAppui.values, "TOUS"], description="Défaut : ACTIVE (offres en cours)."),
    *FILTRES,
]
MAX_APPUIS = 500


class ObservationInput(StrictSerializer):
    observations = text(2000, required=False)
    porteur_retenu = serializers.ChoiceField(
        choices=[""] + PorteurRetenu.values, required=False, allow_blank=True, help_text="Vide : porteur déduit de l'attribution."
    )


class CampagneForm(StrictSerializer):
    nom = text(200)
    base_legale = serializers.ChoiceField(choices=BaseLegale.values, help_text="Base légale du traitement (Loi n° 20/017).")
    base_legale_details = text(2000, min_length=campagnes.MIN_DETAILS_BASE_LEGALE)
    origine_fichier = text(300)
    sujets_codes = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=8000, help_text="Codes séparés par des virgules."
    )
    guichets = serializers.CharField(required=False, allow_blank=True, default="", max_length=400, help_text="GCL-MVCS, ... ou TRANSVERSAL.")
    province = serializers.CharField(required=False, allow_blank=True, default="", max_length=60)
    lien = serializers.ChoiceField(choices=CampagneLien.values, required=False, default=CampagneLien.SUJETS)
    relances_actives = serializers.BooleanField(required=False, default=True)
    fichier = serializers.FileField(help_text="CSV UTF-8 (séparateur ; ou ,), colonne « email » obligatoire, 2 Mo au plus.")


# --- Bases ----------------------------------------------------------------------------------------------------------


class StaffSuiviView(SujetsView):
    """Personnel interne seulement (verifie apres le drapeau) ; perimetre par guichet pour le responsable de suivi."""

    required_permission = {"GET": STAFF}

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not access.is_staff(self.auth):
            raise ForbiddenError("Réservé au personnel de l'Incubateur.")


class CampagneManageView(StaffSuiviView):
    """Ecriture des campagnes : `sujet:manage`, ou `sujet:officer` (sujets et guichets de son perimetre)."""

    required_permission = {"GET": STAFF, "POST": GESTION}

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method != "GET" and not campagnes.can_manage(self.auth):
            raise ForbiddenError("Réservé à l'administration et aux responsables de suivi.")


class PublicTokenView(SujetsView):
    """Lien recu par courriel : route PUBLIQUE declaree, limitee a 30 requetes par minute et par adresse IP."""

    public = True
    anonymous_rate_limit = PUBLIC_TOKEN_LIMIT


def _rows(view) -> list[dict]:
    qs = suivi_export.filtrer(suivi_export.scoped_queryset(view.auth), view.request.query_params)
    rows = suivi_export.lignes(qs, view.auth)
    statut = view.request.query_params.get("statutSuivi")
    return [r for r in rows if r["statut_suivi"] == statut] if statut else rows


def _json_row(row: dict) -> dict:
    return {**row, "participation_usd": str(row["participation_usd"]) if row["participation_usd"] is not None else None}


def _file(content: bytes, content_type: str, filename: str) -> HttpResponse:
    response = HttpResponse(content, content_type=content_type)
    response["Content-Disposition"] = f"attachment; filename=\"{quote(filename, safe='-_.')}\"; filename*=UTF-8''{quote(filename, safe='')}"
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


# --- Tableau de suivi -----------------------------------------------------------------------------------------------


class SuiviListView(StaffSuiviView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsSuiviList",
        summary="Tableau de suivi des sujets",
        description=(
            "Personnel interne : `sujet:manage`, `sujet:read-all`, `sujet:committee` (tous les sujets) ; `sujet:officer` (sujets de "
            "ses guichets). Une ligne par sujet, colonnes A à T du fichier 7 (`participationUsd` : responsable du suivi, comité "
            "technique et coordonnateur seulement), plus l'état, les validations obtenues ou requises et le responsable."
        ),
        parameters=FILTRES,
        responses={200: envelope(ListeSuivi)},
        errors_=(403,),
    )
    def get(self, request):
        rows = _rows(self)
        return Response({"data": {"items": [_json_row(r) for r in rows], "total": len(rows)}})


class SuiviSyntheseView(StaffSuiviView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsSuiviSynthese",
        summary="Synthèse du tableau de suivi et portefeuilles par responsable",
        description=(
            "Personnel interne (périmètre du tableau). Reproduit la feuille « Synthèse » du fichier 7 : comptes et parts par statut, "
            "part validée par le Programme (dénominateur : sujets validés), lettres d'intérêt, tableau par guichet, sujets portés par "
            "une entreprise, participation convenue (rôles habilités, sinon null) ; `portefeuilles` : un groupe par responsable de suivi."
        ),
        parameters=FILTRES,
        responses={200: envelope(Synthese)},
        errors_=(403,),
    )
    def get(self, request):
        return Response({"data": {"synthese": suivi_export.synthese(_rows(self), self.auth)}})


class SuiviIndicateursView(StaffSuiviView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsSuiviIndicateurs",
        summary="Indicateurs du module Sujets",
        description=(
            "Personnel interne (périmètre du tableau). GCL-SPEC-VAL-2026-01 §7.6 : sujets par statut, phase, guichet, province ; "
            "invitations (envois, consultations du lien, réponses, désinscriptions, taux) ; part validée par le Programme (sur les "
            "validés et sur les financés, plafond 20 %, alerte 18 %) ; apport engagé et restant ; MPME capables ; lettres d'intérêt ; "
            "sujets portés par des entreprises ; participation convenue (rôles habilités)."
        ),
        parameters=FILTRES,
        responses={200: envelope(Indicateurs)},
        errors_=(403,),
    )
    def get(self, request):
        return Response({"data": {"indicateurs": indicateurs.indicateurs(self.auth, _rows(self))}})


class _ExportView(StaffSuiviView):
    format = ""

    def _export(self, content: bytes, content_type: str, rows: list[dict]) -> HttpResponse:
        write_audit_log(
            action="sujet.suivi.export",
            resource_type="sujet",
            user_id=self.auth.user_id,
            after={"format": self.format, "lignes": len(rows), "filtres": dict(self.request.query_params.items())},
        )
        return _file(content, content_type, suivi_export.nom_fichier(self.format))


class SuiviExportXlsxView(_ExportView):
    format = "xlsx"

    @api_doc(
        tag=TAG,
        operation_id="sujetsSuiviExportXlsx",
        summary="Exporter le tableau de suivi (Excel, format du fichier 7)",
        description=(
            "Personnel interne (périmètre du tableau, mêmes filtres). Deux feuilles : « Suivi des validations » (titre, ligne 3 "
            "d'en-têtes identique au modèle, ligne 4 d'exemple, une ligne par sujet, listes de validation M, O, S) et « Synthèse » "
            "(formules du modèle). Aucune coordonnée personnelle. Journal d'audit."
        ),
        parameters=FILTRES,
        responses=XLSX_RESPONSE,
        errors_=(403,),
    )
    def get(self, request):
        rows = _rows(self)
        return self._export(suivi_export.export_xlsx(rows), XLSX, rows)


class SuiviExportCsvView(_ExportView):
    format = "csv"

    @api_doc(
        tag=TAG,
        operation_id="sujetsSuiviExportCsv",
        summary="Exporter le tableau de suivi (CSV)",
        description="Personnel interne. En-têtes du fichier 7 ; point-virgule, UTF-8 avec BOM ; formules neutralisées. Journal d'audit.",
        parameters=FILTRES,
        responses=CSV_RESPONSE,
        errors_=(403,),
    )
    def get(self, request):
        rows = _rows(self)
        return self._export(suivi_export.export_csv(rows), "text/csv; charset=utf-8", rows)


class ObservationView(StaffSuiviView):
    required_permission = {"PUT": GESTION}

    @api_doc(
        tag=TAG,
        operation_id="sujetsSuiviObservations",
        summary="Saisir les observations et le porteur retenu d'un sujet",
        description=(
            "`sujet:manage`, ou `sujet:officer` pour un sujet de son périmètre (404 sinon). Colonnes Q et S du tableau ; "
            "porteur vide : déduit de l'attribution. Journal d'audit."
        ),
        parameters=[CODE],
        request=ObservationInput,
        responses={200: envelope(LigneSuivi)},
        errors_=(403, 404),
    )
    def put(self, request, code):
        if not campagnes.can_manage(self.auth):
            raise ForbiddenError("Réservé à l'administration et aux responsables de suivi.")
        data = validate(ObservationInput, request.data)
        sujet = suivi_export.scoped_queryset(self.auth).filter(code=code).first()
        if sujet is None:
            raise NotFoundError("Sujet introuvable.")
        row, _ = ObservationSuivi.objects.get_or_create(sujet=sujet)
        before = {"observations": row.observations, "porteur_retenu": row.porteur_retenu}
        for key in ("observations", "porteur_retenu"):
            if key in data:
                setattr(row, key, data[key])
        row.modifie_par_id = self.auth.user_id
        row.save()
        write_audit_log(
            action="sujet.suivi.observations",
            resource_type="sujet",
            resource_id=sujet.id,
            user_id=self.auth.user_id,
            before=before,
            after={"observations": row.observations, "porteur_retenu": row.porteur_retenu},
        )
        rows = suivi_export.lignes(suivi_export.scoped_queryset(self.auth).filter(id=sujet.id), self.auth)
        return Response({"data": _json_row(rows[0])})


def _organisation(user) -> str:
    for attr, field in (("partner_profile", "organization_name"), ("mentor_profile", "organization")):
        profile = getattr(user, attr, None)
        if profile is not None and getattr(profile, field, None):
            return getattr(profile, field)
    return ""


def _appui_dict(p: PropositionAppui) -> dict:
    sujet, user = p.sujet, p.user
    return {
        "id": str(p.id),
        "sujet": {
            "code": sujet.code,
            "titre": sujet.version_courante.titre if sujet.version_courante_id else "",
            "guichet": sujet.guichet.code if sujet.guichet_id else None,
        },
        "nature": p.nature,
        "nature_label": NatureAppui(p.nature).label,
        "statut": p.statut,
        "statut_label": StatutAppui(p.statut).label,
        "contributions": [{"value": c, "label": CONTRIBUTIONS.get(c, c)} for c in p.contributions or []],
        "message": p.message,
        "acteur": {"id": str(user.id), "full_name": user.full_name, "email": user.email, "organisation": _organisation(user)},
        "cree_le": to_json_value(p.created_at),
        "modifie_le": to_json_value(p.updated_at),
    }


def appuis_visibles(auth, params):
    """Offres d'appui des sujets du perimetre du tableau (responsable de suivi : sujets de ses guichets)."""
    sujets = suivi_export.filtrer(suivi_export.scoped_queryset(auth), params)
    if params.get("sujet"):
        sujets = sujets.filter(code=params["sujet"].strip()[:40])
    qs = PropositionAppui.objects.filter(sujet__in=sujets.values("id"))
    statut = (params.get("statutAppui") or StatutAppui.ACTIVE).upper()
    if statut != "TOUS":
        qs = qs.filter(statut=statut)
    if params.get("nature"):
        qs = qs.filter(nature=params["nature"].upper())
    return qs.select_related(
        "sujet__version_courante", "sujet__guichet", "user__partner_profile", "user__mentor_profile"
    ).order_by("-updated_at")


class AppuiListView(StaffSuiviView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsSuiviAppuis",
        summary="Offres d'appui reçues sur les sujets",
        description=(
            "Personnel interne : `sujet:manage`, `sujet:read-all`, `sujet:committee` (tous les sujets) ; `sujet:officer` (sujets de "
            "ses guichets et ceux dont il est responsable par surcharge). Propositions faites depuis les tableaux de bord : se "
            "proposer comme encadreur, porter, co-porter, accueillir les essais, contribuer (partenaire). Mêmes filtres que le "
            "tableau, plus `sujet`, `nature` et `statutAppui` (défaut : offres en cours). Les plus récentes d'abord, 500 au plus."
        ),
        parameters=FILTRES_APPUIS,
        responses={200: envelope(ListeAppuis)},
        errors_=(403,),
    )
    def get(self, request):
        qs = appuis_visibles(self.auth, request.query_params)
        total = qs.count()
        return Response({"data": {"items": [_appui_dict(p) for p in qs[:MAX_APPUIS]], "total": total}})


AGREGE_ROLES = {"INSTITUTION", "PUBLIC_BUYER", "PARTNER"}


class IndicateursAgregesView(SujetsView):
    required_permission = {"GET": (*STAFF, *(f"role:{r}" for r in sorted(AGREGE_ROLES)))}

    @api_doc(
        tag=TAG,
        operation_id="sujetsIndicateursAgreges",
        summary="Indicateurs agrégés des sujets (institutions et partenaires)",
        description=(
            "INSTITUTION, PUBLIC_BUYER, PARTNER et personnel interne. Sujets publiés, guichet sensible (DSEC) exclu, aucune donnée "
            "confidentielle (ni participation, ni valideur), cases de moins de 3 éléments masquées (`nombre` nul, `masque` vrai)."
        ),
        responses={200: envelope(Indicateurs)},
        errors_=(403,),
    )
    def get(self, request):
        if not (access.is_staff(self.auth) or AGREGE_ROLES & set(self.auth.roles)):
            raise ForbiddenError("Indicateurs réservés aux institutions, aux partenaires et à l'Incubateur.")
        return Response({"data": {"indicateurs": indicateurs.agrege(indicateurs.rows_agreges())}})


# --- Campagnes ------------------------------------------------------------------------------------------------------


class CampagneListView(CampagneManageView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsCampagnesList",
        summary="Campagnes d'invitation à valider",
        description="Personnel interne ; le responsable de suivi voit les campagnes qu'il a créées. Statistiques d'envoi et de réponse.",
        responses={200: envelope(Campagne, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        rows = campagnes.campagnes_visibles(self.auth)[:200]
        return Response({"data": [{"campagne": campagnes.campagne_dict(c)} for c in rows]})

    @api_doc(
        tag=TAG,
        operation_id="sujetsCampagnesCreate",
        summary="Créer une campagne à partir d'un fichier de contacts",
        description=(
            "`sujet:manage`, ou `sujet:officer` (sujets et guichets de son périmètre). Multipart : fichier CSV de contacts "
            "(`email` obligatoire ; `organisation`, `nom`, `fonction`, `telephone`, `type`, `province`, `secteur` facultatifs), "
            "base légale déclarée et détaillée (Loi n° 20/017), origine du fichier, ciblage (sujets et/ou guichets, province). "
            "Coordonnées chiffrées ; adresses désinscrites écartées. Campagne créée en brouillon (rien n'est envoyé)."
        ),
        request={"multipart/form-data": CampagneForm},
        responses={201: envelope(Campagne)},
        errors_=(400, 403, 413),
    )
    def post(self, request):
        upload = request.FILES.get("fichier")
        if upload is None:
            raise ValidationError("Joignez le fichier CSV des contacts.")
        if upload.size > campagnes.MAX_FICHIER_OCTETS:
            raise PayloadTooLargeError()
        fields = {k: v for k, v in request.data.items() if k != "fichier"}
        data = validate(CampagneForm, {**fields, "fichier": upload})
        data["sujets_codes"] = [c.strip() for c in data["sujets_codes"].split(",") if c.strip()]
        data["guichets"] = [g.strip() for g in data["guichets"].split(",") if g.strip()]
        campagne = campagnes.creer(self.auth, data, upload.read())
        return Response({"data": {"campagne": campagnes.campagne_dict(campagne, detail=True)}}, status=201)


class CampagneModeleView(StaffSuiviView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsCampagnesModeleCsv",
        summary="Modèle du fichier de contacts",
        description="Personnel interne. En-têtes reconnus et une ligne d'exemple.",
        responses=CSV_RESPONSE,
        errors_=(403,),
    )
    def get(self, request):
        return _file(("﻿" + campagnes.MODELE_CSV).encode("utf-8"), "text/csv; charset=utf-8", "modele_contacts_campagne.csv")


class CampagneDetailView(StaffSuiviView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsCampagnesRetrieve",
        summary="Détail d'une campagne",
        description="Personnel interne (responsable de suivi : ses campagnes). Sujets ciblés, lignes rejetées à l'import, statistiques.",
        parameters=[ID],
        responses={200: envelope(Campagne)},
        errors_=(403, 404),
    )
    def get(self, request, id):
        return Response({"data": {"campagne": campagnes.campagne_dict(campagnes.get_campagne(self.auth, id), detail=True)}})


class CampagneDestinatairesView(StaffSuiviView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsCampagnesDestinataires",
        summary="Destinataires d'une campagne",
        description="Personnel interne. Organisation, type, province, adresse masquée et état d'envoi ; ni nom, ni fonction, ni téléphone.",
        parameters=[ID],
        responses={200: envelope(Destinataire, many=True)},
        errors_=(403, 404),
    )
    def get(self, request, id):
        campagne = campagnes.get_campagne(self.auth, id)
        return Response({"data": [campagnes.destinataire_dict(i) for i in campagne.invitations.all()[:5000]]})


class CampagneLancementView(CampagneManageView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsCampagnesLancer",
        summary="Lancer l'envoi d'une campagne",
        description=(
            "`sujet:manage` ou `sujet:officer` (ses campagnes). Retient les sujets publiés, en ligne et en attente de validation du "
            "ciblage, puis envoie le courriel de doc 2 §9.4 à chaque destinataire (envoi étalé), relances à J+7 et J+14. "
            "409 si la campagne n'est plus en brouillon ou si aucun sujet n'est retenu."
        ),
        parameters=[ID],
        request=None,
        responses={200: envelope(Campagne)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        return Response({"data": {"campagne": campagnes.campagne_dict(campagnes.lancer(self.auth, id), detail=True)}})


class CampagneAnnulationView(CampagneManageView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsCampagnesAnnuler",
        summary="Annuler une campagne",
        description="`sujet:manage` ou `sujet:officer` (ses campagnes). Envois en attente et relances arrêtés ; liens rendus inactifs.",
        parameters=[ID],
        request=None,
        responses={200: envelope(Campagne)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        return Response({"data": {"campagne": campagnes.campagne_dict(campagnes.annuler(self.auth, id), detail=True)}})


# --- Liens recus par courriel ---------------------------------------------------------------------------------------


class JetonView(PublicTokenView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsCampagneJeton",
        summary="Ouvrir une invitation à valider (lien personnel)",
        description=(
            "Public (aucune session). Renvoie les sujets proposés ; la première ouverture est notée (consultation). 404 lien "
            "invalide ; 410 lien expiré (30 jours), déjà utilisé, ou campagne arrêtée."
        ),
        parameters=[TOKEN],
        responses={200: envelope(InvitationPublique)},
        errors_=(404, 410),
    )
    def get(self, request, token):
        return Response({"data": {"invitation": campagnes.consulter(token)}})


class JetonUtilisationView(SujetsView):
    """Session obligatoire (route non publique) ; compte valideur (`sujet:validate`), controle repete par le service."""

    required_permission = {"POST": access.VALIDATE}

    @api_doc(
        tag=TAG,
        operation_id="sujetsCampagneJetonUtiliser",
        summary="Utiliser le lien personnel (usage unique)",
        description=(
            "Compte connecté avec `sujet:validate` (donneur d'ordre, entreprise, institution) ; 403 sinon. Rattache l'invitation au "
            "compte, une seule fois (410 ensuite), et renvoie la rubrique « Sujets à valider » de l'espace."
        ),
        parameters=[TOKEN],
        request=None,
        responses={200: envelope(Utilisation)},
        errors_=(403, 404, 410),
    )
    def post(self, request, token):
        return Response({"data": campagnes.utiliser(self.auth, token)})


class DesinscriptionView(PublicTokenView):
    @api_doc(
        tag=TAG,
        operation_id="sujetsCampagneDesinscriptionEtat",
        summary="État de désinscription d'une adresse",
        description="Public. Lien de désinscription reçu par courriel.",
        parameters=[TOKEN],
        responses={200: envelope(Desinscription)},
        errors_=(404,),
    )
    def get(self, request, token):
        return Response({"data": campagnes.etat_desinscription(token)})

    @api_doc(
        tag=TAG,
        operation_id="sujetsCampagneDesinscrire",
        summary="Se désinscrire des campagnes d'invitation (un clic)",
        description=(
            "Public, idempotent, définitif : l'adresse rejoint la liste d'opposition et n'est plus jamais contactée par une campagne. "
            "Aussi appelé par les messageries (en-tête List-Unsubscribe-Post, RFC 8058) ; le corps de la requête est ignoré."
        ),
        parameters=[TOKEN],
        request=None,
        responses={200: envelope(Desinscription)},
        errors_=(404,),
    )
    def post(self, request, token):
        source = "ENTETE" if (request.META.get("CONTENT_TYPE") or "").startswith("application/x-www-form-urlencoded") else "LIEN"
        return Response({"data": campagnes.desinscrire(token, source)})
