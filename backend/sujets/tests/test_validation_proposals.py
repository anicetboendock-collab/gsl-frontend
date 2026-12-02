"""
Lot 1 : « Proposer un sujet ou déposer une problématique » (GCL-SPEC-VAL-2026-01 §4.3, §7.3 ; scenarios 12, 13 et 14).

La voie 2 est le depot de verrou existant (`POST /problematiques`) : aucun second circuit de depot.
"""

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import CompanyProfile
from core.models import AuditLog
from guichets.models import Guichet
from notifications.models import Notification
from problems.models import Problem
from sujets.models import PropositionSujet, Sujet, SujetHistorique, SujetProblemLink, Validation
from sujets.proposals import jours_ouvres
from sujets.tests.test_validation import answers, decide, open_form, verify

pytestmark = pytest.mark.django_db
API = "/api/v1"


@pytest.fixture
def author(make_user, login):
    user = make_user("COMPANY")
    CompanyProfile.objects.create(user=user, name="Kamoto Copper Company", sector="MINES")
    verify(user)
    return login(user, APIClient()), user


PROPOSITION = {
    "titre": "Boulets de broyage en acier au chrome coulés localement",
    "problematique": (
        "Nos broyeurs consomment des boulets importés ; les délais de livraison dépassent quatre mois et les ruptures arrêtent la lixiviation."
    ),
    "livrable": "Prototype de boulets conformes et dossier d'industrialisation.",
    "produitActuel": "Boulets de 80 mm importés d'Afrique du Sud",
    "specifications": "Dureté 60 HRC, taux de casse inférieur à 1 %.",
    "province": "Lualaba",
    "disciplines": "métallurgie, génie mécanique",
    "guichetCode": "GCL-MVCS",
    "engagements": ["ESSAIS_SITE", "TUTEUR"],
    "volume": "2 400 tonnes par an",
    "prix": "1 150 USD la tonne",
    "absenceConflit": True,
}


def test_jours_ouvres():
    from datetime import date

    assert jours_ouvres(date(2026, 11, 6), 10) == date(2026, 11, 20)  # vendredi + 10 jours ouvres


def test_scenario_12_proposition_voie_1(catalogue, author, as_role, client, django_capture_on_commit_callbacks):
    c, user = author
    # Sujets proches des la saisie.
    proches = c.get(f"{API}/sujets/espace/proches", {"q": "boulets de broyage lixiviation", "guichet": "GCL-MVCS"}).json()["data"]
    assert proches and proches[0]["code"].startswith("MPE-")
    with django_capture_on_commit_callbacks(execute=True):
        response = c.post(f"{API}/sujets/espace/propositions", PROPOSITION, format="json")
    assert response.status_code == 201, response.content
    data = response.json()["data"]
    code = data["proposition"]["code"]
    assert code.startswith("PROP-") and data["sujetsProches"] and data["sujetsSecteur"]
    assert data["proposition"]["confidentiel"] == {"volume": "2 400 tonnes par an", "prix": "1 150 USD la tonne"}
    sujet = Sujet.objects.get(code=code)
    assert (sujet.statut, sujet.phase, sujet.publie, sujet.recueil) == ("PROPOSE_ENTREPRISE", "PROPOSE", False, "PROPOSITION")
    assert sujet.version_courante.source == "AUTEUR" and sujet.version_courante.livrable
    assert "2 400" not in PropositionSujet.objects.get(sujet=sujet).confidentiel_chiffre
    assert Notification.objects.filter(user=user, type="SUJET_PROPOSITION").exists()
    # Non visible du public pendant la revue.
    assert client.get(f"{API}/sujets/{code}").status_code == 404

    officer, _ = as_role("FOLLOWUP_OFFICER")
    queue = officer.get(f"{API}/admin/sujets/verification/propositions", {"statut": "EN_REVUE"}).json()["data"]
    assert [p["code"] for p in queue] == [code] and queue[0]["confidentiel"]["prix"] == "1 150 USD la tonne"
    admin, _ = as_role("ADMIN")
    assert admin.get(f"{API}/admin/sujets/verification/propositions").json()["data"][0]["confidentiel"] is None
    # Ajustements proposes, acceptes en ligne par l'auteur.
    response = officer.post(
        f"{API}/admin/sujets/verification/propositions/{code}/ajustements",
        {
            "cahier": {"livrable": "Prototype de boulets conformes, essais sur site et dossier d'industrialisation."},
            "niveau": "LOURD",
            "message": "Niveau lourd : essais industriels.",
        },
        format="json",
    )
    assert response.status_code == 200, response.content
    assert (
        officer.post(f"{API}/admin/sujets/verification/propositions/{code}/decision", {"decision": "RECEVABLE"}, format="json").status_code
        == 409
    )
    response = c.post(f"{API}/sujets/espace/propositions/{code}/ajustements", {"decision": "ACCEPTER"}, format="json")
    assert response.status_code == 200, response.content
    sujet.refresh_from_db()
    assert sujet.version_courante.numero == "1.1" and sujet.niveau == "LOURD" and sujet.apport_usd == 50000
    # Recevable : code dans la serie du guichet, publie, valide par son auteur.
    response = officer.post(
        f"{API}/admin/sujets/verification/propositions/{code}/decision", {"decision": "RECEVABLE", "code": "MPE-MVCS-P01"}, format="json"
    )
    assert response.status_code == 200, response.content
    sujet = Sujet.objects.get(code="MPE-MVCS-P01")
    assert sujet.publie and sujet.statut == "VALIDE" and sujet.phase == "VALIDE"
    auteur = Validation.objects.get(sujet=sujet)
    assert auteur.type == "AUTEUR" and auteur.version_id == sujet.version_courante_id
    indic = client.get(f"{API}/sujets/MPE-MVCS-P01/indicateurs").json()["data"]
    assert indic["proposition"] == "Sujet proposé par une entreprise" and indic["validations"] == 1
    mes = c.get(f"{API}/sujets/espace/mes-validations").json()["data"]
    assert mes["propositions"][0]["statut"] == "RECEVABLE"
    actions = set(AuditLog.objects.values_list("action", flat=True))
    assert {
        "sujet.proposition.submit",
        "sujet.proposition.adjust",
        "sujet.proposition.adjust_answer",
        "sujet.proposition.recevable",
        "sujet.transition",
    } <= actions


def test_proposition_d_un_sujet_marque_attend_l_institution(catalogue, author, as_role):
    c, _ = author
    response = c.post(f"{API}/sujets/espace/propositions", {**PROPOSITION, "guichetCode": "GCL-HCRC"}, format="json")
    code = response.json()["data"]["proposition"]["code"]
    officer, _ = as_role("FOLLOWUP_OFFICER")
    officer.post(
        f"{API}/admin/sujets/verification/propositions/{code}/decision", {"decision": "RECEVABLE", "code": "MPE-HCRC-P01"}, format="json"
    )
    sujet = Sujet.objects.get(code="MPE-HCRC-P01")
    assert sujet.institution_requise and sujet.statut == "VALIDATION_RECUE"


def test_proposition_non_recevable_jamais_supprimee(catalogue, author, as_role):
    c, _ = author
    code = c.post(f"{API}/sujets/espace/propositions", PROPOSITION, format="json").json()["data"]["proposition"]["code"]
    officer, _ = as_role("FOLLOWUP_OFFICER")
    assert (
        officer.post(f"{API}/admin/sujets/verification/propositions/{code}/decision", {"decision": "NON_RECEVABLE"}, format="json").status_code
        == 400
    )
    response = officer.post(
        f"{API}/admin/sujets/verification/propositions/{code}/decision",
        {"decision": "NON_RECEVABLE", "motif": "Hors du cadre d'un mémoire-projet."},
        format="json",
    )
    assert response.status_code == 200
    assert Sujet.objects.get(code=code).statut == "NON_CONFIRME"


def test_proposition_reservee_aux_donneurs_d_ordre_et_conflit(catalogue, as_role, author):
    student, _ = as_role("STUDENT")
    assert student.post(f"{API}/sujets/espace/propositions", PROPOSITION, format="json").status_code == 403
    c, _ = author
    response = c.post(f"{API}/sujets/espace/propositions", {**PROPOSITION, "absenceConflit": False}, format="json")
    assert response.json()["error"]["code"] == "CONFLIT_INTERETS"
    assert (
        c.post(f"{API}/sujets/espace/propositions", {**PROPOSITION, "guichetCode": "GCL-DSEC"}, format="json").json()["error"]["code"]
        == "SUJET_HORS_LIGNE"
    )


def _verrou(user):
    company = CompanyProfile.objects.get(user=user)
    return Problem.objects.create(
        company=company,
        guichet=Guichet.objects.get(code="GCL-MVCS"),
        title="Pièces d'usure pour concasseurs",
        description="Nos concasseurs consomment des mâchoires importées.",
        challenge="Produire localement des mâchoires en acier au manganèse aux mêmes tolérances.",
        status="SUBMITTED",
    )


def test_scenario_13_verrou_rapproche_ou_transforme(catalogue, author, as_role, django_capture_on_commit_callbacks):
    c, user = author
    problem = _verrou(user)
    officer, _ = as_role("FOLLOWUP_OFFICER")
    rows = officer.get(f"{API}/admin/sujets/verification/verrous").json()["data"]
    assert rows[0]["id"] == str(problem.id)
    with django_capture_on_commit_callbacks(execute=True):
        response = officer.post(f"{API}/admin/sujets/verification/verrous/{problem.id}/rapprocher", {"code": "MPE-MIN-01"}, format="json")
    assert response.status_code == 200, response.content
    assert (
        officer.post(f"{API}/admin/sujets/verification/verrous/{problem.id}/rapprocher", {"code": "MPE-MIN-01"}, format="json").status_code
        == 409
    )
    assert Notification.objects.filter(user=user, type="SUJET_INVITATION").exists()
    # Transforme en nouveau cahier, que le deposant valide en ligne.
    response = officer.post(
        f"{API}/admin/sujets/verification/verrous/{problem.id}/transformer",
        {
            "code": "MPE-MVCS-V01",
            "specifications": "Acier Hadfield, 12 % de manganèse.",
            "livrable": "Lot de mâchoires testées sur site.",
            "niveau": "MOYEN",
        },
        format="json",
    )
    assert response.status_code == 201, response.content
    sujet = Sujet.objects.get(code="MPE-MVCS-V01")
    assert (sujet.statut, sujet.publie, sujet.version_courante.source) == ("A_VALIDER", True, "INCUBATEUR")
    assert sujet.version_courante.problematique == problem.challenge
    assert set(SujetProblemLink.objects.filter(problem=problem).values_list("kind", flat=True)) == {"RAPPROCHE", "TRANSFORME"}
    mes = c.get(f"{API}/sujets/espace/mes-validations").json()["data"]
    assert {v["sujet"]["code"] for v in mes["verrous"]} == {"MPE-MIN-01", "MPE-MVCS-V01"}
    form = open_form(c, "MPE-MVCS-V01")
    assert c.post(f"{API}/sujets/MPE-MVCS-V01/validation", answers(form), format="json").status_code == 201
    validation = Validation.objects.get(sujet=sujet)
    assert decide(officer, validation.id).status_code == 200
    assert Sujet.objects.get(code="MPE-MVCS-V01").statut == "VALIDE"
    assert SujetHistorique.objects.filter(sujet=sujet, evenement="VERROU").exists()
    assert "sujet.verrou.link" in set(AuditLog.objects.values_list("action", flat=True))
    # Le verrou lui-meme n'est pas modifie (aucun second circuit de depot).
    problem.refresh_from_db()
    assert problem.status == "SUBMITTED" and problem.updated_at <= timezone.now()
