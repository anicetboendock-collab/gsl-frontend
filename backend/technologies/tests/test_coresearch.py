"""Guichet Co-Research & Tech Transfer : binome d'innovation, regle des 51 / 49, etapes, droits, historique."""
import pytest
from django.db import DatabaseError, IntegrityError, transaction

from core.models import AuditLog
from notifications.models import Notification
from problems.models import Problem
from problems.tests.helpers import client_for, make_account, make_guichet
from technologies import services as tech_services
from technologies.coresearch import capital_errors
from technologies.models import Binome, BinomeEvent

pytestmark = pytest.mark.django_db

TECH = {
    "title": "Rechargement laser des pieces d'usure",
    "description": "Procede de rechargement laser de pieces d'usure de broyeurs, exploite depuis 2019 dans trois mines.",
    "trl": 9,
    "applications": "Revetements de broyeurs a boulets.",
    "sectors": ["MINES_METALLURGIE"],
    "industrial_references": "Mine de cuivre andine, 2019-2026.",
    "patent_status": "GRANTED",
    "patent_number": "PE 2019-000123",
    "licence_conditions": "Licence par territoire, redevance sur le chiffre d'affaires.",
}
CAPITAL = {
    "candidateShare": "41",
    "localCoowner": "FONDS_RD",
    "localCoownerShare": "10",
    "foreignShare": "49",
    "management": "BOTH",
    "contributionType": "EXCLUSIVE_LICENCE",
}


@pytest.fixture
def world():
    admin_user = make_account("ADMIN")
    holder = make_account("TECH_HOLDER", full_name="Ana Quispe")
    tech_services.accept_nda(holder.id, version=tech_services.current_nda().version, signature_name="Ana Quispe")
    tech = tech_services.create_draft(holder.id, TECH)
    tech_services.submit(holder.id, tech["id"])
    company = make_account("COMPANY")
    problem = Problem.objects.create(
        company=company.company_profile,
        guichet=make_guichet("GCL-MVCS"),
        title="Fabrication locale des pieces d'usure",
        description="Pieces d'usure importees avec de longs delais.",
        challenge="Identifier les pieces fabricables localement.",
        status="PUBLISHED",
        is_anonymous=True,
    )
    tech_services.admin_add_match(admin_user.id, tech["id"], problem.id, "Le rechargement laser repond au besoin.")
    tech_services.admin_publish_report(admin_user.id, tech["id"], "Votre technologie correspond a un verrou du Lualaba.")
    candidate = make_account("RESEARCHER", full_name="Grace Mbuyi")
    return {
        "admin": client_for(admin_user),
        "holder": client_for(holder),
        "holder_user": holder,
        "candidate": client_for(candidate),
        "candidate_user": candidate,
        "company": company,
        "tech_id": tech["id"],
        "problem": problem,
    }


def _create(w, candidate=None):
    return w["admin"].post(
        "/api/v1/admin/co-research/binomes",
        {"technologyId": w["tech_id"], "problemId": str(w["problem"].id), "candidateId": str((candidate or w["candidate_user"]).id)},
        format="json",
    )


def _patch(w, bid, body):
    return w["admin"].patch(f"/api/v1/admin/co-research/binomes/{bid}", body, format="json")


def _advance(w, bid):
    return w["admin"].post(f"/api/v1/admin/co-research/binomes/{bid}/transition", {"action": "ADVANCE"}, format="json")


def test_capital_rule_51_49():
    assert capital_errors(51, "NONE", 0, 49) == []
    assert capital_errors(41, "FONDS_RD", 10, 49) == []
    assert capital_errors(100, "NONE", 0, 0, "EXCLUSIVE_LICENCE") == []
    assert any("49 %" in e for e in capital_errors(50, "NONE", 0, 50))
    assert any("51 %" in e for e in capital_errors(50, "NONE", 0, 50))
    assert any("100 %" in e for e in capital_errors(51, "NONE", 0, 40))
    assert capital_errors(0, "INCUBATOR", 51, 49)  # le membre congolais doit detenir une part
    assert capital_errors(51, "NONE", 5, 44)  # part de coproprietaire sans coproprietaire
    assert capital_errors(51, "INCUBATOR", 0, 49)
    assert capital_errors(100, "NONE", 0, 0, "INDUSTRY_CONTRIBUTION")  # apport en industrie sans part etrangere


def test_capital_validation_via_api_and_database(world):
    w = world
    bid = _create(w).json()["data"]["id"]
    refused = _patch(w, bid, {"capital": {**CAPITAL, "candidateShare": "40", "foreignShare": "50"}})
    assert refused.status_code == 400 and "49 %" in refused.json()["error"]["message"]
    assert _patch(w, bid, {"capital": {**CAPITAL, "foreignShare": "40"}}).status_code == 400
    incomplete = _patch(w, bid, {"capital": {"candidateShare": "51", "foreignShare": "49"}})
    assert incomplete.status_code == 400
    ok = _patch(w, bid, {"capital": CAPITAL})
    assert ok.status_code == 200
    work = ok.json()["data"]["work"]
    assert (work["candidateShare"], work["localCoownerShare"], work["foreignShare"]) == ("41", "10", "49")
    assert work["capitalValidatedAt"]
    # La base refuse elle aussi une repartition non conforme.
    with pytest.raises(IntegrityError), transaction.atomic():
        Binome.objects.filter(id=bid).update(candidate_share=31, foreign_share=59)


def test_create_rules(world, django_capture_on_commit_callbacks):
    w = world
    assert w["holder"].post("/api/v1/admin/co-research/binomes", {}, format="json").status_code == 403
    # Membre congolais : etudiant ou chercheur seulement.
    other_holder = make_account("TECH_HOLDER")
    assert _create(w, candidate=other_holder).status_code == 400
    # Verrou hors des rapprochements de la technologie.
    w2 = {**w, "problem": Problem.objects.create(
        company=w["company"].company_profile, guichet=w["problem"].guichet, title="Autre", description="d" * 30,
        challenge="c" * 30, status="PUBLISHED",
    )}
    assert _create(w2).status_code == 400
    with django_capture_on_commit_callbacks(execute=True):
        created = _create(w)
    assert created.status_code == 201
    data = created.json()["data"]
    assert data["step"] == "MATCHING" and data["status"] == "ACTIVE" and data["reference"].startswith("COR-")
    # L'administration voit le nom reel de l'entreprise d'un verrou anonyme.
    assert data["problem"]["company"]["name"] != "Entreprise confidentielle"
    # Un seul binome en cours par membre congolais.
    assert _create(w).status_code == 409
    # Les deux membres sont notifies.
    assert Notification.objects.filter(user_id=w["holder_user"].id, metadata__link="/detenteur/binome").exists()
    assert Notification.objects.filter(user_id=w["candidate_user"].id, metadata__link="/chercheur/binome").exists()


def test_technology_not_matched_or_nda_outdated_refused(world):
    w = world
    admin = w["admin"]
    admin.post(
        "/api/v1/admin/accords-confidentialite",
        {"title": "Accord de confidentialite v2", "body": "Nouveau texte de l'accord. " * 5},
        format="json",
    )
    refused = _create(w)
    assert refused.status_code == 409 and "accord de confidentialité" in refused.json()["error"]["message"]


def test_member_isolation_and_confidentiality(world):
    w = world
    bid = _create(w).json()["data"]["id"]
    _patch(w, bid, {"capital": CAPITAL})
    # Avant l'engagement, le membre congolais ne voit ni la technologie ni le detenteur.
    locked = w["candidate"].get(f"/api/v1/co-research/binomes/{bid}").json()["data"]
    assert locked["confidentialityRequired"] is True
    assert locked["technology"] is None and locked["holder"] is None and locked["work"] is None
    listing = w["candidate"].get("/api/v1/co-research/binomes").json()["data"]
    assert listing[0]["technologyTitle"] is None and listing[0]["holder"] is None
    # Le detenteur ne recoit pas encore l'adresse du membre congolais.
    seen = w["holder"].get(f"/api/v1/co-research/binomes/{bid}").json()["data"]
    assert seen["viewer"] == "holder" and seen["candidate"]["email"] is None
    assert "selectionNote" not in seen

    # Le detenteur ne signe pas a la place du membre congolais.
    sign = {"signatureName": "Grace Mbuyi", "accept": True}
    assert w["holder"].post(f"/api/v1/co-research/binomes/{bid}/confidentialite", sign, format="json").status_code == 404
    signed = w["candidate"].post(f"/api/v1/co-research/binomes/{bid}/confidentialite", sign, format="json")
    assert signed.status_code == 200
    data = signed.json()["data"]
    assert data["confidentialityRequired"] is False and data["technology"]["title"] == TECH["title"]
    # Resume seulement : jamais la description ni les conditions de licence.
    assert set(data["technology"]) == {"id", "reference", "title", "trl", "sectors", "patentStatus"}
    # Verrou anonyme : « Entreprise confidentielle » pour les membres.
    assert data["problem"]["company"]["name"] == "Entreprise confidentielle"
    assert w["holder"].get(f"/api/v1/co-research/binomes/{bid}").json()["data"]["candidate"]["email"]

    # Un tiers (autre chercheur, autre detenteur) ne voit rien.
    for role in ("RESEARCHER", "TECH_HOLDER", "STUDENT"):
        outsider = client_for(make_account(role))
        assert outsider.get(f"/api/v1/co-research/binomes/{bid}").status_code == 404
        assert outsider.get("/api/v1/co-research/binomes").json()["data"] == []
    # Les membres n'ont pas acces a l'administration ; une entreprise n'a pas la permission membre.
    assert w["candidate"].get(f"/api/v1/admin/co-research/binomes/{bid}").status_code == 403
    assert client_for(w["company"]).get("/api/v1/co-research/binomes").status_code == 403


def test_step_transitions_and_gates(world, django_capture_on_commit_callbacks):
    w = world
    bid = _create(w).json()["data"]["id"]
    blocked = _advance(w, bid)
    assert blocked.status_code == 409 and "Engagement de confidentialité" in blocked.json()["error"]["message"]
    w["candidate"].post(f"/api/v1/co-research/binomes/{bid}/confidentialite", {"signatureName": "Grace", "accept": True}, format="json")
    _patch(w, bid, {"immersion": {"immersionLocation": "Bootcamp de Kinshasa", "immersionStartDate": "2026-10-01"}})
    assert _advance(w, bid).json()["data"]["step"] == "IMMERSION"

    # Etape 3 -> 4 : memoire remis, capital conforme, plan de 12 a 24 mois avec un jalon.
    assert _advance(w, bid).status_code == 409
    assert _patch(w, bid, {"plan": {"planDurationMonths": 30}}).status_code == 400
    assert _patch(w, bid, {"plan": {"planDurationMonths": 18, "planStartDate": "2026-10-01"}}).status_code == 200
    ms_url = f"/api/v1/admin/co-research/binomes/{bid}/jalons"
    assert w["admin"].post(ms_url, {"title": "Hors plan", "month": 20}, format="json").status_code == 400
    added = w["admin"].post(ms_url, {"title": "Production autonome", "month": 9}, format="json")
    assert added.status_code == 200
    milestone_id = added.json()["data"]["milestones"][0]["id"]
    done = w["admin"].patch(f"{ms_url}/{milestone_id}", {"status": "DONE"}, format="json").json()["data"]["milestones"][0]
    assert done["status"] == "DONE" and done["completedOn"]
    assert _patch(w, bid, {"plan": {"planDurationMonths": 12}}).status_code == 200
    _patch(w, bid, {"capital": CAPITAL, "immersion": {"memoirTitle": "Memoire applique", "memoirStatus": "SUBMITTED"}})
    assert _advance(w, bid).json()["data"]["step"] == "PME_CREATION"

    # Etape 4 -> 5 : PME immatriculee et bourse dans les bornes.
    grant = {"grantStatus": "GRANTED", "grantAmountUsd": "12000", "grantDecidedOn": "2026-10-20"}
    assert _patch(w, bid, {"grant": grant}).status_code == 400
    assert _patch(w, bid, {"grant": {**grant, "grantAmountUsd": "1000"}}).status_code == 400
    # Bornes parametrables.
    cfg = w["admin"].put(
        "/api/v1/admin/co-research/parametres", {"bourseMinUsd": "2500", "bourseMaxUsd": "15000"}, format="json"
    ).json()["data"]
    assert cfg["bourseMaxUsd"] == "15000" and cfg["bourseBoundsConfirmed"] is False
    with django_capture_on_commit_callbacks(execute=True):
        assert _patch(w, bid, {"grant": grant}).status_code == 200
    assert Notification.objects.filter(user_id=w["candidate_user"].id, title="Bourse de R&D octroyée").exists()
    assert _advance(w, bid).status_code == 409
    pme = {"pmeName": "Laser Kivu SARL", "pmeRccm": "CD/LSH/RCCM/26-B-001", "pmeNif": "A2600001", "pmeArsp": "ARSP-001",
           "pmeRegisteredOn": "2026-10-25"}
    _patch(w, bid, {"pme": pme})
    assert _advance(w, bid).json()["data"]["step"] == "SUBCONTRACTING"

    # Escompte : seulement apres un contrat signe ; achevement du parcours.
    assert _patch(w, bid, {"contract": {"cashflowStatus": "REFERRED"}}).status_code == 400
    _patch(w, bid, {"contract": {"contractPrincipal": "Nzuri Cuivre", "contractReference": "ST-2026-01",
                                 "contractSignedOn": "2026-10-27", "cashflowStatus": "ELIGIBLE"}})
    completed = _advance(w, bid).json()["data"]
    assert completed["status"] == "COMPLETED" and completed["closedAt"]
    # Clos : plus rien n'est modifiable.
    assert _patch(w, bid, {"pme": {"pmeName": "Autre"}}).status_code == 409
    assert _advance(w, bid).status_code == 409


def test_abandon_comment_history_and_audit(world):
    w = world
    bid = _create(w).json()["data"]["id"]
    url = f"/api/v1/admin/co-research/binomes/{bid}/transition"
    assert w["admin"].post(url, {"action": "ABANDON"}, format="json").status_code == 400
    assert w["admin"].post(url, {"action": "COMMENT", "comment": "Bienvenue dans le binome."}, format="json").status_code == 200
    package = _patch(w, bid, {"welcomePackage": [{"key": "VISA", "status": "IN_PROGRESS", "note": "Dossier depose."}]})
    visa = next(i for i in package.json()["data"]["welcomePackage"] if i["key"] == "VISA")
    assert visa["status"] == "IN_PROGRESS"
    abandoned = w["admin"].post(url, {"action": "ABANDON", "comment": "Retrait du chercheur etranger."}, format="json")
    assert abandoned.json()["data"]["status"] == "ABANDONED"
    # Le membre congolais peut rejoindre un autre binome.
    assert _create(w).status_code == 201

    events = BinomeEvent.objects.filter(binome_id=bid)
    assert [e.kind for e in events] == ["created", "comment", "update_welcome_package", "abandoned"]
    # Historique en ajout seul.
    with pytest.raises(DatabaseError), transaction.atomic():
        events.update(message="modifie")
    with pytest.raises(DatabaseError), transaction.atomic():
        BinomeEvent.objects.filter(id=events[0].id).delete()
    actions = set(AuditLog.objects.filter(resource_type="Binome", resource_id=bid).values_list("action", flat=True))
    assert {"coresearch.create", "coresearch.comment", "coresearch.update_welcome_package", "coresearch.abandon"} <= actions
    # Les agents du Guichet ne sont pas nommes aupres des membres.
    seen = w["holder"].get(f"/api/v1/co-research/binomes/{bid}").json()["data"]
    assert {e["actorLabel"] for e in seen["events"]} == {"Guichet international"}


def test_candidate_search(world):
    w = world
    make_account("STUDENT", full_name="Patrick Ilunga")
    make_account("COMPANY", full_name="Patrick Entreprise")
    found = w["admin"].get("/api/v1/admin/co-research/candidats?q=patrick").json()["data"]
    assert [c["fullName"] for c in found] == ["Patrick Ilunga"] and found[0]["space"] == "etudiant"
    _create(w)
    busy = w["admin"].get("/api/v1/admin/co-research/candidats?q=grace").json()["data"]
    assert busy[0]["hasActiveBinome"] is True
