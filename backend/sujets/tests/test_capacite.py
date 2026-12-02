"""
Lot 2b : cote MPME et start-up (GCL-SPEC-VAL-2026-01 §5, §8, §9.2, §9.5 ; scenarios 8, 9, 10 et 14 de §11.2).

Routage MPME, « Nous pouvons réaliser ce sujet », liste d'attente, candidature d'une MPME porteuse dans le circuit
existant (regle « au moins un jeune chercheur » de moins de 40 ans), participation masquee, notification d'ouverture,
guichet DSEC sans action en ligne, drapeau ferme.
"""

import datetime

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import UserRoleAssignment
from applications.models import Application
from arbitrage.models import EntityKind, EvaluatedEntity
from core.models import AuditLog
from core.permissions import AuthContext
from notifications.models import Notification
from registration.models import RegistrationFiche
from sujets import capacite, history, routing
from sujets.models import (
    CandidatureEntreprise,
    InvitationBinome,
    ManifestationCapacite,
    ProfilCapacite,
    ResponsableGuichet,
    SuiviSujet,
    Sujet,
    SujetStatut,
)

pytestmark = pytest.mark.django_db
API = "/api/v1"


def client_for(user) -> APIClient:
    client = APIClient()
    roles = list(UserRoleAssignment.objects.filter(user=user).values_list("role", flat=True))
    client.force_authenticate(user=AuthContext(user_id=str(user.id), roles=roles))
    return client


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


def err(response, status):
    assert response.status_code == status, response.content
    return response.json()["error"]


@pytest.fixture
def commit(django_capture_on_commit_callbacks):
    def _run(fn, *args, **kwargs):
        with django_capture_on_commit_callbacks(execute=True):
            return fn(*args, **kwargs)

    return _run


def pick(**filters) -> Sujet:
    return Sujet.objects.filter(publie=True, **filters).select_related("guichet", "version_courante").order_by("code").first()


def moyen(**extra) -> Sujet:
    return pick(niveau="MOYEN", porteurs_code="MIXTE", hors_ligne=False, guichet__isnull=False, province="", **extra)


def ouvrir(sujet: Sujet) -> Sujet:
    Sujet.objects.filter(id=sujet.id).update(statut=SujetStatut.OUVERT, phase="FINANCE_OUVERT")
    sujet.refresh_from_db()
    return sujet


def born(user, birth: datetime.date) -> None:
    RegistrationFiche.objects.create(
        user=user,
        kind="ETUDIANT",
        form_code="FE-GCL-ETUDIANT-2026",
        schema_version="1",
        answers={"date_naissance": birth.isoformat(), "statut_academique": "MASTER"},
    )


def years_ago(years: int, days: int = 0) -> datetime.date:
    today = timezone.localdate()
    return today.replace(year=today.year - years) + datetime.timedelta(days=days)


@pytest.fixture(name="mpme")
def mpme_fixture(make_user):
    """MPME avec fiche entreprise (secteur minier) et declaration « Services et compétences »."""

    def build(*, domaines=("INGENIERIE_MINES",), guichets=(), provinces=(), declare=True, extra_roles=()):
        user = make_user("SME", full_name="Gérant MPME")
        for role in extra_roles:
            UserRoleAssignment.objects.create(user=user, role=role)
        EvaluatedEntity.objects.create(kind=EntityKind.SME, name="Atelier Kasaï SARL", rccm="CD/KIN/RCCM/24-B-001", sector="Mines", owner=user)
        if declare:
            ProfilCapacite.objects.create(user=user, domaines=list(domaines), guichets=list(guichets), provinces=list(provinces))
        return user, client_for(user)

    return build


@pytest.fixture
def binome(make_user, commit):
    """Etudiant-chercheur qui suit `sujet`, invite par la MPME et qui accepte : renvoie (chercheur, invitation)."""

    def build(sujet, mpme_client, *, birth=None, accept=True, role="STUDENT"):
        student = make_user(role, full_name="Jeune Chercheuse")
        born(student, birth or years_ago(25))
        ok(client_for(student).post(f"{API}/sujets/{sujet.code}/suivi"))
        invitation = ok(
            commit(mpme_client.post, f"{API}/pme/sujets/{sujet.code}/invitations", {"chercheurId": str(student.id)}, format="json"), 201
        )
        if accept:
            ok(commit(client_for(student).post, f"{API}/binomes/invitations/{invitation['id']}/reponse", {"decision": "ACCEPT"}, format="json"))
        return student, invitation

    return build


CANDIDATURE = {
    "capitauxCongolais": True,
    "capaciteTechnique": "Atelier de 400 m2, tour CN, banc d'essai, 12 techniciens qualifiés.",
    "programmeTravail": "Étape 1 : prototype en 4 mois ; étape 2 : essais au laboratoire ; livrables trimestriels.",
    "laboratoireEssai": "Laboratoire des mines, UNILU",
    "participationMontant": "15000",
    "participationNature": "NUMERAIRE",
    "tresorerie": "Trésorerie disponible : 40 000 USD",
}


# --- Drapeau ------------------------------------------------------------------------------------------------------------

ROUTES = [
    ("get", "/pme/sujets"),
    ("get", "/pme/sujets/profil"),
    ("put", "/pme/sujets/profil"),
    ("get", "/pme/sujets/mes-sujets"),
    ("get", "/pme/sujets/invitations"),
    ("post", "/pme/sujets/invitations/00000000-0000-0000-0000-000000000000/annulation"),
    ("get", "/pme/sujets/candidatures/00000000-0000-0000-0000-000000000000"),
    ("get", "/pme/sujets/MPE-MIN-01"),
    ("put", "/pme/sujets/MPE-MIN-01/capacite"),
    ("delete", "/pme/sujets/MPE-MIN-01/capacite"),
    ("get", "/pme/sujets/MPE-MIN-01/chercheurs"),
    ("post", "/pme/sujets/MPE-MIN-01/invitations"),
    ("get", "/pme/sujets/MPE-MIN-01/candidature"),
    ("post", "/pme/sujets/MPE-MIN-01/candidature"),
    ("get", "/binomes/invitations"),
    ("post", "/binomes/invitations/00000000-0000-0000-0000-000000000000/reponse"),
    ("post", "/sujets/MPE-MIN-01/suivi"),
    ("delete", "/sujets/MPE-MIN-01/suivi"),
    ("get", "/sujets/MPE-MIN-01/capacites"),
    ("get", "/admin/sujets/MPE-MIN-01/capacites"),
]


@pytest.mark.parametrize(("method", "path"), ROUTES)
def test_every_lot2b_route_answers_404_when_the_module_is_closed(settings, catalogue, client, make_user, method, path):
    settings.SUJETS_ENABLED = False
    for c in (client, client_for(make_user("SME")), client_for(make_user("STUDENT"))):
        error = err(getattr(c, method)(f"{API}{path}", {}, format="json"), 404)
        assert error["code"] == "SUJETS_DISABLED", path


# --- Routage MPME (GCL-SPEC-DASH-2026-01 §4.4) ----------------------------------------------------------------------------


def test_routing_matches_declared_competences_guichets_and_provinces(catalogue, mpme):
    user, c = mpme(domaines=("INGENIERIE_MINES",))
    auth = AuthContext(user_id=str(user.id), roles=["SME"])
    routed = routing.for_sme(auth)
    assert routed.exists()
    assert all("INGENIERIE_MINES" in s.competences for s in routed)
    assert routed.count() == Sujet.objects.filter(publie=True, competences__contains=["INGENIERIE_MINES"]).count()
    # Guichet declare : les sujets du guichet s'ajoutent.
    ProfilCapacite.objects.filter(user=user).update(guichets=["GCL-HGTT"])
    assert routing.for_sme(auth).filter(guichet__code="GCL-HGTT").count() == Sujet.objects.filter(publie=True, guichet__code="GCL-HGTT").count()
    # Province declaree : sujets « toutes provinces » ou de la province.
    ProfilCapacite.objects.filter(user=user).update(provinces=["Ituri"])
    provinces = set(routing.for_sme(auth).values_list("province", flat=True))
    assert provinces <= {"", "Ituri"}
    data = ok(c.get(f"{API}/pme/sujets", {"pageSize": 100}))
    assert data["total"] == routing.for_sme(auth).count() and data["routage"]["source"] == "DECLARATION"
    # Lourds et moyens d'abord ; legers avec la mention « entreprise d'accueil ».
    niveaux = [i["niveau"] for i in data["items"]]
    assert niveaux == sorted(niveaux, key=["LOURD", "MOYEN", "LEGER"].index)
    assert all(i["entrepriseAccueil"] == (i["niveau"] == "LEGER") for i in data["items"])


def test_routing_without_declaration_falls_back_on_the_company_sector_and_stays_valid(catalogue, mpme, make_user):
    _, c = mpme(declare=False)
    data = ok(c.get(f"{API}/pme/sujets"))
    assert data["routage"]["source"] == "FICHE_ENTREPRISE" and "INGENIERIE_MINES" in data["routage"]["domaines"] and data["total"] > 0
    # Aucune fiche, aucune declaration : liste vide (et « Élargir à tout le catalogue »).
    bare = client_for(make_user("SME"))
    assert ok(bare.get(f"{API}/pme/sujets"))["total"] == 0
    widened = ok(bare.get(f"{API}/pme/sujets", {"elargir": "true"}))
    assert widened["total"] == Sujet.objects.filter(publie=True).count() and widened["elargi"] is True


def test_profile_declaration_reuses_the_vocabulary(catalogue, mpme):
    user, c = mpme(declare=False)
    assert ok(c.get(f"{API}/pme/sujets/profil"))["declare"] is False
    err(c.put(f"{API}/pme/sujets/profil", {"domaines": ["INCONNU"]}, format="json"), 400)
    err(c.put(f"{API}/pme/sujets/profil", {"guichets": ["GCL-DSEC"]}, format="json"), 400)
    data = ok(
        c.put(
            f"{API}/pme/sujets/profil", {"domaines": ["ENERGIE"], "guichets": ["GIC"], "provinces": ["Kinshasa"], "effectif": 12}, format="json"
        )
    )
    assert data["declare"] and data["guichets"] == ["GCL-GIC"] and data["routage"]["source"] == "DECLARATION"
    assert AuditLog.objects.filter(action="sujet.profil_capacite_create").exists()


def test_routes_are_reserved_to_mpme(catalogue, make_user):
    student = client_for(make_user("STUDENT"))
    for path in ("/pme/sujets", "/pme/sujets/profil", "/pme/sujets/mes-sujets", "/pme/sujets/MPE-MIN-01"):
        assert student.get(f"{API}{path}").status_code == 403


# --- « Nous pouvons réaliser ce sujet » (doc 2 §5.2) ------------------------------------------------------------------------


def test_capacity_signal_before_validation_with_verbatim_message_and_counter(catalogue, mpme, make_user, client):
    sujet = moyen()
    _, c = mpme()
    payload = {
        "description": "Nous fabriquons déjà ces pièces pour deux mines.",
        "equipements": "Tour CN",
        "personnel": "12",
        "accordTransmission": True,
    }
    data = ok(c.put(f"{API}/pme/sujets/{sujet.code}/capacite", payload, format="json"))
    assert data["message"] == "Votre entreprise figure parmi celles qui peuvent réaliser ce sujet. Vous serez prévenu dès son ouverture."
    assert data["entreprisesCapables"] == 1 and data["manifestation"]["nature"] == "REALISATION"
    # Compteur visible des donneurs d'ordre, sans identite.
    principal = client_for(make_user("PRINCIPAL"))
    assert ok(principal.get(f"{API}/sujets/{sujet.code}/capacites")) == {"code": sujet.code, "entreprisesCapables": 1}
    assert client.get(f"{API}/sujets/{sujet.code}/capacites").status_code == 401
    # Mise a jour (une seule declaration), retrait.
    ok(c.put(f"{API}/pme/sujets/{sujet.code}/capacite", {**payload, "description": "Mise à jour de notre capacité."}, format="json"))
    assert ManifestationCapacite.objects.filter(sujet=sujet).count() == 1
    assert ok(c.delete(f"{API}/pme/sujets/{sujet.code}/capacite"))["entreprisesCapables"] == 0
    assert AuditLog.objects.filter(action__in=["sujet.capacite_declare", "sujet.capacite_retire"]).count() == 3


def test_capacity_signal_rules(catalogue, mpme, make_user):
    _, c = mpme()
    payload = {"description": "Nous avons les équipements requis."}
    # Sujet ouvert : on candidate directement.
    sujet = ouvrir(moyen())
    assert "candidature" in err(c.put(f"{API}/pme/sujets/{sujet.code}/capacite", payload, format="json"), 409)["message"]
    # Sujet leger : « Proposer d'accueillir le projet ».
    leger = pick(niveau="LEGER", hors_ligne=False)
    assert ok(c.put(f"{API}/pme/sujets/{leger.code}/capacite", payload, format="json"))["message"].startswith(
        "Votre entreprise est inscrite comme entreprise d'accueil"
    )
    # Pieces : seulement les documents de l'appelant.
    other_doc = "00000000-0000-0000-0000-000000000001"
    err(c.put(f"{API}/pme/sujets/{moyen(code__gt=sujet.code).code}/capacite", {**payload, "pieceIds": [other_doc]}, format="json"), 400)
    # Hors MPME : refuse.
    assert client_for(make_user("STUDENT")).put(f"{API}/pme/sujets/{leger.code}/capacite", payload, format="json").status_code == 403


def test_staff_sees_declarations_and_transmission_consent(catalogue, mpme, make_user):
    sujet = moyen()
    _, c = mpme()
    ok(c.put(f"{API}/pme/sujets/{sujet.code}/capacite", {"description": "Capacité démontrée.", "accordTransmission": True}, format="json"))
    rows = ok(client_for(make_user("COORDINATOR")).get(f"{API}/admin/sujets/{sujet.code}/capacites"))
    assert rows[0]["accordTransmission"] is True and rows[0]["entrepriseNom"] == "Atelier Kasaï SARL"
    assert client_for(make_user("PRINCIPAL")).get(f"{API}/admin/sujets/{sujet.code}/capacites").status_code == 403


# --- Guichet DSEC (decision Q4) ----------------------------------------------------------------------------------------------


def test_dsec_subjects_have_no_online_action(catalogue, mpme, make_user):
    dsec = pick(hors_ligne=True)
    _, c = mpme(guichets=("GCL-MVCS",))
    detail = ok(c.get(f"{API}/pme/sujets/{dsec.code}"))
    assert not any(detail["actionsMpme"].values())
    assert (
        err(c.put(f"{API}/pme/sujets/{dsec.code}/capacite", {"description": "Capacité démontrée."}, format="json"), 409)["code"]
        == "SUJET_HORS_LIGNE"
    )
    assert err(c.get(f"{API}/pme/sujets/{dsec.code}/chercheurs"), 409)["code"] == "SUJET_HORS_LIGNE"
    Sujet.objects.filter(id=dsec.id).update(statut=SujetStatut.OUVERT)
    assert err(c.post(f"{API}/pme/sujets/{dsec.code}/candidature", CANDIDATURE, format="json"), 409)["code"] == "SUJET_HORS_LIGNE"
    student = client_for(make_user("STUDENT"))
    assert err(student.post(f"{API}/sujets/{dsec.code}/suivi"), 409)["code"] == "SUJET_HORS_LIGNE"


# --- Liste d'attente --------------------------------------------------------------------------------------------------------


def test_follow_is_reserved_to_followers_roles(catalogue, make_user, mpme):
    sujet = moyen()
    student = make_user("STUDENT")
    assert ok(client_for(student).post(f"{API}/sujets/{sujet.code}/suivi"))["suivi"] is True
    ok(client_for(student).post(f"{API}/sujets/{sujet.code}/suivi"))  # idempotent
    assert SuiviSujet.objects.filter(sujet=sujet, user=student).count() == 1
    _, c = mpme()
    assert c.post(f"{API}/sujets/{sujet.code}/suivi").status_code == 403
    assert ok(client_for(student).delete(f"{API}/sujets/{sujet.code}/suivi"))["suivi"] is False


# --- Candidature d'une MPME porteuse (doc 2 §5.3) -----------------------------------------------------------------------------


def test_candidature_requires_an_open_subject_admitting_mpme(catalogue, mpme):
    _, c = mpme()
    sujet = moyen()
    assert "financé et ouvert" in err(c.post(f"{API}/pme/sujets/{sujet.code}/candidature", CANDIDATURE, format="json"), 409)["message"]
    leger = ouvrir(pick(niveau="LEGER", hors_ligne=False, guichet__isnull=False))
    assert "léger" in err(c.post(f"{API}/pme/sujets/{leger.code}/candidature", CANDIDATURE, format="json"), 409)["message"]


def test_candidature_requires_at_least_one_young_researcher(catalogue, mpme, binome):
    """Regle « porter un sujet moyen ou lourd en y associant au moins un jeune chercheur » (GCL-SPEC-DASH-2026-01 §4.4)."""
    sujet = ouvrir(moyen())
    _, c = mpme()
    assert err(c.post(f"{API}/pme/sujets/{sujet.code}/candidature", CANDIDATURE, format="json"), 409)["code"] == "JEUNE_CHERCHEUR_REQUIS"
    # Une invitation en attente ne suffit pas : le jeune chercheur doit accepter en ligne.
    binome(sujet, c, accept=False)
    assert err(c.post(f"{API}/pme/sujets/{sujet.code}/candidature", CANDIDATURE, format="json"), 409)["code"] == "JEUNE_CHERCHEUR_REQUIS"


@pytest.mark.parametrize(("age_days", "accepted"), [(0, False), (1, True)])
def test_scenario_9_young_researcher_age_bounds(catalogue, mpme, binome, commit, age_days, accepted):
    """40 ans a la date du depot : refuse ; 39 ans (40 ans le lendemain) : accepte."""
    sujet = ouvrir(moyen())
    _, c = mpme()
    binome(sujet, c, birth=years_ago(40, days=age_days))
    response = commit(c.post, f"{API}/pme/sujets/{sujet.code}/candidature", CANDIDATURE, format="json")
    if accepted:
        data = ok(response, 201)
        assert data["candidature"]["status"] == "SUBMITTED"
    else:
        assert err(response, 409)["code"] == "JEUNE_CHERCHEUR_INELIGIBLE"
        assert not Application.objects.filter(sujet=sujet).exists()


def test_unknown_birth_date_is_refused(catalogue, mpme, binome):
    sujet = ouvrir(moyen())
    _, c = mpme()
    student, _ = binome(sujet, c)
    RegistrationFiche.objects.filter(user=student).update(answers={})
    assert err(c.post(f"{API}/pme/sujets/{sujet.code}/candidature", CANDIDATURE, format="json"), 409)["code"] == "JEUNE_CHERCHEUR_INELIGIBLE"


def test_candidature_reuses_the_existing_application_flow(catalogue, mpme, binome, make_user, commit):
    sujet = ouvrir(moyen())
    user, c = mpme()
    student, _ = binome(sujet, c)
    data = ok(commit(c.post, f"{API}/pme/sujets/{sujet.code}/candidature", CANDIDATURE, format="json"), 201)
    assert data["message"].startswith(f"Votre candidature pour le sujet {sujet.code} a bien été reçue")
    application = Application.objects.get(id=data["candidature"]["id"])
    assert application.sujet_id == sujet.id and application.guichet_id == sujet.guichet_id and application.status == "SUBMITTED"
    assert application.form_data["jeunes_chercheurs"] == ["Jeune Chercheuse"]
    # Meme circuit : la candidature est dans la file des evaluateurs.
    admin = client_for(make_user("ADMIN"))
    review = ok(admin.get(f"{API}/candidatures", {"scope": "review"}))
    assert str(application.id) in {row["id"] for row in review}
    # Une seule candidature active par sujet (contrainte unique partielle du Lot 0).
    assert err(c.post(f"{API}/pme/sujets/{sujet.code}/candidature", CANDIDATURE, format="json"), 409)["message"].startswith(
        "Votre entreprise a déjà"
    )
    # Le binome engage ne peut plus etre annule.
    invitation = InvitationBinome.objects.get(sujet=sujet, chercheur=student)
    assert c.post(f"{API}/pme/sujets/invitations/{invitation.id}/annulation").status_code == 409
    assert AuditLog.objects.filter(action="application.submit", resource_id=str(application.id)).exists()
    assert Notification.objects.filter(user=student, title__startswith="Candidature déposée").exists()
    # Le conflit d'interets du Lot 1a peut s'appuyer sur ce constat.
    from sujets.candidatures import est_porteur

    assert est_porteur(user.id, sujet.id)


def test_candidature_identity_rules(catalogue, mpme, binome):
    sujet = ouvrir(moyen())
    _, c = mpme()
    binome(sujet, c)
    err(c.post(f"{API}/pme/sujets/{sujet.code}/candidature", {**CANDIDATURE, "capitauxCongolais": False}, format="json"), 400)
    provincial = ouvrir(
        pick(
            niveau__in=["MOYEN", "LOURD"],
            porteurs_code__in=["MIXTE", "ENTREPRISES_PRIORITAIRES"],
            hors_ligne=False,
            guichet__isnull=False,
            province__gt="",
        )
    )
    binome(provincial, c)
    assert "province" in err(c.post(f"{API}/pme/sujets/{provincial.code}/candidature", CANDIDATURE, format="json"), 400)["message"]
    ok(
        c.post(f"{API}/pme/sujets/{provincial.code}/candidature", {**CANDIDATURE, "implantationProvince": provincial.province}, format="json"),
        201,
    )


def test_scenario_10_participation_hidden_from_jury_and_evaluators(catalogue, mpme, binome, make_user, commit):
    sujet = ouvrir(moyen())
    _, c = mpme()
    binome(sujet, c)
    data = ok(commit(c.post, f"{API}/pme/sujets/{sujet.code}/candidature", CANDIDATURE, format="json"), 201)["candidature"]
    application_id = data["id"]
    # L'entreprise voit sa participation (et la mention du formulaire).
    assert data["participation"]["montant"] == "15000.00" and data["participation"]["mention"].startswith("Ce champ est facultatif")
    # Chiffree au repos.
    stored = CandidatureEntreprise.objects.get(application_id=application_id)
    assert "15000" not in stored.participation_montant_chiffre and "40 000" not in stored.tresorerie_chiffre
    # Jury Special : aucun acces.
    for role in ("JURY", "JURY_OFFICER"):
        assert client_for(make_user(role)).get(f"{API}/pme/sujets/candidatures/{application_id}").status_code == 404
    # Evaluateur du guichet : la candidature, sans la participation ; ni dans la candidature du circuit existant.
    admin = client_for(make_user("ADMIN"))
    seen = ok(admin.get(f"{API}/pme/sujets/candidatures/{application_id}"))
    assert seen["participation"] is None and seen["confidentielVisible"] is False and seen["capaciteTechnique"]
    raw = admin.get(f"{API}/candidatures/{application_id}").content.decode()
    assert "15000" not in raw and "40 000" not in raw and "participation" not in raw.lower()
    # Responsable du suivi du sujet : seul tiers a lire la participation.
    officer = make_user("FOLLOWUP_OFFICER")
    ResponsableGuichet.objects.create(guichet=sujet.guichet, user=officer)
    assert (
        ok(client_for(officer).get(f"{API}/pme/sujets/candidatures/{application_id}"))["participation"]["tresorerie"]
        == "Trésorerie disponible : 40 000 USD"
    )
    other_officer = make_user("FOLLOWUP_OFFICER")
    assert client_for(other_officer).get(f"{API}/pme/sujets/candidatures/{application_id}").status_code == 404
    assert AuditLog.objects.filter(action="sujet.candidature_entreprise_read").count() == 2


# --- Notification d'ouverture (scenario 8) --------------------------------------------------------------------------------------


def test_scenario_8_capable_mpme_then_waiting_list_are_notified_once_at_opening(catalogue, mpme, make_user, commit):
    sujet = moyen()
    user, c = mpme()
    ok(c.put(f"{API}/pme/sujets/{sujet.code}/capacite", {"description": "Capacité démontrée."}, format="json"))
    student = make_user("STUDENT")
    ok(client_for(student).post(f"{API}/sujets/{sujet.code}/suivi"))
    professor = make_user("PROFESSOR")
    ok(client_for(professor).post(f"{API}/sujets/{sujet.code}/suivi"))

    def transition(vers):
        de = sujet.statut
        Sujet.objects.filter(id=sujet.id).update(statut=vers)
        sujet.refresh_from_db()
        history.record(sujet, evenement="TRANSITION", de_statut=de, de_phase=sujet.phase)

    commit(transition, SujetStatut.OUVERT)
    rows = list(Notification.objects.filter(type="SUJET_OUVERT").order_by("created_at"))
    assert [r.user_id for r in rows][0] == user.id  # l'entreprise est prevenue en premier
    assert {r.user_id for r in rows} == {user.id, student.id, professor.id}
    titre = capacite.titre(sujet)
    limite = capacite.date_fr(capacite.date_limite())
    expected = f"Bonne nouvelle : le sujet {sujet.code} : {titre} est financé et ouvert. Les candidatures sont reçues jusqu'au {limite}."
    assert all(r.body == expected for r in rows) and "—" not in expected
    # Une seule fois : une nouvelle ligne du journal ne renvoie rien.
    commit(history.record, sujet, evenement="CORRECTION", de_statut=SujetStatut.OUVERT)
    assert Notification.objects.filter(type="SUJET_OUVERT").count() == 3


def test_scheduled_opening_notifies_interested_accounts(catalogue, mpme, make_user, commit):
    sujet = moyen()
    user, c = mpme()
    ok(c.put(f"{API}/pme/sujets/{sujet.code}/capacite", {"description": "Capacité démontrée."}, format="json"))
    Sujet.objects.filter(id=sujet.id).update(statut=SujetStatut.OUVERTURE_PROGRAMMEE)
    sujet.refresh_from_db()
    commit(history.record, sujet, evenement="TRANSITION", de_statut=SujetStatut.VALIDE)
    assert Notification.objects.filter(user=user, type="SUJET_OUVERTURE_PROGRAMMEE").exists()


# --- Une meme entreprise, porteur et donneur d'ordre ---------------------------------------------------------------------------


def test_company_can_be_both_principal_and_carrier(catalogue, mpme):
    sujet = moyen()
    _, c = mpme(extra_roles=("PRINCIPAL",))
    ok(c.put(f"{API}/pme/sujets/{sujet.code}/capacite", {"description": "Capacité démontrée."}, format="json"))
    mine = ok(c.get(f"{API}/pme/sujets/mes-sujets"))
    assert mine["donneurOrdre"] == {"peutValider": True, "lien": "/tableau-de-bord/donneur-ordre/sujets"}
    assert mine["capacites"][0]["sujetCode"] == sujet.code
    other = moyen(code__gt=sujet.code)
    assert ok(c.get(f"{API}/pme/sujets/{other.code}"))["actionsMpme"]["valider"] is True
    _, plain = mpme()
    assert ok(plain.get(f"{API}/pme/sujets/mes-sujets"))["donneurOrdre"] == {"peutValider": False, "lien": None}


def test_texts_have_no_em_dash():
    for text in (
        capacite.MESSAGE_CAPACITE,
        capacite.MESSAGE_ACCUEIL,
        capacite.MESSAGE_OUVERT,
        capacite.MESSAGE_PROGRAMME,
        capacite.CLOSED_REASON,
    ):
        assert "—" not in text
