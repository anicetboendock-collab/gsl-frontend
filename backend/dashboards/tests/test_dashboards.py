"""Tableaux de bord : messages de bienvenue, espace « Mes documents » (pieces, bibliotheque, modeles), travaux des etudiants suivis."""

import pytest

from accounts.models import CompanyProfile, MentorProfile
from applications.testing import grant_endorsements
from arbitrage.models import EvaluatedEntity
from core.models import AuditLog
from dashboards.models import PieceStatus, PieceSubmission, WelcomeState
from dashboards.tests.conftest import ok
from documents.models import LibraryDocument
from notifications.models import Notification

API = "/api/v1/tableau-de-bord"
FORM = {"university": "Universite de Kinshasa", "faculty": "Faculte Polytechnique", "program": "Genie des Mines", "level": "MASTER"}


def submitted_fiche(user, kind: str) -> None:
    """Fiche d'enregistrement deja soumise : le moteur de bienvenue passe a l'etape suivante."""
    from registration.definitions import CURRENT
    from registration.models import RegistrationFiche

    definition = CURRENT[kind]
    RegistrationFiche.objects.create(
        user=user,
        kind=kind,
        form_code=definition.form_code,
        schema_version=definition.version,
        status="SUBMITTED",
        reference=f"{definition.reference_prefix}-2026-{RegistrationFiche.objects.count() + 1:06d}",
    )


def submit_application(client, guichet, capture, upload) -> dict:
    cv = upload(client, name="cv.pdf")
    form = {**FORM, "cv": cv["id"]}
    draft = ok(client.post("/api/v1/candidatures", {"guichetId": str(guichet.id), "formData": form}, format="json"), 201)
    grant_endorsements(draft["id"])
    with capture(execute=True):
        ok(client.post(f"/api/v1/candidatures/{draft['id']}/submit", {"documentIds": [cv["id"]]}, format="json"))
    return draft


# --- Messages de bienvenue ---------------------------------------------------------------------------------


def test_first_login_message_is_shown_once_then_the_short_message(actor):
    client, user = actor("STUDENT", full_name="Awa Mbuyi")
    data = ok(client.get(f"{API}/etudiant/accueil"))
    assert data["firstLogin"] is True
    assert data["welcome"]["title"] == "Bienvenue dans Génération Contenu Local, Awa !"
    assert data["welcome"]["steps"][0] == "Complétez votre profil : filière, université, domaines d'intérêt."
    assert [b["label"] for b in data["welcome"]["buttons"]] == ["Compléter mon profil", "Explorer les verrous"]
    assert data["welcome"]["buttons"][1]["href"] == "/etudiant/problematiques"
    # Fiche d'enregistrement d'abord (FE-GCL-ETUDIANT-2026), puis le profil.
    assert data["short"]["text"] == (
        "Bon retour, Awa. Votre projet avance : votre fiche d'enregistrement n'est pas encore commencée. "
        "Prochaine action : compléter votre fiche d'enregistrement."
    )
    assert data["short"]["link"] == {"label": "Compléter ma fiche d'enregistrement", "href": "/etudiant/fiche-enregistrement"}
    submitted_fiche(user, "ETUDIANT")
    data = ok(client.get(f"{API}/etudiant/accueil"))
    assert data["short"]["text"].startswith("Bon retour, Awa. Votre projet avance : votre profil est complet à 0 %.")
    assert data["short"]["link"]["href"] == "/etudiant/profil"

    seen = ok(client.post(f"{API}/etudiant/accueil/vu"))
    assert seen["firstLogin"] is False and seen["firstSeenAt"]
    ok(client.post(f"{API}/etudiant/accueil/vu"))  # idempotent
    assert WelcomeState.objects.filter(user=user, space="etudiant").count() == 1
    assert ok(client.get(f"{API}/etudiant/accueil"))["firstLogin"] is False
    # Chaque espace a son propre etat : le chercheur reverrait son message.
    assert not WelcomeState.objects.filter(user=user, space="chercheur").exists()


def test_space_access_is_restricted_to_its_roles(actor):
    client, _ = actor("SME")
    assert client.get(f"{API}/etudiant/accueil").status_code == 403
    assert client.get(f"{API}/inconnu/accueil").status_code == 404
    assert client.get(f"{API}/etudiant/documents").status_code == 403


def test_company_placeholders_and_buttons(actor):
    client, user = actor("COMPANY", full_name="Jean Kabila")
    CompanyProfile.objects.create(user=user, name="Nzuri Cuivre")
    data = ok(client.get(f"{API}/entreprise/accueil"))
    assert data["welcome"]["title"] == "Bienvenue dans Génération Contenu Local, Nzuri Cuivre !"
    # La grille du plan de conformite est reservee au donneur d'ordre : pas de bouton mort pour une entreprise seule.
    assert [b["label"] for b in data["welcome"]["buttons"]] == ["Déposer un verrou"]
    assert data["short"]["link"]["href"] == "/entreprise/fiche-enregistrement"
    submitted_fiche(user, "DONNEUR_ORDRES")
    data = ok(client.get(f"{API}/entreprise/accueil"))
    assert data["short"]["text"] == (
        "Bon retour, Jean. Nzuri Cuivre : aucun verrou n'est encore déposé. Prochaine action : déposer votre premier verrou."
    )

    principal, owner = actor("PRINCIPAL", full_name="Marie Tshala")
    EvaluatedEntity.objects.create(kind="PRINCIPAL", name="Kamoto Mining", owner=owner)
    data = ok(principal.get(f"{API}/donneur-ordre/accueil"))
    assert data["welcome"]["title"].endswith("Kamoto Mining !")
    assert data["welcome"]["buttons"][1] == {"label": "Évaluer ma conformité", "href": "/tableau-de-bord/donneur-ordre/evaluations"}


def test_pme_short_message_follows_the_diagnostic(actor):
    client, user = actor("SME")
    assert "la fiche de votre entreprise reste à créer" in ok(client.get(f"{API}/pme/accueil"))["short"]["text"]
    EvaluatedEntity.objects.create(kind="SME", name="Atelier Lubumbashi", owner=user)
    short = ok(client.get(f"{API}/pme/accueil"))["short"]
    assert short["text"] == (
        "Bon retour, Atelier Lubumbashi. Votre parcours : votre diagnostic IVP-MPME n'est pas encore lancé. "
        "Prochaine action : lancer votre diagnostic."
    )
    assert short["link"]["href"] == "/tableau-de-bord/pme/evaluations"


def test_professor_and_laboratory_messages(actor):
    client, user = actor("PROFESSOR", full_name="Pr Jean-Marie Kalala Ilunga")
    MentorProfile.objects.create(user=user, type="PROFESSOR", organization="UNILU")
    data = ok(client.get(f"{API}/professeur/accueil"))
    assert data["welcome"]["title"] == "Bienvenue dans Génération Contenu Local, Professeur Kalala Ilunga !"
    assert data["short"]["text"] == (
        "Bon retour, Professeur Kalala Ilunga. Vous suivez 0 étudiant. Votre fiche d'enregistrement n'est pas encore commencée. "
        "Prochaine action : compléter votre fiche d'enregistrement."
    )
    submitted_fiche(user, "ENCADREUR")
    data = ok(client.get(f"{API}/professeur/accueil"))
    assert data["short"]["text"] == (
        "Bon retour, Professeur Kalala Ilunga. Vous suivez 0 étudiant. Votre profil est complet à 25 %. Prochaine action : indiquer votre grade."
    )

    lab, lab_user = actor("RESEARCH_CENTER")
    from research.models import ResearchCenter, ResearchCenterMember

    center = ResearchCenter.objects.create(name="Laboratoire des Mines de Likasi", status="ACTIVE")
    ResearchCenterMember.objects.create(center=center, user=lab_user)
    data = ok(lab.get(f"{API}/centre-recherche/accueil"))
    assert data["short"]["link"]["href"] == "/centre-recherche/fiche-enregistrement"
    submitted_fiche(lab_user, "LABORATOIRE")
    data = ok(lab.get(f"{API}/centre-recherche/accueil"))
    assert data["welcome"]["title"] == "Bienvenue dans Génération Contenu Local, Laboratoire des Mines de Likasi !"
    assert data["short"]["text"].startswith("Bon retour, Laboratoire des Mines de Likasi. 0 projet en cours. Votre fiche est complète à")
    assert "ajouter la liste de vos équipements" in data["short"]["text"]


# --- Mes documents : A consulter ------------------------------------------------------------------------------


def test_consult_section_lists_coming_soon_items_tools_and_templates(actor):
    client, _ = actor("STUDENT")
    data = ok(client.get(f"{API}/etudiant/documents"))
    consult = {item["code"]: item for item in data["consult"]}
    assert consult["dossier-guichets"]["status"] == "COMING_SOON" and consult["dossier-guichets"]["href"] is None
    # Dossier v7.5 : les guides publies sur le site sont proposes depuis le tableau de bord.
    assert consult["guide-marches"]["kind"] == "public"
    assert consult["guide-marches"]["href"] == "/telechargements/Les_Marches_qui_vous_attendent_Guide_Etudiant-Chercheur_GCL.pdf"
    assert consult["guide-obstacles"]["status"] == "AVAILABLE"
    assert consult["calculateur-viabilite"] == {**consult["calculateur-viabilite"], "kind": "tool", "href": "/etudiant/viabilite"}
    assert consult["modele-d1"]["status"] == "AVAILABLE" and consult["modele-d1"]["href"] == "/api/v1/modeles/D1"
    assert "modele-d2" not in consult
    assert [p["label"] for p in data["pieces"]][:2] == ["Fiche d'identification (FE-GCL-ETUDIANT-2026)", "Pièce d'identité"]
    assert {s["label"] for s in data["official"]["sections"]} >= {"Accusé de réception de candidature", "Décision du Jury Spécial"}


def test_templates_are_served_to_their_audience_only(actor):
    student, _ = actor("STUDENT")
    response = student.get("/api/v1/modeles/D1")
    assert response.status_code == 200
    assert response["Content-Type"] == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    assert response.content[:2] == b"PK"
    assert student.get("/api/v1/modeles/D2").status_code == 403
    lab, _ = actor("RESEARCH_CENTER")
    assert lab.get("/api/v1/modeles/D2").status_code == 200
    pme, _ = actor("SME")
    assert pme.get("/api/v1/modeles/D1").status_code == 403
    assert pme.get("/api/v1/modeles/D9").status_code == 404


def test_library_document_becomes_available_once_published(actor, pdf_upload):
    admin, _ = actor("ADMIN")
    file = pdf_upload(admin, name="Guide des marches.pdf")
    entry = ok(
        admin.post("/api/v1/admin/bibliotheque", {"code": "dossier-guichets", "title": "Dossier", "documentId": file["id"]}, format="json"), 201
    )
    student, _ = actor("STUDENT")
    consult = {i["code"]: i for i in ok(student.get(f"{API}/etudiant/documents"))["consult"]}
    assert consult["dossier-guichets"]["status"] == "COMING_SOON"  # non publie

    ok(admin.patch(f"/api/v1/admin/bibliotheque/{entry['id']}", {"isPublished": True, "version": "2026.1"}, format="json"))
    consult = {i["code"]: i for i in ok(student.get(f"{API}/etudiant/documents"))["consult"]}
    assert consult["dossier-guichets"]["status"] == "AVAILABLE" and consult["dossier-guichets"]["version"] == "2026.1"
    response = student.get(consult["dossier-guichets"]["href"])
    assert response.status_code == 200 and response.content.startswith(b"%PDF")
    # Un document du catalogue etudiant n'est pas destine a la PME.
    pme, _ = actor("SME")
    assert pme.get(consult["dossier-guichets"]["href"]).status_code == 403
    expected = ok(admin.get("/api/v1/admin/bibliotheque"))["expected"]
    assert {"code": "dossier-guichets", "title": "Dossier des 12 guichets sectoriels", "available": True} in expected


# --- Mes documents : A deposer ---------------------------------------------------------------------------------


def test_piece_deposit_review_and_correction(actor, pdf_upload, django_capture_on_commit_callbacks):
    client, user = actor("SME")
    file = pdf_upload(client, name="rccm.pdf")
    data = ok(client.post(f"{API}/pme/pieces/statuts-rccm-idnat-nif", {"documentId": file["id"]}, format="json"), 201)
    piece = next(p for p in data["pieces"] if p["code"] == "statuts-rccm-idnat-nif")
    assert piece["status"] == "IN_REVIEW" and piece["statusLabel"] == "En vérification"
    assert piece["formatsLabel"] == "PDF" and piece["maxSizeLabel"] == "10 Mo"
    # Un fichier ne se rattache qu'une fois ; une piece inconnue est refusee.
    assert client.post(f"{API}/pme/pieces/etats-financiers", {"documentId": file["id"]}, format="json").status_code == 409
    assert client.post(f"{API}/pme/pieces/inconnue", {"documentId": file["id"]}, format="json").status_code == 404

    admin, _ = actor("ADMIN")
    queue = ok(admin.get("/api/v1/admin/pieces"))
    target = next(s for s in queue if s["userId"] == str(user.id))
    assert target["pieceLabel"] == "Statuts, RCCM, Id. Nat., NIF"
    assert admin.post(f"/api/v1/admin/pieces/{target['id']}/decision", {"decision": "REQUEST_CORRECTION"}, format="json").status_code == 400
    with_reason = {"decision": "REQUEST_CORRECTION", "reason": "Le RCCM est illisible."}
    with django_capture_on_commit_callbacks(execute=True):
        ok(admin.post(f"/api/v1/admin/pieces/{target['id']}/decision", with_reason, format="json"))
    assert admin.post(f"/api/v1/admin/pieces/{target['id']}/decision", {"decision": "VALIDATE"}, format="json").status_code == 409
    assert Notification.objects.filter(user=user, title="Pièce à corriger").exists()

    piece = next(p for p in ok(client.get(f"{API}/pme/documents"))["pieces"] if p["code"] == "statuts-rccm-idnat-nif")
    assert piece["status"] == "CORRECTION" and piece["reason"] == "Le RCCM est illisible."
    EvaluatedEntity.objects.create(kind="SME", name="Atelier", owner=user)
    assert "il vous reste 1 point à corriger pour l'Attestation GCL" in ok(client.get(f"{API}/pme/accueil"))["short"]["text"]

    again = pdf_upload(client, name="rccm-v2.pdf")
    ok(client.post(f"{API}/pme/pieces/statuts-rccm-idnat-nif", {"documentId": again["id"]}, format="json"), 201)
    latest = PieceSubmission.objects.filter(user=user).order_by("-created_at").first()
    ok(admin.post(f"/api/v1/admin/pieces/{latest.id}/decision", {"decision": "VALIDATE"}, format="json"))
    piece = next(p for p in ok(client.get(f"{API}/pme/documents"))["pieces"] if p["code"] == "statuts-rccm-idnat-nif")
    assert piece["status"] == "VALIDATED"
    assert AuditLog.objects.filter(action="piece.reviewed").count() == 2


def test_piece_format_is_checked(actor, pdf_upload, make_document):
    client, user = actor("SME")
    doc = make_document(user, original_name="scan.png")
    doc.mime_type = "image/png"
    doc.save(update_fields=["mime_type"])
    response = client.post(f"{API}/pme/pieces/etats-financiers", {"documentId": str(doc.id)}, format="json")
    assert response.status_code == 400 and "PDF" in response.json()["error"]["message"]


def test_kyu_identity_is_never_requested_again(actor, monkeypatch):
    from dashboards import documents

    monkeypatch.setattr(documents, "_kyu_validated", lambda user_id: True)
    client, _ = actor("STUDENT")
    piece = next(p for p in ok(client.get(f"{API}/etudiant/documents"))["pieces"] if p["code"] == "piece-identite")
    assert piece["status"] == "PROVIDED" and piece["reuseLabel"] == "Fournie lors de la vérification KYU" and not piece["canUpload"]
    assert piece["document"] is None  # aucune piece KYU exposee


def test_technology_holder_must_deposit_the_nda_first(actor, pdf_upload):
    client, _ = actor("TECH_HOLDER")
    pieces = {p["code"]: p for p in ok(client.get(f"{API}/detenteur/documents"))["pieces"]}
    assert pieces["accord-confidentialite"]["canUpload"] and not pieces["titre-brevet"]["canUpload"]
    assert pieces["titre-brevet"]["lockedReason"].startswith("Déposez d'abord")
    file = pdf_upload(client)
    assert client.post(f"{API}/detenteur/pieces/titre-brevet", {"documentId": file["id"]}, format="json").status_code == 409
    ok(client.post(f"{API}/detenteur/pieces/accord-confidentialite", {"documentId": file["id"]}, format="json"), 201)
    pieces = {p["code"]: p for p in ok(client.get(f"{API}/detenteur/documents"))["pieces"]}
    assert pieces["titre-brevet"]["canUpload"]


def test_supervisor_reads_the_research_plan_of_his_student(actor, make_guichet, pdf_upload, django_capture_on_commit_callbacks):
    student, student_user = actor("STUDENT", full_name="Awa Mbuyi")
    draft = submit_application(student, make_guichet(), django_capture_on_commit_callbacks, pdf_upload)
    plan = pdf_upload(student, name="plan.pdf")
    ok(student.post(f"{API}/etudiant/pieces/plan-recherche", {"documentId": plan["id"]}, format="json"), 201)

    from rest_framework.test import APIClient

    from applications.models import ApplicationEndorsement
    from core.permissions import AuthContext

    professor = ApplicationEndorsement.objects.get(application_id=draft["id"], kind="SUPERVISOR").user
    client = APIClient()
    client.force_authenticate(user=AuthContext(user_id=str(professor.id), roles=["PROFESSOR"]))
    short = ok(client.get(f"{API}/professeur/accueil"))["short"]
    assert short["text"] == (
        "Bon retour, Professeur Test. Vous suivez 1 étudiant. Le plan de recherche de Awa a été déposé. Prochaine action : le relire."
    )
    works = ok(client.get(f"{API}/professeur/documents"))["studentWorks"]
    assert works[0]["studentName"] == "Awa Mbuyi" and works[0]["pieceLabel"] == "Plan de recherche"
    assert client.get(works[0]["href"]).status_code == 200
    # Un autre encadreur n'y a pas acces.
    other, _ = actor("PROFESSOR")
    assert other.get(works[0]["href"]).status_code == 404
    assert PieceSubmission.objects.get(user=student_user).status == PieceStatus.IN_REVIEW


@pytest.mark.parametrize("space", ["etudiant", "chercheur", "pme", "donneur-ordre", "entreprise", "professeur", "centre-recherche", "detenteur"])
def test_every_space_has_its_messages_and_documents(actor, space):
    from dashboards.spaces import SPACES

    client, _ = actor(SPACES[space].roles[0])
    data = ok(client.get(f"{API}/{space}/accueil"))
    assert data["welcome"]["title"].startswith("Bienvenue dans Génération Contenu Local, ")
    assert data["short"]["text"].startswith("Bon retour, ")
    assert len(data["welcome"]["steps"]) == 4
    docs = ok(client.get(f"{API}/{space}/documents"))
    assert docs["consult"] and docs["pieces"] and docs["official"]["sections"]
    # Aucune ligne « A consulter » sans destination : un lien, des fichiers, ou « A paraitre ».
    assert all(item["href"] or item["links"] or item["status"] == "COMING_SOON" for item in docs["consult"])


def test_library_requires_its_permission(actor):
    client, _ = actor("SME")
    assert client.get("/api/v1/admin/bibliotheque").status_code == 403
    assert client.get("/api/v1/admin/pieces").status_code == 403
    assert LibraryDocument.objects.count() == 0
