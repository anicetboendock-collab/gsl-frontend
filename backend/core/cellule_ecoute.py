"""Coordonnees de la cellule d'ecoute du Programme (note GCL-SITE-2026-11-SM, decisions du 12 novembre 2026).

Numero dedie, joignable 24 heures sur 24 sur WhatsApp, distinct du numero general du Programme (+243 82 999 0005,
qui reste celui des contacts generaux, des signalements et des pieds de page). Les horaires des appels classiques,
les langues d'ecoute et le nombre d'entretiens restent a valider : aucun texte n'en parle.

Confidentialite technique (regle du Programme) : la plateforme n'enregistre aucun recours a la cellule ; ces
coordonnees sont seulement affichees.
"""

PHONE = "0999 900 057"
PHONE_INTL = "+243 999 900 057"
PHONE_HREF = "tel:+243999900057"
WHATSAPP_HREF = "https://wa.me/243999900057"
EMAIL = "ecoute@generationcontenulocal.cd"
AVAILABILITY = "24 h/24 sur WhatsApp"

# Ligne ajoutee en bas des courriels de bienvenue et de confirmation d'inscription (note, section 2).
EMAIL_FOOTER_LINE = (
    "Cellule d'écoute du Programme (santé mentale et bien-être), gratuite et confidentielle : "
    f"WhatsApp 24 h/24 au {PHONE} ({PHONE_INTL}), {EMAIL}."
)


def with_email_footer(body: str) -> str:
    """Corps du courriel suivi de la ligne de la cellule d'ecoute."""
    return f"{body}\n\n{EMAIL_FOOTER_LINE}"
