import pytest

from applications.models import Application, ApplicationDocument
from applications.testing import grant_endorsements
from applications.tests.conftest import FORM
from core.enums import GuichetStatus, ScanStatus
from core.models import AuditLog
from notifications.models import Notification

pytestmark = pytest.mark.django_db

APPLICATION_KEYS = {
    "id", "userId", "guichetId", "motivation", "formData", "status", "score", "decisionComment",
    "decidedById", "submittedAt", "decidedAt", "createdAt", "updatedAt", "problemId", "applicantProfile",
}


def _error(response):
    return response.json()["error"]


def _create(client, guichet, **body):
    return client.post("/api/v1/candidatures", {"guichetId": str(guichet.id), **body}, format="json")


def test_full_lifecycle_draft_update_submit_with_real_pdf_cv(as_role, make_guichet, upload, django_capture_on_commit_callbacks):
    client, student = as_role("STUDENT")
    guichet = make_guichet()

    created = _create(client, guichet, motivation="  Ma motivation  ", formData={"university": "UNIKIN", "cle_libre": 1})
    assert created.status_code == 201
    draft = created.json()["data"]
    assert set(draft) == APPLICATION_KEYS
    assert draft["status"] == "DRAFT" and draft["motivation"] == "Ma motivation"
    # Les cles du formulaire ne sont jamais reecrites (pas de camelCase sur form_data).
    assert draft["formData"] == {"university": "UNIKIN", "cle_libre": 1}

    cv = upload(client).json()["data"]
    assert cv["scanStatus"] == "PENDING"  # verdict rendu par la tache, apres la reponse

    patched = client.patch(f"/api/v1/candidatures/{draft['id']}", {"formData": {**FORM, "cv": cv["id"]}}, format="json")
    assert patched.status_code == 200
    form_data = patched.json()["data"]["formData"]
    assert form_data["cle_libre"] == 1 and form_data["cv"] == cv["id"]  # fusion superficielle
    assert patched.json()["data"]["motivation"] == "Ma motivation"

    grant_endorsements(draft["id"])
    with django_capture_on_commit_callbacks(execute=True):
        submitted = client.post(f"/api/v1/candidatures/{draft['id']}/submit", {"documentIds": [cv["id"]]}, format="json")
    assert submitted.status_code == 200, submitted.content
    data = submitted.json()["data"]
    assert data["status"] == "SUBMITTED" and data["submittedAt"]
    # Donnees nettoyees : seules les cles du schema subsistent.
    assert data["formData"] == {**FORM, "cv": cv["id"]}
    assert ApplicationDocument.objects.filter(application_id=draft["id"], document_id=cv["id"]).exists()
    assert AuditLog.objects.filter(action="application.submit", resource_id=draft["id"]).exists()
    notif = Notification.objects.get(user=student, type="APPLICATION_SUBMITTED")
    assert notif.channel == "IN_APP" and guichet.name in notif.body

    detail = client.get(f"/api/v1/candidatures/{draft['id']}").json()["data"]
    assert set(detail) == APPLICATION_KEYS | {
        "guichet", "documents", "user", "problem", "formSchema", "endorsements", "endorsementRequirements",
    }
    assert detail["applicantProfile"] == "STUDENT" and detail["endorsementRequirements"]["ready"] is True
    assert "institution" not in {f["name"] for f in detail["formSchema"]}
    assert detail["problem"] is None and detail["problemId"] is None
    assert detail["guichet"]["applicationFormSchema"] is None and "isSensitive" in detail["guichet"]
    assert detail["user"] == {"id": str(student.id), "fullName": student.full_name, "email": student.email}
    link = detail["documents"][0]
    assert set(link) == {"id", "applicationId", "documentId", "document"}
    assert link["document"]["originalName"] == "cv.pdf" and link["document"]["scanStatus"] == "NOT_SCANNED"

    listing = client.get("/api/v1/candidatures").json()["data"]
    assert len(listing) == 1 and set(listing[0]["guichet"]) == {"id", "name", "code", "slug"}

    again = client.post(f"/api/v1/candidatures/{draft['id']}/submit", format="json")
    assert again.status_code == 409 and _error(again)["message"] == "Cette candidature a deja ete soumise."
    edit = client.patch(f"/api/v1/candidatures/{draft['id']}", {"motivation": "x"}, format="json")
    assert edit.status_code == 409 and _error(edit)["message"] == "Seul un brouillon peut etre modifie."


def test_submit_rejected_when_required_field_missing(as_role, make_guichet):
    client, _ = as_role("STUDENT")
    draft = _create(client, make_guichet(), formData={"university": "UNIKIN"}).json()["data"]

    response = client.post(f"/api/v1/candidatures/{draft['id']}/submit")  # corps absent : documentIds = []
    assert response.status_code == 400
    assert _error(response) == {"code": "VALIDATION_ERROR", "message": "Le formulaire contient des erreurs."}
    assert Application.objects.get(id=draft["id"]).status == "DRAFT"


def test_submit_uses_guichet_specific_form_schema(as_role, make_guichet):
    client, _ = as_role("STUDENT")
    schema = [
        {"name": "budget", "label": "Budget", "type": "number", "required": True},
        {"name": "pitch", "label": "Pitch", "type": "text", "required": False, "maxLength": 5},
    ]
    guichet = make_guichet(application_form_schema=schema)
    draft = _create(client, guichet, formData={"budget": "1500", "pitch": " ok "}).json()["data"]
    grant_endorsements(draft["id"])

    response = client.post(f"/api/v1/candidatures/{draft['id']}/submit", {}, format="json")
    assert response.status_code == 200
    assert response.json()["data"]["formData"] == {"budget": 1500, "pitch": "ok"}


def test_other_student_cannot_read_edit_or_submit(as_role, make_guichet):
    owner_client, _ = as_role("STUDENT")
    intruder, _ = as_role("STUDENT")
    draft = _create(owner_client, make_guichet(), formData=FORM).json()["data"]
    url = f"/api/v1/candidatures/{draft['id']}"

    for response in (
        intruder.get(url),
        intruder.patch(url, {"motivation": "pirate"}, format="json"),
        intruder.post(f"{url}/submit", {}, format="json"),
    ):
        assert response.status_code == 403
        assert _error(response) == {"code": "FORBIDDEN", "message": "Acces refuse."}
    # F1 : l'evaluation est refusee des la declaration de la route (aucune permission application:review-*).
    review = intruder.post(f"{url}/review", {"decision": "VALIDATED"}, format="json")
    assert review.status_code == 403
    assert _error(review)["code"] == "FORBIDDEN"
    assert intruder.get("/api/v1/candidatures").json()["data"] == []
    assert Application.objects.get(id=draft["id"]).motivation is None


def test_unknown_or_malformed_id_is_not_found(as_role):
    client, _ = as_role("STUDENT")
    for app_id in ("00000000-0000-0000-0000-000000000000", "abc"):
        response = client.get(f"/api/v1/candidatures/{app_id}")
        assert response.status_code == 404
        assert _error(response) == {"code": "NOT_FOUND", "message": "Candidature introuvable."}


def test_unauthenticated_is_rejected(client):
    response = client.get("/api/v1/candidatures")
    assert response.status_code == 401 and _error(response)["code"] == "UNAUTHORIZED"


def test_create_requires_permission_and_valid_input(as_role, make_guichet):
    guichet = make_guichet()
    admin, _ = as_role("ADMIN")
    response = _create(admin, guichet)
    assert response.status_code == 403
    assert _error(response)["message"] == "Permission manquante : application:create"

    student, _ = as_role("STUDENT")
    for body in ({"guichetId": "nope"}, {"guichetId": str(guichet.id), "motivation": 5}, {"guichetId": str(guichet.id), "formData": []}):
        response = student.post("/api/v1/candidatures", body, format="json")
        assert response.status_code == 400 and _error(response)["message"] == "Donnees invalides."


def test_sensitive_inactive_or_unknown_guichet_rejected(as_role, make_guichet):
    client, _ = as_role("STUDENT")
    dsec = make_guichet("GCL-DSEC", is_sensitive=True)
    inactive = make_guichet("GCL-OLD", status=GuichetStatus.ARCHIVED)
    for guichet_id in (dsec.id, inactive.id, "00000000-0000-4000-8000-000000000000"):
        response = client.post("/api/v1/candidatures", {"guichetId": str(guichet_id)}, format="json")
        assert response.status_code == 404
        assert _error(response)["message"] == "Guichet introuvable ou non ouvert aux candidatures."
    assert not Application.objects.exists()


def _submitted_application(client, guichet, make_document, student):
    cv = make_document(student)
    draft = _create(client, guichet, formData={**FORM, "cv": str(cv.id)}).json()["data"]
    grant_endorsements(draft["id"])
    response = client.post(f"/api/v1/candidatures/{draft['id']}/submit", {"documentIds": [str(cv.id)]}, format="json")
    assert response.status_code == 200, response.content
    return draft["id"]


def test_admin_review_transitions_decision_fields_and_notification(as_role, make_guichet, make_document, django_capture_on_commit_callbacks):
    student_client, student = as_role("STUDENT")
    admin, admin_user = as_role("ADMIN")
    guichet = make_guichet()

    draft = _create(student_client, guichet, formData=FORM).json()["data"]
    response = admin.post(f"/api/v1/candidatures/{draft['id']}/review", {"decision": "VALIDATED"}, format="json")
    assert response.status_code == 409
    assert _error(response)["message"] == "Une candidature en brouillon ne peut pas etre evaluee."

    app_id = _submitted_application(student_client, guichet, make_document, student)

    review_list = admin.get("/api/v1/candidatures?scope=review").json()["data"]
    assert [a["id"] for a in review_list] == [app_id]
    assert set(review_list[0]["guichet"]) == {"id", "name", "code"}
    assert set(review_list[0]["user"]) == {"id", "fullName", "email"}
    assert admin.get(f"/api/v1/candidatures?scope=review&guichetId={guichet.id}").json()["data"][0]["id"] == app_id
    assert admin.get("/api/v1/candidatures?scope=review&guichetId=abc").json()["data"] == []
    # Un etudiant qui demande scope=review retombe sur ses propres candidatures.
    assert len(student_client.get("/api/v1/candidatures?scope=review").json()["data"]) == 2

    bad = admin.post(f"/api/v1/candidatures/{app_id}/review", {"decision": "X"}, format="json")
    assert bad.status_code == 400
    bad_score = admin.post(f"/api/v1/candidatures/{app_id}/review", {"decision": "VALIDATED", "score": "80"}, format="json")
    assert bad_score.status_code == 400

    with django_capture_on_commit_callbacks(execute=True):
        response = admin.post(
            f"/api/v1/candidatures/{app_id}/review",
            {"decision": "INCOMPLETE", "decisionComment": "Il manque le memoire.", "score": 40},
            format="json",
        )
    assert response.status_code == 200
    data = response.json()["data"]
    assert set(data) == APPLICATION_KEYS
    assert data["status"] == "INCOMPLETE" and data["score"] == 40
    assert data["decisionComment"] == "Il manque le memoire." and data["decidedById"] == str(admin_user.id) and data["decidedAt"]
    notif = Notification.objects.get(user=student, type="APPLICATION_INCOMPLETE")
    assert notif.channel == "EMAIL" and notif.title == "Candidature incomplète" and notif.body == "Il manque le memoire."
    audit = AuditLog.objects.get(action="application.review")
    assert audit.before_json == {"status": "SUBMITTED"}
    assert audit.after_json == {"status": "INCOMPLETE", "decisionComment": "Il manque le memoire."}

    # Champs absents : non modifies (semantique Prisma) ; corps de notification par defaut.
    with django_capture_on_commit_callbacks(execute=True):
        response = admin.post(f"/api/v1/candidatures/{app_id}/review", {"decision": "VALIDATED"}, format="json")
    data = response.json()["data"]
    assert data["status"] == "VALIDATED" and data["score"] == 40 and data["decisionComment"] == "Il manque le memoire."
    notif = Notification.objects.get(user=student, type="APPLICATION_VALIDATED")
    assert notif.body == "Le statut de votre candidature a été mis à jour."

    # L'evaluateur voit le detail ; le proprietaire aussi.
    assert admin.get(f"/api/v1/candidatures/{app_id}").status_code == 200


@pytest.mark.parametrize("scan_status", [ScanStatus.PENDING, ScanStatus.INFECTED, ScanStatus.SCAN_ERROR])
def test_submit_refuses_documents_not_cleared_by_antivirus(as_role, make_guichet, make_document, scan_status):
    client, student = as_role("STUDENT")
    cv = make_document(student, scan_status=scan_status)
    draft = _create(client, make_guichet(), formData={**FORM, "cv": str(cv.id)}).json()["data"]

    response = client.post(f"/api/v1/candidatures/{draft['id']}/submit", {"documentIds": [str(cv.id)]}, format="json")
    assert response.status_code == 400
    assert "analyse antivirale" in _error(response)["message"]
    assert Application.objects.get(id=draft["id"]).status == "DRAFT"
    assert not ApplicationDocument.objects.exists()


def test_submit_refuses_documents_of_another_user_or_duplicates(as_role, make_guichet, make_document, make_user):
    client, student = as_role("STUDENT")
    foreign = make_document(make_user("STUDENT"))
    own = make_document(student)
    draft = _create(client, make_guichet(), formData={**FORM, "cv": str(own.id)}).json()["data"]
    url = f"/api/v1/candidatures/{draft['id']}/submit"

    for ids in ([str(foreign.id)], [str(own.id), str(own.id)]):
        response = client.post(url, {"documentIds": ids}, format="json")
        assert response.status_code == 400
        assert _error(response)["message"] == "Un ou plusieurs documents references sont invalides."
    too_many = client.post(url, {"documentIds": [str(own.id)] * 11}, format="json")
    assert too_many.status_code == 400 and _error(too_many)["message"] == "Donnees invalides."
