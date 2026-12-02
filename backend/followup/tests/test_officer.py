"""
Responsable du suivi du Memoire-projet (dossier v3.1, Partie C, section 1) : double authentification,
separation des taches, validation du tuteur selon la convention, creation de la demande de paiement
(contrat finance), recepteur du signal `payment_executed`, vue d'ensemble, fil d'echanges, annuaire,
indicateurs et liens avec le module des jurys.
"""

import datetime
import sys
import types
from decimal import Decimal

import pytest
from django.db import connection, transaction
from django.db.utils import DatabaseError
from django.dispatch import Signal

from accounts.models import StudentProfile, UserRoleAssignment
from core.errors import ConflictError, NotFoundError, ValidationError
from core.models import AuditLog
from core.permissions import AuthContext
from followup import finance_bridge, indicators, officer, outcomes, services, tasks
from followup.models import Deliverable, DeliverableDecision, FollowUp, FollowUpEvent, Payment, ProjectMessage
from followup.tests.conftest import API, SCORES, client_for, ok
from guichets.models import University
from notifications.models import Notification

pytestmark = pytest.mark.django_db

# Fonction reelle (avant le double installe par la fixture automatique `fake_finance`).
REAL_CREATE = finance_bridge._create_payment_request
REAL_INSTALLED = finance_bridge._installed


def _deposit(w, deliverable_id, upload, capture, name="livrable.pdf"):
    with capture():
        return ok(w.student.post(f"{API}/suivis/livrables/{deliverable_id}/depots", {"documentId": upload(w.student, name)}, format="json"), 201)


def _validate(client, deliverable_id, **extra):
    return client.post(
        f"{API}/suivi-memoire/livrables/{deliverable_id}/validation",
        {"outcome": "VALIDE", "motivation": "Conforme à la convention.", **extra},
        format="json",
    )


# --- Double authentification obligatoire --------------------------------------------------------------------------


def test_internal_officer_without_mfa_is_refused_until_mfa_is_enabled(signed, make_user):
    w, detail = signed()
    officer_user = make_user("FOLLOWUP_OFFICER")
    client = client_for(officer_user)
    for url in (f"{API}/suivi-memoire/projets", f"{API}/suivi-memoire/indicateurs", f"{API}/suivis/{detail['id']}", f"{API}/admin/suivis"):
        response = client.get(url)
        assert response.status_code == 403 and response.json()["error"]["code"] == "MFA_REQUIRED", url
    # La session et l'activation de la MFA restent accessibles.
    assert client.get(f"{API}/auth/me").status_code == 200
    officer_user.mfa_enabled = True
    officer_user.save(update_fields=["mfa_enabled"])
    assert client.get(f"{API}/suivi-memoire/projets").status_code == 200
    # Sans effet sur les autres roles (administration, boursier).
    assert not w.admin_user.mfa_enabled and w.admin.get(f"{API}/suivi-memoire/projets").status_code == 200
    assert w.student.get(f"{API}/suivis/{detail['id']}").status_code == 200


# --- Separation des taches ----------------------------------------------------------------------------------------


def test_officer_can_neither_change_the_amounts_nor_pay(signed):
    w, detail = signed()
    fid, first = detail["id"], detail["deliverables"][0]
    view = ok(w.officer.get(f"{API}/suivis/{fid}"))
    assert view["viewer"]["role"] == "ADMIN" and view["deliverables"][0]["trancheAmount"] == "1000"
    assert w.officer.patch(f"{API}/admin/suivis/{fid}", {"totalAmount": "9000"}, format="json").status_code == 403
    plan = [{"type": first["type"], "title": first["title"], "dueDate": first["dueDate"], "trancheAmount": "4000"}]
    assert w.officer.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": plan, "reason": "Hausse"}, format="json").status_code == 403
    assert w.officer.post(f"{API}/admin/suivis/{fid}/statut", {"status": "SUSPENDU", "reason": "Essai"}, format="json").status_code == 403
    zero = "00000000-0000-0000-0000-000000000000"
    assert w.officer.post(f"{API}/admin/suivis/versements/{zero}/contrepassation", {"reason": "Essai"}, format="json").status_code == 403
    # Aucun montant dans la requete de validation : c'est la tranche prevue qui est transmise.
    assert "amount" not in FollowUpDecisionFields()


def FollowUpDecisionFields():  # noqa: N802 - aide de lecture du contrat d'entree
    from followup.api import FollowUpDecisionInput

    return set(FollowUpDecisionInput().fields)


def test_validation_requires_the_director_and_the_tutor_when_the_convention_says_so(signed, upload, capture, supervise, fake_finance):
    w, detail = signed()
    plan = detail["deliverables"][0]["id"]
    assert detail["tutorValidationRequired"] is True
    _deposit(w, plan, upload, capture)
    response = _validate(w.officer, plan)
    assert response.status_code == 409 and "directeur de mémoire" in response.json()["error"]["message"]
    supervise(w, plan, tutor=None)
    view = ok(w.officer.get(f"{API}/suivis/{detail['id']}"))
    assert view["deliverables"][0]["supervision"] == {"director": "VALIDER", "tutor": None, "tutorRequired": True, "complete": False}
    assert view["deliverables"][0]["trancheStatus"] == "LIVRABLE_DEPOSE" and not view["deliverables"][0]["canValidateTranche"]
    response = _validate(w.officer, plan)
    assert response.status_code == 409 and "tuteur industriel" in response.json()["error"]["message"]
    supervise(w, plan, director=None)
    item = ok(w.officer.get(f"{API}/suivi-memoire/projets?toValidate=1"))[0]
    assert item["toValidateCount"] == 1 and item["tranches"][0]["status"] == "LIVRABLE_DEPOSE"
    assert Notification.objects.filter(user=w.officer_user, title="Tranche de bourse à valider").exists()
    with capture():
        view = ok(_validate(w.officer, plan), 201)
    first = view["deliverables"][0]
    assert first["trancheStatus"] == "VALIDE" and first["paymentRequest"]["id"] == "PR-TEST-1"
    call = fake_finance.calls[0]
    assert call["requested_by"] == w.officer_user and call["amount"] == Decimal("1000.00") and call["origin"] == "FOLLOWUP_TRANCHE"
    decision = DeliverableDecision.objects.get(deliverable_id=plan)
    assert decision.payment_request_id == "PR-TEST-1" and decision.decided_by == w.officer_user
    assert FollowUpEvent.objects.filter(kind="PAYMENT_REQUESTED", follow_up_id=detail["id"]).exists()
    assert AuditLog.objects.filter(action="followup.decision", user_id=w.officer_user.id).exists()


def test_without_tutor_validation_in_the_convention_the_director_suffices(world, upload, capture, supervise, fake_finance):
    w = world()
    detail = ok(
        w.admin.post(
            f"{API}/admin/suivis",
            {"applicationId": str(w.application.id), "totalAmount": "4000", "tutorValidationRequired": False, "promotion": "2026-B"},
            format="json",
        ),
        201,
    )
    assert detail["tutorValidationRequired"] is False and detail["promotion"] == "2026-B"
    assert detail["deliverables"][0]["expectedOpinions"] == ["ENCADREUR"]
    convention = upload(w.admin, "convention.pdf")
    fid = detail["id"]
    ok(
        w.admin.patch(
            f"{API}/admin/suivis/{fid}",
            {"conventionReference": "C-2", "conventionDocumentId": convention, "conventionSignedAt": "2026-10-01"},
            format="json",
        )
    )
    with capture():
        ok(w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "CONVENTION_SIGNEE"}, format="json"))
    # Le reglage est fige par la signature.
    assert w.admin.patch(f"{API}/admin/suivis/{fid}", {"tutorValidationRequired": True}, format="json").status_code == 409
    plan = detail["deliverables"][0]["id"]
    _deposit(w, plan, upload, capture)
    supervise(w, plan, tutor=None)
    with capture():
        view = ok(_validate(w.officer, plan), 201)
    assert view["deliverables"][0]["trancheStatus"] == "VALIDE" and len(fake_finance.calls) == 1


def test_nobody_validates_what_they_deposited_or_already_validated(signed, upload, capture, supervise, make_user):
    w, detail = signed()
    plan = detail["deliverables"][0]["id"]
    _deposit(w, plan, upload, capture)
    # Le directeur de memoire qui a aussi le role de responsable du suivi ne controle pas son propre projet.
    UserRoleAssignment.objects.create(user=w.professor_user, role="FOLLOWUP_OFFICER")
    w.professor_user.mfa_enabled = True
    w.professor_user.save(update_fields=["mfa_enabled"])
    supervise(w, plan)
    double = client_for(w.professor_user)
    response = _validate(double, plan)
    assert response.status_code == 403 and "séparation des tâches" in response.json()["error"]["message"]
    # Un validateur de la version (sans etre partie au projet) ne peut pas non plus en verifier la conformite.
    follow_up = FollowUp.objects.get(id=detail["id"])
    version = services.latest_version(Deliverable.objects.get(id=plan))
    validator = AuthContext(user_id=str(w.company_user.id), roles=["FOLLOWUP_OFFICER"])
    follow_up.tutor = None
    assert "déjà validé" in services.can_decide(validator, follow_up, version)
    depositor = AuthContext(user_id=str(version.deposited_by_id), roles=["FOLLOWUP_OFFICER"])
    follow_up.scholar_id = w.admin_user.id  # le deposant n'est plus partie : la regle du depot s'applique seule
    assert services.can_decide(depositor, follow_up, version) == "Vous ne pouvez pas valider un livrable que vous avez déposé."
    assert services.can_decide(AuthContext(user_id=str(w.student_user.id), roles=["STUDENT"]), follow_up, version).startswith("Permission")
    # Le boursier ne valide pas son propre livrable a titre d'avis non plus.
    UserRoleAssignment.objects.create(user=w.student_user, role="PROFESSOR")
    follow_up = FollowUp.objects.get(id=detail["id"])
    follow_up.supervisor = w.student_user
    follow_up.save(update_fields=["supervisor"])
    second = detail["deliverables"][1]["id"]
    _deposit(w, second, upload, capture, "rapport.pdf")
    both = client_for(w.student_user, "STUDENT", "PROFESSOR")
    response = both.post(
        f"{API}/suivis/livrables/{second}/avis", {"scores": SCORES, "comment": "Moi-même", "recommendation": "VALIDER"}, format="json"
    )
    assert response.status_code == 403


def test_only_the_assigned_officer_or_the_administration_validates(signed, upload, capture, supervise, make_user):
    w, detail = signed()
    fid, plan = detail["id"], detail["deliverables"][0]["id"]
    other = make_user("FOLLOWUP_OFFICER", full_name="Autre Responsable", mfa_enabled=True)
    ok(w.admin.patch(f"{API}/admin/suivis/{fid}", {"officerId": str(w.officer_user.id)}, format="json"))
    assert w.admin.patch(f"{API}/admin/suivis/{fid}", {"officerId": str(w.student_user.id)}, format="json").status_code == 400
    _deposit(w, plan, upload, capture)
    supervise(w, plan)
    response = _validate(client_for(other), plan)
    assert response.status_code == 403 and "attitré" in response.json()["error"]["message"]
    view = ok(client_for(other).get(f"{API}/suivis/{fid}"))
    assert view["officer"]["fullName"] == "Responsable Suivi" and "attitré" in view["deliverables"][0]["decisionBlockedReason"]
    with capture():
        ok(_validate(w.admin, plan), 201)  # l'administration garde un acces complet
    assert Notification.objects.filter(user=w.officer_user, type="DELIVERABLE_DEPOSITED").exists()
    assert not Notification.objects.filter(user=other, type="DELIVERABLE_DEPOSITED").exists()


def test_refusal_is_motivated_and_notified_with_expected_corrections(signed, upload, capture, supervise):
    w, detail = signed()
    report = detail["deliverables"][1]["id"]
    _deposit(w, report, upload, capture)
    supervise(w, report, director="CORRIGER", tutor=None)
    body = {"outcome": "A_CORRIGER", "motivation": "Le protocole n'est pas conforme au plan."}
    assert w.officer.post(f"{API}/suivi-memoire/livrables/{report}/validation", body, format="json").status_code == 400
    with capture():
        view = ok(
            w.officer.post(
                f"{API}/suivi-memoire/livrables/{report}/validation", {**body, "corrections": "Ajouter les essais de terrain."}, format="json"
            ),
            201,
        )
    assert view["deliverables"][1]["trancheStatus"] == "REFUSE"
    for user in (w.student_user, w.professor_user):
        notice = Notification.objects.get(user=user, type="DELIVERABLE_DECISION")
        assert "Ajouter les essais de terrain" in notice.body and notice.title == "Livrable refusé : corrections attendues"


# --- Contrat avec le circuit de la depense ------------------------------------------------------------------------------


def test_validation_is_refused_and_rolled_back_when_finance_is_unavailable(signed, upload, capture, supervise, monkeypatch, fake_finance):
    w, detail = signed()
    plan = detail["deliverables"][0]["id"]
    _deposit(w, plan, upload, capture)
    supervise(w, plan)
    monkeypatch.setattr(finance_bridge, "_create_payment_request", lambda: None)
    assert not finance_bridge.finance_available()
    response = _validate(w.officer, plan)
    assert response.status_code == 409 and "circuit de la dépense" in response.json()["error"]["message"]
    assert Deliverable.objects.get(id=plan).status == "EN_EVALUATION" and not DeliverableDecision.objects.exists()
    assert ok(w.officer.get(f"{API}/suivi-memoire/indicateurs"))["financeAvailable"] is False
    # Le module financier refuse la demande : rien n'est valide non plus.
    monkeypatch.setattr(finance_bridge, "_create_payment_request", lambda: fake_finance.create_payment_request)
    fake_finance.fail = ConflictError("Ligne budgétaire épuisée.")
    response = _validate(w.officer, plan)
    assert response.status_code == 409 and response.json()["error"]["message"] == "Ligne budgétaire épuisée."
    assert Deliverable.objects.get(id=plan).payment_request_id == ""
    fake_finance.fail = None
    with capture():
        ok(_validate(w.officer, plan), 201)
    # Pas de seconde demande pour la meme tranche.
    deliverable = Deliverable.objects.get(id=plan)
    deliverable.status = "EN_EVALUATION"
    deliverable.save(update_fields=["status"])
    assert _validate(w.admin, plan).status_code == 409


def test_real_finance_module_is_used_when_installed(monkeypatch):
    calls = []
    services_module = types.ModuleType("finance.services")
    services_module.create_payment_request = lambda **kwargs: calls.append(kwargs)
    signals_module = types.ModuleType("finance.signals")
    signals_module.payment_executed = Signal()
    signals_module.payment_reversed = Signal()
    package = types.ModuleType("finance")
    monkeypatch.setitem(sys.modules, "finance", package)
    monkeypatch.setitem(sys.modules, "finance.services", services_module)
    monkeypatch.setitem(sys.modules, "finance.signals", signals_module)
    assert REAL_CREATE() is services_module.create_payment_request
    assert finance_bridge.connect_finance_signal() is True
    assert signals_module.payment_executed.receivers and signals_module.payment_reversed.receivers
    monkeypatch.setitem(sys.modules, "finance.services", None)
    monkeypatch.setitem(sys.modules, "finance.signals", None)
    assert REAL_CREATE() is None and finance_bridge.connect_finance_signal() is False


def test_payment_executed_signal_records_the_payment_once(signed, upload, capture, supervise, fake_finance):
    w, detail = signed()
    fid, plan = detail["id"], detail["deliverables"][0]["id"]
    _deposit(w, plan, upload, capture)
    supervise(w, plan)
    with capture():
        ok(_validate(w.officer, plan), 201)
    signal = Signal()
    finance_bridge.connect(signal)
    kwargs = {
        "origin": "FOLLOWUP_TRANCHE",
        "origin_id": plan,
        "amount": Decimal("1000"),
        "currency": "USD",
        "paid_at": datetime.datetime(2026, 10, 18, 8, 30),
        "reference": "ACHILE-0001",
        "payment_request_id": "PR-TEST-1",
    }
    with capture():
        signal.send(sender=None, **kwargs)
        signal.send(sender=None, **kwargs)  # signal recu deux fois
        signal.send(sender=None, **{**kwargs, "origin": "PME_FORMATION"})  # autre origine : ignoree
    payment = Payment.objects.get(follow_up_id=fid)
    assert payment.paid_on == datetime.date(2026, 10, 18) and payment.reference == "ACHILE-0001" and payment.source == "FINANCE"
    assert Deliverable.objects.get(id=plan).payment_request_status == "EXECUTED"
    assert Notification.objects.filter(user=w.student_user, type="TRANCHE_PAID").count() == 1
    view = ok(w.officer.get(f"{API}/suivis/{fid}"))
    assert view["deliverables"][0]["trancheStatus"] == "PAYE" and view["deliverables"][0]["lastPaidOn"] == "2026-10-18"
    # Le versement reste en ajout seul.
    with pytest.raises(DatabaseError, match="ajout seul"):
        with transaction.atomic(), connection.cursor() as cursor:
            cursor.execute("UPDATE followup_payments SET amount = 1 WHERE id = %s", [payment.id])


def test_payment_receiver_flags_anomalies_and_ignores_invalid_signals(signed, upload, capture, supervise):
    w, detail = signed()
    plan = detail["deliverables"][0]["id"]
    base = {"origin": "FOLLOWUP_TRANCHE", "origin_id": plan, "currency": "USD", "paid_at": None}
    assert finance_bridge.on_payment_executed(**base, amount="pas un montant", payment_request_id="X") is None
    assert (
        finance_bridge.on_payment_executed(**{**base, "origin_id": "00000000-0000-0000-0000-000000000000"}, amount="1", payment_request_id="X")
        is None
    )
    with capture():
        payment = finance_bridge.on_payment_executed(
            **{**base, "currency": "CDF", "paid_at": "2026-10-03"}, amount="1500", payment_request_id="PR-9"
        )
    assert payment.paid_on == datetime.date(2026, 10, 3) and payment.currency == "CDF"
    event = FollowUpEvent.objects.get(kind="PAYMENT_EXECUTED")
    assert set(event.payload["anomalies"]) == {"devise différente de celle de la convention", "montant versé supérieur à la tranche prévue"}
    assert Notification.objects.filter(user=w.officer_user, title="Écart sur un paiement de bourse").exists()
    with capture():
        dated = finance_bridge.on_payment_executed(**{**base, "paid_at": datetime.date(2026, 10, 4)}, amount="1", payment_request_id="PR-10")
        aware = finance_bridge.on_payment_executed(**{**base, "paid_at": "2026-10-05T23:30:00+00:00"}, amount="1", payment_request_id="PR-11")
        naive = finance_bridge.on_payment_executed(**{**base, "paid_at": "2026-10-06T10:00:00"}, amount="1", payment_request_id="PR-12")
        today = finance_bridge.on_payment_executed(**base, amount="1", payment_request_id="")
    assert dated.paid_on == datetime.date(2026, 10, 4) and aware.paid_on == datetime.date(2026, 10, 6)
    assert naive.paid_on == datetime.date(2026, 10, 6) and today.paid_on == services.today()


# --- Vue d'ensemble, indicateurs, annuaire ---------------------------------------------------------------------------------


def test_overview_filters_steps_and_indicators(signed, upload, capture, supervise, execute_payment, monkeypatch):
    w, detail = signed()
    fid, plan = detail["id"], detail["deliverables"][0]["id"]
    university = University.objects.create(name="Université de test", contact_email="contact@univ.test")
    StudentProfile.objects.create(user=w.student_user, university=university)
    rows = ok(w.officer.get(f"{API}/suivi-memoire/projets"))
    assert [r["id"] for r in rows] == [fid] and rows[0]["step"] == "CONVENTION_SIGNEE" and rows[0]["university"]["name"] == "Université de test"
    for query, expected in (
        (f"guichet={w.guichet.id}", [fid]),
        ("guichet=x", []),
        (f"universite={university.id}", [fid]),
        ("universite=x", []),
        (f"entreprise={w.problem.company_id}", [fid]),
        ("entreprise=PROGRAMME", []),
        ("entreprise=x", []),
        (f"laboratoire={w.research_center.id}", [fid]),
        ("promotion=2026", [fid]),
        ("promotion=2019", []),
        ("etape=CONVENTION_SIGNEE", [fid]),
        ("etape=ISSUE", []),
        ("search=awa", [fid]),
        ("status=EN_COURS", []),
        ("late=1", []),
        ("toValidate=1", []),
        (f"officer={w.officer_user.id}", []),
    ):
        assert [r["id"] for r in ok(w.officer.get(f"{API}/suivi-memoire/projets?{query}"))] == expected, query
    _deposit(w, plan, upload, capture)
    supervise(w, plan)
    with capture():
        ok(_validate(w.officer, plan), 201)
    execute_payment(plan, "1000", "PR-TEST-1")
    data = ok(w.officer.get(f"{API}/suivi-memoire/indicateurs"))
    steps = {s["step"]: s["count"] for s in data["byStep"]}
    assert steps["PLAN_RECHERCHE"] == 1 and steps["CANDIDATURE"] == 0 and data["projectsTotal"] == 1
    assert data["byGuichet"] == [{"guichetId": str(w.guichet.id), "code": "GCL-SUIVI", "name": "Guichet suivi", "count": 1}]
    assert data["bourses"] == [{"currency": "USD", "planned": "4000", "paid": "1000", "rate": 0.25}]
    assert data["validatedDeliverables"] == 1 and data["deliverablesTotal"] == 4 and data["paymentRequests"] == 1
    assert data["financeAvailable"] is True and data["facets"]["universites"][0]["label"] == "Université de test"
    assert [f["value"] for f in data["facets"]["etapes"]][:2] == ["CANDIDATURE", "MISE_EN_RELATION"]
    filtered = ok(w.officer.get(f"{API}/suivi-memoire/indicateurs?promotion=2019"))
    assert filtered["projectsTotal"] == 0 and filtered["lateRate"] == 0.0
    # Retards par rapport au calendrier de la convention.
    late_day = datetime.date.fromisoformat(detail["deliverables"][1]["dueDate"]) + datetime.timedelta(days=2)
    monkeypatch.setattr(services, "today", lambda: late_day)
    data = ok(w.officer.get(f"{API}/suivi-memoire/indicateurs"))
    assert data["lateProjects"] == 1 and data["lateRate"] == 1.0
    assert [r["id"] for r in ok(w.officer.get(f"{API}/suivi-memoire/projets?late=1"))] == [fid]
    assert ok(w.officer.get(f"{API}/suivi-memoire/candidatures")) == []
    assert AuditLog.objects.filter(action="followup.officer_overview", user_id=w.officer_user.id).exists()


def test_directory_groups_contacts_by_organisation(signed, make_user):
    w, detail = signed()
    university = University.objects.create(name="Université de l'annuaire", contact_email="u@test.cd")
    w.research_center.university = university
    w.research_center.contact_email = "labo@test.cd"
    w.research_center.save()
    ok(w.admin.patch(f"{API}/admin/suivis/{detail['id']}", {}, format="json"))
    entries = ok(w.officer.get(f"{API}/suivi-memoire/annuaire"))
    kinds = {e["kind"]: e for e in entries}
    assert set(kinds) == {"UNIVERSITE", "ENTREPRISE", "CENTRE"}
    assert kinds["UNIVERSITE"]["contacts"] == [{"name": "Prof. Albert Kasa", "role": "Directeur de mémoire", "email": w.professor_user.email}]
    assert kinds["ENTREPRISE"]["name"] == "Nzuri Cuivre" and kinds["ENTREPRISE"]["projectCount"] == 1
    roles = {c["role"] for c in kinds["CENTRE"]["contacts"]}
    assert roles == {"Contact du laboratoire", "Membre du laboratoire"}
    assert kinds["CENTRE"]["projects"][0]["scholarName"] == "Awa Mbuyi"
    only = ok(w.officer.get(f"{API}/suivi-memoire/annuaire?type=ENTREPRISE"))
    assert [e["kind"] for e in only] == ["ENTREPRISE"]
    ok(w.admin.patch(f"{API}/admin/suivis/{detail['id']}", {"tutorName": "Ingénieur Mines", "tutorEmail": "ing@nzuri.cd"}, format="json"))
    company = ok(w.officer.get(f"{API}/suivi-memoire/annuaire?type=ENTREPRISE"))[0]
    assert {"name": "Ingénieur Mines", "role": "Tuteur industriel", "email": "ing@nzuri.cd"} in company["contacts"]
    assert [e["kind"] for e in ok(w.officer.get(f"{API}/suivi-memoire/annuaire?type=AUTRE"))] == ["CENTRE", "ENTREPRISE", "UNIVERSITE"]
    # Donnees personnelles : reservees aux fonctions du suivi.
    for client in (w.student, w.professor, w.company):
        assert client.get(f"{API}/suivi-memoire/annuaire").status_code == 403


# --- Fil d'echanges -------------------------------------------------------------------------------------------------------


def test_project_thread_with_minutes_and_attachments(signed, upload, capture, make_user):
    w, detail = signed()
    fid = detail["id"]
    with capture():
        message = ok(w.officer.post(f"{API}/suivis/{fid}/messages", {"body": "Point d'étape lundi à 10 h."}, format="json"), 201)
    assert message["authorRole"] == "SUIVI" and message["authorRoleLabel"] == "Responsable du suivi"
    assert Notification.objects.filter(user=w.student_user, title__startswith="Nouveau message").exists()
    assert Notification.objects.filter(user=w.professor_user, title__startswith="Nouveau message").exists()
    assert not Notification.objects.filter(user=w.officer_user, title__startswith="Nouveau message").exists()
    minutes = {"body": "Compte rendu de la réunion tripartite.", "kind": "COMPTE_RENDU"}
    assert w.officer.post(f"{API}/suivis/{fid}/messages", minutes, format="json").status_code == 400
    # Le compte rendu est joint par le responsable du suivi (le role PROFESSOR ne televerse pas de pieces).
    attachment = upload(w.officer, "compte-rendu.pdf")
    with capture():
        posted = ok(
            w.officer.post(
                f"{API}/suivis/{fid}/messages", {**minutes, "meetingDate": "2026-10-12", "attachmentDocumentId": attachment}, format="json"
            ),
            201,
        )
    assert posted["kind"] == "COMPTE_RENDU" and posted["meetingDate"] == "2026-10-12" and posted["authorRole"] == "SUIVI"
    with capture():
        ok(w.professor.post(f"{API}/suivis/{fid}/messages", {"body": "Je serai présent."}, format="json"), 201)
    assert w.student.get(posted["attachment"]["href"]).status_code == 200
    assert (
        w.company.post(
            f"{API}/suivis/{fid}/messages", {**minutes, "meetingDate": "2026-10-12", "attachmentDocumentId": attachment}, format="json"
        ).status_code
        == 404  # piece d'un autre auteur
    )
    with capture():
        ok(w.company.post(f"{API}/suivis/{fid}/messages", {"body": "Le tuteur sera présent."}, format="json"), 201)
        ok(w.student.post(f"{API}/suivis/{fid}/messages", {"body": "Merci, c'est noté."}, format="json"), 201)
    assert w.student.post(f"{API}/suivis/{fid}/messages", {"body": " "}, format="json").status_code == 400
    thread = ok(w.center.get(f"{API}/suivis/{fid}/messages"))
    assert [m["authorRole"] for m in thread] == ["SUIVI", "SUIVI", "DIRECTEUR", "ENTREPRISE", "ETUDIANT"]
    assert ok(w.student.get(f"{API}/suivis/{fid}"))["viewer"]["canMessage"] is True
    outsider = client_for(make_user("STUDENT"))
    assert outsider.get(f"{API}/suivis/{fid}/messages").status_code == 404
    assert outsider.post(f"{API}/suivis/{fid}/messages", {"body": "Intrus"}, format="json").status_code == 404
    assert outsider.get(posted["attachment"]["href"]).status_code == 404
    assert w.student.get(f"{API}/suivis/messages/pas-un-uuid/piece-jointe").status_code == 404
    with pytest.raises(DatabaseError, match="ajout seul"):
        with transaction.atomic(), connection.cursor() as cursor:
            cursor.execute("DELETE FROM followup_messages WHERE id = %s", [posted["id"]])
    follow_up = FollowUp.objects.get(id=fid)
    officer_auth = AuthContext(user_id=str(w.officer_user.id), roles=["FOLLOWUP_OFFICER"])
    with pytest.raises(ValidationError):
        officer.post_message(officer_auth, fid, {"body": "Relance", "kind": "RELANCE"})
    with capture(), pytest.raises(ConflictError):
        officer.post_message(
            AuthContext(user_id=str(w.officer_user.id), roles=["FOLLOWUP_OFFICER"]),
            fid,
            {**minutes, "meeting_date": datetime.date(2026, 10, 1), "attachment_document_id": attachment},
        )
    assert officer.can_post(AuthContext(user_id=str(w.admin_user.id), roles=["AUDITOR"]), {"ADMIN"}, follow_up) is False


def test_late_deliverable_triggers_an_automatic_reminder_in_the_thread(signed, capture):
    w, detail = signed()
    fid = detail["id"]
    due = datetime.date.fromisoformat(detail["deliverables"][0]["dueDate"])
    with capture():
        assert tasks.run_reminders(due + datetime.timedelta(days=2))["late"] >= 1
    reminder = ProjectMessage.objects.get(follow_up_id=fid, kind="RELANCE")
    assert reminder.author_id is None and "Relance automatique" in reminder.body
    assert Notification.objects.filter(user=w.officer_user, type="DELIVERABLE_LATE").exists()
    assert Notification.objects.filter(user=w.company_user, type="DELIVERABLE_LATE").exists()
    thread = ok(w.student.get(f"{API}/suivis/{fid}/messages"))
    assert thread[0]["authorName"] == "Plateforme GCL" and thread[0]["authorRoleLabel"] == "Plateforme"


# --- Etapes et contrat avec le module des jurys ----------------------------------------------------------------------------


def test_steps_and_jury_contract(signed, upload, capture, supervise):
    w, detail = signed()
    fid = detail["id"]
    follow_up = FollowUp.objects.get(id=fid)
    assert outcomes.step_of(follow_up) == "CONVENTION_SIGNEE" and outcomes.jury_ready_follow_ups() == []
    for index, expected in ((0, "PLAN_RECHERCHE"), (1, "MI_PARCOURS"), (2, "MI_PARCOURS"), (3, "LIVRABLE_FINAL")):
        deliverable = detail["deliverables"][index]["id"]
        _deposit(w, deliverable, upload, capture, f"{index}.pdf")
        supervise(w, deliverable)
        with capture():
            ok(_validate(w.officer, deliverable), 201)
        assert outcomes.step_of(FollowUp.objects.get(id=fid)) == expected
    assert [f.id for f in outcomes.jury_ready_follow_ups()] == [follow_up.id]
    with pytest.raises(ValidationError):
        outcomes.mark_jury_scheduled(fid, session_ref=" ", actor_id=w.officer_user.id)
    with pytest.raises(NotFoundError):
        outcomes.mark_jury_scheduled("x", session_ref="S-1", actor_id=None)
    outcomes.mark_jury_scheduled(fid, session_ref="SESSION-1", actor_id=w.officer_user.id)
    outcomes.mark_jury_scheduled(fid, session_ref="SESSION-1", actor_id=w.officer_user.id)  # idempotent
    assert FollowUpEvent.objects.filter(follow_up_id=fid, kind="JURY_SCHEDULED").count() == 1
    assert outcomes.step_of(FollowUp.objects.get(id=fid)) == "JURY_SPECIAL" and outcomes.jury_ready_follow_ups() == []
    with pytest.raises(ValidationError):
        outcomes.record_outcome(fid, outcome="AUTRE", actor_id=None)
    with capture():
        outcomes.record_outcome(fid, outcome="EMBAUCHE", actor_id=w.officer_user.id, session_ref="SESSION-1")
        outcomes.record_outcome(fid, outcome="EMBAUCHE", actor_id=w.officer_user.id, session_ref="SESSION-1")
    for user in (w.student_user, w.company_user, w.officer_user):
        assert Notification.objects.filter(user=user, title="Décision du Jury Spécial").count() == 1
    student = ok(w.student.get(f"{API}/suivis/{fid}"))
    assert student["step"] == "ISSUE" and student["outcome"]["label"] == "Embauche"
    company = ok(w.company.get(f"{API}/suivis/{fid}"))
    assert company["outcome"]["code"] == "EMBAUCHE"
    data = indicators.memoire_indicators()
    assert {o["outcome"]: o["count"] for o in data["outcomes"]}["EMBAUCHE"] == 1
    # PV rectificatif : nouvelle issue, historique conserve.
    with capture():
        outcomes.record_outcome(fid, outcome="CREATION_ENTREPRISE", actor_id=w.officer_user.id)
    assert FollowUpEvent.objects.filter(follow_up_id=fid, kind="OUTCOME").count() == 2


def test_outcome_without_prior_scheduling_sets_the_session(signed, capture):
    w, detail = signed()
    with capture():
        outcomes.record_outcome(detail["id"], outcome="BOOTCAMP", actor_id=None, session_ref="SESSION-9")
    follow_up = FollowUp.objects.get(id=detail["id"])
    assert follow_up.jury_session_ref == "SESSION-9" and follow_up.outcome == "BOOTCAMP" and follow_up.jury_scheduled_at
    assert outcomes.officer_ids() == [w.officer_user.id]


def test_payment_reversed_signal_writes_a_counter_entry(signed, upload, capture, supervise, execute_payment):
    w, detail = signed()
    fid, plan = detail["id"], detail["deliverables"][0]["id"]
    _deposit(w, plan, upload, capture)
    supervise(w, plan)
    with capture():
        ok(_validate(w.officer, plan), 201)
    execute_payment(plan, "1000", "PR-TEST-1")
    executed, reversed_signal = Signal(), Signal()
    finance_bridge.connect(executed, reversed_signal)
    assert finance_bridge.on_payment_reversed(origin="AUTRE", payment_request_id="PR-TEST-1") is None
    assert finance_bridge.on_payment_reversed(origin="FOLLOWUP_TRANCHE", payment_request_id="INCONNU") is None
    with capture():
        reversed_signal.send(sender=None, origin="FOLLOWUP_TRANCHE", origin_id=plan, payment_request_id="PR-TEST-1", reason="Rejet bancaire")
        reversed_signal.send(sender=None, origin="FOLLOWUP_TRANCHE", origin_id=plan, payment_request_id="PR-TEST-1", reason="Doublon")
    rows = list(Payment.objects.filter(follow_up_id=fid).order_by("created_at"))
    assert (
        [p.kind for p in rows] == ["VERSEMENT", "CONTREPASSATION"] and rows[1].amount == -rows[0].amount and rows[1].reason == "Rejet bancaire"
    )
    view = ok(w.officer.get(f"{API}/suivis/{fid}"))
    assert view["deliverables"][0]["trancheStatus"] == "VALIDE" and view["deliverables"][0]["paymentRequest"]["status"] == "REVERSED"
    assert Notification.objects.filter(user=w.student_user, title="Paiement de bourse contre-passé").exists()


def test_finance_needs_to_be_an_installed_app(monkeypatch):
    monkeypatch.setattr(finance_bridge, "_installed", REAL_INSTALLED)
    assert finance_bridge._installed() is apps_installed()


def apps_installed():
    from django.apps import apps

    return apps.is_installed("finance")
