from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from arbitrage.models import EvaluatedEntity, Evaluation, GridTemplate, PlatformSetting
from arbitrage.tests.conftest import SAMPLE, scores_payload
from core.audit import verify_chain
from core.models import AuditLog

pytestmark = pytest.mark.django_db
API = "/api/v1/arbitrage"


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


def test_referentials_expose_the_five_grids_with_their_criteria(actor):
    c, _ = actor("SME")
    grids = {g["code"]: g for g in ok(c.get(f"{API}/grilles"))}
    assert set(grids) == {"IVP", "PCL", "IAC", "IIAC", "SIC"}
    pcl_refs = [cr["ref"] for p in grids["PCL"]["pillars"] for cr in p["criteria"]]
    assert "PCL3.2" in pcl_refs and len(pcl_refs) == 17
    locks = {cr["ref"] for p in grids["IIAC"]["pillars"] for cr in p["criteria"] if cr["isLock"]}
    assert locks == {"AC1.1", "AC3.2"}
    assert grids["IVP"]["pillarMinimums"] == {"P2": 15}  # veto social, classeur IVP-PME v3 (D57)
    assert ok(c.get(f"{API}/seuils"))["active"]["iiacRejectBelow"] == "35"


def test_full_lso_journey_from_scoring_to_decision_document(actor, scored, django_capture_on_commit_callbacks):
    principal_c, principal = actor("PRINCIPAL")
    regulator_c, _ = actor("REGULATOR")

    entity = ok(principal_c.post(f"{API}/entites", {"name": "Kamoto Mining SA", "rccm": "CD/KZI/26-B-7"}, format="json"), 201)
    assert entity["kind"] == "PRINCIPAL"

    # PCL auto-declare par le donneur d'ordre.
    pcl = ok(principal_c.post(f"{API}/evaluations", {"entityId": entity["id"], "gridCode": "PCL", "period": "2026"}, format="json"), 201)
    ok(principal_c.patch(f"{API}/evaluations/{pcl['id']}", scores_payload("PCL"), format="json"))
    pcl = ok(principal_c.post(f"{API}/evaluations/{pcl['id']}/soumettre"))
    assert pcl["totalScore"] == "94" and pcl["sumproductChecksum"] == "2009" and pcl["classification"] == "A"

    # L'IIAC n'est jamais saisi par l'entite evaluee.
    refused = principal_c.post(f"{API}/evaluations", {"entityId": entity["id"], "gridCode": "IIAC", "period": "2026"}, format="json")
    assert refused.status_code == 403
    iiac = ok(regulator_c.post(f"{API}/evaluations", {"entityId": entity["id"], "gridCode": "IIAC", "period": "2026"}, format="json"), 201)
    ok(regulator_c.patch(f"{API}/evaluations/{iiac['id']}", scores_payload("IIAC"), format="json"))
    assert ok(regulator_c.post(f"{API}/evaluations/{iiac['id']}/soumettre"))["totalScore"] == "100"

    # Le donneur d'ordre ne valide pas ses propres evaluations.
    assert principal_c.post(f"{API}/evaluations/{pcl['id']}/valider").status_code == 403
    ok(regulator_c.post(f"{API}/evaluations/{pcl['id']}/valider"))
    ok(regulator_c.post(f"{API}/evaluations/{iiac['id']}/valider"))

    # IAC issu d'une campagne recevable (voir collecte) : cree ici directement.
    scored(EvaluatedEntity.objects.get(id=entity["id"]), "IAC")

    with django_capture_on_commit_callbacks(execute=True):
        decision = ok(regulator_c.post(f"{API}/entites/{entity['id']}/decisions", {"period": "2026"}, format="json"), 201)
    assert decision["outcome"] == "LICENSED"
    assert decision["lsoScore"] == "89" and decision["classification"] == "A"  # 0,5 × 94 + 0,5 × 84
    assert decision["integrityGate"] == "CLEARED" and decision["locks"] == []
    assert [a["label"] for a in decision["axes"]][-1] == "Ensemble"
    assert decision["axes"][-1]["pclPercent"] == "94.00" and decision["axes"][-1]["iacPercent"] == "84.00"

    link = ok(principal_c.post(f"{API}/decisions/{decision['id']}/document"))
    pdf = principal_c.get(link["url"])
    assert pdf.status_code == 200 and b"".join(pdf.streaming_content if pdf.streaming else [pdf.content]).startswith(b"%PDF")
    # Le compte a lecture globale lit aussi le document ; un autre donneur d'ordre ne voit meme pas la decision.
    assert regulator_c.get(ok(regulator_c.post(f"{API}/decisions/{decision['id']}/document"))["url"]).status_code == 200
    other_c, _ = actor("PRINCIPAL")
    assert other_c.get(f"{API}/decisions/{decision['id']}").status_code == 404

    # Rien n'est public tant que la decision n'est pas publiee a l'index (empreinte ou numero : meme reponse).
    assert principal_c.get(f"{API}/verification/{decision['contentHash']}").status_code == 404
    assert ok(principal_c.get(f"{API}/decisions/{decision['id']}"))["stage"] == "DRAFT"


def test_submitted_scores_are_immutable_and_revisions_are_chained(actor):
    c, _ = actor("SME")
    entity = ok(c.post(f"{API}/entites", {"name": "Lualaba Services SARL"}, format="json"), 201)
    ev = ok(c.post(f"{API}/evaluations", {"entityId": entity["id"], "gridCode": "IVP", "period": "2026"}, format="json"), 201)
    ok(c.patch(f"{API}/evaluations/{ev['id']}", scores_payload("IVP"), format="json"))
    submitted = ok(c.post(f"{API}/evaluations/{ev['id']}/soumettre"))
    assert submitted["totalScore"] == "94" and submitted["sumproductChecksum"] == "1991"

    assert c.patch(f"{API}/evaluations/{ev['id']}", scores_payload("IVP"), format="json").status_code == 409
    assert c.post(f"{API}/evaluations/{ev['id']}/reviser", {"reason": "court"}, format="json").status_code == 400
    revision = ok(
        c.post(f"{API}/evaluations/{ev['id']}/reviser", {"reason": "Correction du taux de sous-traitance locale."}, format="json"), 201
    )
    assert revision["revisionOfId"] == ev["id"] and revision["status"] == "DRAFT"

    original = Evaluation.objects.get(id=ev["id"])
    assert original.content_hash == submitted["contentHash"] and original.status == "SUBMITTED"
    assert AuditLog.objects.filter(action="arbitrage.evaluation_revised", resource_id=revision["id"]).exists()
    assert verify_chain() == (True, None)


def test_out_of_scale_score_and_foreign_grid_are_refused(actor):
    c, _ = actor("SME")
    entity = ok(c.post(f"{API}/entites", {"name": "PME Kolwezi"}, format="json"), 201)
    # Une PME ne declare pas un PCL (grille du donneur d'ordre).
    assert c.post(f"{API}/evaluations", {"entityId": entity["id"], "gridCode": "PCL", "period": "2026"}, format="json").status_code == 403
    ev = ok(c.post(f"{API}/evaluations", {"entityId": entity["id"], "gridCode": "IVP", "period": "2026"}, format="json"), 201)
    bad = c.patch(f"{API}/evaluations/{ev['id']}", {"scores": {"P1.1": {"score": 99}}}, format="json")
    assert bad.status_code == 400 and "hors bareme" in bad.json()["error"]["message"]
    assert c.post(f"{API}/evaluations/{ev['id']}/soumettre").status_code == 400  # notes manquantes


def test_iiac_breaker_rejects_and_blocks_the_entity(actor, entity_of, scored):
    regulator_c, _ = actor("REGULATOR")
    principal_c, principal = actor("PRINCIPAL")
    entity = entity_of(principal)
    scored(entity, "IIAC", AC1_1=0)  # prete-nom : clause verrou
    scored(entity, "PCL")
    decision = ok(regulator_c.post(f"{API}/entites/{entity.id}/decisions", {"period": "2026"}, format="json"), 201)
    assert decision["outcome"] == "INTEGRITY_REJECTED" and decision["classification"] == "D"
    assert [lock["code"] for lock in decision["locks"]] == ["DISJONCTEUR_IIAC"]
    entity.refresh_from_db()
    assert entity.is_blocked
    # Entite bloquee : aucune nouvelle evaluation possible.
    blocked = principal_c.post(f"{API}/evaluations", {"entityId": str(entity.id), "gridCode": "PCL", "period": "2027"}, format="json")
    assert blocked.status_code == 409


def test_discordance_and_community_veto(actor, entity_of, scored):
    regulator_c, _ = actor("REGULATOR")
    _, principal = actor("PRINCIPAL")
    entity = entity_of(principal)
    scored(entity, "IIAC")
    scored(entity, "PCL")  # 94
    # IAC a 30 : veto communautaire (< 35) et discordance (94 − 30 >= 30).
    low = {ref.replace(".", "_"): 0 for ref in SAMPLE["IAC"] if ref[:3] in {"AC1", "AC2", "AC3", "AC4"}}
    iac = scored(entity, "IAC", **low)
    assert iac.total_score < 35
    decision = ok(regulator_c.post(f"{API}/entites/{entity.id}/decisions", {"period": "2026"}, format="json"), 201)
    assert decision["outcome"] == "COMMUNITY_VETO"
    assert {lock["code"] for lock in decision["locks"]} == {"VETO_COMMUNAUTAIRE", "DISCORDANCE"}


def test_auditor_invitation_rules(actor, entity_of, scored):
    principal_c, principal = actor("PRINCIPAL")
    regulator_c, _ = actor("REGULATOR")
    auditor_c, auditor = actor("AUDITOR")
    entity = entity_of(principal)
    payload = {"auditorId": str(auditor.id), "entityId": str(entity.id), "mission": "Audit forensic des marches 2026", "days": 10}

    # MoU §13.1 : jamais depuis un compte d'entreprise.
    assert principal_c.post(f"{API}/auditeurs/invitations", payload, format="json").status_code == 403
    assert auditor_c.get(f"{API}/entites/{entity.id}").status_code == 404

    invitation = ok(regulator_c.post(f"{API}/auditeurs/invitations", payload, format="json"), 201)
    assert ok(auditor_c.get(f"{API}/entites/{entity.id}"))["name"] == entity.name

    evaluation = scored(entity, "PCL")
    Evaluation.objects.filter(id=evaluation.id).update(status="SUBMITTED")
    cert = ok(
        auditor_c.post(
            f"{API}/evaluations/{evaluation.id}/avis-audit",
            {"opinion": "CONFORME_AVEC_RESERVES", "report": "Pieces probantes verifiees, reserve sur PCL2.3."},
            format="json",
        ),
        201,
    )
    assert len(cert["signedHash"]) == 64
    assert Evaluation.objects.get(id=evaluation.id).status == "UNDER_AUDIT"

    ok(regulator_c.post(f"{API}/auditeurs/invitations/{invitation['id']}/revoquer"))
    assert auditor_c.get(f"{API}/entites/{entity.id}").status_code == 404


def test_public_index_is_closed_and_the_regulator_role_cannot_publish(client, actor, entity_of, scored):
    """L'ancien interrupteur a disparu : voir test_lso_index.py (double validation, date, repetition)."""
    admin_c, _ = actor("ADMIN")
    regulator_c, _ = actor("REGULATOR")
    _, principal = actor("PRINCIPAL")
    entity = entity_of(principal, name="Ruashi Mining")
    scored(entity, "IIAC")
    scored(entity, "PCL")
    scored(entity, "IAC")
    decision = ok(regulator_c.post(f"{API}/entites/{entity.id}/decisions", {"period": "2026"}, format="json"), 201)

    index = ok(client.get(f"{API}/index"))
    assert index["published"] is False and index["items"] == []
    assert regulator_c.post(f"{API}/decisions/{decision['id']}/publier").status_code == 403
    assert regulator_c.post(f"{API}/index/activation", {"action": "ACTIVATE"}, format="json").status_code == 403
    assert admin_c.post(f"{API}/decisions/{decision['id']}/publier").status_code == 409
    assert not PlatformSetting.objects.filter(key="public_index_enabled").exists()


def test_threshold_and_grid_versions_never_rewrite_history(actor):
    admin_c, _ = actor("ADMIN")
    regulator_c, _ = actor("REGULATOR")
    payload = {
        "classAMin": "85",
        "classBMin": "60",
        "classCMin": "35",
        "iiacRejectBelow": "35",
        "iiacClearFrom": "60",
        "iacVetoBelow": "35",
        "discordanceMinGap": "25",
        "lsoWeightPcl": "0.5",
        "lsoWeightIac": "0.5",
        "rseMaxDelayMonths": 6,
        "rsePclPillar": "P4",
        "rseZeroedPclPillar": "P4",
        "note": "Durcissement du seuil de discordance.",
    }
    assert regulator_c.post(f"{API}/seuils", payload, format="json").status_code == 403
    assert admin_c.post(f"{API}/seuils", {**payload, "lsoWeightIac": "0.6"}, format="json").status_code == 400
    created = ok(admin_c.post(f"{API}/seuils", payload, format="json"), 201)
    assert created["version"] == 2 and created["discordanceMinGap"] == "25"
    assert len(ok(admin_c.get(f"{API}/seuils"))["history"]) == 2

    revised = ok(
        admin_c.post(
            f"{API}/grilles/PCL/versions",
            {"changes": {"PCL1.1": {"label": "Taux de cadres congolais (revise)"}}, "note": "Reformulation validee par l'ARSP."},
            format="json",
        ),
        201,
    )
    # v1 (classeurs initiaux) et v2 (pack v3.1) sont chargees par le referentiel.
    assert revised["version"] == 3
    assert GridTemplate.objects.get(code="PCL", version=2).status == "RETIRED"
    bad = admin_c.post(f"{API}/grilles/PCL/versions", {"changes": {"PCL1.1": {"maxPoints": 9}}, "note": "Ne totalise plus 100."}, format="json")
    assert bad.status_code == 400
    assert GridTemplate.objects.filter(code="PCL").count() == 3


def test_dashboard_is_reserved_to_regulators(actor, entity_of, scored):
    regulator_c, _ = actor("REGULATOR")
    principal_c, principal = actor("PRINCIPAL")
    entity = entity_of(principal, name="Tenke Fungurume")
    scored(entity, "IIAC")
    scored(entity, "PCL")
    scored(entity, "IAC")
    ok(regulator_c.post(f"{API}/entites/{entity.id}/decisions", {"period": "2026"}, format="json"), 201)
    assert principal_c.get(f"{API}/tableau-de-bord").status_code == 403
    board = ok(regulator_c.get(f"{API}/tableau-de-bord"))
    assert board["byClass"] == {"A": 1}
    assert board["indicators"]["decisionDelayMedianDays"] == 0 and board["indicators"]["decisionsWithinTarget"] == 1
    assert board["gapAnalysis"][0] == {
        "entityId": str(entity.id),
        "entityName": "Tenke Fungurume",
        "period": "2026",
        "pcl": "94",
        "iac": "84",
        "gap": "10",
        "outcome": "LICENSED",
        "classification": "A",
        "forensicAuditRequired": False,
    }


def test_rse_overdue_zeroes_the_configured_pcl_pillar(actor, entity_of, scored):
    regulator_c, _ = actor("REGULATOR")
    principal_c, principal = actor("PRINCIPAL")
    entity = entity_of(principal)
    due = (timezone.localdate() - timedelta(days=250)).isoformat()
    ok(principal_c.post(f"{API}/entites/{entity.id}/rse", {"period": "2025", "amountDue": "300000", "dueDate": due}, format="json"), 201)
    scored(entity, "IIAC")
    pcl = scored(entity, "PCL")
    scored(entity, "IAC")
    decision = ok(regulator_c.post(f"{API}/entites/{entity.id}/decisions", {"period": "2026"}, format="json"), 201)
    assert "VERROU_RSE" in {lock["code"] for lock in decision["locks"]}
    assert Decimal(decision["pclScoreEffective"]) == pcl.total_score - Decimal(pcl.pillar_scores["P4"])


def test_contestation_blocks_validation_until_resolved(actor, entity_of, scored):
    regulator_c, _ = actor("REGULATOR")
    principal_c, principal = actor("PRINCIPAL")
    entity = entity_of(principal)
    evaluation = scored(entity, "PCL")
    Evaluation.objects.filter(id=evaluation.id).update(status="SUBMITTED", validated_at=None)

    contestation = ok(
        principal_c.post(f"{API}/evaluations/{evaluation.id}/contester", {"reason": "Piece PCL2.1 mal interpretee."}, format="json"), 201
    )
    assert Evaluation.objects.get(id=evaluation.id).status == "CONTESTED"
    assert regulator_c.post(f"{API}/evaluations/{evaluation.id}/valider").status_code == 409
    assert (
        principal_c.post(
            f"{API}/contestations/{contestation['id']}/trancher", {"accepted": False, "resolution": "Non fonde"}, format="json"
        ).status_code
        == 403
    )

    ok(
        regulator_c.post(
            f"{API}/contestations/{contestation['id']}/trancher", {"accepted": False, "resolution": "Piece conforme."}, format="json"
        )
    )
    again = regulator_c.post(
        f"{API}/contestations/{contestation['id']}/trancher", {"accepted": True, "resolution": "Deja traite"}, format="json"
    )
    assert again.status_code == 409
    assert ok(regulator_c.post(f"{API}/evaluations/{evaluation.id}/valider"))["status"] == "VALIDATED"


def test_accepted_contestation_leads_to_a_revision_that_supersedes_the_original(actor, entity_of, scored):
    regulator_c, _ = actor("REGULATOR")
    principal_c, principal = actor("PRINCIPAL")
    entity = entity_of(principal)
    evaluation = scored(entity, "PCL")
    Evaluation.objects.filter(id=evaluation.id).update(status="SUBMITTED")
    contestation = ok(
        principal_c.post(f"{API}/evaluations/{evaluation.id}/contester", {"reason": "Erreur de saisie sur PCL1.1."}, format="json"), 201
    )
    ok(
        regulator_c.post(
            f"{API}/contestations/{contestation['id']}/trancher", {"accepted": True, "resolution": "Revision autorisee."}, format="json"
        )
    )
    revision = ok(
        principal_c.post(f"{API}/evaluations/{evaluation.id}/reviser", {"reason": "Suite a la contestation acceptee."}, format="json"), 201
    )
    ok(principal_c.patch(f"{API}/evaluations/{revision['id']}", {"scores": {"PCL1.1": {"score": 8}}}, format="json"))
    ok(principal_c.post(f"{API}/evaluations/{revision['id']}/soumettre"))
    ok(regulator_c.post(f"{API}/evaluations/{revision['id']}/valider"))
    assert Evaluation.objects.get(id=evaluation.id).status == "SUPERSEDED"
    assert Evaluation.objects.get(id=revision["id"]).total_score == evaluation.total_score + 1


def test_beneficial_owner_register(actor, entity_of):
    principal_c, principal = actor("PRINCIPAL")
    entity = entity_of(principal)
    owner = {"fullName": "Jean Mbuyi", "nationality": "RDC", "sharePercent": "60", "isPep": False}
    ok(principal_c.post(f"{API}/entites/{entity.id}/beneficiaires", owner, format="json"), 201)
    too_much = principal_c.post(f"{API}/entites/{entity.id}/beneficiaires", {**owner, "sharePercent": "50"}, format="json")
    assert too_much.status_code == 400
    other_c, _ = actor("PRINCIPAL")
    assert other_c.post(f"{API}/entites/{entity.id}/beneficiaires", owner, format="json").status_code == 404
    detail = ok(principal_c.get(f"{API}/entites/{entity.id}"))
    assert [b["fullName"] for b in detail["beneficialOwners"]] == ["Jean Mbuyi"]


def test_entity_kind_follows_the_account_role(actor):
    sme_c, _ = actor("SME")
    assert sme_c.post(f"{API}/entites", {"name": "Fausse Miniere", "kind": "PRINCIPAL"}, format="json").status_code == 403
    surveyor_c, _ = actor("FIELD_SURVEYOR")
    assert surveyor_c.post(f"{API}/entites", {"name": "Brigade"}, format="json").status_code == 403
    assert sme_c.get(f"{API}/entites/pas-un-uuid").status_code == 404


def test_business_days_skip_weekends():
    from datetime import date

    from arbitrage.services import business_days

    assert business_days(date(2026, 10, 2), date(2026, 10, 5)) == 1  # vendredi -> lundi
    assert business_days(date(2026, 10, 5), date(2026, 10, 19)) == 10


def test_work_queues_and_auditor_list(actor, entity_of, scored):
    regulator_c, _ = actor("REGULATOR")
    principal_c, principal = actor("PRINCIPAL")
    _, auditor = actor("AUDITOR")
    entity = entity_of(principal, name="Queue Mining")
    pending = scored(entity, "PCL")
    Evaluation.objects.filter(id=pending.id).update(status="SUBMITTED")
    ok(principal_c.post(f"{API}/evaluations/{pending.id}/contester", {"reason": "Erreur sur le critere PCL1.2."}, format="json"), 201)

    queue = ok(regulator_c.get(f"{API}/evaluations?status=CONTESTED"))
    assert [e["entityName"] for e in queue] == ["Queue Mining"]
    contestations = ok(regulator_c.get(f"{API}/contestations?status=OPEN"))
    assert contestations[0]["entityName"] == "Queue Mining" and contestations[0]["gridCode"] == "PCL"
    other_c, _ = actor("PRINCIPAL")
    assert ok(other_c.get(f"{API}/contestations")) == []

    assert str(auditor.id) in {a["id"] for a in ok(regulator_c.get(f"{API}/auditeurs"))}
    assert principal_c.get(f"{API}/auditeurs").status_code == 403


def test_grid_can_be_read_by_version(actor):
    c, _ = actor("REGULATOR")
    assert ok(c.get(f"{API}/grilles/PCL?version=1"))["version"] == 1
    assert c.get(f"{API}/grilles/PCL?version=99").status_code == 404


def test_audit_trigger_sme_autoblock_and_unblock(actor, entity_of, scored):
    regulator_c, _ = actor("REGULATOR")
    principal_c, principal = actor("PRINCIPAL")
    entity = entity_of(principal)
    pcl = scored(entity, "PCL")
    assert (
        principal_c.post(f"{API}/evaluations/{pcl.id}/audit", {"reason": "Soupcon de sous-traitance fictive."}, format="json").status_code == 403
    )
    audited = ok(regulator_c.post(f"{API}/evaluations/{pcl.id}/audit", {"reason": "Soupcon de sous-traitance fictive."}, format="json"))
    assert audited["status"] == "UNDER_AUDIT"

    sme_c, sme_user = actor("SME")
    sme = entity_of(sme_user, kind="SME")
    iiac = scored(sme, "IIAC", AC1_1=0)
    Evaluation.objects.filter(id=iiac.id).update(status="SUBMITTED", validated_at=None)
    ok(regulator_c.post(f"{API}/evaluations/{iiac.id}/valider"))
    sme.refresh_from_db()
    assert sme.is_blocked and "IIAC" in sme.blocked_reason
    assert regulator_c.post(f"{API}/entites/{sme.id}/debloquer", {"reason": "court"}, format="json").status_code == 400
    ok(regulator_c.post(f"{API}/entites/{sme.id}/debloquer", {"reason": "Nouvel IIAC valide apres audit forensic."}, format="json"))
    sme.refresh_from_db()
    assert not sme.is_blocked


def test_entity_cannot_be_declared_for_another_account(actor):
    """Audit F1 : une PME ne rattache pas une entite (ni ne reecrit le profil entreprise) d'un compte tiers."""
    from accounts.models import CompanyProfile

    sme_c, _ = actor("SME")
    _, victim = actor("PRINCIPAL")
    CompanyProfile.objects.create(user=victim, name="Kamoto Mining SA")
    payload = {"name": "Nom usurpe", "kind": "SME", "ownerId": str(victim.id)}
    assert sme_c.post(f"{API}/entites", payload, format="json").status_code == 403
    assert not EvaluatedEntity.objects.filter(owner=victim).exists()
    assert CompanyProfile.objects.get(user=victim).name == "Kamoto Mining SA"
    admin_c, _ = actor("ADMIN")
    assert ok(admin_c.post(f"{API}/entites", {**payload, "kind": "PRINCIPAL"}, format="json"), 201)["name"] == "Nom usurpe"


def test_arbitrage_routes_are_closed_to_unrelated_roles(actor):
    """Refus par defaut : un role sans permission `arbitrage:*` n'atteint ni les entites ni les evaluations."""
    student_c, _ = actor("STUDENT")
    for url in ("entites", "evaluations", "contestations", "grilles", "seuils", "auditeurs/invitations"):
        assert student_c.get(f"{API}/{url}").status_code == 403, url
    assert student_c.post(f"{API}/entites", {"name": "Intrus SARL"}, format="json").status_code == 403
