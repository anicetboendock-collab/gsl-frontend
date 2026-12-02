"""
Designation du responsable religieux par ses fideles, Prix du Bon Berger 2027 (TDR du Prix, section 5.3 ; note
GCL-SITE-2026-11-COR, 4.3) : eligibilite, unicite, responsable propose, trois reponses, confidentialite, dates.
"""

import datetime
import json

import pytest
from django.utils import timezone

from core.models import AuditLog
from dcl import calendar
from dcl.enums import RoleEglise, StatutDemande, Tradition
from dcl.models import DemandeAdhesion, DesignationBonBerger, FideleEglise, Projet
from dcl.services import designation

pytestmark = pytest.mark.django_db
URL = "/api/v1/dcl/moi/designation-bon-berger"
BASE = "/api/v1/dcl"
OPEN = datetime.datetime(2027, 3, 1, 10, 0, tzinfo=calendar.KINSHASA)
LAST_SECOND = datetime.datetime(2027, 7, 30, 23, 58, 59, tzinfo=calendar.KINSHASA)
CLOSING = datetime.datetime(2027, 7, 30, 23, 59, tzinfo=calendar.KINSHASA)
AFTER = datetime.datetime(2027, 8, 2, 9, 0, tzinfo=calendar.KINSHASA)
REPONSES = [
    "Il m'a encouragé en chaire à m'inscrire et m'a orienté vers l'Ambassadeur.",
    "Oui, il a accueilli le rendez-vous mensuel et la levée de fonds de mars.",
    "Mon atelier de couture a ouvert et emploie deux personnes.",
]


@pytest.fixture
def at(monkeypatch):
    """`at(moment)` : fige l'horloge du service de designation (controle serveur des dates)."""

    def _at(moment):
        monkeypatch.setattr(designation, "_now", lambda: moment)

    _at(OPEN)
    return _at


def _confirm(eglise, user, *, fraude=False, jusqu_au=None, statut=StatutDemande.RECOMMANDE):
    projet = Projet.objects.create(porteur=user, eglise=eglise, titre="P", description="D")
    decl = user.dcl_declarations.get(jusqu_au__isnull=True)
    demande = DemandeAdhesion.objects.create(
        user=user,
        eglise=eglise,
        declaration=decl,
        projet=projet,
        code_saisi="X",
        statut=statut,
        soumise_le=timezone.now(),
        echeance_le=timezone.now(),
    )
    return FideleEglise.objects.create(
        user=user, eglise=eglise, demande=demande, depuis=timezone.now(), jusqu_au=jusqu_au, annule_fraude=fraude
    )


def _post(client, responsable, reponses=None):
    return client.post(URL, {"responsableId": str(responsable.id), "reponses": reponses or REPONSES}, format="json")


@pytest.fixture
def confirmed(api, make_church, make_fidele):
    """Fidele confirme par sa communaute : `(client, fidele, eglise, pasteur)`."""
    eglise, pasteur = make_church(nom="Église du Bon Berger")
    fidele = make_fidele(eglise)
    _confirm(eglise, fidele)
    client, _ = api(user=fidele)
    return client, fidele, eglise, pasteur


# --- Eligibilite -------------------------------------------------------------------------------------------------


def test_only_confirmed_faithful_can_designate(at, api, make_church, make_fidele):
    eglise, pasteur = make_church()
    declared = make_fidele(eglise)  # inscrit et rattache a la communaute, jamais confirme
    client, _ = api(user=declared)
    state = client.get(URL).json()["data"]
    assert state["peutDesigner"] is False and state["motif"] == designation.NON_CONFIRME
    assert state["responsables"] == [] and state["eglise"] is None
    r = _post(client, pasteur)
    assert r.status_code == 403
    assert not DesignationBonBerger.objects.exists()


@pytest.mark.parametrize(
    "kwargs",
    [
        {"fraude": True},
        {"jusqu_au": timezone.now()},
        {"statut": StatutDemande.EN_ATTENTE},
    ],
    ids=["annule-pour-fraude", "retire", "demande-non-validee"],
)
def test_cancelled_or_withdrawn_membership_is_not_eligible(at, api, make_church, make_fidele, kwargs):
    eglise, pasteur = make_church()
    fidele = make_fidele(eglise)
    _confirm(eglise, fidele, **kwargs)
    client, _ = api(user=fidele)
    assert _post(client, pasteur).status_code == 403
    assert not DesignationBonBerger.objects.exists()


def test_confirmed_faithful_is_offered_only_the_leader_of_the_confirming_community(at, confirmed, make_church, add_role):
    client, fidele, eglise, pasteur = confirmed
    ambassadeur = add_role(eglise, RoleEglise.AMBASSADEUR)
    autre, autre_pasteur = make_church(nom="Autre communauté")
    state = client.get(URL).json()["data"]
    assert state["peutDesigner"] is True and state["ouverte"] is True
    assert state["eglise"]["id"] == str(eglise.id)
    assert [r["id"] for r in state["responsables"]] == [str(pasteur.id)]
    assert state["questions"] == list(designation.QUESTIONS)
    # Ni le responsable d'une autre communaute, ni un autre role de la sienne (Ambassadeur), ni n'importe quel compte.
    for intrus in (autre_pasteur, ambassadeur, fidele):
        assert _post(client, intrus).status_code == 400
    assert not DesignationBonBerger.objects.exists()
    r = _post(client, pasteur)
    assert r.status_code == 201, r.content
    row = DesignationBonBerger.objects.get()
    assert (row.eglise_id, row.responsable_id, row.fidele_id, row.edition_id) == (eglise.id, pasteur.id, fidele.id, 2027)


def test_leader_cannot_designate_himself(at, api, make_church, make_fidele):
    eglise, pasteur = make_church()
    make_fidele(eglise, user=pasteur)
    _confirm(eglise, pasteur)
    client, _ = api(user=pasteur)
    state = client.get(URL).json()["data"]
    assert state["peutDesigner"] is False and state["motif"] == designation.SANS_RESPONSABLE
    assert _post(client, pasteur).status_code == 403


def test_the_three_questions_are_those_of_the_tdr():
    assert designation.QUESTIONS == (
        "Votre responsable religieux vous a-t-il encouragé à vous inscrire et à entreprendre ? Comment ?",
        "A-t-il organisé ou relayé le rendez-vous mensuel du Contenu Local et la levée de fonds ?",
        "Qu’est-ce qui a changé dans votre vie ou dans votre activité grâce à son engagement ?",
    )


@pytest.mark.parametrize(
    "reponses",
    [[REPONSES[0], REPONSES[1], ""], [REPONSES[0], "   ", REPONSES[2]], REPONSES[:2], REPONSES + ["Quatrième"], ["x" * 2001, "a", "b"]],
    ids=["troisieme-vide", "blancs", "deux-reponses", "quatre-reponses", "trop-longue"],
)
def test_three_answers_are_mandatory(at, confirmed, reponses):
    client, _, _, pasteur = confirmed
    assert _post(client, pasteur, reponses).status_code == 400
    assert not DesignationBonBerger.objects.exists()


# --- Unicite --------------------------------------------------------------------------------------------------------


def test_each_faithful_designates_only_once(at, confirmed):
    client, fidele, _, pasteur = confirmed
    assert _post(client, pasteur).status_code == 201
    r = _post(client, pasteur, ["Autre", "Autre", "Autre"])
    assert r.status_code == 409
    assert DesignationBonBerger.objects.filter(fidele=fidele).count() == 1
    state = client.get(URL).json()["data"]
    assert state["dejaDesigne"] is True and state["peutDesigner"] is False and state["motif"] == designation.DEJA
    assert state["designeeLe"] and state["responsables"] == []


def test_once_even_after_changing_community(at, confirmed, make_church):
    client, fidele, eglise, pasteur = confirmed
    assert _post(client, pasteur).status_code == 201
    FideleEglise.objects.filter(user=fidele).update(jusqu_au=timezone.now())
    nouvelle, nouveau_pasteur = make_church(nom="Nouvelle communauté")
    _confirm(nouvelle, fidele)
    assert _post(client, nouveau_pasteur).status_code == 409
    assert DesignationBonBerger.objects.filter(fidele=fidele).count() == 1


# --- Dates (controle serveur, heure de Kinshasa) ---------------------------------------------------------------


def test_closes_on_30_july_2027_at_23_59_kinshasa_time(at, confirmed, api, make_church, make_fidele):
    client, _, _, pasteur = confirmed
    assert designation.cloture() == datetime.datetime(2027, 7, 30, 22, 59, tzinfo=datetime.UTC)
    at(CLOSING)
    state = client.get(URL).json()["data"]
    assert state["ouverte"] is False and state["peutDesigner"] is False and state["motif"] == designation.CLOSE
    assert _post(client, pasteur).status_code == 403
    at(AFTER)
    assert _post(client, pasteur).status_code == 403
    assert not DesignationBonBerger.objects.exists()
    at(LAST_SECOND)
    assert _post(client, pasteur).status_code == 201


# --- Confidentialite --------------------------------------------------------------------------------------------


def test_answers_are_encrypted_and_never_returned_to_the_faithful(at, confirmed):
    client, fidele, _, pasteur = confirmed
    body = json.dumps(_post(client, pasteur).json())
    body += json.dumps(client.get(URL).json())
    for text in REPONSES:
        assert text not in body
    row = DesignationBonBerger.objects.get()
    stored = " ".join([row.reponse_1_chiffree, row.reponse_2_chiffree, row.reponse_3_chiffree])
    assert all(text not in stored for text in REPONSES)
    # Journal : le fait de designer, jamais le contenu ni le responsable designe.
    log = AuditLog.objects.filter(action="dcl.prix_designation").get()
    logged = json.dumps([log.before_json, log.after_json])
    assert str(pasteur.id) not in logged and REPONSES[0] not in logged


def test_leader_sees_only_the_count_and_only_after_closing(at, confirmed, api, make_fidele, add_role):
    client, _, eglise, pasteur = confirmed
    assert _post(client, pasteur).status_code == 201
    second = make_fidele(eglise)
    _confirm(eglise, second)
    c2, _ = api(user=second)
    assert _post(c2, pasteur).status_code == 201
    cp, _ = api(user=pasteur)
    dashboard = f"{BASE}/eglises/{eglise.id}/tableau-de-bord"
    before = cp.get(dashboard).json()["data"]["designationsBonBerger"]
    assert before["visible"] is False and before["nombre"] is None
    at(AFTER)
    data = cp.get(dashboard).json()["data"]
    counted = data["designationsBonBerger"]
    assert counted == {"edition": 2027, "cloture": counted["cloture"], "visible": True, "nombre": 2}
    dump = json.dumps(data)
    assert all(text not in dump for text in REPONSES)
    assert str(second.id) not in dump
    # Les autres roles de la communaute (Ambassadeur) ne voient rien.
    ambassadeur = add_role(eglise, RoleEglise.AMBASSADEUR, charte_acceptee_le=timezone.now(), rang="TITULAIRE")
    ca, _ = api(user=ambassadeur)
    assert ca.get(dashboard).json()["data"]["designationsBonBerger"] is None
    # Le responsable n'a aucun acces aux temoignages.
    assert cp.get(f"{BASE}/prix-bon-berger/2027/temoignages").status_code == 403


@pytest.mark.parametrize("role", ["DCL_OFFICER", "ADMIN", "DCL_RELIGIOUS_VALIDATOR", "DCL_COMMUNITY", "FIDELE"])
def test_only_the_prize_committee_reads_testimonies(at, api, role):
    client, _ = api(role, mfa=True)
    assert client.get(f"{BASE}/prix-bon-berger/2027/temoignages").status_code == 403


def test_committee_reads_testimonies_without_their_authors(at, confirmed, api, make_church, make_fidele):
    client, fidele, eglise, pasteur = confirmed
    assert _post(client, pasteur).status_code == 201
    mosquee, imam = make_church(Tradition.MUSULMAN_VENDREDI, nom="Mosquée Al-Nour")
    croyant = make_fidele(mosquee)
    _confirm(mosquee, croyant)
    cm, _ = api(user=croyant)
    assert _post(cm, imam, ["Oui, par ses prêches.", "Oui.", "J'ai ouvert ma boutique."]).status_code == 201
    jury, juror = api("DCL_JURY", mfa=True)
    r = jury.get(f"{BASE}/prix-bon-berger/2027/temoignages?tradition=CHRETIEN_DIMANCHE")
    assert r.status_code == 200, r.content
    data = r.json()["data"]
    assert [c["eglise"]["nom"] for c in data["communautes"]] == ["Église du Bon Berger"]
    group = data["communautes"][0]
    assert group["nombre"] == 1 and group["fidelesConfirmes"] == 1 and group["responsable"] == pasteur.full_name
    assert [a["reponse"] for a in group["temoignages"][0]["reponses"]] == REPONSES
    dump = json.dumps(data)
    for secret in (str(fidele.id), fidele.email, fidele.full_name):
        assert secret not in dump
    everything = jury.get(f"{BASE}/prix-bon-berger/2027/temoignages").json()["data"]
    assert len(everything["communautes"]) == 2
    assert AuditLog.objects.filter(action="dcl.prix_temoignages_read", user_id=juror.id).count() == 2
    assert jury.get(f"{BASE}/prix-bon-berger/1999/temoignages").status_code == 404
