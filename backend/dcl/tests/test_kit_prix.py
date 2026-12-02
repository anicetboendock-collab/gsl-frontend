"""Scenarios G (Prix du Bon Berger), K (Kit Foi et Prospérité) et parametres du module (README §5)."""

import datetime

import pytest
from django.utils import timezone

from dcl import calendar, params
from dcl.enums import RoleEglise, StatutDemande, Tradition
from dcl.models import DemandeAdhesion, FideleEglise, Jalon, PrixEdition, Projet, RessourceKit, RessourceUsage

pytestmark = pytest.mark.django_db
BASE = "/api/v1/dcl"
ARRET_2027 = datetime.datetime(2027, 6, 30, 23, 59, tzinfo=calendar.KINSHASA)


def _member(eglise, user, *, depuis=None, statut=StatutDemande.RECOMMANDE, jusqu_au=None, fraude=False):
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
        user=user,
        eglise=eglise,
        demande=demande,
        depuis=depuis or datetime.datetime(2027, 1, 10, tzinfo=calendar.KINSHASA),
        jusqu_au=jusqu_au,
        annule_fraude=fraude,
    )


# --- G. Prix du Bon Berger --------------------------------------------------------------------------------


def test_editions_are_parameters_with_pack_defaults():
    e27, e28 = PrixEdition.objects.get(edition=2027), PrixEdition.objects.get(edition=2028)
    assert e27.critere == "FIDELES_INSCRITS" and e28.critere == "ENTREPRISES_CREEES"
    assert e27.date_arret == ARRET_2027 and float(e27.seuil_sondage) == 0.10


def test_g1_j12_g3_g6_ranking_2027_counts_only_validated_members(api, make_church, make_fidele, make_user):
    a, _ = make_church(nom="Église A")
    b, _ = make_church(nom="Église B")
    mosquee, _ = make_church(Tradition.MUSULMAN_VENDREDI, nom="Mosquée C")
    for _ in range(3):
        _member(a, make_fidele(a))
    _member(a, make_fidele(a), jusqu_au=datetime.datetime(2027, 5, 1, tzinfo=calendar.KINSHASA))  # parti avant l'arret
    _member(a, make_fidele(a), fraude=True)
    _member(a, make_fidele(a), depuis=datetime.datetime(2027, 7, 2, tzinfo=calendar.KINSHASA))  # apres l'arret
    for _ in range(5):
        make_fidele(b)  # declares seulement : jamais comptes (J12)
    _member(b, make_fidele(b))
    _member(mosquee, make_fidele(mosquee))
    jury, _ = api("DCL_JURY", mfa=True)
    data = jury.get(f"{BASE}/prix-bon-berger/2027/classement").json()["data"]
    by_tradition = {s["tradition"]: s for s in data["sousEntrees"]}
    dimanche = by_tradition["CHRETIEN_DIMANCHE"]["classement"]
    assert [(r["eglise"]["nom"], r["valeur"], r["rang"]) for r in dimanche] == [("Église A", 3, 1), ("Église B", 1, 2)]
    assert [r["eglise"]["nom"] for r in by_tradition["MUSULMAN_VENDREDI"]["classement"]] == ["Mosquée C"]  # G3
    # G6 : lecture seule, aucune saisie manuelle du score.
    assert jury.post(f"{BASE}/prix-bon-berger/2027/classement", {}, format="json").status_code == 405
    assert jury.post(f"{BASE}/prix-bon-berger/2027/sondages", {}, format="json").status_code == 403
    assert jury.get(f"{BASE}/gcl/projets").status_code == 403


def test_g4_tie_break_order(make_church, make_fidele):
    from dcl.services import prix

    a, _ = make_church(nom="A")
    b, _ = make_church(nom="B")
    _member(a, make_fidele(a))
    _member(b, make_fidele(b))
    # B a un projet valide par GCL : il passe devant A a valeur egale.
    Projet.objects.create(
        porteur=make_fidele(b), eglise=b, titre="V", description="D", valide_le=datetime.datetime(2027, 3, 1, tzinfo=calendar.KINSHASA)
    )
    names = [r["eglise"]["nom"] for r in prix.ranking(2027, Tradition.CHRETIEN_DIMANCHE)["sous_entrees"][0]["classement"]]
    assert names == ["B", "A"]


def test_g2_ranking_2028_counts_created_enterprises_once(make_church, make_fidele):
    from dcl.services import prix

    a, _ = make_church(nom="A")
    for i in range(2):
        p = Projet.objects.create(
            porteur=make_fidele(a),
            eglise=a,
            titre=f"E{i}",
            description="D",
            statut="EN_ACCOMPAGNEMENT",
            valide_le=datetime.datetime(2027, 1, 1, tzinfo=calendar.KINSHASA),
        )
        Jalon.objects.create(projet=p, code="M3", atteste_le=datetime.datetime(2027, 9, 1, tzinfo=calendar.KINSHASA))
        Jalon.objects.create(projet=p, code="M6", atteste_le=datetime.datetime(2027, 12, 1, tzinfo=calendar.KINSHASA))
    abandoned = Projet.objects.create(porteur=make_fidele(a), eglise=a, titre="X", description="D", statut="ABANDONNE", valide_le=timezone.now())
    Jalon.objects.create(projet=abandoned, code="M3", atteste_le=datetime.datetime(2027, 9, 1, tzinfo=calendar.KINSHASA))
    row = prix.ranking(2028, Tradition.CHRETIEN_DIMANCHE)["sous_entrees"][0]["classement"][0]
    assert row["valeur"] == 2


def test_g5_survey_above_threshold_removes_community(officer, make_church, make_fidele):
    a, _ = make_church(nom="A")
    _member(a, make_fidele(a))
    co, _ = officer
    data = co.post(f"{BASE}/prix-bon-berger/2027/sondages", {"egliseId": str(a.id), "echantillon": 10, "nonConfirmes": 2}, format="json").json()[
        "data"
    ]
    section = data["sousEntrees"][0]
    assert section["classement"] == [] and section["retirees"][0]["eglise"]["nom"] == "A"
    data = co.post(f"{BASE}/prix-bon-berger/2027/sondages", {"egliseId": str(a.id), "echantillon": 10, "nonConfirmes": 1}, format="json").json()[
        "data"
    ]
    assert data["sousEntrees"][0]["classement"][0]["eglise"]["nom"] == "A"


# --- K. Kit Foi et Prospérité -----------------------------------------------------------------------------

GUIDE = {
    "categorie": "GUIDE_MENSUEL",
    "titre": "Le commerce licite par consentement mutuel",
    "referencesTxt": "2:275 ; 4:29",
    "ideeCentrale": "Le commerce est licite.",
    "themeSession": "Loi n° 26/017 : sous-traitance ; Parcours PME",
    "contenuMd": "## Références\n2:275\n## Plan\nTrois points\n## Session\nSous-traitance",
}


def _create(co, **over):
    r = co.post(f"{BASE}/gcl/ressources", {**GUIDE, **over}, format="json")
    assert r.status_code == 201, r.content
    return r.json()["data"]["id"]


def _validate(co, rid, **extra):
    co.post(f"{BASE}/ressources/{rid}/validation", {"statut": "A_VALIDER"}, format="json")
    return co.post(f"{BASE}/ressources/{rid}/validation", {"statut": "VALIDE", **extra}, format="json")


def test_k1_k2_unvalidated_invisible_and_friday_guide_needs_religious_validation(officer, api, make_church, make_fidele):
    co, _ = officer
    mosquee, imam = make_church(Tradition.MUSULMAN_VENDREDI)
    rid = _create(co, code="GM-VEN-07", tradition="MUSULMAN_VENDREDI", moisCycle=7)
    ci, _ = api(user=imam)
    assert ci.get(f"{BASE}/ressources").json()["data"] == []  # K1
    r = _validate(co, rid)
    assert r.status_code == 422 and r.json()["error"]["code"] == "VALIDATION_RELIGIEUSE_REQUISE"  # K2
    assert (
        co.post(f"{BASE}/ressources/{rid}/validation", {"statut": "A_VALIDER", "validationReligieuse": True}, format="json").status_code == 403
    )
    validator, _ = api("DCL_RELIGIOUS_VALIDATOR", mfa=True)
    assert (
        validator.post(f"{BASE}/ressources/{rid}/validation", {"statut": "A_VALIDER", "validationReligieuse": True}, format="json").status_code
        == 200
    )
    assert co.post(f"{BASE}/ressources/{rid}/validation", {"statut": "VALIDE"}, format="json").status_code == 200
    assert [x["code"] for x in ci.get(f"{BASE}/ressources").json()["data"]] == ["GM-VEN-07"]


def test_k3_k4_k5_guide_of_month_by_cycle_calendar(officer, api, make_church, make_fidele):
    co, _ = officer
    mosquee, imam = make_church(Tradition.MUSULMAN_VENDREDI)
    paroisse, pasteur = make_church(Tradition.CHRETIEN_DIMANCHE)
    rid = _create(co, code="GM-VEN-07", tradition="MUSULMAN_VENDREDI", moisCycle=7)
    validator, _ = api("DCL_RELIGIOUS_VALIDATOR", mfa=True)
    validator.post(f"{BASE}/ressources/{rid}/validation", {"statut": "A_VALIDER", "validationReligieuse": True}, format="json")
    co.post(f"{BASE}/ressources/{rid}/validation", {"statut": "VALIDE"}, format="json")
    _validate(co, _create(co, code="KC-01", categorie="KIT_COMMUN", titre="Le projet en une page", visibleFidele=True))
    nxt = calendar.prochain_mensuel(Tradition.MUSULMAN_VENDREDI)
    entries = [{"tradition": t, "annee": nxt.year, "mois": nxt.month, "moisCycle": 7} for t in ("MUSULMAN_VENDREDI", "CHRETIEN_DIMANCHE")]
    nxt_dim = calendar.prochain_mensuel(Tradition.CHRETIEN_DIMANCHE)
    entries.append({"tradition": "CHRETIEN_DIMANCHE", "annee": nxt_dim.year, "mois": nxt_dim.month, "moisCycle": 7})
    assert co.put(f"{BASE}/cycle-calendrier", {"entrees": entries}, format="json").status_code == 200
    ci, _ = api(user=imam)
    board = ci.get(f"{BASE}/eglises/{mosquee.id}/tableau-de-bord").json()["data"]
    assert board["guideDuMois"]["code"] == "GM-VEN-07" and "contenuMd" in board["guideDuMois"]  # K3
    cpas, _ = api(user=pasteur)
    assert cpas.get(f"{BASE}/eglises/{paroisse.id}/guide-du-mois").status_code == 404  # K4 : jamais le guide du Vendredi
    codes = [x["code"] for x in cpas.get(f"{BASE}/ressources").json()["data"]]
    assert codes == ["KC-01"]
    cf, _ = api(user=make_fidele(mosquee))
    guide = cf.get(f"{BASE}/moi/tableau-de-bord").json()["data"]["enseignementDuMois"]
    assert guide["titre"] and guide["ideeCentrale"] and guide["themeSession"] and "contenuMd" not in guide  # K5


def test_k6_sabbath_guide_parts_and_schedule(officer, api, make_church, make_user):
    co, _ = officer
    params.set_values({"sabbat_horaire": "DIMANCHE"}, make_user("ADMIN").id)
    rid = _create(
        co,
        code="GM-SAB-01",
        tradition="ADVENTISTE_SABBAT",
        moisCycle=1,
        titre="Tu travailleras six jours",
        contenuMd="## Textes\nExode 20.8-11\n## Pendant le sabbat\nMéditation\n## Après le sabbat\nSession GCL",
    )
    data = _validate(co, rid).json()["data"]
    titles = [s["titre"] for s in data["sections"]]
    assert "Pendant le sabbat" in titles and "Après le sabbat" in titles
    assert data["apresSabbatHoraire"] == "Le lendemain (dimanche)"


def test_k7_k9_poster_never_shows_code_and_downloads_are_recorded(officer, api, make_church, make_fidele):
    import io

    from pypdf import PdfReader

    co, _ = officer
    eglise, pasteur = make_church(nom="Paroisse Saint-Joseph")
    rid = _create(
        co,
        code="MOD-AFF",
        categorie="MODELE",
        titre="Affiche d'inscription",
        contenuMd="# {{communaute}}\nCode : {{code}} ; {{ambassadeur}}\n" + "FP-DIM",
    )
    _validate(co, rid)
    cp, _ = api(user=pasteur)
    r = cp.get(f"{BASE}/ressources/{rid}/modele.pdf?egliseId={eglise.id}")
    assert r.status_code == 200 and r["Content-Type"] == "application/pdf"
    text = "".join(page.extract_text() for page in PdfReader(io.BytesIO(r.content)).pages)
    assert "Paroisse Saint-Joseph" in text and eglise.code_eglise not in text
    cp.post(f"{BASE}/ressources/{rid}/usages", {"action": "PARTAGE_WHATSAPP", "egliseId": str(eglise.id)}, format="json")
    assert set(RessourceUsage.objects.filter(ressource_id=rid).values_list("action", flat=True)) == {"TELECHARGEMENT", "PARTAGE_WHATSAPP"}


def test_k8_new_version_archives_previous(officer):
    co, _ = officer
    rid = _create(co, code="KC-06", categorie="KIT_COMMUN", titre="Foire aux questions")
    _validate(co, rid)
    new = co.patch(f"{BASE}/gcl/ressources/{rid}", {"contenuMd": "## FAQ\nVersion 2"}, format="json").json()["data"]
    assert new["version"] == 2 and new["statut"] == "A_VALIDER"
    assert RessourceKit.objects.get(id=rid).statut == "VALIDE"  # l'ancienne reste visible jusqu'a la validation
    co.post(f"{BASE}/ressources/{new['id']}/validation", {"statut": "VALIDE"}, format="json")
    assert list(RessourceKit.objects.filter(code="KC-06", statut="VALIDE").values_list("version", flat=True)) == [2]
    assert RessourceKit.objects.get(id=rid).statut == "ARCHIVE"


# --- Parametres (README §5) -------------------------------------------------------------------------------


def test_open_points_are_parameters_with_defaults(api, officer):
    co, _ = officer
    values = {p["key"]: p for p in co.get(f"{BASE}/parametres").json()["data"]}
    assert values["delai_cloture_jours"]["value"] == 21
    assert values["option_participation_capital"]["value"] is False and values["option_abondement"]["value"] is False
    assert values["sabbat_horaire"]["value"] == "APRES_COUCHER_SOLEIL"
    assert len(values["conditions_maturite"]["value"]) == 4
    assert co.put(f"{BASE}/parametres", {"valeurs": {"delai_cloture_jours": 14}}, format="json").status_code == 403  # dcl:configure
    admin, _ = api("ADMIN")
    assert admin.put(f"{BASE}/parametres", {"valeurs": {"delai_cloture_jours": 14}}, format="json").status_code == 200
    assert calendar.cloture_soumissions(2027, 1, Tradition.CHRETIEN_DIMANCHE) == calendar.levee_fonds(
        2027, 1, Tradition.CHRETIEN_DIMANCHE
    ) - datetime.timedelta(days=14)


def test_church_roles_and_counter_must_be_external(api, journey, make_user):
    j = journey("SOUMIS")
    tres = make_user("FIDELE")
    url = f"{BASE}/eglises/{j['eglise'].id}/roles"
    r = j["cp"].put(
        url, {"roles": [{"email": j["pasteur"].email, "role": "PASTEUR"}, {"email": tres.email, "role": "TRESORIER"}]}, format="json"
    )
    assert r.status_code == 200
    bad = j["cp"].put(
        url,
        {"roles": [{"email": j["pasteur"].email, "role": "PASTEUR"}, {"email": j["fidele"].email, "role": "COMPTEUR_EXTERNE"}]},
        format="json",
    )
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "COMPTEUR_NON_EXTERIEUR"
    assert j["cp"].put(url, {"roles": [{"email": tres.email, "role": "TRESORIER"}]}, format="json").json()["error"]["code"] == "PASTEUR_REQUIS"
    assert RoleEglise.TRESORIER in {r.role for r in j["eglise"].roles.filter(revoque_le__isnull=True)}


def test_jury_requires_mfa(api):
    """Le jury independant est un role interne (core.internal_access.INTERNAL_ROLES) : double authentification obligatoire."""
    from core.internal_access import INTERNAL_ROLES

    assert "DCL_JURY" in INTERNAL_ROLES
    jury, user = api("DCL_JURY")
    r = jury.get(f"{BASE}/prix-bon-berger/2027/classement")
    assert r.status_code == 403 and r.json()["error"]["code"] == "MFA_REQUIRED"
    from accounts.models import User

    User.objects.filter(id=user.id).update(mfa_enabled=True)
    assert jury.get(f"{BASE}/prix-bon-berger/2027/classement").status_code == 200


@pytest.mark.parametrize("table", ["dcl_code_tentatives", "dcl_ressource_usages"])
def test_append_only_tentatives_and_usages(table, make_user, make_church, officer):
    """Migration 0003 : tentatives de code et usages du kit en ajout seul impose par la base (UPDATE et DELETE refuses)."""
    from django.db import DatabaseError, connection, transaction
    from django.db.models import ProtectedError

    from dcl.models import CodeTentative

    user = make_user("FIDELE")
    if table == "dcl_code_tentatives":
        CodeTentative.objects.create(user=user, reussie=False, ip_empreinte="x")
    else:
        eglise, _ = make_church()
        r = RessourceKit.objects.create(
            code="TEST-K", version=1, titre="Test", categorie="MODELE", tradition="CHRETIEN_DIMANCHE", contenu_md="x"
        )
        RessourceUsage.objects.create(ressource=r, eglise=eglise, user=user, action="TELECHARGEMENT")
    for sql in (f"UPDATE {table} SET user_id = NULL", f"DELETE FROM {table}"):  # noqa: S608 - nom de table fixe
        with pytest.raises(DatabaseError, match="ajout seul"), transaction.atomic(), connection.cursor() as cursor:
            cursor.execute(sql)
    # Le compte cite n'est pas supprimable (PROTECT) : il est desactive, l'historique reste intact.
    with pytest.raises(ProtectedError), transaction.atomic():
        user.delete()
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT count(*) FROM {table} WHERE user_id = %s", [user.id])  # noqa: S608
        assert cursor.fetchone()[0] == 1


def test_pdf_headings_are_spaced_from_previous_text():
    """Fiche-projet : un intertitre « ## » ne colle pas a la ligne qui le precede (espace >= 2 interlignes de texte)."""
    import io

    from pypdf import PdfReader

    from dcl.pdf import render

    content = render(
        "Fiche-projet", ["## Titre du projet", "Levée de fonds : 2026T4", "## Le projet", "Description.", "## Marché visé", "Écoles."]
    )
    baselines = {}

    def visit(text, cm, tm, font_dict, font_size):
        if text.strip():
            baselines.setdefault(text.strip(), tm[5])

    PdfReader(io.BytesIO(content)).pages[0].extract_text(visitor_text=visit)
    assert baselines["Levée de fonds : 2026T4"] - baselines["Le projet"] >= 24
    assert baselines["Description."] - baselines["Marché visé"] >= 24
    # Le premier intertitre reste en haut de la page (pas d'espace ajoute avant).
    assert baselines["Titre du projet"] - baselines["Levée de fonds : 2026T4"] <= 24
