"""
Verrou publie sans le nom de l'entreprise (B7 et charte de confidentialite §2-§3).

Le test de fuite parcourt chaque reponse destinee au public, aux etudiants, chercheurs,
encadreurs, centres de recherche et detenteurs de technologie, et y cherche le nom,
le RCCM, l'identifiant du profil entreprise et l'identifiant du compte proprietaire.
"""
import json

import pytest
from django.utils import timezone

from accounts.models import CompanyProfile, MentorProfile
from applications import endorsements
from applications.models import Application, ApplicationEndorsement
from applications.tests.conftest import FORM
from core.models import AuditLog
from notifications.models import Notification
from problems.models import Problem, ProblemDocument, ProblemIdentityAccess, ProblemIdentityUndertaking
from problems.tests.helpers import client_for, make_account, make_guichet
from research.models import ResearchCenter, ResearchCenterMember
from technologies.models import NdaAcceptance, Technology
from technologies.services import current_nda

pytestmark = pytest.mark.django_db

SECRET_NAME = "Societe Miniere Secrete du Lualaba SARL"
SECRET_RCCM = "CD/LSH/RCCM/26-B-SECRET"
CONFIDENTIAL = "Entreprise confidentielle"


@pytest.fixture
def setting(django_capture_on_commit_callbacks):
    """Verrou anonyme publie, candidat retenu avec encadreur et centre ayant accepte, detenteur apparie."""
    guichet = make_guichet("GCL-MINES")
    owner = make_account("COMPANY", full_name="Directeur Achats")
    CompanyProfile.objects.filter(user=owner).update(name=SECRET_NAME, rccm=SECRET_RCCM, sector="Mines")
    owner.refresh_from_db()
    problem = Problem.objects.create(
        company=owner.company_profile,
        guichet=guichet,
        title="Reactif de flottation produit localement",
        description="Nous importons un reactif de flottation que nous achèterions localement.",
        challenge="Formuler et produire localement un reactif equivalent, au meme cout complet.",
        status="PUBLISHED",
        confidentiality="PUBLIC",
        is_anonymous=True,
    )
    student = make_account("STUDENT", full_name="Etudiant Retenu")
    professor = make_account("PROFESSOR", full_name="Prof. Encadreur")
    MentorProfile.objects.create(user=professor, type="PROFESSOR", organization="UNILU")
    center = ResearchCenter.objects.create(name="Centre Hydrometallurgie", acronym="CHM", status="ACTIVE")
    center_member = make_account("RESEARCH_CENTER", full_name="Responsable CHM")
    ResearchCenterMember.objects.create(center=center, user=center_member)
    application = Application.objects.create(
        user=student,
        guichet=guichet,
        problem=problem,
        form_data=FORM,
        motivation="Mon memoire repond a ce verrou.",
        status="VALIDATED",
        submitted_at=timezone.now(),
        decided_at=timezone.now(),
    )
    supervisor_e = ApplicationEndorsement.objects.create(application=application, kind="SUPERVISOR", user=professor, status="ACCEPTED")
    center_e = ApplicationEndorsement.objects.create(
        application=application, kind="RESEARCH_CENTER", research_center=center, status="ACCEPTED"
    )
    # Notifications de demande d'encadrement envoyees a l'encadreur et au centre.
    with django_capture_on_commit_callbacks(execute=True):
        endorsements.notify_request(supervisor_e)
        endorsements.notify_request(center_e)
    return {
        "guichet": guichet,
        "owner": owner,
        "problem": problem,
        "student": student,
        "professor": professor,
        "center_member": center_member,
        "application": application,
        "supervisor_e": supervisor_e,
    }


def _secrets(setting) -> list[str]:
    owner = setting["owner"]
    return [SECRET_NAME, SECRET_RCCM, str(owner.company_profile.id), str(owner.id)]


def _assert_no_leak(setting, payload, where: str):
    text = json.dumps(payload, ensure_ascii=False) if not isinstance(payload, str) else payload
    for secret in _secrets(setting):
        assert secret not in text, f"Fuite de l'identite ({secret}) dans {where}"


def _get(client, path):
    response = client.get(path)
    assert response.status_code == 200, (path, response.content)
    return response.json()


def test_no_serializer_path_leaks_the_identity_of_an_anonymous_company(setting, client, make_document):
    problem, guichet = setting["problem"], setting["guichet"]
    # Piece jointe publique deposee par l'entreprise : son deposant ne doit pas apparaitre non plus.
    attachment = make_document(setting["owner"], confidentiality="PUBLIC")
    ProblemDocument.objects.create(problem=problem, document=attachment)

    # Detenteur de technologie apparie au verrou (rapport publie).
    holder = make_account("TECH_HOLDER", full_name="Detenteur Etranger")
    nda = current_nda()
    acceptance = NdaAcceptance.objects.create(
        user=holder, nda_version=nda, signature_name="Detenteur Etranger", accepted_at=timezone.now()
    )
    technology = Technology.objects.create(
        owner=holder, title="Reactif biosource", status="SUBMITTED", nda_acceptance=acceptance, submitted_at=timezone.now()
    )
    admin = make_account("ADMIN")
    admin_client = client_for(admin)
    assert admin_client.post(
        f"/api/v1/admin/technologies/{technology.id}/appariements",
        {"problemId": str(problem.id), "rationale": "Le reactif repond au besoin de flottation."},
        format="json",
    ).status_code == 200
    assert admin_client.post(
        f"/api/v1/admin/technologies/{technology.id}/rapport",
        {"summary": "Votre technologie correspond a un verrou du secteur minier."},
        format="json",
    ).status_code == 200

    researcher = make_account("RESEARCHER")
    other_company = make_account("COMPANY")
    viewers = {
        "anonyme": client,
        "etudiant": client_for(setting["student"]),
        "chercheur": client_for(researcher),
        "encadreur": client_for(setting["professor"]),
        "centre": client_for(setting["center_member"]),
        "detenteur": client_for(holder),
        "autre entreprise": client_for(other_company),
    }
    public_paths = [
        "/api/v1/problematiques",
        "/api/v1/problematiques?scope=public",
        f"/api/v1/problematiques?scope=public&guichetId={guichet.id}",
        f"/api/v1/problematiques/{problem.id}",
        f"/api/v1/guichets/{guichet.slug}",
        f"/api/v1/guichets/{guichet.id}",
    ]
    for who, c in viewers.items():
        for path in public_paths:
            body = _get(c, path)
            _assert_no_leak(setting, body, f"{path} ({who})")

    # La liste publique montre bien le verrou, sous « Entreprise confidentielle ».
    listed = [p for p in _get(client, "/api/v1/problematiques?scope=public")["data"] if p["id"] == str(problem.id)]
    assert listed and listed[0]["company"] == {"name": CONFIDENTIAL} and listed[0]["isAnonymous"] is True
    assert "companyId" not in listed[0]
    detail = _get(client, f"/api/v1/problematiques/{problem.id}")["data"]
    assert detail["company"] == {"name": CONFIDENTIAL} and "companyId" not in detail
    assert detail["documents"] and "ownerId" not in detail["documents"][0]["document"]

    # Candidatures du candidat retenu.
    student = viewers["etudiant"]
    for path in ("/api/v1/candidatures", f"/api/v1/candidatures/{setting['application'].id}"):
        _assert_no_leak(setting, _get(student, path), f"{path} (etudiant)")
    own = _get(student, f"/api/v1/candidatures/{setting['application'].id}")["data"]
    assert own["problem"]["company"] == {"name": CONFIDENTIAL} and own["problem"]["isAnonymous"] is True

    # Demandes d'encadrement (encadreur et centre).
    for who in ("encadreur", "centre"):
        c = viewers[who]
        listing = _get(c, "/api/v1/encadrements")
        _assert_no_leak(setting, listing, f"/encadrements ({who})")
        for item in listing["data"]:
            _assert_no_leak(setting, _get(c, f"/api/v1/encadrements/{item['id']}"), f"/encadrements/id ({who})")
            assert item["application"]["problem"]["company"] == {"name": CONFIDENTIAL}

    # Espace du detenteur de technologie.
    holder_client = viewers["detenteur"]
    compatible = _get(holder_client, "/api/v1/detenteur/verrous-compatibles")
    assert compatible["data"] and compatible["data"][0]["problem"]["company"] == {"name": CONFIDENTIAL}
    for path in ("/api/v1/detenteur/verrous-compatibles", f"/api/v1/technologies/{technology.id}", "/api/v1/technologies"):
        _assert_no_leak(setting, _get(holder_client, path), f"{path} (detenteur)")

    # Statut de l'acces a l'identite : jamais l'identite elle-meme.
    for who in ("encadreur", "centre", "etudiant"):
        _assert_no_leak(setting, _get(viewers[who], f"/api/v1/problematiques/{problem.id}/acces-identite"), f"acces-identite ({who})")

    # Notifications de tous les comptes autres que le proprietaire et l'administration.
    for notification in Notification.objects.exclude(user__in=[setting["owner"], admin]):
        _assert_no_leak(setting, f"{notification.title} {notification.body} {notification.metadata}", f"notification {notification.title}")
    assert Notification.objects.filter(user=setting["professor"], body__contains=CONFIDENTIAL).exists()

    # Le proprietaire et l'administration voient le nom reel.
    owner_detail = _get(client_for(setting["owner"]), f"/api/v1/problematiques/{problem.id}")["data"]
    assert owner_detail["company"]["name"] == SECRET_NAME
    admin_detail = _get(admin_client, f"/api/v1/problematiques/{problem.id}")["data"]
    assert admin_detail["company"]["name"] == SECRET_NAME
    admin_tech = _get(admin_client, f"/api/v1/admin/technologies/{technology.id}")["data"]
    assert admin_tech["matchReport"]["matches"][0]["problem"]["company"]["name"] == SECRET_NAME
    admin_app = _get(admin_client, f"/api/v1/candidatures/{setting['application'].id}")["data"]
    assert admin_app["problem"]["company"]["name"] == SECRET_NAME


def test_non_anonymous_problem_still_shows_the_company_name(setting, client):
    Problem.objects.filter(id=setting["problem"].id).update(is_anonymous=False)
    listed = [p for p in _get(client, "/api/v1/problematiques?scope=public")["data"] if p["id"] == str(setting["problem"].id)]
    assert listed[0]["company"] == {"name": SECRET_NAME} and listed[0]["companyId"]


def test_owner_creates_and_toggles_an_anonymous_problem():
    guichet = make_guichet("GCL-AGRO")
    owner = make_account("COMPANY")
    c = client_for(owner)
    created = c.post(
        "/api/v1/problematiques",
        {
            "guichetId": str(guichet.id),
            "title": "Emballages alimentaires locaux",
            "description": "Nous importons nos emballages alimentaires depuis l'etranger.",
            "challenge": "Produire localement des emballages conformes aux normes alimentaires.",
            "isAnonymous": True,
        },
        format="json",
    )
    assert created.status_code == 201, created.content
    data = created.json()["data"]
    assert data["isAnonymous"] is True and data["companyId"] == str(owner.company_profile.id)  # le proprietaire voit tout
    assert c.patch(f"/api/v1/problematiques/{data['id']}", {"isAnonymous": False}, format="json").json()["data"]["isAnonymous"] is False
    assert AuditLog.objects.filter(action="problem.anonymity_change", resource_id=data["id"]).count() == 1
    other = client_for(make_account("COMPANY"))
    assert other.patch(f"/api/v1/problematiques/{data['id']}", {"isAnonymous": True}, format="json").status_code == 403


def test_identity_access_requires_undertaking_and_is_logged(setting):
    problem = setting["problem"]
    base = f"/api/v1/problematiques/{problem.id}/acces-identite"
    supervisor = client_for(setting["professor"])

    status = _get(supervisor, base)["data"]
    assert status["eligible"] is True and status["capacity"] == "SUPERVISOR"
    assert status["undertaking"]["acceptedAt"] is None and "Projet" in status["undertaking"]["text"]
    # Sans engagement : refus.
    assert supervisor.post(f"{base}/consulter").status_code == 403
    signed = supervisor.post(f"{base}/engagement", {"signatureName": "Prof. Encadreur", "accept": True}, format="json")
    assert signed.status_code == 200 and signed.json()["data"]["undertaking"]["acceptedAt"]
    assert ProblemIdentityUndertaking.objects.filter(user=setting["professor"], problem_id=problem.id).count() == 1

    for _ in range(2):
        revealed = supervisor.post(f"{base}/consulter")
        assert revealed.status_code == 200
        assert revealed.json()["data"]["company"]["name"] == SECRET_NAME
    # Chaque consultation est nominative et enregistree.
    assert ProblemIdentityAccess.objects.filter(user=setting["professor"], problem_id=problem.id).count() == 2
    assert AuditLog.objects.filter(action="problem.identity_access", user_id=setting["professor"].id).count() == 2

    # Centre de recherche du candidat retenu : meme regle.
    center = client_for(setting["center_member"])
    assert _get(center, base)["data"]["capacity"] == "RESEARCH_CENTER"
    assert center.post(f"{base}/consulter").status_code == 403

    # Ni l'etudiant, ni un autre encadreur, ni un detenteur n'y ont droit.
    outsider = make_account("PROFESSOR")
    for user in (setting["student"], outsider, make_account("TECH_HOLDER")):
        c = client_for(user)
        assert _get(c, base)["data"]["eligible"] is False
        assert c.post(f"{base}/engagement", {"signatureName": "X Y", "accept": True}, format="json").status_code == 403
        assert c.post(f"{base}/consulter").status_code == 403

    # Le proprietaire consulte le journal des acces ; un tiers non.
    log = _get(client_for(setting["owner"]), f"{base}/journal")["data"]
    assert len(log) == 2 and log[0]["fullName"] == "Prof. Encadreur" and log[0]["capacity"] == "SUPERVISOR"
    assert supervisor.get(f"{base}/journal").status_code == 403


def test_identity_access_on_a_non_anonymous_problem_is_a_conflict(setting):
    Problem.objects.filter(id=setting["problem"].id).update(is_anonymous=False)
    c = client_for(setting["professor"])
    base = f"/api/v1/problematiques/{setting['problem'].id}/acces-identite"
    assert c.post(f"{base}/engagement", {"signatureName": "Prof. Encadreur", "accept": True}, format="json").status_code == 409


def test_identity_records_are_append_only(setting):
    from django.db import DatabaseError, transaction

    record = ProblemIdentityAccess.objects.create(
        user=setting["professor"], problem_id=setting["problem"].id, capacity="SUPERVISOR", accessed_at=timezone.now()
    )
    with pytest.raises(DatabaseError), transaction.atomic():
        ProblemIdentityAccess.objects.filter(id=record.id).update(capacity="X")
    with pytest.raises(DatabaseError), transaction.atomic():
        ProblemIdentityAccess.objects.filter(id=record.id).delete()
