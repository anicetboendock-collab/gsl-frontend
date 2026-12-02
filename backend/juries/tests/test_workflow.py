"""Parcours d'une session : composition, convocations, conflits et retraits, notes, deliberation, PV, publication, certification."""

import datetime

import pytest
from django.db import DatabaseError, connection, transaction
from django.utils import timezone

from documents.models import OfficialDocument
from followup.models import FollowUp
from juries import rules
from juries.models import Acknowledgement, Certification, ConflictDeclaration, Evaluation, Minutes, MinutesSignature, Recusal, Score
from juries.tests.conftest import API, SCORES, VOTERS, advance, client_for, ok, prepare_member

pytestmark = pytest.mark.django_db


# --- Composition ---------------------------------------------------------------------------------------------------


def test_composition_rules_per_kind():
    class M:
        def __init__(self, college, vote=True):
            self.college, self.has_vote, self.withdrawn_at = college, vote, None

    full = [M("REFERENT_SCIENTIFIQUE"), M("ENTREPRISE_PARTENAIRE"), M("INVESTISSEUR"), M("REGULATEUR", False), M("PROGRAMME")]
    assert rules.check_composition("JURY_SPECIAL", full)["complete"]
    report = rules.check_composition("JURY_SPECIAL", full[:3])
    assert not report["complete"] and {m["college"] for m in report["missing"]} == {"REGULATEUR", "PROGRAMME"}
    selection = [M("REFERENT_SCIENTIFIQUE"), M("ENTREPRISE_PARTENAIRE"), M("PROGRAMME")]
    assert rules.check_composition("SELECTION_CANDIDATURES", selection)["complete"]
    assert not rules.check_composition("BOOTCAMP_NMVF", selection[:2])["complete"]
    few_voters = [M("REFERENT_SCIENTIFIQUE"), M("ENTREPRISE_PARTENAIRE"), M("PROGRAMME", False)]
    assert "Membres votants" in rules.check_composition("SELECTION_CANDIDATURES", few_voters)["issues"][0]
    mute_company = [M("REFERENT_SCIENTIFIQUE"), M("ENTREPRISE_PARTENAIRE", False), M("PROGRAMME"), M("PROGRAMME")]
    assert any("voix délibérative" in i for i in rules.check_composition("SELECTION_CANDIDATURES", mute_company)["issues"])
    assert rules.quorum(4) == 2 and rules.quorum(3) == 2 and rules.quorum(0) == 0


def test_incomplete_composition_blocks_convocation(jury):
    j = jury(with_members=False)
    detail = j.detail()
    assert detail["composition"]["complete"] is False
    assert any("Composition incomplète" in a for a in detail["alerts"])
    response = j.officer.post(j.url("/convocations"))
    assert response.status_code == 409 and "Composition incomplète" in response.json()["error"]["message"]


def test_partner_company_always_votes(jury, make_user):
    j = jury(with_members=False)
    company = make_user("COMPANY")
    response = j.officer.post(
        j.url("/membres"), {"userId": str(company.id), "college": "ENTREPRISE_PARTENAIRE", "hasVote": False}, format="json"
    )
    assert response.status_code == 400
    detail = ok(j.officer.post(j.url("/membres"), {"userId": str(company.id), "college": "ENTREPRISE_PARTENAIRE"}, format="json"), 201)
    member = detail["members"][0]
    assert member["hasVote"] is True
    assert j.officer.patch(f"{API}/suivi-jurys/membres/{member['id']}", {"hasVote": False}, format="json").status_code == 400
    assert j.officer.post(j.url("/membres"), {"userId": str(company.id), "college": "INVESTISSEUR"}, format="json").status_code == 409
    regulator = make_user("REGULATOR")
    detail = ok(
        j.officer.post(j.url("/membres"), {"userId": str(regulator.id), "college": "REGULATEUR", "isPresident": True}, format="json"), 201
    )
    reg = next(m for m in detail["members"] if m["college"] == "REGULATEUR")
    assert reg["hasVote"] is False and reg["isPresident"] is True
    detail = ok(j.officer.patch(f"{API}/suivi-jurys/membres/{reg['id']}", {"hasVote": True, "organisation": "ARSP"}, format="json"))
    # Non convoque : suppression pure et simple.
    detail = ok(j.officer.post(f"{API}/suivi-jurys/membres/{reg['id']}/retrait", {}, format="json"))
    assert all(m["college"] != "REGULATEUR" for m in detail["members"])


def test_convocation_requirements_and_replanning(jury):
    j = jury()
    ok(j.officer.patch(j.url(), {"place": ""}, format="json"))
    assert "lieu" in j.officer.post(j.url("/convocations")).json()["error"]["message"]
    ok(j.officer.patch(j.url(), {"mode": "VISIO"}, format="json"))
    assert "visioconférence" in j.officer.post(j.url("/convocations")).json()["error"]["message"]
    ok(j.officer.patch(j.url(), {"videoLink": "https://visio.example.cd/jury"}, format="json"))
    detail = ok(j.officer.post(j.url("/convocations")))
    assert detail["status"] == "CONVOQUEE" and all(m["convocation"]["number"] == 1 for m in detail["members"])
    ok(j.clients["INVESTISSEUR"].post(j.member_url("I", "/accuse-reception")))
    assert ok(j.clients["INVESTISSEUR"].get(j.member_url("I")))["videoLink"] == "https://visio.example.cd/jury"
    assert any("accusé" in a for a in j.detail()["alerts"])
    later = (timezone.now() + datetime.timedelta(days=20)).isoformat()
    detail = ok(j.officer.patch(j.url(), {"scheduledAt": later}, format="json"))
    investor = next(m for m in detail["members"] if m["college"] == "INVESTISSEUR")
    assert investor["convocation"]["number"] == 2 and investor["convocation"]["acknowledgedAt"] is None
    assert j.officer.patch(j.url(), {"endsAt": timezone.now().isoformat()}, format="json").status_code == 400


def test_member_added_after_convocation_is_convoked(jury, make_user):
    j = jury()
    advance(j, "convoked")
    extra = make_user("INVESTOR")
    detail = ok(j.officer.post(j.url("/membres"), {"userId": str(extra.id), "college": "INVESTISSEUR"}, format="json"), 201)
    assert next(m for m in detail["members"] if m["user"]["id"] == str(extra.id))["convocation"]["number"] == 1


# --- Conflits d'interets, retraits, notes ----------------------------------------------------------------------------


def test_declared_conflict_recuses_member_and_refuses_scores(jury):
    j = jury()
    advance(j, "convoked")
    for college in ("REFERENT_SCIENTIFIQUE", "ENTREPRISE_PARTENAIRE", "REGULATEUR", "PROGRAMME"):
        prepare_member(j, college)
    response = j.clients["INVESTISSEUR"].post(
        j.member_url("I", "/conflits"), {"conflicts": [{"dossierId": j.dossier_id, "nature": "x"}], "attestation": True}, format="json"
    )
    assert response.status_code == 409  # pas encore accuse
    ok(j.clients["INVESTISSEUR"].post(j.member_url("I", "/accuse-reception")))
    ok(j.clients["INVESTISSEUR"].post(j.member_url("I", "/confidentialite"), {}, format="json"))
    assert (
        j.clients["INVESTISSEUR"]
        .post(j.member_url("I", "/conflits"), {"conflicts": [{"dossierId": j.dossier_id, "nature": "x"}], "attestation": True}, format="json")
        .status_code
        == 400
    )
    detail = ok(
        j.clients["INVESTISSEUR"].post(
            j.member_url("I", "/conflits"),
            {"conflicts": [{"dossierId": j.dossier_id, "nature": "Actionnaire de l'entreprise partenaire"}], "attestation": True},
            format="json",
        )
    )
    assert detail["dossiers"][0]["access"] == "RECUSED"
    assert Recusal.objects.filter(member_id=j.members["INVESTISSEUR"]).count() == 1
    ok(j.officer.post(j.url("/statut"), {"action": "OUVRIR_EVALUATION"}, format="json"))
    response = j.clients["INVESTISSEUR"].get(f"{API}/jurys/dossiers/{j.dossier_id}")
    assert response.status_code == 403 and response.json()["error"]["code"] == "RECUSED"
    response = j.clients["INVESTISSEUR"].post(f"{API}/jurys/dossiers/{j.dossier_id}/notes", {"scores": SCORES}, format="json")
    assert response.status_code == 403 and response.json()["error"]["code"] == "RECUSED"
    officer_view = j.detail()
    assert officer_view["dossiers"][0]["recusals"][0]["memberName"].startswith("Membre")
    assert officer_view["dossiers"][0]["stats"]["eligibleVoters"] == 3


def test_conflict_declared_after_scoring_excludes_evaluation_from_average(jury):
    j = jury()
    advance(j, "scored")
    stats = j.detail()["dossiers"][0]["stats"]
    assert stats["evaluations"] == 4 and stats["average"] == "16"
    ok(
        j.clients["PROGRAMME"].post(
            j.member_url("P", "/conflits"),
            {"conflicts": [{"dossierId": j.dossier_id, "nature": "Lien familial découvert"}], "attestation": True},
            format="json",
        )
    )
    dossier = j.detail()["dossiers"][0]
    assert dossier["stats"]["evaluations"] == 3 and dossier["stats"]["excludedEvaluations"] == 1
    assert [e["counted"] for e in dossier["evaluations"] if e["memberName"] == "Membre Programme"] == [False]


def test_direct_link_is_recused_automatically(jury):
    j = jury()
    detail = ok(j.officer.post(j.url("/membres"), {"userId": str(j.scholar_user.id), "college": "PROGRAMME"}, format="json"), 201)
    assert any(r["reason"].startswith("Lien direct") for r in detail["dossiers"][0]["recusals"])


def test_scoring_rules(jury):
    j = jury()
    advance(j, "evaluating")
    url = f"{API}/jurys/dossiers/{j.dossier_id}/notes"
    c = j.clients["REFERENT_SCIENTIFIQUE"]
    assert c.post(url, {"scores": SCORES[:2]}, format="json").status_code == 400
    assert c.post(url, {"scores": SCORES + [SCORES[0]]}, format="json").status_code == 400
    bad = [dict(s, value=25) if i == 0 else s for i, s in enumerate(SCORES)]
    assert c.post(url, {"scores": bad}, format="json").status_code == 400
    data = ok(c.post(url, {"scores": SCORES, "comment": "Bon"}, format="json"), 201)
    assert data["myEvaluation"]["total"] == "16" and data["canScore"] is False
    assert c.post(url, {"scores": SCORES}, format="json").status_code == 409
    response = j.clients["REGULATEUR"].post(url, {"scores": SCORES}, format="json")
    assert response.status_code == 403  # voix consultative
    assert Score.objects.filter(evaluation__member_id=j.members["REFERENT_SCIENTIFIQUE"]).count() == 5
    member_view = ok(c.get(j.member_url("R")))
    assert member_view["dossiers"][0]["myEvaluation"]["scores"][0] == {"criterion": "qualite_scientifique", "value": 16}


def test_scores_refused_before_evaluation_opens(jury):
    j = jury()
    advance(j, "convoked")
    prepare_member(j, "REFERENT_SCIENTIFIQUE")
    response = j.clients["REFERENT_SCIENTIFIQUE"].post(f"{API}/jurys/dossiers/{j.dossier_id}/notes", {"scores": SCORES}, format="json")
    assert response.status_code == 409


# --- Deliberation, PV, publication --------------------------------------------------------------------------------------


def test_decision_requires_quorum_and_valid_outcome(jury):
    j = jury()
    advance(j, "evaluating")
    url = f"{API}/suivi-jurys/dossiers/{j.dossier_id}/deliberation"
    body = {"outcome": "EMBAUCHE", "motivation": "Embauche proposée par l'entreprise."}
    assert "Quorum" in j.officer.post(url, body, format="json").json()["error"]["message"]
    ok(j.clients["REFERENT_SCIENTIFIQUE"].post(f"{API}/jurys/dossiers/{j.dossier_id}/notes", {"scores": SCORES}, format="json"), 201)
    ok(j.clients["INVESTISSEUR"].post(f"{API}/jurys/dossiers/{j.dossier_id}/notes", {"scores": SCORES}, format="json"), 201)
    assert j.officer.post(url, {"outcome": "ADMIS", "motivation": "Admis au bootcamp."}, format="json").status_code == 400
    assert j.officer.post(url, {"outcome": "EMBAUCHE", "motivation": ""}, format="json").status_code == 400
    detail = ok(j.officer.post(url, body, format="json"), 201)
    assert detail["dossiers"][0]["decision"]["average"] == "16"
    assert j.officer.post(url, body, format="json").status_code == 409
    response = j.clients["ENTREPRISE_PARTENAIRE"].post(f"{API}/jurys/dossiers/{j.dossier_id}/notes", {"scores": SCORES}, format="json")
    assert response.status_code == 409  # deliberation close


def test_minutes_require_every_decision(jury):
    j = jury()
    advance(j, "scored")
    assert j.officer.post(j.url("/pv")).status_code == 409
    advance_decision = {"outcome": "BOOTCAMP", "motivation": "Renforcement nécessaire."}
    ok(j.officer.post(f"{API}/suivi-jurys/dossiers/{j.dossier_id}/deliberation", advance_decision, format="json"), 201)
    detail = ok(j.officer.post(j.url("/pv")), 201)
    minutes = detail["minutes"]
    assert detail["status"] == "PV_EN_SIGNATURE" and len(minutes["contentHash"]) == 64
    assert minutes["content"]["dossiers"][0]["decision"] == "BOOTCAMP"
    assert len(minutes["requiredSigners"]) == 5  # l'officier qui prepare n'est pas membre
    assert j.officer.post(j.url("/pv")).status_code == 409
    pdf = j.officer.get(j.url("/pv/fichier"))
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")


def test_minutes_are_append_only_at_database_level(jury):
    j = jury()
    advance(j, "minutes")
    minutes = Minutes.objects.get(session_id=j.session_id)
    for sql in ("UPDATE juries_minutes SET content_hash = 'x' WHERE id = %s", "DELETE FROM juries_minutes WHERE id = %s"):
        with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
            cursor.execute(sql, [minutes.id])
    for model in (Evaluation, Score, ConflictDeclaration, Acknowledgement):
        row = model.objects.first()
        with pytest.raises(DatabaseError), transaction.atomic():
            model.objects.filter(id=row.id).delete()


def test_preparer_cannot_sign_and_hash_must_match(jury):
    j = jury()
    # Le representant du Programme prepare lui-meme le PV : il ne peut pas le signer.
    advance(j, "decided")
    programme = j.users["PROGRAMME"]
    programme.roles.create(role="JURY_OFFICER")
    programme.mfa_enabled = True
    programme.save(update_fields=["mfa_enabled"])
    preparer = client_for(programme)
    detail = ok(preparer.post(j.url("/pv")), 201)
    hash_ = detail["minutes"]["contentHash"]
    assert len(detail["minutes"]["requiredSigners"]) == 4
    response = preparer.post(j.member_url("P", "/pv/signature"), {"contentHash": hash_}, format="json")
    assert response.status_code == 403
    assert ok(preparer.get(j.member_url("P")))["minutes"]["canSign"] is False
    c = j.clients["INVESTISSEUR"]
    assert c.post(j.member_url("I", "/pv/signature"), {"contentHash": "0" * 64}, format="json").status_code == 409
    view = ok(c.post(j.member_url("I", "/pv/signature"), {"contentHash": hash_}, format="json"))
    assert view["minutes"]["mySignatureAt"] and view["minutes"]["canSign"] is False
    assert c.post(j.member_url("I", "/pv/signature"), {"contentHash": hash_}, format="json").status_code == 409
    signature = MinutesSignature.objects.get(member_id=j.members["INVESTISSEUR"])
    assert signature.signed_hash == hash_ and signature.signed_at is not None and signature.signer_id == j.users["INVESTISSEUR"].id
    assert any("signature" in a for a in j.detail()["alerts"])
    for college in ("REFERENT_SCIENTIFIQUE", "ENTREPRISE_PARTENAIRE", "REGULATEUR"):
        ok(j.clients[college].post(j.member_url(college, "/pv/signature"), {"contentHash": hash_}, format="json"))
    detail = j.detail()
    assert detail["status"] == "PV_SIGNE" and detail["minutes"]["complete"] is True
    assert detail["certification"]["status"] == "A_TRANSMETTRE"
    assert j.clients["INVESTISSEUR"].get(j.member_url("I", "/pv/fichier")).content.startswith(b"%PDF")


def test_publication_records_outcome_and_official_decision(jury, django_capture_on_commit_callbacks):
    j = jury()
    advance(j, "signed")
    assert j.officer.post(j.url("/statut"), {"action": "ANNULER", "reason": "Trop tard"}, format="json").status_code == 409
    with django_capture_on_commit_callbacks(execute=True):
        detail = ok(j.officer.post(j.url("/publication")))
    assert detail["status"] == "PUBLIEE" and detail["publishedAt"]
    follow_up = FollowUp.objects.get(id=j.follow_up.id)
    assert follow_up.outcome == "CREATION_ENTREPRISE" and follow_up.outcome_ref == j.session_id
    assert follow_up.jury_session_ref == j.session_id
    doc = OfficialDocument.objects.get(kind="DECISION_JURY", holder=j.scholar_user)
    assert "création d'entreprise" in doc.object
    assert j.officer.post(j.url("/publication")).status_code == 409


def test_publication_requires_signed_minutes(jury):
    j = jury()
    advance(j, "minutes")
    assert j.officer.post(j.url("/publication")).status_code == 409


def test_certification_tracking(jury, make_user, upload):
    j = jury()
    advance(j, "minutes")
    assert j.officer.put(j.url("/certification"), {"status": "TRANSMIS"}, format="json").status_code == 409
    advance_signatures(j)
    report = upload(j.officer, "rapport-cabinet.pdf", "Rapport du cabinet")
    detail = ok(j.officer.put(j.url("/certification"), {"firm": "Cabinet Exemple", "status": "TRANSMIS", "comment": "Envoyé"}, format="json"))
    assert detail["certification"]["transmittedAt"] and detail["certification"]["firm"] == "Cabinet Exemple"
    other = upload(client_for(make_user("ADMIN")), "autre.pdf", "Autre")
    assert j.officer.put(j.url("/certification"), {"reportDocumentId": other}, format="json").status_code == 404
    detail = ok(j.officer.put(j.url("/certification"), {"status": "CERTIFIE", "reportDocumentId": report}, format="json"))
    cert = detail["certification"]
    assert cert["status"] == "CERTIFIE" and cert["certifiedAt"] and cert["hasReport"] and len(cert["events"]) == 3
    assert j.officer.get(j.url("/certification/rapport")).status_code == 200
    assert j.officer.put(j.url("/certification"), {"status": "EN_COURS"}, format="json").status_code == 409


def advance_signatures(j):
    hash_ = j.detail()["minutes"]["contentHash"]
    for college in j.clients:
        ok(j.clients[college].post(j.member_url(college, "/pv/signature"), {"contentHash": hash_}, format="json"))


def test_certification_overdue_alert(jury):
    j = jury()
    advance(j, "signed")
    Certification.objects.filter(session_id=j.session_id).update(due_date=datetime.date(2020, 1, 1))
    detail = j.detail()
    assert detail["certification"]["overdue"] is True
    assert "Certification des résultats en retard." in detail["alerts"]
    assert any(a["message"].startswith("Certification") for a in ok(j.officer.get(f"{API}/suivi-jurys/apercu"))["alerts"])


def test_cancel_session(jury):
    j = jury()
    advance(j, "convoked")
    assert j.officer.post(j.url("/statut"), {"action": "ANNULER"}, format="json").status_code == 400
    detail = ok(j.officer.post(j.url("/statut"), {"action": "ANNULER", "reason": "Report du calendrier"}, format="json"))
    assert detail["status"] == "ANNULEE"
    assert j.officer.patch(j.url(), {"title": "Autre"}, format="json").status_code == 409
    # Le dossier de suivi redevient disponible pour une autre session.
    other = ok(
        j.officer.post(
            f"{API}/suivi-jurys/sessions",
            {"kind": "JURY_SPECIAL", "title": "Nouvelle session", "scheduledAt": timezone.now().isoformat(), "place": "Lubumbashi"},
            format="json",
        ),
        201,
    )
    available = ok(j.officer.get(f"{API}/suivi-jurys/sessions/{other['id']}/dossiers-disponibles"))
    assert [a["id"] for a in available] == [str(j.follow_up.id)]


def test_dossier_rules(jury):
    j = jury()
    assert ok(j.officer.get(j.url("/dossiers-disponibles"))) == []
    assert j.officer.post(j.url("/dossiers"), {"followUpId": str(j.follow_up.id)}, format="json").status_code == 409
    detail = ok(j.officer.delete(f"{API}/suivi-jurys/dossiers/{j.dossier_id}"))
    assert detail["dossiers"] == []
    assert [a["id"] for a in ok(j.officer.get(j.url("/dossiers-disponibles")))] == [str(j.follow_up.id)]
    ok(j.officer.post(j.url("/dossiers"), {"followUpId": str(j.follow_up.id)}, format="json"), 201)
    assert ok(j.officer.post(j.url("/convocations")))["status"] == "CONVOQUEE"


def test_dossier_with_declaration_cannot_be_removed(jury):
    j = jury()
    advance(j, "convoked")
    prepare_member(j, "INVESTISSEUR", [{"dossierId": "", "nature": ""}][:0])
    ok(j.clients["REFERENT_SCIENTIFIQUE"].post(j.member_url("R", "/accuse-reception")))
    ok(
        j.clients["REFERENT_SCIENTIFIQUE"].post(
            j.member_url("R", "/conflits"),
            {"conflicts": [{"dossierId": j.dossier_id, "nature": "Co-auteur"}], "attestation": True},
            format="json",
        )
    )
    assert j.officer.delete(f"{API}/suivi-jurys/dossiers/{j.dossier_id}").status_code == 409


def test_open_evaluation_requires_convocation(jury):
    j = jury()
    assert j.officer.post(j.url("/statut"), {"action": "OUVRIR_EVALUATION"}, format="json").status_code == 409


def test_voters_constant_matches_fixture():
    assert len(VOTERS) == 4
