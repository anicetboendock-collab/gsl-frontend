"""
Dossier des contenus v3.1, Partie C et D : messages de presentation des sept profils, profil
« Institutions » (ouverture sur invitation, verrous « institution publique », donnees agregees uniquement),
bibliotheque du pack developpeur (note methodologique TCO, classeurs vierges) et modeles D1/D2.
"""

import io

import openpyxl
import pytest
from django.core.management import call_command

from accounts.models import CompanyProfile, PartnerProfile, User
from dashboards.tests.conftest import ok
from documents import library_files
from documents.models import LibraryDocument
from problems.models import Problem

pytestmark = pytest.mark.django_db

API = "/api/v1/tableau-de-bord"
PASSWORD = "Ch4ng3-M0i-Svp!"


# --- Messages de presentation ------------------------------------------------------------------------------


# Textes des messages de presentation : verifies contre le dossier v7.5 (test_v75.py).


def test_presentation_is_shown_above_the_welcome_message(actor):
    client, user = actor("COMPANY", full_name="Jean Kabila")
    CompanyProfile.objects.create(user=user, name="Nzuri Cuivre")
    data = ok(client.get(f"{API}/entreprise/accueil"))
    assert data["presentation"]["title"] == "Bienvenue, Nzuri Cuivre."
    assert data["presentation"]["itemsIntro"] == "Dans votre tableau de bord :"
    assert data["presentation"]["signature"] == "L'équipe de l'Incubateur Génération Contenu Local"
    assert data["welcome"]["title"] == "Bienvenue dans Génération Contenu Local, Nzuri Cuivre !"

    professor, _ = actor("PROFESSOR", full_name="Pr Albert Mutombo")
    assert ok(professor.get(f"{API}/professeur/accueil"))["presentation"]["title"] == "Bienvenue, Professeur Mutombo."
    # Le dossier ne prevoit pas de message de presentation pour les detenteurs de technologies.
    holder, _ = actor("TECH_HOLDER")
    assert ok(holder.get(f"{API}/detenteur/accueil"))["presentation"] is None


def test_partner_and_institution_have_a_presentation_only(actor):
    partner, user = actor("PARTNER", full_name="Paul Dupont")
    PartnerProfile.objects.create(user=user, organization_name="Fondation Kivu")
    data = ok(partner.get(f"{API}/partenaire/accueil"))
    assert data["presentation"]["title"] == "Bienvenue, Fondation Kivu."
    assert data["presentation"]["closing"] == "Chaque dollar confié doit pouvoir être suivi."
    assert data["welcome"] is None and data["short"] is None
    assert ok(partner.post(f"{API}/partenaire/accueil/vu"))["firstLogin"] is False

    institution, owner = actor("INSTITUTION", full_name="Marie Ilunga")
    CompanyProfile.objects.create(user=owner, name="Ministère de l'Industrie")
    data = ok(institution.get(f"{API}/institution/accueil"))
    assert data["presentation"]["title"] == "Bienvenue, Ministère de l'Industrie."
    # Aucun message de bienvenue prevu ; seul le rappel de la fiche d'enregistrement, tant qu'elle n'est pas soumise.
    assert data["welcome"] is None
    assert data["short"]["link"] == {"label": "Compléter ma fiche d'enregistrement", "href": "/institution/fiche-enregistrement"}
    assert partner.get(f"{API}/institution/accueil").status_code == 403


# --- Profil « Institutions » -----------------------------------------------------------------------------------


def _register(client, **extra):
    body = {"email": "dg@industrie.gouv.cd", "password": PASSWORD, "fullName": "Marie Ilunga", "role": "INSTITUTION", "acceptTerms": True}
    return client.post("/api/v1/auth/register", {**body, **extra}, format="json")


def test_institution_cannot_self_register(client):
    """Decision du 25 octobre 2026 : comptes ouverts par l'administration seulement (research/tests/test_institutions.py)."""
    assert _register(client, organization="Ministère de l'Industrie").status_code == 400
    assert not User.objects.filter(email="dg@industrie.gouv.cd").exists()


def _problem_body(guichet, **extra):
    return {
        "guichetId": str(guichet.id),
        "title": "Compteurs d'eau importés",
        "description": "Nous achetons chaque année des compteurs d'eau à l'étranger.",
        "challenge": "Concevoir et produire localement des compteurs d'eau fiables et étalonnés.",
        **extra,
    }


def test_institution_deposits_verrous_flagged_public_institution(actor, make_guichet):
    guichet = make_guichet()
    client, user = actor("INSTITUTION")
    CompanyProfile.objects.create(user=user, name="Régie des eaux")
    created = ok(client.post("/api/v1/problematiques", _problem_body(guichet), format="json"), 201)
    assert created["isPublicInstitution"] is True
    own = ok(client.get("/api/v1/problematiques?scope=own"))
    assert [p["isPublicInstitution"] for p in own] == [True]

    # Une entreprise publique inscrite comme entreprise coche la case elle-meme.
    company, owner = actor("COMPANY")
    CompanyProfile.objects.create(user=owner, name="Entreprise publique")
    assert ok(company.post("/api/v1/problematiques", _problem_body(guichet), format="json"), 201)["isPublicInstitution"] is False
    ticked = ok(company.post("/api/v1/problematiques", _problem_body(guichet, isPublicInstitution=True), format="json"), 201)
    assert ticked["isPublicInstitution"] is True

    # Verrou anonyme publie : la nature de l'organisation n'est pas revelee au public.
    problem = Problem.objects.get(id=created["id"])
    problem.is_anonymous, problem.status = True, "PUBLISHED"
    problem.save()
    public = next(p for p in ok(client.get("/api/v1/problematiques")) if p["id"] == created["id"])
    assert "isPublicInstitution" not in public and public["company"]["name"] == "Entreprise confidentielle"


def test_institution_sees_aggregated_data_only(actor, make_guichet):
    guichet = make_guichet()
    other = make_guichet("GCL-BLAS")
    client, user = actor("INSTITUTION")
    CompanyProfile.objects.create(user=user, name="Ministère de l'Industrie")
    ok(client.post("/api/v1/problematiques", _problem_body(guichet), format="json"), 201)
    company, owner = actor("COMPANY")
    CompanyProfile.objects.create(user=owner, name="Société Confidentielle SARL")
    for _ in range(3):
        ok(company.post("/api/v1/problematiques", _problem_body(other), format="json"), 201)

    data = ok(client.get(f"{API}/institution/indicateurs"))
    assert data["own"]["total"] == 1 and data["own"]["problems"][0]["proposals"] == 0
    national = data["national"]
    by_guichet = {c["label"]: c for c in national["problems"]["byGuichet"]}
    # Une seule case de 1 element : masquee ; 3 elements : publies.
    assert by_guichet["GCL-MVCS"] == {"label": "GCL-MVCS", "value": None, "masked": True}
    assert by_guichet["GCL-BLAS"]["value"] == 3
    assert national["problems"]["total"] == 4 and national["problems"]["publicInstitutions"] == 1
    assert national["subcontractingContracts"] is None
    # Aucune donnee individuelle d'une autre organisation.
    body = str(client.get(f"{API}/institution/indicateurs").content)
    assert "Confidentielle SARL" not in body and str(owner.id) not in body

    # Reserve aux institutions (et a la lecture globale de l'administration).
    assert company.get(f"{API}/institution/indicateurs").status_code == 403
    admin, _ = actor("ADMIN")
    assert admin.get(f"{API}/institution/indicateurs").status_code == 200


def test_institution_documents_space(actor):
    client, user = actor("INSTITUTION")
    CompanyProfile.objects.create(user=user, name="ARSP")
    data = ok(client.get(f"{API}/institution/documents"))
    # Dossier v7.5 : institution « autorite » (type non renseigne) : ni pieces ni documents d'achat.
    assert [p["code"] for p in data["pieces"]] == ["fiche-entreprise", "designation-point-focal", "accord-confidentialite", "fiches-verrous"]
    assert data["pieces"][0]["label"] == "Fiche FE-GCL-DONNEUR-ORDRES-2026, case « institution publique »"
    codes = {i["code"] for i in data["consult"]}
    assert codes >= {"rapports-activite", "lettre-plaidoyer-institutions", "synthese-plan-strategique"}
    assert "notes-isf-iiac" not in codes and "guide-calculateurs-tco" not in codes


# --- Bibliotheque du pack developpeur v3.1 ----------------------------------------------------------------------


def test_published_workbooks_keep_formulas_without_the_demo_example():
    ivp = openpyxl.load_workbook(library_files.BY_CODE["classeur-ivp-pme"].path).active
    assert ivp["C5"].value is None and ivp["F5"].value is None and ivp["E12"].value is None
    assert ivp["E34"].value == "=SUM(E12:E32)" and ivp["D52"].value == 85 and ivp["D57"].value == 15
    assert len(ivp.data_validations.dataValidation) > 0
    pcl = openpyxl.load_workbook(library_files.BY_CODE["classeur-pcl"].path).active
    assert pcl["B5"].value is None and pcl["E12"].value is None and pcl["E34"].value == "=SUM(E12:E32)"
    for sheet in (ivp, pcl):
        values = " ".join(str(c.value) for row in sheet.iter_rows() for c in row if c.value is not None)
        assert "GCL INDUSTRIE" not in values and "GIGA CONCESSION" not in values and "ARSP/KAT" not in values
    note = library_files.BY_CODE["note-methodologique-tco"]
    source = library_files.PACK_DIR / note.source
    if source.exists():
        assert note.path.read_bytes() == source.read_bytes()  # publiee telle quelle


def test_library_loading_is_idempotent_and_files_are_downloadable(actor, make_user):
    admin = make_user("ADMIN", email="admin-bib@test.cd")
    out = io.StringIO()
    call_command("load_library_documents", stdout=out)
    assert "classeur-ivp-pme : created" in out.getvalue()
    call_command("load_library_documents", stdout=(out := io.StringIO()))
    assert "classeur-ivp-pme : unchanged" in out.getvalue()
    assert LibraryDocument.objects.filter(code="classeur-ivp-pme").count() == 1
    entry = LibraryDocument.objects.get(code="note-methodologique-tco")
    assert entry.is_published and entry.version == "2026.10" and entry.document.owner_id == admin.id

    pme, _ = actor("SME")
    response = pme.get("/api/v1/bibliotheque/code/classeur-ivp-pme/fichier")
    assert response.status_code == 200 and response.content == library_files.BY_CODE["classeur-ivp-pme"].path.read_bytes()
    assert response["Content-Type"] == library_files.XLSX
    assert pme.get("/api/v1/bibliotheque/code/classeur-pcl/fichier").status_code == 403
    docs = ok(pme.get(f"{API}/pme/documents"))
    grille = next(i for i in docs["consult"] if i["code"] == "grille-ivp-pme")
    assert grille["companion"]["status"] == "AVAILABLE"

    principal, _ = actor("PRINCIPAL")
    assert principal.get("/api/v1/bibliotheque/code/classeur-pcl/fichier").status_code == 200
    calc = next(i for i in ok(principal.get(f"{API}/donneur-ordre/documents"))["consult"] if i["code"] == "calculateur-tco")
    assert calc["companion"]["status"] == "AVAILABLE"
    assert principal.get(calc["companion"]["href"]).status_code == 200
    # Le classeur PCL est un outil : il n'apparait pas comme document supplementaire de « A consulter ».
    assert all(i["code"] != "classeur-pcl" for i in ok(principal.get(f"{API}/donneur-ordre/documents"))["consult"])
    assert pme.get("/api/v1/bibliotheque/code/inconnu/fichier").status_code == 404


def test_library_loading_never_replaces_an_entry_managed_by_the_administration(make_user):
    admin = make_user("ADMIN", email="admin-bib2@test.cd")
    LibraryDocument.objects.create(code="note-methodologique-tco", title="Version de la direction", created_by=admin)
    assert library_files.load(admin.id)["note-methodologique-tco"] == "skipped"
    assert LibraryDocument.objects.filter(code="note-methodologique-tco").count() == 1


def test_templates_d1_d2_come_from_the_client_files(actor):
    client, _ = actor("RESEARCH_CENTER")
    response = client.get("/api/v1/modeles/D2")
    assert response.status_code == 200 and response.content[:2] == b"PK"
