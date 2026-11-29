"""
Configuration Gunicorn de l'API GCL (image `api`).

Toutes les valeurs se reglent par variable d'environnement, fixees par Ansible
(`gunicorn_workers` dans les group_vars) ou par compose.yml en recette.

Dimensionnement : le dossier d'hebergement (tableau 16) retient un debit de
12 requetes/s par worker ; 9 workers par noeud VPS-3 donnent les 108 req/s par
noeud du tableau (216 req/s pour la paire), 13 workers par VPS-4 donnent 156.
"""
import os

bind = os.environ.get("GUNICORN_BIND", "0.0.0.0:8000")
workers = int(os.environ.get("GUNICORN_WORKERS", "3"))
threads = int(os.environ.get("GUNICORN_THREADS", "1"))
timeout = int(os.environ.get("GUNICORN_TIMEOUT", "60"))
graceful_timeout = 30
keepalive = 5
# Recyclage periodique des workers : borne une eventuelle fuite memoire.
max_requests = 1000
max_requests_jitter = 100
# Nginx est local (reseau hote en production, reseau Docker en recette) :
# on ne fait confiance aux en-tetes X-Forwarded-* que venant de lui.
forwarded_allow_ips = os.environ.get("GUNICORN_FORWARDED_ALLOW_IPS", "127.0.0.1")
# Journaux sur la sortie standard, collectes par journald / Alloy -> Loki.
accesslog = "-"
errorlog = "-"
loglevel = os.environ.get("GUNICORN_LOG_LEVEL", "info")
# Fichiers temporaires des workers en memoire (systeme de fichiers en lecture seule).
worker_tmp_dir = "/dev/shm"
