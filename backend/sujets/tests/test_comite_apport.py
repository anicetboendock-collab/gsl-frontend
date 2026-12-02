"""
Lot 3a : comite technique, plafond de 20 %, engagement de l'apport, etats Porté / En cours / Soutenu
(GCL-SPEC-VAL-2026-01 §7.4, §7.5, §11.2 scenarios 7, 11 et 14 ; decisions Q5, Q9, Q13).
"""

from __future__ import annotations

import threading
import uuid
from datetime import timedelta
from decimal import Decimal

import pytest
from django.db import DatabaseError, connection, transaction
from django.utils import timezone
from rest_framework.test import APIClient

from applications.models import Application
from core.enums import ApplicationStatus, GuichetStatus
from core.errors import ConflictError, ValidationError
from core.models import AuditLog
from core.permissions import AuthContext
from documents.tests.conftest import make_pdf, object_storage  # noqa: F401 (fixture partagee)
from finance.tests.conftest import mfa_user, rate, world  # noqa: F401 (fixtures partagees du module finance)
from followup.models import Deliverable, EvaluationGrid, FollowUp
from guichets.catalogue import GUICHETS, public_fields
from guichets.models import Guichet
from sujets import apport, comite, history, sync_followup, tasks, workflow
from sujets.models import (
    AlertePlafond,
    ApportEngagement,
    DecisionComite,
    EngagementStatut,
    Evenement,
    Exercice,
    MouvementApport,
    Sujet,
    SujetStatut,
)
from sujets.services import create_version
from sujets.states import phase_for

pytestmark = pytest.mark.django_db
API = "/api/v1"
EM_DASH = "—"


# --- Fabrique ----------------------------------------------------------------------------------------------------------------


def _guichet():
    g = Guichet.objects.filter(code="GCL-MVCS").first()
    if g:
        return g
    for index, entry in enumerate(GUICHETS):
        fields = public_fields(entry, index)
        Guichet.objects.get_or_create(code=fields["code"], defaults={**fields, "status": GuichetStatus.ACTIVE})
    return Guichet.objects.get(code="GCL-MVCS")


def make_sujet(code: str, apport_usd: int = 30000, *, statut=SujetStatut.A_VALIDER, publie_depuis_jours: int = 90) -> Sujet:
    niveau = {20000: "LEGER", 30000: "MOYEN", 50000: "LOURD"}.get(apport_usd, "MOYEN")
    sujet = Sujet.objects.create(
        code=code,
        recueil="R189",
        guichet_code="MVCS",
        guichet=_guichet(),
        nature="PROTOTYPE_PILOTE",
        niveau=niveau,
        apport_usd=apport_usd,
        porteurs_code="MIXTE",
        publie=True,
        phase="PUBLIE",
        publie_le=timezone.now() - timedelta(days=publie_depuis_jours),
    )
    version = create_version(sujet, {"titre": f"Sujet {code}", "verrou": "Verrou", "specifications": "Spécifications"})
    Sujet.objects.filter(id=sujet.id).update(version_courante=version)
    sujet.refresh_from_db()
    if statut != SujetStatut.A_VALIDER:
        force(sujet, statut)
    return sujet


def force(sujet: Sujet, statut: str) -> Sujet:
    """Etat de depart d'un test (sans passer par le circuit du Lot 1) ; une ligne d'historique comme une vraie transition."""
    de = sujet.statut
    Sujet.objects.filter(id=sujet.id).update(statut=statut, phase=phase_for(statut, True))
    sujet.refresh_from_db()
    history.record(sujet, evenement=Evenement.TRANSITION, de_statut=de, motif="test")
    return sujet


def valider(sujet: Sujet, capture) -> Sujet:
    """Vraie transition A_VALIDER -> VALIDATION_RECUE -> VALIDE ; le recepteur du Lot 3a propose l'engagement au commit."""
    with capture(execute=True):
        s = workflow.lock(sujet.code)
        workflow.transition(s, SujetStatut.VALIDATION_RECUE)
        workflow.transition(s, SujetStatut.VALIDE)
    sujet.refresh_from_db()
    return sujet


def auth(user, *roles) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=list(roles) or list(user.roles.values_list("role", flat=True)), mfa_verified=True)


def client_for(user, *roles) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=auth(user, *roles))
    return c


@pytest.fixture
def capture(django_capture_on_commit_callbacks):
    return django_capture_on_commit_callbacks


@pytest.fixture
def people(make_user):
    return {
        "admin": make_user("ADMIN"),
        "finance": make_user("FINANCE_MANAGER"),
        "comite": make_user("TECH_COMMITTEE", full_name="Membre Comité", mfa_enabled=True),
        "comite2": make_user("TECH_COMMITTEE", full_name="Second Membre", mfa_enabled=True),
        "coord": make_user("COORDINATOR"),
        "student": make_user("STUDENT"),
    }


def exercice(admin, enveloppe=50000, annee=2026) -> Exercice:
    return apport.ouvrir_exercice(auth(admin), annee=annee, enveloppe_usd=enveloppe)


def disponible(ex: Exercice) -> Decimal:
    ex.refresh_from_db()
    return apport.situation(ex)["_disponible"]


# --- Enveloppe (Q9) et scenario 7 ----------------------------------------------------------------------------------------------


def test_sans_enveloppe_aucun_financement_possible(people, capture):
    sujet = valider(make_sujet("T-A01"), capture)
    e = ApportEngagement.objects.get(sujet=sujet)
    assert e.statut == EngagementStatut.PROPOSE and e.exercice is None and e.montant == Decimal("30000")
    response = client_for(people["finance"]).post(f"{API}/admin/sujets-apport/engagements/{e.id}/confirmation")
    assert response.status_code == 409 and response.json()["error"]["code"] == "ENVELOPPE_NON_SAISIE"
    sujet.refresh_from_db()
    assert sujet.statut == SujetStatut.VALIDE
    tableau = client_for(people["admin"]).get(f"{API}/admin/sujets-apport").json()["data"]["apport"]
    assert tableau["exercice"] is None and tableau["enveloppeSaisie"] is False
    assert "dans la limite des ressources de l'exercice" in tableau["mention"]


def test_engagement_enveloppe_puis_ouverture_programmee(people, capture):
    """Scenario 7 : engage si l'enveloppe le permet ; sinon « ouverture prévue » et file d'attente."""
    ex = exercice(people["admin"], 50000)
    a = valider(make_sujet("T-B01", 30000), capture)
    ea = ApportEngagement.objects.get(sujet=a)
    with capture(execute=True):
        e, resultat = apport.confirmer(auth(people["finance"]), ea.id)
    a.refresh_from_db()
    assert resultat == "CONFIRME" and a.statut == SujetStatut.OUVERT and a.phase == "FINANCE_OUVERT"
    assert e.date_limite_candidature == timezone.localdate() + timedelta(days=30)
    assert disponible(ex) == Decimal("20000")
    # Le second sujet ne tient plus : la plateforme le programme des la validation (aucune promesse au-dela).
    b = valider(make_sujet("T-B02", 30000), capture)
    eb = ApportEngagement.objects.get(sujet=b)
    assert eb.statut == EngagementStatut.EN_FILE and b.statut == SujetStatut.OUVERTURE_PROGRAMMEE
    with capture(execute=True):
        _, resultat = apport.confirmer(auth(people["finance"]), eb.id)
    b.refresh_from_db()
    assert resultat == "EN_FILE_ENVELOPPE" and b.statut == SujetStatut.OUVERTURE_PROGRAMMEE
    assert disponible(ex) == Decimal("20000")
    # Enveloppe relevee (motif obligatoire) puis file servie par ordre de validation.
    with pytest.raises(ValidationError):
        apport.modifier_exercice(auth(people["admin"]), ex.id, enveloppe_usd=80000)
    apport.modifier_exercice(auth(people["admin"]), ex.id, enveloppe_usd=80000, motif="Avenant à la convention")
    with capture(execute=True):
        ouverts = apport.servir_file(auth(people["finance"]))
    b.refresh_from_db()
    assert [o.sujet.code for o in ouverts] == ["T-B02"] and b.statut == SujetStatut.OUVERT
    assert disponible(ex) == Decimal("20000")
    # L'enveloppe ne descend jamais sous les apports engages.
    response = client_for(people["admin"]).patch(
        f"{API}/admin/sujets-apport/exercices/{ex.id}", {"enveloppeUsd": "50000", "motif": "Réduction"}, format="json"
    )
    assert response.status_code == 409 and response.json()["error"]["code"] == "ENVELOPPE_INSUFFISANTE"


def test_file_par_ordre_de_validation_et_cofinancement(people, capture):
    ex = exercice(people["admin"], 30000)
    premier = valider(make_sujet("T-C01", 30000), capture)
    apport.confirmer(auth(people["finance"]), ApportEngagement.objects.get(sujet=premier).id)
    lourd = valider(make_sujet("T-C02", 50000), capture)
    leger = valider(make_sujet("T-C03", 20000), capture)
    e_lourd, e_leger = ApportEngagement.objects.get(sujet=lourd), ApportEngagement.objects.get(sujet=leger)
    assert e_lourd.statut == e_leger.statut == EngagementStatut.EN_FILE
    apport.modifier_exercice(auth(people["admin"]), ex.id, enveloppe_usd=50000, motif="Avenant")
    # 20 000 USD disponibles : le sujet leger tiendrait, mais le sujet lourd, valide plus tot, passe d'abord.
    _, resultat = apport.confirmer(auth(people["finance"]), e_leger.id)
    assert resultat == "EN_FILE_PRIORITE"
    assert apport.servir_file(auth(people["finance"])) == []
    # Un cofinancement enregistre permet d'ouvrir plus tot : la part cofinancee n'est pas imputee sur l'enveloppe.
    e_lourd = apport.cofinancer(auth(people["finance"]), e_lourd.id, montant_usd=30000, source="Fédération des entreprises")
    assert e_lourd.montant == Decimal("20000")
    with capture(execute=True):
        _, resultat = apport.confirmer(auth(people["finance"]), e_lourd.id)
    lourd.refresh_from_db()
    assert resultat == "CONFIRME" and lourd.statut == SujetStatut.OUVERT
    assert disponible(ex) == Decimal("0")


def test_annulation_libere_le_montant(people, capture, make_user):
    ex = exercice(people["admin"], 30000)
    s = valider(make_sujet("T-D01", 30000), capture)
    e = ApportEngagement.objects.get(sujet=s)
    with capture(execute=True):
        apport.confirmer(auth(people["finance"]), e.id)
    assert disponible(ex) == 0
    response = client_for(people["finance"]).post(
        f"{API}/admin/sujets-apport/engagements/{e.id}/annulation", {"motif": "Convention de financement suspendue"}, format="json"
    )
    assert response.status_code == 200, response.content
    s.refresh_from_db()
    assert s.statut == SujetStatut.VALIDE and disponible(ex) == Decimal("30000")
    assert not ApportEngagement.objects.filter(sujet=s, statut=EngagementStatut.PROPOSE).exists()  # pas de re-proposition automatique
    # Nouvel engagement, puis une candidature deposee : l'annulation est refusee.
    e2 = apport.proposer_manuel(auth(people["finance"]), s.code)
    with capture(execute=True):
        apport.confirmer(auth(people["finance"]), e2.id)
    Application.objects.create(user=make_user("STUDENT"), guichet=s.guichet, sujet=s, status=ApplicationStatus.SUBMITTED)
    with pytest.raises(ConflictError) as exc:
        apport.annuler(auth(people["finance"]), e2.id, motif="Tentative après dépôt")
    assert "candidatures" in str(exc.value)


@pytest.mark.django_db(transaction=True)
def test_deux_confirmations_concurrentes_ne_depassent_jamais_l_enveloppe(make_user):
    """Verrou de ligne sur l'exercice : deux engagements qui se disputent la derniere tranche de l'enveloppe."""
    admin, finance = make_user("ADMIN"), make_user("FINANCE_MANAGER")
    sujets = [make_sujet(f"T-R0{i}", 30000, statut=SujetStatut.VALIDE) for i in (1, 2)]
    engagements = [apport.proposer(s) for s in sujets]
    assert all(e.statut == EngagementStatut.PROPOSE for e in engagements)
    ex = exercice(admin, 30000)
    barrier = threading.Barrier(2)
    results, errors = [], []

    def run(e):
        try:
            barrier.wait(timeout=10)
            results.append(apport.confirmer(auth(finance), e.id)[1])
        except Exception as exc:  # noqa: BLE001
            errors.append(exc)
        finally:
            connection.close()

    threads = [threading.Thread(target=run, args=(e,)) for e in engagements]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=30)
    assert not errors, errors
    assert sorted(results) == ["CONFIRME", "EN_FILE_ENVELOPPE"]
    assert ApportEngagement.objects.filter(statut=EngagementStatut.CONFIRME).count() == 1
    assert Sujet.objects.filter(statut=SujetStatut.OUVERT).count() == 1
    assert Sujet.objects.filter(statut=SujetStatut.OUVERTURE_PROGRAMMEE).count() == 1
    assert apport.situation(ex)["_disponible"] == 0


# --- Pas de double comptage avec le module finance -----------------------------------------------------------------------------


def _expense(line, *, origin="", origin_id=None, amount=10000, status="PAYEE", committed_by):
    from finance.models import Expense

    return Expense.objects.create(
        reference=f"T-{uuid.uuid4().hex[:10]}",
        convention=line.convention,
        budget_line=line,
        nature=line.nature,
        label="Dépense de test",
        origin=origin,
        origin_id=origin_id,
        status=status,
        committed_by=committed_by,
        amount=Decimal(amount),
        currency="USD",
        rate_value=Decimal("2800"),
        rate_date=timezone.localdate(),
        amount_usd=Decimal(amount),
        amount_cdf=Decimal(amount) * 2800,
        amount_convention=Decimal(amount),
    )


def _suivi(sujet, scholar, *, application=None, status="EN_PREPARATION"):
    grid = EvaluationGrid.objects.first() or EvaluationGrid.objects.create(version=990, criteria=[], is_active=False)
    return FollowUp.objects.create(
        application=application, scholar=scholar, guichet=sujet.guichet, project_title="Mémoire-projet", grid=grid, status=status
    )


def test_tranches_payees_consomment_la_reservation_sans_double_comptage(world, capture, make_user):  # noqa: F811
    admin, finance = make_user("ADMIN"), make_user("FINANCE_MANAGER")
    line = world.lines[(0, "L01")]
    ex = apport.ouvrir_exercice(auth(admin), annee=2026, enveloppe_usd=100000, budget_line_id=line.id)
    s = valider(make_sujet("T-F01", 30000), capture)
    with capture(execute=True):
        apport.confirmer(auth(finance), ApportEngagement.objects.get(sujet=s).id)
    before = apport.situation(ex)
    assert before["engage_usd"] == "30000.00" and before["_disponible"] == Decimal("70000")
    student = make_user("STUDENT")
    app = Application.objects.create(user=student, guichet=s.guichet, sujet=s, status=ApplicationStatus.VALIDATED)
    with capture(execute=True):
        suivi = _suivi(s, student, application=app)
    livrable = Deliverable.objects.create(follow_up=suivi, order=1, type="PLAN_RECHERCHE", title="Plan", due_date=timezone.localdate())
    # Tranche du sujet payee par le circuit existant : elle consomme la reservation, le disponible ne bouge pas.
    _expense(line, origin="FOLLOWUP_TRANCHE", origin_id=livrable.id, amount=10000, committed_by=world.users["manager"])
    after = apport.situation(ex)
    assert after["consomme_usd"] == "10000.00" and after["reserve_non_consommee_usd"] == "20000.00"
    assert after["_disponible"] == Decimal("70000")
    # Une depense de la meme ligne hors sujets reduit le disponible ; aucune ecriture financiere n'est creee par le Lot 3a.
    from finance.models import Expense

    count = Expense.objects.count()
    _expense(line, amount=5000, status="VALIDEE", committed_by=world.users["manager"])
    assert apport.situation(ex)["_disponible"] == Decimal("65000")
    # Depassement de la reservation : seul l'excedent s'ajoute.
    _expense(line, origin="FOLLOWUP_TRANCHE", origin_id=uuid.uuid4(), amount=1, committed_by=world.users["manager"])
    livrable2 = Deliverable.objects.create(follow_up=suivi, order=2, type="MEMOIRE", title="Mémoire", due_date=timezone.localdate())
    _expense(line, origin="FOLLOWUP_TRANCHE", origin_id=livrable2.id, amount=25000, committed_by=world.users["manager"])
    final = apport.situation(ex)
    assert final["depassements_usd"] == "5000.00" and final["engage_usd"] == "30000.00"
    assert Expense.objects.count() == count + 3  # seules les ecritures du test


# --- Etats depuis le suivi et le Jury Special -----------------------------------------------------------------------------------


def test_porte_en_cours_soutenu_depuis_suivi_et_jury(people, capture, make_user):
    from followup import outcomes

    exercice(people["admin"], 50000)
    s = valider(make_sujet("T-S01", 30000), capture)
    with capture(execute=True):
        apport.confirmer(auth(people["finance"]), ApportEngagement.objects.get(sujet=s).id)
    student = make_user("STUDENT")
    with capture(execute=True):
        app = Application.objects.create(user=student, guichet=s.guichet, sujet=s, status=ApplicationStatus.SUBMITTED)
    s.refresh_from_db()
    assert s.statut == SujetStatut.OUVERT
    with capture(execute=True):
        app.status = ApplicationStatus.VALIDATED
        app.save()
    s.refresh_from_db()
    assert s.statut == SujetStatut.ATTRIBUE and s.phase == "PORTE"
    with capture(execute=True):
        suivi = _suivi(s, student, application=app)
    suivi.refresh_from_db()
    assert suivi.sujet_id == s.id and suivi.status == "EN_PREPARATION"  # reference reprise, statut du suivi inchange
    with capture(execute=True):
        suivi.status = "EN_COURS"
        suivi.save()
    s.refresh_from_db()
    assert s.statut == SujetStatut.EN_COURS
    with capture(execute=True):
        outcomes.record_outcome(suivi.id, outcome="EMBAUCHE", actor_id=None, session_ref="session-test")
    s.refresh_from_db()
    suivi.refresh_from_db()
    assert s.statut == SujetStatut.TERMINE and s.phase == "CLOTURE"
    assert suivi.status == "EN_COURS" and suivi.outcome == "EMBAUCHE"
    etapes = list(s.historique.filter(de_statut__in=["OUVERT", "ATTRIBUE", "EN_COURS"]).values_list("vers_statut", flat=True))
    assert etapes == ["ATTRIBUE", "EN_COURS", "TERMINE"]


def test_suivi_sur_sujet_non_finance_ne_change_rien(people, capture, make_user):
    s = make_sujet("T-S02", statut=SujetStatut.VALIDE)
    student = make_user("STUDENT")
    with capture(execute=True):
        _suivi(s, student, status="EN_COURS").__class__.objects.filter(scholar=student).update(sujet=s)
    assert sync_followup.synchroniser(s.id) is None
    s.refresh_from_db()
    assert s.statut == SujetStatut.VALIDE


def test_rapprochement_periodique_rattrape_les_evenements_manques(people, make_user):
    exercice(people["admin"], 50000)
    s = make_sujet("T-S03", statut=SujetStatut.VALIDE)  # aucun recepteur execute : evenement manque
    assert not ApportEngagement.objects.filter(sujet=s).exists()
    assert tasks.rapprochement()["proposes"] == 1
    apport.confirmer(auth(people["finance"]), ApportEngagement.objects.get(sujet=s).id)
    student = make_user("STUDENT")
    app = Application.objects.create(user=student, guichet=s.guichet, sujet=s, status=ApplicationStatus.VALIDATED)
    _suivi(s, student, application=app, status="EN_COURS")
    assert tasks.rapprochement()["suivis"] == 1
    s.refresh_from_db()
    assert s.statut == SujetStatut.EN_COURS


# --- Comite technique et plafond de 20 % (scenario 11) ---------------------------------------------------------------------------


def _finances(n: int, *, programme: int = 0) -> None:
    for i in range(n):
        s = make_sujet(f"T-FIN-{i:02d}", statut=SujetStatut.VALIDE_PROGRAMME if i < programme else SujetStatut.VALIDE)
        force(s, SujetStatut.OUVERT)


def _preuve(client, code):
    import io

    f = io.BytesIO(make_pdf("Statistiques d'importation 2025"))
    f.name = "importations.pdf"
    return client.post(f"{API}/comite-technique/sujets/{code}/preuves", {"type": "DONNEES_IMPORTATION", "fichier": f}, format="multipart")


MOTIF = "Les données d'importation montrent un besoin réel et récurrent des acheteurs du secteur."


def test_plafond_de_20_pour_cent_bloquant(people, object_storage, capture):  # noqa: F811
    c = client_for(people["comite"])
    sujets = [make_sujet(f"T-P0{i}") for i in range(3)]
    for s in sujets:
        assert _preuve(c, s.code).status_code == 201
    # Aucun sujet finance : 1 / 1 > 20 % : bloque.
    r = c.post(f"{API}/comite-technique/sujets/T-P00/decision", {"decision": "VALIDE_PROGRAMME", "motif": MOTIF}, format="json")
    assert r.status_code == 409 and r.json()["error"]["code"] == "PLAFOND_PROGRAMME"
    _finances(4)
    assert comite.plafond()["marge"] == 1
    with capture(execute=True):
        r = c.post(
            f"{API}/comite-technique/sujets/T-P00/decision",
            {"decision": "VALIDE_PROGRAMME", "motif": MOTIF, "membres": [str(people["comite2"].id)]},
            format="json",
        )
    assert r.status_code == 201, r.content
    d = r.json()["data"]["decision"]
    assert d["statutApres"] == "VALIDE_PROGRAMME" and len(d["membres"]) == 2 and len(d["preuves"]) == 1
    assert Sujet.objects.get(code="T-P00").statut == SujetStatut.VALIDE_PROGRAMME
    # Le sujet valide par le Programme recoit sa proposition d'engagement (comme tout sujet valide).
    assert ApportEngagement.objects.filter(sujet__code="T-P00", statut=EngagementStatut.PROPOSE).exists()
    # 1 programme en attente sur 5 : 20 %, alerte au coordonnateur (18 %).
    assert AlertePlafond.objects.count() == 1
    assert AuditLog.objects.filter(action="sujet.comite.alerte_plafond").exists()
    # Un second sujet porterait la part a 2 / 6 : refuse, statut inchange.
    r = c.post(f"{API}/comite-technique/sujets/T-P01/decision", {"decision": "VALIDE_PROGRAMME", "motif": MOTIF}, format="json")
    assert r.status_code == 409 and r.json()["error"]["code"] == "PLAFOND_PROGRAMME"
    assert Sujet.objects.get(code="T-P01").statut == SujetStatut.A_VALIDER
    # « Non confirmé » n'est pas soumis au plafond ; PV genere.
    r = c.post(f"{API}/comite-technique/sujets/T-P01/decision", {"decision": "NON_CONFIRME", "motif": MOTIF}, format="json")
    assert r.status_code == 201 and Sujet.objects.get(code="T-P01").statut == SujetStatut.NON_CONFIRME
    pv = c.get(f"{API}/comite-technique/decisions/{r.json()['data']['decision']['id']}/pv")
    assert pv.status_code == 200 and pv["Content-Type"] == "application/pdf" and pv.content.startswith(b"%PDF")
    # Decisions en ajout seul.
    with pytest.raises(DatabaseError), transaction.atomic():
        DecisionComite.objects.filter(sujet__code="T-P01").update(motif="modifié")


def test_decision_exige_delai_ecoule_preuve_et_motif(people, object_storage):  # noqa: F811
    c = client_for(people["comite"])
    recent = make_sujet("T-Q01", publie_depuis_jours=10)
    r = c.post(f"{API}/comite-technique/sujets/{recent.code}/decision", {"decision": "NON_CONFIRME", "motif": MOTIF}, format="json")
    assert r.status_code == 409 and r.json()["error"]["code"] == "DELAI_CONSULTATION_EN_COURS"
    ancien = make_sujet("T-Q02")
    _finances(10)
    r = c.post(f"{API}/comite-technique/sujets/{ancien.code}/decision", {"decision": "VALIDE_PROGRAMME", "motif": MOTIF}, format="json")
    assert r.status_code == 409 and r.json()["error"]["code"] == "PREUVES_REQUISES"
    r = c.post(f"{API}/comite-technique/sujets/{ancien.code}/decision", {"decision": "AJOURNE", "motif": "court"}, format="json")
    assert r.status_code == 400
    r = c.post(f"{API}/comite-technique/sujets/{ancien.code}/decision", {"decision": "AJOURNE", "motif": MOTIF}, format="json")
    assert r.status_code == 201 and Sujet.objects.get(code=ancien.code).statut == SujetStatut.A_VALIDER
    file = c.get(f"{API}/comite-technique/file").json()["data"]
    codes = [i["code"] for i in file["items"]]
    assert "T-Q02" in codes and "T-Q01" not in codes
    assert "T-Q01" in [i["code"] for i in c.get(f"{API}/comite-technique/file?tous=true").json()["data"]["items"]]


def test_dossier_du_comite_cahier_validations_confidentielles(people, catalogue):
    from sujets.models import Validation

    sujet = Sujet.objects.filter(publie=True, hors_ligne=False).first()
    c = client_for(people["comite"])
    data = c.get(f"{API}/comite-technique/sujets/{sujet.code}").json()["data"]["sujet"]
    assert data["cahier"]["titre"] and data["versions"] and "validations" in data and "plafond" in data
    assert Validation.objects.filter(sujet=sujet).count() == len(data["validations"])
    # Administration : lecture seule ; ne decide pas.
    r = client_for(people["admin"]).post(
        f"{API}/comite-technique/sujets/{sujet.code}/decision", {"decision": "AJOURNE", "motif": MOTIF}, format="json"
    )
    assert r.status_code == 403


def test_saisine_et_rappel_date_limite(people, capture, make_user):
    from sujets.models import SaisineComite, SuiviSujet

    make_sujet("T-N01")
    make_sujet("T-N02", publie_depuis_jours=5)
    with capture(execute=True):
        assert comite.signaler_echus() == 1
        assert comite.signaler_echus() == 0  # une seule fois par sujet
    assert SaisineComite.objects.filter(sujet__code="T-N01").exists()
    exercice(people["admin"], 50000)
    s = valider(make_sujet("T-N03"), capture)
    with capture(execute=True):
        e, _ = apport.confirmer(auth(people["finance"]), ApportEngagement.objects.get(sujet=s).id)
    follower = make_user("STUDENT")
    SuiviSujet.objects.create(sujet=s, user=follower)
    assert tasks.rappels(e.date_limite_candidature - timedelta(days=10)) == 0
    assert tasks.rappels(e.date_limite_candidature - timedelta(days=5)) == 1
    assert tasks.rappels(e.date_limite_candidature - timedelta(days=4)) == 0  # deja envoye


# --- Acces, drapeau, audit (scenario 14) ---------------------------------------------------------------------------------------


def test_acces_par_role(people, make_user):
    s = make_sujet("T-X01", statut=SujetStatut.VALIDE)
    e = apport.proposer(s)
    year = {"annee": 2026, "enveloppeUsd": "40000"}
    # Enveloppe : administrateur seulement (Q9) ; ni la gestion financiere, ni le comite.
    assert client_for(people["finance"]).post(f"{API}/admin/sujets-apport/exercices", year, format="json").status_code == 403
    assert client_for(people["comite"]).post(f"{API}/admin/sujets-apport/exercices", year, format="json").status_code == 403
    assert client_for(people["admin"]).post(f"{API}/admin/sujets-apport/exercices", year, format="json").status_code == 201
    # Engagement : gestion financiere ou administration ; le comite decide, il ne finance pas.
    assert client_for(people["comite"]).post(f"{API}/admin/sujets-apport/engagements/{e.id}/confirmation").status_code == 403
    assert client_for(people["coord"]).post(f"{API}/admin/sujets-apport/engagements/{e.id}/confirmation").status_code == 403
    r = client_for(people["finance"]).post(f"{API}/admin/sujets-apport/engagements/{e.id}/confirmation")
    assert r.status_code == 200 and r.json()["data"]["resultat"] == "CONFIRME"
    # Lecture du comite.
    for role_user in ("comite", "admin", "coord"):
        assert client_for(people[role_user]).get(f"{API}/comite-technique/file").status_code == 200
    assert client_for(people["finance"]).get(f"{API}/comite-technique/file").status_code == 403
    assert client_for(people["student"]).get(f"{API}/comite-technique/file").status_code == 403
    assert client_for(people["student"]).get(f"{API}/admin/sujets-apport").status_code == 403
    assert client_for(people["finance"]).get(f"{API}/admin/sujets-apport").status_code == 200
    assert APIClient().get(f"{API}/comite-technique/file").status_code == 401
    # Double authentification obligatoire pour le comite technique (role interne).
    sans_mfa = make_user("TECH_COMMITTEE")
    r = client_for(sans_mfa).get(f"{API}/comite-technique/file")
    assert r.status_code == 403 and r.json()["error"]["code"] == "MFA_REQUIRED"


def test_drapeau_ferme_404(settings, people):
    settings.SUJETS_ENABLED = False
    for url in (f"{API}/comite-technique/file", f"{API}/admin/sujets-apport", f"{API}/comite-technique/plafond"):
        assert APIClient().get(url).status_code == 404
        r = client_for(people["admin"]).get(url)
        assert r.status_code == 404 and r.json()["error"]["code"] == "SUJETS_DISABLED"


def test_journal_d_audit_de_chaque_action(people, capture, object_storage):  # noqa: F811
    """Scenario 14 : chaque action du Lot 3a apparait au journal d'audit, avec son mouvement en ajout seul."""
    ex = exercice(people["admin"], 30000)
    a = valider(make_sujet("T-J01", 30000), capture)
    with capture(execute=True):
        apport.confirmer(auth(people["finance"]), ApportEngagement.objects.get(sujet=a).id)
    b = valider(make_sujet("T-J02", 20000), capture)
    eb = ApportEngagement.objects.get(sujet=b)
    apport.cofinancer(auth(people["finance"]), eb.id, montant_usd=5000, source="Partenaire")
    apport.annuler(auth(people["finance"]), eb.id, motif="Sujet retiré par le guichet")
    apport.modifier_exercice(auth(people["admin"]), ex.id, enveloppe_usd=60000, motif="Avenant")
    c = client_for(people["comite"])
    make_sujet("T-J03")
    _finances(4)
    assert _preuve(c, "T-J03").status_code == 201
    r = c.post(f"{API}/comite-technique/sujets/T-J03/decision", {"decision": "VALIDE_PROGRAMME", "motif": MOTIF}, format="json")
    assert r.status_code == 201, r.content  # 1 sur 6 sujets : sous le plafond, et sous l'alerte de 18 %
    assert not AlertePlafond.objects.exists()
    actions = set(AuditLog.objects.values_list("action", flat=True))
    for action in (
        "sujet.apport.exercice_open",
        "sujet.apport.exercice_update",
        "sujet.apport.propose",
        "sujet.apport.confirm",
        "sujet.apport.queue",
        "sujet.apport.cofinance",
        "sujet.apport.cancel",
        "sujet.comite.preuve",
        "sujet.comite.decision",
        "sujet.transition",
    ):
        assert action in actions, action
    assert MouvementApport.objects.count() >= 6
    with pytest.raises(DatabaseError), transaction.atomic():
        MouvementApport.objects.all().delete()


def test_indicateurs_du_suivi_lisent_l_enveloppe_et_les_engagements(people, capture):
    """Lot 3b : les indicateurs du tableau de suivi montrent l'apport engage et le restant de l'enveloppe du Lot 3a."""
    exercice(people["admin"], 100000)
    s = valider(make_sujet("T-I01", 30000), capture)
    with capture(execute=True):
        apport.confirmer(auth(people["finance"]), ApportEngagement.objects.get(sujet=s).id)
    data = client_for(people["admin"]).get(f"{API}/admin/sujets-suivi/indicateurs").json()["data"]["indicateurs"]["apport"]
    assert data["sourceEngage"] == "ENGAGEMENTS"
    assert data["engageUsd"] == 30000 and data["enveloppeExerciceUsd"] == 100000 and data["restantUsd"] == 70000


def test_aucun_tiret_long_dans_les_textes(people):
    import inspect

    from sujets import api_comite

    for module in (apport, comite, sync_followup, tasks, api_comite):
        assert EM_DASH not in inspect.getsource(module), module.__name__
