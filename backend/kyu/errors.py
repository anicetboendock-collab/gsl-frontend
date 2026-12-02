"""Codes d'erreur stables du KYU (contrat : docs/kyu/contrat-api.md)."""

from core.errors import CodedError


def kyu_pending() -> CodedError:
    return CodedError(
        403,
        "KYU_PENDING",
        "Votre compte sera actif après validation de votre dossier KYU. Seuls le parcours "
        "d'inscription et le statut du dossier sont accessibles.",
    )


def email_not_verified() -> CodedError:
    return CodedError(403, "EMAIL_NOT_VERIFIED", "Confirmez d'abord votre adresse e-mail en cliquant sur le lien reçu.")


def disposable_email() -> CodedError:
    return CodedError(400, "DISPOSABLE_EMAIL", "Les adresses e-mail jetables ne sont pas acceptées.")


def step_locked(message: str, missing: list[str] | None = None) -> CodedError:
    return CodedError(409, "KYU_STEP_LOCKED", message, {"missing": missing or []})


def dossier_locked(message: str = "Le dossier n'est plus modifiable.") -> CodedError:
    return CodedError(409, "KYU_DOSSIER_LOCKED", message)


def submission_blocked(issues: list[dict]) -> CodedError:
    return CodedError(
        400,
        "KYU_SUBMISSION_BLOCKED",
        "Le dossier ne peut pas être soumis : des informations ou des pièces manquent ou sont invalides.",
        {"issues": issues},
    )


def upload_error(code: str, message: str, status: int = 400) -> CodedError:
    return CodedError(status, code, message)


def otp_error(code: str, message: str, status: int = 400) -> CodedError:
    return CodedError(status, code, message)


def totp_invalid() -> CodedError:
    return CodedError(400, "TOTP_INVALID", "Code d'authentification invalide.")


def webauthn_required() -> CodedError:
    return CodedError(403, "WEBAUTHN_REQUIRED", "Présentez votre clé de sécurité pour accéder aux dossiers KYU.")


def webauthn_enrollment_required() -> CodedError:
    return CodedError(403, "WEBAUTHN_ENROLLMENT_REQUIRED", "Enregistrez une clé de sécurité avant d'accéder aux dossiers KYU.")


def webauthn_invalid(message: str = "Vérification de la clé de sécurité refusée.") -> CodedError:
    return CodedError(400, "WEBAUTHN_INVALID", message)


def agent_not_approved() -> CodedError:
    return CodedError(
        403, "KYU_AGENT_NOT_APPROVED", "Votre rôle KYU doit être approuvé par un superviseur avant toute activité de vérification."
    )


def transition_forbidden(message: str) -> CodedError:
    return CodedError(409, "KYU_TRANSITION_FORBIDDEN", message)


def lock_required() -> CodedError:
    return CodedError(403, "KYU_LOCK_REQUIRED", "Ce dossier n'est pas verrouillé à votre nom.")


def access_denied(message: str = "Accès à ce dossier refusé.") -> CodedError:
    return CodedError(403, "KYU_ACCESS_DENIED", message)


def same_agent() -> CodedError:
    return CodedError(403, "KYU_SAME_AGENT", "Un même agent ne peut pas instruire et contre-valider un dossier (KYU-ACT-01).")


def grid_incomplete(missing: list[str]) -> CodedError:
    return CodedError(409, "KYU_GRID_INCOMPLETE", "Chaque point de la grille doit être renseigné avant une décision.", {"missing": missing})


def alerts_unreviewed(alert_ids: list[str]) -> CodedError:
    return CodedError(409, "KYU_ALERTS_UNREVIEWED", "Chaque alerte doit être examinée et commentée (point G8).", {"alertIds": alert_ids})


def resubmission_forbidden(available_at=None) -> CodedError:
    return CodedError(
        403, "KYU_RESUBMISSION_FORBIDDEN", "Vous ne pouvez pas soumettre de nouveau dossier pour le moment.", {"availableAt": available_at}
    )
