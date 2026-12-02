"""
Seed de demonstration du Registre GCL de la propriete reelle des MPME (dossier v7.5, Partie F).

Donnees FICTIVES, marquees « EXEMPLE » (entreprises `is_example`, personnes suffixees « (EXEMPLE) ») : jamais de
donnee reelle en demonstration ni en preproduction (Partie F §11). Un dossier a chaque statut du cycle de vie :

- Atelier Mecanique Tshikala (MPME du Parcours) : « Decision notifiee — Verifiee » (son dossier d'Attestation GCL
  peut donc etre prepare par le seed du Parcours MPME, lance APRES celui-ci) ;
- Transports Kayembe & Fils : « En instruction » ; Mbuyu Securite & Gardiennage : « En attente » (pieces demandees) ;
- Kanyama Equipements : « Brouillon » ;
- Pecheries du Lac Tumba (EXEMPLE) : structure de l'Annexe 4 du reglement, « Proposition de decision » (Verifiee avec
  reserves) ; Boulangerie Lisanga (EXEMPLE) : « Depose » ; Imprimerie du Kasai (EXEMPLE) : « Incomplet » ;
  Agro-Mayombe (EXEMPLE) : participation de GCL Group SAS, « Non verifiee » puis « En recours ».

Comptes internes avec double authentification (secrets TOTP documentes dans
docs/technical-guide/19-registre-propriete-reelle.md, valables pour ces comptes FICTIFS seulement). Tout passe par les
vrais services (journal chaine, stockage chiffre, controles) ; les codes de signature sont emis par le vrai module
OTP vers un numero fictif ; aucun courriel n'est envoye. Idempotent : une entreprise deja inscrite n'est pas reseedee.
"""

import uuid
from unittest import mock

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings

from accounts.models import User
from core.crypto import encrypt_text
from core.demo.runtime import demo_password, ensure_user, make_pdf
from core.permissions import AuthContext

AGENT = "registre.agent@gcl.demo.cd"
AGENT2 = "registre.agent2@gcl.demo.cd"
MANAGER = "registre.responsable@gcl.demo.cd"
MANAGER2 = "registre.responsable2@gcl.demo.cd"
COMMITTEE = "registre.comite@gcl.demo.cd"
INTERNAL = (
    (AGENT, "Agent de la Cellule de vérification (démonstration)", "REGISTRY_AGENT", "GCLDEMOREGISTREAGENTAAAAAAAAAAAA"),
    (AGENT2, "Agent de la Cellule, second (démonstration)", "REGISTRY_AGENT", "GCLDEMOREGISTREAGENTDEUXAAAAAAAA"),
    (MANAGER, "Responsable du Registre (démonstration)", "REGISTRY_MANAGER", "GCLDEMOREGISTRERESPONSABLEAAAAAA"),
    (MANAGER2, "Responsable du Registre, suppléant (démonstration)", "REGISTRY_MANAGER", "GCLDEMOREGISTRERESPONSABLEDEUXAA"),
    (COMMITTEE, "Membre du Comité de recours (démonstration)", "APPEALS_COMMITTEE", "GCLDEMOREGISTRECOMITEAAAAAAAAAAA"),
)
EXTRA_SMES = (
    ("lac-tumba@registre.demo.cd", "Pêcheries du Lac Tumba (EXEMPLE) SARL"),
    ("lisanga@registre.demo.cd", "Boulangerie Lisanga (EXEMPLE) SARL"),
    ("kasai-imprimerie@registre.demo.cd", "Imprimerie du Kasaï (EXEMPLE) SARL"),
    ("agro-mayombe@registre.demo.cd", "Agro-Mayombe (EXEMPLE) SA"),
)
DEMO_PHONE = "+243990000000"


def all_emails() -> list[str]:
    return [e for e, *_ in INTERNAL] + [e for e, _ in EXTRA_SMES]


def _auth(user: User) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=list(user.roles.values_list("role", flat=True)), mfa_verified=True)


def _internal_user(email, name, role, secret) -> User:
    user, _ = ensure_user(email, name, role, demo_password())
    if not user.mfa_enabled:
        user.mfa_secret_encrypted = encrypt_text(secret)
        user.mfa_enabled = True
        user.save(update_fields=["mfa_secret_encrypted", "mfa_enabled", "updated_at"])
    return user


def _person(last, first, nationalities, **extra) -> dict:
    return {
        "id": str(uuid.uuid4()),
        "last_name": f"{last} (EXEMPLE)",
        "first_name": first,
        "birth_date": "1978-05-12",
        "birth_place": "Kinshasa",
        "nationalities": nationalities,
        "address": "Adresse fictive (EXEMPLE), Kinshasa",
        "id_document_type": "Passeport",
        "id_document_number": f"EX{uuid.uuid4().hex[:8].upper()}",
        "id_document_expiry": "2031-12-31",
        "function": extra.pop("function", "Associé"),
        "interests": ["CAPITAL", "VOTES"],
        "beneficial_owner_since": "2021-03-01",
        "is_pep": False,
        "phone": DEMO_PHONE,
        **extra,
    }


def _company(name: str, rccm: str, activity: str, employees=(10, 9)) -> dict:
    return {
        "name": name,
        "legal_form": "SARL",
        "rccm": rccm,
        "id_nat": "01-000-N00000X",
        "tax_number": "A0000000X",
        "head_office": "Siège fictif (EXEMPLE), Kinshasa",
        "main_activity": activity,
        "employees_total": employees[0],
        "employees_congolese": employees[1],
        "share_capital": "10000",
        "capital_currency": "USD",
        "legal_rep_name": "Représentant légal (EXEMPLE)",
        "legal_rep_function": "Gérant",
        "legal_rep_phone": DEMO_PHONE,
        "legal_rep_email": "representant@registre.demo.cd",
    }


def _simple(persons_shares: list[tuple[dict, str]]) -> callable:
    def build(subject):
        return {
            "entities": [],
            "persons": [p for p, _ in persons_shares],
            "holdings": [{"holder_id": p["id"], "held_id": subject, "capital_pct": s, "votes_pct": s} for p, s in persons_shares],
        }

    return build


def _annex4(subject):
    y = str(uuid.uuid4())
    a, b, c, d = (
        _person("Mme A", "Exemple", ["CD"]),
        _person("M. B", "Exemple", ["CD"]),
        _person("M. C", "Exemple", ["FR"]),
        _person("M. D", "Exemple", ["BE"]),
    )
    return {
        "entities": [{"id": y, "name": "Société Y (EXEMPLE) SARL", "country": "CD", "registration_number": "CD/KNG/RCCM/20-B-00999"}],
        "persons": [a, b, c, d],
        "holdings": [
            {"holder_id": a["id"], "held_id": subject, "capital_pct": "40", "votes_pct": "40"},
            {"holder_id": y, "held_id": subject, "capital_pct": "35", "votes_pct": "35"},
            {"holder_id": d["id"], "held_id": subject, "capital_pct": "25", "votes_pct": "25"},
            {"holder_id": b["id"], "held_id": y, "capital_pct": "60", "votes_pct": "60"},
            {"holder_id": c["id"], "held_id": y, "capital_pct": "40", "votes_pct": "40"},
        ],
    }


def _pdf_upload(kind: str) -> SimpleUploadedFile:
    return SimpleUploadedFile(
        f"{kind.lower()}-exemple.pdf", make_pdf(f"Pièce fictive {kind} (EXEMPLE)", ["Document fictif de démonstration, Registre GCL."])
    )


def _draft(owner: User, name: str, rccm: str, sector: str, activity: str, build, *, answers=None, employees=None, stop="DEPOSEE"):
    from ownership_registry import controls, otp, services
    from ownership_registry.models import Declaration, TextCode

    auth = _auth(owner)
    declaration = services.create_declaration(auth, "INITIALE")
    from ownership_registry.models import RegistryCompany

    RegistryCompany.objects.filter(id=declaration.company_id).update(is_example=True)
    subject = str(declaration.entities.get(is_subject=True).id)
    structure = build(subject)
    data = {
        "company": _company(name, rccm, activity),
        "sector_code": sector,
        "structure": structure,
        "answers": answers or {"hasOtherControl": False, "gclGroupParticipation": False, "olderThanOneYear": True},
        "dividends": [
            {"fiscal_year": 2023, "distributed": False, "no_distribution_reason": "REINVESTISSEMENT"},
            {"fiscal_year": 2024, "distributed": False, "no_distribution_reason": "REINVESTISSEMENT"},
            {
                "fiscal_year": 2025,
                "distributed": True,
                "total_amount": "5000",
                "congolese_amount": "5000",
                "currency": "USD",
                "paid_in_rdc_accounts": True,
            },
        ],
    }
    if employees:
        data["employees"] = employees(structure)
    services.update_declaration(auth, declaration.id, data)
    if stop == "BROUILLON":
        return declaration
    declaration = Declaration.objects.get(id=declaration.id)
    for piece in controls.evaluate(declaration)["required_pieces"]:
        if not piece["provided"]:
            services.add_piece(
                auth,
                declaration.id,
                _pdf_upload(piece["kind"]),
                piece["kind"],
                person_id=piece["person_id"],
                entity_id=piece["entity_id"],
                fiscal_year=piece["fiscal_year"],
            )
    with override_settings(SMS_DEMO_ECHO=True):
        consent_text = services.params.active_text(TextCode.CONSENTEMENT)
        for link in services.send_consent_links(auth, declaration.id):
            token = link["demo_link"].rsplit("/", 1)[-1]
            row = services.consent_link(token)
            code = otp.send(f"consent:{row.id}", "SMS", DEMO_PHONE)["demo_code"]
            services.consent_sign(token, code, consent_text.id)
        # Code envoye par le vrai service au telephone du representant legal declare en section A (numero fictif).
        code = services.request_declarant_code(auth, declaration.id, "SMS")["demo_code"]
        services.sign_declaration(auth, declaration.id, code, services.params.active_text(TextCode.DECLARATION).id)
    services.deposit(auth, declaration.id)
    return Declaration.objects.get(id=declaration.id)


def _instruct(declaration, agent, manager):
    from ownership_registry import services

    services.assign(_auth(manager), declaration.id, agent.id)
    services.confirm_no_conflict(_auth(agent), declaration.id)
    services.admissibility(_auth(agent), declaration.id, "RECEVABLE", [])


def _review(declaration, agent):
    from ownership_registry import services
    from ownership_registry.models import Piece

    auth = _auth(agent)
    for piece in Piece.objects.filter(declaration=declaration):
        services.set_piece_control(auth, piece.id, "CONFORME", "Pièce conforme (EXEMPLE).")
    checks = [
        {"code": c.signal_id, "checked": c.checked, "appreciation": "Explication de l'entreprise vérifiée (EXEMPLE)." if c.checked else ""}
        for c in declaration.signal_checks.all()
    ]
    services.update_signals(auth, declaration.id, checks)
    services.update_instruction(
        auth, declaration.id, {"interview_report": "Entretien avec les bénéficiaires effectifs congolais : rôle réel confirmé (EXEMPLE)."}
    )


def seed_ownership_registry(admin, log) -> None:
    from ownership_registry import notify, services
    from ownership_registry.models import RegistryCompany

    if not getattr(settings, "OWNERSHIP_REGISTRY_ENABLED", False):
        log("Seed: Registre de la propriété réelle ignoré (module fermé : OWNERSHIP_REGISTRY_ENABLED=false).")
        return
    log("Seed: Registre GCL de la propriété réelle (données fictives « EXEMPLE », un dossier à chaque statut)...")
    users = {email: _internal_user(email, name, role, secret) for email, name, role, secret in INTERNAL}
    from ownership_registry.models import AgentProfile

    AgentProfile.objects.update_or_create(user=users[AGENT], defaults={"independent_of_investments": True})
    AgentProfile.objects.get_or_create(user=users[AGENT2])
    agent, agent2, manager, manager2, committee = (users[e] for e in (AGENT, AGENT2, MANAGER, MANAGER2, COMMITTEE))
    smes = {}
    from core.demo import arbitrage_data

    for spec in arbitrage_data.SMES:
        smes[spec["entity"]["name"]] = User.objects.filter(email=spec["email"]).first()
    for email, name in EXTRA_SMES:
        smes[name] = ensure_user(email, name, "SME", demo_password(), phone=DEMO_PHONE)[0]
    smes = {k: v for k, v in smes.items() if v}

    def todo(name):
        user = smes.get(name)
        return user if user and not RegistryCompany.objects.filter(owner=user).exists() else None

    with mock.patch.object(notify, "to_address", lambda *_a, **_k: None):
        # Verifiee : Atelier Mecanique Tshikala (associes congolais, un salarie actionnaire a 5 %).
        if owner := todo("Atelier Mecanique Tshikala SARL"):
            albert, epouse, salarie = (
                _person("Tshikala Mbayo", "Albert", ["CD"], function="Gérant", is_effective_manager=True),
                _person("Tshikala", "Marie", ["CD"]),
                _person("Ilunga", "Joseph", ["CD"], function="Chef d'atelier"),
            )
            d = _draft(
                owner,
                "Atelier Mecanique Tshikala SARL",
                "CD/LSH/RCCM/19-B-04521",
                "INDUSTRIE_ARTISANALE",
                "Maintenance d'engins miniers et chaudronnerie",
                _simple([(albert, "70"), (epouse, "25"), (salarie, "5")]),
                employees=lambda s: [
                    {
                        "person_id": salarie["id"],
                        "full_name": "Joseph Ilunga (EXEMPLE)",
                        "function": "Chef d'atelier",
                        "nationalities": ["CD"],
                        "capital_pct": "5",
                    }
                ],
            )
            _instruct(d, agent, manager)
            _review(d, agent)
            services.propose(
                _auth(agent), d.id, "VERIFIEE", "Déclaration complète et cohérente avec les pièces ; aucun signal non expliqué (EXEMPLE)."
            )
            services.confirm_no_conflict(_auth(manager), d.id)
            services.validate(_auth(manager), d.id, True, "Proposition validée (EXEMPLE).")
            log("  -> Tshikala : déclaration « Vérifiée »")
        # En instruction : Transports Kayembe & Fils.
        if owner := todo("Transports Kayembe & Fils SARL"):
            d = _draft(
                owner,
                "Transports Kayembe & Fils SARL",
                "CD/LSH/RCCM/18-B-02210",
                "TRANSPORT_TERRESTRE",
                "Transport, levage et maintenance légère",
                _simple(
                    [(_person("Kayembe", "Félix", ["CD"], is_effective_manager=True), "80"), (_person("Kayembe", "Ruth", ["CD", "BE"]), "20")]
                ),
            )
            _instruct(d, agent, manager)
            log("  -> Kayembe : « En instruction » (double nationalité signalée)")
        # En attente : Mbuyu Securite & Gardiennage (pieces demandees, delai suspendu).
        if owner := todo("Mbuyu Securite & Gardiennage SARL"):
            d = _draft(
                owner,
                "Mbuyu Securite & Gardiennage SARL",
                "CD/LSH/RCCM/17-B-01987",
                "COMMERCE",
                "Gardiennage de sites miniers",
                _simple(
                    [
                        (
                            _person("Mbuyu", "Jean", ["CD"], is_pep=True, pep_function="Ancien conseiller provincial", pep_period="2019-2023"),
                            "60",
                        ),
                        (_person("Silva", "Rui", ["PT"]), "40"),
                    ]
                ),
            )
            _instruct(d, agent, manager)
            services.request_info(
                _auth(agent),
                d.id,
                "PIECES",
                "Transmettez les relevés bancaires prouvant le versement des dividendes 2025 en RDC (EXEMPLE).",
                None,
            )
            log("  -> Mbuyu : « En attente » (PPE, pièces demandées)")
        # Brouillon : Kanyama Equipements.
        if owner := todo("Kanyama Equipements Industriels SARL"):
            _draft(
                owner,
                "Kanyama Equipements Industriels SARL",
                "CD/KNG/RCCM/21-B-07001",
                "COMMERCE",
                "Fourniture d'équipements industriels",
                _simple([(_person("Kanyama", "Paul", ["CD"]), "100")]),
                stop="BROUILLON",
            )
            log("  -> Kanyama : « Brouillon »")
        # Proposition de decision : structure de l'Annexe 4 (75 % / 61 % / 0 %).
        if owner := todo("Pêcheries du Lac Tumba (EXEMPLE) SARL"):
            d = _draft(
                owner,
                "Pêcheries du Lac Tumba (EXEMPLE) SARL",
                "CD/MBK/RCCM/22-B-00420",
                "FORET_PECHE_ELEVAGE",
                "Pêche et transformation de poisson",
                _annex4,
            )
            _instruct(d, agent2, manager)
            _review(d, agent2)
            services.propose(
                _auth(agent2),
                d.id,
                "VERIFIEE_RESERVES",
                "Indicateurs 1 et 2 atteints ; part des travailleurs congolais à 0,00 % (EXEMPLE).",
                "Ouvrir 5 % du capital aux salariés congolais.",
                services.add_years(services.today(), 1),
            )
            log("  -> Lac Tumba : « Proposition de décision » (cas de l'Annexe 4)")
        # Depose.
        if owner := todo("Boulangerie Lisanga (EXEMPLE) SARL"):
            _draft(
                owner,
                "Boulangerie Lisanga (EXEMPLE) SARL",
                "CD/KNG/RCCM/24-B-01111",
                "AGROALIMENTAIRE",
                "Boulangerie et pâtisserie",
                _simple([(_person("Lisanga", "Grâce", ["CD"]), "100")]),
            )
            log("  -> Lisanga : « Déposé »")
        # Incomplet.
        if owner := todo("Imprimerie du Kasaï (EXEMPLE) SARL"):
            d = _draft(
                owner,
                "Imprimerie du Kasaï (EXEMPLE) SARL",
                "CD/KAN/RCCM/20-B-00777",
                "BOIS_PAPIER",
                "Imprimerie",
                _simple([(_person("Mukendi", "André", ["CD"]), "51"), (_person("Mukendi", "Esther", ["CD"]), "49")]),
            )
            services.assign(_auth(manager), d.id, agent.id)
            services.confirm_no_conflict(_auth(agent), d.id)
            services.admissibility(
                _auth(agent), d.id, "INCOMPLET", ["Extrait RCCM de plus de trois mois : joindre un extrait récent (EXEMPLE)."]
            )
            log("  -> Kasaï : « Incomplet »")
        # Non verifiee puis En recours : Agro-Mayombe, participation de GCL Group SAS (agent sans lien avec les investissements).
        if owner := todo("Agro-Mayombe (EXEMPLE) SA"):
            d = _draft(
                owner,
                "Agro-Mayombe (EXEMPLE) SA",
                "CD/MAT/RCCM/23-B-00321",
                "EXPLOITATION_AGRICOLE",
                "Exploitation agricole (cacao)",
                _gcl_structure,
                answers={"hasOtherControl": False, "gclGroupParticipation": True, "gclGroupPct": "10", "olderThanOneYear": True},
            )
            _instruct(d, agent, manager)
            _review(d, agent)
            services.propose(
                _auth(agent), d.id, "NON_VERIFIEE", "Le rôle réel de l'associée congolaise n'a pas pu être établi lors de l'entretien (EXEMPLE)."
            )
            services.confirm_no_conflict(_auth(manager2), d.id)
            services.validate(_auth(manager2), d.id, True, "Proposition validée (EXEMPLE).")
            services.file_appeal(
                _auth(owner),
                d.id,
                "Nous produisons les procès-verbaux d'assemblée attestant la participation de l'associée aux décisions (EXEMPLE).",
            )
            log("  -> Agro-Mayombe : « Non vérifiée » puis « En recours » (participation de GCL Group SAS)")
    log("  -> comptes internes : " + ", ".join(e for e, *_ in INTERNAL) + f" ; Comité de recours : {committee.email}")


def _gcl_structure(subject):
    gcl = str(uuid.uuid4())
    claire, john, gcl_owner = (
        _person("Nsimba", "Claire", ["CD"], is_effective_manager=True),
        _person("Okafor", "John", ["NG"]),
        _person("Associé de GCL Group SAS", "Fictif", ["CD"]),
    )
    return {
        "entities": [
            {"id": gcl, "name": "GCL Group SAS", "country": "CD", "registration_number": "CD/KNG/RCCM/24-B-00001", "is_gcl_group": True}
        ],
        "persons": [claire, john, gcl_owner],
        "holdings": [
            {"holder_id": claire["id"], "held_id": subject, "capital_pct": "60", "votes_pct": "60"},
            {"holder_id": john["id"], "held_id": subject, "capital_pct": "30", "votes_pct": "30"},
            {"holder_id": gcl, "held_id": subject, "capital_pct": "10", "votes_pct": "10"},
            {"holder_id": gcl_owner["id"], "held_id": gcl, "capital_pct": "100", "votes_pct": "100"},
        ],
    }


def reset_ownership_registry(users) -> int:
    """`--reset-demo` : retire les dossiers des comptes de demonstration (le journal chaine, en ajout seul, est conserve)."""
    from ownership_registry import pieces
    from ownership_registry.models import AgentProfile, Piece, RegistryCompany

    companies = RegistryCompany.objects.filter(owner__in=users)
    keys = list(Piece.objects.filter(declaration__company__in=companies, destroyed_at__isnull=True).values_list("bucket", "storage_key"))
    count = companies.count()
    companies.delete()
    AgentProfile.objects.filter(user__in=users).delete()
    for bucket, key in keys:
        try:
            pieces.destroy(bucket, key)
        except Exception:  # noqa: S112 - stockage indisponible : objets chiffres orphelins sans consequence
            continue
    return count
