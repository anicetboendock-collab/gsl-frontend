"""
Lot 3b : tableau de suivi, export au format du fichier 7, indicateurs, campagnes d'invitation
(GCL-SPEC-VAL-2026-01 §7.2, §7.6, §9.4, §11.2 scenario 14 ; plan d'integration §6.2, §7.3 ; decision Q14).
"""

import io
import re
from datetime import timedelta
from pathlib import Path

import openpyxl
import pytest
from django.conf import settings
from django.core import mail
from django.db import DatabaseError, transaction
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import CompanyProfile
from core.models import AuditLog
from core.ratelimit import get_redis
from sujets import campagnes, suivi_export
from sujets.models import (
    CampagneInvitation,
    InvitationCampagne,
    InvitationCampagneStatut,
    OppositionCampagne,
    ResponsableGuichet,
    Sujet,
    SujetStatut,
)

pytestmark = pytest.mark.django_db
API = "/api/v1"
MODELE = Path(settings.BASE_DIR).parent / "docs/contenus/livrable-2026-11-07/livrable/7_Tableau_Suivi_Validation_Cahiers_des_Charges_GCL.xlsx"
EM_DASH = "—"
CSV = (
    "email;organisation;nom;fonction;telephone;type;province\n"
    "achats@mines-lualaba.cd;Société minière du Lualaba;Jean Achats;Directeur des achats;+243810000000;ENTREPRISE;Lualaba\n"
    "pas-une-adresse;Organisation X;;;;;\n"
    "ACHATS@mines-lualaba.cd;Doublon;;;;;\n"
    "contact@fec.cd;Fédération des entreprises;Marie Contact;;;FEDERATION;Kinshasa\n"
)
CAMPAGNE = {
    "nom": "Campagne mines Lualaba",
    "baseLegale": "INTERET_LEGITIME",
    "baseLegaleDetails": "Annuaire professionnel de la FEC, contacts achats publiés par les entreprises elles-mêmes.",
    "origineFichier": "Annuaire FEC 2026",
    "sujetsCodes": "MPE-MIN-01,MPE-MIN-02",
}


_CAPTURE = {}


@pytest.fixture(autouse=True)
def _on_commit(django_capture_on_commit_callbacks):
    """Envois planifies apres validation de la transaction (`transaction.on_commit`) : executes par `_launched`."""
    _CAPTURE["ctx"] = django_capture_on_commit_callbacks
    yield
    _CAPTURE.clear()


@pytest.fixture
def admin(as_role, catalogue):
    return as_role("ADMIN")[0]


def _upload(client, csv_text=CSV, **overrides):
    data = {**CAMPAGNE, **overrides}
    data["fichier"] = io.BytesIO(csv_text.encode("utf-8"))
    data["fichier"].name = "contacts.csv"
    return client.post(f"{API}/admin/sujets-campagnes", data, format="multipart")


def _launched(client):
    created = _upload(client)
    assert created.status_code == 201, created.content
    cid = created.json()["data"]["campagne"]["id"]
    with _CAPTURE["ctx"](execute=True):
        launched = client.post(f"{API}/admin/sujets-campagnes/{cid}/lancement")
    assert launched.status_code == 200, launched.content
    return cid


def _token(body: str) -> str:
    return re.search(r"/campagnes-sujets/([^/\s]+)\n", body).group(1)


def _unsubscribe_token(body: str) -> str:
    return re.search(r"/campagnes-sujets/desinscription/(\S+)", body).group(1)


def _company(make_user, login):
    user = make_user("COMPANY")
    CompanyProfile.objects.create(user=user, name="Société minière du Lualaba", sector="MINES")
    return login(user, APIClient()), user


# --- Export au format du fichier 7 -----------------------------------------------------------------------------


def test_export_xlsx_reproduit_le_modele(admin):
    response = admin.get(f"{API}/admin/sujets-suivi/export/xlsx")
    assert response.status_code == 200
    assert response["Content-Type"].startswith("application/vnd.openxmlformats")
    export = openpyxl.load_workbook(io.BytesIO(response.content))
    modele = openpyxl.load_workbook(MODELE)
    assert export.sheetnames == modele.sheetnames == ["Suivi des validations", "Synthèse"]
    ws, ref = export["Suivi des validations"], modele["Suivi des validations"]
    # Ligne 3 : memes en-tetes, dans le meme ordre (et identiques a la constante du module).
    assert [c.value for c in ws[3]] == [c.value for c in ref[3]] == list(suivi_export.EN_TETES)
    assert [c.value for c in ws[4]][:2] == [c.value for c in ref[4]][:2]  # ligne d'exemple conservee
    # Memes 464 codes, et memes valeurs calculees pour les colonnes issues des donnees (tous les sujets « À valider »).
    ours = {row[0]: row for row in ws.iter_rows(min_row=5, values_only=True)}
    theirs = {row[0]: row for row in ref.iter_rows(min_row=5, values_only=True)}
    assert len(ours) == 464 and set(ours) == set(theirs)
    for code, row in theirs.items():
        for col in "BCDEFGHIMR":
            i = ord(col) - ord("A")
            assert ours[code][i] == row[i], (code, col, ours[code][i], row[i])
    assert ws.freeze_panes == ref.freeze_panes == "C5"
    assert ws.auto_filter.ref == ref.auto_filter.ref == "A3:T468"
    dv = lambda sheet: sorted((d.formula1, str(d.sqref)) for d in sheet.data_validations.dataValidation)  # noqa: E731
    assert dv(ws) == dv(ref)
    # Feuille « Synthèse » : memes libelles et memes formules, cellule par cellule.
    syn, syn_ref = export["Synthèse"], modele["Synthèse"]
    cells = lambda sheet: {c.coordinate: c.value for row in sheet.iter_rows() for c in row if c.value is not None}  # noqa: E731
    assert cells(syn) == cells(syn_ref)
    assert EN_DASH_FREE(ws["A1"].value)
    assert AuditLog.objects.filter(action="sujet.suivi.export").exists()


def EN_DASH_FREE(text: str) -> bool:  # noqa: N802
    return EM_DASH not in (text or "")


def test_export_csv_en_tetes_du_modele(admin):
    response = admin.get(f"{API}/admin/sujets-suivi/export/csv")
    assert response.status_code == 200
    text = response.content.decode("utf-8-sig")
    lines = text.splitlines()
    assert lines[0].split(";") == list(suivi_export.EN_TETES)
    assert len(lines) == 465


def test_tableau_et_synthese_json(admin):
    rows = admin.get(f"{API}/admin/sujets-suivi").json()["data"]
    assert rows["total"] == 464
    first = rows["items"][0]
    assert first["statutValidation"] == "À valider" and first["statutSuivi"] == "A_VALIDER"
    synthese = admin.get(f"{API}/admin/sujets-suivi/synthese").json()["data"]["synthese"]
    assert synthese["total"] == 464
    by_g = {g["guichet"]: g for g in synthese["parGuichet"]}
    assert by_g["MVCS"]["cahiers"] == 58 and by_g["Transversal"]["cahiers"] == 40 and by_g["DSEC"]["cahiers"] == 16
    assert synthese["totauxGuichets"]["apportTotalUsd"] == 12_930_000
    assert synthese["participationConvenueUsd"] is None  # ADMIN : donnee confidentielle (doc 2 §10)
    assert synthese["portefeuilles"][0]["responsable"] == "Sans responsable affecté"
    filtered = admin.get(f"{API}/admin/sujets-suivi?guichet=TRANSVERSAL").json()["data"]
    assert filtered["total"] == 40


def test_observations_et_porteur_retenu_neutralisent_les_formules(admin):
    response = admin.put(
        f"{API}/admin/sujets-suivi/MPE-MIN-01/observations", {"observations": "=HYPERLINK(1)", "porteurRetenu": "MPME"}, format="json"
    )
    assert response.status_code == 200, response.content
    assert response.json()["data"]["porteurRetenu"] == "MPME"
    ws = openpyxl.load_workbook(io.BytesIO(admin.get(f"{API}/admin/sujets-suivi/export/xlsx").content))["Suivi des validations"]
    row = next(r for r in ws.iter_rows(min_row=5) if r[0].value == "MPE-MIN-01")
    assert row[16].value == "=HYPERLINK(1)" and row[16].data_type == "s"
    assert row[18].value == "MPME"
    csv_text = admin.get(f"{API}/admin/sujets-suivi/export/csv").content.decode("utf-8-sig")
    assert "'=HYPERLINK(1)" in csv_text
    assert AuditLog.objects.filter(action="sujet.suivi.observations").exists()


def test_statut_de_validation_colonne_m():
    s = Sujet(statut=SujetStatut.VALIDE_PROGRAMME)
    assert suivi_export.statut_suivi(s, None, False) == "VALIDE_PROGRAMME"
    s.statut = SujetStatut.OUVERT
    assert suivi_export.statut_suivi(s, None, True) == "VALIDE_PROGRAMME"
    assert suivi_export.statut_suivi(s, None, False) == "VALIDE"
    s.statut = SujetStatut.A_MODIFIER
    assert suivi_export.statut_suivi(s, None, False) == "VALIDE_MODIFICATIONS"
    for statut in (SujetStatut.A_VALIDER, SujetStatut.VALIDATION_RECUE, SujetStatut.PROPOSE_ENTREPRISE):
        s.statut = statut
        assert suivi_export.statut_suivi(s, None, False) == "A_VALIDER"
    s.statut = SujetStatut.NON_CONFIRME
    assert suivi_export.statut_suivi(s, None, False) == "NON_CONFIRME"


# --- Acces ------------------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "path",
    [
        "/admin/sujets-suivi",
        "/admin/sujets-suivi/synthese",
        "/admin/sujets-suivi/indicateurs",
        "/admin/sujets-suivi/export/xlsx",
        "/admin/sujets-suivi/export/csv",
        "/admin/sujets-campagnes",
    ],
)
def test_reserve_au_personnel(as_role, client, catalogue, path):
    assert client.get(API + path).status_code == 401
    for role in ("STUDENT", "COMPANY", "SME", "INSTITUTION", "PARTNER"):
        get_redis().flushdb()  # limite de connexions par adresse IP
        assert as_role(role)[0].get(API + path).status_code == 403, role
    for role in ("ADMIN", "COORDINATOR", "TECH_COMMITTEE", "FOLLOWUP_OFFICER"):
        get_redis().flushdb()
        assert as_role(role)[0].get(API + path).status_code == 200, role


def test_drapeau_ferme_404(settings, client, catalogue):
    settings.SUJETS_ENABLED = False
    for path in ("/admin/sujets-suivi", "/admin/sujets-suivi/export/xlsx", "/sujets-indicateurs", "/sujets-campagnes/jeton/x"):
        response = client.get(API + path)
        assert response.status_code == 404 and response.json()["error"]["code"] == "SUJETS_DISABLED"


def test_responsable_de_suivi_voit_son_guichet(make_user, login, guichets, catalogue):
    officer = make_user("FOLLOWUP_OFFICER")
    ResponsableGuichet.objects.create(guichet=guichets["GCL-MVCS"], user=officer)
    c = login(officer, APIClient())
    data = c.get(f"{API}/admin/sujets-suivi").json()["data"]
    assert data["total"] == Sujet.objects.filter(guichet__code="GCL-MVCS").count() > 0
    assert {r["guichetSuivi"] for r in data["items"]} == {"GCL-MVCS"}
    assert all(r["responsable"] == officer.full_name for r in data["items"])
    ws = openpyxl.load_workbook(io.BytesIO(c.get(f"{API}/admin/sujets-suivi/export/xlsx").content))["Suivi des validations"]
    assert ws.max_row - 4 == data["total"]
    # Observations et campagnes hors de son perimetre : refusees.
    assert c.put(f"{API}/admin/sujets-suivi/MPE-MIN-04/observations", {"observations": "x"}, format="json").status_code == 404
    assert _upload(c, sujetsCodes="MPE-MIN-04").status_code == 400
    assert _upload(c, sujetsCodes="MPE-MIN-01").status_code == 201
    # Lecture seule pour le coordonnateur : aucune ecriture.
    coord = make_user("COORDINATOR")
    cc = login(coord, APIClient())
    assert cc.put(f"{API}/admin/sujets-suivi/MPE-MIN-01/observations", {"observations": "x"}, format="json").status_code == 403
    assert _upload(cc).status_code == 403


def test_participation_reservee_aux_roles_habilites(as_role, catalogue):
    coord = as_role("COORDINATOR")[0]
    assert coord.get(f"{API}/admin/sujets-suivi/synthese").json()["data"]["synthese"]["participationConvenueUsd"] == "0"


def test_indicateurs_agreges_institutions_sans_dsec(as_role, catalogue):
    c = as_role("INSTITUTION")[0]
    data = c.get(f"{API}/sujets-indicateurs").json()["data"]["indicateurs"]
    assert data["guichetSensibleExclu"] is True and data["total"] == 464 - 16
    assert "DSEC" not in {g["libelle"] for g in data["parGuichet"]}
    assert "participationConvenueUsd" not in data
    assert as_role("STUDENT")[0].get(f"{API}/sujets-indicateurs").status_code == 403
    assert as_role("PARTNER")[0].get(f"{API}/sujets-indicateurs").status_code == 200


def test_indicateurs_internes(admin):
    data = admin.get(f"{API}/admin/sujets-suivi/indicateurs").json()["data"]["indicateurs"]
    assert data["total"] == 464
    assert data["programme"]["plafond"] == 0.2 and data["programme"]["partSurFinances"] is None
    assert data["apport"]["siTousValidesUsd"] == 12_930_000
    assert data["invitations"]["envoyees"] == 0 and data["invitations"]["tauxReponse"] is None


# --- Campagnes ------------------------------------------------------------------------------------------------------


def test_base_legale_obligatoire(admin):
    assert _upload(admin, baseLegale="").status_code == 400
    assert _upload(admin, baseLegaleDetails="trop court").status_code == 400
    assert _upload(admin, origineFichier="").status_code == 400
    assert _upload(admin, sujetsCodes="").status_code == 400  # aucun ciblage
    assert CampagneInvitation.objects.count() == 0


def test_creation_chiffre_les_contacts(admin):
    response = _upload(admin)
    assert response.status_code == 201, response.content
    campagne = response.json()["data"]["campagne"]
    assert campagne["statut"] == "BROUILLON" and campagne["statistiques"]["destinataires"] == 2
    assert {r["motif"] for r in campagne["rejets"]} == {"Adresse électronique invalide.", "Doublon dans le fichier."}
    assert campagne["sujets"] == ["MPE-MIN-01", "MPE-MIN-02"]
    inv = InvitationCampagne.objects.first()
    assert "@" not in inv.contact_chiffre and "Lualaba" not in inv.contact_chiffre  # chiffre au repos
    dest = admin.get(f"{API}/admin/sujets-campagnes/{campagne['id']}/destinataires").json()["data"]
    assert {d["emailMasque"] for d in dest} == {"a***@mines-lualaba.cd", "c***@fec.cd"}
    assert all("nom" not in d and "telephone" not in d for d in dest)
    assert len(mail.outbox) == 0  # brouillon : rien n'est envoye
    log = AuditLog.objects.get(action="sujet.campagne.creation")
    assert "mines-lualaba" not in str(log.after_json) and log.after_json["base_legale"] == "INTERET_LEGITIME"


def test_lancement_courriel_9_4_jeton_usage_unique(admin, make_user, login, client):
    _launched(admin)
    assert len(mail.outbox) == 2
    message = next(m for m in mail.outbox if m.to == ["achats@mines-lualaba.cd"])
    assert message.subject == "Société minière du Lualaba, ces sujets correspondent à vos achats : votre avis en dix minutes"
    assert "Chacun est financé et ouvert dès qu'une entreprise ou une institution confirme le besoin." in message.body
    assert "MPE-MIN-01" in message.body and "Vos réponses restent confidentielles." in message.body
    assert EM_DASH not in message.subject + message.body
    assert message.extra_headers["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"
    token = _token(message.body)
    # Ouverture publique du lien : sujets proposes, consultation notee.
    opened = client.get(f"{API}/sujets-campagnes/jeton/{token}")
    assert opened.status_code == 200, (token, opened.content)
    assert [s["code"] for s in opened.json()["data"]["invitation"]["sujets"]] == ["MPE-MIN-01", "MPE-MIN-02"]
    inv = InvitationCampagne.objects.get(jeton_empreinte=campagnes.sha256_hex(token))
    assert inv.consultee_le is not None
    # Jeton altere : introuvable.
    assert client.get(f"{API}/sujets-campagnes/jeton/{token[:-2]}xx").status_code == 404
    # Utilisation : session obligatoire, compte valideur, une seule fois.
    assert client.post(f"{API}/sujets-campagnes/jeton/{token}/utilisation").status_code == 401
    student, _ = make_user("STUDENT"), None
    assert login(student, APIClient()).post(f"{API}/sujets-campagnes/jeton/{token}/utilisation").status_code == 403
    company, user = _company(make_user, login)
    used = company.post(f"{API}/sujets-campagnes/jeton/{token}/utilisation")
    assert used.status_code == 200 and used.json()["data"]["redirection"] == "/entreprise/sujets"
    again = company.post(f"{API}/sujets-campagnes/jeton/{token}/utilisation")
    assert again.status_code == 410 and again.json()["error"]["code"] == "INVITATION_UTILISEE"
    assert client.get(f"{API}/sujets-campagnes/jeton/{token}").status_code == 410
    inv.refresh_from_db()
    assert inv.utilisee_par_id == user.id
    for action in ("sujet.campagne.creation", "sujet.campagne.lancement", "sujet.campagne.jeton.utilisation"):
        assert AuditLog.objects.filter(action=action).exists(), action


def test_jeton_expire(admin, client):
    _launched(admin)
    token = _token(mail.outbox[0].body)
    InvitationCampagne.objects.update(expire_le=timezone.now() - timedelta(minutes=1))
    response = client.get(f"{API}/sujets-campagnes/jeton/{token}")
    assert response.status_code == 410 and response.json()["error"]["code"] == "INVITATION_EXPIREE"


def test_campagne_annulee_rend_le_lien_inactif(admin, client):
    cid = _launched(admin)
    token = _token(mail.outbox[0].body)
    assert admin.post(f"{API}/admin/sujets-campagnes/{cid}/annulation").status_code == 200
    assert client.get(f"{API}/sujets-campagnes/jeton/{token}").status_code == 410
    assert admin.post(f"{API}/admin/sujets-campagnes/{cid}/lancement").status_code == 409


def test_desinscription_un_clic_definitive(admin, client):
    _launched(admin)
    message = next(m for m in mail.outbox if m.to == ["achats@mines-lualaba.cd"])
    token = _unsubscribe_token(message.body)
    assert client.get(f"{API}/sujets-campagnes/desinscription/{token}").json()["data"]["desinscrit"] is False
    # RFC 8058 : POST de la messagerie, corps form-urlencoded ignore.
    response = client.post(
        f"{API}/sujets-campagnes/desinscription/{token}", "List-Unsubscribe=One-Click", content_type="application/x-www-form-urlencoded"
    )
    assert response.status_code == 200 and response.json()["data"]["desinscrit"] is True
    assert client.post(f"{API}/sujets-campagnes/desinscription/{token}").status_code == 200  # idempotent
    assert OppositionCampagne.objects.count() == 1
    assert client.post(f"{API}/sujets-campagnes/desinscription/abc").status_code == 404
    # Relance : plus rien pour cette adresse.
    mail.outbox.clear()
    InvitationCampagne.objects.update(envoyee_le=timezone.now() - timedelta(days=8))
    campagnes.relancer_campagnes()
    assert [m.to for m in mail.outbox] == [["contact@fec.cd"]]
    # Nouvelle campagne avec la meme adresse : ecartee des l'import, jamais envoyee.
    mail.outbox.clear()
    _launched(admin)
    assert [m.to for m in mail.outbox] == [["contact@fec.cd"]]
    statuts = set(
        InvitationCampagne.objects.filter(email_empreinte=campagnes.email_empreinte("achats@mines-lualaba.cd")).values_list("statut", flat=True)
    )
    assert InvitationCampagneStatut.OPPOSITION in statuts
    # Liste d'opposition en ajout seul (declencheur PostgreSQL).
    with pytest.raises(DatabaseError), transaction.atomic():
        OppositionCampagne.objects.all().delete()
    assert AuditLog.objects.filter(action="sujet.campagne.desinscription").count() == 1


def test_relances_j7_et_j14(admin):
    _launched(admin)
    mail.outbox.clear()
    now = timezone.now()
    InvitationCampagne.objects.update(envoyee_le=now - timedelta(days=6))
    assert campagnes.relancer_campagnes() == 0
    InvitationCampagne.objects.update(envoyee_le=now - timedelta(days=7, minutes=1))
    assert campagnes.relancer_campagnes() == 2
    assert all(m.subject.startswith("Rappel : ") for m in mail.outbox)
    assert campagnes.relancer_campagnes() == 0  # une seule relance a J+7
    InvitationCampagne.objects.update(envoyee_le=now - timedelta(days=14, minutes=1))
    assert campagnes.relancer_campagnes() == 2
    assert campagnes.relancer_campagnes() == 0
    assert set(InvitationCampagne.objects.values_list("relances", flat=True)) == {2}


def test_lien_utilise_arrete_les_relances(admin, make_user, login):
    _launched(admin)
    token = _token(next(m for m in mail.outbox if m.to == ["achats@mines-lualaba.cd"]).body)
    company, _ = _company(make_user, login)
    assert company.post(f"{API}/sujets-campagnes/jeton/{token}/utilisation").status_code == 200
    mail.outbox.clear()
    InvitationCampagne.objects.update(envoyee_le=timezone.now() - timedelta(days=8))
    assert campagnes.relancer_campagnes() == 1
    assert [m.to for m in mail.outbox] == [["contact@fec.cd"]]


def test_tableau_colonnes_j_k_apres_campagne(admin):
    _launched(admin)
    row = next(r for r in admin.get(f"{API}/admin/sujets-suivi?q=MPE-MIN-01").json()["data"]["items"] if r["code"] == "MPE-MIN-01")
    assert row["entreprisesConsultees"].startswith("2 : ")
    assert "Société minière du Lualaba" in row["entreprisesConsultees"]
    assert row["dateEnvoi"] == timezone.localdate().isoformat()
    assert "@" not in row["entreprisesConsultees"]  # aucune coordonnee personnelle
    stats = admin.get(f"{API}/admin/sujets-suivi/indicateurs").json()["data"]["indicateurs"]["invitations"]
    assert stats["envoyees"] == 2 and stats["repondues"] == 0


def test_compte_existant_recoit_aussi_la_cloche(admin, make_user):
    from notifications.models import Notification

    user = make_user("COMPANY", email="achats@mines-lualaba.cd")
    _launched(admin)
    assert Notification.objects.filter(user=user, type="SUJET_INVITATION").count() == 1
