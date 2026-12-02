"""Routes du module Sujets : drapeau, visibilite, fiche et cahier, administration du routage."""

import pytest

from sujets.models import ResponsableGuichet, Sujet

pytestmark = pytest.mark.django_db
API = "/api/v1"

ROUTES = [
    ("get", "/sujets"),
    ("get", "/sujets/referentiels"),
    ("get", "/sujets/MPE-MIN-01"),
    ("get", "/admin/sujets/MPE-MIN-01/historique"),
    ("patch", "/admin/sujets/MPE-MIN-01"),
    ("get", "/admin/sujets/rattachements"),
    ("put", "/admin/sujets/rattachements/BTP"),
    ("get", "/admin/sujets/regles-institutionnelles"),
    ("put", "/admin/sujets/regles-institutionnelles"),
    ("get", "/admin/sujets/responsables"),
    ("put", "/admin/sujets/responsables/GCL-MVCS"),
]


@pytest.mark.parametrize(("method", "path"), ROUTES)
def test_every_route_answers_404_when_the_module_is_closed(settings, catalogue, client, as_role, method, path):
    settings.SUJETS_ENABLED = False
    admin, _ = as_role("ADMIN")
    for c in (client, admin):
        response = getattr(c, method)(f"{API}{path}", {}, format="json")
        assert response.status_code == 404, (path, response.content)
        assert response.json()["error"]["code"] == "SUJETS_DISABLED"


def test_public_catalogue_filters_and_hides_dsec_from_anonymous(catalogue, client, as_role):
    response = client.get(f"{API}/sujets", {"pageSize": 100})
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["total"] == 448 and len(data["items"]) == 100 and data["pageSize"] == 100
    assert client.get(f"{API}/sujets", {"guichet": "DSEC"}).json()["data"]["total"] == 0
    assert client.get(f"{API}/sujets/MPE-DEF-01").status_code == 404
    student, _ = as_role("STUDENT")
    assert student.get(f"{API}/sujets").json()["data"]["total"] == 464
    item = student.get(f"{API}/sujets", {"guichet": "GCL-DSEC"}).json()["data"]["items"][0]
    assert item["horsLigne"] is True and item["guichet"]["code"] == "GCL-DSEC"
    # Filtres.
    assert (
        client.get(f"{API}/sujets", {"guichet": "MVCS", "niveau": "LOURD"}).json()["data"]["total"]
        == Sujet.objects.filter(guichet__code="GCL-MVCS", niveau="LOURD").count()
    )
    assert client.get(f"{API}/sujets", {"guichetCode": "TRANSVERSAL"}).json()["data"]["total"] == 40
    assert client.get(f"{API}/sujets", {"filiere": "TEXTILE"}).json()["data"]["total"] == 15  # 16, dont 1 du guichet DSEC
    assert client.get(f"{API}/sujets", {"q": "lixiviation"}).json()["data"]["items"][0]["code"] == "MPE-MIN-01"
    assert client.get(f"{API}/sujets", {"domaine": "TEXTILE_CUIR", "pageSize": 5}).json()["data"]["total"] >= 16
    provincial = client.get(f"{API}/sujets", {"province": "Ituri"}).json()["data"]["total"]
    assert provincial == Sujet.objects.filter(province__in=["", "Ituri"], hors_ligne=False).count()


def test_unpublished_subject_is_visible_to_staff_only(catalogue, client, as_role):
    Sujet.objects.filter(code="MPE-MIN-02").update(publie=False, phase="PROPOSE")
    assert client.get(f"{API}/sujets/MPE-MIN-02").status_code == 404
    student, _ = as_role("STUDENT")
    assert student.get(f"{API}/sujets/MPE-MIN-02").status_code == 404
    officer, _ = as_role("COORDINATOR")
    assert officer.get(f"{API}/sujets/MPE-MIN-02").json()["data"]["phase"] == "PROPOSE"


def test_detail_returns_the_full_current_cahier(catalogue, client, as_role):
    data = client.get(f"{API}/sujets/MPE-MIN-01").json()["data"]
    cahier = data["cahier"]
    assert cahier["numero"] == "1.0" and len(cahier["empreinte"]) == 64
    assert cahier["verrou"].startswith("cinétique d'extraction") and cahier["criteresTrl"] and cahier["nomenclatureBom"]
    assert data["phase"] == "PUBLIE" and data["statutLabel"].startswith("Financé et ouvert dès sa validation")
    assert data["actions"] == {
        "valider": False,
        "validerInstitution": False,
        "candidater": False,
        "porter": False,
        "suivre": False,
        "administrer": False,
    }
    assert data["responsable"] is None and data["acheteurs"].startswith("sociétés minières")
    complementaire = client.get(f"{API}/sujets/MPE-HGTT-A04").json()["data"]
    assert complementaire["cahier"]["problematique"] and complementaire["cahier"]["methodeTerrain"] and not complementaire["cahier"]["verrou"]
    company, _ = as_role("COMPANY")
    assert company.get(f"{API}/sujets/MPE-MIN-01").json()["data"]["actions"]["valider"] is True
    # DSEC : fiche visible a un compte connecte, aucune action en ligne.
    dsec = company.get(f"{API}/sujets/MPE-DEF-01").json()["data"]
    assert dsec["horsLigne"] is True and dsec["actions"]["valider"] is False


def test_referentiels(catalogue, client):
    data = client.get(f"{API}/sujets/referentiels").json()["data"]
    assert len(data["filieres"]) == 13 and len(data["guichets"]) == 12 and len(data["provinces"]) == 26
    assert {"value": "TEXTILE_CUIR", "label": "Textile, cuir et EPI"} in data["domaines"]


def test_admin_routes_require_sujet_manage(catalogue, as_role):
    student, _ = as_role("STUDENT")
    assert student.patch(f"{API}/admin/sujets/MPE-MIN-01", {"motif": "Essai"}, format="json").status_code == 403
    assert student.get(f"{API}/admin/sujets/MPE-MIN-01/historique").status_code == 403
    assert student.get(f"{API}/admin/sujets/rattachements").status_code == 403


def test_admin_corrects_guichet_and_institution_flag(catalogue, as_role):
    admin, _ = as_role("ADMIN")
    response = admin.patch(
        f"{API}/admin/sujets/MPE-TRANS-A13",
        {
            "guichetCode": "GCL-SECE",
            "institutionRequise": True,
            "institutionLabel": "Autorité de régulation des marchés publics",
            "motif": "Commande publique.",
        },
        format="json",
    )
    assert response.status_code == 200, response.content
    data = response.json()["data"]
    assert data["guichet"]["code"] == "GCL-SECE" and data["guichetSource"] == "ADMIN"
    assert data["institutionRequise"] is True and data["institutionSource"] == "ADMIN"
    history = admin.get(f"{API}/admin/sujets/MPE-TRANS-A13/historique").json()["data"]
    assert [h["evenement"] for h in history] == ["IMPORT", "CORRECTION"] and history[1]["motif"] == "Commande publique."
    assert admin.patch(f"{API}/admin/sujets/MPE-TRANS-A13", {"guichetCode": "GCL-XXXX", "motif": "x y z"}, format="json").status_code == 400
    assert admin.patch(f"{API}/admin/sujets/INCONNU", {"motif": "Essai"}, format="json").status_code == 404
    assert admin.patch(f"{API}/admin/sujets/MPE-TRANS-A13", {"motif": "Essai", "statut": "VALIDE"}, format="json").status_code == 400


def test_admin_tables_and_responsables(catalogue, as_role, make_user):
    admin, _ = as_role("ADMIN")
    rows = admin.get(f"{API}/admin/sujets/rattachements").json()["data"]
    assert len(rows) == 14 and next(r for r in rows if r["filiere"] == "TRANSVERSAL")["guichetCode"] == "GCL-MVCS"
    response = admin.put(f"{API}/admin/sujets/rattachements/LOGISTIQUE", {"guichetCode": "RAIT"}, format="json")
    assert response.status_code == 200 and len(response.json()["data"]["sujetsModifies"]) > 0
    assert admin.put(f"{API}/admin/sujets/rattachements/INCONNUE", {"guichetCode": "RAIT"}, format="json").status_code == 400
    regles = admin.get(f"{API}/admin/sujets/regles-institutionnelles").json()["data"]
    assert len(regles) == 5
    response = admin.put(
        f"{API}/admin/sujets/regles-institutionnelles", {"portee": "GUICHET", "valeur": "GCL-SMAP", "active": False}, format="json"
    )
    assert response.status_code == 200
    officer = make_user("FOLLOWUP_OFFICER")
    student = make_user("STUDENT")
    assert admin.put(f"{API}/admin/sujets/responsables/GCL-MVCS", {"userId": str(student.id)}, format="json").status_code == 400
    response = admin.put(f"{API}/admin/sujets/responsables/GCL-MVCS", {"userId": str(officer.id)}, format="json")
    assert response.status_code == 200
    mvcs = next(r for r in response.json()["data"] if r["guichetCode"] == "GCL-MVCS")
    assert mvcs["userId"] == str(officer.id) and len(response.json()["data"]) == 12
    assert ResponsableGuichet.objects.get(guichet__code="GCL-MVCS").user_id == officer.id
    detail = admin.get(f"{API}/sujets/MPE-MIN-01").json()["data"]
    assert detail["responsable"]["id"] == str(officer.id) and detail["actions"]["administrer"] is True
    assert admin.put(f"{API}/admin/sujets/responsables/GCL-MVCS", {"userId": None}, format="json").status_code == 200
    assert not ResponsableGuichet.objects.exists()
