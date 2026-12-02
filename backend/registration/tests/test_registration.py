"""Fiches d'enregistrement des profils : brouillon, soumission, pieces, KYU, profils, Cadre réservé à GCL."""

import pytest
from django.utils import timezone

from accounts.models import CompanyProfile, MentorProfile, ResearcherProfile
from core.models import AuditLog
from notifications.models import Notification
from registration.definitions import CURRENT
from registration.models import RegistrationFiche
from registration.testing import sample_answers
from registration.tests.conftest import ok

pytestmark = pytest.mark.django_db

API = "/api/v1/fiches-enregistrement"
ADMIN = "/api/v1/admin/fiches-enregistrement"
ETU = CURRENT["ETUDIANT"]
INDEPENDENT_OVERRIDES = {
    "nom_prenom": "Dr. Ruth Mbala",
    "statut_academique": "DIPLOME",
    "statut_academique_precision": "Doctorat en chimie, 2021",
    "versement_numero": "00011-12345678901-22",
}


def attach_all(client, upload, slug: str, codes) -> None:
    for code in codes:
        document = upload(client, name=f"{code}.pdf")
        ok(client.post(f"{API}/{slug}/pieces", {"documentId": document["id"], "slot": code}, format="json"))


def complete_researcher(client, upload, **overrides) -> dict:
    answers = sample_answers(ETU, overrides={**INDEPENDENT_OVERRIDES, **overrides})
    data = ok(client.patch(f"{API}/etudiant", {"answers": answers, "signatoryName": "Ruth Mbala"}, format="json"))
    required = [d.code for d in ETU.documents if d.required is True]
    attach_all(client, upload, "etudiant", required)
    return data


# --- Lecture et brouillon ------------------------------------------------------------------------------------


def test_researcher_reads_the_shared_fiche_with_independent_status(actor):
    client, user = actor("RESEARCHER", full_name="Ruth Mbala")
    data = ok(client.get(f"{API}/etudiant"))
    definition, fiche = data["definition"], data["fiche"]
    assert definition["formCode"] == "FE-GCL-ETUDIANT-2026"
    assert definition["confidentiality"].startswith("Les informations fournies dans cette fiche sont traitées de façon confidentielle")
    assert [s["title"] for s in definition["sections"]][:2] == ["1. Identification personnelle", "2. Parcours académique"]
    assert definition["sections"][0]["badge"] == "Obligatoire"
    statut = definition["sections"][0]["fields"][0]
    assert [o["label"] for o in statut["options"]] == [
        "Étudiant actuellement inscrit dans une université partenaire",
        "Chercheur indépendant, sans affiliation universitaire active au moment de la candidature",
    ]
    assert fiche["status"] == "NOT_STARTED" and fiche["id"] is None
    assert fiche["candidateStatus"] == "INDEPENDANT"
    # Valeurs du compte, jamais copiees dans les reponses ; cles des reponses jamais converties en camelCase.
    assert fiche["linkedAnswers"]["statut_candidat"] == "INDEPENDANT"
    assert fiche["linkedAnswers"]["nom_prenom"] == "Ruth Mbala"
    assert "statut_candidat" in fiche["readonlyFields"] and "email" in fiche["readonlyFields"]
    assert fiche["missing"] and fiche["progress"] < 10  # seuls les champs du compte sont deja renseignes
    # Aucune note interne de la fiche n'est publiee.
    assert "confirmer avant publication" not in str(data) and "ENCADRÉ" not in str(data)
    # Declarations jamais pre-cochees ; consentement au temoignage facultatif.
    assert [d["name"] for d in definition["declarations"]][0] == "decl_devise"
    assert definition["declarationFields"][0]["required"] is False


def test_draft_is_saved_field_by_field_and_validated_strictly(actor):
    client, user = actor("RESEARCHER")
    data = ok(
        client.patch(
            f"{API}/etudiant", {"answers": {"filiere": "Chimie des procédés", "domaine": "AUTRE", "domaine_precision": "Chimie"}}, format="json"
        )
    )
    fiche = data["fiche"]
    assert fiche["status"] == "DRAFT" and fiche["answers"]["filiere"] == "Chimie des procédés"
    assert fiche["answers"]["domaine_precision"] == "Chimie"
    ok(client.patch(f"{API}/etudiant", {"answers": {"filiere": None}}, format="json"))
    stored = RegistrationFiche.objects.get(user=user)
    assert "filiere" not in stored.answers and stored.answers["domaine"] == "AUTRE"
    assert stored.form_code == "FE-GCL-ETUDIANT-2026" and stored.schema_version == ETU.version
    # Champ inconnu, valeur hors liste, grille invalide : refuses.
    assert client.patch(f"{API}/etudiant", {"answers": {"inconnu": "x"}}, format="json").status_code == 400
    assert client.patch(f"{API}/etudiant", {"answers": {"domaine": "ASTROLOGIE"}}, format="json").status_code == 400
    bad_grid = {"competences": {"negociation": {"niveau": "EXPERT"}}}
    assert client.patch(f"{API}/etudiant", {"answers": bad_grid}, format="json").status_code == 400
    # Champ en lecture seule (statut deduit du compte, e-mail de connexion).
    assert client.patch(f"{API}/etudiant", {"answers": {"statut_candidat": "ETUDIANT"}}, format="json").status_code == 400
    assert AuditLog.objects.filter(action="registration.create", user_id=user.id).count() == 1


def test_account_fields_are_written_to_the_account_not_the_payload(actor):
    client, user = actor("RESEARCHER", full_name="Ancien Nom")
    ok(client.patch(f"{API}/etudiant", {"answers": {"nom_prenom": "Ruth Mbala", "telephone": "+243 811 222 333"}}, format="json"))
    user.refresh_from_db()
    assert user.full_name == "Ruth Mbala" and user.phone == "+243 811 222 333"
    fiche = RegistrationFiche.objects.get(user=user)
    assert "nom_prenom" not in fiche.answers and "telephone" not in fiche.answers
    assert fiche.display_name == "Ruth Mbala"


def test_bank_details_are_encrypted_at_rest(actor):
    client, user = actor("RESEARCHER")
    data = ok(client.patch(f"{API}/etudiant", {"answers": {"versement_numero": "00011-12345678901-22"}}, format="json"))
    assert data["fiche"]["answers"]["versement_numero"] == "00011-12345678901-22"
    stored = RegistrationFiche.objects.get(user=user).answers["versement_numero"]
    assert isinstance(stored, dict) and "00011" not in stored["enc"]


# --- Soumission ---------------------------------------------------------------------------------------------


def test_submission_requires_every_mandatory_item_then_numbers_the_dossier(actor, pdf_upload, django_capture_on_commit_callbacks):
    client, user = actor("RESEARCHER", full_name="Ruth Mbala")
    ok(client.patch(f"{API}/etudiant", {"answers": {"filiere": "Chimie"}}, format="json"))
    response = client.post(f"{API}/etudiant/soumettre")
    assert response.status_code == 400 and "Fiche incomplète" in response.json()["error"]["message"]

    data = complete_researcher(client, pdf_upload)
    assert data["fiche"]["missing"] == [m for m in data["fiche"]["missing"] if m["field"].startswith("document:")]
    fiche = ok(client.get(f"{API}/etudiant"))["fiche"]
    assert fiche["missing"] == [] and fiche["progress"] == 100

    with django_capture_on_commit_callbacks(execute=True):
        submitted = ok(client.post(f"{API}/etudiant/soumettre"))["fiche"]
    year = timezone.now().year
    assert submitted["status"] == "SUBMITTED" and submitted["reference"] == f"FE-ETU-{year}-000001"
    assert submitted["editable"] is False
    # Plus modifiable ; pieces non retirables.
    assert client.patch(f"{API}/etudiant", {"answers": {"filiere": "Autre"}}, format="json").status_code == 409
    link = submitted["documents"][0]["id"]
    assert client.delete(f"{API}/etudiant/pieces/{link}").status_code == 409
    # Profil chercheur alimente par la fiche (affiliation, domaine).
    profile = ResearcherProfile.objects.get(user=user)
    assert profile.institution == "UNIKIN" and profile.research_domains[0] == "Ingénierie / Mines"
    assert AuditLog.objects.filter(action="registration.submit", user_id=user.id).exists()
    assert Notification.objects.filter(user=user, title="Fiche d'enregistrement soumise").exists()


def test_conditional_requirements_minor_and_independent_status(actor, pdf_upload):
    client, _ = actor("RESEARCHER")
    complete_researcher(client, pdf_upload, statut_academique="LICENCE")
    missing = ok(client.get(f"{API}/etudiant"))["fiche"]["missing"]
    assert any("Un chercheur indépendant n'a pas d'inscription universitaire active" in m["label"] for m in missing)

    minor = {"statut_academique": "DIPLOME", "majorite": "MINEUR", "tuteur_nom": None}
    ok(client.patch(f"{API}/etudiant", {"answers": minor}, format="json"))
    labels = [m["label"] for m in ok(client.get(f"{API}/etudiant"))["fiche"]["missing"]]
    # Mineur : tuteur legal et lettre parentale exiges ; date de naissance (1996) incoherente.
    assert "Nom et lien de parenté ou de tutelle" in labels
    assert "Lettre de recommandation parentale ou du tuteur légal, si le candidat est mineur (section 7.3)" in labels
    assert any(label.startswith("D'après votre date de naissance, vous êtes majeur(e)") for label in labels)


def test_master_candidates_must_declare_publications_or_none(actor):
    # Etudiant inscrit avant le KYU (aucun dossier) : son parcours se saisit dans la fiche.
    client, _ = actor("STUDENT")
    answers = sample_answers(ETU, overrides={"statut_academique": "MASTER", "publications_etat": ["EN_COURS"]})
    answers.pop("publications")
    ok(client.patch(f"{API}/etudiant", {"answers": answers, "signatoryName": "Awa Mbuyi"}, format="json"))
    fields = [m["field"] for m in ok(client.get(f"{API}/etudiant"))["fiche"]["missing"]]
    assert "publications" in fields and "these_doctorale" not in fields
    ok(client.patch(f"{API}/etudiant", {"answers": {"publications_etat": ["AUCUNE"]}}, format="json"))
    fields = [m["field"] for m in ok(client.get(f"{API}/etudiant"))["fiche"]["missing"]]
    assert "publications" not in fields
    ok(client.patch(f"{API}/etudiant", {"answers": {"statut_academique": "DOCTORAT", "these_doctorale": None}}, format="json"))
    fields = [m["field"] for m in ok(client.get(f"{API}/etudiant"))["fiche"]["missing"]]
    assert "these_doctorale" in fields


# --- Etudiant au KYU valide : rien n'est ressaisi ----------------------------------------------------------


def test_validated_kyu_student_gets_identity_and_pieces_from_the_kyu(actor):
    from kyu.gate import invalidate_gate
    from kyu.testing import ready_applicant

    client, user = actor("STUDENT", full_name="Grace Kalala")
    _, dossier, _ = ready_applicant(
        "grace.fiche@test.cd", password="x", seed=7, phone="+243810000007", id_number="ID-7", user=user, pieces=False
    )
    dossier.status, dossier.decided_at = "VALIDATED", timezone.now()
    dossier.save(update_fields=["status", "decided_at"])
    invalidate_gate(user.id)

    fiche = ok(client.get(f"{API}/etudiant"))["fiche"]
    linked = fiche["linkedAnswers"]
    assert fiche["candidateStatus"] == "ETUDIANT" and fiche["kyuReference"] == dossier.reference
    assert linked["date_naissance"] == "2001-05-14" and linked["genre"] == "FEMME" and linked["universite"] == "UNIKIN"
    assert linked["statut_academique"] == "LICENCE" and linked["nom_prenom"] == "Kalala Grace"
    assert {"date_naissance", "universite", "numero_piece", "telephone"} <= set(fiche["readonlyFields"])
    # Carte d'etudiant et releve de notes : deja fournis au KYU, jamais redemandes.
    assert {r["slot"] for r in fiche["reusedDocuments"]} == {"carte_ou_diplome", "releve_notes"}
    assert not any(m["field"] in ("document:carte_ou_diplome", "document:releve_notes", "date_naissance") for m in fiche["missing"])
    assert client.patch(f"{API}/etudiant", {"answers": {"date_naissance": "1990-01-01"}}, format="json").status_code == 400
    answers = sample_answers(ETU, skip_sources=("kyu.", "user.full_name"), overrides={"statut_academique": None})
    answers.pop("statut_academique")
    ok(client.patch(f"{API}/etudiant", {"answers": answers}, format="json"))
    stored = RegistrationFiche.objects.get(user=user).answers
    assert "date_naissance" not in stored and "universite" not in stored


# --- Autres fiches : colonnes du profil -----------------------------------------------------------------------


def test_company_identification_lives_in_the_company_profile(actor):
    client, user = actor("COMPANY")
    answers = {"raison_sociale": "Kamoto Mining SA", "rccm": "CD/LSH/RCCM/14-B-0001", "statut": "PUBLIQUE", "forme_juridique": "SA"}
    data = ok(client.patch(f"{API}/donneur-ordres", {"answers": answers}, format="json"))
    company = CompanyProfile.objects.get(user=user)
    assert (company.name, company.rccm, company.ownership, company.legal_form) == ("Kamoto Mining SA", "CD/LSH/RCCM/14-B-0001", "PUBLIQUE", "SA")
    assert data["fiche"]["linkedAnswers"]["raison_sociale"] == "Kamoto Mining SA"
    assert RegistrationFiche.objects.get(user=user).answers == {}
    assert data["definition"]["signatureFunctionLabel"] == "Fonction du signataire"


def test_laboratory_fiche_uses_the_research_center(actor, pdf_upload):
    from research.models import ResearchCenter, ResearchCenterMember

    client, user = actor("RESEARCH_CENTER")
    center = ResearchCenter.objects.create(name="Labo provisoire")
    ResearchCenterMember.objects.create(center=center, user=user)
    ok(client.patch(f"{API}/laboratoire", {"answers": {"nom_structure": "Laboratoire de Géochimie", "annee_creation": 1998}}, format="json"))
    center.refresh_from_db()
    assert center.name == "Laboratoire de Géochimie" and center.founded_year == 1998
    center.status = "ACTIVE"
    center.save()
    assert client.patch(f"{API}/laboratoire", {"answers": {"nom_structure": "Autre nom"}}, format="json").status_code == 400
    # Les pieces passent par POST /documents (permission ajoutee au role).
    document = pdf_upload(client, name="inventaire.pdf")
    data = ok(client.post(f"{API}/laboratoire/pieces", {"documentId": document["id"], "slot": "inventaire_equipements"}, format="json"))
    assert data["fiche"]["documents"][0]["slot"] == "inventaire_equipements"
    assert client.post(f"{API}/laboratoire/pieces", {"documentId": document["id"], "slot": "inconnue"}, format="json").status_code == 400
    # Texte « à confirmer » de la section 10 : parametre, valeur par defaut.
    section10 = next(s for s in data["definition"]["sections"] if s["id"] == "10")
    assert section10["notice"].startswith("Les modalités d'une éventuelle compensation")


def test_professor_fiche_writes_the_mentor_profile(actor):
    client, user = actor("PROFESSOR")
    ok(client.patch(f"{API}/encadreur", {"answers": {"titre_academique": "Professeur associé", "faculte": "Polytechnique"}}, format="json"))
    mentor = MentorProfile.objects.get(user=user)
    assert (mentor.title, mentor.department) == ("Professeur associé", "Polytechnique")


def test_fiche_access_follows_the_role(actor):
    client, _ = actor("PROFESSOR")
    assert client.get(f"{API}/etudiant").status_code == 403
    assert client.get(f"{API}/inconnue").status_code == 404
    sme, _ = actor("SME")
    assert sme.get(f"{API}/donneur-ordres").status_code == 403
    assert client.get(ADMIN).status_code == 403
    overview = ok(client.get(API))
    assert [o["formCode"] for o in overview] == ["FE-GCL-ENCADREUR-2026"]
    assert overview[0]["href"] == "/professeur/fiche-enregistrement"


# --- Cadre reserve a GCL --------------------------------------------------------------------------------------


def test_admin_review_decision_notification_and_resubmission(actor, pdf_upload, django_capture_on_commit_callbacks):
    client, user = actor("RESEARCHER", full_name="Ruth Mbala")
    complete_researcher(client, pdf_upload)
    fiche_id = ok(client.post(f"{API}/etudiant/soumettre"))["fiche"]["id"]
    admin, admin_user = actor("ADMIN")

    listing = ok(admin.get(f"{ADMIN}?fiche=ETUDIANT&statut=SUBMITTED"))
    assert [f["id"] for f in listing] == [fiche_id] and listing[0]["displayName"] == "Dr. Ruth Mbala"
    assert ok(admin.get(f"{ADMIN}?q=introuvable")) == []
    detail = ok(admin.get(f"{ADMIN}/{fiche_id}"))
    assert detail["fiche"]["answers"]["versement_numero"] == "00011-12345678901-22"
    assert [f["name"] for f in detail["reviewDefinition"]["fields"]][:2] == ["filiere_confirmee", "binome"]
    assert [d["label"] for d in detail["reviewDefinition"]["decisions"]] == ["Recevable", "Ajournée", "Rejetée"]

    bad = {"decision": "AJOURNEE", "reviewAnswers": {"jalon": "J9"}}
    assert admin.post(f"{ADMIN}/{fiche_id}/decision", bad, format="json").status_code == 400
    decision = {
        "decision": "AJOURNEE",
        "reviewAnswers": {"filiere_confirmee": "Chimie", "binome": "A_CONSTITUER", "jalon": "J0"},
        "followUp": "Lettre de recommandation non signée.",
        "applicantMessage": "Joignez la lettre signée du professeur.",
        "source": "PORTAIL",
    }
    with django_capture_on_commit_callbacks(execute=True):
        reviewed = ok(admin.post(f"{ADMIN}/{fiche_id}/decision", decision, format="json"))
    assert reviewed["fiche"]["status"] == "AJOURNEE" and reviewed["fiche"]["review"]["reviewAnswers"]["jalon"] == "J0"
    assert len(reviewed["fiche"]["history"]) == 1
    assert AuditLog.objects.filter(action="registration.decide", user_id=admin_user.id).exists()
    notes = Notification.objects.filter(user=user, title="Fiche d'enregistrement : ajournée")
    assert notes.count() == 2 and "Joignez la lettre signée" in notes.first().body
    # Note GCL-SITE-2026-11-SM : ligne de la cellule d'ecoute en bas du courriel seulement (pas dans la cloche).
    assert "0999 900 057" in notes.get(channel="EMAIL").body and "0999 900 057" not in notes.get(channel="IN_APP").body

    # Le candidat voit la decision, le message et le jalon, jamais le cadre interne.
    mine = ok(client.get(f"{API}/etudiant"))["fiche"]
    assert mine["decision"]["label"] == "Ajournée" and mine["decision"]["message"] == "Joignez la lettre signée du professeur."
    assert mine["parcours"] == [{"field": "jalon", "label": "Statut dans le parcours : Jalon actuel", "value": "J0 (appel publié)"}]
    assert "review" not in mine and "Lettre de recommandation non signée" not in str(mine)
    assert mine["canResubmit"] is True

    # Resoumission apres ajournement : dossier precedent cite, reponses et pieces reprises, declarations a renouveler.
    again = ok(client.post(f"{API}/etudiant/resoumettre"))["fiche"]
    assert again["status"] == "DRAFT" and again["applicationType"] == "RESUBMISSION"
    assert again["previousReference"] == mine["reference"] and len(again["documents"]) == len(mine["documents"])
    assert "decl_devise" not in again["answers"] and any(m["field"] == "decl_devise" for m in again["missing"])
    assert admin.post(f"{ADMIN}/{fiche_id}/decision", decision, format="json").status_code == 409

    for name in ("decl_devise", "decl_disponibilite", "decl_honneur", "decl_verification", "decl_donnees"):
        ok(client.patch(f"{API}/etudiant", {"answers": {name: True}}, format="json"))
    ok(client.patch(f"{API}/etudiant", {"signatoryName": "Ruth Mbala"}, format="json"))  # signature a renouveler aussi
    second = ok(client.post(f"{API}/etudiant/soumettre"))["fiche"]
    assert second["reference"].endswith("-000002")
    accepted = ok(admin.post(f"{ADMIN}/{second['id']}/decision", {"decision": "RECEVABLE"}, format="json"))
    assert accepted["fiche"]["status"] == "RECEVABLE"


def test_admin_parameters_for_values_to_confirm(actor):
    admin, _ = actor("ADMIN")
    params = ok(admin.get(f"{ADMIN}/parametres"))
    remuneration = next(p for p in params if p["key"] == "encadreur_remuneration")
    assert remuneration["isDefault"] is True and "à confirmer" in remuneration["note"]
    text = "Forfait par binôme versé en deux tranches, aux jalons J3 et J5."
    params = ok(admin.put(f"{ADMIN}/parametres", {"parameter": "encadreur_remuneration", "value": text}, format="json"))
    assert next(p for p in params if p["key"] == "encadreur_remuneration")["isDefault"] is False
    professor, _ = actor("PROFESSOR")
    definition = ok(professor.get(f"{API}/encadreur"))["definition"]
    assert next(s for s in definition["sections"] if s["id"] == "10")["notice"] == text
    assert AuditLog.objects.filter(action="registration.parameter_update").exists()


# --- Tableaux de bord : prochaine action et « Mes documents » ----------------------------------------------------


def test_welcome_points_to_the_fiche_until_it_is_submitted(actor, pdf_upload):
    client, _ = actor("RESEARCHER", full_name="Ruth Mbala")
    short = ok(client.get("/api/v1/tableau-de-bord/chercheur/accueil"))["short"]
    assert short["link"] == {"label": "Compléter ma fiche d'enregistrement", "href": "/chercheur/fiche-enregistrement"}
    assert "votre fiche d'enregistrement n'est pas encore commencée" in short["text"]
    complete_researcher(client, pdf_upload)
    assert "est complète à" in ok(client.get("/api/v1/tableau-de-bord/chercheur/accueil"))["short"]["text"]
    ok(client.post(f"{API}/etudiant/soumettre"))
    short = ok(client.get("/api/v1/tableau-de-bord/chercheur/accueil"))["short"]
    assert short["link"]["href"] != "/chercheur/fiche-enregistrement"
    pieces = {p["code"]: p for p in ok(client.get("/api/v1/tableau-de-bord/chercheur/documents"))["pieces"]}
    assert pieces["fiche-identification"]["status"] == "PROVIDED"
    assert pieces["fiche-identification"]["reuseLabel"].startswith("Fiche remplie en ligne (dossier n° FE-ETU-")


def test_institution_fills_the_donneur_ordres_fiche_from_its_space(actor):
    """Institution publique : fiche FE-GCL-DONNEUR-ORDRES-2026 dans /institution, statut « Entreprise publique » d'office."""
    client, user = actor("INSTITUTION", full_name="Marie Ilunga")
    CompanyProfile.objects.create(user=user, name="Ministère de l'Industrie")
    data = ok(client.get(f"{API}/donneur-ordres"))
    assert data["definition"]["formCode"] == "FE-GCL-DONNEUR-ORDRES-2026"
    assert data["fiche"]["linkedAnswers"]["raison_sociale"] == "Ministère de l'Industrie"
    assert data["fiche"]["linkedAnswers"]["statut"] == "PUBLIQUE"
    assert CompanyProfile.objects.get(user=user).ownership == "PUBLIQUE"
    # Modifiable : un regulateur peut etre un etablissement paraetatique ; le choix n'est plus ecrase ensuite.
    ok(client.patch(f"{API}/donneur-ordres", {"answers": {"statut": "PARAETATIQUE"}}, format="json"))
    assert ok(client.get(f"{API}/donneur-ordres"))["fiche"]["linkedAnswers"]["statut"] == "PARAETATIQUE"
    assert client.get(f"{API}/etudiant").status_code == 403

    overview = ok(client.get(API))
    assert [(o["formCode"], o["href"]) for o in overview] == [("FE-GCL-DONNEUR-ORDRES-2026", "/institution/fiche-enregistrement")]

    # Tableau de bord : rappel de la fiche tant qu'elle n'est pas soumise, puis piece « Fiche entreprise » fournie.
    short = ok(client.get("/api/v1/tableau-de-bord/institution/accueil"))["short"]
    assert short["link"] == {"label": "Compléter ma fiche d'enregistrement", "href": "/institution/fiche-enregistrement"}
    assert short["text"].startswith("Bon retour, Ministère de l'Industrie. Votre parcours : votre fiche d'enregistrement est complète à")
    fiche = RegistrationFiche.objects.get(user=user, kind="DONNEUR_ORDRES")
    fiche.status, fiche.reference, fiche.submitted_at = "SUBMITTED", "FE-DO-2026-000042", timezone.now()
    fiche.save()
    assert ok(client.get("/api/v1/tableau-de-bord/institution/accueil"))["short"] is None
    pieces = {p["code"]: p for p in ok(client.get("/api/v1/tableau-de-bord/institution/documents"))["pieces"]}
    assert pieces["fiche-entreprise"]["status"] == "PROVIDED"
    assert pieces["fiche-entreprise"]["reuseLabel"] == "Fiche remplie en ligne (dossier n° FE-DO-2026-000042)"
    assert pieces["fiche-entreprise"]["canUpload"] is False
