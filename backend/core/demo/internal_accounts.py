"""
Comptes de demonstration des tableaux de bord internes de l'Incubateur (dossier v3.1, Partie C).

La double authentification est obligatoire pour ces roles (core/internal_access.py) : chaque
compte de demonstration est cree avec un secret TOTP CONNU, documente dans
docs/technical-guide/13-tableaux-de-bord-internes.md, pour que la demonstration puisse se faire
avec n'importe quelle application d'authentification (ou `pyotp.TOTP(secret).now()`).
Ces secrets ne protegent que des comptes FICTIFS de demonstration : jamais en production.
"""

from accounts.models import User
from core.crypto import encrypt_text
from core.demo.runtime import demo_password, ensure_user

FOLLOWUP_OFFICER_EMAIL = "suivi.memoire@gcl.demo.cd"
PME_OFFICER_EMAIL = "suivi.pme@gcl.demo.cd"
JURY_OFFICER_EMAIL = "suivi.jurys@gcl.demo.cd"
# Economiste en chef du projet (modele economique interne) : compte de demonstration ; le role est attribue au
# compte reel de l'Economiste en chef par l'administration.
CHIEF_ECONOMIST_EMAIL = "economiste@gcl.demo.cd"

# Module « Documents » (note GCL-SITE-2026-11-DOC) : Secretariat General, administrateur du Conseil, F4 (administrateur
# technique), Referent protection des donnees et audit interne. Comptes de demonstration ; les roles sont attribues aux
# comptes reels par l'administration.
SECRETARIAT_EMAIL = "secretariat.general@gcl.demo.cd"
BOARD_MEMBER_EMAIL = "administrateur.conseil@gcl.demo.cd"
IT_ADMIN_EMAIL = "f4.technique@gcl.demo.cd"
DPO_EMAIL = "referent.donnees@gcl.demo.cd"
INTERNAL_AUDITOR_EMAIL = "audit.interne@gcl.demo.cd"

# Secrets TOTP (base32) des comptes de demonstration.
DEMO_TOTP_SECRETS = {
    FOLLOWUP_OFFICER_EMAIL: "GCLDEMOSUIVIMEMOIREPROJETAAAAAAA",
    PME_OFFICER_EMAIL: "GCLDEMOSUIVIPARCOURSPMEAAAAAAAAA",
    JURY_OFFICER_EMAIL: "GCLDEMOSUIVIJURYSAAAAAAAAAAAAAAA",
    CHIEF_ECONOMIST_EMAIL: "GCLDEMOECONOMISTEENCHEFAAAAAAAAA",
    SECRETARIAT_EMAIL: "GCLDEMOSECRETARIATGENERALAAAAAAA",
    BOARD_MEMBER_EMAIL: "GCLDEMOADMINISTRATEURCONSEILAAAA",
    IT_ADMIN_EMAIL: "GCLDEMOFQUATREADMINTECHNIQUEAAAA",
    DPO_EMAIL: "GCLDEMOREFERENTDONNEESAAAAAAAAAA",
    INTERNAL_AUDITOR_EMAIL: "GCLDEMOAUDITINTERNEAAAAAAAAAAAAA",
}

OFFICERS = (
    (FOLLOWUP_OFFICER_EMAIL, "Responsable du suivi du Mémoire-projet (démonstration)", "FOLLOWUP_OFFICER"),
    (PME_OFFICER_EMAIL, "Responsable du suivi-évaluation MPME (démonstration)", "PME_OFFICER"),
    (JURY_OFFICER_EMAIL, "Responsable du suivi-évaluation et des jurys (démonstration)", "JURY_OFFICER"),
    (CHIEF_ECONOMIST_EMAIL, "Économiste en chef du projet (démonstration)", "CHIEF_ECONOMIST"),
    (SECRETARIAT_EMAIL, "Secrétariat Général (démonstration)", "SECRETARIAT_GENERAL"),
    (BOARD_MEMBER_EMAIL, "Administrateur du Conseil (démonstration)", "BOARD_MEMBER"),
    (IT_ADMIN_EMAIL, "F4, administrateur technique (démonstration)", "IT_ADMIN"),
    (DPO_EMAIL, "Référent protection des données (démonstration)", "DATA_PROTECTION_OFFICER"),
    (INTERNAL_AUDITOR_EMAIL, "Audit interne (démonstration)", "INTERNAL_AUDITOR"),
)


def all_emails() -> list[str]:
    return [email for email, _, _ in OFFICERS]


def ensure_internal_officer(email: str, full_name: str, role: str) -> User:
    """Compte actif, role interne, MFA activee avec le secret documente (idempotent)."""
    user, _ = ensure_user(email, full_name, role, demo_password())
    if not user.mfa_enabled:
        user.mfa_secret_encrypted = encrypt_text(DEMO_TOTP_SECRETS[email])
        user.mfa_enabled = True
        user.save(update_fields=["mfa_secret_encrypted", "mfa_enabled", "updated_at"])
    return user


def seed_internal_officers(log) -> dict[str, User]:
    log("Seed: comptes des tableaux de bord internes de l'Incubateur (MFA activée)...")
    users = {role: ensure_internal_officer(email, name, role) for email, name, role in OFFICERS}
    log("  -> " + ", ".join(email for email, _, _ in OFFICERS))
    return users
