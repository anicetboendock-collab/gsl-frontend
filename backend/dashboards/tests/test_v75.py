"""
Dossier des contenus v7.5 (30 octobre 2026), Partie C : messages de presentation et de bienvenue,
« Mes documents » (encadre « A quoi sert ce document ? », Cash-Flow Direct, institutions), rubrique
« Vos outils » et documents valides reserves aux tableaux de bord.
"""

import datetime
import io
import re
from pathlib import Path

import pytest
from django.core.management import call_command

from accounts.models import CompanyProfile
from dashboards import catalog, tools
from dashboards.presentation import PRESENTATION, presentation_message
from dashboards.tests.conftest import ok
from dashboards.tools_texts import COMMON_RULE, RUBRIQUES, TOOL_CARDS, TOOLS_WELCOME
from dashboards.welcome import FIRST_LOGIN

pytestmark = pytest.mark.django_db

API = "/api/v1/tableau-de-bord"
DOSSIER = Path(__file__).resolve().parents[3] / "docs" / "contenus" / "dossier-v7.5.txt"
PLACEHOLDERS = {
    "{prenom}": "{Prénom}",
    "{entreprise}": "{Nom de l'entreprise}",
    "{nom}": "{Nom}",
    "{nom_detenteur}": "{Nom}",
    "{laboratoire}": "{Nom du laboratoire}",
    "{partenaire}": "{Nom du partenaire}",
    "{institution}": "{Nom de l'institution}",
    "{titre_nom}": "{Titre} {Nom}",
}


# Le client a fait retirer le tiret long de tous les textes affiches (6 novembre 2026) ; le dossier v7.5, lui, le garde.
# La comparaison reste mot pour mot : on applique au texte du dossier exactement les substitutions faites dans
# l'application, dans cet ordre (incises d'abord, puis le separateur « sigle — signification » des cartes).
TIRET_LONG = (
    (
        "problème — harcèlement, corruption, retard de paiement, nuisance, qualité, données — et",
        "problème (harcèlement, corruption, retard de paiement, nuisance, qualité, données) et",
    ),
    ("l'encadrement — avec, pour chacun,", "l'encadrement, avec, pour chacun,"),
    ("confidentialité — pour vous et pour", "confidentialité, pour vous et pour"),
    (" — ", " : "),
)


def _flat(text: str) -> str:
    return " ".join(text.split())


def _sans_tiret_long(text: str) -> str:
    for old, new in TIRET_LONG:
        text = text.replace(old, new)
    return text


@pytest.fixture(scope="module")
def dossier() -> str:
    if not DOSSIER.exists():
        pytest.skip("texte du dossier v7.5 absent")
    text = DOSSIER.read_text(encoding="utf-8").replace("\f", "")
    text = re.sub(r"(?m)^Page \d+ / 248$", "", text)
    text = re.sub(r"-\n\s*", "-", text)  # cesure de fin de ligne de pdftotext
    return _sans_tiret_long(_flat(text))


def _title(title: str, partner_as_institution: bool = False) -> str:
    for key, value in PLACEHOLDERS.items():
        if key == "{partenaire}" and partner_as_institution:
            value = "{Nom de l'institution}"
        title = title.replace(key, value)
    return title


# --- Textes repris mot pour mot ---------------------------------------------------------------------------


def test_presentation_texts_are_verbatim(dossier):
    assert set(PRESENTATION) == {
        "candidat", "pme", "encadreur", "laboratoire", "donneur-ordre", "partenaire", "institution", "particulier", "parrain",
    }  # fmt: skip
    assert PRESENTATION["pme"]["heading"] == "Tableau de bord MPME et start-up"
    for profile, message in PRESENTATION.items():
        for fragment in [message["heading"], *message["paragraphs"], *message["items"], message["closing"]]:
            # Note du client du 12 novembre 2026 : Cash-Flow Direct ouvre le 31 decembre 2027 (le dossier v7.5 dit 30 juin).
            source = fragment.replace("31 décembre 2027", "30 juin 2027")
            # Note GCL-SITE-2026-11-COR, section 2.1 : « Conseil d'Administration » sur tout le site (le dossier écrit « d'administration »).
            source = source.replace("Conseil d'Administration", "Conseil d'administration")
            # Note GCL-SITE-2026-11-TRA, section 6 : les « Local Content Awards » du dossier deviennent le « Local Content
            # Share Award - Trophees du Contenu Local » (ecrit ici sans tiret long, entre parentheses).
            source = source.replace("Local Content Share Award (Trophées du Contenu Local)", "Local Content Awards")
            assert _flat(source) in dossier, (profile, fragment[:70])
        assert _title(message["title"]) in dossier, profile


def test_welcome_texts_are_verbatim(dossier):
    assert set(FIRST_LOGIN) >= {"candidat", "pme", "donneur-ordre", "encadreur", "laboratoire", "detenteur", "particulier", "parrain"}
    for kind, message in FIRST_LOGIN.items():
        assert _title(message["title"]) in dossier, kind
        for fragment in [*message["paragraphs"], *message["steps"], message["closing"]]:
            # Note GCL-SITE-2026-11-SM (decision du 12 novembre 2026) : numero dedie de la cellule d'ecoute, joignable
            # 24 h/24 sur WhatsApp (le dossier v7.5 donne le numero general et « 24 h/24, 7 j/7 »).
            source = fragment.replace("0999 900 057, +243 999 900 057", "+243 82 999 0005").replace("24 h/24 sur WhatsApp", "24 h/24, 7 j/7")
            assert _flat(source) in dossier, (kind, fragment[:70])
        buttons = " ".join(f"[{label}]" for label, _ in message["buttons"])
        assert buttons in dossier, kind
        assert len(message["steps"]) == 4
    assert "obligation de résultats" in " ".join(FIRST_LOGIN["candidat"]["paragraphs"])


LABELS = ("Sigle et signification", "À quoi ça sert", "Ce que ça mesure", "Qui renseigne, qui", "Qui voit quoi", "Quand", "Pourquoi c'est utile")


def _dossier_cards() -> list[tuple[str, tuple[str, ...]]]:
    """Cartes « Vos outils » du dossier, lues colonne par colonne (titre, sept messages)."""
    lines = [line for line in DOSSIER.read_text(encoding="utf-8").replace("\f", "").split("\n") if not re.match(r"^Page \d+ / 248$", line)]
    cards = []
    for i, line in enumerate(lines):
        if not ("Rubrique" in line and "Message affiché" in line):
            continue
        col = line.index("Message affiché") - 1
        j = i - 1
        while not lines[j].strip():
            j -= 1
        rows: dict[str, list[str]] = {}
        current = None
        for row in lines[i + 1 :]:
            if not row.strip():
                continue
            if not row.startswith(" ") or ("Rubrique" in row and "Message affiché" in row):
                break
            left, right = row[:col].strip(), row[col:].strip()
            label = next((x for x in LABELS if left.startswith(x)), None)
            if label:
                current = label
                rows[current] = []
            if right:
                rows[current].append(right)
        texts = tuple(_sans_tiret_long(_join(rows[x])) for x in LABELS)
        cards.append((_sans_tiret_long(lines[j].strip()), texts))
    return cards


def _join(parts: list[str]) -> str:
    out = ""
    for part in parts:
        out = part if not out else (out + part if out.endswith("-") else f"{out} {part}")
    return out


def test_tool_texts_are_verbatim(dossier):
    expected = {
        "candidat": 5, "pme": 9, "donneur-ordre": 10, "encadreur": 4, "laboratoire": 4, "detenteur": 4,
        "partenaire": 4, "institution": 4, "particulier": 3, "parrain": 3,
    }  # fmt: skip
    assert {profile: len(cards) for profile, cards in TOOL_CARDS.items()} == expected
    assert set(TOOLS_WELCOME) == set(expected)
    assert _flat(COMMON_RULE) in dossier
    for profile, welcome in TOOLS_WELCOME.items():
        assert _title(welcome["title"], partner_as_institution=True) in dossier, profile
        for paragraph in welcome["paragraphs"]:
            assert _flat(paragraph) in dossier, profile
    # Les cartes de l'application, dans l'ordre du dossier (profil apres profil), identiques mot pour mot.
    ours = [(title, rows) for cards in TOOL_CARDS.values() for _code, title, rows in cards]
    assert ours == _dossier_cards()
    assert all(rows[0] == title and len(rows) == len(RUBRIQUES) == 7 for title, rows in ours)
    assert len(tools.GLOSSARY) == 16


def test_verbatim_texts_have_no_em_dash():
    """La normalisation ne masque rien : aucun texte servi ne contient plus de tiret long."""
    served = [COMMON_RULE]
    for message in PRESENTATION.values():
        served += [message["title"], message["heading"], *message["paragraphs"], *message["items"], message["closing"]]
    for message in FIRST_LOGIN.values():
        served += [message["title"], *message["paragraphs"], *message["steps"], message["closing"]]
    for welcome in TOOLS_WELCOME.values():
        served += [welcome["title"], *welcome["paragraphs"]]
    for cards in TOOL_CARDS.values():
        for _code, title, rows in cards:
            served += [title, *rows]
    assert not [text for text in served if "—" in text]


def test_particulier_and_parrain_messages_are_ready_for_their_roles():
    assert presentation_message("parrain", {"titre_nom": "Mgr Kabeya"})["title"] == "Bienvenue, Mgr Kabeya."
    # Accolade sans valeur : laissee telle quelle plutot qu'une erreur.
    assert presentation_message("particulier", {})["title"] == "Bienvenue, {prenom}."
    assert catalog.PIECES["particulier"] and catalog.OFFICIAL_KINDS["parrain"] and catalog.CONSULT["parrain"]


# --- Messages servis --------------------------------------------------------------------------------------


def test_student_welcome_lists_three_guides_and_the_listening_line(actor):
    client, _ = actor("STUDENT", full_name="Grace Mbuyi")
    data = ok(client.get(f"{API}/etudiant/accueil"))
    assert data["presentation"]["title"] == "Bienvenue, Grace !"
    assert any("0999 900 057" in p and "ecoute@generationcontenulocal.cd" in p for p in data["welcome"]["paragraphs"])
    assert not any("82 999 0005" in p for p in data["welcome"]["paragraphs"])
    assert data["welcome"]["steps"][2].startswith("Lisez vos trois guides")
    pme, user = actor("SME")
    assert ok(pme.get(f"{API}/pme/accueil"))["presentation"]["heading"] == "Tableau de bord MPME et start-up"


# --- Mes documents ----------------------------------------------------------------------------------------


def test_mpme_documents_explain_what_each_document_is_for(actor):
    client, _ = actor("SME")
    data = ok(client.get(f"{API}/pme/documents"))
    assert data["onceMessage"] == "Vous remplissez une fois, vous vous en servez partout."
    assert data["purposeSheet"]["href"] == "/telechargements/Fiche_A_quoi_servent_nos_documents_GCL.pdf"
    attestation = next(s for s in data["official"]["sections"] if s["kind"] == "ATTESTATION_GCL")
    assert attestation["purpose"][0].startswith("Elle prouve votre niveau aux acheteurs")
    assert attestation["purpose"][1].startswith("Affichez-le sur votre site")
    pieces = {p["code"]: p for p in data["pieces"]}
    assert pieces["declaration-registre"]["label"] == "Déclaration au Registre GCL de la propriété réelle (DBE-GCL)"
    assert pieces["declaration-registre"]["purpose"][0].startswith("Elle prouve que vous n'êtes pas un prête-nom")
    cfd = pieces["demande-cash-flow-direct"]
    # Note GCL-SITE-2026-11-TRA, section 5 : message exact, aucun formulaire de demande actif ni telechargeable.
    assert cfd["canUpload"] is False
    assert cfd["lockedReason"] == "Le service Cash-Flow Direct ouvrira le 31 décembre 2027. Vous serez informé dès son ouverture."
    assert cfd["download"] is None
    assert any(s["label"].startswith("Cash-Flow Direct : offre") for s in data["official"]["sections"])
    # Statuts des pieces.
    assert {p["statusLabel"] for p in data["pieces"]} == {"À déposer"}


def test_cash_flow_direct_deposit_opens_on_31_december_2027(actor, pdf_upload):
    client, _ = actor("SME")
    file = pdf_upload(client)
    response = client.post(f"{API}/pme/pieces/demande-cash-flow-direct", {"documentId": file["id"]}, format="json")
    assert response.status_code == 409
    assert "ouvrira le 31 décembre 2027" in response.json()["error"]["message"]


def test_donneur_ordre_documents_v75(actor):
    client, _ = actor("PRINCIPAL")
    data = ok(client.get(f"{API}/donneur-ordre/documents"))
    consult = {i["code"]: i for i in data["consult"]}
    # Pack Maturite et offre de services : sur demande, jamais telechargeables depuis le tableau de bord.
    assert consult["pack-maturite-2027"]["status"] == "ON_REQUEST" and consult["pack-maturite-2027"]["href"] == "/contact"
    assert [link["label"] for link in consult["notes-isf-iiac"]["links"]] == [
        "Note méthodologique ISF (GCL-ISF-2026-01)",
        "Note méthodologique IIAC (GCL-IIAC-2026-01)",
    ]
    assert {"engagement-tuteurs", "demande-label", "adhesion-cash-flow-direct"} <= {p["code"] for p in data["pieces"]}
    label = next(s for s in data["official"]["sections"] if s["kind"] == "LABEL_GCL")
    assert label["documents"] == [] and label["purpose"][0].startswith("Une preuve externe")
    # Les autres profils n'ont pas l'encadre.
    student, _ = actor("STUDENT")
    assert ok(student.get(f"{API}/etudiant/documents"))["onceMessage"] is None


def test_institution_buyers_see_purchasing_documents(actor):
    client, user = actor("INSTITUTION")
    CompanyProfile.objects.create(user=user, name="Société nationale d'électricité")
    codes = {i["code"] for i in ok(client.get(f"{API}/institution/documents"))["consult"]}
    assert "note-budget-rse" not in codes
    user.roles.create(role="PUBLIC_BUYER")
    data = ok(client.get(f"{API}/institution/documents"))
    assert {"note-budget-rse", "guide-calculateurs-tco", "pack-maturite-2027"} <= {i["code"] for i in data["consult"]}
    assert {"donnees-achats", "demande-label"} <= {p["code"] for p in data["pieces"]}
    assert any(s["kind"] == "RAPPORTS_ISF_IIAC_TCO" for s in data["official"]["sections"])


# --- Vos outils -------------------------------------------------------------------------------------------


def test_mpme_tools_rubrique(actor):
    client, _ = actor("SME", full_name="Jean Ilunga")
    data = ok(client.get(f"{API}/pme/outils"))
    assert data["welcome"]["title"] == "Vos outils, Jean Ilunga"  # sans fiche d'entreprise : nom du compte
    assert data["welcome"]["rule"].startswith("Règle commune : celui qui est évalué fournit les données")
    assert [g["sigle"] for g in data["glossary"]][:3] == ["TCO", "IVP", "IVP-MPME"]
    cards = {c["code"]: c for c in data["cards"]}
    assert list(cards) == ["ivp-mpme", "rpr", "tco-mpme", "bdf", "feq", "qsp", "iit", "isf-mpme", "rup"]
    ivp = cards["ivp-mpme"]
    assert (ivp["title"], ivp["subtitle"]) == ("Grille IVP-MPME version 4", "diagnostic de la MPME")
    assert [r["label"] for r in ivp["rubriques"]] == list(RUBRIQUES)
    assert ivp["href"] == "/tableau-de-bord/pme/evaluations" and ivp["integrated"]
    assert ivp["downloads"][0]["href"] == "/api/v1/bibliotheque/code/classeur-ivp-mpme-v4/fichier"
    assert cards["tco-mpme"]["indicativeNotice"] == "Outil indicatif, en attente de revue indépendante"
    # Outil non encore present sur la plateforme : « Outil en cours d'integration ».
    assert cards["qsp"]["integrated"] is False and cards["qsp"]["href"] is None
    assert cards["ivp-mpme"]["status"] is None


def test_new_badge_lasts_thirty_days(actor, make_user):
    user = make_user("SME", email="nouveau@test.cd")
    from dashboards.spaces import SPACES

    early = tools.tool_cards(user, SPACES["pme"], ["SME"], today=datetime.date(2026, 11, 1))
    late = tools.tool_cards(user, SPACES["pme"], ["SME"], today=datetime.date(2026, 12, 15))
    assert all(c["is_new"] for c in early) and not any(c["is_new"] for c in late)


def test_score_gcl_link_requires_the_principal_role(actor):
    company, _ = actor("COMPANY")
    cards = {c["code"]: c for c in ok(company.get(f"{API}/entreprise/outils"))["cards"]}
    assert cards["score-gcl"]["href"] is None and cards["score-gcl"]["downloads"]
    principal, _ = actor("PRINCIPAL")
    cards = {c["code"]: c for c in ok(principal.get(f"{API}/donneur-ordre/outils"))["cards"]}
    assert cards["score-gcl"]["href"] == "/tableau-de-bord/donneur-ordre/evaluations"
    assert cards["tco-donneur-ordre"]["href"] == "/tableau-de-bord/donneur-ordre/tco"
    assert principal.get(f"{API}/pme/outils").status_code == 403


def test_institution_authorities_have_no_purchasing_tools(actor):
    client, user = actor("INSTITUTION")
    CompanyProfile.objects.create(user=user, name="Ministère de l'Industrie")
    data = ok(client.get(f"{API}/institution/outils"))
    assert data["welcome"]["title"] == "Vos outils, Ministère de l'Industrie"
    cards = {c["code"]: c for c in data["cards"]}
    assert "outils-achat" not in cards
    assert cards["verification"]["href"] == "/verifier" and cards["sim"]["href"] == "/institution/indicateurs"
    # Acheteur public : type valide par l'Incubateur, role PUBLIC_BUYER.
    user.roles.create(role="PUBLIC_BUYER")
    cards = {c["code"]: c for c in ok(client.get(f"{API}/institution/outils"))["cards"]}
    assert cards["outils-achat"]["downloads"][0]["href"] == "/api/v1/bibliotheque/code/classeur-isf/fichier"
    # Deux-points du titre lui-meme (pas l'ancien tiret long « sigle — signification ») : titre entier, sans sous-titre.
    achat = cards["outils-achat"]
    assert (achat["title"], achat["subtitle"]) == ("Outils d'achat des acheteurs publics : TCO, ISF, IIAC, IIT", None)


def test_professor_tools_welcome(actor):
    client, _ = actor("PROFESSOR", full_name="Pr Albert Mutombo")
    data = ok(client.get(f"{API}/professeur/outils"))
    assert data["welcome"]["title"] == "Vos outils, Professeur Mutombo"
    assert [c["code"] for c in data["cards"]] == ["viabilite", "trl-dti", "evaluation-encadrement", "rup"]


# --- Documents valides du dossier v7.5 ----------------------------------------------------------------------


def test_validated_dashboard_files_are_role_gated(actor, make_user):
    make_user("ADMIN", email="admin-v75@test.cd")
    call_command("load_library_documents", stdout=io.StringIO())
    student, _ = actor("STUDENT")
    pme, _ = actor("SME")
    principal, _ = actor("PRINCIPAL")
    assert student.get("/api/v1/bibliotheque/code/grille-trl/fichier").status_code == 200
    assert pme.get("/api/v1/bibliotheque/code/grille-trl/fichier").status_code == 403
    assert principal.get("/api/v1/bibliotheque/code/classeur-isf/fichier").status_code == 200
    assert pme.get("/api/v1/bibliotheque/code/classeur-isf/fichier").status_code == 403
    assert pme.get("/api/v1/bibliotheque/code/classeur-ivp-mpme-v4/fichier").status_code == 200
    institution, _ = actor("INSTITUTION")
    assert institution.get("/api/v1/bibliotheque/code/classeur-isf/fichier").status_code == 403
    buyer, _ = actor("INSTITUTION", "PUBLIC_BUYER")
    assert buyer.get("/api/v1/bibliotheque/code/classeur-isf/fichier").status_code == 200
    # Jamais visibles comme documents supplementaires d'un autre espace.
    consult = ok(student.get(f"{API}/etudiant/documents"))["consult"]
    assert not {"classeur-isf", "classeur-iiac", "barometre-fournisseurs"} & {i["code"] for i in consult}


def test_validated_workbooks_are_published_without_the_fictitious_example():
    import openpyxl

    from documents import library_files

    def cell(code, sheet, ref):
        return openpyxl.load_workbook(library_files.BY_CODE[code].path)[sheet][ref].value

    # Valeurs de l'exemple fictif des fichiers sources, effacees ; formules et parametres conserves.
    assert cell("classeur-isf", "Grille", "A7") is None and cell("classeur-isf", "Grille", "C7") is None
    assert cell("classeur-iiac", "Cartographie", "A6") is None and cell("classeur-iiac", "Cartographie", "B13") is None
    assert cell("classeur-ivp-mpme-v4", "Grille", "C4") is None and cell("classeur-ivp-mpme-v4", "Grille", "E11") is None
    assert cell("grille-trl", "Resultat", "B6") is None
    assert cell("classeur-dti", "Nomenclature", "G6") is None
    assert cell("classeur-iiac", "Paramètres", "A1") is not None
