"""
Seed de demonstration des tableaux de bord (Partie C du dossier des contenus).

- « A deposer » : la MPME de demonstration (Atelier Mecanique Tshikala) a depose ses statuts
  (pieces validees) et ses attestations fiscale et CNSS (a corriger, avec le motif) ; le
  chercheur de demonstration a depose son plan de recherche (en verification).
- « Mes documents officiels » : Attestation GCL de la MPME (valable 2 ans), attestation de
  participation du chercheur, et un certificat revoque (pour montrer la verification d'un
  document revoque sur /verifier). Les accuses de reception sont delivres automatiquement a la
  soumission des candidatures de demonstration.
- Partage TCO : l'argumentaire de la MPME est partage avec Nzuri Cuivre & Cobalt.

Tout passe par les vrais services (stockage chiffre, audit, notifications). Idempotent. Les
documents officiels sont en ajout seul : `--reset-demo` les conserve (titulaires desactives).
"""

from accounts.models import User
from core.demo.runtime import make_pdf, upload_scanned
from core.permissions import AuthContext
from dashboards import documents as pieces
from dashboards.models import PieceStatus, PieceSubmission, WelcomeState
from dashboards.spaces import SPACES
from documents import official
from documents.models import LibraryDocument, OfficialDocument, OfficialDocumentKind

PME = "contact@tshikala-mecanique.demo.cd"
PRINCIPAL = "dg@nzuri-cuivre.demo.cd"
RESEARCHER = "dr.kalombo@recherche.demo.cd"
DEMO_MARK = " (démonstration)"

PIECES = [
    # (e-mail, espace, piece, decision, motif)
    (PME, "pme", "statuts-rccm-idnat-nif", "VALIDATE", ""),
    (
        PME,
        "pme",
        "attestations-fiscale-cnss",
        "REQUEST_CORRECTION",
        ("L'attestation fiscale a expiré : déposez l'attestation de l'exercice en cours."),
    ),
    (RESEARCHER, "chercheur", "plan-recherche", None, ""),
]

OFFICIAL = [
    # (e-mail, type, intitule, objet, revoque)
    (
        PME,
        OfficialDocumentKind.ATTESTATION_GCL,
        "Attestation GCL",
        "Attestation GCL délivrée à l'issue du Parcours MPME (diagnostic IVP-MPME et mise à niveau)." + DEMO_MARK,
        None,
    ),
    (
        RESEARCHER,
        OfficialDocumentKind.ATTESTATION_PARTICIPATION,
        "Attestation de participation au Programme",
        "Participation au Programme Génération Contenu Local, Parcours Mémoire-Projet d'Entreprise." + DEMO_MARK,
        None,
    ),
    (
        RESEARCHER,
        OfficialDocumentKind.CERTIFICAT_BOOTCAMP,
        "Attestation du Bootcamp de renforcement des capacités",
        "Bootcamp de renforcement des capacités, session de Lubumbashi." + DEMO_MARK,
        "Attestation délivrée par erreur : session non suivie (démonstration de la révocation).",
    ),
]


def _auth(user: User) -> AuthContext:
    return AuthContext(user_id=str(user.id), roles=list(user.roles.values_list("role", flat=True)))


def _seed_pieces(admin: User, log) -> None:
    for email, space_code, code, decision, reason in PIECES:
        user = User.objects.filter(email=email).first()
        if user is None:
            continue
        space = SPACES[space_code]
        if PieceSubmission.objects.filter(user=user, profile=space.profile, piece_code=code).exists():
            continue
        label = next(p.label for p in pieces.catalog.pieces_for(space.profile, space.code) if p.code == code)
        document = upload_scanned(
            make_pdf(label + DEMO_MARK, [f"Pièce de démonstration déposée par {user.full_name}.", "Document fictif."]),
            f"{code}-demonstration.pdf",
            user.id,
            "CONFIDENTIAL",
        )
        submission = pieces.deposit(_auth(user), space, code, document.id)
        if decision:
            pieces.review(_auth(admin), submission.id, decision, reason)
        log(f"  -> Piece deposee : {label} ({user.full_name})")


def _seed_official(admin: User, log) -> None:
    for email, kind, title, subject, revocation in OFFICIAL:
        user = User.objects.filter(email=email).first()
        if user is None or OfficialDocument.objects.filter(holder=user, kind=kind, object=subject).exists():
            continue
        doc = official.issue(holder=user, kind=kind, title=title, object=subject, issued_by_id=admin.id)
        if revocation:
            official.revoke(doc.id, revocation, admin.id)
        log(f"  -> Document officiel : {doc.number} ({title})")


def _seed_tco_share(log) -> None:
    from tco import sharing
    from tco.models import TcoDossier, TcoShare

    owner = User.objects.filter(email=PME).first()
    recipient = User.objects.filter(email=PRINCIPAL).first()
    dossier = TcoDossier.objects.filter(owner=owner, tool="PME").order_by("created_at").first() if owner else None
    if dossier is None or recipient is None:
        return
    if TcoShare.objects.filter(dossier=dossier, recipient=recipient, revoked_at__isnull=True).exists():
        return
    sharing.share(_auth(owner), dossier.id, recipient.id)
    log(f"  -> Argumentaire TCO partage : {dossier.title}")


def seed_dashboards(admin: User, log) -> None:
    log("Seed: tableaux de bord (pieces, documents officiels, partage TCO)...")
    _seed_pieces(admin, log)
    _seed_official(admin, log)
    _seed_tco_share(log)


def reset_dashboards(users) -> set:
    """
    Prepare `--reset-demo` : supprime les depots de pieces, etats de bienvenue et partages TCO des
    comptes de demonstration ; renvoie les pieces a conserver (jointes a un document officiel ou a
    la bibliotheque, qui sont proteges).
    """
    from tco.models import TcoShare

    PieceSubmission.objects.filter(user__in=users).delete()
    WelcomeState.objects.filter(user__in=users).delete()
    TcoShare.objects.filter(dossier__owner__in=users).delete()
    TcoShare.objects.filter(recipient__in=users).delete()
    keep = set(OfficialDocument.objects.exclude(attachment__isnull=True).values_list("attachment_id", flat=True))
    keep |= set(LibraryDocument.objects.exclude(document__isnull=True).values_list("document_id", flat=True))
    return keep


__all__ = ["seed_dashboards", "reset_dashboards", "PieceStatus"]
