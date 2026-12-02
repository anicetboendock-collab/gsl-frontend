"""
Recette de la specification GCL-CLS-2026-01-DEV (section 12) par l'API : enregistrement du modele, delivrance (T2, T3),
depots (T5 a T11), verification publique (T12), nouvelle version d'outil (T13, delai), export neutralise (T14),
controle de propriete (anti-BOLA), retrait, revocation, drapeau du module.
"""

import datetime
import io

import pytest
from django.utils import timezone
from openpyxl import load_workbook

from classeurs import gcl_emp, services
from classeurs.models import Depot, Exemplaire, Recalcul, StatutRecalcul, TypeExemplaire, VersionExemplaire, VersionModele
from classeurs.tests.conftest import DONNEES_PILOTE, STRUCTURE_PILOTE, modifier, upload
from core.models import AuditLog
from core.permissions import AuthContext

pytestmark = pytest.mark.django_db

DEPOTS = "/api/v1/classeurs/depots"


def delivrer(client) -> dict:
    response = client.post("/api/v1/classeurs/outils/DTI-2026-01/exemplaires")
    assert response.status_code == 201, response.content
    return response.json()["data"]


def telecharger(client, identifiant: str, version: int | None = None) -> bytes:
    url = f"/api/v1/classeurs/exemplaires/{identifiant}/fichier" + (f"?version={version}" if version is not None else "")
    response = client.get(url)
    assert response.status_code == 200, response.content
    return response.content


def test_enregistrement_du_modele_calcule_l_empreinte_de_reference(modele_enregistre):
    _, version = modele_enregistre
    assert version["empreinteStructure"] == STRUCTURE_PILOTE
    assert version["empreinteDonnees"] == DONNEES_PILOTE
    assert version["identifiantModele"] == "GCL-CLS-DTI-2026-01-MODELE"
    assert version["statut"] == "EN_VIGUEUR"
    assert AuditLog.objects.filter(action="classeur.modele.enregistrement").exists()


def test_aucun_exemplaire_sans_modele_enregistre(api):
    c, _ = api("RESEARCHER")
    response = c.post("/api/v1/classeurs/outils/DTI-2026-01/exemplaires")
    assert response.status_code == 409


def test_t2_deux_comptes_deux_exemplaires(modele_enregistre, api):
    c1, u1 = api("RESEARCHER", "Aline Kabeya Mbuyi")
    c2, _ = api("PROFESSOR", "Jean-Pierre Mukendi")
    e1, e2 = delivrer(c1), delivrer(c2)
    assert e1["identifiant"] == "GCL-CLS-DTI-2026-01-000001"
    assert e2["identifiant"] == "GCL-CLS-DTI-2026-01-000002"
    assert Exemplaire.objects.count() == 2
    assert e1["urlVerification"] == "https://generationcontenulocal.cd/verifier/classeur/GCL-CLS-DTI-2026-01-000001"

    f1, f2 = telecharger(c1, e1["identifiant"]), telecharger(c2, e2["identifiant"])
    r1, r2 = gcl_emp.analyser(f1), gcl_emp.analyser(f2)
    # Etape 5 : structure du modele enregistre, donnees du modele a la delivrance.
    assert (r1["empreinte_structure"], r1["empreinte_donnees"]) == (STRUCTURE_PILOTE, DONNEES_PILOTE)
    assert r1["identite"]["id_exemplaire"] == e1["identifiant"] and r2["identite"]["id_exemplaire"] == e2["identifiant"]
    assert r1["identite"]["titulaire"] == str(u1.id)
    assert r1["identite"]["type"] == "TRAVAIL"
    assert r1["etats"]["_identite"] == "veryHidden"

    wb = load_workbook(io.BytesIO(f1))
    controle = wb["Contrôle"]
    assert controle["B4"].value == e1["identifiant"]
    assert controle["B9"].value == "Aline Kabeya Mbuyi"  # nom en clair dans le fichier, identifiant interne dans _identite
    assert controle["B12"].value == e1["urlVerification"]
    # T4 (partiel) : feuilles et structure protegees par un mot de passe propre a l'exemplaire (SHA-512).
    assert all(ws.protection.sheet for ws in wb.worksheets)
    assert wb.security.lockStructure
    assert wb["Gamme"].protection.algorithmName == "SHA-512"
    assert wb["Gamme"].protection.hashValue != load_workbook(io.BytesIO(f2))["Gamme"].protection.hashValue
    # QR code et code-barres propres a chaque exemplaire.
    images1 = [img._data() for img in controle._images]
    images2 = [img._data() for img in load_workbook(io.BytesIO(f2))["Contrôle"]._images]
    assert len(images1) == 2 and images1[0] != images2[0] and images1[1] != images2[1]

    exemplaire = Exemplaire.objects.get(identifiant=e1["identifiant"])
    assert exemplaire.mot_de_passe_chiffre and "mot_de_passe" not in str(e1).lower()
    assert VersionExemplaire.objects.filter(exemplaire=exemplaire, numero=0).exists()
    assert AuditLog.objects.filter(action="classeur.delivrance").count() == 2


def test_t3_qr_code_vers_la_page_de_verification(modele_enregistre, api):
    c, _ = api("RESEARCHER")
    e = delivrer(c)
    assert e["urlVerification"].endswith(f"/verifier/classeur/{e['identifiant']}")


def test_numero_jamais_reutilise_apres_revocation(modele_enregistre, api):
    admin, _ = modele_enregistre
    c, _ = api("RESEARCHER")
    e1 = delivrer(c)
    assert (
        admin.post(
            f"/api/v1/admin/classeurs/exemplaires/{e1['identifiant']}/revocation", {"motif": "Erreur de délivrance"}, format="json"
        ).status_code
        == 200
    )
    e2 = delivrer(c)
    assert e2["identifiant"] == "GCL-CLS-DTI-2026-01-000002"


def test_t5_prix_modifie_nouvelle_version(modele_enregistre, api):
    c, _ = api("RESEARCHER")
    e = delivrer(c)
    fichier = modifier(telecharger(c, e["identifiant"]), lambda wb: setattr(wb["Nomenclature"]["M11"], "value", 30))
    response = upload(c, DEPOTS, fichier, "mon_classeur.xlsx")
    assert response.status_code == 201, response.content
    depot = response.json()["data"]
    assert depot["issue"] == "NOUVELLE_VERSION" and depot["accepte"] and depot["nouvelleVersion"] == 1
    assert [(x["nature"], x["feuille"], x["cellule"], x["avant"], x["apres"]) for x in depot["ecarts"]] == [
        ("DONNEE", "Nomenclature", "M11", "38", "30")
    ]
    # Section 8 : aucun moteur installe, le recalcul est consigne sans resultat officiel.
    assert depot["recalcul"]["statut"] == StatutRecalcul.INDISPONIBLE
    detail = c.get(f"/api/v1/classeurs/exemplaires/{e['identifiant']}").json()["data"]
    assert detail["exemplaire"]["statut"] == "DEPOSE" and detail["exemplaire"]["derniereVersion"] == 1
    assert [v["numero"] for v in detail["versions"]] == [0, 1]

    # Meme fichier redepose : accepte sans nouvelle version.
    again = upload(c, DEPOTS, fichier, "mon_classeur.xlsx").json()["data"]
    assert again["issue"] == "SANS_MODIFICATION" and again["nouvelleVersion"] is None
    # Comparaison de deux versions quelconques.
    comparaison = c.get(f"/api/v1/classeurs/exemplaires/{e['identifiant']}/comparaison?de=0&a=1").json()["data"]
    assert len(comparaison["ecarts"]) == 1
    # Version deposee telechargeable ; rapport PDF.
    assert gcl_emp.analyser(telecharger(c, e["identifiant"], 1))["cellules"]["Nomenclature!M11"][1] == "30"
    pdf = c.get(f"/api/v1/classeurs/exemplaires/{e['identifiant']}/depots/{depot['id']}/rapport.pdf")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")


def test_t6_formule_modifiee_refusee(modele_enregistre, api):
    c, _ = api("RESEARCHER")
    e = delivrer(c)
    fichier = modifier(telecharger(c, e["identifiant"]), lambda wb: setattr(wb["Gamme"]["H8"], "value", "=G8"))
    depot = upload(c, DEPOTS, fichier).json()["data"]
    assert depot["issue"] == "REFUSE_STRUCTURE" and not depot["accepte"] and not depot["structureConforme"]
    assert [(x["nature"], x["cellule"]) for x in depot["ecarts"]] == [("STRUCTURE", "H8")]
    assert Exemplaire.objects.get(identifiant=e["identifiant"]).derniere_version == 0


def test_t7_feuille_identite_supprimee(modele_enregistre, api):
    c, _ = api("RESEARCHER")
    e = delivrer(c)
    fichier = modifier(telecharger(c, e["identifiant"]), lambda wb: wb.remove(wb["_identite"]))
    response = upload(c, DEPOTS, fichier)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "CLASSEUR_INCONNU"
    assert response.json()["error"]["message"] == "Exemplaire inconnu : téléchargez un exemplaire depuis votre compte."


def test_t8_exemplaire_d_un_autre_titulaire(modele_enregistre, api):
    c1, _ = api("RESEARCHER")
    c2, _ = api("RESEARCHER")
    e = delivrer(c1)
    fichier = telecharger(c1, e["identifiant"])
    assert upload(c2, DEPOTS, fichier).status_code == 403
    assert not Depot.objects.exists()
    # Anti-BOLA : la fiche, le fichier et la comparaison restent introuvables pour un autre compte.
    assert c2.get(f"/api/v1/classeurs/exemplaires/{e['identifiant']}").status_code == 404
    assert c2.get(f"/api/v1/classeurs/exemplaires/{e['identifiant']}/fichier").status_code == 404


def test_delegation_autorise_le_depot(modele_enregistre, api):
    from classeurs.models import Delegation

    c1, _ = api("RESEARCHER")
    c2, u2 = api("PROFESSOR")
    e = delivrer(c1)
    Delegation.objects.create(exemplaire=Exemplaire.objects.get(identifiant=e["identifiant"]), delegataire=u2)
    fichier = modifier(telecharger(c1, e["identifiant"]), lambda wb: setattr(wb["Nomenclature"]["M11"], "value", 31))
    assert upload(c2, DEPOTS, fichier).json()["data"]["issue"] == "NOUVELLE_VERSION"


def test_t9_fichier_xlsm_refuse(modele_enregistre, api):
    c, _ = api("RESEARCHER")
    e = delivrer(c)
    response = upload(c, DEPOTS, telecharger(c, e["identifiant"]), "classeur.xlsm")
    assert response.status_code == 400


def test_t10_resultat_falsifie_refuse(modele_enregistre, api):
    c, _ = api("RESEARCHER")
    e = delivrer(c)
    fichier = modifier(telecharger(c, e["identifiant"]), lambda wb: setattr(wb["Gamme"]["H8"], "value", 6.4))
    depot = upload(c, DEPOTS, fichier).json()["data"]
    assert depot["issue"] == "REFUSE_STRUCTURE"
    assert depot["ecarts"][0]["nature"] == "STRUCTURE" and depot["ecarts"][0]["apres"] == "6.4"


def test_cellule_verrouillee_deverrouillee_puis_remplie(modele_enregistre, api):
    """Une cellule vide verrouillee dans le modele, deverrouillee par un outil externe puis remplie : modification de structure."""
    from openpyxl.styles import Protection

    c, _ = api("RESEARCHER")
    e = delivrer(c)

    def operation(wb):
        cellule = wb["Synthèse"]["Z90"]
        cellule.protection = Protection(locked=False)
        cellule.value = 123

    depot = upload(c, DEPOTS, modifier(telecharger(c, e["identifiant"]), operation)).json()["data"]
    assert depot["issue"] == "REFUSE_STRUCTURE"
    assert [(x["nature"], x["cellule"]) for x in depot["ecarts"]] == [("STRUCTURE", "Z90")]


def test_t11_resultat_officiel_modifie_non_conforme(modele_enregistre, api, make_user):
    user = make_user("RESEARCHER", full_name="Titulaire Résultat")
    auth = AuthContext(user_id=str(user.id), roles=["RESEARCHER"])
    exemplaire = services.delivrer(auth, "DTI-2026-01", titulaire_nom=user.full_name, type_exemplaire=TypeExemplaire.RESULTAT)
    from rest_framework.test import APIClient

    c = APIClient()
    c.force_authenticate(user=auth)
    original = telecharger(c, exemplaire.identifiant)
    assert upload(c, DEPOTS, original).json()["data"]["issue"] == "CONFORME"
    depot = upload(c, DEPOTS, modifier(original, lambda wb: setattr(wb["Paramètres"]["B4"], "value", 2900))).json()["data"]
    assert depot["issue"] == "NON_CONFORME"
    exemplaire.refresh_from_db()
    assert exemplaire.statut == "NON_CONFORME"
    public = c.get(f"/api/v1/classeurs/verification/{exemplaire.identifiant}").json()["data"]
    assert public["statutLibelle"] == "Non conforme"


def test_t12_verification_publique(modele_enregistre, api, client):
    admin, _ = modele_enregistre
    c, _ = api("RESEARCHER", "Aline Kabeya Mbuyi")
    e = delivrer(c)
    assert client.get("/api/v1/classeurs/verification/GCL-CLS-DTI-2026-01-999999").status_code == 404
    data = client.get(f"/api/v1/classeurs/verification/{e['identifiant']}").json()["data"]
    assert data["authentique"] and data["titulaireInitiales"] == "A. K. M."
    assert data["statutLibelle"] == "Délivré" and data["version"] == "1.0" and data["type"] == "TRAVAIL"
    assert "Aline" not in str(data) and "empreinte" not in str(data).lower()
    admin.post(f"/api/v1/admin/classeurs/exemplaires/{e['identifiant']}/revocation", {"motif": "Soupçon de fraude"}, format="json")
    data = client.get(f"/api/v1/classeurs/verification/{e['identifiant']}").json()["data"]
    assert data["statutLibelle"] == f"Exemplaire révoqué le {timezone.localtime().strftime('%d/%m/%Y')}"
    # Le modele lui-meme est reconnu.
    assert client.get("/api/v1/classeurs/verification/GCL-CLS-DTI-2026-01-MODELE").json()["data"]["type"] == "MODELE"
    # Un exemplaire revoque est refuse au depot.
    response = upload(c, DEPOTS, telecharger(c, e["identifiant"]))
    assert response.status_code == 409 and response.json()["error"]["code"] == "CLASSEUR_REVOQUE"


def test_verification_limitee_par_ip(modele_enregistre, client, settings):
    settings.CLASSEURS_VERIFICATIONS_PAR_MINUTE = 3
    codes = [client.get("/api/v1/classeurs/verification/GCL-CLS-DTI-2026-01-MODELE").status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]


def test_t13_nouvelle_version_ancienne_acceptee_pendant_le_delai(modele_enregistre, api, pilote):
    admin, _ = modele_enregistre
    c, _ = api("RESEARCHER")
    ancien = delivrer(c)
    fichier = modifier(telecharger(c, ancien["identifiant"]), lambda wb: setattr(wb["Nomenclature"]["M11"], "value", 30))
    response = upload(admin, "/api/v1/admin/classeurs/versions", pilote, "Classeur_DTI_v2.xlsx", outil="DTI-2026-01", version="2.0")
    assert response.status_code == 201
    v1 = VersionModele.objects.get(version="1.0")
    assert v1.statut == "REMPLACEE"
    assert delivrer(c)["version"] == "2.0"
    assert upload(c, DEPOTS, fichier).json()["data"]["issue"] == "NOUVELLE_VERSION"  # dans le delai de 90 jours
    VersionModele.objects.filter(pk=v1.pk).update(remplacee_le=timezone.now() - datetime.timedelta(days=91))
    response = upload(c, DEPOTS, fichier)
    assert response.status_code == 409 and response.json()["error"]["code"] == "CLASSEUR_VERSION_REMPLACEE"


def test_retrait_d_une_version(modele_enregistre, api):
    admin, version = modele_enregistre
    c, _ = api("RESEARCHER")
    e = delivrer(c)
    response = admin.post(f"/api/v1/admin/classeurs/versions/{version['id']}/retrait", {"motif": "Erreur de barème"}, format="json")
    assert response.status_code == 200 and response.json()["data"]["statut"] == "RETIREE"
    assert c.post("/api/v1/classeurs/outils/DTI-2026-01/exemplaires").status_code == 409
    response = upload(c, DEPOTS, telecharger(c, e["identifiant"]))
    assert response.status_code == 409 and response.json()["error"]["code"] == "CLASSEUR_VERSION_RETIREE"


def test_t14_export_csv_neutralise(modele_enregistre, api):
    c, _ = api("RESEARCHER")
    e = delivrer(c)
    fichier = modifier(telecharger(c, e["identifiant"]), lambda wb: setattr(wb["Identification"]["B5"], "value", "+33 cmd"))
    depot = upload(c, DEPOTS, fichier).json()["data"]
    csv = c.get(f"/api/v1/classeurs/exemplaires/{e['identifiant']}/depots/{depot['id']}/rapport.csv").content.decode("utf-8")
    assert ";'+33 cmd" in csv
    assert services.neutraliser("=HYPERLINK(1)") == "'=HYPERLINK(1)" and services.neutraliser("@x") == "'@x"


def test_suivi_lit_l_historique_mais_ne_depose_pas(modele_enregistre, api):
    c, _ = api("RESEARCHER")
    e = delivrer(c)
    suivi, _ = api("FOLLOWUP_OFFICER")
    assert suivi.get(f"/api/v1/classeurs/exemplaires/{e['identifiant']}").status_code == 200
    comparaison = upload(suivi, f"/api/v1/classeurs/exemplaires/{e['identifiant']}/comparaison", telecharger(c, e["identifiant"]))
    assert comparaison.status_code == 200 and comparaison.json()["data"]["memeExemplaire"]
    assert upload(suivi, DEPOTS, telecharger(c, e["identifiant"])).status_code == 403
    assert suivi.get("/api/v1/admin/classeurs/exemplaires").json()["data"]["total"] == 1


def test_antivirus_infecte_refuse(modele_enregistre, api, monkeypatch):
    c, _ = api("RESEARCHER")
    e = delivrer(c)
    monkeypatch.setattr(services, "scan_bytes", lambda data: ("INFECTED", "Eicar-Test-Signature"))
    response = upload(c, DEPOTS, telecharger(c, e["identifiant"]))
    assert response.status_code == 400 and response.json()["error"]["code"] == "CLASSEUR_INFECTE"


def test_historique_en_ajout_seul(modele_enregistre, api):
    from django.db import DatabaseError, transaction

    c, _ = api("RESEARCHER")
    e = delivrer(c)
    version = VersionExemplaire.objects.get(exemplaire__identifiant=e["identifiant"], numero=0)
    with pytest.raises(DatabaseError), transaction.atomic():
        VersionExemplaire.objects.filter(pk=version.pk).update(empreinte_donnees="0" * 64)
    with pytest.raises(DatabaseError), transaction.atomic():
        VersionExemplaire.objects.filter(pk=version.pk).delete()


def test_module_ferme(api, settings):
    settings.CLASSEURS_ENABLED = False
    c, _ = api("RESEARCHER")
    response = c.get("/api/v1/classeurs/outils")
    assert response.status_code == 404 and response.json()["error"]["code"] == "CLASSEURS_DISABLED"


def test_profil_non_admis_par_l_outil(modele_enregistre, api):
    c, _ = api("SME")
    assert c.post("/api/v1/classeurs/outils/DTI-2026-01/exemplaires").status_code == 403


def test_recalcul_par_reinjection(modele_enregistre, api, pilote):
    """Section 8 avec un moteur de substitution : seules les cellules deverrouillees du modele sont reinjectees."""
    from classeurs import recalcul

    c, _ = api("RESEARCHER")
    e = delivrer(c)
    fichier = modifier(telecharger(c, e["identifiant"]), lambda wb: setattr(wb["Nomenclature"]["M11"], "value", 30))
    depot = upload(c, DEPOTS, fichier).json()["data"]
    version = VersionExemplaire.objects.get(exemplaire__identifiant=e["identifiant"], numero=depot["nouvelleVersion"])
    modele = VersionModele.objects.get(version="1.0")
    reinjecte = recalcul.reinjecter(pilote, version.saisies, modele.deverrouillees)
    analyse = gcl_emp.analyser(reinjecte)
    assert analyse["empreinte_structure"] == STRUCTURE_PILOTE
    assert analyse["cellules"]["Nomenclature!M11"][1] == "30"

    class Fige:
        nom = "test"

        def disponible(self):
            return True

        def recalculer(self, classeur):
            return pilote  # valeurs en cache du pilote : Gamme!H8 = 6.4

    sortie = recalcul.recalculer(pilote, version.saisies, modele.deverrouillees, {**version.valeurs_affichees, "Gamme!H8": "7"}, Fige())
    assert sortie["resultats"]["Gamme!H8"] == "6.4"
    assert any(x["cellule"] == "H8" and x["message"] == "Résultat affiché différent du résultat recalculé" for x in sortie["ecarts"])
    assert Recalcul.objects.filter(version=version, statut=StatutRecalcul.INDISPONIBLE).exists()
