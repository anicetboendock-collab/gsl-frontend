"""
Routes /api/v1 du controle des classeurs du Programme (specification GCL-CLS-2026-01-DEV).

Titulaire (`classeur:use`) : outils proposes a son profil, delivrance d'un exemplaire numerote, ses exemplaires, depot.
Titulaire, delegataire ou suivi (`classeur:use` ou `classeur:read-all`, propriete verifiee par le service, 404 sinon) :
fiche de l'exemplaire et historique, fichiers, comparaison de deux versions ou d'un fichier, rapports PDF et CSV.
Public : verification d'un numero (30 par minute et par adresse IP), sans nom complet ni contenu ni montant.
Administration (`classeur:manage`) : versions de modele, retrait, revocation ; liste des exemplaires (et `classeur:read-all`).
Toute route repond 404 `CLASSEURS_DISABLED` tant que `CLASSEURS_ENABLED` est faux (apres le controle d'acces).
"""

from django.conf import settings
from django.db.models import Q
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from classeurs import rapport_pdf, services
from classeurs.inputs import DepotForm, FichierForm, MotifInput, VersionModeleForm, VersionModeleInput
from classeurs.models import Exemplaire, IssueDepot, Outil, StatutExemplaire, StatutRecalcul, StatutVersionModele, TypeExemplaire
from core.errors import PayloadTooLargeError, ValidationError
from core.openapi import api_doc, doc_serializer, envelope
from core.ratelimit import check_rate_limit
from core.throttling import client_ip
from core.validators import validate
from core.views import ApiView

TAG = "Classeurs du Programme"
TAG_ADMIN = "Classeurs du Programme (administration)"
OWN = (services.USE, services.READ_ALL)

# --- Schemas de documentation -----------------------------------------------------------------------------------------

Ecart = doc_serializer(
    "ClasseurEcart",
    {
        "nature": serializers.ChoiceField(choices=["STRUCTURE", "DONNEE"]),
        "feuille": serializers.CharField(),
        "cellule": serializers.CharField(),
        "libelleLigne": serializers.CharField(allow_null=True),
        "libelleColonne": serializers.CharField(allow_null=True),
        "avant": serializers.CharField(allow_null=True),
        "apres": serializers.CharField(allow_null=True),
    },
    "Ecart du rapport de comparaison (section 7.3) ; valeurs normalisees GCL-EMP-1.",
)
EcartResultat = doc_serializer(
    "ClasseurEcartResultat",
    {
        "nature": serializers.CharField(),
        "message": serializers.CharField(),
        "feuille": serializers.CharField(),
        "cellule": serializers.CharField(),
        "affiche": serializers.CharField(allow_null=True),
        "recalcule": serializers.CharField(allow_null=True),
    },
)
RecalculDoc = doc_serializer(
    "ClasseurRecalcul",
    {
        "statut": serializers.ChoiceField(choices=StatutRecalcul.values),
        "statutLibelle": serializers.CharField(),
        "moteur": serializers.CharField(),
        "message": serializers.CharField(allow_null=True),
        "creeLe": serializers.DateTimeField(),
        "ecarts": EcartResultat(many=True),
    },
)
OutilDoc = doc_serializer(
    "ClasseurOutil",
    {
        "code": serializers.CharField(),
        "reference": serializers.CharField(),
        "libelle": serializers.CharField(),
        "version": serializers.CharField(allow_null=True),
        "disponible": serializers.BooleanField(),
    },
)
ExemplaireDoc = doc_serializer(
    "ClasseurExemplaire",
    {
        "identifiant": serializers.CharField(),
        "outil": serializers.CharField(),
        "outilLibelle": serializers.CharField(),
        "version": serializers.CharField(),
        "type": serializers.ChoiceField(choices=TypeExemplaire.values),
        "typeLibelle": serializers.CharField(),
        "statut": serializers.ChoiceField(choices=StatutExemplaire.values),
        "statutLibelle": serializers.CharField(),
        "delivreLe": serializers.DateTimeField(),
        "derniereVersion": serializers.IntegerField(),
        "dernierDepotLe": serializers.DateTimeField(allow_null=True),
        "empreinteStructure": serializers.CharField(),
        "empreinteDonnees": serializers.CharField(),
        "urlVerification": serializers.CharField(),
        "titulaireNom": serializers.CharField(),
        "estTitulaire": serializers.BooleanField(),
        "revoqueLe": serializers.DateTimeField(allow_null=True),
        "motifRevocation": serializers.CharField(allow_null=True),
    },
)
VersionDoc = doc_serializer(
    "ClasseurVersionExemplaire",
    {
        "numero": serializers.IntegerField(),
        "origine": serializers.CharField(),
        "creeLe": serializers.DateTimeField(),
        "auteurNom": serializers.CharField(allow_null=True),
        "empreinteStructure": serializers.CharField(),
        "empreinteDonnees": serializers.CharField(),
        "nombreEcarts": serializers.IntegerField(),
        "recalcul": RecalculDoc(allow_null=True),
    },
)
DepotDoc = doc_serializer(
    "ClasseurDepot",
    {
        "id": serializers.UUIDField(),
        "identifiant": serializers.CharField(),
        "creeLe": serializers.DateTimeField(),
        "deposantNom": serializers.CharField(allow_null=True),
        "nomFichier": serializers.CharField(),
        "issue": serializers.ChoiceField(choices=IssueDepot.values),
        "issueLibelle": serializers.CharField(),
        "accepte": serializers.BooleanField(),
        "structureConforme": serializers.BooleanField(),
        "donneesIdentiques": serializers.BooleanField(),
        "versionComparee": serializers.IntegerField(),
        "nouvelleVersion": serializers.IntegerField(allow_null=True),
        "analyseAntivirale": serializers.CharField(),
        "ecarts": Ecart(many=True),
        "recalcul": RecalculDoc(allow_null=True),
    },
)
DetailDoc = doc_serializer(
    "ClasseurExemplaireDetail",
    {"exemplaire": ExemplaireDoc(), "versions": VersionDoc(many=True), "depots": DepotDoc(many=True)},
)
ComparaisonDoc = doc_serializer(
    "ClasseurComparaison",
    {
        "identifiantFichier": serializers.CharField(allow_null=True),
        "memeExemplaire": serializers.BooleanField(),
        "versionComparee": serializers.IntegerField(),
        "structureConforme": serializers.BooleanField(),
        "donneesIdentiques": serializers.BooleanField(),
        "ecarts": Ecart(many=True),
    },
)
ComparaisonVersionsDoc = doc_serializer(
    "ClasseurComparaisonVersions", {"de": serializers.IntegerField(), "a": serializers.IntegerField(), "ecarts": Ecart(many=True)}
)
VerificationDoc = doc_serializer(
    "ClasseurVerification",
    {
        "authentique": serializers.BooleanField(),
        "identifiant": serializers.CharField(),
        "outil": serializers.CharField(),
        "version": serializers.CharField(),
        "type": serializers.ChoiceField(choices=TypeExemplaire.values),
        "typeLibelle": serializers.CharField(),
        "delivreLe": serializers.DateField(),
        "statut": serializers.CharField(),
        "statutLibelle": serializers.CharField(),
        "revoqueLe": serializers.DateField(allow_null=True),
        "titulaireInitiales": serializers.CharField(allow_null=True),
    },
    "Verification publique (section 9) : jamais le nom complet du titulaire, ni le contenu, ni un montant.",
)
VersionModeleDoc = doc_serializer(
    "ClasseurVersionModele",
    {
        "id": serializers.UUIDField(),
        "version": serializers.CharField(),
        "libelleVersion": serializers.CharField(),
        "identifiantModele": serializers.CharField(),
        "statut": serializers.ChoiceField(choices=StatutVersionModele.values),
        "statutLibelle": serializers.CharField(),
        "empreinteStructure": serializers.CharField(),
        "empreinteDonnees": serializers.CharField(),
        "nomFichier": serializers.CharField(),
        "tailleOctets": serializers.IntegerField(),
        "miseEnLigneLe": serializers.DateTimeField(),
        "remplaceeLe": serializers.DateTimeField(allow_null=True),
        "accepteeJusquau": serializers.DateTimeField(allow_null=True),
        "retireeLe": serializers.DateTimeField(allow_null=True),
        "motifRetrait": serializers.CharField(allow_null=True),
        "exemplaires": serializers.IntegerField(),
    },
)
OutilAdminDoc = doc_serializer(
    "ClasseurOutilAdmin",
    {
        "code": serializers.CharField(),
        "reference": serializers.CharField(),
        "libelle": serializers.CharField(),
        "roles": serializers.ListField(child=serializers.CharField()),
        "actif": serializers.BooleanField(),
        "dernierNumero": serializers.IntegerField(),
        "versions": VersionModeleDoc(many=True),
    },
)
ParametresDoc = doc_serializer(
    "ClasseurParametres",
    {
        "delaiVersionPrecedenteJours": serializers.IntegerField(),
        "conservationAnnees": serializers.IntegerField(),
        "tailleMaxMo": serializers.IntegerField(),
        "moteurRecalcul": serializers.CharField(),
        "moteurDisponible": serializers.BooleanField(),
    },
    "Points a valider par l'Incubateur (section 10) et moteur de recalcul (section 8).",
)
AdminOutilsDoc = doc_serializer("ClasseurAdminOutils", {"parametres": ParametresDoc(), "outils": OutilAdminDoc(many=True)})
ExemplaireAdminDoc = doc_serializer(
    "ClasseurExemplaireAdmin",
    {"exemplaire": ExemplaireDoc(), "titulaireEmail": serializers.CharField(), "nombreDepots": serializers.IntegerField()},
)
AdminListeDoc = doc_serializer("ClasseurAdminListe", {"total": serializers.IntegerField(), "items": ExemplaireAdminDoc(many=True)})

ID = OpenApiParameter("identifiant", str, OpenApiParameter.PATH, description="Identifiant GCL-CLS-[outil]-[NNNNNN].")
CODE = OpenApiParameter("code", str, OpenApiParameter.PATH, description="Code de l'outil, ex. DTI-2026-01.")
DEPOT_ID = OpenApiParameter("depot", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant du depot.")
VERSION_ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la version de modele.")
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


# --- Serialisation -----------------------------------------------------------------------------------------------------


def _recalcul_json(recalcul) -> dict | None:
    if recalcul is None:
        return None
    return {
        "statut": recalcul.statut,
        "statut_libelle": recalcul.get_statut_display(),
        "moteur": recalcul.moteur,
        "message": recalcul.message or None,
        "cree_le": recalcul.cree_le,
        "ecarts": recalcul.ecarts,
    }


def _dernier_recalcul(version):
    if version is None:
        return None
    return version.recalculs.order_by("-cree_le").first()


def exemplaire_json(exemplaire: Exemplaire, auth) -> dict:
    return {
        "identifiant": exemplaire.identifiant,
        "outil": exemplaire.outil.code,
        "outil_libelle": exemplaire.outil.libelle,
        "version": exemplaire.version_modele.version,
        "type": exemplaire.type,
        "type_libelle": TypeExemplaire(exemplaire.type).label,
        "statut": exemplaire.statut,
        "statut_libelle": services.statut_public(exemplaire),
        "delivre_le": exemplaire.delivre_le,
        "derniere_version": exemplaire.derniere_version,
        "dernier_depot_le": exemplaire.dernier_depot_le,
        "empreinte_structure": exemplaire.empreinte_structure,
        "empreinte_donnees": exemplaire.empreinte_donnees,
        "url_verification": services.url_verification(exemplaire.identifiant),
        "titulaire_nom": exemplaire.titulaire_nom,
        "est_titulaire": str(exemplaire.titulaire_id) == str(auth.user_id),
        "revoque_le": exemplaire.revoque_le,
        "motif_revocation": exemplaire.motif_revocation or None,
    }


def depot_json(depot) -> dict:
    return {
        "id": depot.id,
        "identifiant": depot.exemplaire.identifiant,
        "cree_le": depot.cree_le,
        "deposant_nom": getattr(depot.deposant, "full_name", None),
        "nom_fichier": depot.nom_fichier,
        "issue": depot.issue,
        "issue_libelle": IssueDepot(depot.issue).label,
        "accepte": depot.issue in (IssueDepot.NOUVELLE_VERSION, IssueDepot.SANS_MODIFICATION, IssueDepot.CONFORME),
        "structure_conforme": depot.structure_conforme,
        "donnees_identiques": depot.donnees_identiques,
        "version_comparee": depot.version_comparee,
        "nouvelle_version": depot.version.numero if depot.version else None,
        "analyse_antivirale": depot.analyse_antivirale,
        "ecarts": depot.rapport,
        "recalcul": _recalcul_json(_dernier_recalcul(depot.version)),
    }


def version_modele_json(version) -> dict:
    from datetime import timedelta

    jusqu = version.remplacee_le + timedelta(days=int(settings.CLASSEURS_DELAI_VERSION_PRECEDENTE_JOURS)) if version.remplacee_le else None
    return {
        "id": version.id,
        "version": version.version,
        "libelle_version": version.libelle_version,
        "identifiant_modele": version.identifiant_modele,
        "statut": version.statut,
        "statut_libelle": StatutVersionModele(version.statut).label,
        "empreinte_structure": version.empreinte_structure,
        "empreinte_donnees": version.empreinte_donnees,
        "nom_fichier": version.nom_fichier,
        "taille_octets": version.taille_octets,
        "mise_en_ligne_le": version.mise_en_ligne_le,
        "remplacee_le": version.remplacee_le,
        "acceptee_jusquau": jusqu if version.statut == StatutVersionModele.REMPLACEE else None,
        "retiree_le": version.retiree_le,
        "motif_retrait": version.motif_retrait or None,
        "exemplaires": version.exemplaires.count(),
    }


def _fichier(content: bytes, content_type: str, nom: str) -> HttpResponse:
    response = HttpResponse(content, content_type=content_type)
    response["Content-Disposition"] = f'attachment; filename="{nom}"'
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def _upload(request) -> tuple[bytes, str]:
    try:
        longueur = int(request.META.get("CONTENT_LENGTH") or 0)
    except ValueError:
        longueur = 0
    if longueur > int(settings.CLASSEURS_TAILLE_MAX_MO) * 1024 * 1024 + 64 * 1024:
        raise PayloadTooLargeError(f"Fichier trop volumineux : {settings.CLASSEURS_TAILLE_MAX_MO} Mo au plus.")
    upload = request.FILES.get("file")
    if upload is None:
        raise ValidationError("Aucun fichier fourni.")
    return upload.read(), upload.name or "classeur.xlsx"


def _entier(valeur, defaut=None):
    if valeur in (None, ""):
        return defaut
    try:
        return int(valeur)
    except (TypeError, ValueError) as exc:
        raise ValidationError("Paramètre numérique invalide.") from exc


class ClasseursView(ApiView):
    """Drapeau `CLASSEURS_ENABLED` verifie apres l'authentification, la limite de debit et le controle d'acces."""

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        services.assert_enabled()


# --- Titulaire ---------------------------------------------------------------------------------------------------------


class OutilsView(ClasseursView):
    required_permission = services.USE

    @api_doc(
        tag=TAG,
        operation_id="classeursOutils",
        summary="Classeurs proposés à mon profil",
        description=(
            "`classeur:use`. Outils dont le profil du compte peut obtenir "
            "un exemplaire numéroté ; `disponible` faux sans modèle enregistré."
        ),
        responses={200: envelope(OutilDoc, many=True)},
    )
    def get(self, request):
        return Response({"data": services.outils_disponibles(self.auth)})


class DelivranceView(ClasseursView):
    required_permission = services.USE

    @api_doc(
        tag=TAG,
        operation_id="classeursDelivrer",
        summary="Obtenir un exemplaire numéroté",
        description=(
            "`classeur:use`, profil admis par l'outil. Exemplaire GCL-CLS-[outil]-[NNNNNN] fabriqué à partir du modèle en vigueur : feuille "
            "« Contrôle » (QR code, code-barres Code 128), feuille « _identite » très masquée, feuilles et structure protégées par un mot "
            "de passe aléatoire propre à l'exemplaire (jamais communiqué). Le fichier se télécharge ensuite par GET .../fichier."
        ),
        parameters=[CODE],
        request=None,
        responses={201: envelope(ExemplaireDoc)},
        errors_=(404, 409),
    )
    def post(self, request, code):
        from accounts.models import User

        user = User.objects.filter(id=self.auth.user_id).only("full_name").first()
        exemplaire = services.delivrer(self.auth, code, titulaire_nom=(user.full_name if user else "") or "Titulaire")
        exemplaire = Exemplaire.objects.select_related("outil", "version_modele").get(pk=exemplaire.pk)
        return Response({"data": exemplaire_json(exemplaire, self.auth)}, status=201)


class MesExemplairesView(ClasseursView):
    required_permission = services.USE

    @api_doc(
        tag=TAG,
        operation_id="classeursMesExemplaires",
        summary="Mes exemplaires",
        description="`classeur:use`. Exemplaires délivrés au compte, les plus récents d'abord.",
        responses={200: envelope(ExemplaireDoc, many=True)},
    )
    def get(self, request):
        return Response({"data": [exemplaire_json(e, self.auth) for e in services.mes_exemplaires(self.auth)[:200]]})


class DepotView(ClasseursView):
    required_permission = services.USE

    @api_doc(
        tag=TAG,
        operation_id="classeursDeposer",
        summary="Déposer un classeur",
        description=(
            "`classeur:use`. Multipart, champ `file`. Contrôles dans l'ordre de la section 7.1 : fichier (.xlsx, 10 Mo, sans macro ni lien "
            "externe, analyse antivirale), identité (`CLASSEUR_INCONNU`, 422), titulaire ou délégataire (403), statut (`CLASSEUR_REVOQUE`, "
            "`CLASSEUR_VERSION_RETIREE`, `CLASSEUR_VERSION_REMPLACEE`, 409), structure puis données. Issue (section 7.2) : `NOUVELLE_VERSION`, "
            "`SANS_MODIFICATION`, `REFUSE_STRUCTURE` (rapport des cellules en cause), `CONFORME` ou `NON_CONFORME` (résultat officiel)."
        ),
        request={"multipart/form-data": DepotForm},
        responses={201: envelope(DepotDoc)},
        errors_=(400, 403, 409, 413, 422),
    )
    def post(self, request):
        data, nom = _upload(request)
        attendu = (request.data.get("identifiant") or "").strip() or None
        depot = services.deposer(self.auth, data, nom, attendu=attendu)
        return Response({"data": depot_json(depot)}, status=201)


# --- Titulaire, delegataire, suivi ---------------------------------------------------------------------------------------


class ExemplaireView(ClasseursView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="classeursExemplaire",
        summary="Fiche et historique d'un exemplaire",
        description=(
            "Titulaire, délégataire ou `classeur:read-all` (404 sinon). "
            "Versions (empreintes, auteur, recalcul) et dépôts avec leur rapport."
        ),
        parameters=[ID],
        responses={200: envelope(DetailDoc)},
        errors_=(404,),
    )
    def get(self, request, identifiant):
        exemplaire = services.exemplaire_lisible(self.auth, identifiant)
        versions = []
        for v in exemplaire.versions.select_related("auteur").order_by("numero"):
            versions.append(
                {
                    "numero": v.numero,
                    "origine": v.origine,
                    "cree_le": v.cree_le,
                    "auteur_nom": getattr(v.auteur, "full_name", None),
                    "empreinte_structure": v.empreinte_structure,
                    "empreinte_donnees": v.empreinte_donnees,
                    "nombre_ecarts": len(v.rapport or []),
                    "recalcul": _recalcul_json(_dernier_recalcul(v)),
                }
            )
        depots = [depot_json(d) for d in exemplaire.depots.select_related("deposant", "version", "exemplaire")[:100]]
        return Response({"data": {"exemplaire": exemplaire_json(exemplaire, self.auth), "versions": versions, "depots": depots}})


class FichierView(ClasseursView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="classeursFichier",
        summary="Télécharger l'exemplaire (ou une version déposée)",
        description=(
            "Titulaire, délégataire ou `classeur:read-all`. Sans `version` "
            ": copie exacte du fichier délivré ; sinon la version n déposée."
        ),
        parameters=[ID, OpenApiParameter("version", int, description="Numéro de version (0 : fichier délivré).")],
        responses={(200, XLSX): OpenApiResponse(OpenApiTypes.BINARY, description="Classeur .xlsx (pièce jointe).")},
        errors_=(404,),
    )
    def get(self, request, identifiant):
        exemplaire = services.exemplaire_lisible(self.auth, identifiant)
        data, nom = services.fichier_version(exemplaire, _entier(request.query_params.get("version"), 0))
        from core.audit import write_audit_log

        write_audit_log(user_id=self.auth.user_id, action="classeur.telechargement", resource_type="Exemplaire", resource_id=exemplaire.id)
        return _fichier(data, XLSX, nom)


class ComparaisonView(ClasseursView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="classeursComparerVersions",
        summary="Comparer deux versions d'un exemplaire",
        description=(
            "Titulaire, délégataire ou `classeur:read-all`. Écarts cellule "
            "par cellule entre les versions `de` et `a` (0 : fichier délivré)."
        ),
        parameters=[
            ID,
            OpenApiParameter("de", int, required=True, description="Version de départ."),
            OpenApiParameter("a", int, required=True, description="Version d'arrivée."),
        ],
        responses={200: envelope(ComparaisonVersionsDoc)},
        errors_=(400, 404),
    )
    def get(self, request, identifiant):
        exemplaire = services.exemplaire_lisible(self.auth, identifiant)
        de, a = _entier(request.query_params.get("de")), _entier(request.query_params.get("a"))
        if de is None or a is None:
            raise ValidationError("Indiquez les deux versions à comparer.")
        return Response({"data": {"de": de, "a": a, "ecarts": services.comparer_versions(exemplaire, de, a)}})

    @api_doc(
        tag=TAG,
        operation_id="classeursComparerFichier",
        summary="Comparer un fichier à l'exemplaire enregistré",
        description=(
            "Titulaire, délégataire ou `classeur:read-all`. Multipart, champ `file` ; mêmes contrôles de fichier que le dépôt. Rien n'est "
            "enregistré (opération journalisée)."
        ),
        parameters=[ID],
        request={"multipart/form-data": FichierForm},
        responses={200: envelope(ComparaisonDoc)},
        errors_=(400, 404, 413),
    )
    def post(self, request, identifiant):
        data, nom = _upload(request)
        return Response({"data": services.comparer_fichier(self.auth, identifiant, data, nom)})


class RapportPdfView(ClasseursView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="classeursRapportPdf",
        summary="Rapport de comparaison d'un dépôt (PDF)",
        description="Titulaire, délégataire ou `classeur:read-all`.",
        parameters=[ID, DEPOT_ID],
        responses={(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="Rapport PDF (pièce jointe).")},
        errors_=(404,),
    )
    def get(self, request, identifiant, depot):
        objet = services.get_depot(self.auth, identifiant, depot)
        contenu = rapport_pdf.construire(objet, recalcul=_dernier_recalcul(objet.version))
        return _fichier(contenu, "application/pdf", f"Rapport_{objet.exemplaire.identifiant}_{objet.cree_le:%Y%m%d-%H%M}.pdf")


class RapportCsvView(ClasseursView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="classeursRapportCsv",
        summary="Rapport de comparaison d'un dépôt (CSV)",
        description=(
            "Titulaire, délégataire ou `classeur:read-all`. Point-virgule, "
            "UTF-8 avec BOM ; valeurs commençant par =, +, - ou @ neutralisées."
        ),
        parameters=[ID, DEPOT_ID],
        responses={(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier CSV (pièce jointe).")},
        errors_=(404,),
    )
    def get(self, request, identifiant, depot):
        objet = services.get_depot(self.auth, identifiant, depot)
        contenu = services.rapport_csv(objet.rapport).encode("utf-8")
        return _fichier(contenu, "text/csv; charset=utf-8", f"Rapport_{objet.exemplaire.identifiant}_{objet.cree_le:%Y%m%d-%H%M}.csv")


# --- Public ------------------------------------------------------------------------------------------------------------


class VerificationView(ClasseursView):
    public = True

    @api_doc(
        tag=TAG,
        operation_id="classeursVerifier",
        summary="Vérifier un exemplaire (page publique du QR code)",
        description=(
            "Public, 30 vérifications par minute et par adresse IP. « Exemplaire authentique » : outil, version, type, date de délivrance, "
            "statut et initiales du titulaire seulement. 404 : « Aucun exemplaire ne porte ce numéro »."
        ),
        parameters=[ID],
        responses={200: envelope(VerificationDoc)},
        errors_=(404,),
    )
    def get(self, request, identifiant):
        check_rate_limit(f"classeur-verification:{client_ip()}", int(settings.CLASSEURS_VERIFICATIONS_PAR_MINUTE), 60)
        return Response({"data": services.verification_publique(identifiant)})


# --- Administration ----------------------------------------------------------------------------------------------------


class AdminOutilsView(ClasseursView):
    required_permission = (services.MANAGE, services.READ_ALL)

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="adminClasseursOutils",
        summary="Outils, versions de modèle et paramètres",
        description="`classeur:manage` ou `classeur:read-all`. Paramètres à valider par l'Incubateur et moteur de recalcul.",
        responses={200: envelope(AdminOutilsDoc)},
    )
    def get(self, request):
        from classeurs import recalcul

        moteur = recalcul.moteur()
        outils = []
        for outil in Outil.objects.prefetch_related("versions"):
            outils.append(
                {
                    "code": outil.code,
                    "reference": outil.reference,
                    "libelle": outil.libelle,
                    "roles": outil.roles,
                    "actif": outil.actif,
                    "dernier_numero": outil.dernier_numero,
                    "versions": [version_modele_json(v) for v in outil.versions.order_by("-mise_en_ligne_le")],
                }
            )
        parametres = {
            "delai_version_precedente_jours": int(settings.CLASSEURS_DELAI_VERSION_PRECEDENTE_JOURS),
            "conservation_annees": int(settings.CLASSEURS_CONSERVATION_ANNEES),
            "taille_max_mo": int(settings.CLASSEURS_TAILLE_MAX_MO),
            "moteur_recalcul": moteur.nom,
            "moteur_disponible": moteur.disponible(),
        }
        return Response({"data": {"parametres": parametres, "outils": outils}})


class AdminVersionsView(ClasseursView):
    required_permission = services.MANAGE

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="adminClasseursEnregistrerVersion",
        summary="Enregistrer une version de modèle",
        description=(
            "`classeur:manage`. Multipart : `outil`, `version`, `libelleVersion`, `file`. Maquette contrôlée (feuille « Contrôle » en deuxième "
            "position, « _identite » très masquée, type MODELE, outil concordant) ; l'empreinte de structure de référence est calculée et "
            "conservée. La version en vigueur devient « remplacée » (exemplaires acceptés pendant le délai paramétré)."
        ),
        request={"multipart/form-data": VersionModeleForm},
        responses={201: envelope(VersionModeleDoc)},
        errors_=(400, 404, 409, 413),
    )
    def post(self, request):
        data, nom = _upload(request)
        champs = validate(
            VersionModeleInput,
            {k: request.data.get(k) for k in ("outil", "version", "libelle_version") if request.data.get(k) is not None},
        )
        version = services.enregistrer_version(
            self.auth,
            outil_code=champs["outil"],
            version=champs["version"],
            libelle_version=champs["libelle_version"],
            data=data,
            nom_fichier=nom,
        )
        return Response({"data": version_modele_json(version)}, status=201)


class AdminRetraitView(ClasseursView):
    required_permission = services.MANAGE

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="adminClasseursRetirerVersion",
        summary="Retirer une version de modèle",
        description="`classeur:manage`. Plus aucun exemplaire n'est délivré ni accepté au dépôt pour cette version. Motif journalisé.",
        parameters=[VERSION_ID],
        request=MotifInput,
        responses={200: envelope(VersionModeleDoc)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(MotifInput, request.data)
        return Response({"data": version_modele_json(services.retirer_version(self.auth, id, data["motif"]))})


class AdminExemplairesView(ClasseursView):
    required_permission = (services.MANAGE, services.READ_ALL)

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="adminClasseursExemplaires",
        summary="Registre des exemplaires",
        description=(
            "`classeur:manage` ou `classeur:read-all`. 200 au plus, les plus "
            "récents d'abord ; filtres `outil`, `statut`, `q` (identifiant ou titulaire)."
        ),
        parameters=[
            OpenApiParameter("outil", str, description="Code de l'outil."),
            OpenApiParameter("statut", str, enum=StatutExemplaire.values, description="Statut."),
            OpenApiParameter("q", str, description="Identifiant, nom ou courriel du titulaire."),
        ],
        responses={200: envelope(AdminListeDoc)},
    )
    def get(self, request):
        qs = Exemplaire.objects.select_related("outil", "version_modele", "titulaire")
        outil, statut, q = (request.query_params.get(k) for k in ("outil", "statut", "q"))
        if outil:
            qs = qs.filter(outil__code=outil)
        if statut in StatutExemplaire.values:
            qs = qs.filter(statut=statut)
        if q:
            q = q.strip()[:120]
            qs = qs.filter(Q(identifiant__icontains=q) | Q(titulaire_nom__icontains=q) | Q(titulaire__email__icontains=q))
        items = [
            {"exemplaire": exemplaire_json(e, self.auth), "titulaire_email": e.titulaire.email, "nombre_depots": e.depots.count()}
            for e in qs.order_by("-delivre_le")[:200]
        ]
        return Response({"data": {"total": qs.count(), "items": items}})


class AdminRevocationView(ClasseursView):
    required_permission = services.MANAGE

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="adminClasseursRevoquer",
        summary="Révoquer un exemplaire",
        description=(
            "`classeur:manage`. Soupçon de fraude, compte clôturé, erreur de délivrance "
            ": motif obligatoire, journalisé ; affiché « Exemplaire révoqué le [date] »."
        ),
        parameters=[ID],
        request=MotifInput,
        responses={200: envelope(ExemplaireDoc)},
        errors_=(404, 409),
    )
    def post(self, request, identifiant):
        data = validate(MotifInput, request.data)
        exemplaire = services.revoquer(self.auth, identifiant, data["motif"])
        exemplaire = Exemplaire.objects.select_related("outil", "version_modele").get(pk=exemplaire.pk)
        return Response({"data": exemplaire_json(exemplaire, self.auth)})
