"""
Candidatures en ligne Elle Fournit 2027 (note GCL-SITE-2026-11-EF, chapitres 2, 3, 9, 10, 13 et annexe C) : periode de
depot et cloture (heure de Kinshasa), huit etapes, age au 8 mars 2027, 51 %, documents (10 Mo, engagement clinique),
donnees sensibles chiffrees, doublons, modification apres soumission journalisee, numero EF27, accuses de reception,
statuts de l'annexe C.4, exports sans donnees sensibles, calculateur TCO des donneurs d'ordre.
"""

import datetime
import io

import pytest
from django.core import mail
from PIL import Image
from rest_framework.test import APIClient

from core.models import AuditLog
from core.permissions import AuthContext
from documents.tests.conftest import make_pdf, object_storage  # noqa: F401 (fixture partagee)
from elle_fournit import catalog as cat
from elle_fournit import services
from elle_fournit.models import ElleFournitApplication, ElleFournitStatusChange
from notifications.models import Notification

pytestmark = pytest.mark.django_db

BASE = "/api/v1/elle-fournit/2027"
DRAFT = f"{BASE}/candidature"
PIECES = f"{BASE}/candidature/pieces"
SUBMIT = f"{BASE}/candidature/valider"
COMMITTEE = "/api/v1/comite/elle-fournit/2027/candidatures"
OPEN_DAY = datetime.datetime(2026, 12, 15, 10, 0, tzinfo=cat.KINSHASA)
A_SLOTS = ["IDENTITE", "RCCM", "IDNAT_IMPOT", "ARSP", "QUITUS", "DECLARATION_PROPRIETE"]


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


def error(response, status):
    assert response.status_code == status, response.content
    return response.json()["error"]


@pytest.fixture(autouse=True)
def _period(settings, monkeypatch):
    """Periode reelle (sans ouverture forcee) ; « maintenant » : le 15 decembre 2026, sauf indication contraire."""
    settings.ELLE_FOURNIT_FORCE_OPEN = False
    clock = {"now": OPEN_DAY}
    monkeypatch.setattr(services, "_now", lambda: clock["now"])
    return clock


@pytest.fixture
def sms(monkeypatch):
    sent = []
    monkeypatch.setattr("ussd.sms.send_sms", lambda phone, text: sent.append((phone, text)))
    return sent


_counter = {"n": 0}


@pytest.fixture
def actor(make_user):
    def _actor(role: str = "SME", **extra):
        user = make_user(role, **extra)
        client = APIClient()
        client.force_authenticate(user=AuthContext(user_id=str(user.id), roles=[role]))
        return client, user

    return _actor


def unique() -> int:
    _counter["n"] += 1
    return _counter["n"]


def answers(category: str = "A", **overrides) -> dict:
    n = unique()
    data = {
        "nom": "Mwamba Kabila",
        "prenom": "Esther",
        "date_naissance": "1988-03-08" if category == "A" else "2000-05-01",
        "sexe": "FEMININ",
        "nationalite": "CONGOLAISE",
        "fonction": "Gérante",
        # Telephone et courriel distincts a chaque dossier : le controle des doublons est teste a part.
        "telephone": f"+243 97{n:07d}",
        "email": f"esther{n}@exemple.cd",
        "province_residence": "Lualaba",
        "ville_residence": "Kolwezi",
        "nom_entreprise": "Ets Mama Kolwezi" if category == "A" else "Couture Esther",
        "forme_juridique": "SARL" if category == "A" else "PROJET",
        "secteur": "TEXTILE_EPI",
        "produits_services": "Uniformes et équipements de protection.",
        "participation_complete": "OUI",
        "decl_travail_enfants": True,
        "decl_exactitude": True,
        "decl_donnees": True,
        "decl_verification": True,
        "decl_gratuite": True,
        "fait_a": "Kolwezi",
        "signature": "Esther Mwamba Kabila",
    }
    if category == "A":
        data.update(
            {
                "date_creation": "2019-06-01",
                "employes_total": 0,
                "employes_femmes": 0,
                "chiffre_affaires": "DE_10K_A_50K",
                "part_capital_femmes": 100,
                "part_votes_femmes": 100,
                "dirigeantes": [{"nom": "Esther Mwamba Kabila", "fonction": "Gérante"}],
                "dependance": "NON",
                "decl_controle": True,
                "rccm": f"CD/KZI/RCCM/19-B-{n:05d}",
                "id_nat": f"05-H4901-N{n:05d}A",
                "numero_impot": f"A19{n:05d}X",
            }
        )
    data.update(overrides)
    return data


def pdf_file(name="piece.pdf"):
    f = io.BytesIO(make_pdf(name))
    f.name = name
    return f


def upload(client, slot: str, file=None):
    return client.post(PIECES, {"file": file or pdf_file(f"{slot}.pdf"), "slot": slot}, format="multipart")


def prepare(client, category="A", slots=None, edition="KOLWEZI", **overrides) -> dict:
    ok(client.patch(DRAFT, {"category": category, "edition": edition, "answers": answers(category, **overrides)}, format="json"))
    required = A_SLOTS if category == "A" else ["IDENTITE"]
    data = None
    for slot in required if slots is None else slots:
        data = ok(upload(client, slot))
    return data


def submit(client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        return client.post(SUBMIT, {}, format="json")


def issue_fields(response) -> set[str]:
    return {i["field"] for i in response.json()["error"]["details"]["issues"]}


def draft_issues(data) -> dict[str, str]:
    return {i["field"]: i["message"] for i in data["application"]["issues"]}


# --- Periode de depot et cloture ------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "now,phase",
    [
        (datetime.datetime(2026, 11, 19, 23, 59, tzinfo=cat.KINSHASA), "BEFORE"),
        # 23 h 30 UTC le 19 novembre = 00 h 30 a Kinshasa le 20 : ouvert.
        (datetime.datetime(2026, 11, 19, 23, 30, tzinfo=datetime.UTC), "OPEN"),
        (datetime.datetime(2026, 11, 20, 0, 0, tzinfo=cat.KINSHASA), "OPEN"),
        (datetime.datetime(2027, 2, 5, 23, 59, 59, tzinfo=cat.KINSHASA), "OPEN"),
        # 23 h 00 UTC le 5 fevrier = minuit a Kinshasa (UTC+1) : clos.
        (datetime.datetime(2027, 2, 5, 23, 0, tzinfo=datetime.UTC), "CLOSED"),
        (datetime.datetime(2027, 2, 6, 0, 0, tzinfo=cat.KINSHASA), "CLOSED"),
    ],
)
def test_window_follows_kinshasa_time(actor, _period, now, phase):
    _period["now"] = now
    client, _ = actor()
    data = ok(client.get(BASE))
    assert data["window"]["phase"] == phase
    assert data["application"] is None


def test_before_opening_nothing_can_be_saved_and_the_opening_date_is_given(actor, _period):
    _period["now"] = datetime.datetime(2026, 11, 13, 9, 0, tzinfo=cat.KINSHASA)
    client, _ = actor()
    data = ok(client.get(BASE))
    assert data["window"]["opensLabel"] == "vendredi 20 novembre 2026 à 00 h 00"
    err = error(client.patch(DRAFT, {"category": "A"}, format="json"), 409)
    assert err["code"] == "CANDIDATURES_PAS_ENCORE_OUVERTES"
    assert "20 novembre 2026" in err["message"]
    assert error(upload(client, "IDENTITE"), 409)["code"] == "CANDIDATURES_PAS_ENCORE_OUVERTES"
    assert not ElleFournitApplication.objects.exists()


def test_closing_freezes_drafts_and_submitted_files_and_drafts_are_not_counted(
    actor, _period, sms, django_capture_on_commit_callbacks, make_user
):
    drafter, _ = actor()
    prepare(drafter)
    candidate, _ = actor()
    prepare(candidate, category="B")
    ok(submit(candidate, django_capture_on_commit_callbacks))
    _period["now"] = datetime.datetime(2027, 2, 6, 0, 0, 1, tzinfo=cat.KINSHASA)
    assert error(submit(drafter, django_capture_on_commit_callbacks), 409)["code"] == "CANDIDATURES_CLOSES"
    assert error(candidate.patch(DRAFT, {"answers": {"amenagement": "Rampe"}}, format="json"), 409)["code"] == "CANDIDATURES_CLOSES"
    assert error(upload(candidate, "PRODUITS"), 409)["code"] == "CANDIDATURES_CLOSES"
    assert ElleFournitApplication.objects.filter(status="DRAFT").count() == 1
    # Les brouillons non soumis ne sont pas pris en compte.
    team, _ = actor("JURY_OFFICER", mfa_enabled=True)
    data = ok(team.get(COMMITTEE))
    assert data["counts"]["submitted"] == 1 and len(data["items"]) == 1


def test_forced_opening_setting(actor, _period, settings):
    _period["now"] = datetime.datetime(2026, 11, 13, 9, 0, tzinfo=cat.KINSHASA)
    settings.ELLE_FOURNIT_FORCE_OPEN = True
    client, _ = actor()
    data = ok(client.patch(DRAFT, {"edition": "KINSHASA"}, format="json"))
    assert data["window"] == {**data["window"], "phase": "OPEN", "forced": True}
    assert data["application"]["edition"] == "KINSHASA"


# --- Parcours complet, numero EF27, accuses de reception -----------------------------------------------------------------


def test_category_a_full_flow_with_ef27_reference_and_acknowledgements(actor, sms, django_capture_on_commit_callbacks):
    client, user = actor()
    data = prepare(client)
    assert data["application"]["issues"] == []
    data = ok(submit(client, django_capture_on_commit_callbacks))
    app = data["application"]
    assert app["status"] == "SUBMITTED" and app["statusLabel"] == "Soumise" and app["editable"] is True
    assert app["reference"] == "EF27-000001"
    # Courriel (notification EMAIL) et SMS au telephone declare, avec le numero de dossier.
    assert len(mail.outbox) == 1 and mail.outbox[0].to == [user.email]
    assert "EF27-000001" in mail.outbox[0].subject and "EF27-000001" in mail.outbox[0].body
    # Pied de chaque courriel aux candidates : la cellule d'ecoute.
    assert "0999 900 057" in mail.outbox[0].body and "WhatsApp, 24 h sur 24, gratuit et confidentiel" in mail.outbox[0].body
    assert Notification.objects.filter(user=user, type="APPLICATION_SUBMITTED", channel="EMAIL").count() == 1
    application = ElleFournitApplication.objects.get()
    assert sms == [(application.answers["telephone"], services.acknowledgement_text(application, cat.CAMPAIGNS["2027"]))]
    assert "EF27-000001" in sms[0][1] and "—" not in sms[0][1] and "0999 900 057" in sms[0][1]
    assert AuditLog.objects.filter(action="elle_fournit.submit").exists()
    assert ElleFournitStatusChange.objects.get().to_status == "SUBMITTED"
    assert application.leader_name == "Esther Mwamba Kabila"
    assert error(submit(client, django_capture_on_commit_callbacks), 409)["code"] == "CANDIDATURE_DEJA_SOUMISE"


def test_reference_numbers_follow_each_other(actor, sms, django_capture_on_commit_callbacks):
    refs = []
    for _ in range(2):
        client, _ = actor()
        prepare(client, category="B")
        refs.append(ok(submit(client, django_capture_on_commit_callbacks))["application"]["reference"])
    assert refs == ["EF27-000001", "EF27-000002"]


def test_draft_is_saved_step_by_step_and_null_clears(actor):
    client, _ = actor()
    ok(client.patch(DRAFT, {"category": "B"}, format="json"))  # etape 1
    ok(client.patch(DRAFT, {"answers": {"nom": "Esther", "prix": "10 $"}}, format="json"))
    data = ok(client.patch(DRAFT, {"answers": {"prix": None, "prenom": "Ngalula"}}, format="json"))
    assert data["application"]["answers"] == {"nom": "Esther", "prenom": "Ngalula"}
    issues = data["application"]["issues"]
    fields = {i["field"] for i in issues}
    assert {"edition", "date_naissance", "sexe", "piece:IDENTITE", "decl_travail_enfants"} <= fields
    assert {i["step"] for i in issues if i["field"] == "piece:IDENTITE"} == {5}


def test_old_form_answers_are_ignored(actor):
    client, _ = actor()
    data = ok(client.patch(DRAFT, {"answers": {"nom_complet": "Ancien champ", "secteur_precision": "x", "nom": "N"}}, format="json"))
    assert data["application"]["answers"] == {"nom": "N"}


def test_strict_validation_of_answers(actor):
    client, _ = actor()
    assert error(client.patch(DRAFT, {"answers": {"inconnu": "x"}}, format="json"), 400)["code"] == "VALIDATION_ERROR"
    # Onze categories d'achats seulement (annexe C.1).
    assert error(client.patch(DRAFT, {"answers": {"secteur": "EPI_TEXTILES"}}, format="json"), 400)["code"] == "VALIDATION_ERROR"
    assert error(client.patch(DRAFT, {"answers": {"part_capital_femmes": 120}}, format="json"), 400)["code"] == "VALIDATION_ERROR"
    assert error(client.patch(DRAFT, {"answers": {"sexe": "AUTRE"}}, format="json"), 400)["code"] == "VALIDATION_ERROR"
    assert error(client.patch(DRAFT, {"edition": "LUBUMBASHI"}, format="json"), 400)["code"] == "VALIDATION_ERROR"
    payload = {"engagements_clinique": {"IDENTITE": True}}
    assert error(client.patch(DRAFT, {"answers": payload}, format="json"), 400)["code"] == "VALIDATION_ERROR"


def test_catalog_lists_eleven_sectors_three_bootcamp_choices_and_the_declaration_model(actor):
    client, _ = actor()
    catalog = ok(client.get(BASE))["catalog"]
    assert len(catalog["sectors"]) == 11
    assert [e["value"] for e in catalog["editions"]] == ["KOLWEZI", "KINSHASA", "LES_DEUX"]
    assert catalog["ageReferenceDate"] == "2027-03-08"
    assert catalog["maxPieceBytes"] == 10 * 1024 * 1024
    assert catalog["declarationProprieteHref"].startswith("/telechargements/")
    assert len(catalog["statuses"]) == 9


def test_declaration_model_is_public_and_clean():
    from pathlib import Path
    from zipfile import ZipFile

    path = Path(__file__).resolve().parents[3] / "public" / cat.DECLARATION_PROPRIETE_HREF.lstrip("/")
    with ZipFile(path) as archive:
        text = archive.read("word/document.xml").decode("utf-8")
    assert "GCL-EF-FORM-2026-01" in text
    assert "Point à valider" not in text and "Points à valider" not in text


def test_edition_question_is_mandatory_and_les_deux_is_kept(actor, django_capture_on_commit_callbacks, sms):
    client, _ = actor()
    prepare(client, category="B", edition=None)
    response = submit(client, django_capture_on_commit_callbacks)
    assert error(response, 400)["code"] == "CANDIDATURE_A_COMPLETER"
    assert "edition" in issue_fields(response)
    ok(client.patch(DRAFT, {"edition": "LES_DEUX"}, format="json"))
    assert ok(submit(client, django_capture_on_commit_callbacks))["application"]["edition"] == "LES_DEUX"


# --- Eligibilite : age au 8 mars 2027, 51 %, sexe ------------------------------------------------------------------------


@pytest.mark.parametrize(
    "birth,eligible",
    [
        ("1991-03-08", False),  # 36 ans pile le 8 mars 2027 (35 ans au depot, le 15 decembre 2026)
        ("1991-03-09", True),  # 35 ans le 8 mars 2027 (36 le lendemain)
        ("1991-12-15", True),  # 35 ans au depot comme au 8 mars 2027
        ("2009-03-08", True),  # 18 ans le 8 mars 2027, 17 ans au depot : admise (age apprecie au 8 mars 2027)
        ("2009-03-09", False),  # 17 ans le 8 mars 2027
        ("1990-12-31", False),  # 36 ans au 8 mars 2027
    ],
)
def test_category_b_age_is_checked_on_8_march_2027(actor, django_capture_on_commit_callbacks, sms, birth, eligible):
    client, _ = actor()
    prepare(client, category="B", date_naissance=birth)
    response = submit(client, django_capture_on_commit_callbacks)
    if eligible:
        assert ok(response)["application"]["status"] == "SUBMITTED"
    else:
        err = error(response, 400)
        assert err["code"] == "CANDIDATURE_A_COMPLETER"
        assert "date_naissance" in issue_fields(response)
        assert "8 mars 2027" in err["message"] and "Inéligible en catégorie B" in err["message"]


@pytest.mark.parametrize("field", ["part_capital_femmes", "part_votes_femmes"])
def test_category_a_needs_51_percent_with_a_clear_message(actor, django_capture_on_commit_callbacks, field):
    client, _ = actor()
    data = prepare(client, **{field: 50.99})
    message = draft_issues(data)[field]
    assert message.startswith("Inéligible en catégorie A") and "51 %" in message
    response = submit(client, django_capture_on_commit_callbacks)
    assert error(response, 400)["message"].endswith(message)


def test_category_a_at_exactly_51_percent_is_eligible(actor, django_capture_on_commit_callbacks, sms):
    client, _ = actor()
    prepare(client, part_capital_femmes=51, part_votes_femmes=51)
    assert ok(submit(client, django_capture_on_commit_callbacks))["application"]["status"] == "SUBMITTED"


def test_category_a_requires_control_declaration_and_an_existing_company(actor, django_capture_on_commit_callbacks):
    client, _ = actor()
    prepare(client, decl_controle=False, forme_juridique="PROJET", date_creation="2026-06-01", dirigeantes=None)
    fields = issue_fields(submit(client, django_capture_on_commit_callbacks))
    assert {"decl_controle", "forme_juridique", "date_creation", "dirigeantes"} <= fields


def test_category_b_accepts_a_project_without_company_documents(actor, django_capture_on_commit_callbacks, sms):
    client, _ = actor()
    prepare(client, category="B")
    app = ok(submit(client, django_capture_on_commit_callbacks))["application"]
    assert app["category"] == "B" and app["pieces"][0]["slot"] == "IDENTITE"


@pytest.mark.parametrize(
    "overrides,field",
    [
        ({"sexe": "MASCULIN"}, "sexe"),
        ({"nationalite": "AUTRE"}, "nationalite"),
        ({"participation_complete": "NON"}, "participation_complete"),
        ({"decl_travail_enfants": False}, "decl_travail_enfants"),
        ({"decl_donnees": None}, "decl_donnees"),
        ({"date_creation": "2024-12-15", "forme_juridique": "SARL"}, "date_creation"),  # deux ans pile
        ({"riveraine": True}, "riveraine_site"),
    ],
)
def test_common_rules_are_checked_server_side(actor, django_capture_on_commit_callbacks, overrides, field):
    client, _ = actor()
    prepare(client, category="B", **overrides)
    response = submit(client, django_capture_on_commit_callbacks)
    assert error(response, 400)["code"] == "CANDIDATURE_A_COMPLETER"
    assert field in issue_fields(response)


def test_engagement_boxes_are_timestamped_and_never_prechecked(actor, _period):
    client, _ = actor()
    data = ok(client.get(BASE))
    assert data["application"] is None  # aucune case n'existe avant que la candidate ne la coche
    ok(client.patch(DRAFT, {"answers": {"decl_travail_enfants": True}}, format="json"))
    first = ElleFournitApplication.objects.get().answers["horodatage"]["decl_travail_enfants"]
    assert first == OPEN_DAY.isoformat()
    _period["now"] = OPEN_DAY + datetime.timedelta(hours=2)
    ok(client.patch(DRAFT, {"answers": {"decl_travail_enfants": True, "decl_donnees": True}}, format="json"))
    stamps = ElleFournitApplication.objects.get().answers["horodatage"]
    assert stamps["decl_travail_enfants"] == first  # moment ou la case a ete cochee, inchange
    assert stamps["decl_donnees"] == (OPEN_DAY + datetime.timedelta(hours=2)).isoformat()
    ok(client.patch(DRAFT, {"answers": {"decl_travail_enfants": False}}, format="json"))
    assert "decl_travail_enfants" not in ElleFournitApplication.objects.get().answers["horodatage"]
    # Le client ne peut pas imposer ses propres horodatages.
    ok(client.patch(DRAFT, {"answers": {"horodatage": {"decl_exactitude": "2020-01-01"}}}, format="json"))
    assert "decl_exactitude" not in ElleFournitApplication.objects.get().answers["horodatage"]


# --- Documents : 10 Mo, formats, engagement clinique ----------------------------------------------------------------------


def test_pieces_pdf_or_image_only(actor):
    client, _ = actor()
    text = io.BytesIO(b"juste du texte, pas une piece")
    text.name = "piece.pdf"
    assert error(upload(client, "IDENTITE", text), 400)["code"] == "VALIDATION_ERROR"
    image = io.BytesIO()
    Image.new("RGB", (40, 40), "white").save(image, format="JPEG")
    image.seek(0)
    image.name = "photo.jpg"
    data = ok(upload(client, "IDENTITE", image))
    assert data["application"]["pieces"][0]["mimeType"] == "image/jpeg"
    assert error(upload(client, "INCONNUE"), 400)["code"] == "VALIDATION_ERROR"


def test_file_over_10_mb_is_refused_with_an_explicit_message(actor):
    client, _ = actor()
    big = io.BytesIO(make_pdf("gros") + b"0" * (10 * 1024 * 1024))
    big.name = "statuts-scannes.pdf"
    err = error(upload(client, "RCCM", big), 413)
    assert err["code"] == "PAYLOAD_TOO_LARGE"
    assert "statuts-scannes.pdf" in err["message"] and "10 Mo par fichier" in err["message"] and "10,0 Mo" in err["message"]
    assert not ElleFournitApplication.objects.exists() or not ElleFournitApplication.objects.get().pieces.exists()


def test_file_of_exactly_10_mb_is_accepted(actor, settings, monkeypatch):
    client, _ = actor()
    exact = io.BytesIO(make_pdf("pile"))
    exact.name = "pile.pdf"
    monkeypatch.setattr(services, "_max_piece_bytes", lambda: len(exact.getvalue()))
    assert ok(upload(client, "RCCM", exact))["application"]["pieces"][0]["slot"] == "RCCM"


def test_missing_documents_can_be_covered_by_the_clinic_engagement(actor, django_capture_on_commit_callbacks, sms):
    client, _ = actor()
    data = prepare(client, slots=["IDENTITE"], employes_total=3, employes_femmes=2)
    fields = set(draft_issues(data))
    assert {"piece:RCCM", "piece:IDNAT_IMPOT", "piece:ARSP", "piece:QUITUS", "piece:CNSS", "piece:DECLARATION_PROPRIETE"} <= fields
    engagements = {code: True for code in ("RCCM", "IDNAT_IMPOT", "ARSP", "QUITUS", "CNSS", "DECLARATION_PROPRIETE")}
    data = ok(client.patch(DRAFT, {"answers": {"engagements_clinique": engagements}}, format="json"))
    assert data["application"]["issues"] == []
    ok(submit(client, django_capture_on_commit_callbacks))
    team, _ = actor("JURY_OFFICER", mfa_enabled=True)
    item = ok(team.get(COMMITTEE))["items"][0]
    assert set(item["engagements"]) == set(engagements)


def test_identity_document_cannot_be_replaced_by_an_engagement(actor, django_capture_on_commit_callbacks):
    client, _ = actor()
    prepare(client, category="B", slots=[])
    response = submit(client, django_capture_on_commit_callbacks)
    assert "piece:IDENTITE" in issue_fields(response)


def test_cnss_only_required_when_the_company_employs_staff(actor):
    client, _ = actor()
    data = prepare(client, slots=A_SLOTS)
    assert data["application"]["issues"] == []
    data = ok(client.patch(DRAFT, {"answers": {"employes_total": 2, "employes_femmes": 2}}, format="json"))
    assert set(draft_issues(data)) == {"piece:CNSS"}


def test_deposited_tax_document_requires_its_number(actor):
    client, _ = actor()
    data = prepare(client, numero_impot=None)
    assert "numero_impot" in draft_issues(data)


# --- Donnees sensibles ----------------------------------------------------------------------------------------------------


def test_sensitive_answers_are_encrypted_and_autochtone_needs_a_specific_consent(actor):
    client, _ = actor()
    data = ok(client.patch(DRAFT, {"answers": {"handicap": True, "autochtone": True, "zone_rurale": True}}, format="json"))
    # Sans consentement specifique, la reponse « peuple autochtone » n'est pas gardee.
    assert data["application"]["answers"].get("autochtone") is not True
    assert data["application"]["answers"]["handicap"] is True
    data = ok(client.patch(DRAFT, {"answers": {"consentement_autochtone": True, "autochtone": True}}, format="json"))
    assert data["application"]["answers"]["autochtone"] is True
    row = ElleFournitApplication.objects.get()
    assert "handicap" not in row.answers and "autochtone" not in row.answers
    assert row.sensitive_data and "handicap" not in row.sensitive_data  # chiffre
    assert services.read_sensitive(row) == {"handicap": True, "autochtone": True}
    assert "consentement_autochtone" in row.answers["horodatage"]
    # Retrait du consentement : la reponse disparait.
    data = ok(client.patch(DRAFT, {"answers": {"consentement_autochtone": False}}, format="json"))
    assert services.read_sensitive(ElleFournitApplication.objects.get()) == {"handicap": True}


@pytest.fixture
def sensitive_file(actor, django_capture_on_commit_callbacks, sms):
    client, _ = actor()
    prepare(client, handicap=True, consentement_autochtone=True, autochtone=True, riveraine=True, riveraine_site="Site de Kamoto")
    app = ok(submit(client, django_capture_on_commit_callbacks))["application"]
    other, _ = actor()
    prepare(other, category="B", edition="KINSHASA", zone_rurale=True)
    ok(submit(other, django_capture_on_commit_callbacks))
    return app


def test_sensitive_data_hidden_from_the_selection_team(actor, sensitive_file):
    team, _ = actor("JURY_OFFICER", mfa_enabled=True)
    data = ok(team.get(COMMITTEE))
    assert data["canSeeSensitive"] is False
    assert "handicap" not in data["counts"]["inclusion"] and "autochtone" not in data["counts"]["inclusion"]
    assert data["counts"]["inclusion"]["riveraine"] == 1 and data["counts"]["inclusion"]["zoneRurale"] == 1
    detail = ok(team.get(f"{COMMITTEE}/{sensitive_file['id']}"))
    assert "handicap" not in detail["answers"] and "autochtone" not in detail["answers"]
    assert detail["answers"]["riveraine_site"] == "Site de Kamoto"
    assert error(team.get(f"{COMMITTEE}?profil=handicap"), 403)["code"] == "FORBIDDEN"
    assert len(ok(team.get(f"{COMMITTEE}?profil=riveraine"))["items"]) == 1


def test_sensitive_data_visible_to_authorized_roles_and_exported_only_in_aggregate(actor, sensitive_file):
    admin, _ = actor("ADMIN", mfa_enabled=True)
    data = ok(admin.get(COMMITTEE))
    assert data["canSeeSensitive"] is True
    assert data["counts"]["inclusion"]["handicap"] == 1 and data["counts"]["inclusion"]["autochtone"] == 1
    detail = ok(admin.get(f"{COMMITTEE}/{sensitive_file['id']}"))
    assert detail["answers"]["handicap"] is True and detail["answers"]["autochtone"] is True
    assert [i["reference"] for i in ok(admin.get(f"{COMMITTEE}?profil=autochtone"))["items"]] == [sensitive_file["reference"]]
    # Export par dossier : jamais de donnees sensibles, meme pour l'administration ; filtre sensible refuse.
    for client in (admin, actor("JURY_OFFICER", mfa_enabled=True)[0]):
        text = client.get(f"{COMMITTEE}.csv").content.decode("utf-8-sig")
        assert "handicap" not in text.lower() and "autochtone" not in text.lower()
    assert error(admin.get(f"{COMMITTEE}.csv?profil=handicap"), 400)["code"] == "VALIDATION_ERROR"
    # Synthese agregee : handicap et autochtone pour les roles autorises seulement.
    summary = admin.get(f"{COMMITTEE}-synthese.csv").content.decode("utf-8-sig")
    assert "Femme vivant avec un handicap;1" in summary and "Appartenance à un peuple autochtone;1" in summary
    assert sensitive_file["reference"] not in summary
    team, _ = actor("JURY_OFFICER", mfa_enabled=True)
    team_summary = team.get(f"{COMMITTEE}-synthese.csv").content.decode("utf-8-sig")
    assert "handicap" not in team_summary.lower() and "Zone rurale;1" in team_summary
    assert AuditLog.objects.filter(action="elle_fournit.committee_summary_export").count() == 2


# --- Doublons ----------------------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "field,first,second",
    [
        ("telephone", "+243 812 345 678", "0812345678"),
        ("email", "esther@exemple.cd", " Esther@Exemple.CD "),
        ("numero_impot", "A1901234X", "a19-01234 x"),
    ],
)
def test_duplicates_on_phone_email_and_tax_number(actor, django_capture_on_commit_callbacks, sms, field, first, second):
    one, _ = actor()
    prepare(one, **{field: first})
    ok(submit(one, django_capture_on_commit_callbacks))
    two, _ = actor("PARTICULIER")
    prepare(two, **{field: second})
    err = error(submit(two, django_capture_on_commit_callbacks), 409)
    assert err["code"] == "DOUBLON" and err["details"]["field"] == field
    assert ElleFournitApplication.objects.exclude(status="DRAFT").count() == 1


def test_duplicate_rccm_is_still_refused(actor, django_capture_on_commit_callbacks, sms):
    one, _ = actor()
    prepare(one, rccm="CD/KZI/RCCM/19-B-00123")
    ok(submit(one, django_capture_on_commit_callbacks))
    two, _ = actor()
    prepare(two, rccm="cd/kzi/rccm/19-b-00123 ")
    assert error(submit(two, django_capture_on_commit_callbacks), 409)["details"]["field"] == "rccm"


def test_drafts_never_block_a_duplicate(actor, django_capture_on_commit_callbacks, sms):
    draft, _ = actor()
    prepare(draft, category="B", telephone="+243 999 000 111")
    other, _ = actor()
    prepare(other, category="B", telephone="+243 999 000 111")
    ok(submit(other, django_capture_on_commit_callbacks))


def test_one_application_per_candidate(actor):
    client, user = actor()
    ok(client.patch(DRAFT, {"category": "A"}, format="json"))
    ok(client.patch(DRAFT, {"category": "B"}, format="json"))
    assert ElleFournitApplication.objects.filter(user=user).count() == 1


# --- Modification apres soumission ------------------------------------------------------------------------------------


def test_submitted_file_can_be_modified_until_closing_and_each_change_is_logged(actor, django_capture_on_commit_callbacks, sms):
    client, _ = actor()
    prepare(client, category="B")
    ok(submit(client, django_capture_on_commit_callbacks))
    change = {"edition": "LES_DEUX", "answers": {"amenagement": "Accès en fauteuil roulant", "handicap": True}}
    data = ok(client.patch(DRAFT, change, format="json"))
    app = data["application"]
    assert app["status"] == "SUBMITTED" and app["edition"] == "LES_DEUX" and app["reference"] == "EF27-000001"
    log = AuditLog.objects.get(action="elle_fournit.update")
    assert set(log.after_json["fields"]) == {"amenagement", "edition", "handicap"}
    assert "fauteuil" not in str(log.after_json)  # le journal garde les champs modifies, pas les valeurs
    # Un enregistrement sans changement n'est pas journalise.
    ok(client.patch(DRAFT, {"answers": {"amenagement": "Accès en fauteuil roulant"}}, format="json"))
    assert AuditLog.objects.filter(action="elle_fournit.update").count() == 1
    # Ajout et retrait d'une piece : journalises.
    piece = ok(upload(client, "PRODUITS"))["application"]["pieces"][-1]
    ok(client.delete(f"{PIECES}/{piece['id']}"))
    assert AuditLog.objects.filter(action="elle_fournit.piece_detach").count() == 1
    # Aucun accuse de reception supplementaire.
    assert len(mail.outbox) == 1


def test_a_modification_cannot_leave_the_submitted_file_incomplete(actor, django_capture_on_commit_callbacks, sms):
    client, _ = actor()
    prepare(client)
    app = ok(submit(client, django_capture_on_commit_callbacks))["application"]
    err = error(client.patch(DRAFT, {"answers": {"part_capital_femmes": 30}}, format="json"), 400)
    assert err["code"] == "CANDIDATURE_A_COMPLETER" and err["message"].startswith("Modification refusée")
    assert ElleFournitApplication.objects.get().answers["part_capital_femmes"] == 100
    identity = next(p for p in app["pieces"] if p["slot"] == "IDENTITE")
    assert error(client.delete(f"{PIECES}/{identity['id']}"), 400)["message"].startswith("Retrait refusé")
    # Deposer d'abord le remplacement, puis retirer l'ancien.
    ok(upload(client, "IDENTITE"))
    ok(client.delete(f"{PIECES}/{identity['id']}"))


def test_a_modification_cannot_create_a_duplicate(actor, django_capture_on_commit_callbacks, sms):
    one, _ = actor()
    prepare(one, category="B", email="premiere@exemple.cd")
    ok(submit(one, django_capture_on_commit_callbacks))
    two, _ = actor()
    prepare(two, category="B")
    ok(submit(two, django_capture_on_commit_callbacks))
    err = error(two.patch(DRAFT, {"answers": {"email": "PREMIERE@exemple.cd"}}, format="json"), 409)
    assert err["code"] == "DOUBLON"


def test_no_modification_once_the_team_has_decided(actor, django_capture_on_commit_callbacks, sms):
    client, _ = actor()
    prepare(client, category="B")
    app = ok(submit(client, django_capture_on_commit_callbacks))["application"]
    team, _ = actor("JURY_OFFICER", mfa_enabled=True)
    ok(team.post(f"{COMMITTEE}/{app['id']}/statut", {"status": "INCOMPLETE", "reason": "Pièce d’identité illisible"}, format="json"))
    ok(client.patch(DRAFT, {"answers": {"amenagement": "Rampe"}}, format="json"))  # Incomplete : la candidate complete
    ok(team.post(f"{COMMITTEE}/{app['id']}/statut", {"status": "EXCLUDED", "reason": "Fraude avérée"}, format="json"))
    err = error(client.patch(DRAFT, {"answers": {"amenagement": "x"}}, format="json"), 409)
    assert err["code"] == "CANDIDATURE_NON_MODIFIABLE" and "Exclue" in err["message"]


# --- Back-office : statuts, filtres, compteurs, export --------------------------------------------------------------------


def test_candidate_routes_require_a_session():
    anonymous = APIClient()
    assert anonymous.get(BASE).status_code == 401
    assert anonymous.patch(DRAFT, {}, format="json").status_code == 401
    assert anonymous.post(SUBMIT, {}, format="json").status_code == 401


def test_unknown_campaign(actor):
    client, _ = actor()
    assert error(client.get("/api/v1/elle-fournit/2030"), 404)["code"] == "NOT_FOUND"


@pytest.mark.parametrize("role", ["SME", "COMPANY", "PME_OFFICER", "PARTNER", "PRINCIPAL", "FOLLOWUP_OFFICER", "REGULATOR"])
def test_committee_routes_refused_to_other_roles(actor, role):
    client, _ = actor(role, mfa_enabled=True)
    assert client.get(COMMITTEE).status_code == 403
    assert client.get(f"{COMMITTEE}.csv").status_code == 403
    assert client.get(f"{COMMITTEE}-synthese.csv").status_code == 403


def test_jury_officer_needs_mfa(actor):
    client, _ = actor("JURY_OFFICER")
    assert error(client.get(COMMITTEE), 403)["code"] == "MFA_REQUIRED"


@pytest.fixture
def two_submitted(actor, django_capture_on_commit_callbacks, sms):
    a_client, _ = actor()
    prepare(a_client, category="A", edition="KOLWEZI", telephone="+243 812 345 678")
    a = ok(submit(a_client, django_capture_on_commit_callbacks))["application"]
    b_client, _ = actor("PARTICULIER")
    prepare(b_client, category="B", edition="LES_DEUX", province_residence="Kinshasa", secteur="SANTE", cooperative_miniere=True)
    b = ok(submit(b_client, django_capture_on_commit_callbacks))["application"]
    draft_client, _ = actor()
    ok(draft_client.patch(DRAFT, {"category": "A", "edition": "KINSHASA"}, format="json"))
    return a, b


@pytest.mark.parametrize("role", ["JURY_OFFICER", "ADMIN"])
def test_committee_list_filters_counters_detail_pieces_and_export(actor, two_submitted, role):
    client, _ = actor(role, mfa_enabled=True)
    data = ok(client.get(COMMITTEE))
    assert [i["reference"] for i in data["items"]] == ["EF27-000001", "EF27-000002"]  # jamais les brouillons
    counts = data["counts"]
    assert counts["submitted"] == 2 and counts["drafts"] == 1
    assert counts["byStatus"]["SUBMITTED"] == 2 and counts["byStatus"]["EXCLUDED"] == 0
    # Compteur simple par categorie et par site (« les deux » compte pour chaque site).
    assert counts["byCategorySite"] == [
        {"category": "A", "kolwezi": 1, "kinshasa": 0, "lesDeux": 0, "total": 1},
        {"category": "B", "kolwezi": 1, "kinshasa": 1, "lesDeux": 1, "total": 1},
    ]
    assert [i["category"] for i in ok(client.get(f"{COMMITTEE}?categorie=B"))["items"]] == ["B"]
    assert len(ok(client.get(f"{COMMITTEE}?edition=KOLWEZI"))["items"]) == 2
    assert [i["edition"] for i in ok(client.get(f"{COMMITTEE}?edition=KINSHASA"))["items"]] == ["LES_DEUX"]
    assert [i["province"] for i in ok(client.get(f"{COMMITTEE}?province=Kinshasa"))["items"]] == ["Kinshasa"]
    assert [i["sector"] for i in ok(client.get(f"{COMMITTEE}?secteur=SANTE"))["items"]] == ["SANTE"]
    assert [i["category"] for i in ok(client.get(f"{COMMITTEE}?profil=cooperative_miniere"))["items"]] == ["B"]
    assert ok(client.get(f"{COMMITTEE}?statut=SUBMITTED"))["items"] and not ok(client.get(f"{COMMITTEE}?statut=SELECTED"))["items"]
    for bad in ("categorie=C", "statut=DRAFT", "secteur=PETROLE", "province=Atlantide", "profil=inconnu"):
        assert error(client.get(f"{COMMITTEE}?{bad}"), 400)["code"] == "VALIDATION_ERROR", bad

    item = data["items"][0]
    detail = ok(client.get(f"{COMMITTEE}/{item['id']}"))
    assert detail["answers"]["rccm"].startswith("CD/KZI/RCCM/")
    assert detail["history"][0]["toStatus"] == "SUBMITTED"
    identity = next(p for p in detail["pieces"] if p["slot"] == "IDENTITE")
    assert identity["sensitive"] is True
    response = client.get(f"{COMMITTEE}/{item['id']}/pieces/{identity['id']}")
    assert response.status_code == 200 and response.content.startswith(b"%PDF")
    assert response["Cache-Control"] == "no-store"
    assert AuditLog.objects.filter(action="elle_fournit.piece_read").exists()

    export = client.get(f"{COMMITTEE}.csv?categorie=A&statut=SUBMITTED&edition=KOLWEZI")
    assert export.status_code == 200 and export["Content-Type"].startswith("text/csv")
    lines = export.content.decode("utf-8-sig").strip().split("\r\n")
    assert len(lines) == 2 and lines[1].startswith("EF27-000001;Soumise;")
    assert "'+243 812 345 678" in lines[1]  # injection de formule neutralisee
    log = AuditLog.objects.filter(action="elle_fournit.committee_export").latest("created_at")
    assert log.after_json["filters"] == {"statut": "SUBMITTED", "categorie": "A", "edition": "KOLWEZI"}


def test_team_changes_status_with_a_reason_and_history(actor, two_submitted):
    a, _ = two_submitted
    team, officer = actor("JURY_OFFICER", mfa_enabled=True)
    url = f"{COMMITTEE}/{a['id']}/statut"
    assert error(team.post(url, {"status": "ELIGIBLE", "reason": ""}, format="json"), 400)["code"] == "VALIDATION_ERROR"
    assert error(team.post(url, {"status": "DRAFT", "reason": "Retour"}, format="json"), 400)["code"] == "VALIDATION_ERROR"
    for status in ("INCOMPLETE", "ELIGIBLE", "DIAGNOSED", "SELECTED", "WAITLIST", "NOT_RETAINED", "EXCLUDED"):
        detail = ok(team.post(url, {"status": status, "reason": f"Décision {status}"}, format="json"))
        assert detail["status"] == status and detail["statusReason"] == f"Décision {status}"
    assert error(team.post(url, {"status": "EXCLUDED", "reason": "Encore"}, format="json"), 409)["code"] == "CONFLICT"
    assert [h["toStatus"] for h in detail["history"]] == [
        "SUBMITTED",
        "INCOMPLETE",
        "ELIGIBLE",
        "DIAGNOSED",
        "SELECTED",
        "WAITLIST",
        "NOT_RETAINED",
        "EXCLUDED",
    ]
    assert detail["history"][-1]["changedBy"] == officer.full_name
    assert AuditLog.objects.filter(action="elle_fournit.status_change").count() == 7
    assert ElleFournitApplication.objects.get(id=a["id"]).status_reason == "Décision EXCLUDED"
    assert [i["statusLabel"] for i in ok(team.get(f"{COMMITTEE}?statut=EXCLUDED"))["items"]] == ["Exclue"]
    candidate, _ = actor()
    assert candidate.post(url, {"status": "SELECTED", "reason": "Moi"}, format="json").status_code == 403


def test_committee_cannot_open_a_draft(actor, two_submitted):
    client, _ = actor("JURY_OFFICER", mfa_enabled=True)
    draft = ElleFournitApplication.objects.get(status="DRAFT")
    assert client.get(f"{COMMITTEE}/{draft.id}").status_code == 404
    assert client.post(f"{COMMITTEE}/{draft.id}/statut", {"status": "ELIGIBLE", "reason": "Test"}, format="json").status_code == 404


def test_candidate_cannot_read_the_committee_view_of_her_own_application(actor, django_capture_on_commit_callbacks, sms):
    client, _ = actor()
    prepare(client)
    app = ok(submit(client, django_capture_on_commit_callbacks))["application"]
    assert client.get(f"{COMMITTEE}/{app['id']}").status_code == 403


def test_empty_values_sent_by_the_form_clear_answers(actor):
    client, _ = actor()
    ok(client.patch(DRAFT, {"answers": {"date_naissance": "1990-01-01", "employes_total": 3}}, format="json"))
    data = ok(client.patch(DRAFT, {"answers": {"date_naissance": "", "employes_total": None, "normes": {"iso_9001": None}}}, format="json"))
    assert "date_naissance" not in data["application"]["answers"]
    assert "employes_total" not in data["application"]["answers"]


# --- Calculateur TCO Elle Fournit (donneurs d'ordre) -----------------------------------------------------------------------


def test_tco_calculator_only_in_the_principal_dashboard(make_user, monkeypatch, django_capture_on_commit_callbacks):
    from pathlib import Path

    from documents import library_files

    code = "calculateur-tco-elle-fournit"
    spec = library_files.BY_CODE[code]
    repo = Path(__file__).resolve().parents[3]
    assert spec.path.read_bytes() == (repo / "docs" / "contenus" / spec.origin / spec.source).read_bytes()
    assert not [p for p in (repo / "public").rglob("*") if "tco_elle_fournit" in p.name.lower()]

    admin = make_user("ADMIN")
    monkeypatch.setattr(library_files, "LIBRARY_FILES", (spec,))
    with django_capture_on_commit_callbacks(execute=True):
        assert library_files.load(admin.id) == {code: "created"}

    def client_for(role):
        user = make_user(role)
        c = APIClient()
        c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=[role]))
        return c

    principal = client_for("PRINCIPAL")
    items = ok(principal.get("/api/v1/donneur-ordre/elle-fournit/documents"))
    assert [i["code"] for i in items] == [code] and items[0]["available"] is True
    response = principal.get(items[0]["href"])
    assert response.status_code == 200 and response.content == spec.path.read_bytes()
    for role in ("SME", "PARTNER", "COMPANY", "JURY_OFFICER"):
        other = client_for(role)
        assert other.get("/api/v1/donneur-ordre/elle-fournit/documents").status_code == 403, role
        assert other.get(items[0]["href"]).status_code in (403, 404), role
