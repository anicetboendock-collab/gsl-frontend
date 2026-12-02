"""
Note GCL-SITE-2026-11-CAR : formulaire de candidature de la page « Carrières et engagement » (/carrieres).

Consentement obligatoire, pièces obligatoires et formats (PDF, lettre d'une page), offre en cours, protections des
formulaires publics, accès réservé à l'équipe de recrutement, journalisation, export CSV, purge à douze mois.
"""

import io
from datetime import timedelta

import pytest
from django.core import mail
from django.utils import timezone
from reportlab.pdfgen import canvas

from appels_offres.models import Publication
from carrieres import services, tasks
from carrieres.models import Candidature
from carrieres.tests.conftest import make_pdf
from core.models import AuditLog
from documents.models import Document

pytestmark = [pytest.mark.django_db, pytest.mark.urls("carrieres.tests.urls")]
API = "/api/v1"
URL = f"{API}/carrieres/candidatures"
ADMIN = f"{API}/admin/carrieres/candidatures"


def pdf_pages(count: int) -> bytes:
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer)
    for page in range(count):
        pdf.drawString(72, 750, f"Lettre de motivation, page {page + 1}")
        pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def _file(content: bytes, name: str) -> io.BytesIO:
    handle = io.BytesIO(content)
    handle.name = name
    return handle


def payload(**extra):
    return {
        "voie": "EMPLOI_SPONTANEE",
        "nom": "Kabila",
        "postNom": "Mwamba",
        "prenom": "Grâce",
        "telephone": "+243 81 234 5678",
        "whatsapp": "+243 81 234 5678",
        "email": "Grace.Mwamba@Example.cd",
        "ville": "Lubumbashi",
        "province": "Haut-Katanga",
        "zone": "ESPACE_KATANGA",
        "domaine": "METALLURGIE",
        "disponibilite": "PLEIN_TEMPS",
        "consent": "true",
        **extra,
    }


@pytest.fixture
def raw_post(client, django_capture_on_commit_callbacks):
    def _post(data, cv=True, lettre=True, resume=False):
        body = dict(data)
        if cv is True:
            cv = _file(make_pdf("CV de test"), "cv.pdf")
        if lettre is True:
            lettre = _file(pdf_pages(1), "lettre.pdf")
        if resume is True:
            resume = _file(make_pdf("Résumé du sujet"), "resume.pdf")
        for key, value in (("cv", cv), ("lettre", lettre), ("resume", resume)):
            if value:
                body[key] = value
        with django_capture_on_commit_callbacks(execute=True):
            return client.post(URL, body, format="multipart")

    return _post


@pytest.fixture
def post(raw_post):
    """Envoi sans la limite de débit (vérifiée à part) : compteurs remis à zéro avant chaque envoi."""
    from core.ratelimit import get_redis

    def _post(*args, **kwargs):
        get_redis().flushdb()
        return raw_post(*args, **kwargs)

    return _post


@pytest.fixture
def offre(db):
    return Publication.objects.create(
        reference="GCL-EMP-2026-001",
        objet="Analyste du diagnostic des MPME (Indice de Valeur Partagée)",
        rubrique="CARRIERES",
        type_publication="EMPLOI",
        entite="IGCL_ASBL",
        service="Diagnostic et conformité",
        zone="ESPACE_KATANGA",
        date_publication=timezone.localdate(),
        date_limite_depot=timezone.now() + timedelta(days=20),
        est_publie=True,
        publie_le=timezone.now(),
    )


def test_spontaneous_application_is_stored_acknowledged_and_routed(post, make_user):
    admin = make_user("ADMIN")
    response = post(payload(), resume=True)
    assert response.status_code == 201, response.content
    reference = response.json()["data"]["reference"]
    assert reference.startswith("CAR-")
    c = Candidature.objects.select_related("cv", "lettre", "resume_recherche").get(reference=reference)
    assert c.email == "grace.mwamba@example.cd" and c.statut == "RECUE" and c.offre_id is None
    assert c.cv.mime_type == "application/pdf" and c.cv.confidentiality == "CONFIDENTIAL" and c.resume_recherche is not None
    assert c.consentement_le is not None and c.conservation_jusqu_au.year == c.created_at.year + 1
    # Accusé de réception au candidat ; courriel à la boîte de recrutement, sans données personnelles.
    by_recipient = {m.to[0]: m for m in mail.outbox}
    assert set(by_recipient) == {"grace.mwamba@example.cd", "carriere@generationcontenulocal.cd"}
    assert reference in by_recipient["grace.mwamba@example.cd"].body
    assert "Aucun frais, jamais" in by_recipient["grace.mwamba@example.cd"].body
    team = by_recipient["carriere@generationcontenulocal.cd"]
    assert reference in team.subject and "Mwamba" not in team.body and "example.cd" not in team.body
    from notifications.models import Notification

    assert set(Notification.objects.filter(title__startswith="Nouvelle candidature").values_list("user_id", flat=True)) == {admin.id}


def test_consent_is_mandatory(post, make_user):
    make_user("ADMIN")
    for consent in (None, "false", ""):
        data = payload()
        if consent is None:
            data.pop("consent")
        else:
            data["consent"] = consent
        assert post(data).status_code == 400, consent
    assert Candidature.objects.count() == 0 and Document.objects.count() == 0


def test_cv_and_letter_are_mandatory_and_must_be_pdf(post, make_user):
    make_user("ADMIN")
    assert post(payload(), cv=None).status_code == 400
    assert post(payload(), lettre=None).status_code == 400
    # Faux PDF (contenu non PDF sous une extension .pdf), image : refusés sur le type réel.
    assert post(payload(), cv=_file(b"MZ executable deguise", "cv.pdf")).status_code == 400
    from PIL import Image

    png = io.BytesIO()
    Image.new("RGB", (4, 4)).save(png, format="PNG")
    assert post(payload(), lettre=_file(png.getvalue(), "lettre.pdf")).status_code == 400
    assert post(payload(), resume=_file(b"texte brut", "resume.pdf")).status_code == 400
    assert Candidature.objects.count() == 0 and Document.objects.count() == 0


def test_letter_has_at_most_one_page(post, make_user):
    make_user("ADMIN")
    response = post(payload(), lettre=_file(pdf_pages(2), "lettre.pdf"))
    assert response.status_code == 400
    assert Candidature.objects.count() == 0


def test_pieces_are_limited_to_10_mb(post, make_user, monkeypatch):
    make_user("ADMIN")
    monkeypatch.setattr(services, "PIECE_MAX_BYTES", 1000)
    assert post(payload(), cv=_file(make_pdf("x" * 50) + b" " * 2000, "cv.pdf")).status_code == 413
    assert Candidature.objects.count() == 0


def test_validation_rejects_unknown_choices_html_and_unknown_keys(post, make_user):
    make_user("ADMIN")
    for bad in (
        payload(zone="KINSHASA"),
        payload(domaine="ASTROLOGIE"),
        payload(disponibilite="WEEKEND"),
        payload(province="Atlantide"),
        payload(nom="<b>Kabila</b>"),
        payload(salaire="1000"),
        {k: v for k, v in payload().items() if k != "email"},
    ):
        assert post(bad).status_code == 400, bad
    assert Candidature.objects.count() == 0


def test_honeypot_simulates_success_without_storing(post):
    response = post(payload(website="https://spam.example"))
    assert response.status_code == 201
    assert Candidature.objects.count() == 0 and Document.objects.count() == 0 and mail.outbox == []


def test_public_route_is_rate_limited(raw_post, make_user):
    make_user("ADMIN")
    codes = [raw_post(payload(email=f"c{i}@example.cd")).status_code for i in range(6)]
    assert codes[:5] == [201] * 5 and codes[5] == 429


def test_offer_is_required_for_published_job_and_must_be_open(post, make_user, offre):
    make_user("ADMIN")
    assert post(payload(voie="EMPLOI_OFFRE")).status_code == 400
    response = post(payload(voie="EMPLOI_OFFRE", offre=str(offre.id)))
    assert response.status_code == 201, response.content
    c = Candidature.objects.get(reference=response.json()["data"]["reference"])
    assert c.offre_id == offre.id and c.offre_reference == "GCL-EMP-2026-001"
    # Voie dont le type ne correspond pas à l'offre (offre d'emploi pour un stage) : refusée.
    assert post(payload(voie="STAGE", offre=str(offre.id))).status_code == 400
    # Offre clôturée ou retirée : refusée.
    Publication.objects.filter(id=offre.id).update(date_limite_depot=timezone.now() - timedelta(minutes=1))
    assert post(payload(voie="EMPLOI_OFFRE", offre=str(offre.id))).status_code == 400
    Publication.objects.filter(id=offre.id).update(date_limite_depot=None, est_publie=False)
    assert post(payload(voie="EMPLOI_OFFRE", offre=str(offre.id))).status_code == 400


def test_public_offer_list_exposes_entity_service_and_zone(client, offre):
    rows = client.get(f"{API}/appels-d-offres?rubrique=CARRIERES&statut=EN_COURS").json()["data"]
    assert rows[0]["entiteLabel"] == "IGCL-ASBL" and rows[0]["service"] == "Diagnostic et conformité"
    assert rows[0]["zoneLabel"] == "Espace Katanga"


def test_recruitment_space_is_reserved(post, make_user, as_role, client):
    make_user("ADMIN")
    response = post(payload())
    c = Candidature.objects.get(reference=response.json()["data"]["reference"])
    client.cookies.clear()
    anonymous = [client.get(ADMIN), client.get(f"{ADMIN}/{c.id}"), client.get(f"{ADMIN}/{c.id}/pieces/cv"), client.get(f"{ADMIN}.csv")]
    assert {r.status_code for r in anonymous} == {401}
    for role in ("STUDENT", "COMPANY", "JURY_OFFICER", "COORDINATOR", "PARTNER"):
        other, _ = as_role(role)
        for res in (
            other.get(ADMIN),
            other.get(f"{ADMIN}/{c.id}"),
            other.get(f"{ADMIN}/{c.id}/pieces/cv"),
            other.get(f"{ADMIN}.csv"),
            other.patch(f"{ADMIN}/{c.id}", {"statut": "RETENUE"}, format="json"),
        ):
            assert res.status_code == 403, (role, res.status_code)
        other.cookies.clear()
    assert Candidature.objects.get(id=c.id).statut == "RECUE"


def test_recruitment_team_lists_filters_reads_downloads_and_exports_with_audit(post, make_user, as_role, offre):
    make_user("ADMIN")
    first = post(payload(voie="EMPLOI_OFFRE", offre=str(offre.id))).json()["data"]["reference"]
    post(payload(voie="STAGE", nom="Ilunga", email="ilunga@example.cd", domaine="INFORMATIQUE"))
    admin, user = as_role("ADMIN")
    data = admin.get(ADMIN).json()["data"]
    assert data["total"] == 2 and "email" not in data["items"][0]
    assert {o["reference"] for o in data["offres"]} == {"GCL-EMP-2026-001"}
    assert [i["reference"] for i in admin.get(f"{ADMIN}?offre={offre.id}").json()["data"]["items"]] == [first]
    assert [i["voie"] for i in admin.get(f"{ADMIN}?voie=STAGE").json()["data"]["items"]] == ["STAGE"]
    c = Candidature.objects.get(reference=first)
    detail = admin.get(f"{ADMIN}/{c.id}").json()["data"]
    assert detail["email"] == "grace.mwamba@example.cd" and detail["fichiers"]["cv"]["disponible"] is True
    assert detail["fichiers"]["resume"] is None
    res = admin.get(f"{ADMIN}/{c.id}/pieces/lettre")
    assert res.status_code == 200 and res.content.startswith(b"%PDF") and res["Cache-Control"] == "no-store"
    assert admin.get(f"{ADMIN}/{c.id}/pieces/resume").status_code == 404
    patched = admin.patch(f"{ADMIN}/{c.id}", {"statut": "EN_EXAMEN", "notesInternes": "Étude de cas envoyée."}, format="json")
    assert patched.status_code == 200 and patched.json()["data"]["statut"] == "EN_EXAMEN"
    csv = admin.get(f"{ADMIN}.csv?voie=EMPLOI_OFFRE")
    assert csv.status_code == 200 and csv["Content-Type"].startswith("text/csv")
    text = csv.content.decode("utf-8-sig")
    assert first in text and "Ilunga" not in text and "'+243 81 234 5678" in text
    actions = set(AuditLog.objects.filter(user_id=user.id).values_list("action", flat=True))
    assert {
        "carriere.candidature.view",
        "carriere.candidature.piece",
        "carriere.candidature.update",
        "carriere.candidature.export",
    } <= actions


def test_purge_after_twelve_months_deletes_pieces_and_anonymizes(post, make_user, as_role):
    make_user("ADMIN")
    old = Candidature.objects.get(reference=post(payload(), resume=True).json()["data"]["reference"])
    kept = Candidature.objects.get(reference=post(payload(nom="Tshala", email="tshala@example.cd")).json()["data"]["reference"])
    renewed = Candidature.objects.get(reference=post(payload(nom="Mbuyi", email="mbuyi@example.cd")).json()["data"]["reference"])
    document_ids = [old.cv_id, old.lettre_id, old.resume_recherche_id]
    # Dépôt il y a douze mois et un jour ; le troisième candidat a donné un nouvel accord.
    past = timezone.now() - timedelta(days=367)
    Candidature.objects.filter(id__in=[old.id, renewed.id]).update(created_at=past, conservation_jusqu_au=services.plus_douze_mois(past))
    admin, _ = as_role("ADMIN")
    assert admin.patch(f"{ADMIN}/{renewed.id}", {"renouvelerAccord": True}, format="json").status_code == 200

    assert tasks.retention_purge() == 1
    old.refresh_from_db()
    assert old.anonymise_le is not None
    assert (old.nom, old.prenom, old.email, old.telephone, old.whatsapp, old.ville) == ("", "", "", "", "", "")
    assert old.cv_id is None and old.lettre_id is None and old.resume_recherche_id is None
    assert not Document.objects.filter(id__in=document_ids).exists()
    # Restent pour les statistiques : voie, zone, domaine, statut, dates.
    assert old.voie == "EMPLOI_SPONTANEE" and old.zone == "ESPACE_KATANGA" and old.domaine == "METALLURGIE"
    for other in (kept, renewed):
        other.refresh_from_db()
        assert other.anonymise_le is None and other.cv_id is not None
    # Idempotente ; une candidature anonymisée n'est plus modifiable.
    assert tasks.retention_purge() == 0
    assert admin.patch(f"{ADMIN}/{old.id}", {"statut": "RETENUE"}, format="json").status_code == 409
    assert admin.get(f"{ADMIN}/{old.id}/pieces/cv").status_code == 404


def test_purge_is_scheduled_daily():
    from config.celery import app

    entry = app.conf.beat_schedule["carrieres-conservation"]
    assert entry["task"] == "carrieres.tasks.retention_purge" and entry["schedule"] == 24 * 3600.0
