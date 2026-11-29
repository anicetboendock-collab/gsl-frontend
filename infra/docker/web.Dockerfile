# syntax=docker/dockerfile:1.7
# =============================================================================
# Image du front Next.js (rendu serveur, sortie `standalone`).
# Contexte de construction : RACINE du depot (voir web.Dockerfile.dockerignore).
#
#   docker build -f infra/docker/web.Dockerfile -t gcl-web .
#
# Variables lues a la CONSTRUCTION (gravees dans l'image par `next build`) :
#   API_INTERNAL_URL        destination des rewrites /api/v1/* de next.config.ts
#                           (en production Nginx route /api/* vers Django avant
#                           Next ; les rewrites ne servent qu'en acces direct)
#   APP_URL                 metadataBase des pages
#   STORAGE_PUBLIC_HOSTNAME domaine autorise pour next/image
# Variables lues a l'EXECUTION : API_INTERNAL_URL (appels serveur de
# src/lib/server-api.ts), JWT_PUBLIC_KEY (PEM, "\n" echappes), COOKIE_SECURE.
# =============================================================================

ARG NODE_IMAGE=node:22.23.3-trixie-slim

# --- Etape 1 : dependances ------------------------------------------------------
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
ENV HUSKY=0
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# --- Etape 2 : construction -----------------------------------------------------
FROM ${NODE_IMAGE} AS builder
WORKDIR /app
ARG API_INTERNAL_URL=http://127.0.0.1:8000
ARG APP_URL=https://www.generationcontenulocal.cd
ARG STORAGE_PUBLIC_HOSTNAME=localhost
ENV NEXT_TELEMETRY_DISABLED=1 \
    API_INTERNAL_URL=${API_INTERNAL_URL} \
    APP_URL=${APP_URL} \
    STORAGE_PUBLIC_HOSTNAME=${STORAGE_PUBLIC_HOSTNAME}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# --- Etape 3 : execution (non root) -------------------------------------------
FROM ${NODE_IMAGE} AS web
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# L'image node fournit deja l'utilisateur non privilegie "node" (uid 1000).
COPY --from=builder --chown=root:root /app/public ./public
COPY --from=builder --chown=root:root /app/.next/standalone ./
COPY --from=builder --chown=root:root /app/.next/static ./.next/static
# Next ecrit son cache d'images dans .next/cache : seul repertoire inscriptible.
RUN mkdir -p .next/cache && chown 1000:1000 .next/cache
USER 1000:1000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server.js"]
