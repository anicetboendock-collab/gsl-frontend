"""Page Gouvernance : fiches du Conseil d'Administration et de l'équipe (demande du client du 19 novembre 2026)."""

import io

import pytest
from botocore.exceptions import ClientError
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from core import storage
from equipe.models import FicheEquipe

pytestmark = pytest.mark.django_db

API = "/api/v1"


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


def _jpeg() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (40, 40), (120, 60, 30)).save(buffer, format="JPEG")
    return buffer.getvalue()


def _fonctions(groupes):
    return [f["fonction"] for g in groupes for f in g["fiches"]]


def test_donnees_initiales_intitules_seuls_dans_l_ordre_du_client(client):
    page = _data(client.get(f"{API}/equipe"))
    assert page["contact"] == "contact@generationcontenulocal.cd"
    assert _fonctions(page["conseil"]) == ["Président du Conseil d'Administration", "Membre du Conseil d'Administration"]
    equipe = _fonctions(page["equipe"])
    assert equipe[0] == "Coordonnateur Général"
    assert equipe[1] == "Vice-Coordonnateur — Recherche et R&D appliquée"  # tiret long du client conservé
    assert "Responsable Elle Fournit 2027" in equipe
    assert equipe[-1] == "Chef d'antenne du Kongo Central (à partir de juillet 2027)"
    assert len(equipe) == 23
    assert [g["titre"] for g in page["equipe"]] == [
        "La Coordination Générale",
        "Les Vice-Coordinations",
        "Le Secrétariat Général et la Trésorerie Générale",
        "Les fonctions d'expertise",
        "Les pôles",
        "Les antennes provinciales",
    ]
    # Aucun nom transmis : aucune personne publiée.
    assert all(f["personne"] is None for g in page["conseil"] + page["equipe"] for f in g["fiches"])


def test_nom_et_photo_publies_seulement_avec_l_accord_ecrit_date(client, as_role):
    admin, _ = as_role("ADMIN")
    fiche = FicheEquipe.objects.get(fonction="Président du Conseil d'Administration")
    url = f"{API}/admin/equipe/{fiche.id}"

    _data(admin.patch(url, {"nom": "Jean Exemple", "presentation": "Ingénieur des mines."}, format="json"))
    photo = _data(
        admin.post(f"{url}/photo", {"file": SimpleUploadedFile("portrait.jpg", _jpeg(), content_type="image/jpeg")}, format="multipart")
    )
    assert photo["photo"]["utilisable"] is True and photo["photo"]["publiee"] is False

    # Sans accord : intitulé seul, photo refusée (404), même par son adresse.
    page = _data(client.get(f"{API}/equipe"))
    assert page["conseil"][0]["fiches"][0]["personne"] is None
    assert client.get(f"{API}/equipe/fiches/{fiche.id}/photo").status_code == 404

    # Case cochée sans date : refusée.
    response = admin.patch(url, {"accordEcritRecu": True}, format="json")
    assert response.status_code == 400

    fiche_admin = _data(admin.patch(url, {"accordEcritRecu": True, "accordEcritDate": "2026-11-25"}, format="json"))
    assert fiche_admin["personnePubliee"] is True and fiche_admin["photo"]["publiee"] is True
    personne = _data(client.get(f"{API}/equipe"))["conseil"][0]["fiches"][0]["personne"]
    assert personne["nom"] == "Jean Exemple"
    assert personne["presentation"] == "Ingénieur des mines."
    served = client.get(personne["photoUrl"])
    assert served.status_code == 200 and served["Content-Type"] == "image/jpeg"

    # Accord retiré : la date s'efface, nom et photo ne sont plus servis.
    fiche_admin = _data(admin.patch(url, {"accordEcritRecu": False}, format="json"))
    assert fiche_admin["accordEcritDate"] is None
    assert _data(client.get(f"{API}/equipe"))["conseil"][0]["fiches"][0]["personne"] is None
    assert client.get(f"{API}/equipe/fiches/{fiche.id}/photo").status_code == 404

    # La pièce n'est pas publique dans le module des documents.
    fiche.refresh_from_db()
    assert fiche.photo.confidentiality == "INTERNAL"


def test_aucun_telephone_ni_courriel_dans_les_fiches(as_role):
    admin, _ = as_role("ADMIN")
    fiche = FicheEquipe.objects.get(fonction="Coordonnateur Général")
    url = f"{API}/admin/equipe/{fiche.id}"
    for presentation in ("Joignable au +243 82 999 0005.", "Écrire à jean.exemple@gmail.com", "Tél. 0999900057"):
        assert admin.patch(url, {"presentation": presentation}, format="json").status_code == 400, presentation
    # Une plage d'années n'est pas un numéro.
    _data(admin.patch(url, {"presentation": "Directeur de 2015-2020 puis consultant."}, format="json"))


def test_ajouter_ordonner_masquer_supprimer(client, as_role):
    admin, _ = as_role("ADMIN")
    creee = _data(
        admin.post(f"{API}/admin/equipe", {"section": "CONSEIL", "fonction": "Membre du Conseil d'Administration"}, format="json"), 201
    )
    assert _fonctions(_data(client.get(f"{API}/equipe"))["conseil"])[-1] == "Membre du Conseil d'Administration"

    liste = _data(admin.post(f"{API}/admin/equipe/{creee['id']}/deplacer", {"direction": "up"}, format="json"))
    conseil = [f for f in liste["items"] if f["section"] == "CONSEIL"]
    assert [f["id"] for f in conseil].index(creee["id"]) == 1

    president = FicheEquipe.objects.get(fonction="Président du Conseil d'Administration")
    _data(admin.patch(f"{API}/admin/equipe/{president.id}", {"estVisible": False}, format="json"))
    assert "Président du Conseil d'Administration" not in _fonctions(_data(client.get(f"{API}/equipe"))["conseil"])
    assert any(f["id"] == str(president.id) for f in _data(admin.get(f"{API}/admin/equipe"))["items"])

    _data(admin.delete(f"{API}/admin/equipe/{creee['id']}"), 204)
    assert not FicheEquipe.objects.filter(id=creee["id"]).exists()


def test_administration_reservee_a_l_admin(client, as_role):
    assert client.get(f"{API}/admin/equipe").status_code == 401
    student, _ = as_role("STUDENT")
    assert student.get(f"{API}/admin/equipe").status_code == 403
    fiche = FicheEquipe.objects.first()
    assert student.patch(f"{API}/admin/equipe/{fiche.id}", {"nom": "Intrus"}, format="json").status_code == 403


def test_photo_refusee_si_pas_une_image(as_role):
    admin, _ = as_role("ADMIN")
    fiche = FicheEquipe.objects.first()
    response = admin.post(
        f"{API}/admin/equipe/{fiche.id}/photo",
        {"file": SimpleUploadedFile("cv.pdf", b"%PDF-1.4 test", content_type="application/pdf")},
        format="multipart",
    )
    assert response.status_code == 400
