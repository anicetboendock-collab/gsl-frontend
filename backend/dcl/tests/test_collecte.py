"""Scenarios C (calendrier), D (Session), E (comptage et dons), F (tranches et jalons), H (securite)."""

import datetime

import pytest
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from dcl import calendar, params
from dcl.enums import Tradition, TypeDimanche
from dcl.models import Dimanche, Don, FideleProfil, PresenceSession, Projet, PvComptage
from dcl.services import collecte

pytestmark = pytest.mark.django_db
BASE = "/api/v1/dcl"
JOUR = {Tradition.CHRETIEN_DIMANCHE: 7, Tradition.MUSULMAN_VENDREDI: 5, Tradition.ADVENTISTE_SABBAT: 6}


# --- C. Calendrier ------------------------------------------------------------------------------------


@pytest.mark.parametrize("tradition", list(Tradition.values))
def test_c1_monthly_meeting_is_last_worship_day_of_2027(tradition):
    for mois in range(1, 13):
        d = calendar.rendez_vous_mensuel(2027, mois, tradition)
        assert d.isoweekday() == JOUR[tradition] and d.month == mois
        assert (d + datetime.timedelta(days=7)).month != mois


def test_c1_known_dates():
    assert calendar.rendez_vous_mensuel(2027, 1, Tradition.CHRETIEN_DIMANCHE) == datetime.date(2027, 1, 31)
    assert calendar.rendez_vous_mensuel(2027, 1, Tradition.MUSULMAN_VENDREDI) == datetime.date(2027, 1, 29)
    assert calendar.rendez_vous_mensuel(2027, 1, Tradition.ADVENTISTE_SABBAT) == datetime.date(2027, 1, 30)


@pytest.mark.parametrize("tradition", list(Tradition.values))
def test_c2_fundraisers_2027(tradition, client):
    rows = client.get(f"{BASE}/dimanches?tradition={tradition}&annee=2027").json()["data"]
    levees = [r for r in rows if r["type"] == "LEVEE_FONDS"]
    assert [datetime.date.fromisoformat(r["date"]).month for r in levees] == [3, 6, 9, 12]
    for r in levees:
        d = datetime.date.fromisoformat(r["date"])
        # Dernier jour de culte du trimestre, sauf decembre 2027, avance (note COR 4.3, cahier F6 ; voir le test suivant).
        assert d.isoweekday() == JOUR[tradition] and ((d + datetime.timedelta(days=7)).month != d.month or d.month == 12)
        assert datetime.date.fromisoformat(r["clotureSoumissions"]) == d - datetime.timedelta(days=21)


def test_c2_fundraisers_2027_follow_the_published_table():
    """Tableau « Les levées de fonds 2027 » de la note GCL-SITE-2026-11-COR (4.3), mot pour mot."""
    expected = {
        Tradition.CHRETIEN_DIMANCHE: ["2027-03-28", "2027-06-27", "2027-09-26", "2027-12-19"],
        Tradition.MUSULMAN_VENDREDI: ["2027-03-26", "2027-06-25", "2027-09-24", "2027-12-17"],
        Tradition.ADVENTISTE_SABBAT: ["2027-03-27", "2027-06-26", "2027-09-25", "2027-12-18"],
    }
    for tradition, dates in expected.items():
        assert [calendar.levee_fonds(2027, t, tradition).isoformat() for t in (1, 2, 3, 4)] == dates
    # Hors 2027 : regle generale (dernier jour de culte du trimestre).
    assert calendar.levee_fonds(2028, 4, Tradition.CHRETIEN_DIMANCHE) == datetime.date(2028, 12, 31)


def test_c3_database_refuses_a_date_off_the_worship_day():
    with pytest.raises(IntegrityError), transaction.atomic():
        Dimanche.objects.create(date=datetime.date(2027, 1, 30), tradition=Tradition.CHRETIEN_DIMANCHE, type=TypeDimanche.MENSUEL)  # samedi
    with pytest.raises(IntegrityError), transaction.atomic():
        Dimanche.objects.create(
            date=datetime.date(2027, 1, 31), tradition=Tradition.ADVENTISTE_SABBAT, type=TypeDimanche.MENSUEL
        )  # dimanche sans report


def test_c4_sabbath_postponed_to_sunday(make_user):
    params.set_values({"sabbat_horaire": "DIMANCHE"}, make_user("ADMIN").id)
    d = calendar.levee_fonds(2027, 1, Tradition.ADVENTISTE_SABBAT)
    assert d == datetime.date(2027, 3, 28) and d.isoweekday() == 7
    collecte.ensure_levees(Tradition.ADVENTISTE_SABBAT, 2027)
    row = Dimanche.objects.get(tradition=Tradition.ADVENTISTE_SABBAT, type="LEVEE_FONDS", trimestre="2027T1")
    assert row.report_dimanche and row.date == d
    # Aucune collecte pendant les heures du sabbat : vendredi soir et samedi avant le coucher du soleil.
    assert calendar.pendant_sabbat(datetime.datetime(2027, 3, 26, 20, 0, tzinfo=calendar.KINSHASA))
    assert calendar.pendant_sabbat(datetime.datetime(2027, 3, 27, 12, 0, tzinfo=calendar.KINSHASA))
    assert not calendar.pendant_sabbat(datetime.datetime(2027, 3, 27, 20, 0, tzinfo=calendar.KINSHASA))


def test_c5_fundraiser_lists_only_its_tradition(client, make_church):
    dim, _ = make_church(Tradition.CHRETIEN_DIMANCHE, nom="Paroisse A")
    ven, _ = make_church(Tradition.MUSULMAN_VENDREDI, nom="Mosquée B")
    rows = client.get(f"{BASE}/dimanches?tradition=MUSULMAN_VENDREDI&annee=2027").json()["data"]
    levee = next(r for r in rows if r["type"] == "LEVEE_FONDS")
    names = [c["nom"] for c in client.get(f"{BASE}/dimanches/{levee['id']}").json()["data"]["communautes"]]
    assert names == ["Mosquée B"]


# --- D. Session ----------------------------------------------------------------------------------------


def _monthly(officer, eglise):
    co, _ = officer
    today = calendar.today()
    r = co.post(
        f"{BASE}/gcl/dimanches",
        {"annee": today.year, "mois": today.month, "tradition": eglise.tradition, "egliseHoteId": str(eglise.id), "theme": "Dieu et l'argent"},
        format="json",
    )
    assert r.status_code == 201, r.content
    return r.json()["data"]["id"]


def test_d1_d2_d3_qr_presence(api, make_church, make_fidele, officer):
    eglise, pasteur = make_church()
    cp, _ = api(user=pasteur)
    dim = _monthly(officer, eglise)
    fidele = make_fidele(eglise)
    qr = FideleProfil.objects.get(user=fidele).qr_jeton
    ok = cp.post(f"{BASE}/dimanches/{dim}/presences", {"qrCode": qr, "egliseId": str(eglise.id)}, format="json")
    assert ok.status_code == 201 and ok.json()["data"]["presences"] == 1
    bad = cp.post(f"{BASE}/dimanches/{dim}/presences", {"qrCode": "inconnu", "egliseId": str(eglise.id)}, format="json")
    assert bad.status_code == 403 and bad.json()["error"]["code"] == "QR_INVALIDE" and "inscription" in bad.json()["error"]["message"]
    again = cp.post(f"{BASE}/dimanches/{dim}/presences", {"qrCode": qr, "egliseId": str(eglise.id)}, format="json")
    assert again.json()["data"]["dejaEnregistre"] is True
    assert PresenceSession.objects.filter(user=fidele).count() == 1


# --- E. Comptage et dons --------------------------------------------------------------------------------


def _levee_id(j):
    t = calendar.parse_trimestre(Projet.objects.get(id=j["projet_id"]).trimestre_collecte)
    collecte.ensure_levees(j["eglise"].tradition, t[0])
    return str(
        Dimanche.objects.get(tradition=j["eglise"].tradition, type="LEVEE_FONDS", date=calendar.levee_fonds(*t, j["eglise"].tradition)).id
    )


@pytest.fixture
def counting(journey, api, add_role, monkeypatch):
    from dcl.enums import RoleEglise

    j = journey("ENVOYE_EGLISE")
    tresorier = add_role(j["eglise"], RoleEglise.TRESORIER)
    referent = add_role(j["eglise"], RoleEglise.REFERENT)
    externe = add_role(j["eglise"], RoleEglise.COMPTEUR_EXTERNE)
    j.update(
        {
            "ct": api(user=tresorier)[0],
            "cr": api(user=referent)[0],
            "ce": api(user=externe)[0],
            "tresorier": tresorier,
            "externe": externe,
        }
    )
    levee_id = _levee_id(j)
    # Le PV se saisit le jour meme de la levee de fonds (§6.2) : le scenario se place a cette date.
    with monkeypatch.context() as m:
        m.setattr(calendar, "today", lambda: Dimanche.objects.get(id=levee_id).date)
        r = j["ct"].post(
            f"{BASE}/pv-comptage",
            {
                "dimancheId": levee_id,
                "egliseId": str(j["eglise"].id),
                "lignes": [{"projetId": j["projet_id"], "devise": "USD", "montant": "1200"}],
            },
            format="json",
        )
    assert r.status_code == 201, r.content
    j["pv_id"] = r.json()["data"]["id"]
    return j


@pytest.mark.parametrize("delta,expected", [(-1, 409), (0, 201), (3, 201)])
def test_e0_pv_not_before_levee_date(journey, api, add_role, monkeypatch, delta, expected):
    """§6.2 : PV saisi le jour meme de la levee de fonds ; avant cette date (heure de Kinshasa) : 409 PV_AVANT_LEVEE."""
    from dcl.enums import RoleEglise

    j = journey("ENVOYE_EGLISE")
    ct = api(user=add_role(j["eglise"], RoleEglise.TRESORIER))[0]
    levee_id = _levee_id(j)
    levee_date = Dimanche.objects.get(id=levee_id).date
    monkeypatch.setattr(calendar, "today", lambda: levee_date + datetime.timedelta(days=delta))
    r = ct.post(
        f"{BASE}/pv-comptage",
        {"dimancheId": levee_id, "egliseId": str(j["eglise"].id), "lignes": [{"projetId": j["projet_id"], "devise": "USD", "montant": "5000"}]},
        format="json",
    )
    assert r.status_code == expected, r.content
    projet = Projet.objects.get(id=j["projet_id"])
    if expected == 409:
        assert r.json()["error"]["code"] == "PV_AVANT_LEVEE"
        assert not PvComptage.objects.filter(dimanche_id=levee_id).exists() and projet.statut == "ENVOYE_EGLISE"
    else:
        assert projet.statut == "EN_COLLECTE"


def test_e0_today_is_kinshasa_date(monkeypatch):
    """Le jour de reference est celui de Kinshasa : samedi 23h30 UTC = dimanche 00h30 a Kinshasa."""
    from django.utils import timezone as dj_tz

    moment = datetime.datetime(2026, 12, 26, 23, 30, tzinfo=datetime.UTC)
    monkeypatch.setattr(dj_tz, "now", lambda: moment)
    assert calendar.today() == datetime.date(2026, 12, 27)


def test_e1_three_signatures_without_external_do_not_lock(counting):
    for c in (counting["cp"], counting["ct"], counting["cr"]):
        assert c.post(f"{BASE}/pv-comptage/{counting['pv_id']}/signatures").status_code == 200
    assert PvComptage.objects.get(id=counting["pv_id"]).verrouille_le is None


def test_e2_e4_lock_with_external_and_only_locked_amounts_count(counting):
    projet = Projet.objects.get(id=counting["projet_id"])
    assert collecte.amounts(projet, published_only=False)["usd"] == "0"
    for c in (counting["cp"], counting["ct"], counting["ce"]):
        counting_resp = c.post(f"{BASE}/pv-comptage/{counting['pv_id']}/signatures")
    assert counting_resp.json()["data"]["verrouilleLe"]
    assert counting["cr"].post(f"{BASE}/pv-comptage/{counting['pv_id']}/signatures").status_code == 409
    with pytest.raises(Exception), transaction.atomic(), connection.cursor() as cursor:  # noqa: B017 - lignes en ajout seul
        cursor.execute("UPDATE dcl_pv_lignes SET montant = 1")
    projet.refresh_from_db()
    assert collecte.amounts(projet, published_only=False)["usd"] == "1200"
    assert projet.statut == "FINANCE"  # cible 1000 atteinte


def test_e3_unsigned_pv_alert_after_48h(counting):
    from dcl.tasks import watch_pv

    PvComptage.objects.filter(id=counting["pv_id"]).update(saisi_le=timezone.now() - datetime.timedelta(hours=49))
    assert watch_pv() == 1
    assert PvComptage.objects.get(id=counting["pv_id"]).alerte_le is not None
    assert watch_pv() == 0


def test_e5_published_at_d_plus_7_not_before(counting, client, monkeypatch):
    for c in (counting["cp"], counting["ct"], counting["ce"]):
        c.post(f"{BASE}/pv-comptage/{counting['pv_id']}/signatures")
    pv = PvComptage.objects.select_related("dimanche").get(id=counting["pv_id"])
    monkeypatch.setattr(calendar, "today", lambda: pv.dimanche.date + datetime.timedelta(days=6))
    assert client.get(f"{BASE}/projets/{counting['projet_id']}/transparence").json()["data"]["montantReuniPublie"]["usd"] == "0"
    monkeypatch.setattr(calendar, "today", lambda: pv.dimanche.date + datetime.timedelta(days=7))
    assert client.get(f"{BASE}/projets/{counting['projet_id']}/transparence").json()["data"]["montantReuniPublie"]["usd"] == "1200"


def test_e6_donor_name_public_only_with_consent(counting, client):
    url = f"{BASE}/projets/{counting['projet_id']}/dons"
    old = timezone.now() - datetime.timedelta(days=10)
    counting["ct"].post(
        url,
        {
            "canal": "MOBILE_MONEY",
            "devise": "USD",
            "montant": "10",
            "referenceOperateur": "MP1",
            "donateurNom": "Anne Visible",
            "affichageNomAutorise": True,
            "recuLe": old.isoformat(),
        },
        format="json",
    )
    counting["ct"].post(
        url,
        {
            "canal": "MOBILE_MONEY",
            "devise": "USD",
            "montant": "15",
            "referenceOperateur": "MP2",
            "donateurNom": "Bruno Discret",
            "recuLe": old.isoformat(),
        },
        format="json",
    )
    page = client.get(f"{BASE}/projets/{counting['projet_id']}/transparence").json()["data"]
    assert page["donateursAffiches"] == ["Anne Visible"]
    assert "Bruno" not in str(page)
    assert "GCL ne reçoit pas cet argent" in page["mention"]
    assert Don.objects.filter(projet_id=counting["projet_id"]).exclude(donateur_nom_chiffre="").count() == 2
    assert "Bruno" not in Don.objects.get(reference_operateur="MP2").donateur_nom_chiffre  # chiffre


def test_csv_import_matches_collect_reference(counting):
    ref = Projet.objects.get(id=counting["projet_id"]).reference_collecte
    csv = (
        "date;reference_collecte;reference_operateur;montant;devise;nom;contact;affichage_nom\n"
        f"2026-10-01;{ref};OP-1;25;USD;Claire;;oui\n"
        "2026-10-01;AUTRE;OP-2;5;USD;;;non\n"
        f"2026-10-01;{ref};OP-1;25;USD;;;non\n"
    )
    data = counting["ct"].post(f"{BASE}/projets/{counting['projet_id']}/dons/import", {"contenuCsv": csv}, format="json").json()["data"]
    assert data["importees"] == 1 and len(data["rejetees"]) == 2


def test_e7_no_payment_to_gcl_anywhere(client):
    from django.urls import get_resolver

    paths = [str(p.pattern) for p in get_resolver().url_patterns[0].url_patterns]  # api/v1
    schema = client.get("/api/docs/openapi.json").json()
    dcl_paths = [p for p in schema["paths"] if p.startswith("/dcl/")]
    assert dcl_paths and not any(word in p for p in dcl_paths for word in ("paiement", "payment", "checkout", "idolopay"))
    assert paths  # le module n'integre aucun prestataire de paiement
    import pathlib

    source = "".join(f.read_text() for f in pathlib.Path(__file__).resolve().parents[1].rglob("*.py") if "tests" not in f.parts)
    assert "idolopay" not in source.lower()


# --- F. Tranches et jalons ------------------------------------------------------------------------------


def _paid_first_tranche(counting):
    for c in (counting["cp"], counting["ct"], counting["ce"]):
        c.post(f"{BASE}/pv-comptage/{counting['pv_id']}/signatures")
    detail = counting["co"].get(f"{BASE}/projets/{counting['projet_id']}").json()["data"]
    t1, t2 = detail["tranches"]
    assert t1["statut"] == "DEBLOCABLE"
    assert counting["cp"].post(f"{BASE}/tranches/{t1['id']}/signature").status_code == 200
    assert counting["ct"].post(f"{BASE}/tranches/{t1['id']}/signature").status_code == 200
    assert counting["ct"].post(f"{BASE}/tranches/{t1['id']}/versement").status_code == 200
    assert Projet.objects.get(id=counting["projet_id"]).statut == "EN_ACCOMPAGNEMENT"
    return t2, detail


def test_f1_f2_signature_refused_until_milestone_attested(counting):
    t2, detail = _paid_first_tranche(counting)
    assert counting["ct"].post(f"{BASE}/tranches/{t2['id']}/signature").status_code == 409
    m3 = next(jl for jl in detail["jalons"] if jl["code"] == "M3")
    r = counting["co"].post(f"{BASE}/jalons/{m3['id']}/attestation", {"commentaire": "RCCM vérifié"}, format="json")
    assert r.status_code == 200 and r.json()["data"]["tranchesDeblocables"] == [2]
    assert counting["ct"].post(f"{BASE}/tranches/{t2['id']}/signature").status_code == 200


def test_f3_paid_only_with_both_signatures(counting):
    for c in (counting["cp"], counting["ct"], counting["ce"]):
        c.post(f"{BASE}/pv-comptage/{counting['pv_id']}/signatures")
    t1 = counting["co"].get(f"{BASE}/projets/{counting['projet_id']}").json()["data"]["tranches"][0]
    counting["ct"].post(f"{BASE}/tranches/{t1['id']}/signature")
    assert counting["ct"].post(f"{BASE}/tranches/{t1['id']}/versement").status_code == 409
    # Tableau de bord : « signeParMoi » pour le tresorier qui a signe, pas pour le pasteur (bouton « Signer » masque/affiche).
    eglise_id = counting["eglise"].id

    def mine(client):
        rows = client.get(f"{BASE}/eglises/{eglise_id}/tableau-de-bord").json()["data"]["tranchesDeblocables"]
        return next(r for r in rows if r["id"] == t1["id"])["signeParMoi"]

    assert mine(counting["ct"]) is True and mine(counting["cp"]) is False
    from dcl.models import Tranche

    with pytest.raises(IntegrityError), transaction.atomic():
        Tranche.objects.filter(id=t1["id"]).update(statut="VERSEE")


def test_f4_m12_requires_valid_gcl_attestation(counting):
    _, detail = _paid_first_tranche(counting)
    m12 = next(jl for jl in detail["jalons"] if jl["code"] == "M12")
    r = counting["co"].post(f"{BASE}/jalons/{m12['id']}/attestation", {}, format="json")
    assert r.status_code == 422 and r.json()["error"]["code"] == "ATTESTATION_GCL_REQUISE"
    from documents.models import OfficialDocument

    att = OfficialDocument.objects.create(
        number="GCL-ATT-2027-000001",
        verification_code="DCLTEST01",
        kind="ATTESTATION_GCL",
        title="Attestation GCL",
        object="Classe B",
        holder=counting["fidele"],
        holder_name="Fidèle",
        issued_at=timezone.now(),
        valid_until=calendar.today() + datetime.timedelta(days=365),
        content_hash="x" * 64,
    )
    assert counting["co"].post(f"{BASE}/jalons/{m12['id']}/attestation", {"attestationGclId": str(att.id)}, format="json").status_code == 200


def test_f5_mature_only_when_configured_conditions_are_met(counting):
    _paid_first_tranche(counting)
    url = f"{BASE}/projets/{counting['projet_id']}"
    assert counting["co"].post(f"{url}/statut", {"vers": "MATURE"}, format="json").status_code == 409
    codes = [c["code"] for c in params.get("conditions_maturite")]
    counting["co"].put(f"{url}/maturite", {"conditions": [{"code": c, "remplie": True} for c in codes[:3]]}, format="json")
    assert counting["co"].post(f"{url}/statut", {"vers": "MATURE"}, format="json").status_code == 409
    counting["co"].put(f"{url}/maturite", {"conditions": [{"code": codes[3], "remplie": True}]}, format="json")
    assert counting["co"].post(f"{url}/statut", {"vers": "MATURE"}, format="json").json()["data"]["statut"] == "MATURE"


def test_j8_ambassador_cannot_sign_pv_or_tranche(counting, add_role, api, make_fidele):
    from dcl.enums import RoleEglise

    amb = add_role(counting["eglise"], RoleEglise.AMBASSADEUR, rang="TITULAIRE", charte_acceptee_le=timezone.now())
    ca, _ = api(user=amb)
    assert ca.post(f"{BASE}/pv-comptage/{counting['pv_id']}/signatures").status_code == 403
    for c in (counting["cp"], counting["ct"], counting["ce"]):
        c.post(f"{BASE}/pv-comptage/{counting['pv_id']}/signatures")
    t1 = counting["co"].get(f"{BASE}/projets/{counting['projet_id']}").json()["data"]["tranches"][0]
    assert ca.post(f"{BASE}/tranches/{t1['id']}/signature").status_code == 403


# --- H. Securite et donnees ---------------------------------------------------------------------------------


def test_h1_treasurer_does_not_see_another_church(counting, make_church):
    other, _ = make_church()
    assert counting["ct"].get(f"{BASE}/eglises/{other.id}/tableau-de-bord").status_code == 404
    assert counting["ct"].get(f"{BASE}/eglises/{other.id}/dons").status_code == 404


def test_h2_external_counter_sees_only_pv_to_sign(counting):
    board = counting["ce"].get(f"{BASE}/eglises/{counting['eglise'].id}/tableau-de-bord").json()["data"]
    assert set(board) == {"eglise", "libelles", "mesRoles", "pvASigner"} and len(board["pvASigner"]) == 1
    counting["ce"].post(f"{BASE}/pv-comptage/{counting['pv_id']}/signatures")
    assert counting["ce"].get(f"{BASE}/eglises/{counting['eglise'].id}/pv-comptage").json()["data"] == []
    assert counting["ce"].get(f"{BASE}/eglises/{counting['eglise'].id}/membres").status_code == 403


def test_h3_abuse_report_creates_back_office_ticket(client, counting):
    r = client.post(
        f"{BASE}/signalements",
        {"projetId": counting["projet_id"], "nature": "PRESSION", "description": "On m'a demandé de payer pour déposer."},
        format="json",
    )
    assert r.status_code == 201 and r.json()["data"]["telephone"] == "+243 82 999 0005"
    tickets = counting["co"].get(f"{BASE}/gcl/signalements").json()["data"]
    assert tickets[0]["reference"] == r.json()["data"]["reference"] and "payer" in tickets[0]["description"]


def test_h4_personal_data_export(counting):
    r = counting["co"].get(f"{BASE}/gcl/fideles/{counting['fidele'].id}/export")
    assert r.status_code == 200 and "protection.donnees@generationcontenulocal.cd" in r.json()["data"]["responsableDuTraitement"]


def test_back_office_requires_mfa_and_permission(api):
    c, _ = api("DCL_OFFICER")  # sans double authentification
    assert c.get(f"{BASE}/gcl/projets").json()["error"]["code"] == "MFA_REQUIRED"
    f, _ = api("FIDELE")
    assert f.get(f"{BASE}/gcl/projets").status_code == 403


def test_feature_flag_hides_module(client, settings):
    settings.DCL_ENABLED = False
    assert client.get(f"{BASE}/eglises").status_code == 404
