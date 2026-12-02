"""
Seed de demonstration du suivi-evaluation du Parcours MPME (tableau de bord interne PME_OFFICER).

S'appuie sur les MPME de demonstration du moteur d'arbitrage (`core/demo/arbitrage_seed.py`) et sur
leurs diagnostics IVP-MPME valides ; toutes les donnees ajoutees sont FICTIVES et marquees
« (démonstration) » :
- Atelier Mecanique Tshikala (classe A) : diagnostic, mise a niveau et formation cloturees sur
  pieces, dossier d'Attestation GCL soumis a l'Incubateur (sauf attestation deja valable : alors
  suivi annuel), referencement aupres de Nzuri Cuivre & Cobalt, contrat de sous-traitance, emplois ;
- Transports Kayembe & Fils (classe C) : diagnostic cloture, plan de mise a niveau en cours,
  formation en cours d'inscription ;
- Mbuyu Securite & Gardiennage (classe B, compte bloque par l'IIAC) : diagnostic cloture, plan
  dont une action est en retard (alerte « plan en retard ») ;
- Kanyama Equipements (sans diagnostic valide) : simple inscription.

Les pieces sont televersees par la MPME (stockage chiffre, antivirus) et versees au dossier par le
responsable du suivi, qui valide les clotures : il n'a depose aucune des pieces qu'il valide.
Tout passe par les vrais services (audit, historique, documents officiels). Idempotent : un
parcours qui a deja un historique n'est pas reseede. Pieces, clotures et historique sont en ajout
seul : `--reset-demo` garde ces parcours (detaches de leur entite) et le seed suivant les rattache.
"""

import datetime

from django.db.models import Q
from django.utils import timezone

from accounts.models import User
from arbitrage.models import EntityKind, EvaluatedEntity
from core.demo import arbitrage_data
from core.demo.internal_accounts import OFFICERS, PME_OFFICER_EMAIL, ensure_internal_officer
from core.demo.runtime import make_pdf, upload_scanned
from core.errors import ApiError
from core.permissions import AuthContext
from pme_followup import services
from pme_followup.models import (
    AlertLog,
    AttestationPiece,
    DeclaredContract,
    JourneyEvent,
    PmeJourney,
    Referral,
    StepPiece,
    TrainingAttendance,
    UpgradeAction,
)

DEMO_MARK = " (démonstration)"
PRINCIPAL = "Nzuri Cuivre & Cobalt SA"


def _auth(user: User) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=list(user.roles.values_list("role", flat=True)))


def _sme_names() -> list[str]:
    return [s["entity"]["name"] for s in arbitrage_data.SMES]


def _pdf(owner_id, name: str, title: str, lines: list[str]) -> str:
    data = make_pdf(title + DEMO_MARK, lines + ["Document fictif de démonstration."])
    return str(upload_scanned(data, name, owner_id, "CONFIDENTIAL").id)


def _relink(log) -> None:
    """Apres `--reset-demo` : les entites ont ete recreees ; les parcours detaches leur sont rattaches."""
    for entity in EvaluatedEntity.objects.filter(kind=EntityKind.SME, name__in=_sme_names(), pme_journey__isnull=True):
        journey = PmeJourney.objects.filter(entity__isnull=True, entity_name=entity.name).order_by("created_at").first()
        if journey:
            journey.entity = entity
            journey.save(update_fields=["entity", "updated_at"])
            log(f"  -> Parcours rattaché à nouveau : {entity.name}")
    principal = EvaluatedEntity.objects.filter(kind=EntityKind.PRINCIPAL, name=PRINCIPAL).first()
    if principal:
        Referral.objects.filter(principal__isnull=True, principal_name=PRINCIPAL).update(principal=principal)
        DeclaredContract.objects.filter(principal__isnull=True, principal_name=PRINCIPAL).update(principal=principal)


def _step(auth, journey, owner_id, step: str, file_name: str, title: str, lines: list[str]) -> None:
    document = _pdf(owner_id, file_name, title, lines)
    services.add_piece(auth, journey.id, step, document, "Pièce déposée par la MPME" + DEMO_MARK)
    services.close_step(auth, journey.id, {"step": step, "outcome": "VALIDEE", "motivation": "Pièces vérifiées et conformes" + DEMO_MARK})


def _plan(auth, journey, actions: list[tuple[str, str, int, str]]) -> None:
    """actions : (intitule, domaine, echeance en jours a partir d'aujourd'hui, statut)."""
    services.save_plan(auth, journey.id, {"summary": "Plan de mise à niveau établi à partir du diagnostic IVP-MPME" + DEMO_MARK})
    today = timezone.localdate()
    for title, area, days, status in actions:
        action = services.add_action(
            auth, journey.id, {"title": title + DEMO_MARK, "area": area, "due_date": today + datetime.timedelta(days=days)}
        )
        if status != "A_FAIRE":
            services.update_action(auth, action.id, {"status": status})


def _tshikala(auth, journey, owner_id, log) -> None:
    today = timezone.localdate()
    _step(auth, journey, owner_id, "DIAGNOSTIC", "rapport-diagnostic-ivp-tshikala.pdf", "Rapport de diagnostic IVP-MPME", ["Classe A, 90/100."])
    _plan(
        auth,
        journey,
        [
            ("Mettre à jour les statuts et le registre RCCM", "LEGAL", -40, "REALISEE"),
            ("Déposer l'attestation CNSS de l'exercice", "FISCAL_SOCIAL", -20, "REALISEE"),
        ],
    )
    _step(auth, journey, owner_id, "MISE_A_NIVEAU", "preuves-mise-a-niveau-tshikala.pdf", "Preuves de mise à niveau", ["Statuts, CNSS."])
    services.add_training(
        auth,
        journey.id,
        {
            "title": "Hygiène, sécurité et environnement sur site minier" + DEMO_MARK,
            "provider": "Incubateur Génération Contenu Local",
            "start_date": today - datetime.timedelta(days=30),
            "end_date": today - datetime.timedelta(days=28),
            "hours": 16,
            "status": "SUIVIE",
        },
    )
    _step(auth, journey, owner_id, "FORMATION", "attestation-hse-tshikala.pdf", "Attestation de formation HSE", ["16 heures."])
    try:
        dossier = services.prepare_dossier(auth, journey.id, {"summary": "MPME de classe A, plan réalisé, formation HSE suivie" + DEMO_MARK})
        document = _pdf(owner_id, "dossier-attestation-tshikala.pdf", "Pièces du dossier d'Attestation GCL", ["Attestations fiscale et CNSS."])
        services.add_dossier_piece(auth, dossier.id, document, "Pièces administratives à jour" + DEMO_MARK)
        services.submit_dossier(auth, dossier.id)
        log("  -> Tshikala : dossier d'Attestation GCL soumis à la décision de l'Incubateur")
    except ApiError as exc:  # attestation deja valable (delivree par un autre seed)
        log(f"  -> Tshikala : pas de dossier d'attestation ({exc.message})")
        try:
            services.add_annual_review(
                auth,
                journey.id,
                {"year": today.year, "review_date": today, "summary": "Activité en croissance, obligations à jour" + DEMO_MARK},
            )
        except ApiError:
            pass
    principal = EvaluatedEntity.objects.filter(kind=EntityKind.PRINCIPAL, name=PRINCIPAL).first()
    if principal:
        referral = services.add_referral(
            auth,
            journey.id,
            {"principal_id": str(principal.id), "referred_on": today - datetime.timedelta(days=15), "note": "Panel maintenance" + DEMO_MARK},
        )
        services.update_referral(auth, referral.id, {"status": "RETENU"})
        services.add_contract(
            auth,
            journey.id,
            {
                "title": "Maintenance préventive de la flotte d'engins" + DEMO_MARK,
                "signed_on": today - datetime.timedelta(days=5),
                "referral_id": str(referral.id),
                "amount": "48000",
                "currency": "USD",
            },
        )
    services.declare_jobs(auth, journey.id, {"year": today.year, "jobs_count": 9, "note": "Emplois déclarés" + DEMO_MARK})


def _kayembe(auth, journey, owner_id, log) -> None:
    today = timezone.localdate()
    _step(auth, journey, owner_id, "DIAGNOSTIC", "rapport-diagnostic-ivp-kayembe.pdf", "Rapport de diagnostic IVP-MPME", ["Classe C, 55/100."])
    _plan(
        auth,
        journey,
        [
            ("Tenir une comptabilité conforme au SYSCOHADA", "COMPTABILITE", 60, "EN_COURS"),
            ("Mettre en place un registre des incidents de sécurité", "SECURITE", 90, "A_FAIRE"),
            ("Régulariser les déclarations fiscales", "FISCAL_SOCIAL", 30, "REALISEE"),
        ],
    )
    services.add_training(
        auth,
        journey.id,
        {
            "title": "Gestion financière de la MPME" + DEMO_MARK,
            "provider": "Incubateur Génération Contenu Local",
            "start_date": today + datetime.timedelta(days=14),
        },
    )


def _mbuyu(auth, journey, owner_id, log) -> None:
    _step(auth, journey, owner_id, "DIAGNOSTIC", "rapport-diagnostic-ivp-mbuyu.pdf", "Rapport de diagnostic IVP-MPME", ["Classe B, 68/100."])
    _plan(
        auth,
        journey,
        [
            ("Déposer la déclaration des bénéficiaires effectifs", "GOUVERNANCE", -10, "A_FAIRE"),
            ("Former les agents au protocole de sécurité du site", "SECURITE", 45, "EN_COURS"),
        ],
    )


SCENARIOS = {
    "Atelier Mecanique Tshikala SARL": _tshikala,
    "Transports Kayembe & Fils SARL": _kayembe,
    "Mbuyu Securite & Gardiennage SARL": _mbuyu,
}


def seed_pme_followup(admin: User, log) -> None:
    log("Seed: suivi-évaluation du Parcours MPME...")
    officer = ensure_internal_officer(*next(o for o in OFFICERS if o[0] == PME_OFFICER_EMAIL))
    auth = _auth(officer)
    _relink(log)
    services.sync_journeys()
    for name, scenario in SCENARIOS.items():
        journey = PmeJourney.objects.select_related("entity").filter(entity__name=name, entity__kind=EntityKind.SME).first()
        if journey is None:
            log(f"  -> MPME de démonstration introuvable : {name}")
            continue
        if JourneyEvent.objects.filter(journey=journey).exists():
            continue
        try:
            scenario(auth, journey, journey.entity.owner_id, log)
            log(f"  -> Parcours MPME : {name}")
        except ApiError as exc:
            log(f"  -> Parcours MPME incomplet pour {name} : {exc.message}")


def reset_pme_followup(users) -> set:
    """
    Prepare `--reset-demo`. Les parcours sans historique (simples inscriptions) sont supprimes ; ceux
    qui ont un historique en ajout seul (pieces, clotures, dossiers decides) sont conserves avec leurs
    donnees, et seront detaches de leur entite quand celle-ci est supprimee (puis rattaches par le
    seed suivant). Renvoie les pieces qu'ils citent : elles doivent etre conservees.
    """
    journeys = PmeJourney.objects.filter(Q(entity__owner__in=users) | Q(entity__isnull=True, entity_name__in=_sme_names()))
    AlertLog.objects.filter(journey__in=journeys).delete()
    history = Q(events__isnull=False) | Q(pieces__isnull=False) | Q(attestation_dossiers__isnull=False)
    kept = journeys.filter(history).distinct()
    journeys.exclude(id__in=kept.values("id")).delete()
    keep = set(StepPiece.objects.filter(journey__in=kept).values_list("document_id", flat=True))
    keep |= set(AttestationPiece.objects.filter(dossier__journey__in=kept).values_list("document_id", flat=True))
    keep |= set(UpgradeAction.objects.filter(plan__journey__in=kept, proof_document__isnull=False).values_list("proof_document_id", flat=True))
    keep |= set(
        TrainingAttendance.objects.filter(journey__in=kept, certificate_document__isnull=False).values_list("certificate_document_id", flat=True)
    )
    keep |= set(DeclaredContract.objects.filter(journey__in=kept, proof_document__isnull=False).values_list("proof_document_id", flat=True))
    return keep
