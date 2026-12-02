"""API de l'assistant : sauvegarde et reprise, propriété, mode accompagné, finalisation, PDF, étude GCL, paramètres."""

import io

import pytest
from django.test import override_settings
from pypdf import PdfReader

from accounts.models import User
from core.models import AuditLog
from dcl_assistant import integration, rewording
from dcl_assistant.models import Accompaniment, BusinessPlan, Metier, MetierFamily, PlanRevision, PlanStatus
from dcl_assistant.services import answers_of
from dcl_assistant.tests.conftest import ENGAGED, complete, ok
from documents.models import Document

pytestmark = pytest.mark.django_db
BASE = "/api/v1/plans-affaires"


def save(client, answers, **extra):
    return ok(client.patch(f"{BASE}/brouillon", {"answers": answers, **extra}, format="json"))


def finalized(client, couture):
    save(client, complete(couture))
    return ok(client.post(f"{BASE}/brouillon/finaliser", {"engagements": ENGAGED}, format="json"))


def test_catalogue_27_metiers_7_familles(actor):
    c, _ = actor("PARTICULIER")
    data = ok(c.get(f"{BASE}/questionnaire"))
    families = data["catalogue"]["families"]
    assert len(families) == 7 and sum(len(f["metiers"]) for f in families) == 27
    assert data["catalogue"]["other"]["label"] == "Autre activité"
    assert Metier.objects.get(code="AGR-05").offered_to == ["DIMANCHE"]
    steps = data["questionnaire"]["steps"]
    assert [s["title"] for s in steps][:2] == ["Moi et mon projet", "Mes clients et mon marché"]
    q = next(q for q in steps[0]["questions"] if q["id"] == "phrase_projet")
    assert q["answerType"] == "Texte, 200 caractères" and q["required"]
    assert data["parameters"]["montantMinUsd"] == 10000 and data["parameters"]["montantMaxUsd"] == 25000
    assert data["rewordingEnabled"] is False
    assert "q.phrase_projet.label" not in data["assistantTexts"]  # textes de l'interface seulement
    assert data["assistantTexts"]["amount.below"].startswith("En dessous de 10 000 USD")


def test_aucune_liste_ne_porte_de_prix():
    for m in Metier.objects.all():
        for item in m.equipment + m.stock + m.monthly_costs:
            assert "USD" not in item and "CDF" not in item and not any(ch.isdigit() for ch in item)


def test_sauvegarde_automatique_et_reprise(actor):
    c, user = actor("PARTICULIER")
    assert ok(c.get(f"{BASE}/brouillon"))["status"] == "NOT_STARTED"
    data = save(c, {"metier_actuel": "Couturière depuis 6 ans"}, step=1, question="metier_actuel")
    plan_id = data["plan"]["id"]
    save(c, {"phrase_projet": "Ouvrir un atelier."}, step=1, question="phrase_projet")
    resumed = ok(c.get(f"{BASE}/brouillon"))["plan"]
    assert resumed["id"] == plan_id
    assert (resumed["currentStep"], resumed["currentQuestion"]) == (1, "phrase_projet")
    assert resumed["answers"] == {"metier_actuel": "Couturière depuis 6 ans", "phrase_projet": "Ouvrir un atelier."}
    assert resumed["progress"]["percent"] > 0
    assert resumed["progress"]["steps"][0]["answered"] == 2
    # Effacer une réponse
    save(c, {"metier_actuel": None})
    assert "metier_actuel" not in ok(c.get(f"{BASE}/brouillon"))["plan"]["answers"]
    assert PlanRevision.objects.filter(plan_id=plan_id).count() == 3
    # Réponses chiffrées en base
    raw = BusinessPlan.objects.get(id=plan_id).answers_sealed
    assert "atelier" not in raw and answers_of(BusinessPlan.objects.get(id=plan_id))["phrase_projet"] == "Ouvrir un atelier."


def test_validation_stricte(actor):
    c, _ = actor("PARTICULIER")
    assert c.patch(f"{BASE}/brouillon", {"answers": {"phrase_projet": "x" * 201}}, format="json").status_code == 400
    assert c.patch(f"{BASE}/brouillon", {"answers": {"inconnu": 1}}, format="json").status_code == 400
    assert c.patch(f"{BASE}/brouillon", {"answers": {"metier_code": "XXX-99"}}, format="json").status_code == 400
    assert c.patch(f"{BASE}/brouillon", {"answers": {"produits": [{"nom": f"p{i}"} for i in range(6)]}}, format="json").status_code == 400
    assert c.patch(f"{BASE}/brouillon", {"answers": {"emplois_total": -1}}, format="json").status_code == 400


def test_pre_remplissage_par_metier_sans_prix_et_sans_ecrasement(actor):
    c, _ = actor("PARTICULIER")
    plan = save(c, {"metier_code": "ART-01"})["plan"]
    materiel = plan["answers"]["materiel"]
    assert materiel[0] == {"libelle": "Machines piqueuses industrielles", "montant": None, "deja": False}
    assert [line["libelle"] for line in plan["answers"]["charges"]][0] == "Loyer"
    assert plan["answers"]["produits"][0]["unite"] == "Pièce"
    save(c, {"materiel": [{"libelle": "Ma machine", "montant": 100}]})
    plan = save(c, {"metier_code": "ALI-01"})["plan"]
    assert plan["answers"]["materiel"] == [{"libelle": "Ma machine", "montant": 100.0, "deja": False}]


def test_calculs_serveur_de_l_exemple(actor, couture, expected):
    c, _ = actor("PARTICULIER")
    plan = save(c, couture)["plan"]
    computed = plan["planComputed"]
    assert computed["besoin"]["total"] == 13400 and computed["besoin"]["montant_demande"] == 12000
    assert computed["seuil_unites"] == 250
    assert computed["phrase_seuil"].replace(" ", " ") == expected["phrase_seuil"]
    stored = BusinessPlan.objects.get(id=plan["id"])
    assert float(stored.requested_amount) == 12000 and stored.amount_band == "DANS_FOURCHETTE" and stored.jobs_created == 7


def test_suggestions_hors_fourchette(actor, couture):
    c, _ = actor("PARTICULIER")
    couture["materiel"] = [{"libelle": "Machine", "montant": 1000}]
    plan = save(c, complete(couture))["plan"]
    codes = {w["code"] for w in plan["warnings"]}
    assert "MONTANT_EN_DESSOUS" in codes
    msg = next(w["message"] for w in plan["warnings"] if w["code"] == "MONTANT_EN_DESSOUS")
    assert "élargir le projet" in msg and "s’associer" in msg
    assert any(m["field"] == "montant_demande" for m in plan["missing"]) and not plan["canFinalize"]
    couture["materiel"] = [{"libelle": "Machines", "montant": 60000}]
    plan = save(c, complete(couture))["plan"]
    msg = next(w["message"] for w in plan["warnings"] if w["code"] == "MONTANT_AU_DESSUS")
    assert "découper le projet en phases" in msg


def test_controles_bloquants_et_finalisation(actor, couture):
    c, _ = actor("PARTICULIER")
    save(c, couture)
    response = c.post(f"{BASE}/brouillon/finaliser", {"engagements": ENGAGED}, format="json")
    assert response.status_code == 400 and response.json()["error"]["code"] == "PLAN_INCOMPLETE"
    assert {m["field"] for m in response.json()["error"]["details"]["missing"]} == {"lieu_commune"}
    save(c, {"lieu_ville": "Ville de test"})
    response = c.post(f"{BASE}/brouillon/finaliser", {"engagements": {**ENGAGED, "nompropre": False}}, format="json")
    assert response.status_code == 400
    plan = ok(c.post(f"{BASE}/brouillon/finaliser", {"engagements": ENGAGED}, format="json"))
    assert plan["status"] == "FINALISE" and plan["contentHash"] and plan["progress"]["engagementsDone"]
    assert ok(c.get(f"{BASE}/brouillon"))["status"] == "NOT_STARTED"
    assert c.patch(f"{BASE}/brouillon", {"answers": {"motivation": "x"}}, format="json").status_code == 200  # nouveau brouillon
    assert BusinessPlan.objects.get(id=plan["id"]).status == PlanStatus.FINALISE


def test_un_fidele_ne_lit_pas_le_plan_d_un_autre(actor, couture):
    a, _ = actor("PARTICULIER")
    b, _ = actor("PARTICULIER")
    plan = save(a, couture)["plan"]
    assert b.get(f"{BASE}/{plan['id']}").status_code == 404
    assert b.get(f"{BASE}/{plan['id']}/pdf").status_code == 404
    assert b.post(f"{BASE}/{plan['id']}/nouvelle-version").status_code == 404
    assert ok(b.get(f"{BASE}/brouillon"))["status"] == "NOT_STARTED"
    assert ok(b.get(BASE)) == []
    assert b.get(f"/api/v1/admin/plans-affaires/{plan['id']}").status_code == 403
    assert ok(a.get(f"{BASE}/{plan['id']}"))["id"] == plan["id"]


def test_authentification_exigee(client, db):
    assert client.get(f"{BASE}/brouillon").status_code == 401


def test_mode_accompagne(actor, make_user, couture):
    c, user = actor("PARTICULIER")
    ambassador = make_user("PARTICULIER", email="ambassadeur@test.cd")
    body = {"accompanist_name": "Jean Ambassadeur", "quality": "AMBASSADEUR", "contact": "ambassadeur@test.cd", "is_relative": True}
    assert c.post(f"{BASE}/brouillon/accompagnement", body, format="json").status_code == 400  # gratuité non rappelée
    data = ok(c.post(f"{BASE}/brouillon/accompagnement", {**body, "free_help_acknowledged": True}, format="json"))
    session = data["plan"]["accompaniment"]
    assert session["accompanistName"] == "Jean Ambassadeur" and session["isRelative"]
    assert c.post(f"{BASE}/brouillon/accompagnement", {**body, "free_help_acknowledged": True}, format="json").status_code == 409
    save(c, complete(couture))
    # Les réponses restent celles du fidèle : enregistrées sous son compte, rattachées à la séance.
    revision = PlanRevision.objects.filter(plan_id=data["plan"]["id"]).latest("created_at")
    assert str(revision.author_id) == str(user.id) and revision.accompaniment_id is not None
    assert c.post(f"{BASE}/brouillon/finaliser", {"engagements": ENGAGED}, format="json").status_code == 409
    assert c.post(f"{BASE}/brouillon/accompagnement/fin", {"approved": False}, format="json").status_code == 400
    ok(c.post(f"{BASE}/brouillon/accompagnement/fin", {"approved": True}, format="json"))
    s = Accompaniment.objects.get()
    assert s.approved_at and s.answers_changed > 0 and s.accompanist_user_id == ambassador.id
    plan = ok(c.post(f"{BASE}/brouillon/finaliser", {"engagements": ENGAGED}, format="json"))
    # Le nom de l'accompagnateur figure dans le dossier, pas sur le plan.
    pdf = c.get(f"{BASE}/{plan['id']}/pdf")
    text = "".join(page.extract_text() for page in PdfReader(io.BytesIO(pdf.content)).pages)
    assert "Jean Ambassadeur" not in text
    admin, _ = actor("ADMIN")
    detail = ok(admin.get(f"/api/v1/admin/plans-affaires/{plan['id']}"))
    assert detail["accompaniments"][0]["accompanistName"] == "Jean Ambassadeur"
    assert detail["accompaniments"][0]["contact"] == "ambassadeur@test.cd"


def test_pdf_du_plan(actor, couture):
    c, _ = actor("PARTICULIER")
    plan = finalized(c, couture)
    response = c.get(f"{BASE}/{plan['id']}/pdf")
    assert response.status_code == 200 and response["Content-Type"] == "application/pdf"
    reader = PdfReader(io.BytesIO(response.content))
    text = " ".join(page.extract_text() for page in reader.pages).replace(" ", " ")
    assert len(reader.pages) >= 3
    for needle in (
        "PLAN D’AFFAIRES SIMPLIFIÉ : FOI ET PROSPÉRITÉ",
        "6. Mon besoin de financement",
        "13 400 USD",
        "12 000 USD",
        "5.2. Compte d’exploitation prévisionnel",
        "Ce plan ne vaut pas validation",
    ):
        assert needle in text.replace("\n", " "), needle
    # Brouillon : mention « BROUILLON »
    save(c, {"motivation": "Nourrir ma famille."})
    draft = ok(c.get(f"{BASE}/brouillon"))["plan"]
    draft_pdf = c.get(f"{BASE}/{draft['id']}/pdf")
    assert "BROUILLON" in PdfReader(io.BytesIO(draft_pdf.content)).pages[0].extract_text()


def test_apport_mis_en_valeur(actor, couture):
    c, _ = actor("PARTICULIER")
    couture["apport_detail"] = "argent"
    plan = save(c, couture)["plan"]
    section6 = next(s for s in plan["document"]["sections"] if s["number"] == 6)
    assert section6["highlightContribution"] and section6["lines"][0][0] == "Mon apport"


def test_etude_gcl_et_a_retravailler(actor, couture):
    c, owner = actor("PARTICULIER")
    admin, _ = actor("ADMIN")
    plan = finalized(c, couture)
    listing = ok(admin.get("/api/v1/admin/plans-affaires"))
    assert [p["id"] for p in listing] == [plan["id"]]
    detail = ok(admin.get(f"/api/v1/admin/plans-affaires/{plan['id']}"))
    assert detail["rawAnswers"]["phrase_projet"] == couture["phrase_projet"] and detail["revisions"]
    assert detail["study"]["ficheProjet"]["montantDemande"] == 12000
    assert admin.get(f"/api/v1/admin/plans-affaires/{plan['id']}/pdf").status_code == 200
    assert AuditLog.objects.filter(action="dcl_assistant.plan_read").exists()
    response = admin.post(
        f"/api/v1/admin/plans-affaires/{plan['id']}/a-retravailler", {"remarks": {"4": "Précisez le coût du tissu."}}, format="json"
    )
    assert ok(response)["status"] == "A_RETRAVAILLER"
    draft = ok(c.get(f"{BASE}/brouillon"))["plan"]
    assert draft["version"] == 2 and draft["previousPlanId"] == plan["id"]
    assert draft["reviews"][0]["remarks"] == {"4": "Précisez le coût du tissu."}
    assert draft["answers"]["phrase_projet"] == couture["phrase_projet"]
    new = ok(c.post(f"{BASE}/brouillon/finaliser", {"engagements": ENGAGED}, format="json"))
    assert new["id"] != plan["id"]
    assert admin.post(f"/api/v1/admin/plans-affaires/{plan['id']}/a-retravailler", {"remarks": {"4": "x"}}, format="json").status_code == 409


def test_nouvelle_version_par_le_fidele(actor, couture):
    c, _ = actor("PARTICULIER")
    plan = finalized(c, couture)
    draft = ok(c.post(f"{BASE}/{plan['id']}/nouvelle-version"))["plan"]
    assert draft["version"] == 2
    assert c.post(f"{BASE}/{plan['id']}/nouvelle-version").status_code == 409
    ok(c.post(f"{BASE}/brouillon/finaliser", {"engagements": ENGAGED}, format="json"))
    assert BusinessPlan.objects.get(id=plan["id"]).status == PlanStatus.REMPLACE


def test_controle_anti_copie(actor, couture):
    a, _ = actor("PARTICULIER")
    b, _ = actor("PARTICULIER")
    first = finalized(a, couture)
    second = finalized(b, couture)
    assert BusinessPlan.objects.get(id=second["id"]).similar_plans[0]["plan_id"] == first["id"]
    assert BusinessPlan.objects.get(id=first["id"]).similar_plans[0]["plan_id"] == second["id"]


def test_parametres_admin(actor, couture):
    admin, _ = actor("ADMIN")
    c, _ = actor("PARTICULIER")
    assert c.get("/api/v1/admin/plans-affaires/parametres").status_code == 403
    ok(admin.put("/api/v1/admin/plans-affaires/parametres", {"parameter": "montant_min_usd", "value": 15000}, format="json"))
    plan = save(c, complete(couture))["plan"]
    assert plan["planComputed"]["fourchette"]["statut"] == "EN_DESSOUS"
    assert (
        admin.put("/api/v1/admin/plans-affaires/parametres", {"parameter": "montant_min_usd", "value": 30000}, format="json").status_code == 400
    )
    ok(admin.put("/api/v1/admin/plans-affaires/parametres", {"parameter": "montant_min_usd", "reset": True}, format="json"))
    ok(admin.put("/api/v1/admin/plans-affaires/parametres", {"parameter": "taux_cdf_usd", "value": 2800}, format="json"))
    couture.update(devise="CDF")
    plan = save(c, couture)["plan"]
    assert plan["planComputed"]["fourchette"]["statut"] == "EN_DESSOUS"  # 12 000 CDF ≈ 4,29 USD
    assert AuditLog.objects.filter(action="dcl_assistant.parameter_update").count() == 3


def test_metiers_modifiables_par_l_administration(actor):
    admin, _ = actor("ADMIN")
    item = ok(admin.put("/api/v1/admin/plans-affaires/metiers/ART-01", {"vigilance": "Nouvelle vigilance"}, format="json"))
    assert item["vigilance"] == "Nouvelle vigilance"
    created = ok(
        admin.post("/api/v1/admin/plans-affaires/metiers", {"code": "ART-06", "family": "ART", "label": "Cordonnerie"}, format="json"), 201
    )
    assert created["offeredTo"] == ["DIMANCHE", "VENDREDI", "SABBAT"]
    assert admin.put("/api/v1/admin/plans-affaires/metiers/ART-01", {"equipment": ["x" * 201]}, format="json").status_code == 400
    assert MetierFamily.objects.count() == 7 and Metier.objects.count() == 28


def test_aide_a_la_redaction_desactivee_par_defaut(actor):
    c, _ = actor("PARTICULIER")
    save(c, {"motivation": "je veux nouri ma famille"})
    response = c.post(f"{BASE}/brouillon/reformulations", {"field": "motivation"}, format="json")
    assert response.status_code == 409 and response.json()["error"]["message"] == rewording.DISABLED_MESSAGE


class FakeBackend(rewording.RewordingBackend):
    name = "test"

    def reformulate(self, text, *, field, language):
        return "Je veux nourrir ma famille." if "nouri" in text else f"{text} 25 clients."


@override_settings(DCL_ASSISTANT_REWORDING_ENABLED=True, DCL_ASSISTANT_REWORDING_BACKEND="dcl_assistant.tests.test_api.FakeBackend")
def test_aide_a_la_redaction_approuvee_par_le_fidele(actor):
    c, _ = actor("PARTICULIER")
    save(c, {"motivation": "je veux nouri ma famille", "apprentissages": "Apprentissage chez un patron"})
    plan = ok(c.post(f"{BASE}/brouillon/reformulations", {"field": "motivation"}, format="json"))["plan"]
    proposal = plan["rewordings"][0]
    assert proposal["status"] == "PROPOSEE" and proposal["proposal"] == "Je veux nourrir ma famille."
    # Rien n'entre dans le plan avant l'approbation.
    assert plan["document"]["sections"][0]["lines"][-1][1] == "je veux nouri ma famille"
    plan = ok(c.post(f"{BASE}/brouillon/reformulations/{proposal['id']}/decision", {"accepted": True}, format="json"))["plan"]
    assert plan["document"]["sections"][0]["lines"][-1][1] == "Je veux nourrir ma famille."
    assert plan["answers"]["motivation"] == "je veux nouri ma famille"  # réponse brute conservée
    # Une réponse modifiée annule la reformulation.
    plan = save(c, {"motivation": "Autre motivation"})["plan"]
    assert plan["document"]["sections"][0]["lines"][-1][1] == "Autre motivation"
    # Garde-fou : un chiffre inventé est écarté.
    response = c.post(f"{BASE}/brouillon/reformulations", {"field": "apprentissages"}, format="json")
    assert response.status_code == 409 and "chiffre" in response.json()["error"]["message"]


def test_pieces_jointes(actor):
    c, user = actor("PARTICULIER")
    save(c, {"promesses": True})
    other = User.objects.create(email="autre@test.cd", password_hash="x", full_name="Autre")
    mine = Document.objects.create(
        owner=user,
        original_name="bon.pdf",
        mime_type="application/pdf",
        size_bytes=10,
        storage_key="k",
        checksum_sha256="0" * 64,
        encryption_iv_base64="x",
        scan_status="CLEAN",
    )
    foreign = Document.objects.create(
        owner=other,
        original_name="x.pdf",
        mime_type="application/pdf",
        size_bytes=10,
        storage_key="k2",
        checksum_sha256="0" * 64,
        encryption_iv_base64="x",
        scan_status="CLEAN",
    )
    assert c.post(f"{BASE}/brouillon/pieces", {"document_id": str(foreign.id), "slot": "COMMANDE"}, format="json").status_code == 400
    plan = ok(c.post(f"{BASE}/brouillon/pieces", {"document_id": str(mine.id), "slot": "COMMANDE"}, format="json"))["plan"]
    assert plan["attachments"][0]["name"] == "bon.pdf"
    assert "PIECE_COMMANDE" in {w["code"] for w in plan["warnings"]}
    plan = ok(c.delete(f"{BASE}/brouillon/pieces/{plan['attachments'][0]['id']}"))["plan"]
    assert plan["attachments"] == []


def test_integration_depot_du_projet(actor, couture):
    c, owner = actor("PARTICULIER")
    stranger, other = actor("PARTICULIER")
    draft = save(c, couture)["plan"]
    with pytest.raises(Exception, match="finalisé"):
        integration.plan_for_submission(draft["id"], owner.id)
    save(c, complete(couture))
    plan = ok(c.post(f"{BASE}/brouillon/finaliser", {"engagements": ENGAGED}, format="json"))
    with pytest.raises(Exception, match="introuvable"):
        integration.plan_for_submission(plan["id"], other.id)
    summary = integration.link_to_project(plan["id"], owner.id, "DCL-PRJ-0001")
    assert summary["requested_amount"] == 12000 and summary["jobs_created"] == 7 and summary["linked_project_ref"] == "DCL-PRJ-0001"
    assert summary["pdf_path"] == f"/plans-affaires/{plan['id']}/pdf"
    with pytest.raises(Exception, match="autre projet"):
        integration.link_to_project(plan["id"], owner.id, "DCL-PRJ-0002")
    payload = integration.study_payload(plan["id"])
    assert payload["modele_financier"]["besoin"]["total"] == 13400 and payload["recevabilite"]["complet"]
    assert [p["id"] for p in ok(c.get(f"{BASE}?statut=FINALISE"))] == [plan["id"]]


def test_routes_masquees_avec_le_module(actor):
    """`DCL_ENABLED=false` masque aussi l'assistant (404), comme les routes /dcl/*."""
    c, _ = actor("ADMIN")
    admin = "/api/v1/admin/plans-affaires"
    for path in (f"{BASE}", f"{BASE}/questionnaire", f"{BASE}/brouillon", admin, f"{admin}/parametres"):
        assert c.get(path).status_code != 404, path
        with override_settings(DCL_ENABLED=False):
            r = c.get(path)
            assert r.status_code == 404, path
            assert r.json()["error"]["message"] == "Module indisponible."
    with override_settings(DCL_ENABLED=False):
        assert c.patch(f"{BASE}/brouillon", {"answers": {}}, format="json").status_code == 404


def test_historique_des_modifications_en_ajout_seul(actor):
    """`dcl_assistant_revisions` : UPDATE et DELETE refusés par la base (migration 0003) ; le plan et son auteur sont protégés."""
    from django.db import DatabaseError, connection, transaction
    from django.db.models import ProtectedError

    c, user = actor("PARTICULIER")
    plan_id = save(c, {"metier_actuel": "Couturière"}, step=1, question="metier_actuel")["plan"]["id"]
    assert PlanRevision.objects.filter(plan_id=plan_id).count() == 1
    for sql in ("UPDATE dcl_assistant_revisions SET kind = 'x'", "DELETE FROM dcl_assistant_revisions"):
        with pytest.raises(DatabaseError, match="ajout seul"), transaction.atomic(), connection.cursor() as cursor:
            cursor.execute(sql)
    with pytest.raises(ProtectedError), transaction.atomic():
        BusinessPlan.objects.get(id=plan_id).delete()
    with pytest.raises(ProtectedError), transaction.atomic():
        user.delete()
    assert PlanRevision.objects.filter(plan_id=plan_id).count() == 1


def test_section_2_phrases_bien_jointes(actor, couture):
    """Section 2 : « …pour les entreprises. Activité existante. », jamais « entreprises. ; activité existante »."""
    from dcl_assistant.plan import build, sentences

    assert sentences("Ouvrir un atelier.", "activité existante") == "Ouvrir un atelier. Activité existante."
    assert sentences("ouvrir un atelier ;", "activité nouvelle") == "Ouvrir un atelier. Activité nouvelle."
    assert sentences("Vraiment ?", None) == "Vraiment ?"
    document = build(
        {"phrase_projet": "Vendre du pain.", "activite_existante": False}, {}, owner_name="X", community=None, date_iso="2026-11-01"
    )
    assert next(s for s in document["sections"] if s["number"] == 2)["lines"] == [(None, "Vendre du pain. Activité nouvelle.")]

    c, _ = actor("PARTICULIER")
    couture.update({"activite_existante": True, "activite_depuis": "2019", "ventes_actuelles_mois": 300})
    plan = finalized(c, couture)
    line = next(s for s in plan["document"]["sections"] if s["number"] == 2)["lines"][0]
    assert line[-1] == couture["phrase_projet"] + " Activité existante."
    pdf = c.get(f"{BASE}/{plan['id']}/pdf")
    pdf_text = " ".join(p.extract_text() for p in PdfReader(io.BytesIO(pdf.content)).pages).replace("\n", " ").replace("\u202f", " ")
    assert "entreprises. Activité existante." in pdf_text and "; activité existante" not in pdf_text


def test_meme_reference_a_l_ecran_et_sur_le_pdf(actor, couture):
    """La référence affichée par l'application (`reference`) est celle de l'en-tête du PDF (« Plan XXXXXXXX »)."""
    from dcl_assistant.plan import reference

    c, _ = actor("PARTICULIER")
    plan = finalized(c, couture)
    assert plan["reference"] == reference(plan["id"]) == plan["id"].replace("-", "")[:8].upper()
    assert ok(c.get(f"{BASE}/{plan['id']}"))["reference"] == plan["reference"]
    first_page = PdfReader(io.BytesIO(c.get(f"{BASE}/{plan['id']}/pdf").content)).pages[0].extract_text()
    assert f"Plan {plan['reference']} · version" in first_page.replace(" ", " ")
    assert f"Empreinte {plan['contentHash'][:16]}" in first_page


def test_review_requires_two_factor_for_the_gcl_team(actor):
    """Audit du 9 novembre 2026 : la revue des plans exige la double authentification, comme le back-office du module."""
    officer, user = actor("DCL_OFFICER")
    response = officer.get("/api/v1/admin/plans-affaires")
    assert response.status_code == 403 and response.json()["error"]["code"] == "MFA_REQUIRED"
    User.objects.filter(id=user.id).update(mfa_enabled=True)
    assert officer.get("/api/v1/admin/plans-affaires").status_code == 200
