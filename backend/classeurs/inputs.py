"""Entrees validees du module des classeurs (corps JSON stricts ; formulaires multipart documentes)."""

from rest_framework import serializers

from contact.inputs import StrictSerializer


class MotifInput(StrictSerializer):
    motif = serializers.CharField(min_length=5, max_length=2000, help_text="Motif consigne au journal (5 caractères au moins).")


class DepotForm(serializers.Serializer):
    """Documentation du formulaire multipart de depot."""

    file = serializers.FileField(help_text="Classeur .xlsx, 10 Mo au plus (CLASSEURS_TAILLE_MAX_MO), sans macro ni lien externe.")
    identifiant = serializers.CharField(
        required=False, help_text="Identifiant attendu (page de l'exemplaire) : refus si le fichier en porte un autre."
    )


class FichierForm(serializers.Serializer):
    file = serializers.FileField(help_text="Classeur .xlsx a comparer, 10 Mo au plus.")


class VersionModeleForm(serializers.Serializer):
    """Documentation du formulaire multipart d'enregistrement d'une version de modele."""

    outil = serializers.CharField(help_text="Code de l'outil, ex. DTI-2026-01.")
    version = serializers.RegexField(r"^[0-9A-Za-z.\-]{1,20}$", help_text="Numero de version du modele, ex. 1.0.")
    libelle_version = serializers.CharField(required=False, max_length=80, help_text="Libelle affiche, ex. « 1.0, novembre 2026 ».")
    file = serializers.FileField(help_text="Modele .xlsx (type MODELE dans la feuille « _identite »).")


class VersionModeleInput(StrictSerializer):
    outil = serializers.CharField(max_length=40)
    version = serializers.RegexField(r"^[0-9A-Za-z.\-]{1,20}$")
    libelle_version = serializers.CharField(required=False, allow_blank=True, default="", max_length=80)
