"""
Routes /api/v1 des fiches de la page Gouvernance (« Le Conseil d'Administration », « Rencontrer notre équipe »).

Public (sans compte) :
  GET    /equipe                                   fiches visibles, regroupées ; nom, photo et présentation seulement
                                                   avec l'accord écrit enregistré (sinon l'intitulé de la fonction seul)
  GET    /equipe/fiches/<id>/photo                 photo d'une fiche visible dont l'accord écrit est enregistré
Administration (`equipe:manage`, rôle ADMIN) :
  GET    /admin/equipe                             toutes les fiches (masquées comprises), sections et groupes connus
  POST   /admin/equipe                             ajouter une fiche
  PATCH  /admin/equipe/<id>                        modifier, masquer ou réafficher, accord écrit et sa date
  DELETE /admin/equipe/<id>                        supprimer une fiche
  POST   /admin/equipe/<id>/deplacer               monter ou descendre la fiche dans sa section
  POST   /admin/equipe/<id>/photo                  téléverser ou remplacer la photo (multipart : file, JPEG ou PNG)
  DELETE /admin/equipe/<id>/photo                  retirer la photo
"""

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.openapi import api_doc, doc_serializer, envelope
from core.permissions import PUBLIC
from core.validators import validate
from core.views import ApiView
from equipe import services
from equipe.models import Section
from problems.api import PUBLIC_READ_LIMIT, StrictCharField

TAG = "Gouvernance : Conseil et équipe"
TAG_ADMIN = "Gouvernance : Conseil et équipe (administration)"
MANAGE = "equipe:manage"

ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la fiche.")

# --- Documentation des réponses ------------------------------------------------------------------------------------

Personne = doc_serializer(
    "EquipePersonne",
    {
        "nom": serializers.CharField(),
        "presentation": serializers.CharField(),
        "photoUrl": serializers.CharField(allow_null=True),
    },
)
FichePublique = doc_serializer(
    "EquipeFichePublique",
    {
        "id": serializers.UUIDField(),
        "fonction": serializers.CharField(),
        "personne": Personne(allow_null=True, help_text="Absente tant que l'accord écrit n'est pas enregistré."),
    },
)
Groupe = doc_serializer(
    "EquipeGroupe",
    {"titre": serializers.CharField(help_text="Sous-titre ; vide : pas de sous-titre."), "fiches": FichePublique(many=True)},
)
PagePublique = doc_serializer(
    "EquipePage",
    {
        "conseil": Groupe(many=True),
        "equipe": Groupe(many=True),
        "contact": serializers.CharField(help_text="Seul contact publié : contact@generationcontenulocal.cd."),
    },
)
Photo = doc_serializer(
    "EquipePhoto",
    {
        "nomFichier": serializers.CharField(),
        "tailleOctets": serializers.IntegerField(),
        "utilisable": serializers.BooleanField(help_text="Analyse antivirale passée."),
        "publiee": serializers.BooleanField(),
    },
)
FicheAdmin = doc_serializer(
    "EquipeFicheAdmin",
    {
        "id": serializers.UUIDField(),
        "section": serializers.ChoiceField(choices=Section.values),
        "sectionLabel": serializers.CharField(),
        "groupe": serializers.CharField(),
        "fonction": serializers.CharField(),
        "nom": serializers.CharField(),
        "presentation": serializers.CharField(),
        "accordEcritRecu": serializers.BooleanField(),
        "accordEcritDate": serializers.DateField(allow_null=True),
        "estVisible": serializers.BooleanField(),
        "ordre": serializers.IntegerField(),
        "personnePubliee": serializers.BooleanField(),
        "photo": Photo(allow_null=True),
        "updatedAt": serializers.DateTimeField(),
    },
)
AdminList = doc_serializer(
    "EquipeAdminList",
    {
        "items": FicheAdmin(many=True),
        "sections": serializers.ListField(child=serializers.DictField()),
        "groupes": serializers.DictField(child=serializers.ListField(child=serializers.CharField())),
        "contact": serializers.CharField(),
    },
)
PhotoForm = doc_serializer(
    "EquipePhotoForm",
    {"file": serializers.FileField(help_text="JPEG ou PNG, 5 Mo au plus ; type réel vérifié, image réencodée, chiffrée.")},
)


class FicheInput(serializers.Serializer):
    section = serializers.ChoiceField(choices=Section.values)
    groupe = StrictCharField(max_length=160, required=False, allow_blank=True)
    fonction = StrictCharField(min_length=2, max_length=220)
    nom = StrictCharField(max_length=160, required=False, allow_blank=True)
    presentation = StrictCharField(max_length=800, required=False, allow_blank=True)
    accord_ecrit_recu = serializers.BooleanField(required=False)
    accord_ecrit_date = serializers.DateField(required=False, allow_null=True)
    est_visible = serializers.BooleanField(required=False)


class FicheUpdateInput(FicheInput):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.required = False


class MoveInput(serializers.Serializer):
    direction = serializers.ChoiceField(choices=["up", "down"])


# --- Public ---------------------------------------------------------------------------------------------------------


class PublicView(ApiView):
    required_permission = {"GET": PUBLIC}
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    @api_doc(
        tag=TAG,
        operation_id="equipePublic",
        summary="Fiches publiées de la page Gouvernance",
        description=(
            "Public. Fiches visibles des sections CONSEIL et EQUIPE, regroupées dans l'ordre fixé par l'administration. "
            "`personne` (nom, présentation, photo) n'est renseignée que si l'accord écrit est coché et daté ; sinon seul "
            "l'intitulé de la fonction est publié."
        ),
        responses={200: envelope(PagePublique)},
    )
    def get(self, request):
        return Response({"data": services.public_json()})


class PublicPhotoView(ApiView):
    public = True
    anonymous_rate_limit = (120, 60)

    @api_doc(
        tag=TAG,
        operation_id="equipePhoto",
        summary="Photo d'une fiche",
        description="Public. Fiche visible, accord écrit enregistré et photo saine uniquement ; 404 dans tous les autres cas.",
        parameters=[ID],
        responses={(200, "image/jpeg"): OpenApiResponse(OpenApiTypes.BINARY, description="Photo (JPEG ou PNG).")},
        errors_=(404,),
    )
    def get(self, request, id):
        data, document = services.photo_publique(id)
        response = HttpResponse(data, status=200, content_type=document.mime_type)
        response["Content-Disposition"] = "inline"
        response["X-Content-Type-Options"] = "nosniff"
        # Court : un accord retiré cesse vite d'être servi par les caches (l'adresse change avec la photo).
        response["Cache-Control"] = "public, max-age=300"
        return response


# --- Administration ---------------------------------------------------------------------------------------------------


class AdminView(ApiView):
    required_permission = MANAGE


class AdminListView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="equipeAdminList",
        summary="Toutes les fiches",
        description=f"`{MANAGE}`. Fiches visibles et masquées des deux sections, groupes déjà utilisés.",
        responses={200: envelope(AdminList)},
    )
    def get(self, request):
        return Response({"data": services.list_admin()})

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="equipeAdminCreate",
        summary="Ajouter une fiche",
        description=(
            f"`{MANAGE}`. Placée en fin de section. Aucun numéro de téléphone ni aucune adresse électronique dans les textes "
            "(400). `accordEcritRecu` exige `accordEcritDate`."
        ),
        request=FicheInput,
        responses={201: envelope(FicheAdmin)},
        errors_=(400,),
    )
    def post(self, request):
        data = validate(FicheInput, request.data)
        return Response({"data": services.create(self.auth.user_id, data)}, status=201)


class AdminDetailView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="equipeAdminUpdate",
        summary="Modifier ou masquer une fiche",
        description=(
            f"`{MANAGE}`. Seuls les champs envoyés changent. `estVisible` faux : fiche masquée du site. Décocher "
            "`accordEcritRecu` efface la date et retire aussitôt nom, photo et présentation du site."
        ),
        parameters=[ID],
        request=FicheUpdateInput,
        responses={200: envelope(FicheAdmin)},
        errors_=(400, 404),
    )
    def patch(self, request, id):
        data = validate(FicheUpdateInput, request.data)
        return Response({"data": services.update(self.auth.user_id, id, data)})

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="equipeAdminDelete",
        summary="Supprimer une fiche",
        description=f"`{MANAGE}`. Journalisé.",
        parameters=[ID],
        request=None,
        responses={204: None},
        errors_=(404,),
    )
    def delete(self, request, id):
        services.delete(self.auth.user_id, id)
        return Response(status=204)


class AdminMoveView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="equipeAdminMove",
        summary="Monter ou descendre une fiche",
        description=f"`{MANAGE}`. Échange la fiche avec sa voisine dans la section ; renvoie la liste complète.",
        parameters=[ID],
        request=MoveInput,
        responses={200: envelope(AdminList)},
        errors_=(400, 404),
    )
    def post(self, request, id):
        data = validate(MoveInput, request.data)
        return Response({"data": services.move(self.auth.user_id, id, data["direction"])})


class AdminPhotoView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="equipeAdminPhoto",
        summary="Téléverser ou remplacer la photo",
        description=(
            f"`{MANAGE}`. Multipart, champ `file` : JPEG ou PNG, 5 Mo au plus. Pièce INTERNAL du pipeline des documents, "
            "servie publiquement seulement si l'accord écrit est enregistré."
        ),
        parameters=[ID],
        request={"multipart/form-data": PhotoForm},
        responses={200: envelope(FicheAdmin)},
        errors_=(400, 404, 413),
    )
    def post(self, request, id):
        return Response({"data": services.attach_photo(self.auth.user_id, id, request.FILES.get("file"))})

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="equipeAdminPhotoRemove",
        summary="Retirer la photo",
        description=f"`{MANAGE}`. Journalisé.",
        parameters=[ID],
        request=None,
        responses={200: envelope(FicheAdmin)},
        errors_=(404,),
    )
    def delete(self, request, id):
        return Response({"data": services.remove_photo(self.auth.user_id, id)})
