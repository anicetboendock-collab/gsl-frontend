"""Import du catalogue (plan d'integration §8) : 464 sujets publies, idempotence, versions, controles."""

import pytest

from core.models import AuditLog
from notifications.models import Notification
from sujets.models import CahierVersion, Evenement, FiliereGuichet, RegleInstitutionnelle, Sujet, SujetHistorique
from sujets.services import CatalogueInvalide, load_catalogue

pytestmark = pytest.mark.django_db
QUIET = {"log": lambda *_: None}


def counts() -> dict:
    return {
        "sujets": Sujet.objects.count(),
        "versions": CahierVersion.objects.count(),
        "historique": SujetHistorique.objects.count(),
        "rattachements": FiliereGuichet.objects.count(),
        "regles": RegleInstitutionnelle.objects.count(),
        "audit": AuditLog.objects.count(),
    }


def test_import_464_published_immediately_without_notification(catalogue):
    assert catalogue["created"] == 464 and catalogue["total"] == 464
    assert Sujet.objects.filter(publie=True, statut="A_VALIDER", phase="PUBLIE").count() == 464
    assert CahierVersion.objects.filter(numero="1.0", rang=1, source="IMPORT").count() == 464
    assert SujetHistorique.objects.filter(evenement=Evenement.IMPORT, vers_phase="PUBLIE").count() == 464
    # Decision Q11 : aucune notification individuelle par sujet.
    assert not Notification.objects.exists()
    assert AuditLog.objects.filter(action="sujet.import").count() == 1
    # Chaque sujet a un guichet de suivi, au moins un domaine, des niveaux admis et sa page dans le recueil.
    assert not Sujet.objects.filter(guichet__isnull=True).exists()
    assert catalogue["sans_domaine"] == 0
    assert not Sujet.objects.filter(niveaux_admis=[]).exists()
    assert not Sujet.objects.filter(recueil_page__isnull=True).exists()
    assert Sujet.objects.filter(recueil="R189").count() == 189 and Sujet.objects.filter(recueil="R275").count() == 275
    assert Sujet.objects.filter(lot5_detaille=True).count() == 20
    assert Sujet.objects.filter(licence_conditionnelle=True).count() == 38
    assert Sujet.objects.filter(niveaux_chef_equipe=["DOCTORANT", "POSTDOC"]).count() == 46
    assert sum(Sujet.objects.values_list("apport_usd", flat=True)) == 12_930_000
    mine = Sujet.objects.get(code="MPE-MIN-01")
    assert mine.filiere == "MINES" and mine.guichet.code == "GCL-MVCS" and mine.province == ""
    assert mine.niveaux_admis == ["M2", "ING5", "DOCTORANT", "CHERCHEUR"] and "INGENIERIE_MINES" in mine.domaines
    assert mine.version_courante.titre.startswith("Unité pilote de lixiviation") and len(mine.version_courante.empreinte) == 64


def test_import_is_idempotent(catalogue):
    before = counts()
    report = load_catalogue(**QUIET)
    assert (report["created"], report["updated"], report["new_versions"], report["unchanged"]) == (0, 0, 0, 464)
    assert counts() == before


def test_reimport_of_changed_content_creates_a_new_version_and_keeps_the_old_one(catalogue, catalogue_copy):
    sujet = Sujet.objects.get(code="MPE-BOI-02")
    sujet.statut, sujet.phase = "VALIDATION_RECUE", "EN_VALIDATION"
    sujet.save(update_fields=["statut", "phase"])
    original = sujet.version_courante
    payload, write = catalogue_copy()
    item = next(x for x in payload["sujets"] if x["code"] == "MPE-BOI-02")
    item["specifications"] = item["specifications"] + " Précision ajoutée."
    report = load_catalogue(write(payload), **QUIET)
    assert (report["new_versions"], report["updated"], report["created"]) == (1, 1, 0)
    sujet.refresh_from_db()
    assert sujet.version_courante.numero == "1.1" and sujet.version_courante.specifications.endswith("Précision ajoutée.")
    original.refresh_from_db()
    assert original.numero == "1.0" and not original.specifications.endswith("Précision ajoutée.")
    # Le statut n'est jamais reecrit par un re-import.
    assert sujet.statut == "VALIDATION_RECUE"
    last = SujetHistorique.objects.filter(sujet=sujet).order_by("-cree_le").first()
    assert last.evenement == Evenement.NOUVELLE_VERSION and last.version_id == sujet.version_courante_id
    # Second passage sur le meme fichier : plus rien a ecrire.
    assert load_catalogue(write(payload), **QUIET)["new_versions"] == 0


def test_code_absent_from_the_file_is_kept_and_reported(catalogue, catalogue_copy):
    payload, write = catalogue_copy()
    payload["sujets"] = [x for x in payload["sujets"] if x["code"] != "MPE-TEX-02"]
    payload["nb_sujets"] = len(payload["sujets"])
    report = load_catalogue(write(payload), **QUIET)
    assert report["absents_du_fichier"] == ["MPE-TEX-02"] and Sujet.objects.filter(code="MPE-TEX-02").exists()


@pytest.mark.parametrize(
    "mutation",
    [
        lambda p: p["sujets"][0].update(apport_incubateur_usd=25000),
        lambda p: p["sujets"][1].update(code=p["sujets"][0]["code"]),
        lambda p: p["sujets"][2].update(guichet="INCONNU"),
        lambda p: p["sujets"][3].update(guichet_nom="Autre nom"),
        lambda p: p.update(nb_sujets=465),
    ],
)
def test_invalid_catalogue_stops_without_any_write(guichets, catalogue_copy, mutation):
    payload, write = catalogue_copy()
    mutation(payload)
    with pytest.raises(CatalogueInvalide):
        load_catalogue(write(payload), **QUIET)
    assert counts() == {"sujets": 0, "versions": 0, "historique": 0, "rattachements": 0, "regles": 0, "audit": 0}


def test_dry_run_writes_nothing(guichets):
    report = load_catalogue(dry_run=True, **QUIET)
    assert report["created"] == 464 and report["dry_run"]
    assert counts() == {"sujets": 0, "versions": 0, "historique": 0, "rattachements": 0, "regles": 0, "audit": 0}


def test_management_command(guichets):
    import io

    from django.core.management import call_command

    out = io.StringIO()
    call_command("load_sujets", "--verbose-report", stdout=out)
    assert "464 cree(s)" in out.getvalue() and "Par guichet" in out.getvalue()
    out = io.StringIO()
    call_command("load_sujets", stdout=out)
    assert "0 cree(s), 0 mis a jour, 464 inchange(s), 0 nouvelle(s) version(s)" in out.getvalue()
