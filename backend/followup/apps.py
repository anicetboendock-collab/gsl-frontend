from django.apps import AppConfig


class FollowupConfig(AppConfig):
    name = "followup"
    verbose_name = "Suivi et evaluation des boursiers"
    default_auto_field = "django.db.models.BigAutoField"

    def ready(self):
        # Paiement des tranches execute par le circuit de la depense (dossier v3.1, Partie E).
        from followup.finance_bridge import connect_finance_signal

        connect_finance_signal()
