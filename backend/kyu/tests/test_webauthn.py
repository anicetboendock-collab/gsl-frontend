"""KYU-SEC-05 : cle de securite des agents, avec un authentificateur logiciel (attestation « none »)."""

import base64
import hashlib
import json
import os

import cbor2
import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from django.conf import settings

from core.models import AuditLog

pytestmark = pytest.mark.django_db


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def unb64(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


class SoftKey:
    def __init__(self, attachment="cross-platform"):
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.credential_id = os.urandom(16)
        self.count = 0
        self.attachment = attachment

    def _client_data(self, kind: str, challenge: str, origin=None) -> bytes:
        return json.dumps(
            {"type": kind, "challenge": challenge, "origin": origin or settings.KYU_WEBAUTHN_ORIGIN, "crossOrigin": False}
        ).encode()

    def create(self, options: dict) -> str:
        numbers = self.key.public_key().public_numbers()
        cose = cbor2.dumps({1: 2, 3: -7, -1: 1, -2: numbers.x.to_bytes(32, "big"), -3: numbers.y.to_bytes(32, "big")})
        rp_hash = hashlib.sha256(options["rp"]["id"].encode()).digest()
        auth_data = (
            rp_hash + b"\x41" + (0).to_bytes(4, "big") + b"\x00" * 16 + len(self.credential_id).to_bytes(2, "big") + self.credential_id + cose
        )
        attestation = cbor2.dumps({"fmt": "none", "attStmt": {}, "authData": auth_data})
        return json.dumps(
            {
                "id": b64(self.credential_id),
                "rawId": b64(self.credential_id),
                "type": "public-key",
                "response": {
                    "clientDataJSON": b64(self._client_data("webauthn.create", options["challenge"])),
                    "attestationObject": b64(attestation),
                    "transports": ["usb"],
                },
                "authenticatorAttachment": self.attachment,
                "clientExtensionResults": {},
            }
        )

    def get(self, options: dict, origin=None) -> str:
        self.count += 1
        auth_data = hashlib.sha256(options["rpId"].encode()).digest() + b"\x01" + self.count.to_bytes(4, "big")
        client_data = self._client_data("webauthn.get", options["challenge"], origin)
        signature = self.key.sign(auth_data + hashlib.sha256(client_data).digest(), ec.ECDSA(hashes.SHA256()))
        return json.dumps(
            {
                "id": b64(self.credential_id),
                "rawId": b64(self.credential_id),
                "type": "public-key",
                "response": {
                    "clientDataJSON": b64(client_data),
                    "authenticatorData": b64(auth_data),
                    "signature": b64(signature),
                    "userHandle": None,
                },
                "clientExtensionResults": {},
            }
        )


def test_reviewer_routes_require_enrolled_and_presented_key(agent, settings):
    settings.KYU_WEBAUTHN_REQUIRED = True
    c, user = agent()
    first = c.get("/api/v1/kyu/revue/file")
    assert first.status_code == 403 and first.json()["error"]["code"] == "WEBAUTHN_ENROLLMENT_REQUIRED"

    key = SoftKey()
    options = c.post("/api/v1/kyu/webauthn/enregistrement/options").json()["data"]["publicKey"]
    assert options["authenticatorSelection"]["authenticatorAttachment"] == "cross-platform"
    r = c.post("/api/v1/kyu/webauthn/enregistrement", {"credential": key.create(options), "name": "YubiKey bureau"}, format="json")
    assert r.status_code == 201, r.content
    assert c.get("/api/v1/kyu/webauthn/cles").json()["data"][0]["name"] == "YubiKey bureau"

    need = c.get("/api/v1/kyu/revue/file")
    assert need.status_code == 403 and need.json()["error"]["code"] == "WEBAUTHN_REQUIRED"
    # Une deuxieme cle exige une session deja verifiee par cle
    assert c.post("/api/v1/kyu/webauthn/enregistrement/options").json()["error"]["code"] == "WEBAUTHN_REQUIRED"

    auth_options = c.post("/api/v1/kyu/webauthn/authentification/options").json()["data"]["publicKey"]
    bad = c.post("/api/v1/kyu/webauthn/authentification", {"credential": key.get(auth_options, origin="https://evil.example")}, format="json")
    assert bad.status_code == 400 and bad.json()["error"]["code"] == "WEBAUTHN_INVALID"
    auth_options = c.post("/api/v1/kyu/webauthn/authentification/options").json()["data"]["publicKey"]
    ok = c.post("/api/v1/kyu/webauthn/authentification", {"credential": key.get(auth_options)}, format="json")
    assert ok.status_code == 200 and ok.json()["data"]["verified"]
    assert c.get("/api/v1/kyu/revue/file").status_code == 200
    # Le challenge est a usage unique
    replay = c.post("/api/v1/kyu/webauthn/authentification", {"credential": key.get(auth_options)}, format="json")
    assert replay.status_code == 400
    assert AuditLog.objects.filter(action="kyu.webauthn_verified", user_id=user.id).count() == 1

    # Une nouvelle session (nouvelle connexion) doit presenter la cle a nouveau
    from rest_framework.test import APIClient

    from conftest import TEST_PASSWORD

    fresh = APIClient()
    fresh.post("/api/v1/auth/login", {"email": user.email, "password": TEST_PASSWORD}, format="json")
    assert fresh.get("/api/v1/kyu/revue/file").json()["error"]["code"] == "WEBAUTHN_REQUIRED"


def test_platform_authenticator_refused_by_default(agent, settings):
    settings.KYU_WEBAUTHN_REQUIRED = True
    c, _ = agent()
    key = SoftKey(attachment="platform")
    options = c.post("/api/v1/kyu/webauthn/enregistrement/options").json()["data"]["publicKey"]
    r = c.post("/api/v1/kyu/webauthn/enregistrement", {"credential": key.create(options)}, format="json")
    assert r.status_code == 400 and r.json()["error"]["code"] == "WEBAUTHN_INVALID"


def test_admin_resets_agent_keys(agent, as_role, settings):
    settings.KYU_WEBAUTHN_REQUIRED = True
    c, user = agent()
    key = SoftKey()
    options = c.post("/api/v1/kyu/webauthn/enregistrement/options").json()["data"]["publicKey"]
    c.post("/api/v1/kyu/webauthn/enregistrement", {"credential": key.create(options)}, format="json")
    admin, _ = as_role("ADMIN")
    assert admin.delete(f"/api/v1/kyu/admin/agents/{user.id}/cles-securite").json()["message"] == "1 clé(s) retirée(s)."
    assert c.get("/api/v1/kyu/revue/file").json()["error"]["code"] == "WEBAUTHN_ENROLLMENT_REQUIRED"
    assert admin.post("/api/v1/kyu/webauthn/enregistrement/options").status_code == 403
