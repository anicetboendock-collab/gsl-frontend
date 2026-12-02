"""Connecteurs du logiciel comptable : `get_connector()` renvoie celui de `settings.FINANCE_ACCOUNTING_CONNECTOR`."""

from django.conf import settings

from finance.accounting.base import AccountingConnector, ConnectorError


def available_connectors() -> dict[str, type[AccountingConnector]]:
    from finance.accounting.demo import DemoConnector
    from finance.accounting.file_import import FileImportConnector

    return {"demo": DemoConnector, "file": FileImportConnector}


def get_connector(code: str | None = None) -> AccountingConnector:
    code = code or getattr(settings, "FINANCE_ACCOUNTING_CONNECTOR", "file")
    connectors = available_connectors()
    if code not in connectors:
        raise ConnectorError(f"Connecteur comptable inconnu : {code}.")
    return connectors[code]()


__all__ = ["AccountingConnector", "ConnectorError", "available_connectors", "get_connector"]
