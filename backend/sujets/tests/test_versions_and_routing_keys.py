"""Versions en ajout seul, rattachement des sujets TRANSVERSAL, guichet sensible DSEC, validation institutionnelle."""

import pytest
from django.db import DatabaseError, transaction

from sujets import administration, services
from sujets.models import CahierVersion, FiliereGuichet, Sujet, SujetHistorique
from sujets.states import TRANSITIONS, phase_for

pytestmark = pytest.mark.django_db
QUIET = {"log": lambda *_: None}


def test_cahier_version_cannot_be_modified_nor_deleted(catalogue):
    version = CahierVersion.objects.get(sujet__code="MPE-MIN-01")
    with pytest.raises(DatabaseError), transaction.atomic():
        CahierVersion.objects.filter(pk=version.pk).update(titre="Réécrit")
    with pytest.raises(DatabaseError), transaction.atomic():
        CahierVersion.objects.filter(pk=version.pk).delete()
    row = SujetHistorique.objects.filter(sujet__code="MPE-MIN-01").first()
    with pytest.raises(DatabaseError), transaction.atomic():
        SujetHistorique.objects.filter(pk=row.pk).update(motif="Réécrit")
    version.refresh_from_db()
    assert version.titre.startswith("Unité pilote")


def test_transversal_subjects_are_attached_to_the_nearest_guichet_by_filiere(catalogue):
    transversal = Sujet.objects.filter(guichet_code="TRANSVERSAL")
    assert transversal.count() == 40 and not transversal.filter(guichet__isnull=True).exists()
    assert set(transversal.values_list("guichet_source", flat=True)) == {"TABLE"}
    expected = {
        "MPE-TRANS-A01": ("LOGISTIQUE", "GCL-MVCS"),  # port sec
        "MPE-TRANS-A21": ("BTP", "GCL-CEIDA"),  # ciment
        "MPE-TRANS-A20": ("ENERGIE", "GCL-GIC"),  # batteries
        "MPE-TRANS-A26": ("TEXTILE", "GCL-MVCS"),  # vetements de seconde main
        "MPE-TRANS-A13": ("TRANSVERSAL", "GCL-MVCS"),  # marches publics : cle par defaut
    }
    for code, (filiere, guichet) in expected.items():
        sujet = Sujet.objects.select_related("guichet").get(code=code)
        assert (sujet.filiere_rattachement, sujet.guichet.code) == (filiere, guichet), code
        assert sujet.domaines, code
    # Table corrigeable par l'administrateur : les sujets rattaches par la table suivent.
    changed = administration.set_filiere_guichet("BTP", "GCL-GIC", acteur_id=None)
    assert changed == ["MPE-TRANS-A21"]
    assert Sujet.objects.get(code="MPE-TRANS-A21").guichet.code == "GCL-GIC"
    # Les sujets non transversaux ne bougent pas.
    assert Sujet.objects.filter(filiere="BTP", guichet__code="GCL-CEIDA").exists()
    assert FiliereGuichet.objects.get(filiere="BTP").guichet.code == "GCL-GIC"


def test_admin_correction_of_a_guichet_survives_reimport_and_can_be_reverted(catalogue):
    administration.corriger_sujet("MPE-TRANS-A13", {"guichet_code": "SECE", "motif": "Commande publique : guichet social."}, acteur_id=None)
    sujet = Sujet.objects.get(code="MPE-TRANS-A13")
    assert (sujet.guichet.code, sujet.guichet_source) == ("GCL-SECE", "ADMIN")
    assert services.load_catalogue(**QUIET)["updated"] == 0
    assert Sujet.objects.get(code="MPE-TRANS-A13").guichet.code == "GCL-SECE"
    administration.corriger_sujet("MPE-TRANS-A13", {"guichet_code": None, "motif": "Retour au rattachement automatique."}, acteur_id=None)
    sujet.refresh_from_db()
    assert (sujet.guichet.code, sujet.guichet_source) == ("GCL-MVCS", "TABLE")
    assert SujetHistorique.objects.filter(sujet=sujet, evenement="CORRECTION").count() == 2


def test_dsec_subjects_are_offline_only(catalogue):
    dsec = Sujet.objects.filter(hors_ligne=True)
    assert dsec.count() == 16 and set(dsec.values_list("guichet__code", flat=True)) == {"GCL-DSEC"}
    assert set(dsec.values_list("guichet_code", flat=True)) == {"DSEC"}


def test_institutional_validation_defaults_to_health_and_defence(catalogue):
    flagged = Sujet.objects.filter(institution_requise=True)
    assert flagged.count() == 71
    assert set(Sujet.objects.filter(filiere__in=["SANTE", "DEFENSE"]).values_list("institution_requise", flat=True)) == {True}
    assert set(Sujet.objects.filter(guichet__code__in=["GCL-HCRC", "GCL-SMAP", "GCL-DSEC"]).values_list("institution_requise", flat=True)) == {
        True
    }
    assert not Sujet.objects.filter(filiere="MINES", institution_requise=True).exists()
    # Liste modifiable par l'administrateur : ajouter les mines.
    changed = administration.set_regle({"portee": "FILIERE", "valeur": "MINES", "institution_label": "Autorité minière"}, acteur_id=None)
    # 15 sujets de la filiere et 2 sujets TRANSVERSAL rattaches aux mines (sous-traitance miniere, mine d'or).
    mines = Sujet.objects.filter(filiere="MINES").count() + Sujet.objects.filter(filiere_rattachement="MINES").count()
    assert len(changed) == mines == 17
    assert Sujet.objects.filter(institution_requise=True).count() == 88
    # Correction d'un sujet : jamais ecrasee par les regles ni par un re-import.
    administration.corriger_sujet("MPE-MIN-01", {"institution_requise": False, "motif": "Pas d'aval requis."}, acteur_id=None)
    administration.set_regle({"portee": "FILIERE", "valeur": "MINES", "active": True, "institution_label": "Autorité minière"}, acteur_id=None)
    services.load_catalogue(**QUIET)
    sujet = Sujet.objects.get(code="MPE-MIN-01")
    assert (sujet.institution_requise, sujet.institution_source) == (False, "ADMIN")
    administration.set_regle({"portee": "FILIERE", "valeur": "MINES", "active": False}, acteur_id=None)
    assert Sujet.objects.filter(institution_requise=True).count() == 71


def test_phase_is_derived_from_statut_and_publication():
    assert phase_for("A_VALIDER", False) == "PROPOSE" and phase_for("A_VALIDER", True) == "PUBLIE"
    assert phase_for("VALIDATION_RECUE", True) == "EN_VALIDATION" and phase_for("OUVERT", True) == "FINANCE_OUVERT"
    assert phase_for("ATTRIBUE", True) == "PORTE" and phase_for("TERMINE", True) == "CLOTURE"
    assert "OUVERT" not in TRANSITIONS["A_VALIDER"]
