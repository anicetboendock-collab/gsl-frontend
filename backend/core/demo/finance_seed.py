"""
Seed de demonstration de la transparence financiere (dossier v3.1, Partie E).

TOUTES les donnees sont FICTIVES et marquees « EXEMPLE » (Partie E : aucune donnee reelle en
environnement de test) : trois partenaires (niveaux d'acces 1, 2 et 3), leurs conventions et
budgets, deux projets avec leur chef de projet, des recettes et des depenses a chaque etape du
circuit (engagee, a contresigner, validee, payee, rejetee, contre-passee), une reaffectation en
attente de l'accord du partenaire, le routage des tranches de bourse du suivi des boursiers, une
synchronisation et un rapport de concordance avec le connecteur de demonstration.

Comptes (mot de passe : `core.demo.runtime.demo_password()`), MFA activee avec un secret TOTP
CONNU, documente dans docs/technical-guide/14-transparence-financiere.md (jamais en production).
Seuils : valeurs PROVISOIRES par defaut (`finance.defaults`), a valider par la direction.

Tout passe par les vrais services (regles de gestion, journal chaine, stockage chiffre).
Idempotent : rien n'est recree si la premiere convention d'exemple existe. Les operations sont en
ajout seul (conservation dix ans) : `--reset-demo` les conserve, comme les comptes qui les portent.
"""

import datetime
from decimal import Decimal

from django.utils import timezone

from accounts.models import PartnerProfile, User
from core.crypto import encrypt_text
from core.demo.runtime import demo_password, ensure_user, make_pdf, upload_scanned
from core.permissions import AuthContext

EXAMPLE = "(EXEMPLE)"
RATE_NOTE = "Taux EXEMPLE (démonstration du module financier)"

FINANCE_MANAGER = "finances@gcl.demo.cd"
PAYMENTS_OFFICER = "paiements@gcl.demo.cd"
PROJECT_MANAGER_1 = "chef.projet1@gcl.demo.cd"
PROJECT_MANAGER_2 = "chef.projet2@gcl.demo.cd"
VALIDATOR = "validation@gcl.demo.cd"
COORDINATOR = "coordination@gcl.demo.cd"
AUDITOR = "audit.financier@gcl.demo.cd"
PARTNER_1 = "partenaire.kivu@gcl.demo.cd"
PARTNER_2 = "partenaire.katanga@gcl.demo.cd"
PARTNER_3 = "partenaire.lualaba@gcl.demo.cd"

# Secrets TOTP (base32) des comptes de demonstration : pyotp.TOTP(secret).now() donne le code.
DEMO_TOTP_SECRETS = {
    FINANCE_MANAGER: "GCLDEMOFINANCESGESTIONAAAAAAAAAA",
    PAYMENTS_OFFICER: "GCLDEMOFINANCESPAIEMENTSAAAAAAAA",
    PROJECT_MANAGER_1: "GCLDEMOCHEFPROJETUNAAAAAAAAAAAAA",
    PROJECT_MANAGER_2: "GCLDEMOCHEFPROJETDEUXAAAAAAAAAAA",
    VALIDATOR: "GCLDEMOVALIDATIONDEPENSESAAAAAAA",
    COORDINATOR: "GCLDEMOCOORDINATIONAAAAAAAAAAAAA",
    AUDITOR: "GCLDEMOAUDITFINANCIERAAAAAAAAAAA",
    PARTNER_1: "GCLDEMOPARTENAIREKIVUAAAAAAAAAAA",
    PARTNER_2: "GCLDEMOPARTENAIREKATANGAAAAAAAAA",
    PARTNER_3: "GCLDEMOPARTENAIRELUALABAAAAAAAAA",
}

ACCOUNTS = (
    (FINANCE_MANAGER, "Gestionnaire financier (démonstration)", "FINANCE_MANAGER"),
    (PAYMENTS_OFFICER, "Chargé des paiements (démonstration)", "FINANCE_MANAGER"),
    (PROJECT_MANAGER_1, "Chef de projet Mémoire-projet (démonstration)", "PROJECT_MANAGER"),
    (PROJECT_MANAGER_2, "Chef de projet Parcours MPME (démonstration)", "PROJECT_MANAGER"),
    (VALIDATOR, "Validateur des dépenses (démonstration)", "FINANCE_VALIDATOR"),
    (COORDINATOR, "Coordination Générale (démonstration)", "COORDINATOR"),
    (AUDITOR, "Auditeur financier (démonstration)", "FINANCE_AUDITOR"),
    (PARTNER_1, "Partenaire Fondation Kivu Avenir (démonstration)", "PARTNER"),
    (PARTNER_2, "Partenaire Minerais du Katanga (démonstration)", "PARTNER"),
    (PARTNER_3, "Partenaire Banque Lualaba (démonstration)", "PARTNER"),
)

PARTNERS = [
    {"email": PARTNER_1, "name": f"Fondation Kivu Avenir {EXAMPLE}", "kind": "FONDATION"},
    {"email": PARTNER_2, "name": f"Minerais du Katanga SA {EXAMPLE}", "kind": "ENTREPRISE"},
    {"email": PARTNER_3, "name": f"Banque Lualaba Développement {EXAMPLE}", "kind": "INSTITUTION"},
]
CONVENTION_REFS = ("EX-CONV-2026-01", "EX-CONV-2026-02", "EX-CONV-2026-03")
FOLLOWUP_ORIGIN = "FOLLOWUP_TRANCHE"


def all_emails() -> list[str]:
    return [email for email, _, _ in ACCOUNTS]


def _ensure(email: str, name: str, role: str) -> User:
    user, _ = ensure_user(email, name, role, demo_password())
    if not user.mfa_enabled:
        user.mfa_secret_encrypted = encrypt_text(DEMO_TOTP_SECRETS[email])
        user.mfa_enabled = True
        user.save(update_fields=["mfa_secret_encrypted", "mfa_enabled", "updated_at"])
    return user


def _auth(user: User, role: str) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=[role], mfa_verified=True)


def _rates(admin) -> None:
    from tco.models import ExchangeRate, RateSource

    for month, rate in ((4, "2790"), (5, "2800"), (6, "2810"), (7, "2825"), (8, "2830"), (9, "2840"), (10, "2845")):
        day = datetime.date(2026, month, 1)
        if not ExchangeRate.objects.filter(date=day, source=RateSource.BCC_MANUAL).exists():
            ExchangeRate.objects.create(date=day, rate=Decimal(rate), source=RateSource.BCC_MANUAL, note=RATE_NOTE, entered_by=admin)


def _pdf(user, name: str, title: str):
    return upload_scanned(make_pdf(f"{title} {EXAMPLE}", ["Pièce fictive de démonstration du module financier."]), name, user.id, "CONFIDENTIAL")


def seed_finance(admin, log) -> None:
    from finance import services, sync
    from finance.accounting.demo import DemoConnector
    from finance.models import Convention, Expense, FinanceProject, PartnerMember, ProjectAssignment, SyncRun

    log("Seed: transparence financière (partenaires, conventions, circuit de la dépense, données EXEMPLE)...")
    users = {email: _ensure(email, name, role) for email, name, role in ACCOUNTS}
    for p in PARTNERS:
        PartnerProfile.objects.get_or_create(user=users[p["email"]], defaults={"organization_name": p["name"], "type": p["kind"]})
    _rates(admin)
    if Convention.objects.filter(reference=CONVENTION_REFS[0]).exists():
        log("  -> déjà présent (opérations en ajout seul, conservées)")
        return

    manager = _auth(users[FINANCE_MANAGER], "FINANCE_MANAGER")
    payer = _auth(users[PAYMENTS_OFFICER], "FINANCE_MANAGER")
    pm1 = _auth(users[PROJECT_MANAGER_1], "PROJECT_MANAGER")
    pm2 = _auth(users[PROJECT_MANAGER_2], "PROJECT_MANAGER")
    validator = _auth(users[VALIDATOR], "FINANCE_VALIDATOR")
    coordinator = _auth(users[COORDINATOR], "COORDINATOR")

    # --- Referentiels -----------------------------------------------------------------------------------
    partners = [services.create_partner(coordinator, name=p["name"], kind=p["kind"], is_example=True) for p in PARTNERS]
    accounts = {
        a["code"]: services.create_account(coordinator, {**a, "is_example": True})
        for a in (
            {
                "code": "EX-BQ-USD",
                "name": f"Compte bancaire dédié USD {EXAMPLE}",
                "kind": "BANK",
                "institution": "Banque fictive",
                "number_masked": "•••• 4521",
                "currency": "USD",
                "syscohada_account": "5211",
            },
            {
                "code": "EX-BQ-CDF",
                "name": f"Compte bancaire CDF {EXAMPLE}",
                "kind": "BANK",
                "institution": "Banque fictive",
                "number_masked": "•••• 7730",
                "currency": "CDF",
                "syscohada_account": "5212",
            },
            {
                "code": "EX-MM-USD",
                "name": f"Compte Mobile Money {EXAMPLE}",
                "kind": "MOBILE_MONEY",
                "institution": "Opérateur fictif",
                "number_masked": "•••• 0099",
                "currency": "USD",
                "syscohada_account": "5215",
            },
            {"code": "EX-CAISSE", "name": f"Caisse de l'Incubateur {EXAMPLE}", "kind": "CASH", "currency": "USD", "syscohada_account": "571"},
        )
    }
    from guichets.models import Guichet

    atrc = Guichet.objects.filter(code="GCL-ATRC").first()
    p1 = services.create_project(
        coordinator,
        code="EX-PRJ-01",
        name=f"Micro-assurance récolte : projet de recherche {EXAMPLE}",
        dispositif_code="MEMOIRE_PROJET",
        kind="RESEARCH",
        guichet_id=atrc.id if atrc else None,
        is_example=True,
    )
    p2 = services.create_project(
        coordinator, code="EX-PRJ-02", name=f"Cohorte MPME Lubumbashi {EXAMPLE}", dispositif_code="PARCOURS_PME", kind="COHORT", is_example=True
    )
    services.assign_project(coordinator, user_id=users[PROJECT_MANAGER_1].id, project_id=p1.id)
    services.assign_project(coordinator, user_id=users[PROJECT_MANAGER_2].id, project_id=p2.id)
    now = timezone.now()
    services.grant_auditor_access(
        coordinator,
        user_id=users[AUDITOR].id,
        valid_from=now - datetime.timedelta(days=1),
        valid_until=now + datetime.timedelta(days=180),
        note="Mission d'audit fictive",
    )

    specs = [
        {
            "reference": CONVENTION_REFS[0],
            "title": f"Appui au Mémoire-projet d'entreprise {EXAMPLE}",
            "total_amount": "50000",
            "currency": "USD",
            "access_level": 1,
            "account": "EX-BQ-USD",
            "dispositifs": ["MEMOIRE_PROJET", "PARCOURS_PME"],
            "instalments": [("2026-05-01", "25000"), ("2026-08-01", "15000"), ("2027-01-15", "10000")],
            "lines": [
                ("L01", "Bourses d'amorçage", "Bourses et encadrement", "MEMOIRE_PROJET", p1, "BOURSE", "20000"),
                ("L02", "Expérimentations et analyses", "Recherche et expérimentation", "MEMOIRE_PROJET", p1, "ANALYSES", "9000"),
                ("L03", "Jury Spécial et Bootcamp", "Évaluation et renforcement", "MEMOIRE_PROJET", None, "JURY_BOOTCAMP", "6000"),
                ("L04", "Diagnostics MPME", "Accompagnement des MPME", "PARCOURS_PME", p2, "DIAGNOSTIC_PME", "9500"),
                ("L05", "Frais de gestion de l'Incubateur", "Frais de gestion", "TRANSVERSAL", None, "FRAIS_GESTION", "3500"),
            ],
        },
        {
            "reference": CONVENTION_REFS[1],
            "title": f"Programme conjoint recherche et MPME {EXAMPLE}",
            "total_amount": "80000",
            "currency": "USD",
            "access_level": 2,
            "account": "EX-BQ-USD",
            "dispositifs": ["MEMOIRE_PROJET", "PARCOURS_PME"],
            "instalments": [("2026-06-01", "40000"), ("2026-09-15", "25000"), ("2027-02-01", "15000")],
            "lines": [
                ("L01", "Bourses d'amorçage", "Bourses et encadrement", "MEMOIRE_PROJET", p1, "BOURSE", "30000"),
                ("L02", "Indemnités d'encadrement", "Bourses et encadrement", "MEMOIRE_PROJET", p1, "ENCADREMENT", "8000"),
                ("L03", "Diagnostics MPME", "Accompagnement des MPME", "PARCOURS_PME", p2, "DIAGNOSTIC_PME", "18000"),
                ("L04", "Formations et mise à niveau", "Accompagnement des MPME", "PARCOURS_PME", p2, "FORMATION", "15000"),
                ("L05", "Frais de gestion de l'Incubateur", "Frais de gestion", "TRANSVERSAL", None, "FRAIS_GESTION", "5600"),
            ],
        },
        {
            "reference": CONVENTION_REFS[2],
            "title": f"Mise à niveau des MPME fournisseurs {EXAMPLE}",
            "total_amount": "150000000",
            "currency": "CDF",
            "access_level": 3,
            "account": "EX-BQ-CDF",
            "dispositifs": ["PARCOURS_PME"],
            "instalments": [("2026-07-01", "60000000"), ("2026-12-01", "90000000")],
            "lines": [
                ("L01", "Formations MPME", "Accompagnement des MPME", "PARCOURS_PME", p2, "FORMATION", "60000000"),
                ("L02", "Attestation GCL et référencement", "Accompagnement des MPME", "PARCOURS_PME", p2, "ATTESTATION", "30000000"),
                ("L03", "Déplacements", "Fonctionnement", "PARCOURS_PME", None, "DEPLACEMENT", "20000000"),
                ("L04", "Frais de gestion de l'Incubateur", "Frais de gestion", "TRANSVERSAL", None, "FRAIS_GESTION", "9800000"),
            ],
        },
    ]
    conventions = []
    for partner, spec in zip(partners, specs, strict=True):
        c = services.create_convention(
            coordinator,
            {
                "partner_id": partner.id,
                "reference": spec["reference"],
                "title": spec["title"],
                "analytic_code": spec["reference"].replace("EX-CONV-", "SRC-"),
                "signed_on": datetime.date(2026, 4, 15),
                "start_date": datetime.date(2026, 5, 1),
                "end_date": datetime.date(2027, 12, 31),
                "total_amount": spec["total_amount"],
                "currency": spec["currency"],
                "access_level": spec["access_level"],
                "dispositifs": spec["dispositifs"],
                "dedicated_account_id": accounts[spec["account"]].id,
                "financial_contact": "Gestion financière de l'Incubateur",
                "is_example": True,
                "instalments": [
                    {"due_date": datetime.date.fromisoformat(d), "amount": a, "label": "Versement prévu"} for d, a in spec["instalments"]
                ],
            },
        )
        version = services.create_budget_version(
            manager,
            c.id,
            reason="Budget validé avec le partenaire (EXEMPLE)",
            lines=[
                {
                    "code": code,
                    "label": label,
                    "rubrique": rub,
                    "dispositif": disp,
                    "project_id": proj.id if proj else None,
                    "nature": nat,
                    "amount": amount,
                }
                for code, label, rub, disp, proj, nat, amount in spec["lines"]
            ],
        )
        services.activate_budget_version(coordinator, version.id)
        conventions.append(c)
    for partner, p in zip(partners, PARTNERS, strict=True):
        services.add_partner_member(
            coordinator, partner_id=partner.id, user_id=users[p["email"]].id, function="Chargé de suivi de la convention"
        )
    c1, c2, c3 = conventions

    def line(c, code):
        return c.budget_lines.get(code=code)

    services.set_payment_route(coordinator, origin=FOLLOWUP_ORIGIN, project_ref="", budget_line_id=line(c2, "L01").id, nature_code="BOURSE")

    # --- Recettes ---------------------------------------------------------------------------------------
    proof = _pdf(users[FINANCE_MANAGER], "avis-de-credit-exemple.pdf", "Avis de crédit bancaire")
    for c, account, day, amount, cur in (
        (c1, "EX-BQ-USD", "2026-05-10", "25000", "USD"),
        (c1, "EX-BQ-USD", "2026-08-12", "15000", "USD"),
        (c2, "EX-BQ-USD", "2026-06-03", "40000", "USD"),
        (c2, "EX-MM-USD", "2026-09-18", "25000", "USD"),
        (c3, "EX-BQ-CDF", "2026-07-02", "60000000", "CDF"),
    ):
        services.record_receipt(
            manager,
            convention_id=c.id,
            account_id=accounts[account].id,
            received_on=datetime.date.fromisoformat(day),
            amount=amount,
            currency=cur,
            label=f"Versement du partenaire {EXAMPLE}",
            payer_reference=f"VIR-{day}",
            proof_document_id=proof.id,
            is_example=True,
        )

    # --- Circuit de la depense : chaque etape ----------------------------------------------------------
    def commit(auth, c, code, label, amount, day, cur=None, means="VIREMENT", offers=None):
        e = services.commit_expense(
            auth,
            budget_line_id=line(c, code).id,
            label=f"{label} {EXAMPLE}",
            amount=amount,
            currency=cur or c.currency,
            payment_means=means,
            competition_offers=offers,
            beneficiary_label="Fournisseur fictif",
            operation_date=datetime.date.fromisoformat(day),
            is_example=True,
        )
        # Date d'engagement de l'exemple (la depense est encore « engagee », donc modifiable par la base).
        Expense.objects.filter(id=e.id).update(committed_at=timezone.make_aware(datetime.datetime.fromisoformat(f"{day}T10:00:00")))
        return e

    def attach(auth, user, e, kind="FACTURE"):
        services.attach_document(auth, e.id, document_id=_pdf(user, f"{kind.lower()}-{e.reference}.pdf", f"{kind} {e.reference}").id, kind=kind)

    def approve(auth, e):
        services.validate_expense(auth, e.id, decision="APPROVE", no_conflict_declared=True, comment="Conforme (EXEMPLE).")

    def pay(e, day, means="VIREMENT", account="EX-BQ-USD"):
        services.pay_expense(
            payer, e.id, paid_on=datetime.date.fromisoformat(day), means=means, account_id=accounts[account].id, reference=f"PAY-{e.reference}"
        )

    u = users
    # Engagee, sans piece (pieces manquantes) : chef de projet 1.
    commit(pm1, c2, "L02", "Indemnité d'encadrement, mois de septembre", "800", "2026-10-02")
    # A contresigner (au-dela du seuil de double signature) : mise en concurrence documentee.
    e2 = commit(manager, c2, "L04", "Session de formation qualité ISO", "6500", "2026-09-20", offers=3)
    attach(manager, u[FINANCE_MANAGER], e2, "MISE_EN_CONCURRENCE")
    attach(manager, u[FINANCE_MANAGER], e2, "CONTRAT")
    approve(validator, e2)
    # Validee, en attente de paiement : chef de projet 2.
    e3 = commit(pm2, c2, "L03", "Diagnostic IVP-MPME de cinq entreprises", "2000", "2026-09-05")
    attach(pm2, u[PROJECT_MANAGER_2], e3)
    approve(validator, e3)
    # Payee (bourse : agregee pour le partenaire).
    e4 = commit(manager, c2, "L01", "Bourse d'amorçage, tranche 1", "1500", "2026-07-08", means="MOBILE_MONEY")
    attach(manager, u[FINANCE_MANAGER], e4, "ETAT_PAIEMENT")
    approve(validator, e4)
    pay(e4, "2026-07-15", "MOBILE_MONEY", "EX-MM-USD")
    # Payee au-dela du seuil : validateur puis direction.
    e5 = commit(manager, c2, "L04", "Programme de mise à niveau fournisseurs", "7000", "2026-08-01", offers=4)
    attach(manager, u[FINANCE_MANAGER], e5, "MISE_EN_CONCURRENCE")
    attach(manager, u[FINANCE_MANAGER], e5)
    approve(validator, e5)
    approve(coordinator, e5)
    pay(e5, "2026-08-20")
    # Rejetee.
    e6 = commit(pm1, c2, "L02", "Déplacement non prévu au plan", "450", "2026-08-25")
    services.validate_expense(validator, e6.id, decision="REJECT", no_conflict_declared=True, comment="Hors plan de travail validé.")
    # Payee puis contre-passee (erreur de beneficiaire).
    e7 = commit(manager, c1, "L03", "Location de salle, Jury Spécial", "300", "2026-07-20")
    attach(manager, u[FINANCE_MANAGER], e7)
    approve(validator, e7)
    pay(e7, "2026-07-22")
    services.reverse_payment(payer, e7.id, reason="Paiement adressé au mauvais prestataire (EXEMPLE) : contre-passation.")
    # Convention 1 (niveau 1) et convention 3 (CDF) : quelques paiements.
    for c, code, label, amount, day, kind, means, acc in (
        (c1, "L01", "Bourse d'amorçage, tranche 1", "2000", "2026-06-10", "ETAT_PAIEMENT", "MOBILE_MONEY", "EX-MM-USD"),
        (c1, "L02", "Analyses de sol en laboratoire", "2400", "2026-07-05", "FACTURE", "VIREMENT", "EX-BQ-USD"),
        (c1, "L04", "Diagnostic MPME, vague 1", "2400", "2026-09-10", "FACTURE", "VIREMENT", "EX-BQ-USD"),
        (c3, "L01", "Formation gestion financière des MPME", "4500000", "2026-08-05", "FACTURE", "VIREMENT", "EX-BQ-CDF"),
        (c3, "L03", "Missions terrain Kolwezi", "1200000", "2026-09-12", "ETAT_PAIEMENT", "VIREMENT", "EX-BQ-CDF"),
    ):
        e = commit(manager, c, code, label, amount, day, means=means)
        attach(manager, u[FINANCE_MANAGER], e, kind)
        approve(validator, e)
        pay(e, (datetime.date.fromisoformat(day) + datetime.timedelta(days=5)).isoformat(), means, acc)

    # --- Reaffectations : une appliquee (sous le seuil), une en attente de l'accord du partenaire ---------
    services.request_reallocation(
        manager,
        c1.id,
        from_line_id=line(c1, "L03").id,
        to_line_id=line(c1, "L02").id,
        amount="200",
        reason="Analyses complémentaires (EXEMPLE).",
    )
    services.request_reallocation(
        manager,
        c2.id,
        from_line_id=line(c2, "L05").id,
        to_line_id=line(c2, "L03").id,
        amount="1000",
        reason="Diagnostics supplémentaires demandés (EXEMPLE).",
    )

    # --- Logiciel comptable : synchronisation et concordance (connecteur de demonstration) --------------
    if not SyncRun.objects.exists():
        sync.run_sync(trigger="SEED", connector=DemoConnector())
        sync.run_concordance(connector=DemoConnector())
    log(
        f"  -> {len(conventions)} conventions EXEMPLE, {FinanceProject.objects.filter(is_example=True).count()} projets, "
        f"{Expense.objects.filter(is_example=True).count()} dépenses, {PartnerMember.objects.count()} accès partenaires, "
        f"{ProjectAssignment.objects.count()} affectations ; comptes : {', '.join(all_emails())}"
    )
