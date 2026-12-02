"""Regles : avenants, tranches figees, suspension, grille, retards, rappels, ajout seul, accueil des tableaux de bord."""

import datetime
from decimal import Decimal

import pytest
from django.db import connection, transaction
from django.db.utils import DatabaseError

from core.models import AuditLog
from followup import finance_bridge, rules, services, tasks
from followup.models import (
    Deliverable,
    DeliverableDecision,
    DeliverableOpinion,
    DeliverableVersion,
    EvaluationGrid,
    FollowUp,
    FollowUpEvent,
    Payment,
    ReminderLog,
)
from followup.tests.conftest import API, ok
from notifications.models import Notification

pytestmark = pytest.mark.django_db

SCORES = {"conformite_plan": 4, "qualite_scientifique": 4, "utilite_entreprise": 4, "respect_delais": 4}


def _plan(detail, **changes):
    items = [
        {"id": d["id"], "type": d["type"], "title": d["title"], "dueDate": d["dueDate"], "trancheAmount": d["trancheAmount"]}
        for d in detail["deliverables"]
    ]
    for index, values in changes.items():
        items[int(index)].update(values)
    return items


def _validate_first(w, detail, upload, capture):
    deliverable = detail["deliverables"][0]["id"]
    with capture():
        ok(w.student.post(f"{API}/suivis/livrables/{deliverable}/depots", {"documentId": upload(w.student)}, format="json"), 201)
        for client, comment in ((w.professor, "Validation du directeur."), (w.company, "Validation du tuteur.")):
            ok(
                client.post(
                    f"{API}/suivis/livrables/{deliverable}/avis",
                    {"scores": SCORES, "comment": comment, "recommendation": "VALIDER"},
                    format="json",
                ),
                201,
            )
        ok(
            w.admin.post(f"{API}/admin/suivis/livrables/{deliverable}/decision", {"outcome": "VALIDE", "motivation": "Validé."}, format="json"),
            201,
        )
    return deliverable


# --- Plan et avenants ---------------------------------------------------------------------------------------


def test_amendment_after_signature_needs_a_reason_and_a_matching_sum(signed, upload, capture):
    w, detail = signed()
    fid = detail["id"]
    plan = _plan(detail, **{"1": {"trancheAmount": "1200"}, "2": {"trancheAmount": "800"}})
    assert w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": plan}, format="json").status_code == 400  # motif
    unbalanced = _plan(detail, **{"1": {"trancheAmount": "1200"}})
    response = w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": unbalanced, "reason": "Rééquilibrage"}, format="json")
    assert response.status_code == 409
    saved = ok(w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": plan, "reason": "Rééquilibrage des tranches"}, format="json"))
    assert [d["trancheAmount"] for d in saved["deliverables"]] == ["1000", "1200", "800", "1000"]
    event = FollowUpEvent.objects.get(follow_up_id=fid, kind="PLAN_AMENDMENT")
    assert event.reason == "Rééquilibrage des tranches" and event.payload["before"]["deliverables"][1]["tranche"] == "1000.00"
    assert AuditLog.objects.filter(action="followup.plan_amended").exists()
    # Avenant avec hausse de la bourse et nouveau livrable.
    bigger = _plan(saved) + [{"type": "AUTRE", "title": "Note d'industrialisation", "dueDate": "2027-06-30", "trancheAmount": "500"}]
    amended = ok(
        w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": bigger, "totalAmount": "4500", "reason": "Extension"}, format="json")
    )
    assert amended["totalAmount"] == "4500" and len(amended["deliverables"]) == 5 and amended["deliverables"][4]["order"] == 5
    # Retrait d'un livrable sans depot : possible.
    removed = ok(
        w.admin.put(
            f"{API}/admin/suivis/{fid}/plan", {"deliverables": _plan(amended)[:4], "totalAmount": "4000", "reason": "Retrait"}, format="json"
        )
    )
    assert len(removed["deliverables"]) == 4
    # Plan vide, titre manquant, livrable inconnu.
    assert w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": [], "reason": "Vider"}, format="json").status_code == 400
    blank = _plan(removed, **{"0": {"title": " "}})
    assert w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": blank, "reason": "Titre vide"}, format="json").status_code == 400
    unknown = _plan(removed, **{"0": {"id": "00000000-0000-0000-0000-000000000000"}})
    assert w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": unknown, "reason": "Inconnu"}, format="json").status_code == 404


def test_validated_or_deposited_deliverables_are_protected_in_amendments(signed, upload, capture):
    w, detail = signed()
    fid = detail["id"]
    _validate_first(w, detail, upload, capture)
    view = ok(w.admin.get(f"{API}/suivis/{fid}"))
    changed = _plan(view, **{"0": {"trancheAmount": "500"}, "1": {"trancheAmount": "1500"}})
    assert w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": changed, "reason": "Baisse"}, format="json").status_code == 409
    retyped = _plan(view, **{"0": {"type": "AUTRE"}})
    assert (
        w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": retyped, "reason": "Changement de type"}, format="json").status_code
        == 409
    )
    moved = _plan(view, **{"0": {"dueDate": "2027-01-01"}})
    assert w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": moved, "reason": "Report de date"}, format="json").status_code == 409
    without_first = _plan(view)[1:]
    response = w.admin.put(
        f"{API}/admin/suivis/{fid}/plan", {"deliverables": without_first, "totalAmount": "3000", "reason": "Retrait"}, format="json"
    )
    assert response.status_code == 409
    # Une tranche en paiement (demande transmise au circuit de la depense) est figee elle aussi.
    assert Deliverable.objects.get(id=view["deliverables"][0]["id"]).payment_request_id == "PR-TEST-1"


def test_split_helper_and_dates():
    assert rules.split_amount(Decimal("1000"), [25, 25, 25, 25]) == [Decimal("250.00")] * 4
    parts = rules.split_amount(Decimal("100"), [1, 1, 1])
    assert sum(parts) == Decimal("100") and parts[-1] == Decimal("33.34")
    assert rules.split_amount(Decimal("10"), []) == []
    assert rules.add_months(datetime.date(2026, 8, 31), 6) == datetime.date(2027, 2, 28)
    assert rules.add_months(datetime.date(2026, 11, 15), 3) == datetime.date(2027, 2, 15)


def test_header_updates_before_signature(world, upload):
    w = world()
    detail = ok(w.admin.post(f"{API}/admin/suivis", {"applicationId": str(w.application.id), "currency": "CDF"}, format="json"), 201)
    fid = detail["id"]
    updated = ok(
        w.admin.patch(
            f"{API}/admin/suivis/{fid}",
            {"projectTitle": "Liant local", "technicalObjective": "Atteindre 40 MPa", "funderKind": "PROGRAMME", "totalAmount": "800000"},
            format="json",
        )
    )
    assert updated["projectTitle"] == "Liant local" and updated["funder"]["kind"] == "PROGRAMME" and updated["currency"] == "CDF"
    # La validation du tuteur reste celle de la convention (reglage distinct du financeur).
    assert updated["deliverables"][0]["expectedOpinions"] == ["ENCADREUR", "TUTEUR"] and updated["tutorValidationRequired"]
    relaxed = ok(w.admin.patch(f"{API}/admin/suivis/{fid}", {"tutorValidationRequired": False, "promotion": "2027"}, format="json"))
    assert relaxed["deliverables"][0]["expectedOpinions"] == ["ENCADREUR"] and relaxed["promotion"] == "2027"
    back = ok(w.admin.patch(f"{API}/admin/suivis/{fid}", {"funderKind": "COMPANY"}, format="json"))
    assert back["funder"]["name"] == "Nzuri Cuivre"
    assert w.admin.patch(f"{API}/admin/suivis/{fid}", {"projectTitle": " "}, format="json").status_code == 400
    assert (
        w.admin.patch(f"{API}/admin/suivis/{fid}", {"startDate": "2027-01-01", "plannedEndDate": "2026-01-01"}, format="json").status_code == 400
    )
    # Convention : un fichier de l'administrateur, utilisable.
    student_file = upload(w.student)
    assert w.admin.patch(f"{API}/admin/suivis/{fid}", {"conventionDocumentId": student_file}, format="json").status_code == 404
    unchanged = ok(w.admin.patch(f"{API}/admin/suivis/{fid}", {"projectTitle": "Liant local"}, format="json"))
    assert unchanged["projectTitle"] == "Liant local"
    # Abandon avant signature, motive.
    assert w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "ABANDONNE"}, format="json").status_code == 400
    assert w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "EN_COURS"}, format="json").status_code == 409
    closed = ok(w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "ABANDONNE", "reason": "Le boursier a renoncé."}, format="json"))
    assert closed["status"] == "ABANDONNE" and closed["allowedTransitions"] == []
    assert w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": _plan(detail)}, format="json").status_code == 409


# --- Suspension et blocage des tranches -------------------------------------------------------------------------


def test_suspension_blocks_deposits_decisions_and_tranches(signed, upload, capture):
    w, detail = signed()
    fid = detail["id"]
    validated = _validate_first(w, detail, upload, capture)
    second = detail["deliverables"][1]["id"]
    with capture():
        ok(w.student.post(f"{API}/suivis/livrables/{second}/depots", {"documentId": upload(w.student)}, format="json"), 201)
        suspended = ok(
            w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "SUSPENDU", "reason": "Absence prolongée du boursier."}, format="json")
        )
    assert suspended["status"] == "SUSPENDU" and suspended["deliverables"][0]["trancheStatus"] == "VALIDE"
    assert validated
    third = detail["deliverables"][2]["id"]
    assert w.student.post(f"{API}/suivis/livrables/{third}/depots", {"documentId": upload(w.student)}, format="json").status_code == 409
    assert (
        w.admin.post(
            f"{API}/admin/suivis/livrables/{second}/decision", {"outcome": "VALIDE", "motivation": "Validé."}, format="json"
        ).status_code
        == 409
    )
    assert (
        w.professor.post(
            f"{API}/suivis/livrables/{second}/avis", {"scores": SCORES, "comment": "Avis.", "recommendation": "VALIDER"}, format="json"
        ).status_code
        == 409
    )
    assert Notification.objects.filter(user=w.student_user, type="FOLLOWUP_STATUS_CHANGED", title="Projet suspendu").exists()
    # Le retour en cours est motive.
    assert w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "EN_COURS"}, format="json").status_code == 400
    resumed = ok(w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "EN_COURS", "reason": "Reprise après accord."}, format="json"))
    assert resumed["deliverables"][1]["canValidateTranche"] is False  # pas encore validé par la supervision
    # Abandon : plus aucune validation de tranche.
    abandoned = ok(w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "ABANDONNE", "reason": "Arrêt du projet."}, format="json"))
    assert abandoned["deliverables"][1]["canDecide"] is False


def test_payment_is_blocked_until_validation(signed, upload, capture, fake_finance):
    w, detail = signed()
    deliverable = detail["deliverables"][0]["id"]
    decide = {"outcome": "VALIDE", "motivation": "Conforme."}
    with capture():
        ok(w.student.post(f"{API}/suivis/livrables/{deliverable}/depots", {"documentId": upload(w.student)}, format="json"), 201)
    response = w.admin.post(f"{API}/admin/suivis/livrables/{deliverable}/decision", decide, format="json")
    assert response.status_code == 409 and "directeur de mémoire" in response.json()["error"]["message"]
    assert fake_finance.calls == []
    assert (
        w.admin.post(
            f"{API}/admin/suivis/versements/00000000-0000-0000-0000-000000000000/contrepassation", {"reason": "Rien"}, format="json"
        ).status_code
        == 404
    )


# --- Grille d'evaluation et avis -----------------------------------------------------------------------------------


def test_opinion_scores_follow_the_grid_of_the_follow_up(signed, upload, capture):
    w, detail = signed()
    deliverable = detail["deliverables"][0]["id"]
    url = f"{API}/suivis/livrables/{deliverable}/avis"
    body = {"scores": SCORES, "comment": "Bon plan.", "recommendation": "CORRIGER"}
    assert w.professor.post(url, body, format="json").status_code == 409  # aucune version deposee
    with capture():
        ok(w.student.post(f"{API}/suivis/livrables/{deliverable}/depots", {"documentId": upload(w.student)}, format="json"), 201)
    assert w.professor.post(url, {**body, "scores": {**SCORES, "respect_delais": 6}}, format="json").status_code == 400
    assert w.professor.post(url, {**body, "scores": {"conformite_plan": 4}}, format="json").status_code == 400
    assert w.professor.post(url, {**body, "comment": "Ok"}, format="json").status_code == 400
    # Nouvelle version de la grille : le dossier ouvert garde la sienne.
    grid = ok(
        w.admin.post(
            f"{API}/admin/suivis/grilles",
            {"criteria": [{"code": "rigueur", "label": "Rigueur", "max": 20}], "note": "Version 2"},
            format="json",
        ),
        201,
    )
    assert grid["version"] == 2 and grid["isActive"]
    assert [g["version"] for g in ok(w.admin.get(f"{API}/admin/suivis/grilles"))] == [2, 1]
    with capture():
        view = ok(w.professor.post(url, body, format="json"), 201)
    assert view["grid"]["version"] == 1 and view["deliverables"][0]["opinions"][0]["gridVersion"] == 1
    opinion = DeliverableOpinion.objects.get()
    assert opinion.scores == SCORES and opinion.recommendation == "CORRIGER"
    for bad in (
        [],
        [{"code": "A", "label": "x", "max": 5}],
        [{"code": "ok", "label": "", "max": 5}],
        [{"code": "ok", "label": "x", "max": 10}],
        [{"code": "ok", "label": "x", "max": 5}, {"code": "ok", "label": "y", "max": 5}],
    ):
        assert w.admin.post(f"{API}/admin/suivis/grilles", {"criteria": bad}, format="json").status_code == 400
    assert (
        w.professor.post(f"{API}/admin/suivis/grilles", {"criteria": [{"code": "ok", "label": "x", "max": 5}]}, format="json").status_code == 403
    )


def test_new_follow_up_needs_an_active_grid(world):
    w = world()
    EvaluationGrid.objects.update(is_active=False)
    assert w.admin.post(f"{API}/admin/suivis", {"applicationId": str(w.application.id)}, format="json").status_code == 409


# --- Ajout seul -------------------------------------------------------------------------------------------------------


def _raw(sql: str, params) -> None:
    with pytest.raises(DatabaseError, match="ajout seul|followup_grids"):
        with transaction.atomic(), connection.cursor() as cursor:
            cursor.execute(sql, params)


def test_history_tables_are_append_only_in_the_database(signed, upload, capture):
    w, detail = signed()
    deliverable = _validate_first(w, detail, upload, capture)
    finance_bridge.on_payment_executed(
        origin="FOLLOWUP_TRANCHE", origin_id=deliverable, amount="1000", currency="USD", paid_at="2026-10-02", payment_request_id="PR-TEST-1"
    )
    version = DeliverableVersion.objects.get()
    decision = DeliverableDecision.objects.get()
    payment = Payment.objects.get()
    event = FollowUpEvent.objects.filter(follow_up_id=detail["id"]).first()
    for table, pk in (
        ("followup_versions", version.id),
        ("followup_decisions", decision.id),
        ("followup_payments", payment.id),
        ("followup_events", event.id),
    ):
        _raw(f"UPDATE {table} SET id = id WHERE id = %s", [pk])  # noqa: S608
        _raw(f"DELETE FROM {table} WHERE id = %s", [pk])  # noqa: S608
    with capture():
        second = detail["deliverables"][1]["id"]
        ok(w.student.post(f"{API}/suivis/livrables/{second}/depots", {"documentId": upload(w.student)}, format="json"), 201)
        ok(
            w.professor.post(
                f"{API}/suivis/livrables/{second}/avis", {"scores": SCORES, "comment": "Avis.", "recommendation": "VALIDER"}, format="json"
            ),
            201,
        )
    opinion = DeliverableOpinion.objects.filter(deliverable_id=second).get()
    _raw("UPDATE followup_opinions SET comment = 'modifie' WHERE id = %s", [opinion.id])
    _raw("DELETE FROM followup_opinions WHERE id = %s", [opinion.id])
    grid = EvaluationGrid.objects.get(version=1)
    _raw("UPDATE followup_grids SET criteria = '[]' WHERE id = %s", [grid.id])
    _raw("DELETE FROM followup_grids WHERE id = %s", [grid.id])
    EvaluationGrid.objects.filter(id=grid.id).update(is_active=True)  # seul l'etat actif change


# --- Retards et rappels -------------------------------------------------------------------------------------------------


def test_late_flag_and_reminders(signed, monkeypatch, capture):
    w, detail = signed()
    fid = detail["id"]
    first = Deliverable.objects.get(id=detail["deliverables"][0]["id"])
    due = first.due_date
    # J-20 : rien ; J-14 : rappel ; J-10 : deja envoye ; J-3 : second rappel ; J+1 : alerte de retard.
    with capture():
        assert tasks.run_reminders(due - datetime.timedelta(days=20))["reminders"] == 0
        assert tasks.run_reminders(due - datetime.timedelta(days=14))["reminders"] >= 1
        assert tasks.run_reminders(due - datetime.timedelta(days=10))["reminders"] == 0
        tasks.run_reminders(due - datetime.timedelta(days=3))
        assert tasks.run_reminders(due)["reminders"] == 0
        assert tasks.run_reminders(due + datetime.timedelta(days=1))["late"] >= 1
        assert tasks.run_reminders(due + datetime.timedelta(days=2))["late"] == 0
    kinds = set(ReminderLog.objects.filter(deliverable=first).values_list("kind", flat=True))
    assert kinds == {"J-14", "J-3", "LATE"}
    assert Notification.objects.filter(user=w.student_user, type="DELIVERABLE_REMINDER").count() >= 2
    assert Notification.objects.filter(user=w.professor_user, type="DELIVERABLE_REMINDER").exists()
    assert Notification.objects.filter(type="DELIVERABLE_LATE", user__in=[w.student_user, w.professor_user, w.admin_user]).count() >= 3
    # Indicateur de retard et filtre de la liste.
    monkeypatch.setattr(services, "today", lambda: due + datetime.timedelta(days=1))
    view = ok(w.admin.get(f"{API}/suivis/{fid}"))
    assert view["deliverables"][0]["isLate"] and view["lateCount"] >= 1
    assert [i["id"] for i in ok(w.admin.get(f"{API}/admin/suivis?late=1"))] == [fid]
    assert ok(w.admin.get(f"{API}/admin/suivis/indicateurs"))["lateDeliverables"] >= 1
    # Tache Celery (planifiee dans config/celery.py).
    from config.celery import app

    assert app.conf.beat_schedule["suivi-rappels-livrables"]["task"] == "followup.tasks.send_due_reminders"
    assert set(tasks.send_due_reminders()) == {"reminders", "late"}


def test_admin_list_filters(signed):
    w, detail = signed()
    fid = detail["id"]
    assert [i["id"] for i in ok(w.admin.get(f"{API}/admin/suivis"))] == [fid]
    assert [i["id"] for i in ok(w.admin.get(f"{API}/admin/suivis?status=CONVENTION_SIGNEE"))] == [fid]
    assert ok(w.admin.get(f"{API}/admin/suivis?status=TERMINE")) == []
    assert [i["id"] for i in ok(w.admin.get(f"{API}/admin/suivis?guichet={w.guichet.id}"))] == [fid]
    assert ok(w.admin.get(f"{API}/admin/suivis?guichet=x")) == []
    assert [i["id"] for i in ok(w.admin.get(f"{API}/admin/suivis?funder={w.problem.company_id}"))] == [fid]
    assert ok(w.admin.get(f"{API}/admin/suivis?funder=PROGRAMME")) == []
    assert ok(w.admin.get(f"{API}/admin/suivis?funder=x")) == []
    assert [i["id"] for i in ok(w.admin.get(f"{API}/admin/suivis?search=awa"))] == [fid]
    assert [i["id"] for i in ok(w.admin.get(f"{API}/admin/suivis?application={w.application.id}"))] == [fid]
    assert ok(w.admin.get(f"{API}/admin/suivis?application=x")) == []
    item = ok(w.admin.get(f"{API}/admin/suivis"))[0]
    assert item["progress"] == {"validated": 0, "total": 4} and item["nextDeliverable"]["title"] == "Plan de recherche validé"
    assert item["totalAmount"] == "4000" and item["remainingAmount"] == "4000" and item["toPayCount"] == 0
    kpis = ok(w.admin.get(f"{API}/admin/suivis/indicateurs"))
    assert kpis["running"] == 1 and kpis["facets"]["funders"][1]["label"] == "Nzuri Cuivre"
    assert kpis["facets"]["guichets"][0]["value"] == str(w.guichet.id)


# --- Accueil des tableaux de bord ---------------------------------------------------------------------------------------


def test_welcome_messages_follow_the_deliverables(signed, upload, capture):
    w, detail = signed()
    fid = detail["id"]
    short = ok(w.student.get(f"{API}/tableau-de-bord/etudiant/accueil"))["short"]
    assert short["stage"] == "projet en cours, aucun livrable validé sur 4"
    assert short["action"].startswith("déposer votre plan de recherche avant le ")
    assert short["link"]["href"] == "/etudiant/suivi"
    first = detail["deliverables"][0]["id"]
    with capture():
        ok(w.student.post(f"{API}/suivis/livrables/{first}/depots", {"documentId": upload(w.student)}, format="json"), 201)
    assert ok(w.professor.get(f"{API}/tableau-de-bord/professeur/accueil"))["short"]["stage"] == "1 livrable à évaluer"
    assert ok(w.center.get(f"{API}/tableau-de-bord/centre-recherche/accueil"))["short"]["stage"] == "1 livrable à évaluer"
    short = ok(w.student.get(f"{API}/tableau-de-bord/etudiant/accueil"))["short"]
    assert short["stage"] == "projet en cours, aucun livrable validé sur 4, livrable 1 en évaluation"
    assert "rapport à mi-parcours" in short["action"]
    with capture():
        ok(
            w.admin.post(
                f"{API}/admin/suivis/livrables/{first}/decision",
                {"outcome": "A_CORRIGER", "motivation": "Préciser la méthode.", "corrections": "Détailler le protocole."},
                format="json",
            ),
            201,
        )
    short = ok(w.student.get(f"{API}/tableau-de-bord/etudiant/accueil"))["short"]
    assert short["stage"] == "projet en cours, livrable 1 sur 4 à corriger" and short["action"].startswith("déposer la version corrigée")
    # Tout depose : en evaluation ; puis tout decide.
    for d in Deliverable.objects.filter(follow_up_id=fid).order_by("order"):
        with capture():
            ok(w.student.post(f"{API}/suivis/livrables/{d.id}/depots", {"documentId": upload(w.student)}, format="json"), 201)
    assert ok(w.student.get(f"{API}/tableau-de-bord/etudiant/accueil"))["short"]["stage"].endswith("en évaluation")
    for d in Deliverable.objects.filter(follow_up_id=fid):
        with capture():
            ok(
                w.admin.post(f"{API}/admin/suivis/livrables/{d.id}/decision", {"outcome": "REJETE", "motivation": "Hors délai."}, format="json"),
                201,
            )
    assert ok(w.student.get(f"{API}/tableau-de-bord/etudiant/accueil"))["short"]["stage"] == "tous vos livrables ont été évalués"
    with capture():
        ok(w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "SUSPENDU", "reason": "Pause administrative."}, format="json"))
    assert ok(w.student.get(f"{API}/tableau-de-bord/etudiant/accueil"))["short"]["stage"] == "votre projet est suspendu"
    assert FollowUp.objects.get(id=fid).status == "SUSPENDU"
