"""Suivi des boursiers de bout en bout : ouverture, plan, convention, depots, avis, decision, versements, cloture."""

import datetime
from decimal import Decimal

import pytest
from django.db.models import ProtectedError

from applications.models import Application
from core.models import AuditLog
from documents.models import OfficialDocument
from followup.models import Deliverable, FollowUp, FollowUpEvent, Payment
from followup.tests.conftest import API, ok
from notifications.models import Notification

pytestmark = pytest.mark.django_db

SCORES = {"conformite_plan": 4, "qualite_scientifique": 5, "utilite_entreprise": 4, "respect_delais": 3}


def _first(detail, index=0):
    return detail["deliverables"][index]


def test_admin_opens_a_follow_up_from_a_validated_application(world):
    w = world()
    eligible = ok(w.admin.get(f"{API}/admin/suivis/candidatures-eligibles"))
    assert [e["id"] for e in eligible] == [str(w.application.id)]
    assert ok(w.admin.get(f"{API}/admin/suivis/indicateurs"))["eligibleApplications"] == 1

    detail = ok(w.admin.post(f"{API}/admin/suivis", {"applicationId": str(w.application.id), "totalAmount": "4000"}, format="json"), 201)
    assert detail["status"] == "EN_PREPARATION"
    assert detail["scholar"]["fullName"] == "Awa Mbuyi"
    assert detail["supervisor"]["fullName"] == "Prof. Albert Kasa"
    assert detail["researchCenter"]["name"] == "Laboratoire de test"
    assert detail["funder"] == {"kind": "COMPANY", "name": "Nzuri Cuivre", "companyId": str(w.problem.company_id)}
    assert detail["projectTitle"] == w.problem.title
    # Plan par defaut : les livrables minimaux du modele D1, 25 % chacun (proposition a ajuster).
    assert [d["type"] for d in detail["deliverables"]] == ["PLAN_RECHERCHE", "RAPPORT_MI_PARCOURS", "MEMOIRE", "LIVRABLE_TECHNIQUE"]
    assert [d["trancheAmount"] for d in detail["deliverables"]] == ["1000", "1000", "1000", "1000"]
    assert detail["planSumMatches"] is True
    assert detail["allowedTransitions"] == ["ABANDONNE", "CONVENTION_SIGNEE"]
    assert ok(w.admin.get(f"{API}/admin/suivis/candidatures-eligibles")) == []
    # Une seule fois par candidature, et uniquement pour une candidature retenue.
    assert w.admin.post(f"{API}/admin/suivis", {"applicationId": str(w.application.id)}, format="json").status_code == 409
    pending = Application.objects.create(user=w.student_user, guichet=w.guichet, status="UNDER_REVIEW", form_data={})
    assert w.admin.post(f"{API}/admin/suivis", {"applicationId": str(pending.id)}, format="json").status_code == 409
    # Un dossier ne se supprime jamais (historique en ajout seul).
    with pytest.raises(ProtectedError):
        FollowUp.objects.all().delete()
    assert w.admin.post(f"{API}/admin/suivis", {"applicationId": "00000000-0000-0000-0000-000000000000"}, format="json").status_code == 404


def test_free_application_is_funded_by_the_programme(world):
    w = world(with_problem=False)
    detail = ok(w.admin.post(f"{API}/admin/suivis", {"applicationId": str(w.application.id)}, format="json"), 201)
    assert detail["funder"]["kind"] == "PROGRAMME" and detail["problem"] is None
    assert detail["deliverables"][0]["expectedOpinions"] == ["ENCADREUR"]
    # Sans verrou, pas de financement par une entreprise.
    assert w.admin.patch(f"{API}/admin/suivis/{detail['id']}", {"funderKind": "COMPANY"}, format="json").status_code == 400


def test_convention_cannot_be_signed_until_the_tranches_sum_to_the_total(world, upload, capture):
    w = world()
    detail = ok(w.admin.post(f"{API}/admin/suivis", {"applicationId": str(w.application.id)}, format="json"), 201)
    fid = detail["id"]
    # Rien de renseigne : la liste de ce qui manque.
    response = w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "CONVENTION_SIGNEE"}, format="json")
    assert response.status_code == 409 and "référence de la convention" in response.json()["error"]["message"]
    convention = upload(w.admin, "convention.pdf")
    ok(
        w.admin.patch(
            f"{API}/admin/suivis/{fid}",
            {"conventionReference": "CONV-1", "conventionDocumentId": convention, "conventionSignedAt": "2026-10-01", "totalAmount": "5000"},
            format="json",
        )
    )
    # Plan libre avant signature : 1 000 + 1 000 + 1 500 + 1 000 = 4 500 != 5 000.
    plan = [
        {"id": d["id"], "type": d["type"], "title": d["title"], "dueDate": d["dueDate"], "trancheAmount": amount}
        for d, amount in zip(detail["deliverables"], ["1000", "1000", "1500", "1000"], strict=True)
    ]
    saved = ok(w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": plan}, format="json"))
    assert saved["planSumMatches"] is False and saved["totalAmount"] == "5000"
    response = w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "CONVENTION_SIGNEE"}, format="json")
    assert response.status_code == 409 and "somme des tranches" in response.json()["error"]["message"]
    plan[3]["trancheAmount"] = "1500"
    assert ok(w.admin.put(f"{API}/admin/suivis/{fid}/plan", {"deliverables": plan}, format="json"))["planSumMatches"] is True
    with capture():
        signed = ok(w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "CONVENTION_SIGNEE"}, format="json"))
    assert signed["status"] == "CONVENTION_SIGNEE"
    # La convention televersee est rangee dans « Mes documents officiels » du boursier (piece jointe, non regeneree).
    doc = OfficialDocument.objects.get(kind="CONVENTION_TRIPARTITE", holder=w.student_user)
    assert str(doc.attachment_id) == convention and "CONV-1" in doc.object and "5000" not in doc.object
    official = ok(w.student.get(f"{API}/tableau-de-bord/etudiant/documents"))["official"]["sections"]
    assert [d["number"] for s in official if s["kind"] == "CONVENTION_TRIPARTITE" for d in s["documents"]] == [doc.number]
    # Montant et convention figes apres signature : par avenant seulement.
    assert w.admin.patch(f"{API}/admin/suivis/{fid}", {"totalAmount": "9000"}, format="json").status_code == 409
    assert FollowUpEvent.objects.filter(follow_up_id=fid, kind="STATUS_CHANGED", to_status="CONVENTION_SIGNEE").exists()
    assert AuditLog.objects.filter(action="followup.status", resource_id=fid).exists()


def test_full_cycle_deposit_opinions_decision_payment_and_completion(signed, upload, capture, supervise, fake_finance, execute_payment):
    w, detail = signed()
    fid = detail["id"]
    plan_id = _first(detail)["id"]
    assert ok(w.admin.get(f"{API}/admin/suivis/indicateurs"))["amounts"] == [
        {"currency": "USD", "committed": "4000", "paid": "0", "remaining": "4000"}
    ]

    # --- Le boursier voit son dossier et depose son plan de recherche ---
    mine = ok(w.student.get(f"{API}/suivis"))
    assert len(mine) == 1 and mine[0]["totalAmount"] == "4000" and mine[0]["viewerRole"] == "SCHOLAR"
    view = ok(w.student.get(f"{API}/suivis/{fid}"))
    assert view["viewer"]["amountsVisible"] and _first(view)["canDeposit"] and _first(view)["trancheStatus"] == "EN_ATTENTE"
    assert "events" not in view
    file_id = upload(w.student, "plan-v1.pdf")
    with capture():
        view = ok(
            w.student.post(f"{API}/suivis/livrables/{plan_id}/depots", {"documentId": file_id, "note": "Première version"}, format="json"), 201
        )
    assert view["status"] == "EN_COURS"  # premier depot : projet en cours
    assert _first(view)["status"] == "DEPOSE" and _first(view)["versions"][0]["note"] == "Première version"
    # Nouvelle version possible tant que l'evaluation n'a pas commence ; un meme fichier ne sert qu'une fois.
    assert w.student.post(f"{API}/suivis/livrables/{plan_id}/depots", {"documentId": file_id}, format="json").status_code == 409
    second = upload(w.student, "plan-v2.pdf")
    with capture():
        view = ok(w.student.post(f"{API}/suivis/livrables/{plan_id}/depots", {"documentId": second}, format="json"), 201)
    assert [v["number"] for v in _first(view)["versions"]] == [1, 2]
    assert Notification.objects.filter(user=w.professor_user, type="DELIVERABLE_DEPOSITED").count() == 2
    assert Notification.objects.filter(user=w.company_user, type="DELIVERABLE_DEPOSITED").exists()

    # --- Avis de l'encadreur puis du tuteur (l'entreprise qui finance) ---
    prof_view = ok(w.professor.get(f"{API}/suivis/{fid}"))
    assert _first(prof_view)["canGiveOpinion"] and _first(prof_view)["missingOpinions"] == ["ENCADREUR", "TUTEUR"]
    href = _first(prof_view)["versions"][1]["href"]
    assert w.professor.get(href).status_code == 200
    with capture():
        ok(
            w.professor.post(
                f"{API}/suivis/livrables/{plan_id}/avis",
                {"scores": SCORES, "comment": "Plan solide, méthodologie claire.", "recommendation": "VALIDER"},
                format="json",
            ),
            201,
        )
    # Un seul avis par role et par version.
    again = w.professor.post(
        f"{API}/suivis/livrables/{plan_id}/avis", {"scores": SCORES, "comment": "Encore un avis", "recommendation": "VALIDER"}, format="json"
    )
    assert again.status_code == 409
    # Plus de depot pendant l'evaluation.
    third = upload(w.student, "plan-v3.pdf")
    assert w.student.post(f"{API}/suivis/livrables/{plan_id}/depots", {"documentId": third}, format="json").status_code == 409
    admin_view = ok(w.admin.get(f"{API}/suivis/{fid}"))
    assert _first(admin_view)["status"] == "EN_EVALUATION" and _first(admin_view)["missingOpinions"] == ["TUTEUR"]
    assert Notification.objects.filter(user=w.admin_user, type="DELIVERABLE_OPINION").count() == 1
    # Le boursier ne voit pas encore les avis.
    assert _first(ok(w.student.get(f"{API}/suivis/{fid}")))["opinions"] == []
    with capture():
        ok(
            w.company.post(
                f"{API}/suivis/livrables/{plan_id}/avis",
                {"scores": SCORES, "comment": "Utile pour notre usine.", "recommendation": "VALIDER"},
                format="json",
            ),
            201,
        )

    # --- Controle de conformite : validation de la tranche, demande de paiement, attestation ---
    with capture():
        admin_view = ok(
            w.admin.post(f"{API}/admin/suivis/livrables/{plan_id}/decision", {"outcome": "VALIDE", "motivation": "Plan validé."}, format="json"),
            201,
        )
    plan = _first(admin_view)
    assert plan["status"] == "VALIDE" and plan["trancheStatus"] == "VALIDE" and plan["paymentRequest"]["id"] == "PR-TEST-1"
    assert fake_finance.calls == [
        {
            "origin": "FOLLOWUP_TRANCHE",
            "origin_id": Deliverable.objects.get(id=plan_id).id,
            "amount": Decimal("1000.00"),
            "currency": "USD",
            "beneficiary_user_id": w.student_user.id,
            "project_ref": fid,
            "label": "Bourse : Plan de recherche validé · Awa Mbuyi",
            "requested_by": w.admin_user,
        }
    ]
    attestation = OfficialDocument.objects.get(kind="ATTESTATION_LIVRABLE", holder=w.student_user)
    assert "Plan de recherche validé" in attestation.object and "1000" not in attestation.object
    student_view = ok(w.student.get(f"{API}/suivis/{fid}"))
    assert [o["role"] for o in _first(student_view)["opinions"]] == ["ENCADREUR", "TUTEUR"]
    assert _first(student_view)["decisions"][0]["motivation"] == "Plan validé."
    assert _first(student_view)["paymentRequest"] is None  # reference interne au Programme
    assert Notification.objects.filter(user=w.student_user, type="DELIVERABLE_DECISION").exists()
    assert ok(w.admin.get(f"{API}/admin/suivis/indicateurs"))["tranchesToPay"] == 1
    assert [i["id"] for i in ok(w.admin.get(f"{API}/admin/suivis?toPay=1"))] == [fid]
    # Aucune saisie de versement sur la plateforme : la route n'existe plus.
    today = datetime.date.today().isoformat()
    assert (
        w.admin.post(f"{API}/admin/suivis/livrables/{plan_id}/versements", {"paidOn": today, "means": "VIREMENT"}, format="json").status_code
        == 404
    )

    # --- Paiement execute par le circuit de la depense (signal), puis contre-passation ---
    payment = execute_payment(plan_id, "1000.00", "PR-TEST-1", reference="VIR-2026-0042")
    assert payment.source == "FINANCE" and payment.recorded_by_id is None and payment.means == "CIRCUIT_DEPENSE"
    assert execute_payment(plan_id, "1000.00", "PR-TEST-1") is None  # signal recu deux fois : un seul versement
    admin_view = ok(w.admin.get(f"{API}/suivis/{fid}"))
    plan = _first(admin_view)
    assert plan["trancheStatus"] == "PAYE" and admin_view["paidAmount"] == "1000" and plan["lastPaidOn"] == "2026-10-15"
    assert plan["payments"][0]["source"] == "FINANCE" and plan["payments"][0]["paymentRequestId"] == "PR-TEST-1"
    assert FollowUpEvent.objects.filter(follow_up_id=fid, kind="PAYMENT_EXECUTED").exists()
    first_payment = plan["payments"][0]
    reversal = w.admin.post(f"{API}/admin/suivis/versements/{first_payment['id']}/contrepassation", {"reason": "abc"}, format="json")
    assert reversal.status_code == 400  # motif trop court
    admin_view = ok(
        w.admin.post(
            f"{API}/admin/suivis/versements/{first_payment['id']}/contrepassation",
            {"reason": "Paiement rejeté par la banque."},
            format="json",
        ),
        201,
    )
    plan = _first(admin_view)
    assert plan["trancheStatus"] == "VALIDE" and plan["paidAmount"] == "0"
    assert plan["payments"][0]["isReversed"] and plan["payments"][-1]["amount"] == "-1000"
    assert (
        w.admin.post(
            f"{API}/admin/suivis/versements/{first_payment['id']}/contrepassation", {"reason": "Encore une fois"}, format="json"
        ).status_code
        == 409
    )
    reversal_id = plan["payments"][-1]["id"]
    assert (
        w.admin.post(
            f"{API}/admin/suivis/versements/{reversal_id}/contrepassation", {"reason": "Annuler l'annulation"}, format="json"
        ).status_code
        == 409
    )
    # Nouveau paiement execute (autre demande) : la tranche est payee.
    execute_payment(plan_id, "1000", "PR-TEST-1-BIS", paid_at=datetime.datetime(2026, 10, 20, 9, 0, tzinfo=datetime.UTC))
    assert Payment.objects.filter(follow_up_id=fid).count() == 3
    student_view = ok(w.student.get(f"{API}/suivis/{fid}"))
    assert _first(student_view)["trancheStatus"] == "PAYE" and _first(student_view)["lastPaidOn"] == "2026-10-20"
    assert "reason" not in _first(student_view)["payments"][-1]
    assert Notification.objects.filter(user=w.student_user, type="TRANCHE_PAID").count() == 2

    # --- Cloture : impossible tant que des livrables restent ouverts ---
    response = w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "TERMINE"}, format="json")
    assert response.status_code == 409
    for deliverable in Deliverable.objects.filter(follow_up_id=fid).exclude(id=plan_id):
        file_id = upload(w.student, f"{deliverable.order}.pdf")
        with capture():
            ok(w.student.post(f"{API}/suivis/livrables/{deliverable.id}/depots", {"documentId": file_id}, format="json"), 201)
        supervise(w, deliverable.id)
        with capture():
            ok(
                w.admin.post(
                    f"{API}/admin/suivis/livrables/{deliverable.id}/decision", {"outcome": "VALIDE", "motivation": "Conforme."}, format="json"
                ),
                201,
            )
    with capture():
        done = ok(w.admin.post(f"{API}/admin/suivis/{fid}/statut", {"status": "TERMINE"}, format="json"))
    assert done["status"] == "TERMINE" and done["progress"] == {"validated": 4, "total": 4}
    end = OfficialDocument.objects.get(kind="ATTESTATION_FIN_PARCOURS", holder=w.student_user)
    assert "4 livrables validés" in end.object
    assert OfficialDocument.objects.filter(kind="ATTESTATION_LIVRABLE", holder=w.student_user).count() == 4
    # Une tranche validee reste payable par le circuit de la depense apres la cloture.
    assert [d["trancheStatus"] for d in done["deliverables"]] == ["PAYE", "VALIDE", "VALIDE", "VALIDE"]
    assert len(fake_finance.calls) == 4
    sections = ok(w.student.get(f"{API}/tableau-de-bord/etudiant/documents"))["official"]["sections"]
    kinds = {s["kind"]: len(s["documents"]) for s in sections}
    assert kinds["ATTESTATION_LIVRABLE"] == 4 and kinds["ATTESTATION_FIN_PARCOURS"] == 1
    # Dossier clos : plus de modification.
    assert w.admin.patch(f"{API}/admin/suivis/{fid}", {"projectTitle": "Autre"}, format="json").status_code == 409
    for action in (
        "followup.created",
        "followup.deposited",
        "followup.opinion",
        "followup.decision",
        "followup.payment_executed",
        "followup.payment_reversed",
    ):
        assert AuditLog.objects.filter(action=action).exists(), action


def test_correction_requested_with_a_new_due_date_then_rejection(signed, upload, capture):
    w, detail = signed()
    fid, report = detail["id"], detail["deliverables"][1]["id"]
    with capture():
        ok(w.student.post(f"{API}/suivis/livrables/{report}/depots", {"documentId": upload(w.student)}, format="json"), 201)
    new_due = (datetime.date.today() + datetime.timedelta(days=20)).isoformat()
    assert (
        w.admin.post(f"{API}/admin/suivis/livrables/{report}/decision", {"outcome": "A_CORRIGER", "motivation": "ok"}, format="json").status_code
        == 400
    )
    # Un refus sans corrections attendues n'est pas recevable.
    assert (
        w.admin.post(
            f"{API}/admin/suivis/livrables/{report}/decision", {"outcome": "A_CORRIGER", "motivation": "Incomplet."}, format="json"
        ).status_code
        == 400
    )
    with capture():
        view = ok(
            w.admin.post(
                f"{API}/admin/suivis/livrables/{report}/decision",
                {
                    "outcome": "A_CORRIGER",
                    "motivation": "Ajoutez les résultats des essais.",
                    "corrections": "Tableau des essais de traction.",
                    "newDueDate": new_due,
                },
                format="json",
            ),
            201,
        )
    item = view["deliverables"][1]
    assert item["status"] == "A_CORRIGER" and item["dueDate"] == new_due
    assert item["correctionReason"] == "Ajoutez les résultats des essais.\nCorrections attendues : Tableau des essais de traction."
    assert item["decisions"][0]["corrections"] == "Tableau des essais de traction."
    assert item["trancheStatus"] == "REFUSE"
    notice = Notification.objects.filter(user=w.professor_user, type="DELIVERABLE_DECISION").get()
    assert "Tableau des essais de traction" in notice.body
    assert Notification.objects.filter(user=w.student_user, type="DELIVERABLE_DECISION").exists()
    assert FollowUpEvent.objects.filter(follow_up_id=fid, kind="DUE_DATE_CHANGED").exists()
    student_item = ok(w.student.get(f"{API}/suivis/{fid}"))["deliverables"][1]
    assert student_item["canDeposit"] and student_item["correctionReason"]
    # Seconde version, puis rejet : la tranche reste bloquee.
    with capture():
        ok(w.student.post(f"{API}/suivis/livrables/{report}/depots", {"documentId": upload(w.student, "v2.pdf")}, format="json"), 201)
        view = ok(
            w.admin.post(f"{API}/admin/suivis/livrables/{report}/decision", {"outcome": "REJETE", "motivation": "Hors sujet."}, format="json"),
            201,
        )
    item = view["deliverables"][1]
    assert item["status"] == "REJETE" and item["trancheStatus"] == "REFUSE" and len(item["decisions"]) == 2
    assert (
        w.student.post(f"{API}/suivis/livrables/{report}/depots", {"documentId": upload(w.student, "v3.pdf")}, format="json").status_code == 409
    )
    assert (
        w.admin.post(
            f"{API}/admin/suivis/livrables/{report}/decision", {"outcome": "VALIDE", "motivation": "Validé."}, format="json"
        ).status_code
        == 409
    )
