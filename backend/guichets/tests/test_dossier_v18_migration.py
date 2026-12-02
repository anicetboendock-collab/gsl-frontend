"""
Migration 0004 (dossier des contenus v1.8) rejouee sur des donnees de type production : renommages
a identifiant constant, rattachement des dependances PROTECT d'IHGE et WASH, archivage sans suppression.
"""
import importlib

import pytest
from django.apps import apps

from accounts.models import UserRoleAssignment
from guichets.models import Guichet, GuichetResource, GuichetResponsible
from guichets.tests.factories import make_application, make_guichet, make_problem

pytestmark = pytest.mark.django_db

migration = importlib.import_module("guichets.migrations.0004_dossier_v18_guichets")

OLD_CODES = [
    "GCL-MVCS",
    "GCL-ATRC",
    "GCL-DFIC",
    "GCL-GIC",
    "GCL-IHGE",
    "GCL-HCRC",
    "GCL-WASH",
    "GCL-ACBA",
    "GCL-SSGH",
    "GCL-MSPS",
    "GCL-TREVT",
]

EXPECTED = [
    "GCL-MVCS",
    "GCL-BLAS",
    "GCL-GIC",
    "GCL-RAIT",
    "GCL-HGTT",
    "GCL-CEIDA",
    "GCL-DFIC",
    "GCL-ATRC",
    "GCL-HCRC",
    "GCL-SMAP",
    "GCL-SECE",
    "GCL-DSEC",
]


def test_empty_database_is_left_untouched():
    migration.apply_dossier_v18(apps, None)
    assert not Guichet.objects.exists()


def test_production_like_data_is_migrated_without_any_deletion(make_user):
    old = {code: make_guichet(code, order=i) for i, code in enumerate(OLD_CODES)}
    dsec = make_guichet("GCL-DSEC", status="DRAFT", is_sensitive=True)
    extra = make_guichet("GCL-XTRA", order=50)
    student, company, manager = make_user("STUDENT"), make_user("COMPANY"), make_user("ADMIN")
    ihge_problem = make_problem(company, old["GCL-IHGE"], "PUBLISHED")
    wash_application = make_application(student, old["GCL-WASH"], "SUBMITTED")
    acba_application = make_application(student, old["GCL-ACBA"], "VALIDATED")
    resource = GuichetResource.objects.create(guichet=old["GCL-IHGE"], title="Guide")
    GuichetResponsible.objects.create(guichet=old["GCL-IHGE"], user=manager, role="Responsable")
    # Meme role deja present sur GIC : la contrainte d'unicite laisse ce doublon sur IHGE archive.
    UserRoleAssignment.objects.create(user=manager, role="EXPERT", guichet=old["GCL-IHGE"])
    UserRoleAssignment.objects.create(user=manager, role="EXPERT", guichet=old["GCL-GIC"])
    UserRoleAssignment.objects.create(user=manager, role="PROFESSOR", guichet=old["GCL-WASH"])
    total_before = Guichet.objects.count()

    migration.apply_dossier_v18(apps, None)

    # Aucune ligne supprimee ; 12 guichets actifs, dans l'ordre de la fiche B14.
    assert Guichet.objects.count() == total_before + 2  # BLAS et RAIT crees
    active = list(Guichet.objects.filter(status="ACTIVE").order_by("order").values_list("code", flat=True))
    assert active == EXPECTED
    assert set(Guichet.objects.filter(status="ARCHIVED").values_list("code", flat=True)) == {
        "GCL-IHGE",
        "GCL-WASH",
        "GCL-XTRA",
    }
    # Renommages : meme identifiant, nouveau sigle, nouveau slug, textes du dossier.
    ceida = Guichet.objects.get(id=old["GCL-ACBA"].id)
    assert (ceida.code, ceida.slug) == ("GCL-CEIDA", "gcl-ceida")
    assert ceida.name == "Économie créative, design industriel et architecture"
    assert ceida.english_name == "Creative Economy, Industrial Design & Architecture"
    assert Guichet.objects.get(id=old["GCL-TREVT"].id).code == "GCL-HGTT"
    assert Guichet.objects.get(id=old["GCL-HCRC"].id).name == "Santé numérique, santé mentale et résilience communautaire"
    acba_application.refresh_from_db()
    assert acba_application.guichet_id == ceida.id

    # IHGE -> GIC, WASH -> HCRC : dependances rattachees, anciens guichets archives.
    gic, hcrc = old["GCL-GIC"], old["GCL-HCRC"]
    ihge_problem.refresh_from_db()
    wash_application.refresh_from_db()
    resource.refresh_from_db()
    assert ihge_problem.guichet_id == gic.id and wash_application.guichet_id == hcrc.id and resource.guichet_id == gic.id
    assert GuichetResponsible.objects.get(user=manager).guichet_id == gic.id
    assert UserRoleAssignment.objects.filter(user=manager, role="EXPERT").count() == 2  # doublon conserve, rien supprime
    assert UserRoleAssignment.objects.get(user=manager, role="PROFESSOR").guichet_id == hcrc.id

    # DSEC : presente au public avec ses dispositions particulieres, toujours marque sensible.
    dsec.refresh_from_db()
    assert dsec.status == "ACTIVE" and dsec.is_sensitive
    assert dsec.special_provisions.startswith("Les sujets de ce guichet sont soumis")
    assert Guichet.objects.get(code="GCL-BLAS").slug == "gcl-blas"
    extra.refresh_from_db()
    assert extra.status == "ARCHIVED"

    # Rejouable sans effet supplementaire.
    migration.apply_dossier_v18(apps, None)
    assert list(Guichet.objects.filter(status="ACTIVE").order_by("order").values_list("code", flat=True)) == EXPECTED
    assert Guichet.objects.count() == total_before + 2


def test_rename_onto_an_existing_new_code_merges_then_archives(make_user):
    acba = make_guichet("GCL-ACBA")
    ceida = make_guichet("GCL-CEIDA", order=1)
    application = make_application(make_user("STUDENT"), acba, "SUBMITTED")
    migration.apply_dossier_v18(apps, None)
    application.refresh_from_db()
    acba.refresh_from_db()
    assert application.guichet_id == ceida.id and acba.status == "ARCHIVED" and acba.code == "GCL-ACBA"
