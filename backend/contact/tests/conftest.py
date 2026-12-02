import pytest

from documents.tests.conftest import make_pdf, object_storage  # noqa: F401 (fixtures partagees)


@pytest.fixture
def send(client, django_capture_on_commit_callbacks):
    """POST JSON qui execute les callbacks `on_commit` (courriels) comme apres une vraie transaction."""

    def _send(url, data, api_client=None, **extra):
        with django_capture_on_commit_callbacks(execute=True):
            return (api_client or client).post(url, data, format="json", **extra)

    return _send
