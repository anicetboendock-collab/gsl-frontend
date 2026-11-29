# syntax=docker/dockerfile:1.7
# =============================================================================
# Images Python de la plateforme GCL (un seul Dockerfile, trois cibles) :
#
#   --target api      Django + Gunicorn (API REST /api/*)
#   --target worker   Celery (worker ; le planificateur `beat` reutilise cette
#                     image avec une autre commande, voir compose.yml)
#   --target migrate  job ponctuel : `migrate` puis `load_arbitrage_referentials`
#
# Contexte de construction : RACINE du depot (voir api.Dockerfile.dockerignore,
# qui n'admet que backend/ et infra/docker/gunicorn.conf.py).
#
#   docker build -f infra/docker/api.Dockerfile --target api -t gcl-api .
#
# `collectstatic` n'est pas execute : `django.contrib.staticfiles` n'est pas
# installe (l'API ne sert aucun fichier statique ; le schema OpenAPI est
# genere dynamiquement). A ajouter ici si l'application l'installe un jour.
# =============================================================================

ARG PYTHON_IMAGE=python:3.13.15-slim-trixie

# --- Etape 1 : environnement virtuel avec les dependances ---------------------
FROM ${PYTHON_IMAGE} AS builder
ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONDONTWRITEBYTECODE=1
WORKDIR /build
COPY backend/requirements.txt ./requirements.txt
RUN python -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-compile -r requirements.txt

# --- Etape 2 : socle d'execution commun (non root) ----------------------------
FROM ${PYTHON_IMAGE} AS runtime
# libpq5 : psycopg 3 (implementation "python") charge la libpq du systeme.
# tini   : PID 1 propre (signaux, processus zombies de Celery).
# hadolint ignore=DL3008
RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq5 tini \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 10001 gcl \
    && useradd --system --uid 10001 --gid gcl --home-dir /app --shell /usr/sbin/nologin gcl

ENV PATH=/opt/venv/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DJANGO_SETTINGS_MODULE=config.settings

COPY --from=builder /opt/venv /opt/venv
WORKDIR /app
COPY --chown=root:root backend/ /app/
COPY --chown=root:root infra/docker/gunicorn.conf.py /app/gunicorn.conf.py
# Code en lecture seule pour l'utilisateur d'execution : il n'ecrit que dans /tmp.
RUN python -m compileall -q /app /opt/venv \
    && chmod -R a+rX,go-w /app

USER 10001:10001
ENTRYPOINT ["/usr/bin/tini", "--"]

# --- Cible : API --------------------------------------------------------------
FROM runtime AS api
EXPOSE 8000
# La sonde interroge /api/v1/health (base + Redis) : un conteneur dont la base
# est injoignable est declare "unhealthy", ce que voit aussi le Load Balancer.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD ["python", "-c", "import os,sys,urllib.request;port=os.environ.get('GUNICORN_BIND','0.0.0.0:8000').rsplit(':',1)[1];sys.exit(0 if urllib.request.urlopen(f'http://127.0.0.1:{port}/api/v1/health',timeout=4).status==200 else 1)"]
CMD ["gunicorn", "--config", "/app/gunicorn.conf.py", "config.wsgi:application"]

# --- Cible : worker Celery ------------------------------------------------------
FROM runtime AS worker
HEALTHCHECK --interval=60s --timeout=20s --start-period=60s --retries=3 \
    CMD ["sh", "-c", "celery -A config inspect ping --timeout 10 -d \"celery@$(hostname)\" >/dev/null"]
CMD ["sh", "-c", "exec celery -A config worker --loglevel=INFO --hostname \"celery@$(hostname)\" --concurrency \"${CELERY_CONCURRENCY:-2}\" --max-tasks-per-child 200"]

# --- Cible : migrations (job ponctuel, jamais un service permanent) -----------
FROM runtime AS migrate
HEALTHCHECK NONE
CMD ["sh", "-c", "python manage.py migrate --noinput && python manage.py load_arbitrage_referentials"]
