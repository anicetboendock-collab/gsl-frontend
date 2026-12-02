"""
Seed de demonstration du suivi des boursiers (bourse d'amorcage versee par livrable).

Un dossier EN_COURS pour la candidature retenue de Chantal Ilunga (guichet ATRC, verrou
« micro-assurance recolte » d'AgroCongo Transformation), encadree par le Prof. Albert Mbaya et
accueillie par le laboratoire de l'UNIKIN. Bourse de 4 000 USD, MONTANTS FICTIFS de
demonstration, repartie en quatre tranches ; la convention exige la validation du tuteur industriel :
1. plan de recherche : valide par le directeur de memoire et le tuteur, puis tranche validee par le
   responsable du suivi (suivi.memoire@gcl.demo.cd) : la demande de paiement est creee dans le circuit
   de la depense (module `finance`) ; sans module financier, la tranche reste « a valider ».
   (Les bases seedees avant le dossier v3.1 gardent leur versement saisi a la main : historique.)
2. rapport a mi-parcours : depose, en attente de la validation du directeur de memoire ;
3. memoire : a venir ;
4. livrable technique : plus tard.

Tout passe par les vrais services (stockage chiffre, audit, notifications, documents officiels).
Idempotent. Les versions, avis, decisions et versements sont en ajout seul : `--reset-demo` garde
le dossier (le boursier est desactive, la candidature supprimee le detache) et le seed suivant le
rattache de nouveau a la candidature recreee.
"""

import datetime

from django.utils import timezone

from accounts.models import User
from applications.models import Application
from core.demo.internal_accounts import FOLLOWUP_OFFICER_EMAIL, OFFICERS, ensure_internal_officer
from core.demo.runtime import make_pdf, upload_scanned
from core.permissions import AuthContext
from followup import finance_bridge, services
from followup.models import Deliverable, DeliverableVersion, FollowUp, Payment, ProjectMessage

SCHOLAR = "chantal.ilunga@etu.unikin.ac.cd"
GUICHET = "GCL-ATRC"
REFERENCE = "DEMO-CONV-2026-001"
DEMO_MARK = " (démonstration)"
TOTAL = "4000"
SCORES = {"conformite_plan": 4, "qualite_scientifique": 4, "utilite_entreprise": 5, "respect_delais": 4}


def _auth(user: User) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=list(user.roles.values_list("role", flat=True)))


def _application() -> Application | None:
    return (
        Application.objects.select_related("user", "problem__company__user")
        .filter(user__email=SCHOLAR, guichet__code=GUICHET, status="VALIDATED")
        .first()
    )


def _relink(follow_up: FollowUp, application: Application, log) -> None:
    """Apres `--reset-demo` : la candidature, le verrou et le centre ont ete recrees."""
    if follow_up.application_id == application.id:
        return
    supervisor = services._accepted(application, "SUPERVISOR")
    center = services._accepted(application, "RESEARCH_CENTER")
    follow_up.application = application
    follow_up.problem = application.problem
    follow_up.funder_company = application.problem.company if application.problem else None
    follow_up.supervisor = supervisor.user if supervisor else follow_up.supervisor
    follow_up.research_center = center.research_center if center else None
    follow_up.save()
    log(f"  -> Dossier de suivi rattache de nouveau : {follow_up.project_title}")


def _ensure_supervision(application: Application, log) -> None:
    """
    Base anterieure a l'encadrement des memoires : la candidature retenue n'a pas d'accords. On les
    rattache (encadreur et centre de l'universite de l'etudiant, core/demo/research_seed.py), comme
    l'aurait fait le parcours de soumission.
    """
    from applications.models import ApplicationEndorsement
    from core.demo import research_seed

    if ApplicationEndorsement.objects.filter(application=application, status="ACCEPTED").exists():
        return
    profile = getattr(application.user, "student_profile", None)
    university = profile.university.name if profile and profile.university_id else "Universite de Kinshasa"
    supervisor = User.objects.filter(email=research_seed.SUPERVISOR_BY_UNIVERSITY.get(university, "")).first()
    center = research_seed._centers().get(research_seed.CENTER_BY_UNIVERSITY.get(university, ""))
    now = timezone.now()
    if supervisor:
        ApplicationEndorsement.objects.create(
            application=application, kind="SUPERVISOR", user=supervisor, status="ACCEPTED", decided_by=supervisor, decided_at=now
        )
    if center:
        ApplicationEndorsement.objects.create(
            application=application, kind="RESEARCH_CENTER", research_center=center, status="ACCEPTED", decided_at=now
        )
    log("  -> Accords d'encadrement rattachés à la candidature de démonstration")


def _pdf(owner: User, name: str, title: str, lines: list[str]):
    return upload_scanned(make_pdf(title + DEMO_MARK, lines + ["Document fictif de démonstration."]), name, owner.id, "CONFIDENTIAL")


def seed_followup(admin: User, log) -> None:
    log("Seed: suivi des boursiers (bourse par livrable)...")
    application = _application()
    if application is None or application.problem is None:
        log("  -> Candidature de démonstration introuvable : suivi non créé.")
        return
    officer = ensure_internal_officer(*next(o for o in OFFICERS if o[0] == FOLLOWUP_OFFICER_EMAIL))
    existing = FollowUp.objects.filter(scholar=application.user, convention_reference=REFERENCE).first()
    if existing:
        _relink(existing, application, log)
        if existing.officer_id is None:
            existing.officer = officer
            existing.save(update_fields=["officer", "updated_at"])
        # Dossier cree avant le dossier v3.1 (serveur deja amorce) : fil d'echanges de demonstration ajoute.
        _ensure_demo_thread(existing, existing.officer or officer, (existing.start_date or timezone.localdate()) + datetime.timedelta(days=60))
        return
    if FollowUp.objects.filter(application=application).exists():
        return
    _ensure_supervision(application, log)
    scholar = application.user
    company_owner = application.problem.company.user
    admin_auth = _auth(admin)
    today = timezone.localdate()
    start = today - datetime.timedelta(days=75)

    follow_up = services.create_follow_up(
        admin_auth,
        {
            "application_id": str(application.id),
            "project_title": "Micro-assurance paramétrique des récoltes par Mobile Money" + DEMO_MARK,
            "technical_objective": (
                "Concevoir et tester auprès de deux coopératives du Kwilu un produit de micro-assurance paramétrique déclenché "
                "automatiquement par les données de pluviométrie. Montants de la bourse : fictifs, de démonstration."
            ),
            "total_amount": TOTAL,
            "currency": "USD",
            "tutor_name": "Responsable technique d'AgroCongo",
            "start_date": start,
            "planned_end_date": services.rules.add_months(start, 6),
            "tutor_validation_required": True,
            "officer_id": str(officer.id),
        },
    )
    convention = _pdf(admin, "convention-tripartite-demonstration.pdf", "Convention tripartite", [f"Convention n° {REFERENCE}."])
    services.update_follow_up(
        admin_auth,
        follow_up.id,
        {"convention_reference": REFERENCE, "convention_document_id": str(convention.id), "convention_signed_at": start},
    )
    # Echeances : mois 1, 3, 5 et 6 ; repartition par defaut (25 % chacune) conservee.
    months = [1, 3, 5, 6]
    items = []
    for deliverable, month in zip(follow_up.deliverables.order_by("order"), months, strict=True):
        items.append(
            {
                "id": str(deliverable.id),
                "type": deliverable.type,
                "title": deliverable.title,
                "expected_content": deliverable.expected_content,
                "due_date": services.rules.add_months(start, month),
                "tranche_amount": deliverable.tranche_amount,
            }
        )
    services.save_plan(admin_auth, follow_up.id, {"deliverables": items})
    services.change_status(admin_auth, follow_up.id, "CONVENTION_SIGNEE", "")

    plan, report = list(Deliverable.objects.filter(follow_up=follow_up).order_by("order"))[:2]
    scholar_auth = _auth(scholar)
    plan_file = _pdf(scholar, "plan-de-recherche-demonstration.pdf", "Plan de recherche (D1)", ["Objectif, indicateurs et calendrier."])
    services.deposit(scholar_auth, plan.id, plan_file.id, "Plan validé avec mon encadreur et le tuteur.")
    if follow_up.supervisor_id:
        services.give_opinion(
            _auth(follow_up.supervisor),
            plan.id,
            {"scores": SCORES, "comment": "Méthodologie claire, indicateurs mesurables.", "recommendation": "VALIDER"},
        )
    services.give_opinion(
        _auth(company_owner),
        plan.id,
        {"scores": SCORES, "comment": "Le plan répond à notre besoin de terrain.", "recommendation": "VALIDER"},
    )
    tranche = "tranche à valider (module financier non installé)"
    if finance_bridge.finance_available():
        from django.db import transaction

        from core.errors import ApiError

        try:
            with transaction.atomic():
                services.decide(
                    _auth(officer), plan.id, {"outcome": "VALIDE", "motivation": "Plan de recherche conforme au modèle D1 et à la convention."}
                )
            tranche = "1 tranche validée, demande de paiement transmise au circuit de la dépense"
            tranche = _pay_demo_tranche(plan) or tranche
        except ApiError as exc:  # circuit non parametre (ligne de routage, budget) : la tranche reste a valider
            tranche = f"tranche à valider ({exc.message})"
    report_file = _pdf(scholar, "rapport-mi-parcours-demonstration.pdf", "Rapport à mi-parcours", ["Résultats intermédiaires."])
    services.deposit(scholar_auth, report.id, report_file.id, "Premiers résultats sur deux coopératives pilotes.")
    _ensure_demo_thread(follow_up, officer, start + datetime.timedelta(days=60))
    log(f"  -> Dossier de suivi : {follow_up.project_title} (4 000 USD fictifs, {tranche})")


def reset_followup(users) -> set:
    """
    Prepare `--reset-demo` : les dossiers de suivi et leur historique (en ajout seul) sont conserves ;
    renvoie les pieces qu'ils citent (versions deposees, conventions, preuves de versement), protegees.
    """
    keep = set(DeliverableVersion.objects.values_list("document_id", flat=True))
    keep |= set(FollowUp.objects.exclude(convention_document__isnull=True).values_list("convention_document_id", flat=True))
    keep |= set(Payment.objects.exclude(proof__isnull=True).values_list("proof_id", flat=True))
    keep |= set(ProjectMessage.objects.exclude(attachment__isnull=True).values_list("attachment_id", flat=True))
    return keep


def _pay_demo_tranche(plan) -> str | None:
    """Fait franchir a la demande de paiement de la tranche 1 le circuit de la depense de demonstration
    (validation, piece, paiement par trois personnes distinctes) : le signal `payment_executed` du module
    financier enregistre alors le versement dans le suivi. None si le circuit de demonstration est absent."""
    import datetime

    from core.demo import finance_seed
    from core.errors import ApiError
    from finance import services as finance_services
    from finance.models import Expense, TreasuryAccount

    expense = Expense.objects.filter(origin="FOLLOWUP_TRANCHE", origin_id=plan.id).first()
    validator = User.objects.filter(email=finance_seed.VALIDATOR).first()
    payer = User.objects.filter(email=finance_seed.PAYMENTS_OFFICER).first()
    account = TreasuryAccount.objects.filter(code="EX-BQ-USD").first()
    if expense is None or validator is None or payer is None or account is None or expense.status != "ENGAGEE":
        return None
    payer_auth = finance_seed._auth(payer, "FINANCE_MANAGER")
    try:
        finance_services.validate_expense(
            finance_seed._auth(validator, "FINANCE_VALIDATOR"),
            expense.id,
            decision="APPROVE",
            no_conflict_declared=True,
            comment="Tranche conforme à la convention (démonstration).",
        )
        proof = _pdf(payer, "etat-paiement-bourse-demonstration.pdf", "État de paiement de bourse", ["Montant fictif de démonstration."])
        finance_services.attach_document(payer_auth, expense.id, document_id=proof.id, kind="ETAT_PAIEMENT")
        finance_services.pay_expense(
            payer_auth, expense.id, paid_on=datetime.date(2026, 9, 16), means="VIREMENT", account_id=account.id, reference="DEMO-VIR-0001"
        )
    except ApiError as exc:
        return f"tranche validée, paiement de démonstration non effectué ({exc.message})"
    return "1 tranche validée puis payée par le circuit de la dépense (démonstration)"


DEMO_MINUTES = "Réunion tripartite de mi-parcours (démonstration) : calendrier confirmé, essais terrain avant le rapport final."


def _ensure_demo_thread(follow_up, officer, meeting_date) -> None:
    """Compte rendu de reunion de demonstration dans le fil d'echanges du projet (idempotent)."""
    from followup import officer as officer_module

    if ProjectMessage.objects.filter(follow_up=follow_up, body=DEMO_MINUTES).exists():
        return
    minutes = _pdf(officer, "compte-rendu-reunion-demonstration.pdf", "Compte rendu de réunion tripartite", ["Points d'étape (fictifs)."])
    officer_module.post_message(
        _auth(officer),
        follow_up.id,
        {"kind": "COMPTE_RENDU", "body": DEMO_MINUTES, "meeting_date": meeting_date, "attachment_document_id": str(minutes.id)},
    )

