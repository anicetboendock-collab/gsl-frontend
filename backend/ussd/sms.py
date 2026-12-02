"""
Envoi de SMS via l'agregateur (MoU §34 : agregateur local, ~0,034 $/SMS).

Adaptateur minimal ; le branchement reel depend du contrat avec l'agregateur
(responsabilite du Commanditaire, MoU §18). Complete en phase 2.
"""
import logging

logger = logging.getLogger("sms")


def send_sms(msisdn: str, text: str) -> None:
    # Aucun chiffre du numero dans les journaux (minimisation).
    logger.info("SMS (console) : %s caracteres envoyes", len(text))
