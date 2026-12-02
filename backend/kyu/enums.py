"""Vocabulaire du KYU Etudiant (specification fonctionnelle du KYU, sections 3, 6, 7, 8, 10)."""

from django.db import models


class DossierStatus(models.TextChoices):
    """Les 9 etats du cycle de vie (section 3). Rejete, Clos et Revoque sont finaux."""

    DRAFT = "DRAFT", "Brouillon"
    SUBMITTED = "SUBMITTED", "Soumis"
    IN_REVIEW = "IN_REVIEW", "En revue"
    COMPLEMENT_REQUESTED = "COMPLEMENT_REQUESTED", "Complément demandé"
    PENDING_COUNTER_VALIDATION = "PENDING_COUNTER_VALIDATION", "À contre-valider"
    VALIDATED = "VALIDATED", "Validé"
    REJECTED = "REJECTED", "Rejeté"
    CLOSED = "CLOSED", "Clos"
    REVOKED = "REVOKED", "Révoqué"


# Etats ou le chronometre SLA court (si non suspendu) et ou une decision est attendue.
OPEN_REVIEW_STATUSES = (DossierStatus.SUBMITTED, DossierStatus.IN_REVIEW, DossierStatus.PENDING_COUNTER_VALIDATION)


class ApplicantStatus(models.TextChoices):
    """
    KYU-NOT-04 : seul vocabulaire montre au demandeur, identique a celui des
    notifications. « En revue » et « A contre-valider » restent « Soumis » :
    le demandeur ne voit ni l'organisation interne ni les alertes (KYU-AUT-02).
    """

    BROUILLON = "BROUILLON", "Dossier en cours de saisie"
    SOUMIS = "SOUMIS", "Dossier soumis, en cours de traitement"
    COMPLEMENT_DEMANDE = "COMPLEMENT_DEMANDE", "Complément demandé"
    VALIDE = "VALIDE", "Dossier validé : votre compte est actif"
    REJETE = "REJETE", "Votre dossier n'a pas pu être validé."
    CLOS = "CLOS", "Dossier clos"
    DESACTIVE = "DESACTIVE", "Compte désactivé"


APPLICANT_STATUS_BY_STATUS = {
    DossierStatus.DRAFT: ApplicantStatus.BROUILLON,
    DossierStatus.SUBMITTED: ApplicantStatus.SOUMIS,
    DossierStatus.IN_REVIEW: ApplicantStatus.SOUMIS,
    DossierStatus.PENDING_COUNTER_VALIDATION: ApplicantStatus.SOUMIS,
    DossierStatus.COMPLEMENT_REQUESTED: ApplicantStatus.COMPLEMENT_DEMANDE,
    DossierStatus.VALIDATED: ApplicantStatus.VALIDE,
    DossierStatus.REJECTED: ApplicantStatus.REJETE,
    DossierStatus.CLOSED: ApplicantStatus.CLOS,
    DossierStatus.REVOKED: ApplicantStatus.DESACTIVE,
}


class PieceKind(models.TextChoices):
    ID_FRONT = "ID_FRONT", "Pièce d'identité (recto)"
    ID_BACK = "ID_BACK", "Pièce d'identité (verso)"
    STUDENT_CARD_FRONT = "STUDENT_CARD_FRONT", "Carte d'étudiant (recto)"
    STUDENT_CARD_BACK = "STUDENT_CARD_BACK", "Carte d'étudiant (verso)"
    ATTESTATION = "ATTESTATION", "Attestation de fréquentation"
    TRANSCRIPT = "TRANSCRIPT", "Relevé de cotes"
    VIDEO = "VIDEO", "Vidéo de présence"


JPEG, PDF, MP4, WEBM = "image/jpeg", "application/pdf", "video/mp4", "video/webm"

# Section 6 : formats acceptes par piece (type reel verifie par signature binaire, KYU-CAP-07).
ALLOWED_MIME_BY_KIND = {
    PieceKind.ID_FRONT: (JPEG,),
    PieceKind.ID_BACK: (JPEG,),
    PieceKind.STUDENT_CARD_FRONT: (JPEG,),
    PieceKind.STUDENT_CARD_BACK: (JPEG,),
    PieceKind.ATTESTATION: (JPEG, PDF),
    PieceKind.TRANSCRIPT: (JPEG, PDF),
    PieceKind.VIDEO: (MP4, WEBM),
}
# Pieces capturees par la camera uniquement : resolution minimale controlee (KYU-CAP-04).
CAMERA_ONLY_KINDS = (PieceKind.ID_FRONT, PieceKind.ID_BACK, PieceKind.STUDENT_CARD_FRONT, PieceKind.STUDENT_CARD_BACK)
SINGLE_SLOT_KINDS = (*CAMERA_ONLY_KINDS, PieceKind.VIDEO)
MAX_ATTESTATION_PAGES = 2
MAX_TRANSCRIPTS = 10

# Etape du parcours a laquelle appartient chaque piece (section 4).
STEP_BY_KIND = {
    PieceKind.ID_FRONT: 3,
    PieceKind.ID_BACK: 3,
    PieceKind.VIDEO: 4,
    PieceKind.STUDENT_CARD_FRONT: 6,
    PieceKind.STUDENT_CARD_BACK: 6,
    PieceKind.ATTESTATION: 6,
    PieceKind.TRANSCRIPT: 6,
}


class ScanVerdict(models.TextChoices):
    CLEAN = "CLEAN"
    NOT_SCANNED = "NOT_SCANNED"
    INFECTED = "INFECTED"
    SCAN_ERROR = "SCAN_ERROR"


class Sex(models.TextChoices):
    M = "M", "Masculin"
    F = "F", "Féminin"


class GridPoint(models.TextChoices):
    G1 = "G1", "Identité"
    G2 = "G2", "Pièce"
    G3 = "G3", "Présence"
    G4 = "G4", "Carte d'étudiant"
    G5 = "G5", "Attestation"
    G6 = "G6", "Relevés"
    G7 = "G7", "Université"
    G8 = "G8", "Alertes"


GRID_EXPECTATIONS = {
    GridPoint.G1: "Nom, postnom, prénoms, sexe, date et lieu de naissance identiques à la pièce",
    GridPoint.G2: "Numéro, dates, autorité et lieu identiques à la pièce ; aspect authentique ; pas de signe de retouche",
    GridPoint.G3: "Geste demandé exécuté ; même personne que sur la photo de la pièce ; pas d'écran ni de photo filmés",
    GridPoint.G4: "Nom concordant ; établissement et année académique en cours",
    GridPoint.G5: "Établissement et année en cours ; mention de l'année terminale ; cachet et signature présents",
    GridPoint.G6: "Une année antérieure par relevé, consécutives, même établissement ou transfert explicable, progression cohérente",
    GridPoint.G7: "Établissement du référentiel, ou fiche nouvelle vérifiée selon la section 9",
    GridPoint.G8: "Chaque alerte automatique examinée et commentée",
}


class GridVerdict(models.TextChoices):
    CONFORME = "CONFORME", "Conforme"
    NON_CONFORME = "NON_CONFORME", "Non conforme"


class ReviewDecision(models.TextChoices):
    """Decisions du verificateur (section 8)."""

    VALIDATE = "VALIDATE", "Valider"
    REJECT = "REJECT", "Rejeter"
    REQUEST_COMPLEMENT = "REQUEST_COMPLEMENT", "Demander un complément"


class Proposal(models.TextChoices):
    VALIDATE_WITH_ALERT = "VALIDATE_WITH_ALERT", "Valider avec alerte levée"
    VALIDATE_BY_SUPERVISOR = "VALIDATE_BY_SUPERVISOR", "Valider (instruit par un superviseur)"
    REJECT = "REJECT", "Rejeter"


class CounterDecision(models.TextChoices):
    CONFIRM = "CONFIRM", "Confirmer"
    RETURN = "RETURN", "Renvoyer pour nouvel examen"


class RejectReason(models.TextChoices):
    """KYU-REV-07 : liste codee des motifs internes de rejet (jamais communiques au demandeur)."""

    INVALID_DOCUMENT = "INVALID_DOCUMENT", "Pièce invalide"
    IDENTITY_MISMATCH = "IDENTITY_MISMATCH", "Incohérence d'identité"
    PRESENCE_FAILURE = "PRESENCE_FAILURE", "Échec de présence"
    STUDENT_STATUS_NOT_PROVEN = "STUDENT_STATUS_NOT_PROVEN", "Statut étudiant non prouvé"
    DOCUMENT_FRAUD = "DOCUMENT_FRAUD", "Fraude documentaire"
    DUPLICATE = "DUPLICATE", "Doublon"
    EXCLUSION = "EXCLUSION", "Exclusion"


FRAUD_REASONS = (RejectReason.DOCUMENT_FRAUD, RejectReason.EXCLUSION)


class AlertCode(models.TextChoices):
    """Alertes des controles automatiques (section 7), montrees au seul verificateur (KYU-AUT-02)."""

    DUPLICATE = "DUPLICATE", "Doublon"
    EXCLUSION = "EXCLUSION", "Exclusion"
    MULTI_ACCOUNT = "MULTI_ACCOUNT", "Multi-comptes"
    SUSPECT_DOCUMENT = "SUSPECT_DOCUMENT", "Document suspect"
    REUSED_PIECE = "REUSED_PIECE", "Pièce réutilisée"
    UNIVERSITY_TO_VERIFY = "UNIVERSITY_TO_VERIFY", "Université à vérifier"
    INCONSISTENT_PATH = "INCONSISTENT_PATH", "Parcours incohérent"


CONTROL_BY_ALERT = {
    AlertCode.DUPLICATE: "AUTO-04",
    AlertCode.EXCLUSION: "AUTO-05",
    AlertCode.MULTI_ACCOUNT: "AUTO-06",
    AlertCode.SUSPECT_DOCUMENT: "AUTO-07",
    AlertCode.REUSED_PIECE: "AUTO-08",
    AlertCode.UNIVERSITY_TO_VERIFY: "AUTO-09",
    AlertCode.INCONSISTENT_PATH: "AUTO-10",
}


class ExclusionKind(models.TextChoices):
    """KYU-EXC-01 : elements inscrits sur la liste d'exclusion lors d'un rejet pour fraude."""

    ID_NUMBER = "ID_NUMBER", "Numéro de pièce"
    PHONE = "PHONE", "Téléphone"
    EMAIL = "EMAIL", "E-mail"
    DEVICE = "DEVICE", "Empreinte de l'appareil"
    STUDENT_NUMBER = "STUDENT_NUMBER", "Matricule"


class CloseReason(models.TextChoices):
    DRAFT_EXPIRED = "DRAFT_EXPIRED", "Brouillon expiré (T2)"
    COMPLEMENT_TIMEOUT = "COMPLEMENT_TIMEOUT", "Délai de complément dépassé (T7)"


class AdminLevel(models.TextChoices):
    """Decoupage administratif : Province -> Ville / Territoire -> Commune / Secteur / Chefferie."""

    PROVINCE = "PROVINCE", "Province"
    VILLE = "VILLE", "Ville"
    TERRITOIRE = "TERRITOIRE", "Territoire"
    COMMUNE = "COMMUNE", "Commune"
    SECTEUR = "SECTEUR", "Secteur"
    CHEFFERIE = "CHEFFERIE", "Chefferie"


LEVEL_RANK = {
    AdminLevel.PROVINCE: 1,
    AdminLevel.VILLE: 2,
    AdminLevel.TERRITOIRE: 2,
    AdminLevel.COMMUNE: 3,
    AdminLevel.SECTEUR: 3,
    AdminLevel.CHEFFERIE: 3,
}


class AppealStatus(models.TextChoices):
    """Recours du demandeur apres un rejet (ajout a la specification, demande du maitre d'ouvrage)."""

    PENDING = "PENDING", "En cours d'examen"
    MAINTAINED = "MAINTAINED", "Décision maintenue"
    REOPENED = "REOPENED", "Dossier rouvert"


class AppealDecision(models.TextChoices):
    MAINTAIN = "MAINTAIN", "Maintenir le rejet"
    REOPEN = "REOPEN", "Rouvrir le dossier"


KYU_REVIEWER_ROLES = ("KYU_VERIFIER", "KYU_SUPERVISOR")
