"""
Lot 1 : circuit de validation (GCL-SPEC-VAL-2026-01 §11.2, scenarios 1 a 6 et 14 ; GCL-SPEC-DASH-2026-01 §4.5, §4.6, §5).

Chaque test de scenario verifie aussi le journal d'audit (scenario 14).
"""

from datetime import timedelta

import pytest
from django.core import mail
from django.db import DatabaseError, transaction
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import CompanyProfile
from core.models import AuditLog
from core.ratelimit import get_redis
from notifications.models import Notification
from registration.models import RegistrationFiche
from research.models import InstitutionClassification
from sujets import validation as val
from sujets.models import (
    AffichageCahier,
    ConfirmationVersion,
    Sujet,
    SujetHistorique,
    Validation,
    VerificationValidation,
    VersionAConfirmer,
)
from sujets.services import load_catalogue

pytestmark = pytest.mark.django_db
API = "/api/v1"
MINES = "MPE-MIN-01"


# --- Aides ------------------------------------------------------------------------------------------------------------


@pytest.fixture
def company(make_user, login):
    """Donneur d'ordre (COMPANY par defaut) ; `verified=False` : fiche non encore recevable."""

    def _make(role="COMPANY", *, verified=True, name="Société minière du Lualaba", sector="MINES"):
        user = make_user(role)
        CompanyProfile.objects.create(user=user, name=name, sector=sector)
        if verified:
            verify(user)
        return login(user, APIClient()), user

    return _make


def verify(user):
    RegistrationFiche.objects.create(
        user=user, kind="DONNEUR_ORDRES", form_code="FE-GCL-DONNEUR-ORDRES-2026", schema_version="1", status="RECEVABLE"
    )


@pytest.fixture
def officer(as_role):
    return as_role("FOLLOWUP_OFFICER")


def open_form(client, code=MINES, type_="DONNEUR_ORDRE"):
    response = client.post(f"{API}/sujets/{code}/validation/ouverture", {"type": type_}, format="json")
    assert response.status_code == 200, response.content
    return response.json()["data"]


def answers(form, **extra):
    data = {
        "versionId": form["affichage"]["versionId"],
        "affichageId": form["affichage"]["id"],
        "avis": "VALIDE",
        "q1": "OUI_FREQUENT",
        "q4": "OUI",
        "q7": "1 200 tonnes par an",
        "q8": "450 USD la tonne rendue site",
        "q12": "J60",
        "q13": ["PRIX", "CERTIFICATION"],
        "q14": ["ESSAIS_SITE", "LETTRE_INTERET"],
        "q15": [{"nom": "Kat Chimie SARL", "province": "Haut-Katanga", "contact": "contact@katchimie.cd"}],
        "absenceConflit": True,
        "engagementAccepte": True,
        "nomAutorise": False,
        "signataireNom": "Jeanne Mbuyi",
        "signataireFonction": "Directrice des achats",
    }
    data.update(extra)
    return data


def submit(client, code=MINES, **extra):
    form = open_form(client, code)
    response = client.post(f"{API}/sujets/{code}/validation", answers(form, **extra), format="json")
    assert response.status_code == 201, response.content
    return response.json()["data"]


def decide(client, validation_id, decision="CONFIRMEE", motif=""):
    return client.post(f"{API}/admin/sujets/verification/validations/{validation_id}", {"decision": decision, "motif": motif}, format="json")


def statut(code=MINES):
    return Sujet.objects.get(code=code).statut


def audit_actions():
    return set(AuditLog.objects.values_list("action", flat=True))


# --- Drapeau ------------------------------------------------------------------------------------------------------------

LOT1_ROUTES = [
    ("get", f"/sujets/{MINES}/indicateurs"),
    ("post", f"/sujets/{MINES}/validation/ouverture"),
    ("put", f"/sujets/{MINES}/validation/brouillon"),
    ("post", f"/sujets/{MINES}/validation"),
    ("post", f"/sujets/{MINES}/validation-institutionnelle"),
    ("get", "/sujets/espace/a-valider"),
    ("get", "/sujets/espace/institution"),
    ("post", "/sujets/espace/validation-groupee"),
    ("get", "/sujets/espace/mes-validations"),
    ("get", "/sujets/espace/proches"),
    ("post", "/sujets/espace/propositions"),
    ("get", "/admin/sujets"),
    ("get", f"/admin/sujets/{MINES}/fiche"),
    ("post", f"/admin/sujets/{MINES}/publication"),
    ("post", f"/admin/sujets/{MINES}/versions"),
    ("post", f"/admin/sujets/{MINES}/relance"),
    ("get", "/admin/sujets/verification/validations"),
    ("get", "/admin/sujets/verification/propositions"),
    ("get", "/admin/sujets/verification/verrous"),
]


@pytest.mark.parametrize(("method", "path"), LOT1_ROUTES)
def test_lot1_routes_answer_404_when_the_module_is_closed(settings, catalogue, client, as_role, method, path):
    settings.SUJETS_ENABLED = False
    admin, _ = as_role("ADMIN")
    for c in (client, admin):
        response = getattr(c, method)(f"{API}{path}", {}, format="json")
        assert response.status_code == 404, (path, response.content)
        assert response.json()["error"]["code"] == "SUJETS_DISABLED"


# --- Scenarios 1 et 2 : fiche publique complete, sans bouton ni donnee confidentielle ------------------------------


def test_scenario_1_fiche_affiche_tous_les_champs_et_page_du_recueil(catalogue, client):
    data = client.get(f"{API}/sujets/{MINES}").json()["data"]
    cahier = data["cahier"]
    for field in ("verrou", "specifications", "criteresTrl", "nomenclatureBom", "protocoleEssai", "profilCandidats", "porteursAdmis"):
        assert cahier[field], field
    assert data["recueilPage"] and data["apportUsd"] in (20000, 30000, 50000)
    other = client.get(f"{API}/sujets/MPE-HGTT-A04").json()["data"]
    assert other["cahier"]["problematique"] and other["cahier"]["livrable"] and other["recueilPage"]


def test_scenario_2_visiteur_sans_bouton_ni_donnee_confidentielle(catalogue, client, company, officer):
    c, _ = company()
    v = submit(c)
    decide(officer[0], v["validation"]["id"])
    data = client.get(f"{API}/sujets/{MINES}").json()["data"]
    assert not any(data["actions"].values())
    indicateurs = client.get(f"{API}/sujets/{MINES}/indicateurs").json()["data"]
    assert indicateurs["validations"] == 1 and indicateurs["mentions"] == ["Validé par une entreprise du secteur mines"]
    body = str(client.get(f"{API}/sujets/{MINES}/indicateurs").content)
    assert "1 200 tonnes" not in body and "Lualaba" not in body
    assert client.post(f"{API}/sujets/{MINES}/validation/ouverture", {}, format="json").status_code == 401


# --- Scenario 3 : validation depuis un telephone, verification, accuse -------------------------------------------------


def test_scenario_3_validation_puis_verification_et_accuse(catalogue, company, officer, django_capture_on_commit_callbacks):
    c, user = company()
    with django_capture_on_commit_callbacks(execute=True):
        result = submit(c)
    numero = result["numero"]
    assert numero.startswith(f"VAL-{timezone.localdate().year}-")
    assert result["message"] == (
        f"Merci. Votre validation n° {numero} a bien été reçue. "
        "Nous la vérifions sous cinq jours ouvrés ; vous serez informé de l'ouverture du sujet."
    )
    assert any(numero in m.subject for m in mail.outbox) and Notification.objects.filter(user=user, type="SUJET_VALIDATION_RECUE").exists()
    assert statut() == "VALIDATION_RECUE"
    validation = Validation.objects.get(numero=numero)
    sujet = Sujet.objects.get(code=MINES)
    assert validation.version_id == sujet.version_courante_id and validation.empreinte == sujet.version_courante.empreinte
    assert validation.affiche_le and validation.affiche_le <= validation.cree_le
    with django_capture_on_commit_callbacks(execute=True):
        response = decide(officer[0], validation.id)
    assert response.status_code == 200, response.content
    assert response.json()["data"]["statutVerification"] == "CONFIRMEE"
    assert statut() == "VALIDE" and Sujet.objects.get(code=MINES).phase == "VALIDE"
    assert Notification.objects.filter(user=user, type="SUJET_VALIDATION_VERIFIEE").exists()
    transitions = list(SujetHistorique.objects.filter(sujet=sujet, evenement="TRANSITION").values_list("de_statut", "vers_statut"))
    assert transitions == [("A_VALIDER", "VALIDATION_RECUE"), ("VALIDATION_RECUE", "VALIDE")]
    assert {"sujet.validation.submit", "sujet.validation.verify", "sujet.transition"} <= audit_actions()
    # Sujet valide : plus de formulaire ; validation deja traitee.
    assert c.post(f"{API}/sujets/{MINES}/validation/ouverture", {}, format="json").json()["error"]["code"] == "SUJET_NON_VALIDABLE"
    assert decide(officer[0], validation.id).json()["error"]["code"] == "VALIDATION_DEJA_TRAITEE"


def test_aucune_validation_sans_affichage_du_cahier_courant(catalogue, company, as_role):
    c, user = company()
    form = open_form(c)
    stranger, _ = company(name="Autre")
    # Affichage d'un autre compte : refuse.
    other_form = open_form(stranger)
    response = c.post(f"{API}/sujets/{MINES}/validation", answers(form, affichageId=other_form["affichage"]["id"]), format="json")
    assert response.json()["error"]["code"] == "CAHIER_NON_AFFICHE"
    # Version devenue perimee entre l'affichage et l'envoi.
    admin, _ = as_role("ADMIN")
    assert (
        admin.post(
            f"{API}/admin/sujets/{MINES}/versions",
            {"cahier": {"specifications": "Nouvelle spécification."}, "changements": "Mise à jour."},
            format="json",
        ).status_code
        == 201
    )
    response = c.post(f"{API}/sujets/{MINES}/validation", answers(form), format="json")
    assert response.status_code == 409 and response.json()["error"]["code"] == "VERSION_PERIMEE"
    assert not Validation.objects.exists()
    assert AffichageCahier.objects.filter(user=user).count() == 1


def test_brouillon_enregistre_et_chiffre(catalogue, company):
    c, user = company()
    response = c.put(f"{API}/sujets/{MINES}/validation/brouillon", {"q1": "OUI_FREQUENT", "q7": "secret 900 t"}, format="json")
    assert response.status_code == 200 and response.json()["data"]["reponses"]["q7"] == "secret 900 t"
    from sujets.models import ValidationBrouillon

    row = ValidationBrouillon.objects.get(user=user)
    assert "q7" not in row.reponses and "900" not in row.confidentiel_chiffre
    assert open_form(c)["brouillon"]["reponses"]["q1"] == "OUI_FREQUENT"
    submit(c)
    assert not ValidationBrouillon.objects.exists()


# --- Scenario 4 : compte non verifie -----------------------------------------------------------------------------------


def test_scenario_4_validation_compte_non_verifie(catalogue, company, officer):
    c, user = company(verified=False)
    result = submit(c)
    validation = Validation.objects.get(numero=result["numero"])
    assert validation.compte_verifie is False and statut() == "VALIDATION_RECUE"
    form = open_form(c)
    assert c.post(f"{API}/sujets/{MINES}/validation", answers(form), format="json").json()["error"]["code"] == "VALIDATION_EXISTANTE"
    response = decide(officer[0], validation.id)
    assert response.status_code == 409 and response.json()["error"]["code"] == "COMPTE_NON_VERIFIE"
    assert statut() == "VALIDATION_RECUE" and not val.validations_requises_obtenues(Sujet.objects.get(code=MINES))
    verify(user)
    assert decide(officer[0], validation.id).status_code == 200
    assert statut() == "VALIDE"


# --- Scenario 5 : validation avec modifications, version 1.1, confirmation --------------------------------------------


def test_scenario_5_version_1_1_confirmee(catalogue, company, officer, django_capture_on_commit_callbacks):
    c, user = company()
    result = submit(c, avis="VALIDE_AVEC_MODIFICATIONS", q4="OUI_AVEC_MODIFICATIONS", q5="Teneur en CaO d'au moins 92 %.")
    decide(officer[0], result["validation"]["id"])
    assert statut() == "A_MODIFIER"
    with django_capture_on_commit_callbacks(execute=True):
        response = officer[0].post(
            f"{API}/admin/sujets/{MINES}/versions",
            {
                "cahier": {"specifications": "Chaux vive, teneur en CaO d'au moins 92 %."},
                "changements": "Spécifications corrigées (validation avec modifications).",
            },
            format="json",
        )
    assert response.status_code == 201, response.content
    assert response.json()["data"]["version"]["numero"] == "1.1" and response.json()["data"]["invitations"] == 1
    assert Notification.objects.filter(user=user, type="SUJET_VERSION_A_CONFIRMER").exists()
    assert statut() == "A_MODIFIER"
    invitation = VersionAConfirmer.objects.get()
    # Reponse impossible sans affichage de la nouvelle version.
    bad = c.post(
        f"{API}/sujets/espace/confirmations/{invitation.id}", {"reponse": "ACCEPTEE", "affichageId": result["validation"]["id"]}, format="json"
    )
    assert bad.json()["error"]["code"] == "CAHIER_NON_AFFICHE"
    opened = c.post(f"{API}/sujets/espace/confirmations/{invitation.id}/ouverture", format="json").json()["data"]
    assert opened["cahier"]["numero"] == "1.1" and opened["precedente"]["numero"] == "1.0"
    response = c.post(
        f"{API}/sujets/espace/confirmations/{invitation.id}", {"reponse": "ACCEPTEE", "affichageId": opened["affichage"]["id"]}, format="json"
    )
    assert response.status_code == 200, response.content
    assert statut() == "VALIDE"
    assert {"sujet.version.create", "sujet.version.confirm"} <= audit_actions()
    # La validation reste attachee a la version 1.0, sa confirmation a la 1.1.
    assert Validation.objects.get().version.numero == "1.0"


def test_nouvelle_version_reputee_acceptee_apres_sept_jours(catalogue, company, officer):
    c, _ = company()
    result = submit(c, avis="VALIDE_AVEC_MODIFICATIONS")
    decide(officer[0], result["validation"]["id"])
    officer[0].post(
        f"{API}/admin/sujets/{MINES}/versions", {"cahier": {"protocoleEssai": "Essai sur site."}, "changements": "Protocole."}, format="json"
    )
    assert val.accepter_tacitement() == 0
    assert val.accepter_tacitement(now=timezone.now() + timedelta(days=7, minutes=1)) == 1
    assert ConfirmationVersion.objects.get().reponse == "TACITE"
    assert statut() == "VALIDE"
    assert SujetHistorique.objects.filter(evenement="CONFIRMATION", motif__icontains="acceptation tacite").exists()
    assert val.accepter_tacitement(now=timezone.now() + timedelta(days=30)) == 0


def test_reimport_dun_sujet_valide_invite_le_valideur_sans_toucher_au_statut(catalogue, company, officer, catalogue_copy):
    c, _ = company()
    result = submit(c)
    decide(officer[0], result["validation"]["id"])
    payload, write = catalogue_copy()
    item = next(i for i in payload["sujets"] if i["code"] == MINES)
    item["specifications"] = item["specifications"] + " Conditionnement en big bags."
    report = load_catalogue(write(payload), log=lambda *_: None)
    assert report["new_versions"] == 1 and report["versions_a_confirmer"] == 1
    assert statut() == "VALIDE"
    invitation = VersionAConfirmer.objects.get()
    assert invitation.version.numero == "1.1" and invitation.validation.numero == result["numero"]
    assert SujetHistorique.objects.filter(evenement="NOUVELLE_VERSION", details__a_confirmer=True).exists()
    assert "sujet.version.reimport_flag" in audit_actions()


# --- Scenario 6 : conflit d'interets -----------------------------------------------------------------------------------


def test_scenario_6_conflit_interets_groupe(catalogue, company, officer):
    c, user = company()
    form = open_form(c)
    response = c.post(f"{API}/sujets/{MINES}/validation", answers(form, absenceConflit=False, societesGroupe=["Kat Chimie SARL"]), format="json")
    assert response.status_code == 409 and response.json()["error"]["code"] == "CONFLIT_INTERETS"
    assert not Validation.objects.exists() and statut() == "A_VALIDER"
    log = AuditLog.objects.get(action="sujet.validation.refused_conflict")
    assert log.user_id == user.id

    # Controle automatique (crochet du Lot 2b), a l'envoi puis de nouveau a la verification.
    flagged = {"on": False}

    def check(sujet, user_id, groupe):
        return "Une société de votre groupe est candidate." if flagged["on"] and str(user_id) == str(user.id) else None

    val.register_conflict_check(check)
    try:
        result = submit(c)
        flagged["on"] = True
        assert decide(officer[0], result["validation"]["id"]).json()["error"]["code"] == "CONFLIT_INTERETS"
        form = open_form(c)
    finally:
        val._CONFLICT_CHECKS.remove(check)


# --- Double validation (decision Q2) et validation institutionnelle ---------------------------------------------------


def _flagged():
    return Sujet.objects.filter(institution_requise=True, hors_ligne=False, publie=True).order_by("code").first()


def test_double_validation_entreprise_et_institution(catalogue, company, officer, make_user, login):
    sujet = _flagged()
    c, _ = company()
    v1 = submit(c, code=sujet.code)
    decide(officer[0], v1["validation"]["id"])
    assert statut(sujet.code) == "VALIDATION_RECUE"  # entreprise seule : pas « Validé »
    assert not val.validations_requises_obtenues(Sujet.objects.get(code=sujet.code))

    inst_user = make_user("INSTITUTION")
    inst = login(inst_user, APIClient())
    # Le formulaire du donneur d'ordre est reserve aux entreprises sur un sujet marque.
    response = inst.post(f"{API}/sujets/{sujet.code}/validation/ouverture", {"type": "DONNEUR_ORDRE"}, format="json")
    assert response.json()["error"]["code"] == "VALIDATION_INSTITUTIONNELLE_REQUISE"
    listed = inst.get(f"{API}/sujets/espace/institution", {"elargir": "true", "pageSize": 100}).json()["data"]
    assert sujet.code in [i["code"] for i in listed["items"]] and all(i["institutionRequise"] for i in listed["items"])
    form = open_form(inst, sujet.code, "INSTITUTIONNELLE")
    data = {
        "versionId": form["affichage"]["versionId"],
        "affichageId": form["affichage"]["id"],
        "avis": "ACCORDEE",
        "motif": "Conforme aux règles sanitaires applicables.",
        "absenceConflit": True,
        "engagementAccepte": True,
        "signataireNom": "Dr Kabila",
        "signataireFonction": "Directeur de la régulation",
    }
    response = inst.post(f"{API}/sujets/{sujet.code}/validation-institutionnelle", data, format="json")
    assert response.status_code == 201, response.content
    vid = response.json()["data"]["validation"]["id"]
    assert decide(officer[0], vid).json()["error"]["code"] == "COMPTE_NON_VERIFIE"
    InstitutionClassification.objects.create(user=inst_user, institution_type="AUTORITE", validated_at=timezone.now())
    assert decide(officer[0], vid).status_code == 200
    assert statut(sujet.code) == "VALIDE"
    indic = officer[0].get(f"{API}/sujets/{sujet.code}/indicateurs").json()["data"]
    assert indic["entreprises"] == 1 and indic["institutions"] == 1


def test_refus_institutionnel_motive_ne_valide_pas(catalogue, company, officer, make_user, login):
    sujet = _flagged()
    inst_user = make_user("INSTITUTION")
    InstitutionClassification.objects.create(user=inst_user, institution_type="AUTORITE", validated_at=timezone.now())
    inst = login(inst_user, APIClient())
    form = open_form(inst, sujet.code, "INSTITUTIONNELLE")
    base = {
        "versionId": form["affichage"]["versionId"],
        "affichageId": form["affichage"]["id"],
        "absenceConflit": True,
        "signataireNom": "A B",
        "signataireFonction": "Directeur",
    }
    assert inst.post(f"{API}/sujets/{sujet.code}/validation-institutionnelle", {**base, "avis": "REFUSEE"}, format="json").status_code == 400
    response = inst.post(
        f"{API}/sujets/{sujet.code}/validation-institutionnelle",
        {**base, "avis": "REFUSEE", "motif": "Risque éthique non couvert."},
        format="json",
    )
    assert response.status_code == 201
    decide(officer[0], response.json()["data"]["validation"]["id"])
    assert statut(sujet.code) == "A_VALIDER"
    # Un sujet non marque ne recoit pas de validation institutionnelle.
    other = inst.post(f"{API}/sujets/{MINES}/validation/ouverture", {"type": "INSTITUTIONNELLE"}, format="json")
    assert other.json()["error"]["code"] == "VALIDATION_INSTITUTIONNELLE_NON_REQUISE"


def test_dsec_aucune_action_en_ligne(catalogue, company, client):
    c, _ = company()
    response = c.post(f"{API}/sujets/MPE-DEF-01/validation/ouverture", {"type": "DONNEUR_ORDRE"}, format="json")
    assert response.status_code == 409 and response.json()["error"]["code"] == "SUJET_HORS_LIGNE"
    assert "hors ligne" in response.json()["error"]["message"]
    assert c.get(f"{API}/sujets/MPE-DEF-01/indicateurs").json()["data"]["procedureHorsLigne"]
    assert client.get(f"{API}/sujets/MPE-DEF-01/indicateurs").status_code == 404


# --- Confidentialite ------------------------------------------------------------------------------------------------


def test_blocs_c_et_d_confidentiels(catalogue, company, as_role, make_user, login):
    c, user = company()
    result = submit(c)
    vid = result["validation"]["id"]
    row = Validation.objects.get(id=vid)
    assert "1 200" not in row.confidentiel_chiffre and "q7" not in row.reponses
    # Proprietaire : toutes ses reponses.
    own = c.get(f"{API}/sujets/espace/validations/{vid}").json()["data"]
    assert own["confidentiel"]["q7"] == "1 200 tonnes par an" and own["valideur"] is None
    # Une autre entreprise : rien.
    other, _ = company(name="Concurrent SA")
    assert other.get(f"{API}/sujets/espace/validations/{vid}").status_code == 404
    assert other.get(f"{API}/admin/sujets/verification/validations/{vid}").status_code == 403
    assert "1 200" not in str(other.get(f"{API}/sujets/espace/mes-validations").content)
    # Membre du Jury Special : rien.
    for role in ("JURY", "JURY_OFFICER", "SME"):
        get_redis().flushdb()  # limite de connexions par adresse : un compte par role dans ce test
        jury, _ = as_role(role)
        assert jury.get(f"{API}/admin/sujets/verification/validations/{vid}").status_code == 403, role
        assert jury.get(f"{API}/admin/sujets/{MINES}/fiche").status_code == 403, role
        assert "1 200" not in str(jury.get(f"{API}/sujets/{MINES}/indicateurs").content)
    # Administrateur : identite et blocs A, B, E, F, sans les blocs C et D.
    admin, _ = as_role("ADMIN")
    seen = admin.get(f"{API}/admin/sujets/verification/validations/{vid}").json()["data"]
    assert seen["confidentiel"] is None and seen["confidentielMasque"] is True and seen["valideur"]["organisation"]
    fiche = admin.get(f"{API}/admin/sujets/{MINES}/fiche").json()["data"]
    assert "1 200" not in str(fiche)
    # Responsable du suivi, comite technique, coordonnateur : blocs C et D (lecture journalisee).
    for role in ("FOLLOWUP_OFFICER", "TECH_COMMITTEE", "COORDINATOR"):
        get_redis().flushdb()
        staff, _ = as_role(role)
        data = staff.get(f"{API}/admin/sujets/verification/validations/{vid}").json()["data"]
        assert data["confidentiel"]["q8"] == "450 USD la tonne rendue site", role
    assert AuditLog.objects.filter(action="sujet.validation.read_confidential").count() == 3


def test_validations_immuables_en_base(catalogue, company, officer):
    c, _ = company()
    result = submit(c)
    decide(officer[0], result["validation"]["id"])
    for qs, change in (
        (Validation.objects.all(), {"avis": "NON_CONFIRME"}),
        (VerificationValidation.objects.all(), {"motif": "x"}),
        (AffichageCahier.objects.all(), {"contexte": "X"}),
    ):
        with pytest.raises(DatabaseError), transaction.atomic():
            qs.update(**change)
        with pytest.raises(DatabaseError), transaction.atomic():
            qs.delete()


def test_complement_ajoute_sans_modifier_la_validation(catalogue, company):
    c, _ = company()
    result = submit(c, q14=[])
    vid = result["validation"]["id"]
    response = c.post(f"{API}/sujets/espace/validations/{vid}/complement", {"q6": "ISO 9001", "q9": "380 USD", "q14": ["TUTEUR"]}, format="json")
    assert response.status_code == 200, response.content
    data = response.json()["data"]
    assert data["reponses"]["q6"] == "ISO 9001" and data["confidentiel"]["q9"] == "380 USD" and data["reponses"]["q14"] == ["TUTEUR"]
    assert "q6" not in Validation.objects.get(id=vid).reponses


# --- Validation groupee, rubrique, lettre d'interet, relance, publication ---------------------------------------------


def test_validation_groupee(catalogue, company):
    c, _ = company()
    codes = ["MPE-MIN-02", "MPE-MIN-03"]
    items = []
    for code in codes:
        form = open_form(c, code)
        items.append(
            {
                "code": code,
                "versionId": form["affichage"]["versionId"],
                "affichageId": form["affichage"]["id"],
                "avis": "VALIDE",
                "q1": "OUI_OCCASIONNEL",
                "q4": "OUI",
            }
        )
    items.append({**items[0], "code": "MPE-MIN-04"})  # affichage d'un autre sujet : refuse, sans bloquer les autres
    body = {"items": items, "absenceConflit": True, "engagementAccepte": True, "signataireNom": "J M", "signataireFonction": "Acheteur"}
    data = c.post(f"{API}/sujets/espace/validation-groupee", body, format="json").json()["data"]
    assert data["envoyees"] == 2 and [r["ok"] for r in data["resultats"]] == [True, True, False]
    assert set(Validation.objects.values_list("origine", flat=True)) == {"GROUPEE"}
    assert {statut(c_) for c_ in codes} == {"VALIDATION_RECUE"}


def test_rubrique_sujets_a_valider(catalogue, company, as_role):
    c, _ = company(sector="MINES")
    submit(c)
    data = c.get(f"{API}/sujets/espace/a-valider", {"pageSize": 100}).json()["data"]
    assert data["routage"] in ("routage", "secteur") and data["total"] > 0
    mine = next(i for i in data["items"] if i["code"] == MINES)
    assert mine["maValidation"]["statutVerification"] == "EN_ATTENTE"
    wide = c.get(f"{API}/sujets/espace/a-valider", {"elargir": "true"}).json()["data"]
    assert wide["routage"] == "catalogue" and wide["total"] == 464
    student, _ = as_role("STUDENT")
    assert student.get(f"{API}/sujets/espace/a-valider").status_code == 403


def test_lettre_d_interet_signee_par_code(catalogue, company, settings):
    settings.SMS_DEMO_ECHO = True
    c, _ = company()
    result = submit(c)
    vid = result["validation"]["id"]
    assert result["validation"]["lettrePossible"] is True
    draft = c.get(f"{API}/sujets/espace/validations/{vid}/lettre/pdf")
    assert draft.status_code == 200 and draft["Content-Type"] == "application/pdf"
    sent = c.post(f"{API}/sujets/espace/validations/{vid}/lettre/code", {"canal": "EMAIL"}, format="json").json()["data"]
    body = {"signataireNom": "Jeanne Mbuyi", "signataireFonction": "Directrice des achats", "confirmation": True}
    assert (
        c.post(
            f"{API}/sujets/espace/validations/{vid}/lettre",
            {**body, "code": "000000" if sent["codeDemo"] != "000000" else "111111"},
            format="json",
        ).status_code
        == 400
    )
    response = c.post(f"{API}/sujets/espace/validations/{vid}/lettre", {**body, "code": sent["codeDemo"]}, format="json")
    assert response.status_code == 201, response.content
    assert response.json()["data"]["numero"].startswith("LI-")
    assert (
        c.post(f"{API}/sujets/espace/validations/{vid}/lettre/code", {"canal": "EMAIL"}, format="json").json()["error"]["code"]
        == "LETTRE_DEJA_SIGNEE"
    )
    assert "sujet.lettre.sign" in audit_actions()
    mes = c.get(f"{API}/sujets/espace/mes-validations").json()["data"]
    assert len(mes["lettres"]) == 1 and mes["validations"][0]["lettre"]["numero"]


def test_relance_texte_9_4(catalogue, company, as_role, django_capture_on_commit_callbacks):
    c, user = company(name="Gécamines SA")
    c.put(f"{API}/sujets/{MINES}/validation/brouillon", {"q1": "OUI_FREQUENT"}, format="json")
    officer, _ = as_role("FOLLOWUP_OFFICER")
    candidats = officer.get(f"{API}/admin/sujets/{MINES}/relance").json()["data"]
    assert candidats[0]["userId"] == str(user.id)
    with django_capture_on_commit_callbacks(execute=True):
        response = officer.post(
            f"{API}/admin/sujets/{MINES}/relance", {"userIds": [str(user.id)], "emails": ["achats@exemple.cd"]}, format="json"
        )
    assert response.json()["data"]["envoyees"] == 2
    subjects = {m.subject for m in mail.outbox}
    assert "Gécamines SA, ces sujets correspondent à vos achats : votre avis en dix minutes" in subjects
    body = next(m.body for m in mail.outbox if "Gécamines" in m.subject)
    assert body.startswith("Madame, Monsieur,\nL'Incubateur Génération Contenu Local finance des étudiants-chercheurs")
    assert MINES in body and "Vos réponses restent confidentielles." in body and "—" not in body
    assert "sujet.validation.relance" in audit_actions()


def test_publication_sans_notification(catalogue, as_role, django_capture_on_commit_callbacks):
    admin, _ = as_role("ADMIN")
    with django_capture_on_commit_callbacks(execute=True):
        assert admin.post(f"{API}/admin/sujets/{MINES}/publication", {"publie": False, "motif": "Relecture."}, format="json").status_code == 200
        assert Sujet.objects.get(code=MINES).phase == "PROPOSE"
        assert admin.post(f"{API}/admin/sujets/{MINES}/publication", {"publie": True, "motif": "Relu."}, format="json").status_code == 200
    assert Sujet.objects.get(code=MINES).phase == "PUBLIE"
    assert not Notification.objects.exists() and not mail.outbox
    assert SujetHistorique.objects.filter(sujet__code=MINES, evenement="PUBLICATION").count() == 2
    assert {"sujet.publish", "sujet.unpublish"} <= audit_actions()
    officer, _ = as_role("FOLLOWUP_OFFICER")
    assert officer.post(f"{API}/admin/sujets/{MINES}/publication", {"publie": False, "motif": "x y z"}, format="json").status_code == 403


def test_retrait_impossible_apres_une_validation(catalogue, company, as_role):
    c, _ = company()
    submit(c)
    admin, _ = as_role("ADMIN")
    assert admin.post(f"{API}/admin/sujets/{MINES}/publication", {"publie": False, "motif": "Relecture."}, format="json").status_code == 409


def test_administration_catalogue_et_fiche(catalogue, company, as_role):
    c, _ = company()
    submit(c)
    admin, _ = as_role("ADMIN")
    data = admin.get(f"{API}/admin/sujets", {"aVerifier": "true"}).json()["data"]
    assert data["total"] == 1 and data["items"][0]["enAttente"] == 1 and data["parStatut"] == {"VALIDATION_RECUE": 1}
    fiche = admin.get(f"{API}/admin/sujets/{MINES}/fiche").json()["data"]
    assert fiche["versions"][0]["numero"] == "1.0" and len(fiche["validations"]) == 1
    assert [h["evenement"] for h in fiche["historique"]][:2] == ["IMPORT", "VALIDATION"]
    queue = admin.get(f"{API}/admin/sujets/verification/validations", {"statut": "EN_ATTENTE"}).json()["data"]
    assert len(queue) == 1 and queue[0]["valideur"]["compteVerifie"] is True
    student, _ = as_role("STUDENT")
    assert student.get(f"{API}/admin/sujets").status_code == 403


def test_transition_interdite(catalogue):
    from core.errors import CodedError
    from sujets import workflow

    sujet = Sujet.objects.get(code=MINES)
    with pytest.raises(CodedError) as exc:
        workflow.transition(sujet, "OUVERT")
    assert exc.value.code == "TRANSITION_INTERDITE"


def test_scenario_6_porteur_candidat_refuse_a_l_envoi(catalogue, company):
    """Contrôle automatique : le valideur est lui-même candidat porteur du sujet (Lot 2b, `est_porteur`)."""
    from applications.models import Application

    c, user = company()
    sujet = Sujet.objects.get(code=MINES)
    Application.objects.create(user=user, guichet=sujet.guichet, sujet=sujet, applicant_profile="ENTREPRISE", status="SUBMITTED")
    form = open_form(c)
    response = c.post(f"{API}/sujets/{MINES}/validation", answers(form), format="json")
    assert response.status_code == 409 and response.json()["error"]["code"] == "CONFLIT_INTERETS"
    assert not Validation.objects.exists()
