"""
Donnees de demonstration du moteur d'arbitrage, produites par les vrais
services (evaluations saisies, soumises et validees ; IAC calcule sur une
campagne close ; decisions rendues par le moteur ; documents de decision generes).

Chaque etape est idempotente (cle naturelle : email, nom d'entite, grille et
periode, titre de campagne) et s'execute dans sa
propre transaction.
"""
import io
import random
import uuid
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw
from shapely.geometry import Point, shape

from accounts.models import User
from arbitrage import services as arb
from arbitrage.management.commands.load_arbitrage_referentials import FIXTURE, load_referentials
from arbitrage.models import (
    AuditorInvitation,
    Contestation,
    Decision,
    EvaluatedEntity,
    Evaluation,
    EvaluationStatus,
    RseDotation,
)
from collecte import services as col
from collecte.models import Campaign
from core.crypto import sha256_hex
from core.demo import arbitrage_data as data
from core.demo.runtime import demo_password, ensure_user, generate_decision_document_now, scan_now
from core.permissions import AuthContext
from ussd import services as ussd_services

# Espace de noms des identifiants deterministes (formulaires de collecte) : un
# second passage retrouve les memes `client_submission_id`.
DEMO_NAMESPACE = uuid.UUID("6f1d3c52-8a8e-4f5e-9d0b-6b1f7c0de2a1")
USSD_PREFIX = {"KZI": "1", "LKS": "2", "KBV": "3"}
LIVE_STATUSES = [EvaluationStatus.SUBMITTED, EvaluationStatus.UNDER_AUDIT, EvaluationStatus.VALIDATED, EvaluationStatus.CONTESTED]


def _sample_scores(code: str) -> dict[str, Decimal]:
    import json

    grids = json.loads(FIXTURE.read_text(encoding="utf-8"))["grids"]
    grid = next(g for g in grids if g["code"] == code)
    return {c["ref"]: Decimal(str(c["sample_score"])) for p in grid["pillars"] for c in p["criteria"]}


def _auth(user: User, role: str) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=[role], mfa_verified=True)


class ArbitrageSeeder:
    def __init__(self, admin: User, log):
        self.log = log
        self.admin_auth = AuthContext(user_id=str(admin.id), roles=["ADMIN"], mfa_verified=True)
        self.users: dict[str, User] = {}
        self.entities: dict[str, EvaluatedEntity] = {}

    # --- Comptes et entites ----------------------------------------------------------

    def seed_accounts(self) -> None:
        self.log("Seed arbitrage: comptes...")
        password = demo_password()
        self.regulator, _ = ensure_user(data.REGULATOR["email"], data.REGULATOR["full_name"], "REGULATOR", password)
        self.auditor, _ = ensure_user(data.AUDITOR["email"], data.AUDITOR["full_name"], "AUDITOR", password)
        self.surveyors = [ensure_user(s["email"], s["full_name"], "FIELD_SURVEYOR", password)[0] for s in data.SURVEYORS]
        for p in data.PRINCIPALS:
            self.users[p["key"]] = ensure_user(p["email"], p["full_name"], "PRINCIPAL", password)[0]
        for s in data.SMES:
            self.users[s["key"]] = ensure_user(s["email"], s["full_name"], "SME", password)[0]
        self.reg_auth = _auth(self.regulator, "REGULATOR")

    def _entity(self, spec: dict, role: str) -> EvaluatedEntity:
        owner = self.users[spec["key"]]
        entity = EvaluatedEntity.objects.filter(owner=owner, name=spec["entity"]["name"]).first()
        if entity:
            return entity
        with transaction.atomic():
            owner_auth = _auth(owner, role)
            entity = arb.create_entity(owner_auth, dict(spec["entity"]))
            for bo in spec["beneficial_owners"]:
                values = {**bo, "share_percent": Decimal(bo["share_percent"])}
                if spec.get("verified_owners", True):
                    values["verified_at"] = timezone.now()
                arb.add_beneficial_owner(owner_auth, entity.id, values)
        return entity

    # --- Evaluations -------------------------------------------------------------------

    def _evaluation(self, entity: EvaluatedEntity, code: str, author: AuthContext, overrides: dict, comments: dict | None = None):
        """Evaluation saisie, soumise puis validee par le regulateur (sauf si elle existe deja pour la periode)."""
        existing = (
            Evaluation.objects.filter(entity=entity, grid__code=code, period=data.PERIOD, status__in=LIVE_STATUSES)
            .order_by("-created_at")
            .first()
        )
        if existing:
            return existing
        values = {**_sample_scores(code), **{k: Decimal(str(v)) for k, v in overrides.items()}}
        comments = comments or {}
        with transaction.atomic():
            evaluation = arb.create_evaluation(author, entity.id, code, data.PERIOD)
            arb.save_scores(
                author, evaluation.id, {ref: {"score": value, "comment": comments.get(ref, "")} for ref, value in values.items()}
            )
            arb.submit_evaluation(author, evaluation.id)
            return arb.validate_evaluation(self.reg_auth, evaluation.id)

    # --- Donneurs d'ordre ------------------------------------------------------------

    def seed_principal(self, spec: dict) -> None:
        self.log(f"Seed arbitrage: donneur d'ordre {spec['entity']['name']}...")
        entity = self._entity(spec, "PRINCIPAL")
        self.entities[spec["key"]] = entity
        owner_auth = _auth(self.users[spec["key"]], "PRINCIPAL")

        for rse in spec["rse"]:
            if not RseDotation.objects.filter(entity=entity, period=rse["period"]).exists():
                arb.declare_rse(owner_auth, entity.id, dict(rse))

        self._evaluation(entity, "PCL", owner_auth, spec["pcl"], spec.get("pcl_comments"))
        self._evaluation(entity, "IIAC", self.reg_auth, spec["iiac"], spec.get("iiac_comments"))
        self._campaign(entity, spec)
        self._decision(entity, spec)

    def _campaign(self, entity: EvaluatedEntity, spec: dict) -> None:
        c = spec["campaign"]
        campaign = Campaign.objects.filter(entity=entity, title=c["title"]).first()
        if campaign is None:
            with transaction.atomic():
                campaign = self._collect(entity, c)
        if not Evaluation.objects.filter(campaign=campaign).exclude(status=EvaluationStatus.SUPERSEDED).exists():
            with transaction.atomic():
                evaluation = col.compute_iac(self.reg_auth, campaign.id)
                arb.validate_evaluation(self.reg_auth, evaluation.id)

    def _collect(self, entity: EvaluatedEntity, c: dict) -> Campaign:
        """Campagne ouverte, brigades affectees, formulaires synchronises, votes USSD, puis cloture."""
        campaign = col.create_campaign(
            self.admin_auth,
            {
                "entity_id": entity.id,
                "title": c["title"],
                "period": data.PERIOD,
                "territory": c["territory"],
                "polygon": {"type": "Polygon", "coordinates": [c["polygon"]]},
                "chefferies": c["chefferies"],
                "supervisor_organization": c["supervisor_organization"],
            },
        )
        col.set_campaign_status(self.admin_auth, campaign.id, Campaign.Status.OPEN)
        for surveyor in self.surveyors:
            col.assign_surveyor(self.admin_auth, campaign.id, surveyor.id)

        rng = random.Random(f"gcl-demo-{c['code']}")  # noqa: S311 (donnees de demonstration, pas de secret)
        questions = [q["ref"] for q in col.survey_questions()]
        polygon = shape({"type": "Polygon", "coordinates": [c["polygon"]]})
        points: list[tuple[float, float]] = []
        batches: dict[str, list[dict]] = {str(s.id): [] for s in self.surveyors}
        now = timezone.now().replace(microsecond=0)

        def inside_point() -> tuple[float, float]:
            minx, miny, maxx, maxy = polygon.bounds
            while True:
                lon, lat = rng.uniform(minx, maxx), rng.uniform(miny, maxy)
                # Au moins ~50 m entre deux menages : jamais pris pour un doublon de position.
                if polygon.contains(Point(lon, lat)) and all(abs(lon - x) + abs(lat - y) > 0.0005 for x, y in points):
                    points.append((lon, lat))
                    return lon, lat

        def answers() -> dict:
            result = {}
            for ref in questions:
                mean = c["likert_mean"] + c["offsets"].get(ref, 0)
                result[ref] = max(0, min(4, round(rng.gauss(mean, 0.7))))
            return result

        def form(index: int, surveyor: User, *, household: str | None = None, photos: int = 2, accuracy: str = "6.50",
                 outside: bool = False) -> None:
            lon, lat = inside_point()
            if outside:
                lon += 0.35
            chefferie = c["chefferies"][index % len(c["chefferies"])]
            surveyor_auth = _auth(surveyor, "FIELD_SURVEYOR")
            shots = []
            for n in range(photos):
                raw = _photo(rng, f"{c['code']}-{index:04d}-{n}")
                photo = col.upload_photo(surveyor_auth, raw, f"IMG_{c['code']}_{index:04d}_{n + 1}.jpg")
                scan_now(photo.document)
                shots.append(photo)
            item = {
                "client_submission_id": uuid.uuid5(DEMO_NAMESPACE, f"{c['code']}-{index}"),
                "campaign_id": campaign.id,
                "household_id": household or f"{c['code']}-{chefferie[:3].upper()}-{index:04d}",
                "chefferie": chefferie,
                "latitude": f"{lat:.6f}",
                "longitude": f"{lon:.6f}",
                "gps_accuracy_m": accuracy,
                "device_captured_at": now - timedelta(minutes=rng.randint(15, 18 * 60)),
                "answers": answers(),
                "photo_ids": [p.id for p in shots],
                "photo_hashes": sorted(p.original_sha256 for p in shots),
                "informed_consent": True,
            }
            item["content_hash"] = sha256_hex(col.canonical_submission(item))
            batches[str(surveyor.id)].append(item)

        first_household = None
        for index in range(c["households"]):
            surveyor = self.surveyors[index % 2]
            form(index, surveyor)
            if first_household is None:
                first_household = batches[str(surveyor.id)][-1]["household_id"]
        base = c["households"]
        # Quelques formulaires ecartes par la chaine de preuve, avec leur motif.
        form(base, self.surveyors[0], accuracy="23.50")
        form(base + 1, self.surveyors[1], outside=True)
        form(base + 2, self.surveyors[0], household=first_household)
        form(base + 3, self.surveyors[1], photos=1)

        for surveyor in self.surveyors:
            items = batches[str(surveyor.id)]
            for start in range(0, len(items), col.MAX_SYNC_BATCH):
                col.sync_submissions(_auth(surveyor, "FIELD_SURVEYOR"), items[start : start + col.MAX_SYNC_BATCH])

        self._ussd_votes(campaign, c, rng)
        col.set_campaign_status(self.admin_auth, campaign.id, Campaign.Status.CLOSED)
        progress = col.campaign_progress(campaign)
        self.log(
            f"  -> {c['title']} : {progress['households']} menages acceptes, {progress['rejected']} ecartes, "
            f"{progress['ussd']['votes']} votes USSD ({progress['ussd']['favorablePercent']} % favorables)"
        )
        return campaign

    def _ussd_votes(self, campaign: Campaign, c: dict, rng: random.Random) -> None:
        """Votes passes par la vraie machine a etats *404# (numeros fictifs, seule leur empreinte est stockee)."""
        total, favorable = c["ussd"]
        choices = ["1"] * favorable + ["2"] * (total - favorable)
        rng.shuffle(choices)
        for i, choice in enumerate(choices):
            msisdn = f"+24399{USSD_PREFIX[c['code']]}{i:06d}"  # numeros fictifs
            open_campaigns = ussd_services._open_campaigns(campaign.ussd_code)
            prefix = [str(open_campaigns.index(campaign) + 1)] if len(open_campaigns) > 1 else []
            inputs = [*prefix, choice, rng.choice(["1", "2", "3"]), rng.choice(["1", "2"])]
            reply = ussd_services.handle(f"demo-{c['code']}-{i}", msisdn, campaign.ussd_code, "*".join(inputs))
            if not reply.startswith("END Merci"):
                raise RuntimeError(f"Vote USSD de demonstration refuse : {reply}")

    def _decision(self, entity: EvaluatedEntity, spec: dict) -> None:
        decision = Decision.objects.filter(entity=entity, period=data.PERIOD).order_by("-decided_at").first()
        if decision is None:
            decision = arb.render_decision(self.reg_auth, entity.id, data.PERIOD)
            expect = spec["expect"]
            problems = []
            if decision.outcome != expect["outcome"]:
                problems.append(f"issue {decision.outcome} au lieu de {expect['outcome']}")
            if expect["classification"] and decision.classification != expect["classification"]:
                problems.append(f"classe {decision.classification} au lieu de {expect['classification']}")
            if decision.forensic_audit_required != expect["forensic"]:
                problems.append("audit forensic inattendu" if decision.forensic_audit_required else "audit forensic attendu")
            if problems:
                raise RuntimeError(f"Decision de demonstration incoherente pour {entity.name} : {', '.join(problems)}")
            self.log(
                f"  -> Decision {decision.outcome} classe {decision.classification} (LSO {decision.lso_score}, "
                f"IIAC {decision.iiac_score}, PCL retenu {decision.pcl_score_effective}, IAC {decision.iac_score})"
            )
        if not decision.decision_document_id:
            generate_decision_document_now(decision.id)

    # --- MPME, audit, contestation ---------------------------------------------------

    def seed_sme(self, spec: dict) -> None:
        self.log(f"Seed arbitrage: MPME {spec['entity']['name']}...")
        entity = self._entity(spec, "SME")
        self.entities[spec["key"]] = entity
        owner_auth = _auth(self.users[spec["key"]], "SME")
        if spec["ivp"] is not None:
            self._evaluation(entity, "IVP", owner_auth, spec["ivp"])
        iiac = self._evaluation(entity, "IIAC", self.reg_auth, spec["iiac"], spec.get("iiac_comments"))
        if spec.get("blocked") and not entity.is_blocked:
            # Meme effet que le disjoncteur applique par `render_decision` aux donneurs d'ordre :
            # IIAC disqualifie (verrou AC1.1) → aucune nouvelle evaluation possible.
            if not iiac.is_disqualified:
                raise RuntimeError(f"IIAC de {entity.name} attendu disqualifie.")
            EvaluatedEntity.objects.filter(id=entity.id).update(is_blocked=True, blocked_reason="Disjoncteur d'integrite IIAC.")
        if spec.get("contestation") and not Contestation.objects.filter(evaluation=iiac).exists():
            arb.contest_evaluation(owner_auth, iiac.id, spec["contestation"])

    def seed_principal_problems(self) -> None:
        """Problematiques des donneurs d'ordre, soumises par leur compte puis publiees par l'administration."""
        from guichets.models import Guichet
        from problems import services as problem_services
        from problems.models import Problem

        self.log("Seed arbitrage: problematiques des donneurs d'ordre...")
        guichets = {g.code: g for g in Guichet.objects.filter(code__in={p["guichet_code"] for p in data.PRINCIPAL_PROBLEMS})}
        for spec in data.PRINCIPAL_PROBLEMS:
            owner = self.users[spec["principal"]]
            # Comptes de demonstration anterieurs a la synchronisation : profil entreprise aligne sur l'entite.
            arb.ensure_company_profile(owner.id, self.entities[spec["principal"]])
            if Problem.objects.filter(company__user=owner, title=spec["title"]).exists():
                continue
            with transaction.atomic():
                problem = problem_services.create_problem(
                    str(owner.id),
                    {
                        "guichet_id": guichets[spec["guichet_code"]].id,
                        "confidentiality": "PUBLIC",
                        "document_ids": [],
                        **{k: spec[k] for k in ("title", "description", "challenge", "constraints", "required_skills",
                                                "deliverables", "location", "budget_indicative")},
                    },
                )
                problem_services.review_problem(str(problem["id"]), self.admin_auth, "PUBLISHED", spec["comment"])

    def seed_auditor_invitation(self) -> None:
        self.log("Seed arbitrage: invitation d'auditeur...")
        entity = self.entities["mwinda"]
        now = timezone.now()
        active = AuditorInvitation.objects.filter(
            auditor=self.auditor, entity=entity, revoked_at__isnull=True, starts_at__lte=now, expires_at__gt=now
        )
        if not active.exists():
            arb.invite_auditor(self.reg_auth, self.auditor.id, entity.id, data.AUDITOR_MISSION, data.AUDITOR_MISSION_DAYS)

    def run(self) -> None:
        load_referentials(None)
        self.seed_accounts()
        for spec in data.PRINCIPALS:
            self.seed_principal(spec)
        for spec in data.SMES:
            self.seed_sme(spec)
        self.seed_principal_problems()
        self.seed_auditor_invitation()
        # L'index public LSO reste ferme : aucune ecriture de `index_lso_publie` (ouverture manuelle, double validation).


def _photo(rng: random.Random, label: str) -> bytes:
    """Petite photo JPEG unique (empreinte distincte par formulaire), comme celles prises dans l'application."""
    image = Image.new("RGB", (160, 120), (rng.randint(90, 160), rng.randint(70, 120), rng.randint(40, 90)))
    draw = ImageDraw.Draw(image)
    for _ in range(12):
        x, y = rng.randint(0, 150), rng.randint(0, 110)
        draw.rectangle([x, y, x + rng.randint(4, 30), y + rng.randint(4, 20)], fill=(rng.randint(0, 255), rng.randint(0, 255), 60))
    draw.text((6, 104), label, fill=(255, 255, 255))
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=80)
    return buffer.getvalue()


def seed_arbitrage(admin: User, log) -> None:
    ArbitrageSeeder(admin, log).run()
