"""
Seed de demonstration des calculateurs TCO.

- un membre du Jury Special (`jury@gcl.demo.cd`) ;
- un taux BCC saisi « a la main », signale comme taux de demonstration ;
- un dossier soumis par outil, construit a partir des exemples du moteur (ceux des prototypes) :
  * DO, onglet Equipement, par le donneur d'ordre Nzuri Cuivre (soumis) ;
  * MPME, onglet MPME importatrice, par l'Atelier Mecanique Tshikala : soumis, commente par le
    Jury puis renvoye en correction ;
  * ETU, fiche de viabilite (variante « bien »), par le chercheur de demonstration, rattachee a sa
    candidature (donc visible de son centre de recherche) et soumise.

Tout passe par les vrais services (versions, empreintes, signature, notifications, audit).
Idempotent : un dossier deja present (meme porteur, meme intitule) n'est pas rejoue ; apres
`--reset-demo`, la fiche ETU est rattachee a la nouvelle candidature du chercheur. Les dossiers
TCO ne sont jamais supprimes (versions, signatures et decisions en ajout seul).
"""

import datetime
from decimal import Decimal

from django.db import transaction

from accounts.models import User
from applications.models import Application
from core.demo.runtime import demo_password, ensure_user
from core.errors import ConflictError
from core.permissions import AuthContext
from tco import engine, services
from tco.engine.finance import DEFAULT_FINANCES
from tco.models import ExchangeRate, RateSource, ReviewDecision, TcoDossier

JURY = ("jury@gcl.demo.cd", "Me Henriette Mukeba (Jury Spécial)")
DEMO_RATE = Decimal("2850")
DEMO_RATE_NOTE = "Taux de démonstration, à remplacer par le taux BCC du jour"
DEMO_SUFFIX = " (démonstration)"

DOSSIERS = [
    {
        "owner": "dg@nzuri-cuivre.demo.cd",
        "role": "PRINCIPAL",
        "tool": "DO",
        "tab": "equip",
        "title": "Pompes de process 250 kW, usine de Kolwezi" + DEMO_SUFFIX,
        "note": "Trois offres comparées sur sept ans, données de l'exemple du calculateur.",
    },
    {
        "owner": "contact@tshikala-mecanique.demo.cd",
        "role": "SME",
        "tool": "PME",
        "tab": "imp",
        "title": "Revêtements de broyeur : offre d'importation et de localisation" + DEMO_SUFFIX,
        "note": "Argumentaire présenté au client, trajectoire de localisation en trois étapes.",
        "jury_comment": (
            "Les frais de structure (35 %) paraissent élevés pour un importateur établi à Kolwezi : "
            "merci de détailler l'entrepôt et le personnel affectés à ce client."
        ),
        "comment_field": "hypotheses.settings.struct",
        "correction": (
            "Justifiez les frais de structure et précisez le calendrier de la fonderie sous licence (étape 3) "
            "avant un nouvel examen."
        ),
    },
    {
        "owner": "dr.kalombo@recherche.demo.cd",
        "role": "RESEARCHER",
        "tool": "ETU",
        "tab": "etu",
        "variant": "bien",
        "title": "Substitution d'un réactif de flottation importé" + DEMO_SUFFIX,
        "note": "Fiche établie avec le centre de recherche, chiffres de l'entreprise à confirmer.",
        "link_application": True,
    },
]


def all_emails() -> list[str]:
    return [JURY[0]]


def _auth(user: User, role: str) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=[role], guichet_scopes=[], mfa_verified=True)


def _seed_rate(admin: User, log) -> None:
    if ExchangeRate.objects.filter(note=DEMO_RATE_NOTE).exists():
        return
    try:
        services.record_rate(
            date=datetime.date.today(), rate=DEMO_RATE, source=RateSource.BCC_MANUAL, note=DEMO_RATE_NOTE, user_id=admin.id
        )
        log("Seed: taux de change BCC de demonstration...")
    except ConflictError:  # un taux reel a deja ete saisi aujourd'hui : on le garde
        pass


def _researcher_application(user: User) -> Application | None:
    return Application.objects.filter(user=user).order_by("created_at").first()


def seed_tco(admin: User, log) -> None:
    jury, _ = ensure_user(JURY[0], JURY[1], "JURY", demo_password())
    _seed_rate(admin, log)
    pset = services.active_parameter_set()
    params = services.params_of(pset)
    for spec in DOSSIERS:
        owner = User.objects.filter(email=spec["owner"]).first()
        if owner is None:  # seed partiel (--skip-arbitrage) : porteur absent
            continue
        existing = TcoDossier.objects.filter(owner=owner, title=spec["title"]).first()
        if existing is not None:
            if spec.get("link_application") and existing.application_id is None:
                application = _researcher_application(owner)
                if application is not None:
                    existing.application = application
                    existing.save(update_fields=["application", "updated_at"])
            continue
        log(f"Seed: dossier TCO {spec['tool']}/{spec['tab']} de demonstration...")
        auth = _auth(owner, spec["role"])
        with transaction.atomic():
            application = _researcher_application(owner) if spec.get("link_application") else None
            dossier = services.create_dossier(
                auth,
                {
                    "tool": spec["tool"],
                    "tab": spec["tab"],
                    "title": spec["title"],
                    "application_id": application.id if application else None,
                    "hypotheses": engine.example(spec["tool"], spec["tab"], params, spec.get("variant")),
                    "finances": dict(DEFAULT_FINANCES),
                    "currency": "USD",
                    "note": spec["note"],
                },
            )
            services.submit(auth, dossier.id, 1)
            if spec.get("jury_comment"):
                jury_auth = _auth(jury, "JURY")
                services.add_comment(
                    jury_auth, dossier.id, {"body": spec["jury_comment"], "version": 1, "field_path": spec.get("comment_field")}
                )
                services.decide(jury_auth, dossier.id, ReviewDecision.REQUEST_CHANGES, spec["correction"])
