"""Controles de configuration executes par `manage.py check --deploy`."""
from django.conf import settings
from django.core.checks import Error, register


@register(deploy=True)
def antivirus_enabled_in_production(app_configs, **kwargs):
    if settings.ANTIVIRUS_BACKEND == "disabled":
        return [
            Error(
                "ANTIVIRUS_BACKEND=disabled : les pieces seraient telechargeables sans analyse.",
                hint="Configurer clamd (ANTIVIRUS_BACKEND=clamd, CLAMD_HOST, CLAMD_PORT).",
                id="gcl.E001",
            )
        ]
    return []


@register()
def api_access_declared(app_configs, **kwargs):
    """F1 (audit du 9 novembre 2026) : toute route doit declarer sa politique d'acces (refus par defaut sinon)."""
    from django.core.checks import Warning as CheckWarning

    from core.access_registry import undeclared_routes

    missing = undeclared_routes()
    if not missing:
        return []
    listing = ", ".join(f"{m} /{r}" for m, r, _ in missing[:20])
    return [
        CheckWarning(
            f"{len(missing)} methode(s) de l'API sans politique d'acces declaree, refusees a tous : {listing}",
            hint="Declarer `public = True` ou `required_permission` sur la vue (voir core/permissions.py).",
            id="gcl.W010",
        )
    ]
