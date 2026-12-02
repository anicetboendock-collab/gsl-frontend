from django.apps import AppConfig


class SujetsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "sujets"
    verbose_name = "Sujets de recherche (cahiers des charges, validation, routage)"
