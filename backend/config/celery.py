import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("gcl")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

# Taches periodiques (une seule instance de `celery -A config beat` par environnement).
# Chaque tache est idempotente : un passage manque est rattrape au suivant.
app.conf.beat_schedule = {
    "kyu-expirer-verrous": {"task": "kyu.tasks.expire_locks", "schedule": 60.0},
    "kyu-surveiller-sla": {"task": "kyu.tasks.watch_sla", "schedule": 300.0},
    "kyu-delais-complement": {"task": "kyu.tasks.watch_complements", "schedule": 3600.0},
    "kyu-brouillons": {"task": "kyu.tasks.watch_drafts", "schedule": 3600.0},
    "kyu-purges-conservation": {"task": "kyu.tasks.retention_purge", "schedule": 6 * 3600.0},
    # Sans effet tant que TCO_BCC_RATE_URL n'est pas configure (tco/tasks.py).
    "tco-taux-bcc": {"task": "tco.tasks.refresh_bcc_rate", "schedule": 6 * 3600.0},
    # Formulaires publics : conservation de 2 ans (B11) et diffusion du Pack Maturite 2027.
    "contact-purges-conservation": {"task": "contact.tasks.retention_purge", "schedule": 24 * 3600.0},
    "contact-pack-maturite": {"task": "contact.tasks.dispatch_pack_maturity", "schedule": 3600.0},
    # Fiches Contributeur santé et Partenaire/Sponsor : purge de conservation.
    "contact-soutiens-conservation": {"task": "contact.tasks.support_retention_purge", "schedule": 24 * 3600.0},
    # Page « Carrières et engagement » : pièces supprimées et données anonymisées 12 mois après le dépôt (sauf nouvel accord).
    "carrieres-conservation": {"task": "carrieres.tasks.retention_purge", "schedule": 24 * 3600.0},
    # Suivi des boursiers : rappels J-14 / J-3 avant chaque echeance de livrable, alerte de retard a J+1.
    "suivi-rappels-livrables": {"task": "followup.tasks.send_due_reminders", "schedule": 3600.0},
    # Suivi du Parcours MPME : attestations a renouveler (J-90), MPME inactives (180 j), plans de mise a niveau en retard.
    "suivi-pme-alertes": {"task": "pme_followup.tasks.send_alerts", "schedule": 24 * 3600.0},
    "jurys-rappels": {"task": "juries.tasks.send_reminders", "schedule": 3600.0},
    # Transparence financiere : synchronisation quotidienne avec le logiciel comptable, puis concordance.
    "finances-synchronisation": {"task": "finance.tasks.daily_sync", "schedule": 24 * 3600.0},
    "finances-concordance": {"task": "finance.tasks.daily_concordance", "schedule": 24 * 3600.0},
    # Foi et Prospérité : relances J+3 / J+5, PV non co-signés (H+48), J-7, publication J+7, jalons à 15 jours.
    "dcl-veille": {"task": "dcl.tasks.daily_watch", "schedule": 3600.0},
    # Registre GCL de la propriete reelle (Partie F) : integrite du journal chaque nuit, rappels d'echeance
    # (aucune sanction automatique), conservation de 5 ans puis anonymisation avec rapport au Responsable.
    "registre-verification-journal": {"task": "ownership_registry.tasks.verify_journal", "schedule": 24 * 3600.0},
    "registre-rappels": {"task": "ownership_registry.tasks.send_reminders", "schedule": 6 * 3600.0},
    "registre-conservation": {"task": "ownership_registry.tasks.retention_purge", "schedule": 24 * 3600.0},
    # Messagerie d'encadrement : recapitulatif e-mail des messages non lus, au plus un par heure et par conversation.
    # Lot 1 (Sujets) : nouvelle version du cahier reputee acceptee sans reponse du valideur sous sept jours.
    "sujets-acceptation-tacite": {"task": "sujets.notify.accepter_confirmations_tacites", "schedule": 3600.0},
    # Lot 3b (Sujets) : relances des campagnes d'invitation a J+7 et J+14 apres le premier envoi.
    "sujets-campagnes-relances": {"task": "sujets.campagnes.relancer_campagnes", "schedule": 3600.0},
    # Lot 3a (Sujets) : sujets sans reponse au terme du delai (comite), alerte du plafond de 20 % a 18 %, rappel J-7 avant la
    # date limite des candidatures, rattrapage des engagements proposes et des etats Porte / En cours / Soutenu.
    "sujets-comite-saisines": {"task": "sujets.tasks.signaler_sujets_sans_reponse", "schedule": 24 * 3600.0},
    "sujets-comite-plafond": {"task": "sujets.tasks.surveiller_plafond", "schedule": 24 * 3600.0},
    "sujets-apport-rappels": {"task": "sujets.tasks.rappeler_dates_limites", "schedule": 6 * 3600.0},
    "sujets-apport-rapprochement": {"task": "sujets.tasks.rapprocher", "schedule": 3600.0},
    "messagerie-recapitulatif-non-lus": {"task": "messagerie.tasks.send_unread_digests", "schedule": 600.0},
    # Audit F7 : conservation bornee des journaux de securite (IP, appareil), SECURITY_LOG_RETENTION_DAYS.
    # Index public LSO : a la date de fin de validite, l'attestation passe automatiquement a « expirée ».
    "lso-expiration-attestations": {"task": "arbitrage.tasks.expire_attestations", "schedule": 6 * 3600.0},
    "comptes-conservation-journaux-securite": {"task": "accounts.tasks.purge_security_logs", "schedule": 24 * 3600.0},
    # Module Documents : alertes de revision a 30 jours, relance des accuses de lecture apres sept jours.
    "documentaire-alertes-revision": {"task": "gestion_documentaire.tasks.alertes_revision", "schedule": 24 * 3600.0},
    "documentaire-relances-lecture": {"task": "gestion_documentaire.tasks.relances_lecture", "schedule": 6 * 3600.0},
}
