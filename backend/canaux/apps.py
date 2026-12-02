from django.apps import AppConfig


class CanauxConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "canaux"
    verbose_name = "Canaux d'accès (?canal=) des pages publiques"
