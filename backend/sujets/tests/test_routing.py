"""
Lot 2a : routage des sujets vers les tableaux de bord (GCL-SPEC-DASH-2026-01 §4, §6, §7).

Matrice : pour un profil type de chaque role, l'ensemble visible est EXACTEMENT celui de la regle (recalculee ici en
Python, independamment des requetes) ; multi-appartenance ; propagation d'une modification ; le matching ne fait que
trier ; DSEC visible sans action ; candidature etudiant (age et niveau) ; propositions d'appui ; drapeau ferme.
"""

import datetime

import pytest
from django.utils import timezone

from core.permissions import AuthContext
from matching import domains as dom
from matching.engine import rank_sujets
from matching.profiles import DomainSet
from registration.models import RegistrationFiche
from sujets import routing
from sujets.models import ResponsableGuichet, Sujet, SujetPartenaire, SujetStatut
from sujets.routage_models import PropositionAppui
from sujets.services import create_version

pytestmark = pytest.mark.django_db
API = "/api/v1"
MASTER = {"M1", "M2", "ING5"}


def auth_of(user, *roles):
    return AuthContext(user_id=str(user.id), roles=list(roles), mfa_verified=True)


def fiche(user, kind, **answers):
    return RegistrationFiche.objects.create(user=user, kind=kind, form_code=f"FE-GCL-{kind}-2026", schema_version="2026.10", answers=answers)


def codes(qs):
    return set(qs.values_list("code", flat=True))


def expected(pred):
    return {s.code for s in Sujet.objects.filter(publie=True) if pred(s)}


def api_codes(client, espace, **params):
    out, page = [], 1
    while True:
        data = client.get(f"{API}/sujets-routage/{espace}", {"pageSize": 100, "page": page, **params}).json()["data"]
        out += [i["code"] for i in data["items"]]
        if page * 100 >= data["total"]:
            return out, data
        page += 1


@pytest.fixture
def student(as_role):
    client, user = as_role("STUDENT")
    fiche(user, "ETUDIANT", domaine="INGENIERIE_MINES", statut_academique="MASTER", date_naissance="1995-03-01")
    return client, user


# --- Matrice de routage ------------------------------------------------------------------------------------------------


def test_student_sees_exactly_domain_and_level_matches(catalogue, student):
    client, user = student
    want = expected(lambda s: "INGENIERIE_MINES" in s.domaines and MASTER & set(s.niveaux_admis))
    assert want and "MPE-MIN-01" in want
    assert codes(routing.for_student(auth_of(user, "STUDENT"))) == want
    got, data = api_codes(client, "etudiant")
    assert set(got) == want and len(got) == len(want) == data["total"]
    assert data["profil"]["niveaux"] == [
        {"value": v, "label": lbl} for v, lbl in (("M1", "Master 1"), ("M2", "Master 2"), ("ING5", "Dernière année d'ingénieur civil (bac + 5)"))
    ]
    # Rien d'autre : aucun sujet sans le domaine mines n'apparait.
    assert not Sujet.objects.filter(code__in=got).exclude(domaines__contains=["INGENIERIE_MINES"]).exists()
    assert len(got) < Sujet.objects.filter(publie=True).count()


def test_precise_level_m1_excludes_m2_only_subjects_and_greys_them(catalogue, as_role):
    client, user = as_role("STUDENT")
    fiche(user, "ETUDIANT", domaine="INGENIERIE_MINES", statut_academique="MASTER", niveau_etudes_precis="M1")
    want = expected(lambda s: "INGENIERIE_MINES" in s.domaines and "M1" in s.niveaux_admis)
    m2_only = expected(lambda s: "INGENIERIE_MINES" in s.domaines and "M1" not in s.niveaux_admis)
    assert m2_only, "le catalogue compte des sujets reserves au master 2"
    got, data = api_codes(client, "etudiant")
    assert set(got) == want
    greyed = {c["code"]: c for c in data["autresNiveaux"]}
    assert set(greyed) == m2_only
    card = next(iter(greyed.values()))
    assert card["eligible"] is False and "niveaux admis" in card["motif"] and card["actions"]["candidater"] is False
    assert "—" not in card["motif"]


def test_researcher_postdoc_routing(catalogue, as_role):
    from accounts.models import ResearcherProfile

    client, user = as_role("RESEARCHER")
    ResearcherProfile.objects.create(user=user, highest_degree="POST_DOCTORAT")
    fiche(user, "ETUDIANT", domaine="SANTE", statut_academique="DIPLOME")
    want = expected(lambda s: "SANTE" in s.domaines and {"CHERCHEUR", "POSTDOC"} & set(s.niveaux_admis))
    assert want
    got, _ = api_codes(client, "chercheur")
    assert set(got) == want
    # L'espace etudiant n'est pas le sien.
    assert client.get(f"{API}/sujets-routage/etudiant").status_code == 403


def test_licence_opens_nothing_until_parameter(catalogue, as_role, settings):
    _, user = as_role("STUDENT")
    fiche(user, "ETUDIANT", domaine="INGENIERIE_MINES", statut_academique="LICENCE")
    auth = auth_of(user, "STUDENT")
    assert codes(routing.for_student(auth)) == set()
    settings.SUJETS_LICENCE_OUVERTE = True
    assert codes(routing.for_student(auth)) == expected(lambda s: "INGENIERIE_MINES" in s.domaines and s.licence_conditionnelle)


def test_professor_sees_subjects_of_his_speciality(catalogue, as_role):
    client, user = as_role("PROFESSOR")
    fiche(user, "ENCADREUR", domaine="SANTE", sous_specialite="Toxicologie")
    want = expected(lambda s: "SANTE" in s.domaines)
    assert codes(routing.for_professor(auth_of(user, "PROFESSOR"))) == want
    got, _ = api_codes(client, "professeur")
    assert set(got) == want


def test_research_center_filiere_or_domains(catalogue, as_role):
    client, user = as_role("RESEARCH_CENTER")
    fiche(user, "LABORATOIRE", domaine="TEXTILE_CUIR", domaines_secondaires=["SPORT"])
    filieres = {f for f, ds in dom.FILIERE_DOMAINS.items() if {"TEXTILE_CUIR", "SPORT"} & set(ds)}
    want = expected(lambda s: {"TEXTILE_CUIR", "SPORT"} & set(s.domaines) or s.filiere_effective in filieres)
    got, _ = api_codes(client, "centre-recherche")
    assert set(got) == want
    # Sujets TRANSVERSAL rattaches a la filiere textile compris.
    assert Sujet.objects.filter(code__in=got, guichet_code="TRANSVERSAL", filiere_rattachement="TEXTILE").exists()


def test_guichet_officer_sees_all_subjects_of_his_guichet_published_or_not(catalogue, guichets, as_role):
    client, user = as_role("FOLLOWUP_OFFICER")
    ResponsableGuichet.objects.create(guichet=guichets["GCL-MVCS"], user=user)
    Sujet.objects.filter(code="MPE-MIN-02").update(publie=False, phase="PROPOSE")
    want = set(Sujet.objects.filter(guichet__code="GCL-MVCS").values_list("code", flat=True))
    assert len(want) == 96 and "MPE-MIN-02" in want
    got, data = api_codes(client, "guichet")
    assert set(got) == want
    assert data["items"][0]["trl"] is not None or data["items"][0]["recueil"] == "R275"
    assert codes(routing.visible_sujets(auth_of(user, "FOLLOWUP_OFFICER"))) == want


def test_partner_sees_its_perimeter_only(catalogue, guichets, as_role):
    from finance.models import Partner, PartnerMember

    client, user = as_role("PARTNER")
    partner = Partner.objects.create(name="Partenaire test")
    PartnerMember.objects.create(partner=partner, user=user)
    sujet = Sujet.objects.get(code="MPE-MIN-01")
    SujetPartenaire.objects.create(partner=partner, portee="SUJET", sujet=sujet)
    SujetPartenaire.objects.create(partner=partner, portee="GUICHET", guichet=guichets["GCL-SMAP"])
    SujetPartenaire.objects.create(partner=partner, portee="FILIERE", filiere="TEXTILE")
    want = expected(lambda s: s.code == "MPE-MIN-01" or s.guichet_id == guichets["GCL-SMAP"].id or s.filiere_effective == "TEXTILE")
    got, _ = api_codes(client, "partenaire")
    assert set(got) == want
    # Un autre partenaire ne voit rien.
    other, other_user = as_role("PARTNER")
    PartnerMember.objects.create(partner=Partner.objects.create(name="Autre"), user=other_user)
    assert api_codes(other, "partenaire")[0] == []


def test_admin_portfolios_group_every_subject_by_responsable(catalogue, guichets, as_role, make_user):
    admin, _ = as_role("ADMIN")
    officer = make_user("FOLLOWUP_OFFICER", full_name="Responsable MVCS")
    ResponsableGuichet.objects.create(guichet=guichets["GCL-MVCS"], user=officer)
    Sujet.objects.filter(code="MPE-SAN-01").update(responsable_override=officer)
    data = admin.get(f"{API}/sujets-routage/admin/portefeuilles").json()["data"]
    assert sum(g["total"] for g in data) == Sujet.objects.count() == 464
    mvcs = next(g for g in data if g["responsable"] and g["responsable"]["fullName"] == "Responsable MVCS")
    assert mvcs["total"] == 97 and "GCL-MVCS" in mvcs["guichets"]
    assert sum(c["nombre"] for c in mvcs["parPhase"]) == 97
    assert data[-1]["responsable"] is None  # sujets sans responsable affecte
    student, _ = as_role("STUDENT")
    assert student.get(f"{API}/sujets-routage/admin/portefeuilles").status_code == 403


# --- Regles transversales ------------------------------------------------------------------------------------------------


def test_multi_membership_same_object_in_five_dashboards(catalogue, guichets, student, as_role):
    from finance.models import Partner, PartnerMember

    s_client, _ = student
    p_client, prof = as_role("PROFESSOR")
    fiche(prof, "ENCADREUR", domaine="INGENIERIE_MINES", sous_specialite="Métallurgie")
    c_client, centre = as_role("RESEARCH_CENTER")
    fiche(centre, "LABORATOIRE", domaine="CHIMIE_ENVIRONNEMENT")
    g_client, officer = as_role("FOLLOWUP_OFFICER")
    ResponsableGuichet.objects.create(guichet=guichets["GCL-MVCS"], user=officer)
    pa_client, partner_user = as_role("PARTNER")
    partner = Partner.objects.create(name="Partenaire mines")
    PartnerMember.objects.create(partner=partner, user=partner_user)
    SujetPartenaire.objects.create(partner=partner, portee="FILIERE", filiere="MINES")
    sujet = Sujet.objects.get(code="MPE-MIN-01")
    ids = set()
    for client, espace in (
        (s_client, "etudiant"),
        (p_client, "professeur"),
        (c_client, "centre-recherche"),
        (g_client, "guichet"),
        (pa_client, "partenaire"),
    ):
        items = client.get(f"{API}/sujets-routage/{espace}", {"q": "MPE-MIN-01"}).json()["data"]["items"]
        assert [i["code"] for i in items] == ["MPE-MIN-01"], espace
        ids.add(items[0]["sujetId"])
    assert ids == {str(sujet.id)}
    assert Sujet.objects.filter(code="MPE-MIN-01").count() == 1


def test_a_change_of_the_subject_propagates_everywhere(catalogue, student, as_role):
    s_client, _ = student
    p_client, prof = as_role("PROFESSOR")
    fiche(prof, "ENCADREUR", domaine="SANTE")
    sujet = Sujet.objects.get(code="MPE-MIN-01")
    # Nouvelle version du cahier : le titre change partout, sans copie.
    content = {
        f: getattr(sujet.version_courante, f)
        for f in (
            "titre",
            "verrou",
            "specifications",
            "criteres_trl",
            "nomenclature_bom",
            "protocole_essai",
            "problematique",
            "livrable",
            "methode_terrain",
            "profil_candidats",
            "porteurs_admis",
        )
    }
    content["titre"] = "Titre revu par l'Incubateur"
    sujet.version_courante = create_version(sujet, content, source="INCUBATEUR")
    sujet.save(update_fields=["version_courante"])
    item = s_client.get(f"{API}/sujets-routage/etudiant", {"q": "MPE-MIN-01"}).json()["data"]["items"][0]
    assert item["titre"] == "Titre revu par l'Incubateur"
    # Correction des domaines : le sujet quitte l'espace etudiant (mines) et entre dans celui du professeur (sante).
    assert "MPE-MIN-01" not in api_codes(p_client, "professeur")[0]
    Sujet.objects.filter(pk=sujet.pk).update(domaines=["SANTE"])
    assert "MPE-MIN-01" in api_codes(p_client, "professeur")[0]
    assert "MPE-MIN-01" not in api_codes(s_client, "etudiant")[0]
    # Statut : l'etat affiche suit.
    Sujet.objects.filter(pk=sujet.pk).update(statut=SujetStatut.OUVERT, phase="FINANCE_OUVERT")
    item = p_client.get(f"{API}/sujets-routage/professeur", {"q": "MPE-MIN-01"}).json()["data"]["items"][0]
    assert item["phase"] == "FINANCE_OUVERT"


def test_matching_only_reorders_the_visible_set(catalogue, student):
    client, user = student
    visible = list(routing.for_student(auth_of(user, "STUDENT")))
    ranked = rank_sujets(DomainSet(principal="INGENIERIE_MINES"), visible)
    assert sorted(s.code for s, _ in ranked) == sorted(s.code for s in visible)
    scores = [sc.score for _, sc in ranked]
    assert scores == sorted(scores, reverse=True)
    # Ouvrir un sujet le fait monter, sans changer l'ensemble.
    last = ranked[-1][0]
    Sujet.objects.filter(pk=last.pk).update(phase="FINANCE_OUVERT")
    got, _ = api_codes(client, "etudiant")
    assert set(got) == {s.code for s in visible} and got.index(last.code) < len(got) - 1


def test_elargir_shows_the_whole_readable_catalogue(catalogue, student):
    client, _ = student
    got, data = api_codes(client, "etudiant", elargir="true")
    assert data["elargi"] is True and len(got) == 464


def test_dsec_subjects_are_routed_but_offline(catalogue, as_role):
    client, user = as_role("STUDENT")
    fiche(user, "ETUDIANT", domaine="DEFENSE_SECURITE", statut_academique="DOCTORAT")
    items = client.get(f"{API}/sujets-routage/etudiant", {"pageSize": 100}).json()["data"]["items"]
    dsec = [i for i in items if i["horsLigne"]]
    assert dsec, "les sujets DSEC sont routes"
    assert all(not any(i["actions"].values()) and "hors ligne" in i["horsLigneMessage"] for i in dsec)


def test_dashboard_requires_the_matching_role(catalogue, as_role, client):
    prof, _ = as_role("PROFESSOR")
    assert prof.get(f"{API}/sujets-routage/partenaire").status_code == 403
    assert prof.get(f"{API}/sujets-routage/inconnu").status_code == 404
    assert client.get(f"{API}/sujets-routage/etudiant").status_code == 401


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", "/sujets-routage/etudiant"),
        ("get", "/sujets-routage/admin/portefeuilles"),
        ("post", "/sujets-routage/MPE-MIN-01/candidature"),
        ("put", "/sujets-routage/MPE-MIN-01/appui/ENCADRER"),
        ("delete", "/sujets-routage/MPE-MIN-01/appui/ENCADRER"),
        ("get", "/admin/sujets-partenaires"),
        ("delete", "/admin/sujets-partenaires/00000000-0000-0000-0000-000000000000"),
    ],
)
def test_flag_off_answers_404(settings, as_role, method, path):
    settings.SUJETS_ENABLED = False
    admin, _ = as_role("ADMIN")
    response = getattr(admin, method)(f"{API}{path}", {}, format="json")
    assert response.status_code == 404 and response.json()["error"]["code"] == "SUJETS_DISABLED"


# --- Candidature etudiant sur sujet (circuit existant, age et niveau) ----------------------------------------------------


def _open(code):
    Sujet.objects.filter(code=code).update(statut=SujetStatut.OUVERT, phase="FINANCE_OUVERT")
    return Sujet.objects.get(code=code)


def test_student_candidature_reuses_applications_with_sujet(catalogue, student):
    from applications.models import Application

    client, user = student
    sujet = _open("MPE-MIN-01")
    card = client.get(f"{API}/sujets-routage/etudiant", {"q": "MPE-MIN-01"}).json()["data"]["items"][0]
    assert card["actions"]["candidater"] is True
    response = client.post(f"{API}/sujets-routage/MPE-MIN-01/candidature", {"motivation": "Intérêt"}, format="json")
    assert response.status_code == 201, response.content
    data = response.json()["data"]
    application = Application.objects.get(id=data["applicationId"])
    assert application.sujet_id == sujet.id and application.guichet_id == sujet.guichet_id and application.status == "DRAFT"
    assert data["sujetId"] == str(sujet.id) and data["href"] == f"/etudiant/candidatures/{application.id}"
    # Contrat JSON des candidatures inchange : `sujet` n'est pas rendu par la route existante.
    assert "sujet" not in client.get(f"{API}/candidatures/{application.id}").json()["data"]
    assert client.post(f"{API}/sujets-routage/MPE-MIN-01/candidature", {}, format="json").status_code == 409
    card = client.get(f"{API}/sujets-routage/etudiant", {"q": "MPE-MIN-01"}).json()["data"]["items"][0]
    assert card["etat"]["candidature"]["id"] == str(application.id) and card["actions"]["candidater"] is False


def test_candidature_refused_when_subject_not_open(catalogue, student):
    client, _ = student
    assert client.post(f"{API}/sujets-routage/MPE-MIN-01/candidature", {}, format="json").status_code == 409


def test_candidature_level_control(catalogue, as_role):
    client, user = as_role("STUDENT")
    fiche(user, "ETUDIANT", domaine="INGENIERIE_MINES", statut_academique="MASTER", niveau_etudes_precis="M1", date_naissance="1995-01-01")
    code = next(s.code for s in Sujet.objects.filter(guichet__isnull=False, hors_ligne=False) if s.niveaux_admis and "M1" not in s.niveaux_admis)
    _open(code)
    response = client.post(f"{API}/sujets-routage/{code}/candidature", {}, format="json")
    assert response.status_code == 400 and "niveaux admis" in response.json()["error"]["message"]


@pytest.mark.parametrize(("years", "status"), [(40, 400), (39, 201)])
def test_candidature_age_control_bounds(catalogue, as_role, years, status):
    client, user = as_role("STUDENT")
    today = timezone.localdate()
    birth = today.replace(year=today.year - years) if not (today.month == 2 and today.day == 29) else datetime.date(today.year - years, 2, 28)
    fiche(user, "ETUDIANT", domaine="INGENIERIE_MINES", statut_academique="MASTER", date_naissance=birth.isoformat())
    _open("MPE-MIN-01")
    response = client.post(f"{API}/sujets-routage/MPE-MIN-01/candidature", {}, format="json")
    assert response.status_code == status, response.content
    if status == 400:
        assert "40 ans" in response.json()["error"]["message"]


# --- Propositions d'appui ------------------------------------------------------------------------------------------------


def test_professor_offers_to_supervise_and_withdraws(catalogue, as_role):
    client, user = as_role("PROFESSOR")
    fiche(user, "ENCADREUR", domaine="INGENIERIE_MINES")
    response = client.put(f"{API}/sujets-routage/MPE-MIN-01/appui/ENCADRER", {"message": "Disponible"}, format="json")
    assert response.status_code == 200 and response.json()["data"]["statut"] == "ACTIVE"
    card = client.get(f"{API}/sujets-routage/professeur", {"q": "MPE-MIN-01"}).json()["data"]["items"][0]
    assert card["etat"]["appuis"] == ["ENCADRER"] and card["actions"]["PORTER"] is False
    assert client.put(f"{API}/sujets-routage/MPE-MIN-01/appui/PORTER", {}, format="json").status_code == 403
    assert client.delete(f"{API}/sujets-routage/MPE-MIN-01/appui/ENCADRER").json()["data"]["statut"] == "RETIREE"
    assert PropositionAppui.objects.filter(user=user).count() == 1


def test_center_carries_and_partner_contributes_within_perimeter(catalogue, as_role):
    from finance.models import Partner, PartnerMember

    centre, _ = as_role("RESEARCH_CENTER")
    for nature in ("PORTER", "CO_PORTER", "ACCUEILLIR_ESSAIS"):
        assert centre.put(f"{API}/sujets-routage/MPE-MIN-01/appui/{nature}", {}, format="json").status_code == 200
    assert centre.put(f"{API}/sujets-routage/MPE-DEF-01/appui/PORTER", {}, format="json").status_code == 409  # DSEC
    partner_client, user = as_role("PARTNER")
    partner = Partner.objects.create(name="P")
    PartnerMember.objects.create(partner=partner, user=user)
    assert (
        partner_client.put(f"{API}/sujets-routage/MPE-MIN-01/appui/CONTRIBUER", {"contributions": ["DONNEES"]}, format="json").status_code == 403
    )
    SujetPartenaire.objects.create(partner=partner, portee="SUJET", sujet=Sujet.objects.get(code="MPE-MIN-01"))
    assert partner_client.put(f"{API}/sujets-routage/MPE-MIN-01/appui/CONTRIBUER", {"contributions": []}, format="json").status_code == 400
    ok = partner_client.put(f"{API}/sujets-routage/MPE-MIN-01/appui/CONTRIBUER", {"contributions": ["DONNEES", "ACCUEIL"]}, format="json")
    assert ok.status_code == 200 and ok.json()["data"]["contributions"] == ["DONNEES", "ACCUEIL"]
    student, _ = as_role("STUDENT")
    assert student.put(f"{API}/sujets-routage/MPE-MIN-01/appui/ENCADRER", {}, format="json").status_code == 403


def test_admin_declares_partner_perimeter(catalogue, as_role):
    from finance.models import Partner

    admin, _ = as_role("ADMIN")
    partner = Partner.objects.create(name="Bailleur")
    for portee, valeur in (("SUJET", "MPE-MIN-01"), ("GUICHET", "SMAP"), ("FILIERE", "TEXTILE")):
        r = admin.post(f"{API}/admin/sujets-partenaires", {"partnerId": str(partner.id), "portee": portee, "valeur": valeur}, format="json")
        assert r.status_code == 201, r.content
    assert (
        admin.post(
            f"{API}/admin/sujets-partenaires", {"partnerId": str(partner.id), "portee": "FILIERE", "valeur": "XX"}, format="json"
        ).status_code
        == 400
    )
    rows = admin.get(f"{API}/admin/sujets-partenaires").json()["data"]
    assert {r["valeur"] for r in rows} == {"MPE-MIN-01", "GCL-SMAP", "TEXTILE"}
    assert admin.delete(f"{API}/admin/sujets-partenaires/{rows[0]['id']}").status_code == 204
    prof, _ = as_role("PROFESSOR")
    assert prof.get(f"{API}/admin/sujets-partenaires").status_code == 403


def test_partner_with_an_mpme_account_hosts_through_the_mpme_action_only(catalogue, make_user, login):
    """Une seule voie d'accueil pour une entreprise : « Proposer d'accueillir le projet » (Lot 2b, ManifestationCapacite)."""
    from rest_framework.test import APIClient

    from accounts.models import UserRoleAssignment
    from finance.models import Partner, PartnerMember

    user = make_user("PARTNER")
    UserRoleAssignment.objects.create(user=user, role="SME")
    client = login(user, APIClient())
    partner = Partner.objects.create(name="Entreprise partenaire")
    PartnerMember.objects.create(partner=partner, user=user)
    SujetPartenaire.objects.create(partner=partner, portee="SUJET", sujet=Sujet.objects.get(code="MPE-MIN-01"))
    url = f"{API}/sujets-routage/MPE-MIN-01/appui/CONTRIBUER"
    refused = client.put(url, {"contributions": ["ACCUEIL"]}, format="json")
    assert refused.status_code == 400 and "Proposer d'accueillir le projet" in refused.json()["error"]["message"]
    assert client.put(url, {"contributions": ["DONNEES"]}, format="json").status_code == 200


# --- Acces declare (refus par defaut) et propriete -----------------------------------------------------------------------

ROUTE_ROLES = [
    # (methode, chemin, roles admis : tout autre role recoit 403 avant toute logique metier)
    ("get", "/sujets-routage/professeur", {"PROFESSOR", "EXPERT"}),
    ("get", "/sujets-routage/admin/portefeuilles", {"ADMIN", "COORDINATOR", "TECH_COMMITTEE"}),
    ("post", "/sujets-routage/MPE-MIN-01/candidature", {"STUDENT", "RESEARCHER"}),
    ("put", "/sujets-routage/MPE-MIN-01/appui/ENCADRER", {"PROFESSOR", "EXPERT", "RESEARCH_CENTER"}),
    ("get", "/admin/sujets-partenaires", {"ADMIN"}),
]
OTHER_ROLES = ("SME", "COMPANY", "PRINCIPAL", "INSTITUTION", "INVESTOR", "JURY", "FINANCE_MANAGER", "PARTNER", "STUDENT", "PROFESSOR")


@pytest.mark.parametrize(("method", "path", "allowed"), ROUTE_ROLES)
def test_each_route_refuses_roles_it_does_not_declare(catalogue, make_user, client, method, path, allowed):
    """Sans connexion : 401 ; tout role non declare : 403 (contexte injecte, sans passer par la route de connexion)."""
    from rest_framework.test import APIClient

    assert getattr(client, method)(f"{API}{path}", {}, format="json").status_code == 401
    for role in OTHER_ROLES:
        if role in allowed:
            continue
        user = make_user(role)
        c = APIClient()
        c.force_authenticate(user=AuthContext(user_id=str(user.id), roles=[role], mfa_verified=True))
        assert getattr(c, method)(f"{API}{path}", {}, format="json").status_code == 403, role


def test_officer_cannot_widen_his_guichet_view_by_parameter(catalogue, guichets, as_role):
    client, user = as_role("FOLLOWUP_OFFICER")
    ResponsableGuichet.objects.create(guichet=guichets["GCL-MVCS"], user=user)
    data = client.get(f"{API}/sujets-routage/guichet", {"guichet": "GCL-HCRC"}).json()["data"]
    assert data["total"] == 0 and [g["value"] for g in data["guichets"]] == ["GCL-MVCS"]
    assert client.get(f"{API}/sujets-routage/admin/portefeuilles").status_code == 403


def test_a_proposal_can_only_be_withdrawn_by_its_author(catalogue, as_role):
    author, user = as_role("PROFESSOR")
    other, _ = as_role("PROFESSOR")
    assert author.put(f"{API}/sujets-routage/MPE-MIN-01/appui/ENCADRER", {}, format="json").status_code == 200
    assert other.delete(f"{API}/sujets-routage/MPE-MIN-01/appui/ENCADRER").status_code == 404
    assert PropositionAppui.objects.get(user=user).statut == "ACTIVE"


def test_candidature_closes_after_the_deadline_and_on_submission(catalogue, student, monkeypatch):
    """Lot 4 : date limite fixee a l'ouverture (Lot 3a) appliquee au brouillon puis, a nouveau, a la soumission."""
    import datetime

    from django.utils import timezone

    from applications.models import Application
    from core.errors import ConflictError, ValidationError
    from sujets import candidatures

    client, user = student
    sujet = _open("MPE-MIN-01")
    today = timezone.localdate()
    monkeypatch.setattr(candidatures, "date_limite_candidature", lambda _id: today - datetime.timedelta(days=1))
    response = client.post(f"{API}/sujets-routage/MPE-MIN-01/candidature", {}, format="json")
    assert response.status_code == 409 and "closes depuis le" in response.json()["error"]["message"]

    monkeypatch.setattr(candidatures, "date_limite_candidature", lambda _id: today)
    assert client.post(f"{API}/sujets-routage/MPE-MIN-01/candidature", {}, format="json").status_code == 201
    application = Application.objects.get(user=user, sujet=sujet)
    candidatures.controle_soumission(application, today)  # dernier jour : encore recevable
    with pytest.raises(ConflictError):
        candidatures.controle_soumission(application, today + datetime.timedelta(days=1))
    # Age re-verifie a la date du depot, pas seulement a la creation du brouillon (ne le 1995-03-01 : 40 ans le 2035-03-01).
    monkeypatch.setattr(candidatures, "date_limite_candidature", lambda _id: None)
    candidatures.controle_soumission(application, datetime.date(2035, 2, 28))
    with pytest.raises(ValidationError):
        candidatures.controle_soumission(application, datetime.date(2035, 3, 1))
    Sujet.objects.filter(pk=sujet.pk).update(statut=SujetStatut.VALIDE)
    with pytest.raises(ConflictError):
        candidatures.controle_soumission(application, today)
