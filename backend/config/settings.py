"""
Configuration Django de l'API GCL.

Toutes les valeurs sensibles viennent de l'environnement ; chaque secret peut
aussi etre fourni par fichier via la variante `<NOM>_FILE` (secrets Docker),
meme convention que l'ancien `src/lib/env.ts`.
"""

from pathlib import Path

import environ

BASE_DIR = Path(__file__).resolve().parent.parent

env = environ.Env()
environ.Env.read_env(BASE_DIR / ".env", overwrite=False)


def secret(name: str, default: str | None = None) -> str:
    file_path = env.str(f"{name}_FILE", default="")
    if file_path:
        return Path(file_path).read_text(encoding="utf-8").strip()
    value = env.str(name, default=default)
    if value is None:
        raise environ.ImproperlyConfigured(f"Variable manquante : {name}")
    return value


DEBUG = env.bool("DJANGO_DEBUG", default=False)
SECRET_KEY = secret("DJANGO_SECRET_KEY")
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])
APP_URL = env.str("APP_URL", default="http://localhost:3000")
APP_NAME = env.str("APP_NAME", default="Generation Contenu Local")

INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "rest_framework",
    "drf_spectacular",
    "core",
    "accounts",
    "guichets",
    "applications",
    "problems",
    "projects",
    "articles",
    "documents",
    "notifications",
    "reporting",
    "arbitrage",
    "collecte",
    "ussd",
    "doleances",
    "kyu",
    "research",
    "tco",
    "technologies",
    "contact",
    "dashboards",
    # Suivi et evaluation des boursiers : convention, livrables, avis, versements par livrable.
    "followup",
    # Tableaux de bord internes de l'Incubateur (dossier v3.1, Partie C) : Parcours MPME et jurys.
    "pme_followup",
    "juries",
    # Espace partenaire « Reseau de transparence » et tableaux de bord financiers (dossier v3.1, Partie E).
    "finance",
    # Fiches d'enregistrement des profils (FE-GCL-ETUDIANT/ENCADREUR/LABORATOIRE/DONNEUR-ORDRES-2026).
    "registration",
    # Assistant plan d'affaires du parcours Foi et Prospérité (questionnaire, calculettes, plan PDF).
    "dcl_assistant",
    # Dossier v7.5 : dispositif d'ecoute et de soutien, acceptation des politiques, Particuliers, Parrains.
    "ecoute",
    "politiques",
    "particuliers",
    "parrains",
    # Module « Foi et Prospérité » : Dimanche, Vendredi et Sabbat du Contenu Local (pack developpeur v7.5).
    "dcl",
    # Registre GCL de la propriete reelle des MPME (dossier v7.5, Partie F ; reglement GCL-RPR-2026-01).
    "ownership_registry",
    # Plan d'integration du 6 novembre 2026 : messagerie etudiant ou chercheur / professeur referent, et matching.
    "messagerie.apps.MessagerieConfig",
    "matching",
    # Manifeste des Transformateurs et Pionniers Industriels du Congo : signatures publiques validees par l'Incubateur.
    "manifeste",
    # Module Sujets (livrable du 7 novembre 2026) : 464 cahiers des charges, validation, routage des tableaux de bord.
    "sujets",
    # Analyse du 9 novembre 2026 : chaine besoin-capacite des guichets, signalement de fiche, resultats du Programme.
    "fiches",
    # Specification GCL-CLS-2026-01-DEV : registre et controle des classeurs du Programme (exemplaires numerotes).
    "classeurs",
    # Appel GCL-EF-2027-AC : candidatures en ligne au Bootcamp Elle Fournit (formulaire GCL-EF-2027-FC).
    "elle_fournit",
    # Note GCL-SITE-2026-11-AO : publications « Jobs, carrières et stages » et « Appels d'offres » (page /appels-d-offres).
    "appels_offres",
    # Demande du 19 novembre 2026 : fiches du Conseil d'Administration et de l'équipe (page Gouvernance).
    "equipe",
    # Note GCL-SITE-2026-11-CAR : candidatures de la page « Carrières et engagement » (/carrieres), conservation 12 mois.
    "carrieres",
    # Note GCL-SITE-2026-11-RIT : visites arrivees par ?canal= (QR codes du Guichet Brevets et de la Reserve des ingenieurs).
    "canaux",
    # Note GCL-SITE-2026-11-DOC : module « Documents » (fiches, versions, espaces, droits, filigranes, journal).
    "gestion_documentaire",
    # Note GCL-SITE-2026-11-RIT : Reserve des ingenieurs du transfert technologique (profil, fiche, pieces, PME).
    "reserve_ingenieurs",
]

MIDDLEWARE = [
    "core.middleware.RequestContextMiddleware",
    # Audit F1 : isolation du back-office (inactive tant que ADMIN_HOSTS est vide).
    "core.admin_isolation.AdminIsolationMiddleware",
    # Audit F4 : detection d'enumeration (rafales de 401/403/404 sur l'API).
    "core.throttling.EnumerationGuardMiddleware",
    "django.middleware.common.CommonMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

DATABASES = {"default": env.db_url_config(secret("DATABASE_URL"))}
# Pas de transaction par requete : certaines ecritures doivent survivre a une
# reponse d'erreur (compteur d'echecs de connexion, revocation d'une famille de
# jetons). Les services multi-etapes ouvrent leur propre transaction.
DATABASES["default"]["ATOMIC_REQUESTS"] = False
DATABASES["default"]["CONN_MAX_AGE"] = env.int("DB_CONN_MAX_AGE", default=60)
# Nom de la base de test (pytest-django) : distinct par processus quand plusieurs suites tournent en meme temps.
DATABASES["default"]["TEST"] = {"NAME": env.str("DB_TEST_NAME", default="test_gcl_platform")}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
USE_TZ = True
TIME_ZONE = "Africa/Kinshasa"
LANGUAGE_CODE = "fr"

REDIS_URL = env.str("REDIS_URL", default="redis://localhost:6379/0")

# --- Jetons (MoU §14 : RS256, cle privee confinee au service d'identite) -----
JWT_PRIVATE_KEY = secret("JWT_PRIVATE_KEY")
JWT_PUBLIC_KEY = secret("JWT_PUBLIC_KEY")
JWT_ACCESS_TTL_MINUTES = env.int("JWT_ACCESS_TTL_MINUTES", default=15)
# AUTH-12 : duree de vie reduite de la session administrateur (5 min par defaut).
JWT_ADMIN_ACCESS_TTL_MINUTES = env.int("JWT_ADMIN_ACCESS_TTL_MINUTES", default=5)
JWT_REFRESH_TTL_DAYS = env.int("JWT_REFRESH_TTL_DAYS", default=7)
JWT_ISSUER = "gcl-platform"

COOKIE_SECURE = env.bool("COOKIE_SECURE", default=not DEBUG)
ACCESS_TOKEN_COOKIE_NAME = "__Host-gcl_access_token" if COOKIE_SECURE else "gcl_access_token"
REFRESH_TOKEN_COOKIE_NAME = "__Host-gcl_refresh_token" if COOKIE_SECURE else "gcl_refresh_token"

ACCOUNT_LOCKOUT_MINUTES = env.int("ACCOUNT_LOCKOUT_MINUTES", default=30)
ACCOUNT_DEFAULT_EXPIRY_DAYS = env.int("ACCOUNT_DEFAULT_EXPIRY_DAYS", default=365)
# Audit F7 : conservation des journaux de securite (IP, appareil des connexions, notifications de securite,
# jetons de session expires ou revoques) ; au-dela, purge ou anonymisation (accounts.tasks.purge_security_logs).
SECURITY_LOG_RETENTION_DAYS = env.int("SECURITY_LOG_RETENTION_DAYS", default=90)

# --- Chiffrement, audit ------------------------------------------------------
FILE_ENCRYPTION_KEY = secret("FILE_ENCRYPTION_KEY")
AUDIT_LOG_SIGNING_KEY = secret("AUDIT_LOG_SIGNING_KEY")
USSD_MSISDN_HASH_KEY = secret("USSD_MSISDN_HASH_KEY", default="")
USSD_CALLBACK_SECRET = secret("USSD_CALLBACK_SECRET", default="")
USSD_SIMULATOR_ENABLED = env.bool("USSD_SIMULATOR_ENABLED", default=DEBUG)
RATE_LIMIT_USER_PER_MINUTE = env.int("RATE_LIMIT_USER_PER_MINUTE", default=50)
# Audit F4 : tout le trafic anonyme d'une IP (en plus des limites strictes par route, ex. connexion 5/min).
RATE_LIMIT_ANON_PER_MINUTE = env.int("RATE_LIMIT_ANON_PER_MINUTE", default=1000 if DEBUG else 240)
# Detection d'enumeration (core.throttling) : 401/403/404 de l'API comptes par IP et par compte sur une fenetre ;
# au-dela du seuil, evenement de securite (journal « security ») et blocage temporaire (429).
# Connexion : tentatives par minute et par adresse IP (une connexion avec double authentification en compte deux).
# Le verrouillage du compte apres 5 mots de passe errones (AUTH-03) reste la protection contre les essais en serie.
LOGIN_RATE_LIMIT_PER_MINUTE = env.int("LOGIN_RATE_LIMIT_PER_MINUTE", default=5)
ENUMERATION_GUARD_ENABLED = env.bool("ENUMERATION_GUARD_ENABLED", default=True)
ENUMERATION_WINDOW_SECONDS = env.int("ENUMERATION_WINDOW_SECONDS", default=600)
ENUMERATION_USER_THRESHOLD = env.int("ENUMERATION_USER_THRESHOLD", default=150)
ENUMERATION_IP_THRESHOLD = env.int("ENUMERATION_IP_THRESHOLD", default=400)
ENUMERATION_BLOCK_SECONDS = env.int("ENUMERATION_BLOCK_SECONDS", default=900)
# Audit F5 : specification OpenAPI publique en developpement seulement ; reservee a l'administration sinon.
API_DOCS_PUBLIC = env.bool("API_DOCS_PUBLIC", default=DEBUG)
# Audit F1 (second rempart) : isolation du back-office, DESACTIVEE tant que ADMIN_HOSTS est vide.
# Active : les routes /api/v1/admin/* et le role ADMIN ne valent que sur ces hotes ET, si la liste est fournie,
# depuis ces adresses (IP ou reseaux CIDR). L'IP client est celle posee par Nginx (X-Forwarded-For reecrit),
# lue seulement si la requete vient d'un proxy de confiance (TRUSTED_PROXY_IPS). Voir docs/technical-guide.
ADMIN_HOSTS = [h for h in env.list("ADMIN_HOSTS", default=[]) if h.strip()]
ADMIN_ALLOWED_IPS = [i for i in env.list("ADMIN_ALLOWED_IPS", default=[]) if i.strip()]
ADMIN_API_PREFIXES = env.list("ADMIN_API_PREFIXES", default=["/api/v1/admin/"])
TRUSTED_PROXY_IPS = env.list("TRUSTED_PROXY_IPS", default=["127.0.0.1", "::1"])
ALTCHA_HMAC_KEY = secret("ALTCHA_HMAC_KEY")
ALTCHA_ENABLED = env.bool("ALTCHA_ENABLED", default=True)

# --- Stockage objet ----------------------------------------------------------
STORAGE_ENDPOINT = env.str("STORAGE_ENDPOINT", default="http://localhost:9000")
STORAGE_REGION = env.str("STORAGE_REGION", default="us-east-1")
STORAGE_BUCKET = env.str("STORAGE_BUCKET", default="gcl-documents")
STORAGE_ACCESS_KEY_ID = secret("STORAGE_ACCESS_KEY_ID")
STORAGE_SECRET_ACCESS_KEY = secret("STORAGE_SECRET_ACCESS_KEY")
STORAGE_FORCE_PATH_STYLE = env.bool("STORAGE_FORCE_PATH_STYLE", default=True)
MAX_UPLOAD_SIZE_BYTES = 50 * 1024 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = MAX_UPLOAD_SIZE_BYTES + 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = MAX_UPLOAD_SIZE_BYTES + 1024 * 1024

# --- Antivirus (MoU tableau 15 : analyse antivirale des pieces) --------------
# `clamd` en production ; `disabled` uniquement en developpement, auquel cas les
# pieces sont marquees NOT_SCANNED (jamais CLEAN) pour que l'ecart reste visible.
ANTIVIRUS_BACKEND = env.str("ANTIVIRUS_BACKEND", default="clamd")
CLAMD_HOST = env.str("CLAMD_HOST", default="127.0.0.1")
CLAMD_PORT = env.int("CLAMD_PORT", default=3310)

# --- KYU Etudiant (specification fonctionnelle du KYU) ------------------------
# Les parametres metier (section 12 : SLA, delais, seuils...) sont en base, modifiables
# par l'administrateur sans redeploiement (kyu.params). Ici : uniquement l'infrastructure.
#
# SMS_DEMO_ECHO : JAMAIS en production. Sur un serveur de demonstration sans agregateur
# SMS, renvoie le code OTP dans la reponse de l'API pour que le parcours reste jouable.
SMS_DEMO_ECHO = env.bool("SMS_DEMO_ECHO", default=False)
# Fonctions de demonstration (exemples fictifs des calculateurs TCO, « Charger l'exemple ») : JAMAIS
# pour un utilisateur reel (dossier des contenus, Partie C). Active uniquement sur le serveur de demonstration.
DEMO_FEATURES_ENABLED = env.bool("DEMO_FEATURES_ENABLED", default=False)
# Assistant plan d'affaires (Foi et Prospérité), section 8.1 : aide automatique a la redaction. Aucun service de
# reformulation n'est configure : desactivee tant que GCL n'a pas choisi de service (chemin d'une classe
# `dcl_assistant.rewording.RewordingBackend` dans DCL_ASSISTANT_REWORDING_BACKEND).
DCL_ASSISTANT_REWORDING_ENABLED = env.bool("DCL_ASSISTANT_REWORDING_ENABLED", default=False)
DCL_ASSISTANT_REWORDING_BACKEND = env.str("DCL_ASSISTANT_REWORDING_BACKEND", default="")
# Communaute declaree du fidele (en-tete du plan) : fonction `(user_id) -> str | None` fournie par le module dcl.
DCL_ASSISTANT_COMMUNITY_RESOLVER = env.str("DCL_ASSISTANT_COMMUNITY_RESOLVER", default="")
# Valeur par defaut : communaute declaree dans le module « Foi et Prospérité ».
DCL_ASSISTANT_COMMUNITY_RESOLVER = DCL_ASSISTANT_COMMUNITY_RESOLVER or "dcl.services.fideles.community_name"
# Module « Foi et Prospérité » (DCL) : false masque ses routes publiques et ses tableaux de bord (404).
DCL_ENABLED = env.bool("DCL_ENABLED", default=True)
# Cle WebAuthn exigee pour toute route de revue (KYU-SEC-05). false : tests automatises UNIQUEMENT.
KYU_WEBAUTHN_REQUIRED = env.bool("KYU_WEBAUTHN_REQUIRED", default=True)
# true : seules les cles physiques (authentificateurs « cross-platform ») sont proposees ;
# false autorise Windows Hello / Touch ID / cles d'acces du telephone.
KYU_WEBAUTHN_CROSS_PLATFORM_ONLY = env.bool("KYU_WEBAUTHN_CROSS_PLATFORM_ONLY", default=True)
KYU_WEBAUTHN_RP_ID = env.str("KYU_WEBAUTHN_RP_ID", default="") or (APP_URL.split("://", 1)[-1].split("/", 1)[0].split(":", 1)[0])
KYU_WEBAUTHN_ORIGIN = env.str("KYU_WEBAUTHN_ORIGIN", default="") or "/".join(APP_URL.split("/", 3)[:3])
KYU_WEBAUTHN_SESSION_HOURS = env.int("KYU_WEBAUTHN_SESSION_HOURS", default=12)
# Commandes de fabrication de comptes valides (tests E2E, demonstrations) : jamais en production.
KYU_TEST_TOOLS_ENABLED = env.bool("KYU_TEST_TOOLS_ENABLED", default=DEBUG)
# Rendu des PDF en images filigranees pour les verificateurs (poppler-utils).
KYU_PDFTOPPM_PATH = env.str("KYU_PDFTOPPM_PATH", default="pdftoppm")

# --- Courriel ----------------------------------------------------------------
EMAIL_BACKEND = env.str("EMAIL_BACKEND", default="django.core.mail.backends.smtp.EmailBackend")
EMAIL_HOST = env.str("SMTP_HOST", default="localhost")
EMAIL_PORT = env.int("SMTP_PORT", default=1025)
EMAIL_USE_TLS = env.bool("SMTP_SECURE", default=False)
EMAIL_HOST_USER = env.str("SMTP_USER", default="")
EMAIL_HOST_PASSWORD = secret("SMTP_PASSWORD", default="")
DEFAULT_FROM_EMAIL = env.str("SMTP_FROM", default="GCL <no-reply@gcl.cd>")

# --- Celery ------------------------------------------------------------------
CELERY_BROKER_URL = env.str("CELERY_BROKER_URL", default=REDIS_URL)
CELERY_RESULT_BACKEND = None
CELERY_TASK_ALWAYS_EAGER = env.bool("CELERY_TASK_ALWAYS_EAGER", default=False)
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_DEFAULT_RETRY_DELAY = 5

# --- Calculateurs TCO : taux de change BCC -----------------------------------
# Mise a jour automatique desactivee tant qu'aucune source fiable n'est configuree
# (voir tco/tasks.py) : le taux est alors saisi par l'administration.
TCO_BCC_RATE_URL = env.str("TCO_BCC_RATE_URL", default="")
TCO_BCC_RATE_PARSER = env.str("TCO_BCC_RATE_PARSER", default="tco.tasks.parse_json_rate")
# Logiciel comptable (Partie E §5) : `file` (echange de fichiers) tant que l'API d'Achile n'est pas convenue ;
# `demo` (donnees EXEMPLE) par defaut sur un serveur de demonstration.
FINANCE_ACCOUNTING_CONNECTOR = env.str("FINANCE_ACCOUNTING_CONNECTOR", default="demo" if DEMO_FEATURES_ENABLED else "file")
FINANCE_IMPORT_DIR = env.str("FINANCE_IMPORT_DIR", default="")
FINANCE_EXPORT_DIR = env.str("FINANCE_EXPORT_DIR", default="")

# --- Registre GCL de la propriete reelle des MPME (dossier v7.5, Partie F) ---------------------------
# Le module ne doit PAS etre ouvert en production avant l'adoption du reglement GCL-RPR-2026-01 par le Conseil
# d'Administration et l'avis juridique ecrit sur la protection des donnees : faux par defaut en production
# (DEBUG et DEMO_FEATURES_ENABLED faux), vrai en developpement et sur le serveur de demonstration.
# Ferme par defaut hors developpement, meme sur un serveur de demonstration (DEMO_FEATURES_ENABLED).
OWNERSHIP_REGISTRY_ENABLED = env.bool("OWNERSHIP_REGISTRY_ENABLED", default=DEBUG)
# Blocage de la delivrance et du renouvellement de l'Attestation GCL sans dossier « Verifiee » (Partie F §7).
OWNERSHIP_REGISTRY_ATTESTATION_GATE = env.bool("OWNERSHIP_REGISTRY_ATTESTATION_GATE", default=OWNERSHIP_REGISTRY_ENABLED)
OWNERSHIP_REGISTRY_FROM_EMAIL = env.str("OWNERSHIP_REGISTRY_FROM_EMAIL", default="Registre GCL <registre@generationcontenulocal.cd>")
OWNERSHIP_REGISTRY_DPO_EMAIL = env.str("OWNERSHIP_REGISTRY_DPO_EMAIL", default="protection.donnees@generationcontenulocal.cd")
# Pieces d'identite : espace de stockage et cle de chiffrement distincts (Partie F §11). Sans valeur : meme
# compartiment sous le prefixe `registre-identite/`, cle derivee (HKDF) distincte de celle des autres pieces.
OWNERSHIP_REGISTRY_IDENTITY_BUCKET = env.str("OWNERSHIP_REGISTRY_IDENTITY_BUCKET", default="")
OWNERSHIP_REGISTRY_IDENTITY_KEY = secret("OWNERSHIP_REGISTRY_IDENTITY_KEY", default="")
# Domaines de messagerie des comptes de GCL Group SAS : jamais de role interne du Registre (Art. 5).
OWNERSHIP_REGISTRY_GCL_GROUP_DOMAINS = env.list("OWNERSHIP_REGISTRY_GCL_GROUP_DOMAINS", default=[])

# --- Module Sujets (livrable du 7 novembre 2026 ; plan d'integration, Lot 0) ---------------------------------------
# Ferme (toutes les routes /sujets* et /admin/sujets* repondent 404 `SUJETS_DISABLED`) tant que la recette n'est pas
# faite : vrai en developpement, faux par defaut en production. L'import des sujets (load_sujets) a lieu dans tous les cas.
SUJETS_ENABLED = env.bool("SUJETS_ENABLED", default=DEBUG)
# 38 sujets « ouverts aussi a la licence lorsque ce niveau sera ouvert » : niveau ferme tant que ce parametre est faux.
SUJETS_LICENCE_OUVERTE = env.bool("SUJETS_LICENCE_OUVERTE", default=False)
# Lot 1 : tache d'acceptation tacite des nouvelles versions du cahier (sujets.notify, hors d'un module `tasks.py`).
CELERY_IMPORTS = ("sujets.notify",)
# Lot 3b : envoi etale des campagnes d'invitation et relances J+7 / J+14 (sujets.campagnes).
CELERY_IMPORTS = (*CELERY_IMPORTS, "sujets.campagnes")
# Lot 3a : delai de candidature apres l'ouverture (Q13, 30 jours), delai de consultation avant le comite technique
# (doc 2 §7.4, 60 jours apres la premiere invitation), rappel avant la date limite des candidatures (7 jours).
SUJETS_DELAI_CANDIDATURE_JOURS = env.int("SUJETS_DELAI_CANDIDATURE_JOURS", default=30)
SUJETS_DELAI_CONSULTATION_JOURS = env.int("SUJETS_DELAI_CONSULTATION_JOURS", default=60)
SUJETS_RAPPEL_CANDIDATURE_JOURS = env.int("SUJETS_RAPPEL_CANDIDATURE_JOURS", default=7)

# --- Controle des classeurs du Programme (specification GCL-CLS-2026-01-DEV) ------------------------------------------
# Ferme (404 `CLASSEURS_DISABLED` apres le controle d'acces) tant que la recette n'est pas faite : vrai en developpement,
# faux par defaut en production.
CLASSEURS_ENABLED = env.bool("CLASSEURS_ENABLED", default=DEBUG)
# Base de l'adresse encodee dans le QR code : {base}/verifier/classeur/{identifiant} ; par defaut l'origine publique.
CLASSEURS_VERIFICATION_BASE_URL = env.str("CLASSEURS_VERIFICATION_BASE_URL", default="") or APP_URL
# Points a valider par l'Incubateur (section 10), valeurs par defaut proposees par la specification.
CLASSEURS_DELAI_VERSION_PRECEDENTE_JOURS = env.int("CLASSEURS_DELAI_VERSION_PRECEDENTE_JOURS", default=90)
CLASSEURS_CONSERVATION_ANNEES = env.int("CLASSEURS_CONSERVATION_ANNEES", default=10)
CLASSEURS_TAILLE_MAX_MO = env.int("CLASSEURS_TAILLE_MAX_MO", default=10)
# Analyse des fichiers deposes dans un processus separe (limites de memoire et de temps processeur).
CLASSEURS_ANALYSE_ISOLEE = env.bool("CLASSEURS_ANALYSE_ISOLEE", default=True)
CLASSEURS_ANALYSE_MEMOIRE_MO = env.int("CLASSEURS_ANALYSE_MEMOIRE_MO", default=512)
CLASSEURS_ANALYSE_DELAI_S = env.int("CLASSEURS_ANALYSE_DELAI_S", default=30)
# Recalcul par la plateforme (section 8) : `aucun` (defaut, aucun moteur installe) ou `libreoffice`.
CLASSEURS_MOTEUR_RECALCUL = env.str("CLASSEURS_MOTEUR_RECALCUL", default="aucun")
CLASSEURS_SOFFICE = env.str("CLASSEURS_SOFFICE", default="soffice")
CLASSEURS_RECALCUL_DELAI_S = env.int("CLASSEURS_RECALCUL_DELAI_S", default=120)
# Page publique de verification : 30 verifications par minute et par adresse IP (section 9).
CLASSEURS_VERIFICATIONS_PAR_MINUTE = env.int("CLASSEURS_VERIFICATIONS_PAR_MINUTE", default=30)

# --- Candidatures Elle Fournit (appel GCL-EF-2027-AC) -------------------------------------------------------------------
# Periode de depot fixee dans elle_fournit/catalog.py (20 novembre 2026 00 h 00 au 5 fevrier 2027 23 h 59, heure de
# Kinshasa), controlee cote serveur. Ce drapeau force l'ouverture (essais, demonstration) : vrai en developpement, faux par
# defaut en production. Taille maximale d'une piece jointe (photo ou PDF), en Mo.
ELLE_FOURNIT_FORCE_OPEN = env.bool("ELLE_FOURNIT_FORCE_OPEN", default=DEBUG)
ELLE_FOURNIT_MAX_PIECE_MO = env.int("ELLE_FOURNIT_MAX_PIECE_MO", default=10)
# Reserve des ingenieurs (note GCL-SITE-2026-11-RIT) : soumission ouverte le 30 novembre 2026 (heure de Kinshasa), sauf
# ouverture forcee (essai, demonstration) ; pieces PDF de 10 Mo au plus ; seuil d'alerte « nombre inhabituel » de
# recommandations par PME (provisoire, a confirmer par le client).
RESERVE_INGENIEURS_FORCE_OPEN = env.bool("RESERVE_INGENIEURS_FORCE_OPEN", default=DEBUG)
RESERVE_INGENIEURS_MAX_PIECE_MO = env.int("RESERVE_INGENIEURS_MAX_PIECE_MO", default=10)
RESERVE_INGENIEURS_PME_ALERT_THRESHOLD = env.int("RESERVE_INGENIEURS_PME_ALERT_THRESHOLD", default=10)

# --- DRF ---------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": ["djangorestframework_camel_case.render.CamelCaseJSONRenderer"],
    "DEFAULT_PARSER_CLASSES": [
        "djangorestframework_camel_case.parser.CamelCaseJSONParser",
        "djangorestframework_camel_case.parser.CamelCaseMultiPartParser",
    ],
    "DEFAULT_AUTHENTICATION_CLASSES": ["core.authentication.CookieJWTAuthentication"],
    # F1 : refus par defaut, toute vue declare son acces (core/permissions.py).
    "DEFAULT_PERMISSION_CLASSES": ["core.permissions.DeclaredAccess"],
    # F4 : limite de debit transversale (core.throttling), evaluee avant le controle d'acces.
    "DEFAULT_THROTTLE_CLASSES": ["core.throttling.UserRateThrottle", "core.throttling.AnonRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {"user": f"{RATE_LIMIT_USER_PER_MINUTE}/min", "anon": f"{RATE_LIMIT_ANON_PER_MINUTE}/min"},
    "EXCEPTION_HANDLER": "core.errors.api_exception_handler",
    "UNAUTHENTICATED_USER": None,
    # Generation du contrat OpenAPI uniquement (aucun effet sur le traitement des requetes).
    "DEFAULT_SCHEMA_CLASS": "core.openapi.ApiAutoSchema",
    # Conversion snake_case <-> camelCase des cles, SAUF a l'interieur des champs
    # JSON libres (reponses de formulaire, metadonnees, schemas, reponses
    # d'enquete) dont les cles appartiennent a l'utilisateur et ne doivent
    # jamais etre reecrites ; `_count` garde sa forme historique (contrat Prisma).
    "JSON_UNDERSCOREIZE": {
        "no_underscore_before_number": True,
        "ignore_fields": (
            "form_data",
            "metadata",
            "application_form_schema",
            "before_json",
            "after_json",
            "before",
            "after",
            "equipment",
            "answers",
            # Fiches d'enregistrement : valeurs liees et cadre reserve, par nom de champ de la fiche.
            "linked_answers",
            "review_answers",
            "payload",
            "polygon",
            "issues",
            "scores",
            "changes",
            # Assistant plan d'affaires : reponses brutes, reformulations approuvees et textes, par cle du questionnaire.
            "raw_answers",
            "approved_reformulations",
            "assistant_texts",
            "plan_computed",
        ),
        "ignore_keys": ("_count",),
    },
}

SPECTACULAR_SETTINGS = {
    "TITLE": "API de la plateforme Generation Contenu Local",
    "DESCRIPTION": (
        "Contrat d'interface REST v1 (jalon J1 du Memorandum d'Entente), consomme par le front web et "
        "l'application mobile.\n\n"
        "- Toutes les routes sont prefixees par `/api/v1`.\n"
        "- Les cles JSON sont en camelCase, dans les deux sens (sauf a l'interieur des champs JSON libres : "
        "`formData`, `metadata`, `answers`, `polygon`, `changes`...).\n"
        "- Authentification : cookie httpOnly de session (navigateur) ou en-tete `Authorization: Bearer` "
        "(application mobile), avec le meme jeton d'acces.\n"
        "- Toute erreur suit l'enveloppe `Error` et porte un `correlationId` a fournir lors d'un signalement.\n"
        "- Limite de debit : 50 requetes/min par utilisateur authentifie ; limites par IP sur les routes publiques."
    ),
    "VERSION": "1.0.0",
    "SCHEMA_PATH_PREFIX": "/api/v1",
    "SCHEMA_PATH_PREFIX_TRIM": True,
    "SERVERS": [{"url": "/api/v1", "description": "API v1"}],
    "SERVE_INCLUDE_SCHEMA": False,
    "CAMELIZE_NAMES": True,
    "COMPONENT_SPLIT_REQUEST": False,
    # Un nom d'enumeration stable par jeu de valeurs (sinon suffixes aleatoires du type `Status5cbEnum`).
    "ENUM_NAME_OVERRIDES": {
        # --- Site public (dossier des contenus v1.8) : TDR des guichets, agenda des evenements ---
        "GuichetResourceKindEnum": ["TDR", "OTHER"],
        "GuichetCallStatusEnum": ["OPEN", "CLOSED"],
        "EventTypeEnum": "projects.events.EVENT_TYPES",
        "EventAudienceEnum": "projects.events.AUDIENCES",
        "RoleNameEnum": "core.enums.RoleName.values",
        "UserStatusEnum": "core.enums.UserStatus.values",
        "GuichetStatusEnum": "core.enums.GuichetStatus.values",
        "HubStatusEnum": "core.enums.HubStatus.values",
        "ApplicationStatusEnum": "core.enums.ApplicationStatus.values",
        "ProjectStatusEnum": "core.enums.ProjectStatus.values",
        "ProblemStatusEnum": "core.enums.ProblemStatus.values",
        "ProblemConfidentialityEnum": "core.enums.ProblemConfidentiality.values",
        "ArticleStatusEnum": "core.enums.ArticleStatus.values",
        "DocumentConfidentialityEnum": "core.enums.DocumentConfidentiality.values",
        "GridCodeEnum": "arbitrage.models.GridCode.values",
        "GridStatusEnum": "arbitrage.models.GridStatus.values",
        "EvaluationStatusEnum": "arbitrage.models.EvaluationStatus.values",
        "ContestationStatusEnum": ["OPEN", "ACCEPTED", "REJECTED"],
        "CampaignStatusEnum": ["DRAFT", "OPEN", "CLOSED"],
        "GrievanceStatusEnum": "doleances.models.GrievanceStatus.values",
        "GrievanceCategoryEnum": "doleances.models.GrievanceCategory.values",
        "GrievanceHandleStatusEnum": ["ACKNOWLEDGED", "IN_PROGRESS", "RESOLVED", "REJECTED"],
        "EntityKindEnum": "arbitrage.models.EntityKind.values",
        "DecisionOutcomeEnum": "arbitrage.models.DecisionOutcome.values",
        "StudyLevelEnum": "core.enums.StudyLevel.values",
        "CampaignStatusChangeEnum": ["OPEN", "CLOSED"],
        "SubmissionStatusEnum": ["ACCEPTED", "REJECTED"],
        # --- Index public LSO (GCL-LSO-2026-01-DEV) ---
        "LsoStageEnum": "arbitrage.models.LsoStage.values",
        "AttestationStatusEnum": "arbitrage.models.AttestationStatus.values",
        "LsoSectorEnum": "arbitrage.models.LsoSector.values",
        "LsoHistoryKindEnum": "arbitrage.models.HistoryKind.values",
        "IndexActionEnum": "arbitrage.models.IndexAction.values",
        "IndexActionStatusEnum": "arbitrage.models.IndexActionStatus.values",
        # --- Controle des classeurs du Programme (GCL-CLS-2026-01-DEV) ---
        "ClasseurTypeEnum": "classeurs.models.TypeExemplaire.values",
        "ClasseurStatutEnum": "classeurs.models.StatutExemplaire.values",
        "ClasseurIssueEnum": "classeurs.models.IssueDepot.values",
        "ClasseurStatutVersionModeleEnum": "classeurs.models.StatutVersionModele.values",
        "ClasseurStatutRecalculEnum": "classeurs.models.StatutRecalcul.values",
        "ClasseurNatureEcartEnum": ["STRUCTURE", "DONNEE"],
        # --- KYU ---
        "KyuDossierStatusEnum": "kyu.enums.DossierStatus.values",
        "KyuApplicantStatusEnum": "kyu.enums.ApplicantStatus.values",
        "UniversityStatusEnum": "core.enums.UniversityStatus.values",
        "KyuAgentRoleEnum": ["KYU_VERIFIER", "KYU_SUPERVISOR"],
        "KyuAdminLevelEnum": "kyu.enums.AdminLevel.values",
        "KyuScanStatusEnum": "kyu.enums.ScanVerdict.values",
        "ScanStatusEnum": "core.enums.ScanStatus.values",
        "KyuPieceKindEnum": "kyu.enums.PieceKind.values",
        "KyuExclusionKindEnum": "kyu.enums.ExclusionKind.values",
        "KyuAlertCodeEnum": "kyu.enums.AlertCode.values",
        "KyuStepCodeEnum": ["COMPTE", "IDENTITE", "PIECE_IDENTITE", "PRESENCE", "UNIVERSITE", "LEGITIMITE", "RECAPITULATIF"],
        "KyuGridPointEnum": "kyu.enums.GridPoint.values",
        "KyuGridVerdictEnum": "kyu.enums.GridVerdict.values",
        "KyuProposalEnum": "kyu.enums.Proposal.values",
        "KyuReviewDecisionEnum": "kyu.enums.ReviewDecision.values",
        "KyuCounterDecisionEnum": "kyu.enums.CounterDecision.values",
        "KyuAppealDecisionEnum": "kyu.enums.AppealDecision.values",
        "KyuUniversityDecisionEnum": ["CONFIRM", "REJECT"],
        "KyuRejectReasonEnum": "kyu.enums.RejectReason.values",
        "KyuParameterKindEnum": ["int", "list"],
        "KyuAppealStateEnum": ["EN_COURS", "EXAMINE"],
        "KyuSexEnum": ["M", "F"],
        "KyuUploadMimeEnum": ["image/jpeg", "application/pdf", "video/mp4", "video/webm"],
        # --- Encadrement des memoires et centres de recherche ---
        "ApplicantProfileEnum": "applications.models.ApplicantProfile.values",
        "EndorsementKindEnum": "applications.models.EndorsementKind.values",
        "EndorsementStatusEnum": "applications.models.EndorsementStatus.values",
        "ResearchCenterStatusEnum": "research.models.ResearchCenterStatus.values",
        "InvitationRoleEnum": ["PROFESSOR", "RESEARCH_CENTER", "INSTITUTION", "PARRAIN"],
        "InvitationKindEnum": "research.models.InvitationKind.values",
        # --- Calculateurs TCO ---
        "TcoToolEnum": "tco.models.TcoTool.values",
        "TcoTabEnum": "tco.models.TcoTab.values",
        "TcoDossierStatusEnum": "tco.models.DossierStatus.values",
        "TcoCurrencyEnum": "tco.models.Currency.values",
        "TcoRateSourceEnum": "tco.models.RateSource.values",
        "TcoReviewDecisionEnum": "tco.models.ReviewDecision.values",
        "TcoPaymentEnum": ["USD", "CDF_fixe", "CDF_indexe"],
        # --- Tableaux de bord et espace « Mes documents » ---
        # Liste a jour des espaces (dashboards.spaces.SPACES), y compris partenaires, institutions et ceux ajoutes ensuite.
        "DashboardSpaceEnum": "dashboards.schemas.SPACE_VALUES",
        "PieceStatusEnum": "dashboards.models.PieceStatus.values",
        "RequiredPieceStatusEnum": ["TO_SUBMIT", "PROVIDED", "IN_REVIEW", "VALIDATED", "CORRECTION"],
        "PieceReviewStatusEnum": ["IN_REVIEW", "VALIDATED", "CORRECTION"],
        "PieceNatureEnum": ["admin", "travaux"],
        "PieceDecisionEnum": ["VALIDATE", "REQUEST_CORRECTION"],
        "ConsultStatusEnum": ["AVAILABLE", "COMING_SOON"],
        "ConsultKindEnum": ["library", "tool", "template", "link"],
        "OfficialDocumentKindEnum": "documents.models.OfficialDocumentKind.values",
        "OfficialDocumentStatusEnum": ["VALID", "EXPIRED", "REVOKED"],
        "DocumentTemplateEnum": ["D1", "D2"],
        # --- Guichet international : detenteurs de technologies ---
        "TechHolderTypeEnum": "technologies.models.HolderType.values",
        "TechnologySectorEnum": "technologies.models.Sector.values",
        "TechnologyPatentStatusEnum": "technologies.models.PatentStatus.values",
        "TechnologyStatusEnum": "technologies.models.TechnologyStatus.values",
        "TechnologyReviewDecisionEnum": "technologies.models.ReviewDecision.values",
        "TechnologyDocumentKindEnum": "technologies.models.DocumentKind.values",
        "TechnologyLicenceTypeEnum": "technologies.models.LicenceType.values",
        # --- Contact et formulaires publics ---
        "ContactAudienceEnum": "contact.catalog.Audience.values",
        "ContactSubjectEnum": "contact.catalog.Subject.values",
        "ContactMessageStatusEnum": "contact.catalog.MessageStatus.values",
        "ContactFormKindEnum": "contact.catalog.FormKind.values",
        "ContactRoutingScopeEnum": "contact.catalog.RoutingScope.values",
        "CfdInvestorTypeEnum": "contact.catalog.CFD_INVESTOR_TYPES",
        "ContactInvestorTypeEnum": "contact.catalog.INVESTOR_TYPES",
        "NewsletterListEnum": "contact.catalog.NewsletterList.values",
        "NewsletterStatusEnum": "contact.catalog.SubscriptionStatus.values",
        "InvitationRequestStatusEnum": "contact.catalog.InvitationStatus.values",
        # Fiches Contributeur santé et Partenaire/Sponsor (contact.soutiens_catalog).
        "SupportCurrencyEnum": "contact.soutiens_catalog.CURRENCIES",
        "PartnerEngagementLevelEnum": "contact.soutiens_catalog.EngagementLevel.values",
        # Recevable / Ajournee / Rejetee : meme jeu de valeurs pour les fiches de soutien et les fiches d'enregistrement.
        "AdmissibilityDecisionEnum": "contact.soutiens_catalog.Admissibility.values",
        "InvitationDecisionEnum": ["ACCEPTED", "REFUSED"],
        "EventStatusEnum": "core.enums.EventStatus.values",
        # --- Suivi des boursiers et versements par livrable ---
        "FollowUpStatusEnum": "followup.models.FollowUpStatus.values",
        "DeliverableStatusEnum": "followup.models.DeliverableStatus.values",
        "DeliverableTypeEnum": "followup.models.DeliverableType.values",
        "FunderKindEnum": "followup.models.FunderKind.values",
        "OpinionRoleEnum": "followup.models.OpinionRole.values",
        "OpinionRecommendationEnum": "followup.models.Recommendation.values",
        "DeliverableOutcomeEnum": "followup.models.DecisionOutcome.values",
        "PaymentMeansEnum": "followup.models.PaymentMeans.values",
        "PaymentKindEnum": "followup.models.PaymentKind.values",
        "TrancheStatusEnum": "followup.services.TRANCHE_STATES",
        # Dossier v3.1 : etapes du Memoire-projet, issue du Jury Special, fil d'echanges, origine des versements.
        "FollowUpStepEnum": "followup.outcomes.STEP_CODES",
        "FollowUpOutcomeEnum": "followup.models.Outcome.values",
        "FollowUpMessageKindEnum": "followup.models.MessageKind.values",
        "FollowUpPaymentSourceEnum": "followup.models.PaymentSource.values",
        "FollowUpDirectoryKindEnum": ["UNIVERSITE", "ENTREPRISE", "CENTRE"],
        # --- Suivi du Parcours MPME (dossier v3.1) ---
        "PmeStepEnum": "pme_followup.models.Step.values",
        "PmeClosableStepEnum": "pme_followup.models.ClosableStep.values",
        "PmeClosureOutcomeEnum": "pme_followup.models.ClosureOutcome.values",
        "PmeDecisionOutcomeEnum": "pme_followup.models.DecisionOutcome.values",
        "PmeDossierStatusEnum": "pme_followup.models.DossierStatus.values",
        "PmeActionStatusEnum": "pme_followup.models.ActionStatus.values",
        "PmeActionAreaEnum": "pme_followup.models.ActionArea.values",
        "PmeTrainingStatusEnum": "pme_followup.models.TrainingStatus.values",
        "PmeReferralStatusEnum": "pme_followup.models.ReferralStatus.values",
        "PmeAlertKindEnum": "pme_followup.models.AlertKind.values",
        "FollowUpViewerRoleEnum": ["ADMIN", "SCHOLAR", "FUNDER", "TUTOR", "SUPERVISOR", "CENTER"],
        # --- Guichet Co-Research & Tech Transfer (binomes du Guichet international) ---
        "BinomeStatusEnum": "technologies.models.BinomeStatus.values",
        "BinomeStepEnum": "technologies.models.BinomeStep.values",
        "BinomeMilestoneStatusEnum": "technologies.models.MilestoneStatus.values",
        "BinomePackageStatusEnum": "technologies.models.PackageStatus.values",
        # --- Fiches d'enregistrement des profils (registration) ---
        "RegistrationFicheKindEnum": "registration.models.FicheKind.values",
        "RegistrationFicheStatusEnum": "registration.models.FicheStatus.values",
        "RegistrationFicheStateEnum": "registration.schemas.STATUSES",
        "RegistrationParameterKeyEnum": "registration.params.PARAMETER_KEYS",
        # --- Registre GCL de la propriete reelle des MPME (Partie F) ---
        "RprNatureEnum": "ownership_registry.models.Nature.values",
        "RprControlKindEnum": "ownership_registry.models.ControlKind.values",
        "RprFlowKindEnum": "ownership_registry.models.FlowKind.values",
        "RprRequestKindEnum": "ownership_registry.models.RequestKind.values",
        "RprMeasureKindEnum": "ownership_registry.models.MeasureKind.values",
        "RprOtpChannelEnum": "ownership_registry.models.OtpChannel.values",
        "RprTextCodeEnum": "ownership_registry.models.TextCode.values",
        "RprAppealOutcomeEnum": "ownership_registry.models.AppealOutcome.values",
        # --- Foi et Prospérité (DCL) ---
        # Le champ « categorie » existe aussi dans les fiches de soutien : nom explicite pour leurs pieces.
        "SupportPieceCategoryEnum": ["PIECE_IDENTITE", "ORIGINE_FONDS", "CV_PRESENTATION", "STATUTS", "REFERENCES"],
        "DclTraditionEnum": "dcl.enums.Tradition.values",
        "DclStatutEgliseEnum": "dcl.enums.StatutEglise.values",
        "DclActivationStatutEnum": ["ACTIVE", "SUSPENDUE", "RETIREE"],
        "DclStatutProjetEnum": "dcl.enums.StatutProjet.values",
        "DclStatutDemandeEnum": "dcl.enums.StatutDemande.values",
        "DclResponsabiliteEnum": "dcl.enums.Responsabilite.values",
        "DclTypeDimancheEnum": "dcl.enums.TypeDimanche.values",
        "DclCanalDonEnum": "dcl.enums.CanalDon.values",
        "DclCodeJalonEnum": "dcl.enums.CodeJalon.values",
        "DclDecisionAvisEnum": "dcl.enums.DecisionAvis.values",
        "DclDecisionDemandeEnum": ["RECOMMANDER", "REFUSER"],
        "DclCategorieRessourceEnum": "dcl.enums.CategorieRessource.values",
        "DclStatutRessourceEnum": "dcl.enums.StatutRessource.values",
        "DclValidationStatutEnum": ["A_VALIDER", "VALIDE", "ARCHIVE"],
        "DclUsageActionEnum": ["CONSULTATION", "PARTAGE_WHATSAPP"],
        "DclCriterePrixEnum": "dcl.enums.CriterePrix.values",
        "DclNatureSignalementEnum": "dcl.enums.NatureSignalement.values",
        "DclStatutSignalementEnum": "dcl.enums.StatutSignalement.values",
        "DclRoleAttribuableEnum": ["PASTEUR", "REFERENT", "TRESORIER", "COMPTEUR_EXTERNE"],
        "DclFuseauEnum": ["Africa/Kinshasa", "Africa/Lubumbashi"],
        "DclIdentiteFiltreEnum": ["a_verifier", "verifiee"],
        # --- Assistant plan d'affaires (Foi et Prospérité) ---
        "BusinessPlanStatusEnum": "dcl_assistant.models.PlanStatus.values",
        "BusinessPlanStateEnum": "dcl_assistant.schemas.STATES",
        "BusinessPlanAccompanistQualityEnum": "dcl_assistant.models.AccompanistQuality.values",
        "BusinessPlanAttachmentSlotEnum": "dcl_assistant.models.AttachmentSlot.values",
        "BusinessPlanParameterKeyEnum": "dcl_assistant.params.PARAMETER_KEYS",
        "BusinessPlanParameterKindEnum": ["decimal", "list", "bool"],
        # --- Dossier v7.5 : ecoute et soutien, RUP, Particuliers, Parrains, institutions ---
        "EcouteRequestStatusEnum": "ecoute.models.RequestStatus.values",
        "EcouteContactChannelEnum": "ecoute.models.ContactChannel.values",
        "EcoutePreferredTimeEnum": "ecoute.models.PreferredTime.values",
        "EcoutePurposeEnum": "ecoute.models.RequestPurpose.values",
        "EcouteSpaceEnum": "ecoute.models.RequesterSpace.values",
        "EcouteThemeEnum": "ecoute.models.Theme.values",
        "EcouteThemeInputEnum": ["", "STRESS", "ANXIETY", "STUDIES", "FINANCIAL", "FAMILY", "VIOLENCE", "HEALTH", "OTHER"],
        "EcouteCallbackOutcomeEnum": "ecoute.models.CallbackOutcome.values",
        "EcouteNoteKindEnum": "ecoute.models.NoteKind.values",
        "EcouteResourceKindEnum": "ecoute.models.ResourceKind.values",
        "EcouteWorkshopKindEnum": "ecoute.models.WorkshopKind.values",
        "EcouteWorkshopStatusEnum": "ecoute.models.WorkshopStatus.values",
        "RupCategoryEnum": "doleances.models.ReportCategory.values",
        "RupOrganEnum": "doleances.models.ReportOrgan.values",
        "RupIdentityModeEnum": "doleances.models.IdentityMode.values",
        "RupStatusEnum": "doleances.models.ReportStatus.values",
        "RupHandleStatusEnum": ["ACKNOWLEDGED", "IN_PROGRESS", "CLOSED"],
        "ParticulierUsageEnum": "particuliers.models.Usage.values",
        "ParticulierSexEnum": "particuliers.models.Sex.values",
        "ParticulierAgeRangeEnum": "particuliers.models.AgeRange.values",
        "ParticulierLanguageEnum": "particuliers.models.Language.values",
        "ParticulierIdeaStageEnum": "particuliers.models.IdeaStage.values",
        "ParticulierIdeaStageInputEnum": ["", "IDEE", "PROTOTYPE", "INFORMELLE"],
        "ParticulierNamePublicationEnum": ["", "ACCEPT", "REFUSE"],
        "ParticulierIdeaStatusEnum": "particuliers.models.IdeaStatus.values",
        "ParticulierOrientationEnum": "particuliers.models.Orientation.values",
        "ParticulierOfferStatusEnum": "particuliers.models.OfferStatus.values",
        "ParticulierOfferDecisionEnum": ["ACCEPTED", "DECLINED"],
        "ParticulierAuthorizationStatusEnum": "particuliers.models.AuthorizationStatus.values",
        "ParticulierAuthorizationDecisionEnum": ["VALIDATED", "CORRECTION"],
        "ParrainMandateStatusEnum": "parrains.models.MandateStatus.values",
        "ParrainCollegeDocumentKindEnum": "parrains.models.CollegeDocumentKind.values",
        "ParrainExpenseStatusEnum": "parrains.models.ExpenseStatus.values",
        "ParrainExpenseDecisionEnum": ["APPROVED", "REIMBURSED", "REJECTED"],
        "InstitutionTypeEnum": ["AUTORITE", "ACHETEUR_PUBLIC"],
        # Messagerie d'encadrement (plan d'integration du 6 novembre 2026).
        "ChatConversationStatusEnum": "messagerie.models.ConversationStatus.values",
        "ChatReportStatusEnum": "messagerie.models.ReportStatus.values",
        "ChatReportCategoryEnum": ["HARASSMENT", "CORRUPTION", "DATA", "NUISANCE"],
        # Manifeste GCL-MAN-2026-01 (signatures) et registre des documents de reference (/verification?ref=...).
        "ManifestoSignatureCategoryEnum": "manifeste.models.SignatureCategory.values",
        "ManifestoSignatureStatusEnum": "manifeste.models.SignatureStatus.values",
        "ReferenceDocumentStatusEnum": "documents.models.ReferenceDocumentStatus.values",
        # Module Sujets (livrable du 7 novembre 2026).
        "SujetStatutEnum": "sujets.models.SujetStatut.values",
        "SujetPhaseEnum": "sujets.models.SujetPhase.values",
        "SujetNatureEnum": "sujets.models.Nature.values",
        "SujetNiveauEnum": "sujets.models.NiveauInvestissement.values",
        "SujetPorteursEnum": "sujets.models.Porteurs.values",
        "SujetRecueilEnum": "sujets.models.Recueil.values",
        "SujetSourceDeriveeEnum": "sujets.models.SourceDerivee.values",
        "SujetVersionSourceEnum": "sujets.models.VersionSource.values",
        "SujetPorteeRegleEnum": "sujets.models.PorteeRegle.values",
        # Lot 1 : circuit de validation des sujets.
        "SujetValidationAvisDonneurOrdreEnum": ["VALIDE", "VALIDE_AVEC_MODIFICATIONS", "NON_CONFIRME"],
        "SujetValidationAvisInstitutionEnum": ["ACCORDEE", "REFUSEE"],
        "SujetValidationTypeEnum": ["DONNEUR_ORDRE", "INSTITUTIONNELLE"],
        "SujetVerificationDecisionEnum": "sujets.models.DecisionVerification.values",
        "SujetConfirmationReponseEnum": ["ACCEPTEE", "REFUSEE"],
        "SujetPropositionStatutEnum": "sujets.models.PropositionStatut.values",
        "SujetPropositionDecisionEnum": ["RECEVABLE", "NON_RECEVABLE"],
        "SujetAjustementsReponseEnum": ["ACCEPTER", "REFUSER"],
        "SujetLettreCanalEnum": ["EMAIL", "SMS"],
        "SujetQ1Enum": ["OUI_FREQUENT", "OUI_OCCASIONNEL", "NON"],
        "SujetQ3Enum": ["MOINS_50K", "DE_50K_A_500K", "DE_500K_A_5M", "PLUS_5M"],
        "SujetQ4Enum": ["OUI", "OUI_AVEC_MODIFICATIONS", "NON"],
        "SujetQ12Enum": ["COMPTANT", "J30", "J60", "J90_PLUS", "AUTRE"],
        "SujetQ13Enum": ["QUALITE", "PRIX", "CAPACITE_REGULARITE", "CERTIFICATION", "DELAIS", "CONFIANCE", "AUTRE"],
        "SujetQ14Enum": [
            "ESSAIS_SITE",
            "DONNEES_ECHANTILLONS",
            "TUTEUR",
            "LETTRE_INTERET",
            "PARRAINAGE_COFINANCEMENT",
            "CO_INCUBATION",
            "COMMANDE_ESSAI",
        ],
        "SujetEngagementProposeEnum": ["ESSAIS_SITE", "TUTEUR", "LETTRE_INTERET", "PARRAINAGE_COFINANCEMENT", "CO_INCUBATION"],
        # Lot 2b (cote MPME, mise en relation).
        "SujetManifestationStatutEnum": "sujets.capacite_models.ManifestationStatut.values",
        "SujetManifestationNatureEnum": ["REALISATION", "ACCUEIL"],
        "SujetInvitationBinomeStatutEnum": "sujets.capacite_models.InvitationStatut.values",
        "SujetParticipationNatureEnum": "sujets.capacite_models.ParticipationNature.values",
        "SujetStatutMpmeEnum": ["A_VALIDER", "VALIDE", "OUVERT", "ATTRIBUE", "NON_CONFIRME"],
        "SujetRoutageMpmeSourceEnum": ["DECLARATION", "FICHE_ENTREPRISE", "AUCUNE"],
        "SujetBinomeDecisionEnum": ["ACCEPT", "DECLINE"],
        # Lot 2a (routage des tableaux de bord, propositions d'appui, perimetre des partenaires). Le statut des propositions
        # (ACTIVE, RETIREE) reprend l'enum du Lot 2b (meme jeu de valeurs).
        "SujetAppuiNatureEnum": "sujets.routage_models.NatureAppui.values",
        "SujetAppuiContributionEnum": ["PLATEAU", "DONNEES", "DEBOUCHE", "COFINANCEMENT", "ACCUEIL"],
        "SujetPartenairePorteeEnum": ["SUJET", "GUICHET", "FILIERE"],
        "SujetRoutageEspaceEnum": ["etudiant", "chercheur", "professeur", "centre-recherche", "guichet", "partenaire"],
        # Candidatures Elle Fournit (appel GCL-EF-2027-AC).
        "ElleFournitStatusEnum": "elle_fournit.models.ApplicationStatus.values",
        "ElleFournitCategoryEnum": "elle_fournit.models.Category.values",
        "ElleFournitEditionEnum": "elle_fournit.models.Edition.values",
        "ElleFournitSlotEnum": "elle_fournit.catalog.SLOTS",
        "ElleFournitPhaseEnum": ["BEFORE", "OPEN", "CLOSED"],
        # Pages publiques Elle Fournit (note GCL-SITE-2026-11-EF) : demandes partenaires et acheteurs, canaux.
        "ElleFournitPartnerKindEnum": "elle_fournit.partenariats.PartnerRequestKind.values",
        "ElleFournitPartnerStatusEnum": "elle_fournit.partenariats.PartnerRequestStatus.values",
        "ElleFournitCanalPageEnum": "elle_fournit.partenariats.ElleFournitCanalPage.values",
        # Canaux d'acces des pages publiques (note GCL-SITE-2026-11-RIT).
        "CanalPageEnum": "canaux.models.CanalPage.values",
        # Reserve des ingenieurs du transfert technologique (note GCL-SITE-2026-11-RIT).
        "ReserveIngenieurStatusEnum": "reserve_ingenieurs.models.EngineerStatus.values",
        "ReserveIngenieurSlotEnum": "reserve_ingenieurs.catalog.SLOTS",
        # Module Documents (note GCL-SITE-2026-11-DOC) : profils de la matrice des droits, espaces.
        "GdProfilEnum": "gestion_documentaire.models.Profil.values",
        "GdEspaceEnum": "gestion_documentaire.models.Espace.values",
        "GdRubriqueEnum": "gestion_documentaire.models.Rubrique.values",
        "GdNiveauEnum": "gestion_documentaire.models.Niveau.values",
        "GdFamilleEnum": "gestion_documentaire.models.Famille.values",
        "GdStatutEnum": "gestion_documentaire.models.Statut.values",
        "GdInstanceEnum": "gestion_documentaire.models.Instance.values",
        "GdEffetNominatifEnum": "gestion_documentaire.models.EffetNominatif.values",
        # Champ « rubrique » partage avec le module Documents : nom explicite pour la rubrique des publications.
        "AppelOffreRubriqueEnum": "appels_offres.models.Rubrique.values",
        # Page « Carrières et engagement » (note GCL-SITE-2026-11-CAR) et entité / zone des offres (appels_offres).
        "CarriereVoieEnum": "carrieres.models.Voie.values",
        "CarriereZoneEnum": "carrieres.models.Zone.values",
        "CarriereDomaineEnum": "carrieres.models.Domaine.values",
        "CarriereDisponibiliteEnum": "carrieres.models.Disponibilite.values",
        "CarriereStatutEnum": "carrieres.models.Statut.values",
        "AppelOffreEntiteEnum": "appels_offres.models.Entite.values",
        "AppelOffreZoneEnum": "appels_offres.models.Zone.values",
    },
    "TAGS": [
        {"name": "Authentification", "description": "Session, inscription, mot de passe, double authentification."},
        {"name": "Anti-robot", "description": "Defi de preuve de travail des formulaires publics."},
        {"name": "Guichets", "description": "Guichets sectoriels, sous-guichets et ressources."},
        {"name": "Universites & Hubs", "description": "Universites partenaires et hubs d'innovation."},
        {"name": "Candidatures", "description": "Candidatures aux guichets (brouillon, soumission, evaluation)."},
        {"name": "Problematiques", "description": "Problematiques soumises par les entreprises."},
        {"name": "Actualites", "description": "Articles d'actualite et moderation."},
        {"name": "Documents", "description": "Televersement chiffre et telechargement par lien signe."},
        {"name": "Notifications", "description": "Notifications de l'utilisateur connecte."},
        {"name": "Reporting", "description": "Indicateurs agreges."},
        {"name": "Administration", "description": "Utilisateurs, roles et journal d'audit."},
        {"name": "Arbitrage - Referentiels", "description": "Grilles d'evaluation et seuils de decision versionnes."},
        {"name": "Arbitrage - Entites", "description": "Entites evaluees, beneficiaires effectifs, dotations RSE."},
        {"name": "Arbitrage - Evaluations", "description": "Evaluations IIAC / PCL / IAC / IVP, contestations, certification."},
        {"name": "Arbitrage - Decisions", "description": "Decisions LSO, certificats, verification et index public."},
        {"name": "Arbitrage - Auditeurs", "description": "Invitations d'auditeurs independants."},
        {"name": "Arbitrage - Tableau de bord", "description": "Vue consolidee du regulateur."},
        {"name": "Doleances", "description": "Mecanisme de doleances citoyennes : depot public, suivi par code, traitement."},
        {"name": "Collecte citoyenne", "description": "Campagnes IAC et synchronisation de l'application des brigades."},
        {"name": "USSD", "description": "Sondage USSD *404# : callback de l'agregateur et simulateur."},
        {"name": "KYU - Inscription", "description": "KYU Etudiant : creation du compte et referentiels publics."},
        {"name": "KYU - Demandeur", "description": "KYU Etudiant : parcours du demandeur (etapes, pieces, soumission, statut, recours)."},
        {"name": "KYU - Revue", "description": "KYU Etudiant : file, verrou, grille, decisions du verificateur."},
        {"name": "KYU - Supervision", "description": "KYU : contre-validation, reaffectation, revocation, exclusions, tableau de bord."},
        {"name": "KYU - Cle de securite", "description": "KYU Etudiant : WebAuthn des verificateurs et superviseurs."},
        {"name": "KYU - Administration", "description": "KYU Etudiant : parametres, referentiels, comptes d'agents."},
        {"name": "Calculateurs TCO", "description": "Calculateurs TCO : formulaires, calcul, dossiers versionnes et signes, Jury Special."},
        {"name": "Calculateurs TCO - Administration", "description": "Parametres de reference versionnes et taux de change BCC."},
        {"name": "Contact et formulaires", "description": "Formulaires publics du site : contact, demandes, abonnements, invitations."},
        {"name": "Contact et formulaires - Administration", "description": "Messages, demandes, abonnements, invitations, routage."},
        {"name": "Tableaux de bord", "description": "Messages de bienvenue et pieces a deposer des tableaux de bord."},
        {"name": "Mes documents", "description": "Bibliotheque du Programme, modeles D1 et D2, documents officiels et verification publique."},
        {
            "name": "Écoute et soutien",
            "description": "Dispositif d'écoute et de soutien : rubrique des étudiants, encadreurs, laboratoires ; équipe d'écoute.",
        },
        {
            "name": "Signalements (RUP)",
            "description": "Registre unique des plaintes et signalements : rubrique « Signaler », organes compétents, bilan anonymisé.",
        },
        {"name": "Politiques", "description": "Acceptation des politiques anticorruption et de tolérance zéro."},
        {"name": "Particuliers", "description": "Profil Particuliers : fiche FE-GCL-PARTICULIER-2026 et rubriques selon les usages."},
        {"name": "Collège des Parrains", "description": "Profil Parrains : indicateurs agrégés, Collège, engagement, déclarations, frais."},
        {
            "name": "Foi et Prospérité - Assistant plan d'affaires",
            "description": ("Questionnaire guide, calculettes, plan d'affaires simplifie et fiche financiere du fidele."),
        },
        {
            "name": ("Foi et Prospérité - Assistant plan d'affaires (étude GCL)"),
            "description": "Plans d'affaires pour l'etude GCL, parametres et metiers.",
        },
        {"name": "Sante", "description": "Supervision."},
    ],
    "POSTPROCESSING_HOOKS": [
        "drf_spectacular.contrib.djangorestframework_camel_case.camelize_serializer_fields",
        "drf_spectacular.hooks.postprocess_schema_enums",
        "core.openapi.camelize_path_parameters",
    ],
}

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "json": {"()": "core.logging.JsonFormatter"},
    },
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "json"}},
    "root": {"handlers": ["console"], "level": env.str("LOG_LEVEL", default="INFO").upper()},
}

# --- Supervision des erreurs (MoU tableau 11) ---------------------------------------
# Active seulement si un DSN est fourni. Aucune donnee personnelle envoyee :
# ni corps de requete, ni cookies, ni adresse IP.
SENTRY_DSN = secret("SENTRY_DSN", default="")
if SENTRY_DSN:
    import sentry_sdk

    sentry_sdk.init(
        dsn=SENTRY_DSN,
        environment=env.str("SENTRY_ENVIRONMENT", default="production"),
        send_default_pii=False,
        max_request_body_size="never",
        traces_sample_rate=env.float("SENTRY_TRACES_SAMPLE_RATE", default=0.0),
    )
