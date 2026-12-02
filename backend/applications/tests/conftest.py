import pytest

from core.enums import GuichetStatus
from documents.tests.conftest import asynchronous_scan_path, make_document, make_pdf, object_storage, upload  # noqa: F401 (fixtures partagees)
from guichets.models import Guichet


@pytest.fixture
def make_guichet(db):
    def _make(code: str = "GCL-MVCS", **extra) -> Guichet:
        return Guichet.objects.create(
            code=code,
            name=extra.pop("name", f"Guichet {code}"),
            slug=code.lower(),
            description="Guichet de test",
            sector="Mines",
            status=extra.pop("status", GuichetStatus.ACTIVE),
            **extra,
        )

    return _make


FORM = {
    "university": "Universite de Kinshasa",
    "faculty": "Faculte Polytechnique",
    "program": "Genie des Mines",
    "level": "MASTER",
}

