"""
Matching explicable (plan d'integration du 6 novembre 2026, §2.2 points 4 et 5) : referentiel des domaines,
champs des fiches, moteur de score et ses raisons, routes candidat et professeur, aucune affectation automatique.
"""

import datetime

import pytest
from django.utils import timezone

from accounts.models import MentorProfile, StudentProfile
from applications.models import Application, ApplicationEndorsement
from core.enums import ApplicationStatus, GuichetStatus, ProblemStatus
from guichets.models import Guichet, University
from matching import domains as dom
from matching import engine
from matching.models import SupervisionInterest
from matching.profiles import CandidateProfile, DomainSet, ProblemProfile, ProfessorProfile, tokens, university_key
from messagerie.tests.conftest import client_for, ok
from notifications.models import Notification
from problems.models import Problem
from registration.definitions import CURRENT
from registration.models import RegistrationFiche

pytestmark = pytest.mark.django_db
API = "/api/v1/matching"


# --- Referentiel et fiches -----------------------------------------------------------------------------------------


def test_single_domain_list_covers_the_client_domains_and_every_guichet():
    for code in ("ENERGIE", "ENVIRONNEMENT", "AGRICULTURE", "TECHNOLOGIE"):
        assert code in dom.CODES
    assert dom.label("AGRICULTURE") == "Agriculture et agro-industrie"
    # Codes historiques des fiches conserves (fiches deja remplies valides).
    for legacy in ("INGENIERIE_MINES", "INFORMATIQUE", "AGRONOMIE", "CHIMIE_ENVIRONNEMENT", "GESTION_FINANCE", "GENIE_CIVIL"):
        assert legacy in dom.CODES
    assert len(dom.GUICHET_DOMAINS) == 12 and all(set(v) <= set(dom.CODES) for v in dom.GUICHET_DOMAINS.values())
    assert dom.infer("Mini-réseaux solaires pour coopératives") == ["ENERGIE"]
    assert dom.infer("Paramètres déterminés") == []  # debut de mot : « mines » n'est pas reconnu dans « déterminés »
    assert dom.from_label("Ingénierie / Mines") == "INGENIERIE_MINES"


def test_student_and_supervisor_fiches_share_the_domain_list():
    student, supervisor, lab = CURRENT["ETUDIANT"], CURRENT["ENCADREUR"], CURRENT["LABORATOIRE"]
    principal = [o.value for o in student.get_field("domaine").options]
    assert principal == [o.value for o in supervisor.get_field("domaine").options] == [o.value for o in lab.get_field("domaine").options]
    # Codes historiques d'abord (premier choix inchange), puis les domaines du client et des guichets, et « Autre ».
    assert principal[:6] == list(dom.LEGACY_CODES) and principal[-1] == "AUTRE"
    assert {"ENERGIE", "ENVIRONNEMENT", "AGRICULTURE", "TECHNOLOGIE"} <= set(principal)
    for definition in (student, supervisor):
        extra = definition.get_field("domaines_secondaires")
        assert extra.type == "multi" and extra.required is False
        assert sorted(o.value for o in extra.options) == sorted(dom.CODES)


def test_domain_catalogue_route(make_user):
    data = ok(client_for(make_user("STUDENT")).get(f"{API}/domaines"))
    energy = next(d for d in data if d["code"] == "ENERGIE")
    assert energy["label"] == "Énergie" and "GCL-GIC" in energy["guichets"] and "ENVIRONNEMENT" in energy["related"]


# --- Moteur de score (raisons explicables) ---------------------------------------------------------------------------


def _candidate(**kw):
    defaults = {"user_id": "c", "full_name": "Candidate", "role": "STUDENT", "domains": DomainSet("ENERGIE", ["ENVIRONNEMENT"])}
    return CandidateProfile(**{**defaults, **kw})


def _professor(**kw):
    defaults = {"user_id": "p", "full_name": "Prof", "title": "", "organization": "", "domains": DomainSet("ENERGIE", [])}
    return ProfessorProfile(**{**defaults, **kw})


def _problem(**kw):
    defaults = {
        "id": "x",
        "title": "Mini-réseau solaire",
        "guichet_id": "g",
        "guichet_code": "GCL-GIC",
        "guichet_name": "Innovation verte",
        "guichet_domains": ["ENERGIE", "ENVIRONNEMENT"],
        "text_domains": [],
        "words": set(),
        "deadline": None,
        "summary": {},
    }
    return ProblemProfile(**{**defaults, **kw})


def _codes(scored):
    return {r["code"]: r["points"] for r in scored.reasons}


def test_professor_score_combines_domain_university_filiere_level_and_availability():
    candidate = _candidate(university="UNIKIN", level="MASTER", words=tokens("Énergies renouvelables, stockage"))
    professor = _professor(
        university="UNIKIN", levels={"MASTER"}, capacity=4, load=1, capacity_declared=True, words=tokens("Stockage de l'énergie")
    )
    scored = engine.score_professor(candidate, professor, target_domains={"ENERGIE"})
    reasons = _codes(scored)
    assert reasons == {"DOMAIN": 40, "PROBLEM_GUICHET": 15, "UNIVERSITY": 15, "FILIERE": 5, "LEVEL": 5, "AVAILABILITY": 11}
    assert scored.score == 91
    labels = [r["label"] for r in scored.reasons]
    assert "Domaine commun : Énergie" in labels and "Même université" in labels and "Disponible : 3 places sur 4" in labels


def test_domain_weights_principal_secondary_and_related():
    principal = engine.score_professor(_candidate(), _professor(domains=DomainSet("ENERGIE")), target_domains=set())
    secondary = engine.score_professor(_candidate(), _professor(domains=DomainSet("ENVIRONNEMENT")), target_domains=set())
    related = engine.score_professor(
        _candidate(domains=DomainSet("INFORMATIQUE")), _professor(domains=DomainSet("TECHNOLOGIE")), target_domains=set()
    )
    unrelated = engine.score_professor(_candidate(), _professor(domains=DomainSet("SANTE")), target_domains=set())
    # Le domaine principal du professeur figure parmi les domaines du candidat : correspondance pleine.
    assert _codes(principal)["DOMAIN"] == 40 and _codes(secondary)["DOMAIN"] == 40
    assert _codes(related)["DOMAIN"] == 15 and "Domaine proche" in related.reasons[0]["label"]
    assert "DOMAIN" not in _codes(unrelated) and unrelated.has_domain is False
    only_secondary = engine.score_professor(
        _candidate(domains=DomainSet("SANTE", ["ENERGIE"])), _professor(domains=DomainSet("AGRICULTURE", ["ENERGIE"])), target_domains=set()
    )
    assert _codes(only_secondary)["DOMAIN"] == 30


def test_full_professor_gets_no_availability_points_but_an_explanation():
    scored = engine.score_professor(_candidate(), _professor(capacity=2, load=2), target_domains=set())
    assert "AVAILABILITY" not in _codes(scored) and _codes(scored)["CAPACITY_FULL"] == 0


def test_problem_score_uses_guichet_domain_referent_and_skills():
    candidate = _candidate(applied_guichet_ids={"g"}, words=tokens("mini-réseau solaire"))
    scored = engine.score_problem(candidate, _problem(words=tokens("Mini-réseau solaire rural")), referent_domains={"ENVIRONNEMENT"})
    reasons = _codes(scored)
    assert reasons["DOMAIN"] == 40 and reasons["REFERENT"] == 15 and reasons["GUICHET"] == 15 and reasons["SKILLS"] == 14
    assert reasons["DEADLINE"] == 10
    soon = engine.score_problem(candidate, _problem(deadline=timezone.now() + datetime.timedelta(days=10)), referent_domains=set())
    assert _codes(soon)["DEADLINE"] == 5


def test_university_keys_and_tokens():
    assert university_key("Universite de Kinshasa") == university_key("UNIKIN") == "UNIKIN"
    assert university_key("Université de Lubumbashi") == "UNILU"
    assert "HYDROMET" in tokens("Hydrométallurgie") and "HYDROMET" in tokens("hydrometallurgique")


# --- Routes ----------------------------------------------------------------------------------------------------------


@pytest.fixture
def world(make_user):
    """Guichets, problematiques publiees, deux professeurs et une etudiante dont la fiche declare « Énergie »."""
    company = make_user("COMPANY", full_name="Entreprise Solaire")
    from accounts.models import CompanyProfile

    profile = CompanyProfile.objects.create(user=company, name="Entreprise Solaire SA")
    green = Guichet.objects.create(
        code="GCL-GIC", name="Innovation verte", slug="gcl-gic", description="x", sector="Innovation verte", status=GuichetStatus.ACTIVE
    )
    health = Guichet.objects.create(
        code="GCL-HCRC", name="Santé numérique", slug="gcl-hcrc", description="x", sector="Santé", status=GuichetStatus.ACTIVE
    )
    solar = Problem.objects.create(
        company=profile, guichet=green, title="Mini-réseau solaire pour un site minier", description="d", challenge="c",
        required_skills=["Énergie solaire", "Stockage"], status=ProblemStatus.PUBLISHED,
    )  # fmt: skip
    Problem.objects.create(
        company=profile, guichet=health, title="Télémédecine sans internet", description="d", challenge="c", status=ProblemStatus.PUBLISHED
    )
    unikin = University.objects.create(name="Universite de Kinshasa", acronym="UNIKIN", city="Kinshasa", province="Kinshasa")
    student = make_user("STUDENT", full_name="Grace Énergie")
    StudentProfile.objects.create(user=student, university=unikin, program="Génie électrique", level="MASTER")
    RegistrationFiche.objects.create(
        user=student, kind="ETUDIANT", form_code="FE-GCL-ETUDIANT-2026", schema_version="2026.10",
        answers={"domaine": "ENERGIE", "domaines_secondaires": ["ENVIRONNEMENT"], "filiere": "Génie électrique"},
    )  # fmt: skip
    energy_prof = make_user("PROFESSOR", full_name="Prof. Solaire")
    MentorProfile.objects.create(user=energy_prof, type="PROFESSOR", organization="Universite de Kinshasa", title="Professeur")
    RegistrationFiche.objects.create(
        user=energy_prof, kind="ENCADREUR", form_code="FE-GCL-ENCADREUR-2026", schema_version="2026.10",
        answers={"domaine": "ENERGIE", "sous_specialite": "Stockage électrique", "capacite_binomes": 3,
                 "encadrements_realises": {"licence": 4, "master": 2, "doctorat": 0}},
    )  # fmt: skip
    health_prof = make_user("PROFESSOR", full_name="Prof. Santé")
    MentorProfile.objects.create(user=health_prof, type="PROFESSOR", organization="Universite de Lubumbashi", expertise_areas=["Santé publique"])
    return {"student": student, "energy_prof": energy_prof, "health_prof": health_prof, "solar": solar, "green": green}


def test_candidate_recommendations_are_ranked_and_explained(world):
    data = ok(client_for(world["student"]).get(f"{API}/recommandations"))
    assert data["profile"]["domains"]["principal"] == "ENERGIE" and data["profile"]["domains"]["source"] == "fiche"
    assert data["profile"]["missing"] == []
    professors = data["professors"]
    assert [p["fullName"] for p in professors] == ["Prof. Solaire"]  # aucun domaine commun avec Prof. Santé
    top = professors[0]
    codes = {r["code"] for r in top["reasons"]}
    assert {"DOMAIN", "UNIVERSITY", "LEVEL", "AVAILABILITY"} <= codes and top["score"] >= 60
    assert top["capacity"] == 3 and top["capacityDeclared"] is True
    problems = data["problems"]
    assert problems[0]["id"] == str(world["solar"].id) and problems[0]["reasons"][0]["label"] == "Domaine commun : Énergie"
    # Guichet Santé numérique : couvre aussi « Environnement » (domaine complementaire) ; classe apres, raison explicite.
    tele = next(p for p in problems if p["title"] == "Télémédecine sans internet")
    assert tele["score"] < problems[0]["score"] and tele["reasons"][0]["label"] == "Domaine commun : Environnement"
    assert data["guichets"][0]["code"] == "GCL-GIC"


def test_referent_is_shown_apart_and_matching_never_assigns(world, commit):
    application = Application.objects.create(user=world["student"], guichet=world["green"], problem=world["solar"])
    commit(ApplicationEndorsement.objects.create, application=application, kind="SUPERVISOR", user=world["energy_prof"], status="ACCEPTED")
    before = ApplicationEndorsement.objects.count()
    data = ok(client_for(world["student"]).get(f"{API}/recommandations"))
    assert [r["fullName"] for r in data["referents"]] == ["Prof. Solaire"]
    assert all(p["fullName"] != "Prof. Solaire" for p in data["professors"])
    # Problematique deja visee : plus suggeree.
    assert all(p["id"] != str(world["solar"].id) for p in data["problems"])
    assert ApplicationEndorsement.objects.count() == before


def test_professor_sees_students_seeking_a_supervisor_and_can_signal_availability(world, commit):
    Application.objects.create(user=world["student"], guichet=world["green"], problem=world["solar"], status=ApplicationStatus.DRAFT)
    prof = client_for(world["energy_prof"])
    data = ok(prof.get(f"{API}/professeur"))
    assert data["profile"]["domains"]["principal"] == "ENERGIE" and data["profile"]["capacity"] == 3
    student = data["students"][0]
    assert student["fullName"] == "Grace Énergie" and student["target"].startswith("Problématique")
    assert "email" not in student and "phone" not in student
    assert {"DOMAIN", "UNIVERSITY", "PROBLEM_GUICHET", "LEVEL"} <= {r["code"] for r in student["reasons"]}
    assert data["problems"][0]["id"] == str(world["solar"].id)

    sent = ok(commit(prof.post, f"{API}/professeur/candidats/{student['id']}/disponibilite"), 201)
    assert sent["interestSent"] is True and SupervisionInterest.objects.count() == 1
    notification = Notification.objects.get(user=world["student"])
    assert "Prof. Solaire est disponible" in notification.title
    assert prof.post(f"{API}/professeur/candidats/{student['id']}/disponibilite").status_code == 409
    # Le candidat voit l'information, sans affectation.
    reco = ok(client_for(world["student"]).get(f"{API}/recommandations"))
    assert "INTEREST" in {r["code"] for r in reco["professors"][0]["reasons"]}
    assert not ApplicationEndorsement.objects.exists()
    # Hors suggestions : 404.
    other = client_for(world["health_prof"])
    assert other.post(f"{API}/professeur/candidats/{student['id']}/disponibilite").status_code == 404


@pytest.mark.parametrize("role", ["ADMIN", "COMPANY", "FOLLOWUP_OFFICER", "RESEARCH_CENTER", "EXPERT"])
def test_matching_routes_are_reserved(make_user, role):
    client = client_for(make_user(role, mfa_enabled=True))
    assert client.get(f"{API}/recommandations").status_code == 403
    assert client.get(f"{API}/professeur").status_code == 403


def test_missing_domain_is_reported_to_the_candidate(make_user):
    data = ok(client_for(make_user("RESEARCHER")).get(f"{API}/recommandations"))
    assert data["profile"]["missing"][0].startswith("Renseignez votre domaine")
    assert data["profile"]["ficheHref"] == "/chercheur/fiche-enregistrement"
