"""
Routes /api/v1/documentaire/* du module Documents (note GCL-SITE-2026-11-DOC).

Consultation (droits vérifiés à chaque appel par `gestion_documentaire.access.decide`) :
  GET  /documentaire/fiches/<reference>                         fiche et version en vigueur (ou « Document réservé »)
  GET  /documentaire/fiches/<reference>/v/<version>             une version précise
  GET  /documentaire/fiches/<reference>/pdf                     PDF de la version en vigueur (copie filigranée)
  GET  /documentaire/fiches/<reference>/v/<version>/pdf         PDF d'une version (refusé pour le strictement confidentiel)
  GET  /documentaire/fiches/<reference>/v/<version>/lecture     lecture à l'écran (filigrane nominatif, sans impression)
  GET  /documentaire/fiches/<reference>/v/<version>/source      source Word (propriétaire et Secrétariat Général)
  POST /documentaire/fiches/<reference>/v/<version>/accuse      « J'ai lu et j'accepte »
  GET  /documentaire/espaces/<espace>                           documents accessibles d'un espace
  GET  /documentaire/recherche                                  recherche (résultats filtrés par les droits)
  GET  /documentaire/verifier/<reference>/<version>/<code>      vérification publique (QR code), sans le contenu
Back-office (Secrétariat Général ; F4 pour les droits ; journal : F4, Référent, audit interne) :
  GET|POST  /documentaire/registre ; GET|PATCH /documentaire/registre/<id> ; PUT /documentaire/registre/<id>/droits ;
  PUT /documentaire/registre/<id>/titulaires ; POST /documentaire/registre/<id>/versions ; POST /documentaire/versions/<id>/statut ;
  GET /documentaire/registre/<id>/accuses ; GET /documentaire/comptes ; GET /documentaire/journal ; GET /documentaire/referentiel

Les fichiers ne sont jamais servis par une adresse directe du stockage : chaque réponse est produite par l'API après le
contrôle des droits, sans cache (`Cache-Control: no-store`).
"""

import datetime
import uuid
from urllib.parse import quote

from django.db.models import Q
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.errors import CodedError, NotFoundError, ValidationError
from core.internal_access import enforce_internal_mfa
from core.openapi import api_doc
from core.permissions import AUTHENTICATED
from core.validators import validate
from core.views import ApiView
from gestion_documentaire import access, pdf, references, services
from gestion_documentaire import serializers as ser
from gestion_documentaire.models import (
    AccuseLecture,
    EffetNominatif,
    Espace,
    Famille,
    FicheDocument,
    Instance,
    Niveau,
    Profil,
    Rubrique,
    Statut,
    VersionDocument,
)

TAG = "Module Documents"
TAG_GESTION = "Module Documents (back-office)"
MANAGE, RIGHTS, JOURNAL = "gd:manage", "gd:rights", "gd:journal"
LECTURE_LIMIT = (60, 60)
FICHIER_LIMIT = (30, 60)
OBJ = OpenApiResponse(OpenApiTypes.OBJECT, description="Enveloppe `{data: ...}`.")
PDF = OpenApiResponse(OpenApiTypes.BINARY, description="PDF (copie filigranée, le fichier déposé reste intact).")

P_REF = OpenApiParameter("reference", str, OpenApiParameter.PATH, description="Référence du document (GCL-…).")
P_VER = OpenApiParameter("numero", str, OpenApiParameter.PATH, description="Numéro de version (X.Y ou « Projet »).")
P_ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")


class DocView(ApiView):
    """Vue du module : double authentification exigée des rôles internes (dont les rôles du module) avant toute logique."""

    def check_permissions(self, request):
        super().check_permissions(request)
        enforce_internal_mfa(self.auth)

    @property
    def lecteur(self) -> access.Lecteur:
        if not hasattr(self, "_lecteur"):
            self._lecteur = access.lecteur_depuis(self.auth)
        return self._lecteur


def _pdf_response(content: bytes, filename: str, *, inline: bool) -> HttpResponse:
    response = HttpResponse(content, content_type="application/pdf")
    disposition = "inline" if inline else "attachment"
    response["Content-Disposition"] = f"{disposition}; filename*=UTF-8''{quote(filename)}"
    response["Cache-Control"] = "no-store, private"
    response["Pragma"] = "no-cache"
    response["X-Content-Type-Options"] = "nosniff"
    response["X-Robots-Tag"] = "noindex, nofollow"
    return response


def _nom_fichier(fiche: FicheDocument, version: VersionDocument) -> str:
    base = fiche.reference.replace("/", "-")
    return f"{base}_v{version.numero.replace('.', '-')}.pdf"


# --- Consultation --------------------------------------------------------------------------------------------------------


def _fiche_pour(lecteur: access.Lecteur, fiche: FicheDocument, version: VersionDocument | None) -> dict:
    if version is None:
        return ser.fiche_reservee(fiche, lecteur)
    decision = access.decide(lecteur, fiche, version)
    if not decision.autorise:
        if lecteur.user_id and fiche.niveau != Niveau.PUBLIC:
            services.journal("acces.refuse", user_id=lecteur.user_id, fiche=fiche, version=version, operation="fiche", motif=decision.code)
        return ser.fiche_reservee(fiche, lecteur, decision)
    visibles = [v for v in fiche.versions.select_related("remplacee_par").order_by("-ordre") if access.decide(lecteur, fiche, v).autorise]
    if fiche.niveau != Niveau.PUBLIC and lecteur.user_id:
        services.journal("fiche.consultation", user_id=lecteur.user_id, fiche=fiche, version=version)
    return ser.fiche_json(lecteur, fiche, version, versions_visibles=visibles)


class FicheView(DocView):
    public = True
    anonymous_rate_limit = LECTURE_LIMIT

    @api_doc(
        tag=TAG,
        operation_id="documentaireFiche",
        summary="Fiche d'un document et version en vigueur",
        description=(
            "Public : un visiteur (ou un profil non autorisé) ne reçoit que la référence et « Document réservé : connectez-vous » "
            "(aucun titre, aucun contenu). Profil autorisé : fiche, version en vigueur (ou version projet pour l'espace des "
            "administrateurs), versions consultables, actions permises."
        ),
        parameters=[P_REF],
        responses={200: OBJ},
        errors_=(404,),
    )
    def get(self, request, reference):
        fiche = services.trouver_fiche(reference)
        version = access.version_pour(self.lecteur, fiche) or access.version_en_vigueur(fiche) or fiche.versions.order_by("-ordre").first()
        return Response({"data": _fiche_pour(self.lecteur, fiche, version)})


class FicheVersionView(DocView):
    public = True
    anonymous_rate_limit = LECTURE_LIMIT

    @api_doc(
        tag=TAG,
        operation_id="documentaireFicheVersion",
        summary="Une version précise d'un document",
        description="Droits vérifiés : une version remplacée n'est consultable que par le Secrétariat Général, l'audit et le Référent.",
        parameters=[P_REF, P_VER],
        responses={200: OBJ},
        errors_=(404,),
    )
    def get(self, request, reference, numero):
        fiche = services.trouver_fiche(reference)
        version = services.trouver_version(fiche, numero)
        return Response({"data": _fiche_pour(self.lecteur, fiche, version)})


def _copie(lecteur: access.Lecteur, fiche: FicheDocument, version: VersionDocument, data: bytes, *, lecture: bool) -> bytes:
    qr = version.statut in (Statut.PROJET, Statut.ADOPTE)
    nominatif = f"{lecteur.nom or 'Compte ' + str(lecteur.user_id)[:8]}, {pdf.horodatage()}"
    return pdf.copie_diffusee(
        data,
        projet=version.statut == Statut.PROJET,
        qr_url=pdf.url_verification(fiche.reference, version.numero, version.code_verification) if qr else None,
        qr_legende=f"Vérifier : {fiche.reference} v{version.numero}",
        bas_de_page=f"{nominatif}, confidentiel" if fiche.niveau == Niveau.CONFIDENTIEL else None,
        diagonale_nominative=nominatif if (lecture and fiche.niveau in (Niveau.CONFIDENTIEL, Niveau.STRICT)) else None,
        sans_impression=lecture and fiche.niveau == Niveau.STRICT,
    )


class PdfView(DocView):
    public = True
    anonymous_rate_limit = FICHIER_LIMIT

    @api_doc(
        tag=TAG,
        operation_id="documentairePdf",
        summary="Télécharger le PDF d'une version",
        description=(
            "Copie produite à la volée : filigrane « PROJET, non adopté » (statut projet), QR code de vérification (projet et "
            "adopté), mention nominative en bas de chaque page (confidentiel). Refusé pour le strictement confidentiel "
            "(lecture à l'écran seulement). Téléchargement des documents non publics journalisé."
        ),
        parameters=[P_REF, P_VER],
        responses={(200, "application/pdf"): PDF},
        errors_=(401, 403, 404, 409),
    )
    def get(self, request, reference, numero=None):
        fiche = services.trouver_fiche(reference)
        version = services.trouver_version(fiche, numero) if numero else access.version_en_vigueur(fiche)
        if version is None:
            raise NotFoundError("Aucune version en vigueur.")
        lecteur = self.lecteur
        if fiche.niveau == Niveau.STRICT:
            decision = access.decide(lecteur, fiche, version)
            if not decision.autorise:
                services.refuser(lecteur, fiche, version, decision, "telechargement")
            services.journal("telechargement.refuse", user_id=lecteur.user_id, fiche=fiche, version=version, motif="LECTURE_ECRAN_SEULEMENT")
            raise CodedError(
                403, "LECTURE_ECRAN_SEULEMENT", "Document strictement confidentiel : consultation à l'écran seulement, sans téléchargement."
            )
        data = services.lire_contenu(lecteur, fiche, version, "telechargement")
        if fiche.niveau != Niveau.PUBLIC:
            from gestion_documentaire.notifications import alerter_si_telechargements_massifs

            alerter_si_telechargements_massifs(lecteur)
        return _pdf_response(_copie(lecteur, fiche, version, data, lecture=False), _nom_fichier(fiche, version), inline=False)


class PdfVigueurView(PdfView):
    @api_doc(
        tag=TAG,
        operation_id="documentairePdfVigueur",
        summary="Télécharger le PDF de la version en vigueur",
        description="Adresse stable : toujours la version adoptée en vigueur. Mêmes règles que le PDF d'une version précise.",
        parameters=[P_REF],
        responses={(200, "application/pdf"): PDF},
        errors_=(401, 403, 404, 409),
    )
    def get(self, request, reference):
        return super().get(request, reference)


class LectureView(DocView):
    public = True
    anonymous_rate_limit = FICHIER_LIMIT

    @api_doc(
        tag=TAG,
        operation_id="documentaireLecture",
        summary="Lire une version à l'écran",
        description=(
            "PDF affiché dans la page (Content-Disposition: inline, sans cache). Confidentiel et strictement confidentiel : nom du "
            "lecteur, date et heure répétés en diagonale ; strictement confidentiel : copie dont les droits interdisent "
            "l'impression et la copie. Chaque ouverture d'un document non public est journalisée."
        ),
        parameters=[P_REF, P_VER],
        responses={(200, "application/pdf"): PDF},
        errors_=(401, 403, 404, 409),
    )
    def get(self, request, reference, numero):
        fiche = services.trouver_fiche(reference)
        version = services.trouver_version(fiche, numero)
        data = services.lire_contenu(self.lecteur, fiche, version, "lecture-ecran")
        return _pdf_response(_copie(self.lecteur, fiche, version, data, lecture=True), _nom_fichier(fiche, version), inline=True)


class SourceView(DocView):
    required_permission = AUTHENTICATED  # contrôle objet : titulaires de la fonction propriétaire et Secrétariat Général

    @api_doc(
        tag=TAG,
        operation_id="documentaireSource",
        summary="Télécharger la source Word d'une version",
        description="Source Word accessible au seul propriétaire (comptes titulaires de la fonction) et au Secrétariat Général. Journalisé.",
        parameters=[P_REF, P_VER],
        responses={(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY)},
        errors_=(403, 404, 409),
    )
    def get(self, request, reference, numero):
        from core.storage import retrieve_decrypted_document

        fiche = services.trouver_fiche(reference)
        version = services.trouver_version(fiche, numero)
        if version.source_id is None:
            raise NotFoundError("Aucune source Word pour cette version.")
        if not access.peut_voir_source(self.lecteur, fiche):
            services.refuser(
                self.lecteur,
                fiche,
                version,
                access.Decision(False, access.RESERVE, "Source réservée au propriétaire et au Secrétariat Général."),
                "source",
            )
        if not version.source.is_usable:
            raise CodedError(409, "CONFLICT", "Fichier en cours d'analyse antivirale.")
        data = retrieve_decrypted_document(version.source.storage_key)
        services.journal("source.telechargement", user_id=self.lecteur.user_id, fiche=fiche, version=version)
        response = HttpResponse(data, content_type=services.DOCX_MIMES[0])
        nom = f"{fiche.reference.replace('/', '-')}_v{version.numero.replace('.', '-')}.docx"
        response["Content-Disposition"] = f"attachment; filename*=UTF-8''{quote(nom)}"
        response["Cache-Control"] = "no-store, private"
        response["X-Content-Type-Options"] = "nosniff"
        return response


class AccuseView(DocView):
    required_permission = AUTHENTICATED  # contrôle objet : document lisible et accusé de lecture prévu pour le profil

    @api_doc(
        tag=TAG,
        operation_id="documentaireAccuse",
        summary="J'ai lu et j'accepte",
        description="Enregistre la personne, la date, l'heure et la version (chapitre 10). Idempotent. Journalisé.",
        parameters=[P_REF, P_VER],
        request=None,
        responses={201: OBJ},
        errors_=(403, 404, 409),
    )
    def post(self, request, reference, numero):
        fiche = services.trouver_fiche(reference)
        version = services.trouver_version(fiche, numero)
        decision = access.decide(self.lecteur, fiche, version)
        if not decision.autorise:
            services.refuser(self.lecteur, fiche, version, decision, "accuse-lecture")
        if version.statut != Statut.ADOPTE or not fiche.lecture_obligatoire:
            raise CodedError(409, "CONFLICT", "Aucun accusé de lecture n'est prévu pour cette version.")
        accuse, cree = AccuseLecture.objects.get_or_create(version=version, user_id=self.lecteur.user_id)
        if cree:
            services.journal("accuse-lecture", user_id=self.lecteur.user_id, fiche=fiche, version=version)
        return Response({"data": {"fait": True, "le": accuse.accepte_le.isoformat()}}, status=201 if cree else 200)


def _lister(lecteur: access.Lecteur, fiches, *, espace: str | None = None, statut: str | None = None) -> list[dict]:
    cache = access.designations_de(lecteur.user_id)
    titulaire = access.titulaires_de(lecteur.user_id)
    lignes = []
    for fiche in fiches:
        version = access.version_pour(lecteur, fiche, cache=cache, titulaire=str(fiche.id) in titulaire)
        if version is None:
            continue
        if espace == Espace.ADMINISTRATEURS:
            # Espace des administrateurs : projets soumis au Conseil, et documents adoptés destinés à cet espace.
            if version.statut != Statut.PROJET and Espace.ADMINISTRATEURS not in (fiche.espaces or []):
                continue
        elif espace is not None:
            if version.statut != Statut.ADOPTE or espace not in (fiche.espaces or []):
                continue
        if statut and version.statut != statut:
            continue
        lignes.append(ser.resume_json(fiche, version))
    return lignes


class EspaceView(DocView):
    public = True
    anonymous_rate_limit = LECTURE_LIMIT

    @api_doc(
        tag=TAG,
        operation_id="documentaireEspace",
        summary="Documents accessibles d'un espace",
        description=(
            "Le même fichier peut figurer dans plusieurs espaces (vues). Seuls les documents que le profil connecté peut lire sont "
            "listés, regroupés par rubrique côté interface. Site public : sans connexion. Espace des administrateurs : documents au "
            "statut « projet » (et adoptés destinés à cet espace)."
        ),
        parameters=[OpenApiParameter("espace", str, OpenApiParameter.PATH, enum=Espace.values)],
        responses={200: OBJ},
        errors_=(401, 404),
    )
    def get(self, request, espace):
        espace = espace.upper()
        if espace not in Espace.values:
            raise NotFoundError("Espace inconnu.")
        if espace != Espace.SITE_PUBLIC and not self.lecteur.user_id:
            raise CodedError(401, "UNAUTHORIZED", "Connectez-vous pour consulter cet espace.")
        fiches = FicheDocument.objects.prefetch_related("versions").order_by("rubrique", "reference")
        return Response(
            {"data": {"espace": espace, "espace_label": Espace(espace).label, "documents": _lister(self.lecteur, fiches, espace=espace)}}
        )


class GdRechercheInput(serializers.Serializer):
    q = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    rubrique = serializers.ChoiceField(choices=Rubrique.values, required=False)
    famille = serializers.ChoiceField(choices=Famille.values, required=False)
    statut = serializers.ChoiceField(choices=Statut.values, required=False)
    adopte_depuis = serializers.DateField(required=False)
    adopte_avant = serializers.DateField(required=False)


class RechercheView(DocView):
    public = True
    anonymous_rate_limit = LECTURE_LIMIT

    @api_doc(
        tag=TAG,
        operation_id="documentaireRecherche",
        summary="Rechercher dans les documents",
        description=(
            "Recherche dans les titres, résumés, mots-clés et, pour les profils autorisés, dans le texte des PDF. Chaque résultat "
            "passe par la même règle d'accès que l'ouverture du document : un document non accessible n'apparaît jamais, et le "
            "texte d'un PDF n'est cherché que dans les versions que la personne peut lire. Filtres : rubrique, famille, statut, "
            "date d'adoption."
        ),
        parameters=[
            OpenApiParameter("q", str),
            OpenApiParameter("rubrique", str, enum=Rubrique.values),
            OpenApiParameter("famille", str, enum=Famille.values),
            OpenApiParameter("statut", str, enum=Statut.values),
            OpenApiParameter("adopte_depuis", OpenApiTypes.DATE),
            OpenApiParameter("adopte_avant", OpenApiTypes.DATE),
        ],
        responses={200: OBJ},
    )
    def get(self, request):
        data = validate(GdRechercheInput, request.query_params.dict())
        lecteur = self.lecteur
        fiches = FicheDocument.objects.prefetch_related("versions").order_by("rubrique", "reference")
        if data.get("rubrique"):
            fiches = fiches.filter(rubrique=data["rubrique"])
        if data.get("famille"):
            fiches = fiches.filter(famille=data["famille"])
        terme = data["q"].strip().lower()
        cache = access.designations_de(lecteur.user_id)
        titulaire = access.titulaires_de(lecteur.user_id)
        resultats = []
        for fiche in fiches:
            version = access.version_pour(lecteur, fiche, cache=cache, titulaire=str(fiche.id) in titulaire)
            if version is None:
                continue  # aucun document inaccessible dans les résultats, ni par son titre ni par son texte
            if data.get("statut") and version.statut != data["statut"]:
                continue
            if data.get("adopte_depuis") and not (version.date_adoption and version.date_adoption >= data["adopte_depuis"]):
                continue
            if data.get("adopte_avant") and not (version.date_adoption and version.date_adoption <= data["adopte_avant"]):
                continue
            extrait = None
            if terme:
                meta = " ".join([fiche.reference, fiche.titre, fiche.resume_public, " ".join(fiche.mots_cles or [])]).lower()
                if terme not in meta:
                    texte = version.texte or ""
                    position = texte.lower().find(terme)
                    if position < 0:
                        continue
                    extrait = texte[max(0, position - 80) : position + 120].replace("\n", " ").strip()
            ligne = ser.resume_json(fiche, version)
            ligne["extrait"] = extrait
            resultats.append(ligne)
        return Response({"data": {"resultats": resultats[:100], "total": len(resultats)}})


class VerificationView(ApiView):
    public = True
    anonymous_rate_limit = (30, 60)

    @api_doc(
        tag=TAG,
        operation_id="documentaireVerification",
        summary="Vérifier un document par son QR code",
        description=(
            "Public, sans connexion et sans le contenu (chapitre 7.2). Réponses : « Document authentique, version en vigueur » ; "
            "« Document authentique, remplacé par la version X.Y du … » ; « Document non reconnu » (signalement à "
            "ethique@generationcontenulocal.cd). Le titre n'est donné que pour un document public."
        ),
        parameters=[
            P_REF,
            P_VER,
            OpenApiParameter("code", str, OpenApiParameter.PATH, description="10 premiers caractères de l'empreinte SHA-256."),
        ],
        responses={200: OBJ},
    )
    def get(self, request, reference, numero, code):
        from gestion_documentaire.verification import verifier

        return Response({"data": verifier(reference, numero, code)})


# --- Back-office ---------------------------------------------------------------------------------------------------------


class GdFicheInput(serializers.Serializer):
    reference = serializers.CharField(max_length=60)
    titre = serializers.CharField(min_length=2, max_length=300)
    famille = serializers.ChoiceField(choices=Famille.values)
    rubrique = serializers.ChoiceField(choices=Rubrique.values)
    niveau = serializers.ChoiceField(choices=Niveau.values)
    espaces = serializers.ListField(child=serializers.ChoiceField(choices=Espace.values), required=False, default=list)
    proprietaire = serializers.CharField(min_length=2, max_length=160)
    instance_adoption = serializers.ChoiceField(choices=Instance.values)
    resume_public = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")
    mots_cles = serializers.ListField(child=serializers.CharField(max_length=60), required=False, default=list, max_length=30)
    prochaine_revision = serializers.DateField(required=False, allow_null=True, default=None)
    lecture_obligatoire = serializers.BooleanField(required=False, default=False)
    lecture_profils = serializers.ListField(child=serializers.ChoiceField(choices=Profil.values), required=False, default=list)
    version_prevue = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")


class GdFicheUpdateInput(GdFicheInput):
    reference = serializers.CharField(max_length=60, required=False)
    titre = serializers.CharField(min_length=2, max_length=300, required=False)
    famille = serializers.ChoiceField(choices=Famille.values, required=False)
    rubrique = serializers.ChoiceField(choices=Rubrique.values, required=False)
    niveau = serializers.ChoiceField(choices=Niveau.values, required=False)
    proprietaire = serializers.CharField(min_length=2, max_length=160, required=False)
    instance_adoption = serializers.ChoiceField(choices=Instance.values, required=False)
    taille_max_mo = serializers.IntegerField(required=False)
    decision_taille = serializers.CharField(max_length=300, required=False, allow_blank=True)


def _sans_defauts(serializer_class, raw: dict) -> dict:
    """PATCH : seuls les champs envoyés (pas les valeurs par défaut du serializer)."""
    data = validate(serializer_class, raw)
    return {k: v for k, v in data.items() if k in raw}


def _verifier_resume(data: dict, niveau: str) -> None:
    espaces = data.get("espaces") or []
    if Espace.SITE_PUBLIC in espaces and niveau != Niveau.PUBLIC:
        if niveau != Niveau.INTERNE:
            raise ValidationError("Un document confidentiel ne figure jamais sur le site public.")
    if niveau == Niveau.STRICT and set(espaces) - {Espace.RESERVE, Espace.ADMINISTRATEURS}:
        raise ValidationError("Un document strictement confidentiel ne figure que dans l'espace réservé ou celui des administrateurs.")


def _fiche_par_id(id) -> FicheDocument:
    fiche = FicheDocument.objects.filter(id=id).first()
    if fiche is None:
        raise NotFoundError("Fiche introuvable.")
    return fiche


class RegistreView(DocView):
    required_permission = {"GET": (MANAGE, RIGHTS), "POST": MANAGE}

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireRegistre",
        summary="Registre documentaire",
        description=(
            "Toutes les fiches, leur statut courant et les fichiers attendus. `gd:manage` (Secrétariat Général) ou `gd:rights` "
            "(F4 : métadonnées seulement)."
        ),
        responses={200: OBJ},
    )
    def get(self, request):
        fiches = FicheDocument.objects.prefetch_related("versions").order_by("rubrique", "reference")
        lignes = []
        for fiche in fiches:
            versions = sorted(fiche.versions.all(), key=lambda v: -v.ordre)
            lignes.append(
                {
                    "id": str(fiche.id),
                    "reference": fiche.reference,
                    "titre": fiche.titre,
                    "rubrique": fiche.rubrique,
                    "famille": fiche.famille,
                    "niveau": fiche.niveau,
                    "espaces": fiche.espaces,
                    "proprietaire": fiche.proprietaire,
                    "version_prevue": fiche.version_prevue,
                    "fichier_attendu": fiche.fichier_attendu,
                    "statut_courant": ser._statut_courant(versions),
                    "derniere_version": versions[0].numero if versions else None,
                    "prochaine_revision": fiche.prochaine_revision.isoformat() if fiche.prochaine_revision else None,
                }
            )
        return Response({"data": {"fiches": lignes, "gestion": self.lecteur.est_secretariat}})

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireCreerFiche",
        summary="Créer une fiche",
        description="Référence validée sur les formats de la politique d'archivage, unique et jamais réutilisée (même abrogée) : 409 sinon.",
        request=GdFicheInput,
        responses={201: OBJ},
        errors_=(400, 409),
    )
    def post(self, request):
        data = validate(GdFicheInput, request.data)
        _verifier_resume(data, data["niveau"])
        fiche = services.creer_fiche(self.lecteur, data)
        return Response({"data": ser.fiche_gestion_json(fiche, contenu=True)}, status=201)


class RegistreFicheView(DocView):
    required_permission = {"GET": (MANAGE, RIGHTS), "PATCH": MANAGE}

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireFicheGestion",
        summary="Fiche (back-office)",
        parameters=[P_ID],
        responses={200: OBJ},
        errors_=(404,),
    )
    def get(self, request, id):
        fiche = _fiche_par_id(id)
        return Response({"data": ser.fiche_gestion_json(fiche, contenu=self.lecteur.est_secretariat)})

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireModifierFiche",
        summary="Modifier une fiche",
        description="La référence n'est pas modifiable. Taille maximale 40 Mo : décision du Secrétariat Général obligatoire.",
        parameters=[P_ID],
        request=GdFicheUpdateInput,
        responses={200: OBJ},
        errors_=(400, 404),
    )
    def patch(self, request, id):
        fiche = _fiche_par_id(id)
        data = _sans_defauts(GdFicheUpdateInput, request.data)
        _verifier_resume({"espaces": data.get("espaces", fiche.espaces)}, data.get("niveau", fiche.niveau))
        fiche = services.modifier_fiche(self.lecteur, fiche, data)
        return Response({"data": ser.fiche_gestion_json(fiche, contenu=True)})


class GdNominatifInput(serializers.Serializer):
    user_id = serializers.UUIDField()
    effet = serializers.ChoiceField(choices=EffetNominatif.values)


class GdDroitsInput(serializers.Serializer):
    profils_autorises = serializers.ListField(child=serializers.ChoiceField(choices=Profil.values), required=False)
    profils_exclus = serializers.ListField(child=serializers.ChoiceField(choices=Profil.values), required=False)
    nominatifs = GdNominatifInput(many=True, required=False)


class DroitsView(DocView):
    required_permission = (MANAGE, RIGHTS)

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireDroits",
        summary="Régler les droits d'une fiche",
        description=(
            "Profils autorisés ou exclus et liste nominative (lecteur, relecteur, exclu). Secrétariat Général ou F4. F4 ne peut "
            "ni se désigner lui-même ni être désigné sur un document strictement confidentiel. Journalisé (avant, après)."
        ),
        parameters=[P_ID],
        request=GdDroitsInput,
        responses={200: OBJ},
        errors_=(400, 403, 404),
    )
    def put(self, request, id):
        fiche = _fiche_par_id(id)
        data = _sans_defauts(GdDroitsInput, request.data)
        services.regler_droits(self.lecteur, fiche, data)
        return Response({"data": ser.fiche_gestion_json(fiche, contenu=self.lecteur.est_secretariat)})


class GdTitulairesInput(serializers.Serializer):
    user_ids = serializers.ListField(child=serializers.UUIDField(), max_length=50)


class TitulairesView(DocView):
    required_permission = (MANAGE, RIGHTS)

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireTitulaires",
        summary="Comptes titulaires de la fonction propriétaire",
        description="Ces comptes voient les brouillons et la source Word de la fiche. Journalisé.",
        parameters=[P_ID],
        request=GdTitulairesInput,
        responses={200: OBJ},
        errors_=(400, 404),
    )
    def put(self, request, id):
        fiche = _fiche_par_id(id)
        data = validate(GdTitulairesInput, request.data)
        services.regler_titulaires(self.lecteur, fiche, [str(u) for u in data["user_ids"]])
        return Response({"data": ser.fiche_gestion_json(fiche, contenu=self.lecteur.est_secretariat)})


class GdVersionInput(serializers.Serializer):
    numero = serializers.CharField(max_length=20)
    notes_de_version = serializers.CharField(max_length=4000, required=False, allow_blank=True, default="")
    statut = serializers.ChoiceField(choices=[Statut.BROUILLON, Statut.PROJET, Statut.REMPLACE], required=False, default=Statut.BROUILLON)
    date_adoption = serializers.DateField(required=False, allow_null=True, default=None)
    deliberation = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    date_entree_vigueur = serializers.DateField(required=False, allow_null=True, default=None)


class GdVersionUploadDoc(GdVersionInput):
    pdf = serializers.FileField(help_text="PDF obligatoire (10 Mo, ou 40 Mo sur décision).")
    source = serializers.FileField(required=False, help_text="Source Word (.docx), facultative.")


class DeposerVersionView(DocView):
    required_permission = AUTHENTICATED  # contrôle objet : Secrétariat Général, ou titulaire de la fonction pour un brouillon

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireDeposerVersion",
        summary="Déposer une version",
        description=(
            "Multipart : `pdf` (obligatoire), `source` (.docx, facultatif), `numero` (X.Y croissant, ou « Projet »), notes, statut "
            "initial (brouillon, projet ; remplacé pour reprendre une ancienne version). Le PDF est vérifié, reconstruit, chiffré et "
            "analysé ; empreinte SHA-256, pages et taille calculées au dépôt. Un numéro existant est refusé (409) : un fichier "
            "déposé n'est jamais remplacé."
        ),
        parameters=[P_ID],
        request={"multipart/form-data": GdVersionUploadDoc},
        responses={201: OBJ},
        errors_=(400, 403, 404, 409, 413),
    )
    def post(self, request, id):
        fiche = _fiche_par_id(id)
        data = validate(GdVersionInput, {k: request.data.get(k) for k in GdVersionInput().fields if request.data.get(k) not in (None, "")})
        fichier_pdf = request.FILES.get("pdf")
        if fichier_pdf is None:
            raise ValidationError("Le fichier PDF est obligatoire.")
        fichier_source = request.FILES.get("source")
        version = services.deposer_version(
            self.lecteur,
            fiche,
            numero=data["numero"],
            pdf_bytes=fichier_pdf.read(),
            pdf_nom=fichier_pdf.name,
            source_bytes=fichier_source.read() if fichier_source else None,
            source_nom=fichier_source.name if fichier_source else "",
            notes=data["notes_de_version"],
            statut=data["statut"],
            date_adoption=data["date_adoption"],
            deliberation=data["deliberation"],
            date_entree_vigueur=data["date_entree_vigueur"],
        )
        return Response({"data": ser.version_json(version, gestion=True)}, status=201)


class GdStatutInput(serializers.Serializer):
    statut = serializers.ChoiceField(choices=[Statut.BROUILLON, Statut.PROJET, Statut.ADOPTE, Statut.ABROGE])
    date_adoption = serializers.DateField(required=False, allow_null=True, default=None)
    deliberation = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    date_entree_vigueur = serializers.DateField(required=False, allow_null=True, default=None)


class StatutView(DocView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireStatut",
        summary="Changer le statut d'une version",
        description=(
            "Brouillon → projet → adopté (date et délibération obligatoires ; la version adoptée précédente passe à « remplacé », "
            "notifications) ; adopté → abrogé (délibération). Un seul « adopté » par référence."
        ),
        parameters=[P_ID],
        request=GdStatutInput,
        responses={200: OBJ},
        errors_=(400, 404, 409),
    )
    def post(self, request, id):
        version = VersionDocument.objects.select_related("fiche").filter(id=id).first()
        if version is None:
            raise NotFoundError("Version introuvable.")
        data = validate(GdStatutInput, request.data)
        version = services.changer_statut(
            self.lecteur,
            version,
            data["statut"],
            date_adoption=data["date_adoption"],
            deliberation=data["deliberation"],
            date_entree_vigueur=data["date_entree_vigueur"],
        )
        return Response({"data": ser.version_json(version, gestion=True)})


class AccusesView(DocView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireAccuses",
        summary="Accusés de lecture d'une fiche",
        description="Tableau de bord du Secrétariat Général : qui a accusé lecture de la version en vigueur, qui ne l'a pas encore fait.",
        parameters=[P_ID],
        responses={200: OBJ},
        errors_=(404,),
    )
    def get(self, request, id):
        from gestion_documentaire.notifications import personnes_attendues

        fiche = _fiche_par_id(id)
        version = access.version_en_vigueur(fiche)
        if version is None or not fiche.lecture_obligatoire:
            return Response({"data": {"version": None, "faits": [], "attendus": []}})
        faits = [
            {"user_id": str(a.user_id), "nom": a.user.full_name, "email": a.user.email, "le": a.accepte_le.isoformat()}
            for a in version.accuses.select_related("user").order_by("accepte_le")
        ]
        attendus = [{"user_id": str(u.id), "nom": u.full_name, "email": u.email} for u in personnes_attendues(fiche, version)]
        return Response({"data": {"version": version.numero, "faits": faits, "attendus": attendus}})


class ComptesView(DocView):
    required_permission = (MANAGE, RIGHTS)

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireComptes",
        summary="Chercher un compte à désigner",
        description="Nom ou adresse (3 caractères au moins) ; 20 résultats au plus, comptes actifs.",
        parameters=[OpenApiParameter("q", str)],
        responses={200: OBJ},
    )
    def get(self, request):
        from accounts.models import User
        from core.enums import UserStatus

        terme = (request.query_params.get("q") or "").strip()
        if len(terme) < 3:
            return Response({"data": []})
        comptes = (
            User.objects.filter(status=UserStatus.ACTIVE)
            .filter(Q(full_name__icontains=terme) | Q(email__icontains=terme))
            .prefetch_related("roles")
            .order_by("full_name")[:20]
        )
        return Response(
            {"data": [{"id": str(u.id), "nom": u.full_name, "email": u.email, "roles": [r.role for r in u.roles.all()]} for u in comptes]}
        )


class JournalView(DocView):
    required_permission = JOURNAL

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireJournal",
        summary="Journal du module Documents",
        description=(
            "Lignes `gd.*` du journal d'audit de la plateforme (ajout seul imposé par la base, empreintes chaînées) : créations, "
            "dépôts, statuts, droits, consultations, téléchargements, refus, accusés de lecture, alertes. F4, Référent protection "
            "des données et audit interne. Filtres : reference, action, depuis, jusqua ; 200 lignes par page."
        ),
        parameters=[
            OpenApiParameter("reference", str),
            OpenApiParameter("action", str),
            OpenApiParameter("depuis", OpenApiTypes.DATE),
            OpenApiParameter("jusqua", OpenApiTypes.DATE),
            OpenApiParameter("page", int),
        ],
        responses={200: OBJ},
    )
    def get(self, request):
        from accounts.models import User
        from core.models import AuditLog

        lignes = AuditLog.objects.filter(action__startswith="gd.").order_by("-sequence")
        params = request.query_params
        if params.get("reference"):
            lignes = lignes.filter(after_json__reference=references.normaliser(params["reference"]))
        if params.get("action"):
            lignes = lignes.filter(action=f"gd.{params['action']}" if not params["action"].startswith("gd.") else params["action"])
        for cle, op in (("depuis", "gte"), ("jusqua", "lte")):
            if params.get(cle):
                try:
                    jour = datetime.date.fromisoformat(params[cle])
                except ValueError as exc:
                    raise ValidationError("Date invalide (AAAA-MM-JJ).") from exc
                lignes = lignes.filter(**{f"created_at__date__{op}": jour})
        try:
            page = max(1, int(params.get("page") or 1))
        except ValueError:
            page = 1
        total = lignes.count()
        tranche = list(lignes[(page - 1) * 200 : page * 200])
        noms = {str(u.id): u.full_name for u in User.objects.filter(id__in=[log.user_id for log in tranche if log.user_id])}
        return Response(
            {
                "data": {
                    "total": total,
                    "page": page,
                    "lignes": [
                        {
                            "sequence": log.sequence,
                            "le": log.created_at.isoformat(),
                            "action": log.action,
                            "compte": noms.get(str(log.user_id)) if log.user_id else None,
                            "user_id": str(log.user_id) if log.user_id else None,
                            "details": log.after_json,
                            "ip": log.ip_address,
                        }
                        for log in tranche
                    ],
                }
            }
        )


class ReferentielView(DocView):
    required_permission = AUTHENTICATED

    @api_doc(
        tag=TAG_GESTION,
        operation_id="documentaireReferentiel",
        summary="Listes du module Documents",
        description="Familles, rubriques, niveaux, espaces, instances, profils, statuts et effets nominatifs, avec leurs libellés.",
        responses={200: OBJ},
    )
    def get(self, request):
        def liste(choices):
            return [{"value": v, "label": label} for v, label in choices.choices]

        return Response(
            {
                "data": {
                    "familles": liste(Famille),
                    "rubriques": liste(Rubrique),
                    "niveaux": liste(Niveau),
                    "espaces": liste(Espace),
                    "instances": liste(Instance),
                    "profils": liste(Profil),
                    "statuts": liste(Statut),
                    "effets": liste(EffetNominatif),
                    "formats_reference": [nom for nom, _ in references.FORMATS],
                }
            }
        )


def uuid_or_404(value):
    try:
        return uuid.UUID(str(value))
    except ValueError as exc:
        raise NotFoundError("Introuvable.") from exc
