import pytest

from core.enums import GuichetStatus
from guichets.catalogue import GUICHETS, public_fields
from guichets.models import Guichet


@pytest.fixture
def guichets(db):
    """Les 12 guichets du dossier (fiche B14), comme apres seed_demo ou la migration v1.8."""
    rows = {}
    for index, entry in enumerate(GUICHETS):
        fields = public_fields(entry, index)
        rows[fields["code"]] = Guichet.objects.create(**fields, status=GuichetStatus.ACTIVE)
    return rows


@pytest.fixture
def make_published_problem(make_user):
    from accounts.models import CompanyProfile
    from problems.models import Problem

    def _make(guichet, title="Pièces d'usure en acier au manganèse", **extra):
        user = make_user("COMPANY")
        company = CompanyProfile.objects.create(user=user, name="Société minière de test")
        return Problem.objects.create(
            company=company, guichet=guichet, title=title, description="Besoin réel.", challenge="Défi", status="PUBLISHED", **extra
        )

    return _make


@pytest.fixture
def make_sujet():
    from sujets.models import CahierVersion, Sujet
    from sujets.states import phase_for

    def _make(guichet, code="MPE-TST-01", statut="A_VALIDER", publie=True):
        sujet = Sujet.objects.create(
            code=code,
            recueil="R189",
            guichet_code=guichet.code.removeprefix("GCL-"),
            guichet=guichet,
            hors_ligne=guichet.is_sensitive,
            nature="ETUDE",
            niveau="LEGER",
            apport_usd=1000,
            porteurs_code="ETUDIANTS",
            statut=statut,
            publie=publie,
            phase=phase_for(statut, publie),
        )
        version = CahierVersion.objects.create(sujet=sujet, rang=1, numero="v1", titre=f"Titre {code}", empreinte="0" * 64)
        sujet.version_courante = version
        sujet.save(update_fields=["version_courante"])
        return sujet

    return _make


@pytest.fixture
def confirm_by_buyer(make_user):
    """Validation d'entreprise positive, verifiee et confirmee par l'Incubateur."""
    from sujets.validation_models import Validation, VerificationValidation

    def _confirm(sujet, decision="CONFIRMEE"):
        buyer = make_user("COMPANY")
        validation = Validation.objects.create(
            numero=f"VAL-{sujet.code}",
            sujet=sujet,
            version=sujet.version_courante,
            empreinte="0" * 64,
            type="DONNEUR_ORDRE",
            avis="VALIDE",
            user=buyer,
            roles=["COMPANY"],
            signataire_nom="Signataire",
            signataire_fonction="Directeur des achats",
        )
        VerificationValidation.objects.create(validation=validation, decision=decision)
        return validation

    return _confirm
