"""
Recettes du chapitre 14 de la note GCL-SITE-2026-11-DOC (module Documents) et règles des chapitres 5, 6, 8, 11 et 12.

Numéros de recette : 1 (visiteur, document réservé), 2 (recherche filtrée par les droits), 3 (dossier du Conseil lu à
l'écran avec filigrane nominatif, sans téléchargement), 4 (F4 refusé et journalisé), 5 (adoption : la précédente passe à
« remplacé », notification), 6 et 7 (vérification par QR code), 8 (téléchargement confidentiel filigrané et journalisé),
9 (filigrane « PROJET », invisible hors de l'espace des administrateurs), 10 (accusé PDS-01), 11 (référence abrogée).
"""

import datetime
import hashlib
import io

import pytest
from django.db import IntegrityError, transaction
from pypdf import PdfReader

from core.audit import verify_chain
from core.models import AuditLog
from core.storage import retrieve_decrypted_document
from gestion_documentaire import services
from gestion_documentaire.chargement import FICHES
from gestion_documentaire.models import AccuseLecture, FicheDocument, Statut, VersionDocument
from gestion_documentaire.tests.conftest import PTBA_PAGES, make_pdf

pytestmark = pytest.mark.django_db

API = "/api/v1/documentaire"


def texte_pdf(data: bytes) -> list[str]:
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        reader.decrypt("")
    return [page.extract_text() or "" for page in reader.pages]


def journal(action: str, **filtre) -> list[AuditLog]:
    return [log for log in AuditLog.objects.filter(action=f"gd.{action}") if all(log.after_json.get(k) == v for k, v in filtre.items())]


# --- Chapitre 12 : chargement initial ------------------------------------------------------------------------------------


def test_chargement_initial_cree_28_fiches_projet_et_est_idempotent(charge, sg):
    from gestion_documentaire.chargement import charger

    assert len(FICHES) == 28 and len(charge) == 28
    versions = VersionDocument.objects.all()
    assert sorted(v.fiche.reference for v in versions) == ["GCL-ARC-2026-01", "GCL-PDS-2026-01"]
    assert all(v.numero == "2.0" and v.statut == Statut.PROJET for v in versions)
    assert FicheDocument.objects.filter(fichier_attendu=True).count() == 26
    assert not charge["GCL-ARC-2026-01"].fichier_attendu
    # Empreinte calculée au dépôt = SHA-256 du fichier stocké (déchiffré).
    for version in versions:
        assert hashlib.sha256(retrieve_decrypted_document(version.pdf.storage_key)).hexdigest() == version.empreinte
        assert version.pages > 10
    resultat = charger(secretariat=sg, log=lambda *_: None)
    assert resultat["GCL-ARC-2026-01 v2.0"] == "deja-deposee"
    assert FicheDocument.objects.count() == 28 and VersionDocument.objects.count() == 2


# --- Recette 1 -----------------------------------------------------------------------------------------------------------


def test_recette_1_visiteur_voit_document_reserve_sans_titre_ni_montant(charge, deposer, lecteur_sg, client_de, compte):
    ptba = charge["GCL-PTBA-2027-01"]
    v = deposer(ptba, "2.0", pages=PTBA_PAGES)
    services.changer_statut(lecteur_sg, v, Statut.ADOPTE, date_adoption=datetime.date(2026, 12, 12), deliberation="GCL/CA/DEL/2026/01")
    for client in (client_de(None), client_de(compte("SME"))):
        response = client.get(f"{API}/fiches/GCL-PTBA-2027-01")
        assert response.status_code == 200
        corps = response.content.decode()
        data = response.json()["data"]
        assert data["reserve"] is True and "titre" not in data
        assert "PTBA" not in corps.replace("GCL-PTBA-2027-01", "") and "Chapitre" not in corps and "USD" not in corps
    anonyme = client_de(None).get(f"{API}/fiches/GCL-PTBA-2027-01").json()["data"]
    assert anonyme["message"] == "Document réservé : connectez-vous."
    assert client_de(None).get(f"{API}/fiches/GCL-PTBA-2027-01/pdf").status_code == 401
    assert client_de(compte("SME")).get(f"{API}/fiches/GCL-PTBA-2027-01/pdf").status_code == 403


# --- Recette 2 -----------------------------------------------------------------------------------------------------------


def test_recette_2_recherche_budget_sans_resultat_confidentiel_pour_un_usager(charge, deposer, lecteur_sg, client_de, compte):
    ptba = charge["GCL-PTBA-2027-01"]
    v = deposer(ptba, "2.0", pages=PTBA_PAGES)
    services.changer_statut(lecteur_sg, v, Statut.ADOPTE, date_adoption=datetime.date(2026, 12, 12), deliberation="GCL/CA/DEL/2026/01")
    fmn = charge["GCL-PROC-FMN-2026-01"]
    v2 = deposer(fmn, "2.0", pages=["Règlement du fonds\nBudget du fonds de mise à niveau"])
    services.changer_statut(lecteur_sg, v2, Statut.ADOPTE, date_adoption=datetime.date(2026, 12, 12), deliberation="GCL/CA/DEL/2026/02")

    usager = client_de(compte("SME")).get(f"{API}/recherche", {"q": "budget"}).json()["data"]["resultats"]
    assert [r["reference"] for r in usager] == ["GCL-PROC-FMN-2026-01"]
    assert all(r["niveau"] not in ("CONFIDENTIEL", "STRICT") for r in usager)
    visiteur = client_de(None).get(f"{API}/recherche", {"q": "budget"}).json()["data"]["resultats"]
    assert [r["reference"] for r in visiteur] == ["GCL-PROC-FMN-2026-01"]
    # Le texte du PDF n'est cherché que pour les profils autorisés : la Direction trouve le PTBA par son contenu.
    direction = client_de(compte("COORDINATOR")).get(f"{API}/recherche", {"q": "4 250 000"}).json()["data"]["resultats"]
    assert [r["reference"] for r in direction] == ["GCL-PTBA-2027-01"] and "4 250 000" in direction[0]["extrait"]
    assert client_de(compte("SME")).get(f"{API}/recherche", {"q": "4 250 000"}).json()["data"]["resultats"] == []


# --- Recettes 3 et 4 : dossier du Conseil d'Administration (strictement confidentiel) ---------------------------------


@pytest.fixture
def dossier_conseil(charge, deposer):
    return deposer(charge["GCL-DCA-2026-01"], "1.0", pages=["Dossier du Conseil\nOrdre du jour de la séance 1", "Page 2"])


def test_recette_3_administrateur_lit_a_l_ecran_avec_son_nom_sans_telechargement(dossier_conseil, client_de, compte):
    admin = compte("BOARD_MEMBER", nom="Pascal Administrateur")
    client = client_de(admin)
    fiche = client.get(f"{API}/fiches/GCL-DCA-2026-01").json()["data"]
    assert fiche["reserve"] is False and fiche["version"]["statut"] == "PROJET"
    assert fiche["actions"]["telecharger"] is False and fiche["actions"]["lectureEcran"] is True

    lecture = client.get(f"{API}/fiches/GCL-DCA-2026-01/v/1.0/lecture")
    assert lecture.status_code == 200 and lecture["Content-Type"] == "application/pdf"
    assert lecture["Content-Disposition"].startswith("inline") and "no-store" in lecture["Cache-Control"]
    reader = PdfReader(io.BytesIO(lecture.content))
    assert reader.is_encrypted  # droits de la copie : impression et copie interdites
    pages = texte_pdf(lecture.content)
    assert len(pages) == 2 and all("Pascal Administrateur" in p and "PROJET, non adopté" in p for p in pages)
    # Pas de téléchargement, même pour une personne autorisée.
    refus = client.get(f"{API}/fiches/GCL-DCA-2026-01/v/1.0/pdf")
    assert refus.status_code == 403 and refus.json()["error"]["code"] == "LECTURE_ECRAN_SEULEMENT"
    assert journal("lecture-ecran", reference="GCL-DCA-2026-01") and journal("telechargement.refuse", reference="GCL-DCA-2026-01")
    # Sans double authentification : refus.
    sans_mfa = compte("BOARD_MEMBER", mfa=False)
    assert client_de(sans_mfa, mfa=False).get(f"{API}/fiches/GCL-DCA-2026-01/v/1.0/lecture").json()["error"]["code"] == "MFA_REQUIRED"


def test_recette_4_f4_refuse_et_tentative_journalisee(dossier_conseil, client_de, compte, lecteur_sg):
    f4 = compte("IT_ADMIN", nom="Fabrice Technique")
    client = client_de(f4)
    for suffixe in ("/v/1.0/lecture", "/v/1.0/pdf"):
        response = client.get(f"{API}/fiches/GCL-DCA-2026-01{suffixe}")
        assert response.status_code == 403 and response.json()["error"]["code"] == "F4_SANS_ACCES_CONTENU"
    fiche = client.get(f"{API}/fiches/GCL-DCA-2026-01").json()["data"]
    assert fiche["reserve"] is True and "titre" not in fiche
    refus = journal("acces.refuse", reference="GCL-DCA-2026-01")
    assert len([log for log in refus if str(log.user_id) == str(f4.id)]) >= 3
    assert verify_chain() == (True, None)

    # F4 règle les droits sur les métadonnées, sans contenu : ni texte, ni empreinte, ni notes de version.
    dca = FicheDocument.objects.get(reference="GCL-DCA-2026-01")
    detail = client.get(f"{API}/registre/{dca.id}").json()["data"]
    assert detail["versions"] == [{"id": str(dossier_conseil.id), "numero": "1.0", "statut": "PROJET", "statutLabel": "Projet"}]
    # ... mais ne peut ni se désigner lui-même, ni être désigné par le Secrétariat Général sur un document strictement confidentiel.
    moi = client.put(f"{API}/registre/{dca.id}/droits", {"nominatifs": [{"userId": str(f4.id), "effet": "LECTEUR"}]}, format="json")
    assert moi.status_code in (400, 403)
    par_sg = client_de(FicheDocument.objects.get(id=dca.id).cree_par).put(
        f"{API}/registre/{dca.id}/droits", {"nominatifs": [{"userId": str(f4.id), "effet": "LECTEUR"}]}, format="json"
    )
    assert par_sg.status_code == 400
    # Même titulaire d'un autre rôle (Direction), F4 n'a pas accès au contenu strictement confidentiel.
    double = compte("IT_ADMIN", "BOARD_MEMBER")
    assert client_de(double).get(f"{API}/fiches/GCL-DCA-2026-01/v/1.0/lecture").status_code == 403


# --- Recettes 5, 6, 7 : adoption, remplacement, vérification -------------------------------------------------------------


def test_recettes_5_6_7_adoption_remplacement_et_verification(
    charge, deposer, lecteur_sg, client_de, compte, django_capture_on_commit_callbacks
):
    from notifications.models import Notification

    agent = compte("PME_OFFICER", nom="Agent Suivi")
    maa = charge["GCL-MAA-2026-01"]
    v20 = deposer(maa, "2.0")
    services.changer_statut(lecteur_sg, v20, Statut.ADOPTE, date_adoption=datetime.date(2026, 12, 12), deliberation="GCL/CA/DEL/2026/03")
    v21 = deposer(maa, "2.1", pages=["Manuel des achats\nVersion 2.1 : seuils corrigés"])
    with django_capture_on_commit_callbacks(execute=True):
        services.changer_statut(lecteur_sg, v21, Statut.ADOPTE, date_adoption=datetime.date(2027, 1, 20), deliberation="GCL/CA/DEL/2027/01")
    v20.refresh_from_db()
    assert v20.statut == Statut.REMPLACE and v20.remplacee_par_id == v21.id
    assert VersionDocument.objects.filter(fiche=maa, statut=Statut.ADOPTE).count() == 1
    fiche = client_de(agent).get(f"{API}/fiches/GCL-MAA-2026-01").json()["data"]
    assert fiche["version"]["numero"] == "2.1" and fiche["versionEnVigueur"] == "2.1"
    assert Notification.objects.filter(user=agent, metadata__reference="GCL-MAA-2026-01").exists()
    # La version remplacée n'est plus consultable par l'agent ; le Secrétariat Général la voit, avec le lien vers la 2.1.
    assert client_de(agent).get(f"{API}/fiches/GCL-MAA-2026-01/v/2.0").json()["data"]["reserve"] is True
    sg_vue = client_de(maa.cree_par).get(f"{API}/fiches/GCL-MAA-2026-01/v/2.0").json()["data"]
    assert sg_vue["plusRecente"] == "2.1"

    # Recette 6 : QR code de la 2.0 remplacée.
    verif = client_de(None).get(f"{API}/verifier/GCL-MAA-2026-01/2.0/{v20.empreinte[:10]}").json()["data"]
    assert verif["resultat"] == "REMPLACE" and verif["message"] == "Document authentique : remplacé par la version 2.1 du 20/01/2027."
    en_vigueur = client_de(None).get(f"{API}/verifier/GCL-MAA-2026-01/2.1/{v21.empreinte[:10]}").json()["data"]
    assert en_vigueur["resultat"] == "EN_VIGUEUR"
    # Recette 7 : QR code modifié.
    faux = "0" * 10 if not v21.empreinte.startswith("0" * 10) else "1" * 10
    modifie = client_de(None).get(f"{API}/verifier/GCL-MAA-2026-01/2.1/{faux}").json()["data"]
    assert modifie["resultat"] == "NON_RECONNU" and "ethique@generationcontenulocal.cd" in modifie["message"]
    assert client_de(None).get(f"{API}/verifier/GCL-XXX-2026-01/1.0/{faux}").json()["data"]["resultat"] == "NON_RECONNU"
    # Le PDF diffusé porte le QR code ; le fichier déposé reste intact.
    pdf = client_de(agent).get(f"{API}/fiches/GCL-MAA-2026-01/pdf")
    assert pdf.status_code == 200 and "Vérifier : GCL-MAA-2026-01 v2.1" in texte_pdf(pdf.content)[0]
    assert hashlib.sha256(retrieve_decrypted_document(v21.pdf.storage_key)).hexdigest() == v21.empreinte


# --- Recette 8 -----------------------------------------------------------------------------------------------------------


def test_recette_8_telechargement_confidentiel_filigrane_nominatif_et_journal(charge, deposer, lecteur_sg, client_de, compte):
    ptba = charge["GCL-PTBA-2027-01"]
    v = deposer(ptba, "2.0", pages=PTBA_PAGES)
    services.changer_statut(lecteur_sg, v, Statut.ADOPTE, date_adoption=datetime.date(2026, 12, 12), deliberation="GCL/CA/DEL/2026/01")
    partenaire = compte("PARTNER", nom="Bailleur Partenaire")
    response = client_de(partenaire).get(f"{API}/fiches/GCL-PTBA-2027-01/pdf")
    assert response.status_code == 200 and response["Content-Disposition"].startswith("attachment")
    pages = texte_pdf(response.content)
    assert all("Bailleur Partenaire" in p and "confidentiel" in p for p in pages)
    assert journal("telechargement", reference="GCL-PTBA-2027-01")
    assert hashlib.sha256(retrieve_decrypted_document(v.pdf.storage_key)).hexdigest() == v.empreinte
    # Agent : « si autorisé » seulement ; MFA exigée pour le confidentiel.
    assert client_de(compte("PME_OFFICER")).get(f"{API}/fiches/GCL-PTBA-2027-01/pdf").status_code == 403
    sans_mfa = compte("PARTNER", mfa=False)
    assert client_de(sans_mfa, mfa=False).get(f"{API}/fiches/GCL-PTBA-2027-01/pdf").json()["error"]["code"] == "MFA_REQUIRED"


# --- Recette 9 -----------------------------------------------------------------------------------------------------------


def test_recette_9_projet_filigrane_chaque_page_et_invisible_hors_espace_administrateurs(charge, client_de, compte):
    arc = VersionDocument.objects.get(fiche__reference="GCL-ARC-2026-01")
    admin = compte("BOARD_MEMBER", nom="Claire Administratrice")
    response = client_de(admin).get(f"{API}/fiches/GCL-ARC-2026-01/v/2.0/pdf")
    assert response.status_code == 200
    pages = texte_pdf(response.content)
    assert len(pages) == arc.pages and all("PROJET, non adopté" in p for p in pages)
    assert "Vérifier : GCL-ARC-2026-01 v2.0" in pages[0]
    # Fichier déposé et empreinte intacts.
    assert hashlib.sha256(retrieve_decrypted_document(arc.pdf.storage_key)).hexdigest() == arc.empreinte
    espace = client_de(admin).get(f"{API}/espaces/administrateurs").json()["data"]["documents"]
    assert {d["reference"] for d in espace} == {"GCL-ARC-2026-01", "GCL-PDS-2026-01"}
    # Invisible hors de l'espace des administrateurs : Direction, agent, partenaire, usager, visiteur.
    for user in (compte("COORDINATOR"), compte("PME_OFFICER"), compte("PARTNER"), compte("SME"), None):
        client = client_de(user)
        assert client.get(f"{API}/fiches/GCL-ARC-2026-01").json()["data"]["reserve"] is True
        assert client.get(f"{API}/fiches/GCL-ARC-2026-01/v/2.0/pdf").status_code in (401, 403)
        assert client.get(f"{API}/recherche", {"q": "archivage"}).json()["data"]["resultats"] == []
        if user is not None:
            assert client.get(f"{API}/espaces/intranet").json()["data"]["documents"] == []
            assert client.get(f"{API}/espaces/administrateurs").json()["data"]["documents"] == []


# --- Recette 10 ----------------------------------------------------------------------------------------------------------


def test_recette_10_sans_accuse_pds_les_acces_restent_bloques(charge, deposer, lecteur_sg, client_de, compte):
    pds_v = VersionDocument.objects.get(fiche__reference="GCL-PDS-2026-01")
    services.changer_statut(lecteur_sg, pds_v, Statut.ADOPTE, date_adoption=datetime.date(2026, 12, 12), deliberation="GCL/CA/DEL/2026/04")
    mrh = charge["GCL-MRH-2026-01"]
    v = deposer(mrh, "2.0")
    services.changer_statut(lecteur_sg, v, Statut.ADOPTE, date_adoption=datetime.date(2026, 12, 12), deliberation="GCL/CA/DEL/2026/05")
    agent = client_de(compte("PME_OFFICER"))
    bloque = agent.get(f"{API}/fiches/GCL-MRH-2026-01/pdf")
    assert bloque.status_code == 403 and bloque.json()["error"]["code"] == "ACCUSE_PDS_REQUIS"
    fiche_pds = agent.get(f"{API}/fiches/GCL-PDS-2026-01").json()["data"]
    assert fiche_pds["accuseLecture"] == {"requis": True, "fait": False, "le": None}
    assert agent.post(f"{API}/fiches/GCL-PDS-2026-01/v/2.0/accuse").status_code == 201
    assert AccuseLecture.objects.filter(version=pds_v).count() == 1 and journal("accuse-lecture", reference="GCL-PDS-2026-01")
    assert agent.get(f"{API}/fiches/GCL-MRH-2026-01/pdf").status_code == 200


# --- Recette 11 et règles de la base -------------------------------------------------------------------------------------


def test_recette_11_reference_abrogee_jamais_reutilisee(sg, deposer, lecteur_sg, client_de):
    client = client_de(sg)
    corps = {
        "reference": "GCL-TST-2026-01",
        "titre": "Document d'essai",
        "famille": "REFERENCE",
        "rubrique": "01",
        "niveau": "INTERNE",
        "espaces": ["INTRANET"],
        "proprietaire": "Secrétaire Général",
        "instanceAdoption": "CA",
    }
    assert client.post(f"{API}/registre", corps, format="json").status_code == 201
    fiche = FicheDocument.objects.get(reference="GCL-TST-2026-01")
    v = deposer(fiche, "1.0")
    services.changer_statut(lecteur_sg, v, Statut.ADOPTE, date_adoption=datetime.date(2026, 12, 1), deliberation="GCL/CA/DEL/2026/06")
    services.changer_statut(lecteur_sg, v, Statut.ABROGE, deliberation="GCL/CA/DEL/2026/07")
    for variante in ("GCL-TST-2026-01", " gcl-tst-2026-01 ", "GCL‑TST‑2026‑01"):
        response = client.post(f"{API}/registre", {**corps, "reference": variante}, format="json")
        assert response.status_code == 409, variante
    assert journal("fiche.reference-refusee", reference_demandee="GCL-TST-2026-01")
    # La base elle-même refuse la suppression de la fiche et la modification de la référence.
    from django.db import connection

    with pytest.raises(Exception, match="jamais supprimée"), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute("DELETE FROM gd_fiches WHERE id = %s", [fiche.id])
    with pytest.raises(Exception, match="pas modifiable"), transaction.atomic():
        FicheDocument.objects.filter(id=fiche.id).update(reference="GCL-TST-2026-02")
    # Format de référence (chapitre 5.2).
    for mauvaise in ("TST-2026-01", "GCL-TST-26-01", "GCL TST 2026", "GCL/CA/PV/2026"):
        assert client.post(f"{API}/registre", {**corps, "reference": mauvaise}, format="json").status_code == 400, mauvaise
    for bonne in ("GCL-SITE-2026-11-DOC", "GCL-AC-PIONNIERS-2026", "GCL/CA/PV/2026/04", "GCL/PCA/2026/045", "GCL-PROC-BAR-2027-01"):
        assert client.post(f"{API}/registre", {**corps, "reference": bonne}, format="json").status_code == 201, bonne
    # Référence avec barres obliques : adresse de la fiche.
    assert client_de(sg).get(f"{API}/fiches/GCL/CA/PV/2026/04").json()["data"]["reference"] == "GCL/CA/PV/2026/04"


def test_un_fichier_depose_n_est_jamais_ecrase_et_un_seul_adopte(charge, deposer, lecteur_sg):
    from core.errors import ApiError

    maa = charge["GCL-MAA-2026-01"]
    v = deposer(maa, "2.0")
    with pytest.raises(ApiError, match="existe déjà"):
        deposer(maa, "2.0")
    with pytest.raises(ApiError, match="supérieur"):
        deposer(maa, "1.9")
    with pytest.raises(Exception, match="jamais remplacé"), transaction.atomic():
        VersionDocument.objects.filter(id=v.id).update(empreinte="f" * 64)
    from django.db import connection

    with pytest.raises(Exception, match="jamais supprimée"), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute("DELETE FROM gd_versions WHERE id = %s", [v.id])
    v21 = deposer(maa, "2.1")
    # Index unique partiel : deux « adopté » simultanés sont refusés par la base.
    VersionDocument.objects.filter(id=v.id).update(statut=Statut.ADOPTE)
    with pytest.raises(IntegrityError), transaction.atomic():
        VersionDocument.objects.filter(id=v21.id).update(statut=Statut.ADOPTE)
    # Adoption : date et délibération obligatoires ; transitions contrôlées.
    with pytest.raises(ApiError, match="délibération"):
        services.changer_statut(lecteur_sg, v21, Statut.ADOPTE, date_adoption=datetime.date(2026, 12, 1))
    with pytest.raises(ApiError, match="impossible"):
        services.changer_statut(lecteur_sg, v21, Statut.ABROGE, deliberation="GCL/CA/DEL/2026/01")


def test_controles_du_depot(charge, sg, client_de, compte):
    from gestion_documentaire.services import MO

    fiche = charge["GCL-MRH-2026-01"]
    client = client_de(sg)
    url = f"{API}/registre/{fiche.id}/versions"
    trop_gros = io.BytesIO(b"%PDF-1.4\n" + b"0" * (10 * MO + 10))
    trop_gros.name = "gros.pdf"
    assert client.post(url, {"numero": "2.0", "pdf": trop_gros}, format="multipart").status_code == 413
    pas_pdf = io.BytesIO(b"pas un pdf")
    pas_pdf.name = "faux.pdf"
    assert client.post(url, {"numero": "2.0", "pdf": pas_pdf}, format="multipart").status_code == 400
    bon = io.BytesIO(make_pdf(["Manuel RH"]))
    bon.name = "Manuel_RH.pdf"
    created = client.post(url, {"numero": "2.0", "pdf": bon, "statut": "PROJET", "notesDeVersion": "Refonte"}, format="multipart")
    assert created.status_code == 201, created.content
    assert created.json()["data"]["statut"] == "PROJET" and len(created.json()["data"]["empreinte"]) == 64
    fiche.refresh_from_db()
    assert fiche.fichier_attendu is False and journal("version.depot", reference="GCL-MRH-2026-01")
    # 40 Mo seulement sur décision motivée du Secrétariat Général.
    assert client.patch(f"{API}/registre/{fiche.id}", {"tailleMaxMo": 40}, format="json").status_code == 400
    ok = client.patch(
        f"{API}/registre/{fiche.id}", {"tailleMaxMo": 40, "decisionTaille": "Document illustré, décision du 1er décembre"}, format="json"
    )
    assert ok.status_code == 200 and ok.json()["data"]["tailleMaxMo"] == 40
    # Un agent ne dépose pas ; un titulaire de la fonction dépose un brouillon seulement.
    agent = compte("PME_OFFICER")
    autre = io.BytesIO(make_pdf(["x"]))
    autre.name = "x.pdf"
    assert client_de(agent).post(url, {"numero": "2.1", "pdf": autre}, format="multipart").status_code == 403


# --- Chapitre 11 : journal, routes génériques ----------------------------------------------------------------------------


def test_journal_reserve_a_f4_au_referent_et_a_l_audit(charge, client_de, compte, sg):
    for role in ("IT_ADMIN", "DATA_PROTECTION_OFFICER", "INTERNAL_AUDITOR"):
        response = client_de(compte(role)).get(f"{API}/journal", {"reference": "GCL-ARC-2026-01"})
        assert response.status_code == 200
        actions = {ligne["action"] for ligne in response.json()["data"]["lignes"]}
        assert {"gd.fiche.creation", "gd.version.depot"} <= actions
    for user in (sg, compte("BOARD_MEMBER"), compte("ADMIN"), compte("COORDINATOR")):
        assert client_de(user).get(f"{API}/journal").status_code == 403


def test_les_fichiers_du_module_ne_sortent_jamais_par_les_routes_generiques(charge, client_de, compte):
    arc = VersionDocument.objects.get(fiche__reference="GCL-ARC-2026-01")
    admin = client_de(compte("ADMIN"))
    assert admin.post(f"/api/v1/documents/{arc.pdf_id}/download-link").status_code == 403
    assert admin.get(f"/api/v1/documents/{arc.pdf_id}").status_code == 403


def test_les_roles_internes_du_module_exigent_la_double_authentification(charge, client_de, compte):
    for role in ("SECRETARIAT_GENERAL", "IT_ADMIN", "DATA_PROTECTION_OFFICER", "BOARD_MEMBER"):
        user = compte(role, mfa=False)
        response = client_de(user, mfa=False).get(f"{API}/espaces/administrateurs")
        assert response.status_code == 403 and response.json()["error"]["code"] == "MFA_REQUIRED"


def test_alerte_hors_heures_et_revision(charge):
    import zoneinfo

    from gestion_documentaire import notifications
    from gestion_documentaire.access import Lecteur

    dca = FicheDocument.objects.get(reference="GCL-DCA-2026-01")
    arc = VersionDocument.objects.get(fiche__reference="GCL-ARC-2026-01")
    lecteur = Lecteur(user_id=str(dca.cree_par_id), roles=["SECRETARIAT_GENERAL"], mfa=True, nom="SG")
    kin = zoneinfo.ZoneInfo("Africa/Kinshasa")
    assert notifications.alerter_si_hors_heures(lecteur, dca, arc, datetime.datetime(2026, 12, 5, 22, 0, tzinfo=kin)) is True
    assert notifications.alerter_si_hors_heures(lecteur, dca, arc, datetime.datetime(2026, 12, 3, 10, 0, tzinfo=kin)) is False
    assert journal("alerte.hors-heures", reference="GCL-DCA-2026-01")
    FicheDocument.objects.filter(id=dca.id).update(prochaine_revision=datetime.date(2027, 1, 10))
    assert notifications.alertes_revision(datetime.date(2026, 12, 20)) >= 1
    assert notifications.alertes_revision(datetime.date(2026, 12, 21)) == 0  # une seule alerte


def test_relance_unique_des_accuses_de_lecture_apres_sept_jours(charge, lecteur_sg, compte, django_capture_on_commit_callbacks):
    from django.utils import timezone

    from gestion_documentaire import notifications
    from gestion_documentaire.models import RelanceLecture

    agent = compte("PME_OFFICER")
    pds_v = VersionDocument.objects.get(fiche__reference="GCL-PDS-2026-01")
    services.changer_statut(lecteur_sg, pds_v, Statut.ADOPTE, date_adoption=datetime.date(2026, 12, 12), deliberation="GCL/CA/DEL/2026/04")
    maintenant = timezone.now()
    assert notifications.relances_lecture(maintenant + datetime.timedelta(days=6)) == 0
    with django_capture_on_commit_callbacks(execute=True):
        assert notifications.relances_lecture(maintenant + datetime.timedelta(days=8)) >= 1
    assert RelanceLecture.objects.filter(version=pds_v, user=agent).count() == 1
    assert notifications.relances_lecture(maintenant + datetime.timedelta(days=9)) == 0


def test_brouillon_visible_du_seul_titulaire_et_du_secretariat(charge, client_de, compte, sg):
    titulaire = compte("FINANCE_MANAGER", nom="Trésorier Général")
    mrh = charge["GCL-MRH-2026-01"]
    mrh.titulaires.add(titulaire)
    bon = io.BytesIO(make_pdf(["Brouillon du manuel RH"]))
    bon.name = "brouillon.pdf"
    url = f"{API}/registre/{mrh.id}/versions"
    # Le titulaire de la fonction dépose un brouillon, jamais un projet.
    assert client_de(titulaire).post(url, {"numero": "2.0", "pdf": bon, "statut": "BROUILLON"}, format="multipart").status_code == 201
    bon.seek(0)
    assert client_de(titulaire).post(url, {"numero": "2.1", "pdf": bon, "statut": "PROJET"}, format="multipart").status_code == 403
    assert client_de(titulaire).get(f"{API}/fiches/GCL-MRH-2026-01").json()["data"]["version"]["statut"] == "BROUILLON"
    assert client_de(sg).get(f"{API}/fiches/GCL-MRH-2026-01").json()["data"]["reserve"] is False
    for user in (compte("BOARD_MEMBER"), compte("COORDINATOR"), compte("PME_OFFICER")):
        assert client_de(user).get(f"{API}/fiches/GCL-MRH-2026-01").json()["data"]["reserve"] is True


def test_commande_sans_compte_du_secretariat_cree_les_fiches_et_reporte_les_depots(db):
    from django.core.management import call_command

    out = io.StringIO()
    call_command("charger_documents_gcl", stdout=out)
    assert FicheDocument.objects.count() == 28 and VersionDocument.objects.count() == 0
    assert "GCL-ARC-2026-01 v2.0 : reportee" in out.getvalue()
