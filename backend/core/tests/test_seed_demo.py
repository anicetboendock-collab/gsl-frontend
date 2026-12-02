"""
`manage.py seed_demo` dans la base de test : contenu attendu, idempotence,
`--reset-demo` limite aux donnees du seed, puis rechargement.

Stockage : vrai MinIO s'il accepte les identifiants de `.env`, sinon le double
en memoire de documents/tests/conftest.py.
"""
import io

import pytest
from django.apps import apps
from django.core.management import call_command

from accounts.models import User
from applications.models import Application
from arbitrage.models import AuditorInvitation, Contestation, Decision, EvaluatedEntity, PlatformSetting
from articles.models import Article
from collecte.models import Campaign, SurveySubmission
from core.audit import verify_chain
from core.demo import arbitrage_data, legacy_data
from core.enums import UserStatus
from core.storage import retrieve_decrypted_document
from documents.tests.conftest import object_storage  # noqa: F401 (fixture partagee)
from guichets.models import Guichet, GuichetResource, University
from notifications.models import Notification
from problems.models import Problem

pytestmark = pytest.mark.django_db


@pytest.fixture
def seed(django_capture_on_commit_callbacks):
    def _run(*args) -> str:
        out = io.StringIO()
        # Les notifications (et la purge du stockage au reset) partent au commit.
        with django_capture_on_commit_callbacks(execute=True):
            call_command("seed_demo", *args, stdout=out)
        return out.getvalue()

    return _run


def table_counts() -> dict[str, int]:
    return {m._meta.db_table: m.objects.count() for m in apps.get_models() if m._meta.managed}


def test_seed_demo_cycle(seed):
    output = seed()
    assert "Seed termine." in output

    # --- Seed historique ---
    admin = User.objects.get(email="admin@gcl.cd")
    assert admin.roles.filter(role="ADMIN").exists()
    assert Guichet.objects.count() == len(legacy_data.GUICHETS)
    dsec = Guichet.objects.get(code="GCL-DSEC")
    # DSEC presente au public (dispositions particulieres) ; dossier v3.1 : son TDR officiel est sa seule ressource.
    assert dsec.is_sensitive and dsec.status == "ACTIVE"
    assert list(dsec.resources.values_list("kind", flat=True)) == ["TDR"]
    assert dsec.special_provisions and dsec.english_name == "Defense, Security & Tactical Engineering"
    assert list(Guichet.objects.order_by("order").values_list("code", flat=True))[:2] == ["GCL-MVCS", "GCL-BLAS"]
    assert Guichet.objects.get(code="GCL-MVCS").slug == "gcl-mvcs"
    assert User.objects.filter(email__in=legacy_data.DEMO_EMAILS, status=UserStatus.ACTIVE).count() == len(legacy_data.DEMO_EMAILS)
    statuses = sorted(Application.objects.values_list("status", flat=True))
    # 20 candidatures etudiantes historiques + 1 candidature du chercheur de demonstration.
    assert statuses.count("VALIDATED") == 8 and statuses.count("DRAFT") == 3 and len(statuses) == 21
    grace = Application.objects.get(user__email="grace.kalala@etu.unikin.ac.cd", guichet__code="GCL-MVCS")
    assert grace.score == 88 and grace.documents.count() == 2
    # 7 problematiques d'entreprises + celles des donneurs d'ordre (seed d'arbitrage).
    # + le verrou publie sans le nom de l'entreprise (seed du Guichet international)
    # + le verrou « institution publique » du profil Institutions (dossier v3.1).
    assert Problem.objects.filter(status="PUBLISHED").count() == 7 + len(arbitrage_data.PRINCIPAL_PROBLEMS) + 2
    # Candidatures rattachees a la problematique publiee a laquelle leur memoire repond.
    linked = Application.objects.filter(problem__isnull=False).select_related("problem")
    assert linked.count() == len(legacy_data.APPLICATION_PROBLEM_LINKS) + 1  # + le chercheur
    assert linked.filter(status="VALIDATED").count() == 3
    assert all(a.problem.status == "PUBLISHED" and a.problem.guichet_id == a.guichet_id for a in linked)
    # Dossier v3.1 : seuls les TDR officiels des 12 guichets, aucune ressource de demonstration publiee.
    assert sorted(GuichetResource.objects.values_list("kind", flat=True)) == ["TDR"] * len(legacy_data.GUICHETS)
    assert not GuichetResource.objects.filter(title__endswith="(document de démonstration)").exists()
    # Aucune actualite fictive publiee (dossier des contenus v1.8, correction bloquante n° 2).
    assert Article.objects.filter(status="PUBLISHED").count() == 0
    assert Notification.objects.filter(user=grace.user).exists()
    cv = grace.documents.first().document
    assert retrieve_decrypted_document(cv.storage_key).startswith(b"%PDF")

    # --- Encadrement des memoires (Parcours 1) ---
    from applications.models import ApplicationEndorsement
    from core.demo import research_seed
    from research.models import ResearchCenter

    assert ResearchCenter.objects.filter(name__in=research_seed.center_names(), status="ACTIVE").count() == 3
    assert all(c.members.exists() and c.name.endswith("(démonstration)") for c in ResearchCenter.objects.all())
    submitted = Application.objects.exclude(status="DRAFT").filter(applicant_profile="STUDENT")
    accepted = ApplicationEndorsement.objects.filter(status="ACCEPTED")
    assert all(accepted.filter(application=a).count() == 2 for a in submitted)
    pending = ApplicationEndorsement.objects.get(status="PENDING")
    assert pending.user.email == "albert.mbaya@unikin.ac.cd" and pending.application.user.email == "grace.kalala@etu.unikin.ac.cd"
    researcher = Application.objects.get(user__email="dr.kalombo@recherche.demo.cd")
    assert researcher.applicant_profile == "RESEARCHER" and researcher.status == "SUBMITTED" and researcher.problem_id
    assert researcher.user.researcher_profile.research_center.acronym == "CRH-UNILU"
    assert set(researcher.form_data) >= {"institution", "grade", "highest_degree"} and "university" not in researcher.form_data

    # --- Moteur d'arbitrage ---
    outcomes = {d.entity.name: d for d in Decision.objects.select_related("entity")}
    nzuri, kitoko, mwinda = (outcomes[p["entity"]["name"]] for p in arbitrage_data.PRINCIPALS)
    assert (nzuri.outcome, nzuri.classification) == ("LICENSED", "A")
    assert kitoko.outcome == "DISCORDANCE" and kitoko.pcl_score_effective - kitoko.iac_score >= 30
    assert any(lock["code"] == "VERROU_RSE" for lock in kitoko.locks)
    assert mwinda.integrity_gate == "CONDITIONAL" and mwinda.forensic_audit_required and 35 <= mwinda.iiac_score < 60
    assert all(d.decision_document_id for d in outcomes.values())
    for campaign in Campaign.objects.all():
        assert campaign.status == "CLOSED"
        assert campaign.submissions.filter(status=SurveySubmission.Status.ACCEPTED).count() >= 100
        rejected = campaign.submissions.filter(status=SurveySubmission.Status.REJECTED)
        assert rejected.count() == 4 and all(s.rejection_reasons for s in rejected)
        assert len(set(campaign.submissions.values_list("chefferie", flat=True))) >= 3
        assert campaign.ussd_votes.exists()
    assert EvaluatedEntity.objects.get(name="Mbuyu Securite & Gardiennage SARL").is_blocked
    assert Contestation.objects.filter(status="OPEN").count() == 1
    # Un donneur d'ordre est une entreprise : profil entreprise aligne sur son entite, problematiques publiees.
    nzuri_user = nzuri.entity.owner
    assert nzuri_user.company_profile.name == nzuri.entity.name and nzuri_user.company_profile.rccm == nzuri.entity.rccm
    principal_titles = set(Problem.objects.filter(company__user=nzuri_user, status="PUBLISHED").values_list("title", flat=True))
    assert principal_titles == {p["title"] for p in arbitrage_data.PRINCIPAL_PROBLEMS}
    assert AuditorInvitation.objects.filter(entity=mwinda.entity, revoked_at__isnull=True).count() == 1
    assert not PlatformSetting.objects.filter(key="public_index_enabled", value=True).exists()
    assert verify_chain() == (True, None)

    # --- KYU Etudiant ---
    from core.demo import kyu_seed
    from kyu.models import KyuAlert, KyuDossier, KyuRoleApproval

    kyu = {d.user.email: d for d in KyuDossier.objects.select_related("user").filter(user__email__in=kyu_seed.all_emails())}
    assert sorted(d.status for d in kyu.values()) == ["COMPLEMENT_REQUESTED", "REJECTED", "SUBMITTED", "VALIDATED"]
    alerts = set(KyuAlert.objects.filter(dossier=kyu["divine.mukendi@kyu.demo.cd"]).values_list("code", flat=True))
    assert {"SUSPECT_DOCUMENT", "UNIVERSITY_TO_VERIFY"} <= alerts
    assert KyuRoleApproval.objects.filter(assignment__user__email__in=[kyu_seed.SUPERVISOR[0], kyu_seed.VERIFIER[0]]).count() == 2
    assert not KyuDossier.objects.filter(user__email__in=legacy_data.DEMO_EMAILS).exists()  # etudiants historiques : sans KYU

    # --- Calculateurs TCO ---
    from core.demo import tco_seed
    from tco.models import ExchangeRate, TcoComment, TcoDossier, TcoSignature

    assert User.objects.get(email=tco_seed.JURY[0]).roles.filter(role="JURY").exists()
    assert ExchangeRate.objects.filter(note=tco_seed.DEMO_RATE_NOTE, source="BCC_MANUAL").count() == 1
    tco = {d.tool: d for d in TcoDossier.objects.filter(title__in=[s["title"] for s in tco_seed.DOSSIERS])}
    assert {t: (d.tab, d.status) for t, d in tco.items()} == {
        "DO": ("equip", "SUBMITTED"),
        "PME": ("imp", "CHANGES_REQUESTED"),
        "ETU": ("etu", "SUBMITTED"),
    }
    assert tco["DO"].owner.email == "dg@nzuri-cuivre.demo.cd"
    assert tco["DO"].versions.get().results["rows"][0][1] == pytest.approx(1041360.7037773927)
    assert tco["ETU"].application == researcher
    assert TcoSignature.objects.filter(version__dossier__in=tco.values()).count() == 3
    jury_comment = TcoComment.objects.get(dossier=tco["PME"])
    assert jury_comment.author_role_label == "Jury Spécial" and jury_comment.field_path == "hypotheses.settings.struct"
    assert tco["PME"].reviews.get().decision == "REQUEST_CHANGES"

    # --- Guichet international : detenteur de technologie et verrou anonyme ---
    from core.demo import technology_seed
    from technologies.models import NdaAcceptance, Technology

    anonymous = Problem.objects.get(title=technology_seed.ANONYMOUS_PROBLEM["title"])
    assert anonymous.is_anonymous and anonymous.status == "PUBLISHED"
    holder = User.objects.get(email=technology_seed.HOLDER[0])
    assert holder.roles.filter(role="TECH_HOLDER").exists() and NdaAcceptance.objects.filter(user=holder).exists()
    technology = Technology.objects.get(owner=holder)
    assert technology.status == "MATCHED" and technology.match_published_at and technology.licence_proposal.submitted_at
    assert list(technology.matches.values_list("problem__title", flat=True)) == [technology_seed.NZURI_PROBLEM_TITLE]

    # --- Suivi des boursiers : un dossier en cours, bourse versee par livrable (montants fictifs) ---
    from core.demo import followup_seed
    from followup.models import FollowUp

    follow_up = FollowUp.objects.get(convention_reference=followup_seed.REFERENCE)
    assert follow_up.status == "EN_COURS" and follow_up.scholar.email == followup_seed.SCHOLAR and follow_up.currency == "USD"
    assert follow_up.project_title.endswith("(démonstration)") and follow_up.application.guichet.code == followup_seed.GUICHET
    assert list(follow_up.deliverables.order_by("order").values_list("status", flat=True)) == ["VALIDE", "DEPOSE", "A_VENIR", "A_VENIR"]
    assert follow_up.payments.count() == 1 and follow_up.deliverables.get(order=1).opinions.count() == 2
    from documents.models import OfficialDocument

    assert OfficialDocument.objects.filter(holder=follow_up.scholar, kind__in=["CONVENTION_TRIPARTITE", "ATTESTATION_LIVRABLE"]).count() == 2

    # Fiches d'enregistrement : vitrines soumises et examinees, brouillons commences pour les autres comptes.
    from registration.models import RegistrationFiche

    fiches = RegistrationFiche.objects.all()
    assert fiches.filter(status="RECEVABLE").count() == 4 and fiches.filter(status="AJOURNEE").count() == 1
    assert fiches.filter(status="SUBMITTED").count() == 3 and fiches.filter(status="DRAFT").exists()
    kalombo = fiches.get(user__email="dr.kalombo@recherche.demo.cd")
    assert kalombo.reference.startswith("FE-ETU-") and kalombo.candidate_status == "INDEPENDANT" and kalombo.documents.count() == 6

    # --- Idempotence ---
    before = table_counts()
    seed()
    assert table_counts() == before

    # --- Reset : uniquement les donnees du seed ---
    outsider = User.objects.create(email="hors-demo@exemple.cd", password_hash="x", full_name="Hors demo", status=UserStatus.ACTIVE)
    seed("--reset-demo")
    assert verify_chain() == (True, None)
    assert User.objects.filter(id=outsider.id).exists() and User.objects.filter(id=admin.id).exists()
    assert Guichet.objects.count() == len(legacy_data.GUICHETS)
    for model in (Application, Problem, Article, EvaluatedEntity, Decision, Campaign, University, ResearchCenter, Technology):
        assert not model.objects.exists(), model.__name__
    demo = User.objects.filter(
        email__in=legacy_data.DEMO_EMAILS + arbitrage_data.all_emails() + research_seed.all_emails() + technology_seed.all_emails()
    )
    # Les comptes cites par le journal d'audit sont desactives, jamais supprimes (chaine intacte).
    assert not demo.filter(status=UserStatus.ACTIVE).exists()

    # Dossiers TCO en ajout seul : conserves, leur porteur est desactive et la fiche ETU perd sa candidature.
    assert TcoDossier.objects.filter(id__in=[d.id for d in tco.values()]).count() == 3
    assert TcoDossier.objects.get(id=tco["ETU"].id).application_id is None
    # Dossier de suivi conserve (historique en ajout seul), detache de la candidature supprimee.
    assert FollowUp.objects.get(id=follow_up.id).application_id is None

    # --- Rechargement apres reset ---
    seed()
    assert TcoDossier.objects.filter(title__in=[s["title"] for s in tco_seed.DOSSIERS]).count() == 3
    assert TcoDossier.objects.get(id=tco["ETU"].id).application.user.email == "dr.kalombo@recherche.demo.cd"
    assert Decision.objects.count() == 3
    relinked = FollowUp.objects.get(id=follow_up.id)
    assert relinked.application.user.email == followup_seed.SCHOLAR and relinked.problem_id and relinked.research_center_id
    assert FollowUp.objects.count() == 1
    assert Application.objects.get(user__email="dr.kalombo@recherche.demo.cd").status == "SUBMITTED"
    assert not demo.exclude(status=UserStatus.ACTIVE).exists()
    assert verify_chain() == (True, None)
