"""
Reserve des ingenieurs du transfert technologique (note GCL-SITE-2026-11-RIT, chapitres 3, 4, 6 et 7 ; livrable du 30 novembre
2026) : inscription libre du profil, fiche FE-GCL-INGENIEUR-2026 en etapes enregistrables, controles de la recommandation de
la PME (RCCM, fiche PME unique et compteur, PME exclue), pieces PDF de 10 Mo au plus, consentement horodate, soumission
« Inscrit » avec accuse de reception et journal des statuts, correction avant verification, droits sur les donnees, ecran
minimal de l'administration (pagination, lectures journalisees) et refus des autres roles.
"""

import datetime
import io

import pytest
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from accounts.models import User
from core.models import AuditLog
from core.permissions import AuthContext
from documents.tests.conftest import make_pdf, object_storage  # noqa: F401 (fixture partagee)
from notifications.models import Notification
from reserve_ingenieurs import catalog as cat
from reserve_ingenieurs import services
from reserve_ingenieurs.models import EngineerDossier, EngineerStatus, EngineerStatusChange, PmeRecommendation, ReservePme

pytestmark = pytest.mark.django_db

BASE = "/api/v1/reserve-ingenieurs/mon-dossier"
PIECES = f"{BASE}/pieces"
SUBMIT = f"{BASE}/soumettre"
ADMIN = "/api/v1/admin/reserve-ingenieurs"
OPEN_DAY = datetime.datetime(2026, 12, 2, 10, 0, tzinfo=cat.KINSHASA)
REQUIRED_SLOTS = ["IDENTITE", "DIPLOME", "CV", "LETTRE_PME"]


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


def error(response, status):
    assert response.status_code == status, response.content
    return response.json()["error"]


@pytest.fixture(autouse=True)
def _clock(settings, monkeypatch):
    """Periode reelle (sans ouverture forcee) ; « maintenant » : le 2 decembre 2026, sauf indication contraire."""
    settings.RESERVE_INGENIEURS_FORCE_OPEN = False
    clock = {"now": OPEN_DAY}
    monkeypatch.setattr(services, "_now", lambda: clock["now"])
    return clock


@pytest.fixture
def actor(make_user):
    def _actor(role: str = "RESERVE_ENGINEER", **extra):
        user = make_user(role, **extra)
        client = APIClient()
        client.force_authenticate(user=AuthContext(user_id=str(user.id), roles=[role]))
        return client, user

    return _actor


_counter = {"n": 0}


def answers(**overrides) -> dict:
    _counter["n"] += 1
    n = _counter["n"]
    data = {
        "nom": "Kabeya",
        "post_nom": "Mutombo",
        "prenom": "Patrick",
        "sexe": "HOMME",
        "date_naissance": "1990-04-12",
        "nationalite": "CONGOLAISE",
        "province": "Haut-Katanga",
        "ville": "Lubumbashi",
        "adresse": "Avenue Kasavubu 12, Lubumbashi",
        "telephone": f"+243 97{n:07d}",
        "email": f"patrick{n}@exemple.cd",
        "diplome_niveau": "INGENIEUR_CIVIL",
        "diplome_discipline": "Métallurgie",
        "diplome_etablissement": "Université de Lubumbashi",
        "diplome_annee": 2014,
        "experiences": [{"employeur": "Fonderie du Katanga", "poste": "Ingénieur de procédés", "duree": "6 ans", "realisations": "Four"}],
        "secteurs": ["RAFFINAGE_MINERAIS", "BATTERIES_STOCKAGE"],
        "fonctions": ["PROCEDES", "QUALITE_LABORATOIRE"],
        "francais_niveau": "COURANT",
        "anglais_niveau": "INTERMEDIAIRE",
        "autres_langues": [{"langue": "SWAHILI", "niveau": "COURANT"}],
        "passeport": True,
        "passeport_expiration": "2029-06-30",
        "disponibilite": "DE_6_A_12_MOIS",
        "situation": "EMPLOYE",
        "situation_entreprise": "Fonderie du Katanga",
        "laureat_memoire_projet": False,
        "laureat_nmvf": False,
        "pme_raison_sociale": "Atelier Mécanique du Lualaba SARL",
        "pme_rccm": "CD/LSH/RCCM/19-B-00123",
        "pme_id_nat": "05-H4901-N12345A",
        "pme_numero_impot": "A1234567B",
        "pme_dirigeant_nom": "Jeanne Ilunga",
        "pme_dirigeant_fonction": "Gérante",
        "pme_telephone": "+243 99 000 1111",
        "pme_email": "direction@atelier-lualaba.cd",
        "pme_lien": "PRESTATAIRE",
        "pme_disposee_accueil": True,
        **{k: True for k in cat.ENGAGEMENTS},
        "engagement_signature": "Patrick Kabeya Mutombo",
        **{k: True for k in cat.DECLARATIONS},
    }
    data.update(overrides)
    return data


def pdf_upload(name="piece.pdf"):
    return SimpleUploadedFile(name, make_pdf("Piece de test"), content_type="application/pdf")


def attach(client, slot):
    return client.post(PIECES, {"slot": slot, "file": pdf_upload(f"{slot.lower()}.pdf")}, format="multipart")


def complete_dossier(client, *, canal: str | None = None, **overrides):
    body = {"answers": answers(**overrides)}
    if canal:
        body["canal"] = canal
    ok(client.patch(BASE, body, format="json"))
    for slot in [*REQUIRED_SLOTS, "REFERENCES"]:
        ok(attach(client, slot))


# --- Inscription du profil ------------------------------------------------------------------------------------------------


def test_profile_is_self_registrable_through_the_existing_registration(client):
    response = client.post(
        "/api/v1/auth/register",
        {
            "email": "ingenieur.nouveau@test.cd",
            "password": "MotDePasse!2026#Ingenieur",
            "fullName": "Esther Mbuyi",
            "role": "RESERVE_ENGINEER",
            "acceptTerms": True,
        },
        format="json",
    )
    assert response.status_code == 201, response.content
    user = User.objects.get(email="ingenieur.nouveau@test.cd")
    assert list(user.roles.values_list("role", flat=True)) == ["RESERVE_ENGINEER"]
    # Aucun dossier tant que la fiche n'est pas ouverte (cree au premier enregistrement).
    assert not EngineerDossier.objects.filter(user=user).exists()


def test_all_statuses_of_chapter_4_are_modelled():
    assert set(EngineerStatus.values) == {
        "DRAFT",
        "INSCRIT",
        "VERIFIE",
        "QUALIFIE",
        "MOBILISABLE",
        "EN_MISSION",
        "REFERENT",
        "SUSPENDU",
        "EXCLU",
    }


# --- Formulaire et soumission ----------------------------------------------------------------------------------------------


def test_catalog_lists_match_the_note(actor):
    client, _ = actor()
    catalog = ok(client.get(BASE))["catalog"]
    assert len(catalog["secteurs"]) == 10 and len(catalog["fonctions"]) == 7 and len(catalog["provinces"]) == 26
    assert [s["value"] for s in catalog["situations"]] == ["EMPLOYE", "INDEPENDANT", "SANS_EMPLOI", "DIASPORA"]
    assert [n["value"] for n in catalog["niveaux"]] == ["DEBUTANT", "INTERMEDIAIRE", "AVANCE", "COURANT"]
    assert catalog["maxPieceBytes"] == 10 * 1024 * 1024 and catalog["allowedMimeTypes"] == ["application/pdf"]
    # Aucun champ TOEFL a l'inscription : niveau d'anglais declaratif seulement.
    assert not any("toefl" in key for key in services.validation.AnswersInput().fields if key != "eng_toefl")


def test_full_flow_submit_sets_inscrit_with_acknowledgement_and_history(actor, django_capture_on_commit_callbacks):
    client, user = actor()
    mail.outbox.clear()
    # Etapes enregistrables : une etape a la fois, le brouillon reste incomplet.
    data = ok(client.patch(BASE, {"answers": {"nom": "Kabeya", "prenom": "Patrick"}, "canal": "ap-rit"}, format="json"))
    dossier = data["dossier"]
    assert dossier["status"] == "DRAFT" and dossier["canal"] == "AP-RIT" and dossier["issues"]
    # Le consentement n'est jamais pre-coche.
    assert "consentement_donnees" not in dossier["answers"]
    complete_dossier(client, canal="NC-RIT")
    with django_capture_on_commit_callbacks(execute=True):
        result = ok(client.post(SUBMIT))["dossier"]
    assert result["status"] == "INSCRIT" and result["reference"] == "RIT-000001" and result["issues"] == []
    # Premier canal conserve.
    assert result["canal"] == "AP-RIT"
    # Consentement, declaration d'exactitude et engagement horodates.
    stamps = result["answers"]["horodatage"]
    assert {"consentement_donnees", "decl_exactitude", "engagement_signe", *cat.ENGAGEMENTS} <= set(stamps)
    # Journal des statuts : qui, quand, pourquoi.
    change = EngineerStatusChange.objects.get(dossier__user=user)
    assert (change.from_status, change.to_status, change.changed_by_id) == ("DRAFT", "INSCRIT", user.id) and change.reason
    # Accuse de reception par courriel et notification dans la plateforme.
    assert len(mail.outbox) == 1 and "RIT-000001" in mail.outbox[0].subject
    assert "Cellule d'écoute" in mail.outbox[0].body
    assert Notification.objects.filter(user=user, title__contains="RIT-000001").exists()
    # Fiche PME creee, compteur a 1 ; recommandation a confirmer.
    pme = ReservePme.objects.get()
    assert pme.recommendations_count == 1 and pme.rccm == "CD/LSH/RCCM/19-B-00123"
    assert PmeRecommendation.objects.get(dossier__user=user).confirmation == "EN_ATTENTE"
    assert result["recommendation"]["state"] == "EN_ATTENTE"
    assert result["path"][0] == {"status": "INSCRIT", "label": "Inscrit", "reached": True, "current": True}
    assert AuditLog.objects.filter(action="reserve_ingenieurs.submit").exists()


def test_submission_refused_while_incomplete_and_without_pme_letter(actor):
    client, _ = actor()
    ok(client.patch(BASE, {"answers": answers()}, format="json"))
    for slot in ["IDENTITE", "DIPLOME", "CV", "REFERENCES"]:
        ok(attach(client, slot))
    err = error(client.post(SUBMIT), 400)
    assert err["code"] == "DOSSIER_A_COMPLETER"
    assert [i["field"] for i in err["details"]["issues"]] == ["LETTRE_PME"]
    assert EngineerDossier.objects.get().status == "DRAFT"


def test_consent_and_engagements_are_required(actor):
    client, _ = actor()
    complete_dossier(client, consentement_donnees=None, eng_toefl=False)
    fields = {i["field"] for i in error(client.post(SUBMIT), 400)["details"]["issues"]}
    assert {"consentement_donnees", "eng_toefl"} <= fields


def test_pme_formats_are_controlled(actor):
    client, _ = actor()
    complete_dossier(client, pme_rccm="12345", pme_id_nat="??", pme_telephone="abc")
    fields = {i["field"] for i in error(client.post(SUBMIT), 400)["details"]["issues"]}
    assert {"pme_rccm", "pme_id_nat", "pme_telephone"} <= fields


def test_unknown_or_invalid_values_are_rejected(actor):
    client, _ = actor()
    assert error(client.patch(BASE, {"answers": {"toefl_score": 90}}, format="json"), 400)["code"] == "VALIDATION_ERROR"
    assert error(client.patch(BASE, {"answers": {"secteurs": ["INCONNU"]}}, format="json"), 400)["code"] == "VALIDATION_ERROR"
    too_many = ["RAFFINAGE_MINERAIS", "TRANSFORMATION_BOIS", "BATTERIES_STOCKAGE", "CHIMIE_ENGRAIS"]
    assert error(client.patch(BASE, {"answers": {"secteurs": too_many}}, format="json"), 400)["code"] == "VALIDATION_ERROR"


def test_non_congolese_nationality_blocks_submission(actor):
    client, _ = actor()
    complete_dossier(client, nationalite="AUTRE")
    fields = {i["field"] for i in error(client.post(SUBMIT), 400)["details"]["issues"]}
    assert "nationalite" in fields


def test_same_rccm_gives_a_single_pme_card_with_counter(actor):
    for _ in range(2):
        client, _ = actor()
        complete_dossier(client, pme_rccm="cd/lsh/rccm/19-b-00123")
        ok(client.post(SUBMIT))
    pme = ReservePme.objects.get()
    assert pme.recommendations_count == 2
    assert {d.reference for d in EngineerDossier.objects.all()} == {"RIT-000001", "RIT-000002"}


def test_candidate_named_like_the_pme_leader_raises_an_alert(actor):
    client, _ = actor()
    complete_dossier(client, pme_dirigeant_nom="Patrick Kabeya")
    ok(client.post(SUBMIT))
    assert PmeRecommendation.objects.get().alerts == ["NOM_CANDIDAT_PROCHE_DU_DIRIGEANT"]


def test_excluded_pme_blocks_submission(actor):
    admin, _ = actor("ADMIN")
    ok(
        admin.post(
            f"{ADMIN}/pme/exclusion",
            {
                "rccm": "CD/LSH/RCCM/19-B-00123",
                "raisonSociale": "Atelier Mécanique du Lualaba SARL",
                "exclue": True,
                "motif": "Recommandation achetée.",
            },
            format="json",
        )
    )
    client, _ = actor()
    complete_dossier(client)
    err = error(client.post(SUBMIT), 400)
    assert any(i["field"] == "pme_rccm" for i in err["details"]["issues"])
    assert EngineerDossier.objects.get().status == "DRAFT"
    assert services.is_pme_excluded("CD/LSH/RCCM/19-B-00123")
    # Exclusion levee : la soumission passe.
    ok(admin.post(f"{ADMIN}/pme/exclusion", {"rccm": "CD/LSH/RCCM/19-B-00123", "exclue": False, "motif": "Erreur."}, format="json"))
    assert ok(client.post(SUBMIT))["dossier"]["status"] == "INSCRIT"


def test_pme_excluded_after_submission_blocks_corrections_naming_it(actor):
    client, _ = actor()
    complete_dossier(client)
    ok(client.post(SUBMIT))
    ReservePme.objects.update(excluded=True, excluded_reason="Complaisance")
    err = error(client.patch(BASE, {"answers": {"ville": "Kolwezi"}}, format="json"), 400)
    assert err["code"] == "DOSSIER_A_COMPLETER"


def test_submission_refused_before_opening_unless_forced(actor, _clock, settings):
    _clock["now"] = datetime.datetime(2026, 11, 29, 12, 0, tzinfo=cat.KINSHASA)
    client, _ = actor()
    complete_dossier(client)
    assert error(client.post(SUBMIT), 409)["code"] == "INSCRIPTIONS_PAS_ENCORE_OUVERTES"
    settings.RESERVE_INGENIEURS_FORCE_OPEN = True
    assert ok(client.post(SUBMIT))["dossier"]["status"] == "INSCRIT"


# --- Pieces ----------------------------------------------------------------------------------------------------------------


def test_non_pdf_pieces_are_refused(actor):
    client, _ = actor()
    buffer = io.BytesIO()
    Image.new("RGB", (40, 40), "white").save(buffer, format="PNG")
    png = SimpleUploadedFile("photo.png", buffer.getvalue(), content_type="image/png")
    err = error(client.post(PIECES, {"slot": "IDENTITE", "file": png}, format="multipart"), 400)
    assert "PDF" in err["message"]
    fake = SimpleUploadedFile("faux.pdf", b"ceci n'est pas un pdf", content_type="application/pdf")
    assert error(client.post(PIECES, {"slot": "IDENTITE", "file": fake}, format="multipart"), 400)


def test_pieces_over_10_mo_are_refused_with_explicit_message(actor):
    client, _ = actor()
    big = SimpleUploadedFile("gros.pdf", b"%PDF-1.4\n" + b"0" * (10 * 1024 * 1024), content_type="application/pdf")
    err = error(client.post(PIECES, {"slot": "CV", "file": big}, format="multipart"), 413)
    assert "10 Mo" in err["message"]


def test_unknown_slot_and_piece_limit(actor):
    client, _ = actor()
    assert error(client.post(PIECES, {"slot": "TOEFL", "file": pdf_upload()}, format="multipart"), 400)
    for _ in range(cat.MAX_FILES_PER_SLOT):
        ok(attach(client, "REFERENCES"))
    assert error(attach(client, "REFERENCES"), 409)


def test_pieces_are_encrypted_confidential_and_own_reading_is_logged(actor):
    client, user = actor()
    data = ok(attach(client, "CV"))
    piece = data["dossier"]["pieces"][0]
    from documents.models import Document

    document = Document.objects.get(owner=user)
    assert document.confidentiality == "CONFIDENTIAL" and document.encryption_iv_base64
    response = client.get(f"{PIECES}/{piece['id']}")
    assert response.status_code == 200 and response.content.startswith(b"%PDF")
    assert AuditLog.objects.filter(action="reserve_ingenieurs.own_piece_read").exists()


# --- Correction, droits sur les donnees ---------------------------------------------------------------------------------


def test_correction_allowed_until_verification(actor):
    client, _ = actor()
    complete_dossier(client)
    ok(client.post(SUBMIT))
    ok(client.patch(BASE, {"answers": {"ville": "Kolwezi"}}, format="json"))
    assert AuditLog.objects.filter(action="reserve_ingenieurs.update").exists()
    # Une correction qui rendrait le dossier incomplet est refusee (rien n'est change).
    assert error(client.patch(BASE, {"answers": {"telephone": None}}, format="json"), 400)["code"] == "DOSSIER_A_COMPLETER"
    assert EngineerDossier.objects.get().answers["telephone"]
    # Correction de la PME : la fiche PME suit (nouveau RCCM, compteurs mis a jour).
    ok(client.patch(BASE, {"answers": {"pme_rccm": "CD/KIN/RCCM/20-A-00456", "pme_raison_sociale": "Kin Tech SARL"}}, format="json"))
    counts = dict(ReservePme.objects.values_list("rccm", "recommendations_count"))
    assert counts == {"CD/LSH/RCCM/19-B-00123": 0, "CD/KIN/RCCM/20-A-00456": 1}
    # Verification commencee : plus de correction en ligne.
    EngineerDossier.objects.update(status="VERIFIE")
    assert error(client.patch(BASE, {"answers": {"ville": "Likasi"}}, format="json"), 409)["code"] == "DOSSIER_NON_MODIFIABLE"


def test_export_and_deletion_request(actor, django_capture_on_commit_callbacks):
    client, user = actor()
    complete_dossier(client)
    ok(client.post(SUBMIT))
    mail.outbox.clear()
    response = client.get(f"{BASE}/export")
    assert response.status_code == 200 and "attachment" in response["Content-Disposition"]
    exported = response.json()
    assert exported["dossier"]["reference"] == "RIT-000001" and exported["account"]["email"] == user.email
    with django_capture_on_commit_callbacks(execute=True):
        data = ok(client.post(f"{BASE}/suppression", {"message": "Je retire ma candidature."}, format="json"))
    assert data["deletionRequest"]["status"] == "TRANSMISE"
    assert any("protection.donnees@generationcontenulocal.cd" in m.to for m in mail.outbox)
    assert error(client.post(f"{BASE}/suppression", {}, format="json"), 409)


# --- Administration ---------------------------------------------------------------------------------------------------------


def test_admin_lists_submitted_dossiers_with_pagination_and_logged_reads(actor):
    for i in range(3):
        client, _ = actor()
        complete_dossier(client, nom=f"Candidat{i}")
        ok(client.post(SUBMIT))
    draft, _ = actor()
    ok(draft.patch(BASE, {"answers": {"nom": "Brouillon"}}, format="json"))
    admin, _ = actor("ADMIN")
    page1 = ok(admin.get(f"{ADMIN}/dossiers", {"page_size": 2}))
    assert page1["total"] == 3 and page1["pages"] == 2 and len(page1["items"]) == 2
    assert page1["counts"]["drafts"] == 1 and page1["counts"]["byStatus"]["INSCRIT"] == 3
    assert ok(admin.get(f"{ADMIN}/dossiers", {"page_size": 2, "page": 2}))["items"][0]["reference"] == "RIT-000001"
    assert ok(admin.get(f"{ADMIN}/dossiers", {"secteur": "BATTERIES_STOCKAGE"}))["total"] == 3
    assert ok(admin.get(f"{ADMIN}/dossiers", {"q": "Candidat1"}))["total"] == 1
    item = page1["items"][0]
    detail = ok(admin.get(f"{ADMIN}/dossiers/{item['id']}"))
    assert detail["pme"]["recommendationsCount"] == 3 and detail["history"][0]["changedBy"]
    assert AuditLog.objects.filter(action="reserve_ingenieurs.admin_read").exists()
    piece = detail["pieces"][0]
    response = admin.get(f"{ADMIN}/dossiers/{item['id']}/pieces/{piece['id']}")
    assert response.status_code == 200 and response.content.startswith(b"%PDF")
    assert AuditLog.objects.filter(action="reserve_ingenieurs.piece_read").exists()
    pmes = ok(admin.get(f"{ADMIN}/pme"))
    assert pmes["total"] == 1 and pmes["items"][0]["recommendationsCount"] == 3


@pytest.mark.parametrize("role", ["STUDENT", "TECH_HOLDER", "SME", "PRINCIPAL", "INSTITUTION", "PARTICULIER", "ADMIN", "KYU_VERIFIER"])
def test_other_roles_cannot_use_the_engineer_space(actor, role):
    client, _ = actor(role)
    assert client.get(BASE).status_code == 403
    assert client.patch(BASE, {"answers": {"nom": "X"}}, format="json").status_code == 403
    assert client.post(SUBMIT).status_code == 403
    assert not EngineerDossier.objects.exists()


@pytest.mark.parametrize("role", ["RESERVE_ENGINEER", "TECH_HOLDER", "PRINCIPAL", "INSTITUTION", "JURY_OFFICER", "COORDINATOR"])
def test_only_administration_reads_dossiers_and_pieces(actor, role):
    engineer, _ = actor()
    complete_dossier(engineer)
    dossier = ok(engineer.post(SUBMIT))["dossier"]
    client, _ = actor(role)
    assert client.get(f"{ADMIN}/dossiers").status_code == 403
    assert client.get(f"{ADMIN}/dossiers/{dossier['id']}").status_code == 403
    assert client.get(f"{ADMIN}/dossiers/{dossier['id']}/pieces/{dossier['pieces'][0]['id']}").status_code == 403
    assert (
        client.post(f"{ADMIN}/pme/exclusion", {"rccm": "CD/LSH/RCCM/19-B-00123", "exclue": True, "motif": "x" * 5}, format="json").status_code
        == 403
    )


def test_anonymous_is_refused():
    anonymous = APIClient()
    assert anonymous.get(BASE).status_code == 401
    assert anonymous.get(f"{ADMIN}/dossiers").status_code == 401


# --- Jeu de demonstration ----------------------------------------------------------------------------------------------------


def test_demo_seed_creates_a_submitted_engineer_idempotently_and_resets(make_user):
    from core.demo.reserve_ingenieurs_seed import ENGINEER_DRAFT_EMAIL, ENGINEER_EMAIL, reset_reserve_ingenieurs, seed_reserve_ingenieurs
    from core.demo.runtime import seeding_side_effects

    admin = make_user("ADMIN")
    with seeding_side_effects():
        seed_reserve_ingenieurs(admin, lambda *_: None)
        seed_reserve_ingenieurs(admin, lambda *_: None)
    dossier = EngineerDossier.objects.get(user__email=ENGINEER_EMAIL)
    assert dossier.status == "INSCRIT" and dossier.pieces.count() == 5 and dossier.canal == "DEV-RIT"
    assert ReservePme.objects.get().recommendations_count == 1
    draft_user = User.objects.get(email=ENGINEER_DRAFT_EMAIL)
    assert draft_user.roles.filter(role="RESERVE_ENGINEER").exists() and not EngineerDossier.objects.filter(user=draft_user).exists()
    assert reset_reserve_ingenieurs(User.objects.filter(email__in=[ENGINEER_EMAIL, ENGINEER_DRAFT_EMAIL])) >= 1
    assert not EngineerDossier.objects.exists() and not ReservePme.objects.exists()
