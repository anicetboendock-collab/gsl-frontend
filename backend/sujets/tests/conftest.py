import json

import pytest

from core.enums import GuichetStatus
from guichets.catalogue import GUICHETS, public_fields
from guichets.models import Guichet
from sujets.services import DEFAULT_FILE, load_catalogue


@pytest.fixture(autouse=True)
def _sujets_enabled(settings):
    settings.SUJETS_ENABLED = True


@pytest.fixture
def guichets(db):
    """Les 12 guichets de la plateforme (fiche B14), comme apres seed_demo ou la migration v1.8."""
    rows = {}
    for index, entry in enumerate(GUICHETS):
        fields = public_fields(entry, index)
        rows[fields["code"]] = Guichet.objects.create(**fields, status=GuichetStatus.ACTIVE)
    return rows


@pytest.fixture
def catalogue(guichets):
    """Catalogue des 464 sujets importe ; renvoie le rapport du premier import."""
    return load_catalogue(log=lambda *_: None)


@pytest.fixture
def catalogue_copy(tmp_path):
    """Copie modifiable du fichier JSON : `path, payload = catalogue_copy()` puis `write(payload)`."""

    def _copy():
        payload = json.loads(DEFAULT_FILE.read_text(encoding="utf-8"))
        path = tmp_path / "catalogue.json"

        def write(data):
            path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            return path

        return payload, write

    return _copy
