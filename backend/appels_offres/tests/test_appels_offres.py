"""Page « Appels d'offres » (note GCL-SITE-2026-11-AO) : lecture publique, statuts, dossier, administration, alerte MPME."""

import io
from datetime import timedelta
from pathlib import Path

import pytest
from botocore.exceptions import ClientError
from django.core.management import call_command
from django.utils import timezone

from appels_offres.models import Publication
from core import storage
from notifications.models import Notification

pytestmark = pytest.mark.django_db

API = "/api/v1"
PDF = (Path(__file__).resolve().parents[1] / "dossiers" / "GCL-AC-PIONNIERS-2026_Appel_Candidatures_Corps_des_Pionniers.pdf").read_bytes()


class _FakeS3:
    def __init__(self):
        self.objects: dict[tuple[str, str], bytes] = {}

    def put_object(self, *, Bucket, Key, Body, **_):
        self.objects[(Bucket, Key)] = Body

    def get_object(self, *, Bucket, Key):
        if (Bucket, Key) not in self.objects:
            raise ClientError({"Error": {"Code": "NoSuchKey", "Message": "absent"}}, "GetObject")
        return {"Body": io.BytesIO(self.objects[(Bucket, Key)])}

    def delete_object(self, *, Bucket, Key):
        self.objects.pop((Bucket, Key), None)


@pytest.fixture(autouse=True)
def _s3(monkeypatch):
    fake = _FakeS3()
    monkeypatch.setattr(storage, "_s3", lambda: fake)
    return fake


def _data(response, status=200):
    assert response.status_code == status, response.content
    return response.json().get("data") if response.content else None


def _appel(admin_client, **extra):
    body = {
        "reference": "GCL-AO-2026-001",
        "objet": "Impression des supports du Campus Tour",
        "rubrique": "ACHATS",
        "typePublication": "APPEL_OFFRES",
        "dateLimiteQuestions": (timezone.now() + timedelta(days=5)).isoformat(),
        "dateLimiteDepot": (timezone.now() + timedelta(days=10)).isoformat(),
        **extra,
    }
    return _data(admin_client.post(f"{API}/admin/appels-d-offres", body, format="json"), 201)


def test_seed_pionniers_publie_et_idempotent(make_user, client):
    make_user("ADMIN")
    call_command("load_appels_offres")
    call_command("load_appels_offres")
    assert Publication.objects.filter(reference="GCL-AC-PIONNIERS-2026").count() == 1

    items = _data(client.get(f"{API}/appels-d-offres?rubrique=CARRIERES"))
    assert len(items) == 1
    offre = items[0]
    assert offre["reference"] == "GCL-AC-PIONNIERS-2026"
    assert offre["objet"].startswith("Corps des Pionniers GCL — appel à candidatures pour 120 volontaires")
    assert offre["statut"] == "EN_COURS"
    assert offre["dateLimiteDepot"] == "2026-12-18T22:59:00.000Z"  # 23 h 59, heure de Kinshasa
    assert offre["dossier"]["libelle"] == "Appel à candidatures à télécharger (PDF)"

    download = client.get(offre["dossier"]["url"])
    assert download.status_code == 200
    assert download.content.startswith(b"%PDF")
    assert "attachment" in download["Content-Disposition"]
    # Rubrique B vide.
    assert _data(client.get(f"{API}/appels-d-offres?rubrique=ACHATS")) == []


def test_seed_sans_admin_ne_charge_rien():
    call_command("load_appels_offres")
    assert not Publication.objects.exists()


def test_brouillon_invisible_puis_publication_cloture_et_attribution(as_role, client):
    admin, _ = as_role("ADMIN")
    appel = _appel(admin)
    assert appel["estPublie"] is False
    assert _data(client.get(f"{API}/appels-d-offres?rubrique=ACHATS")) == []
    assert client.get(f"{API}/appels-d-offres/{appel['id']}/dossier").status_code == 404

    _data(admin.post(f"{API}/admin/appels-d-offres/{appel['id']}/dossier", {"file": io.BytesIO(PDF)}, format="multipart"))
    _data(admin.patch(f"{API}/admin/appels-d-offres/{appel['id']}", {"estPublie": True}, format="json"))
    _data(
        admin.post(
            f"{API}/admin/appels-d-offres/{appel['id']}/questions",
            {"question": "Le format A3 est-il accepté ?", "reponse": "Oui, selon le dossier."},
            format="json",
        )
    )
    items = _data(client.get(f"{API}/appels-d-offres?rubrique=ACHATS&statut=EN_COURS"))
    assert [i["reference"] for i in items] == ["GCL-AO-2026-001"]
    assert items[0]["questions"][0]["reponse"] == "Oui, selon le dossier."
    assert client.get(items[0]["dossier"]["url"]).status_code == 200

    # Clôture automatique après la date limite.
    Publication.objects.filter(id=appel["id"]).update(
        date_limite_questions=timezone.now() - timedelta(days=2), date_limite_depot=timezone.now() - timedelta(minutes=1)
    )
    assert _data(client.get(f"{API}/appels-d-offres?rubrique=ACHATS&statut=EN_COURS")) == []
    assert _data(client.get(f"{API}/appels-d-offres?statut=CLOTURE"))[0]["statutLabel"] == "Clôturé"

    _data(admin.patch(f"{API}/admin/appels-d-offres/{appel['id']}", {"resultatAttribution": "Marché attribué à Imprimerie X."}, format="json"))
    assert _data(client.get(f"{API}/appels-d-offres?statut=ATTRIBUE"))[0]["resultatAttribution"] == "Marché attribué à Imprimerie X."

    # Une publication déjà mise en ligne ne se supprime pas : elle se retire.
    assert admin.delete(f"{API}/admin/appels-d-offres/{appel['id']}").status_code == 409
    _data(admin.patch(f"{API}/admin/appels-d-offres/{appel['id']}", {"estPublie": False}, format="json"))
    assert _data(client.get(f"{API}/appels-d-offres")) == []


def test_controles_de_saisie(as_role):
    admin, _ = as_role("ADMIN")
    _appel(admin)
    assert admin.post(
        f"{API}/admin/appels-d-offres",
        {"reference": "gcl-ao-2026-001", "objet": "Doublon de référence", "rubrique": "ACHATS", "typePublication": "APPEL_OFFRES"},
        format="json",
    ).status_code == 409
    assert admin.post(
        f"{API}/admin/appels-d-offres",
        {"reference": "GCL-X-1", "objet": "Type hors rubrique", "rubrique": "CARRIERES", "typePublication": "APPEL_OFFRES"},
        format="json",
    ).status_code == 400
    assert admin.post(
        f"{API}/admin/appels-d-offres",
        {"reference": "GCL-X-2", "objet": "Domaine inconnu", "rubrique": "ACHATS", "typePublication": "APPEL_OFFRES", "domaines": ["XYZ"]},
        format="json",
    ).status_code == 400
    brouillon = _appel(admin, reference="GCL-AO-2026-002")
    not_pdf = io.BytesIO(b"\x89PNG\r\n\x1a\n" + b"0" * 64)
    not_pdf.name = "image.png"
    assert admin.post(f"{API}/admin/appels-d-offres/{brouillon['id']}/dossier", {"file": not_pdf}, format="multipart").status_code == 400
    assert admin.delete(f"{API}/admin/appels-d-offres/{brouillon['id']}").status_code == 204


def test_reserve_a_l_administration(as_role, client):
    for role in ("SME", "COMPANY", "PME_OFFICER"):
        c, _ = as_role(role)
        assert c.get(f"{API}/admin/appels-d-offres").status_code == 403
    assert client.get(f"{API}/admin/appels-d-offres").status_code == 401


def test_alerte_mpme_selon_secteur_une_seule_fois(as_role, make_user, django_capture_on_commit_callbacks):
    from sujets.capacite_models import ProfilCapacite

    energie, sante, sans_profil = make_user("SME"), make_user("SME"), make_user("SME")
    ProfilCapacite.objects.create(user=energie, domaines=["ENERGIE"])
    ProfilCapacite.objects.create(user=sante, domaines=["SANTE"])
    admin, _ = as_role("ADMIN")
    appel = _appel(admin, domaines=["ENERGIE"])
    with django_capture_on_commit_callbacks(execute=True):
        _data(admin.patch(f"{API}/admin/appels-d-offres/{appel['id']}", {"estPublie": True}, format="json"))
    alertes = Notification.objects.filter(type="NEW_OPPORTUNITY")
    assert {n.user_id for n in alertes} == {energie.id}
    assert "GCL-AO-2026-001" in alertes[0].title and "heure de Kinshasa" in alertes[0].body
    assert "—" not in alertes[0].body
    assert Publication.objects.get(id=appel["id"]).alerte_destinataires == 1
    assert sans_profil.id not in {n.user_id for n in alertes}

    # Retirer puis remettre en ligne : pas de seconde alerte.
    with django_capture_on_commit_callbacks(execute=True):
        admin.patch(f"{API}/admin/appels-d-offres/{appel['id']}", {"estPublie": False}, format="json")
        admin.patch(f"{API}/admin/appels-d-offres/{appel['id']}", {"estPublie": True}, format="json")
    assert Notification.objects.filter(type="NEW_OPPORTUNITY").count() == 1


def test_offre_rubrique_a_sans_alerte(as_role, make_user, django_capture_on_commit_callbacks):
    make_user("SME")
    admin, _ = as_role("ADMIN")
    offre = _appel(admin, reference="GCL-STAGE-1", rubrique="CARRIERES", typePublication="STAGE", objet="Stage en communication")
    with django_capture_on_commit_callbacks(execute=True):
        _data(admin.patch(f"{API}/admin/appels-d-offres/{offre['id']}", {"estPublie": True}, format="json"))
    assert not Notification.objects.filter(type="NEW_OPPORTUNITY").exists()
