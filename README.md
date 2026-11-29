# Génération Contenu Local (GCL)

Plateforme numérique du programme **Génération Contenu Local** (République
démocratique du Congo, PNUD / YouthConnekt RDC / CNJ) :

- parcours **« Mémoire-Projet d'Entreprise »** : guichets sectoriels,
  candidatures des étudiants et des chercheurs, encadrement des mémoires
  (accord de l'encadreur et du centre de recherche, invitations par e-mail),
  problématiques industrielles des entreprises et des donneurs d'ordre ;
- **moteur d'évaluation et d'arbitrage** de la valeur partagée (Mémorandum
  d'Entente GCL / PNUD, Cahier d'Orientation Technique) : grilles IVP, PCL,
  IIAC et IAC, décision de Licence Sociale d'Opérer, collecte citoyenne
  (application des brigades, USSD `*404#`), doléances, auditeurs indépendants,
  index public ;
- **calculateurs TCO** (coût total de possession) des donneurs d'ordre, des
  PME et des étudiants-chercheurs, en parité avec les prototypes du Programme :
  dossiers versionnés et signés, examinés par le Jury Spécial. Ils
  remplacent la gestion des appels d'offres, retirée le 11 octobre 2026 à la
  demande du client ;
- **site public** du dossier des contenus v1.8 (18 octobre 2026) :
  - pages B1 à B18, 12 guichets sectoriels, catalogue public des verrous, agenda des
    événements ;
  - formulaires publics (contact routé par objet, lettre d'information en double
    consentement, demandes d'invitation, Pack Maturité, NMVF, Campus Tour,
    investisseurs, partenariat) ;
  - **Guichet international** des détenteurs de technologies (accord de
    confidentialité préalable, fiche FE-GCL-BREVET-2026, appariement avec les
    verrous) ;
- **tableaux de bord** par profil : messages de bienvenue, espace « Mes documents »
  (pièces à déposer, documents officiels numérotés et vérifiables) ;
- **suivi et évaluation des boursiers** (21 octobre 2026) : bourse versée par
  livrable (convention tripartite, plan de livrables et tranches, avis de
  l'encadreur et du tuteur industriel, décision du Programme, versements
  enregistrés), montants confidentiels, rappels des échéances.

Charte graphique : bleu vif, jaune, rouge-orange et bleu nuit, titres en Lora,
texte en Public Sans ([guide technique, §2.7.2](./docs/technical-guide/02-architecture-technique.md)).

## Architecture

| Partie | Répertoire | Technologie |
|---|---|---|
| API et moteur | [`backend/`](./backend) | Django 5.2, Django REST Framework, PostgreSQL 17, Redis, Celery, stockage S3, ClamAV |
| Portail web | [`src/`](./src) | Next.js 15 (React 19, TypeScript), appels `/api/v1` sur la même origine |
| Application des brigades | [`mobile/`](./mobile/README.md) | Flutter, hors ligne, SQLCipher |
| Infrastructure | [`infra/`](./infra/README.md) | Ansible et Docker pour OVHcloud |

## Démarrage rapide (développement)

Prérequis : Python 3.13, PostgreSQL 17, Redis, MinIO (ou autre stockage S3)
avec un compartiment `gcl-documents`, Node.js ≥ 20.9 ; Flutter pour
l'application. Procédure détaillée et variables d'environnement :
[guide technique, chapitre 5](./docs/technical-guide/05-deploiement.md).

**API** (depuis `backend/`) :

```bash
cd backend
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
mkdir -p keys
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out keys/jwt_private.pem
openssl pkey -in keys/jwt_private.pem -pubout -out keys/jwt_public.pem
cp .env.example .env              # compléter : clés, base, stockage (voir le chapitre 5)
python manage.py migrate
python manage.py seed_demo        # référentiels du moteur + données de démonstration
python manage.py runserver 8000
```

**Worker** (second terminal, depuis `backend/`) : `celery -A config worker -l info` (sous macOS, ajouter `--pool threads`)
(ou `CELERY_TASK_ALWAYS_EAGER=true` dans `.env` pour s'en passer).

**Front** (racine du dépôt) :

```bash
npm install
cp .env.example .env.local        # JWT_PUBLIC_KEY = contenu de backend/keys/jwt_public.pem, \n échappés
npm run dev                       # http://localhost:3000
```

**Application mobile** :

```bash
cd mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000
```

Comptes de démonstration : `admin@gcl.cd` (mot de passe `SEED_ADMIN_PASSWORD`,
défaut `ChangeMoi!2026#Admin`) ; autres comptes avec `SEED_DEMO_PASSWORD`
(défaut `Decouverte!2026#GCL`), par exemple `regulateur@arsp.demo.cd`,
`dg@nzuri-cuivre.demo.cd`, `brigade1@collecte.demo.cd`. Ne jamais exécuter
`seed_demo` en production.

Contrat de l'API : http://127.0.0.1:8000/api/docs/openapi.json, rendu sur
http://localhost:3000/api-docs.

## Tests

```bash
cd backend && pytest && ruff check .     # API (base PostgreSQL de test)
npm run lint && npm run typecheck        # front
npm run test:e2e                         # Playwright, front et API démarrés et amorcés
cd mobile && flutter test                # application
```

Avant une démonstration : `SMOKE_BASE_URL=http://localhost:3000 npx tsx scripts/smoke-demo.ts`
visite, en lecture seule, toutes les pages publiques et le menu de chaque compte de
démonstration (`SMOKE_ADMIN_PASSWORD` sur un serveur distant ; guide technique §6.12).

## Documentation

| Document | Contenu |
|---|---|
| [`docs/technical-guide/`](./docs/technical-guide/README.md) | Guide technique : architecture fonctionnelle et technique, modèle de données, sécurité, déploiement, exploitation, moteur d'arbitrage, KYU Étudiant, calculateurs TCO, tableaux de bord, site public, formulaires et détenteurs de technologies, suivi des boursiers (PDF : `guide-technique-gcl.pdf`) |
| [`docs/technical-guide/07-moteur-arbitrage.md`](./docs/technical-guide/07-moteur-arbitrage.md) | Chaque règle du moteur avec sa source, ses seuils, sa configuration, et les écarts entre les sources |
| [`docs/technical-guide/09-calculateurs-tco.md`](./docs/technical-guide/09-calculateurs-tco.md) | Calculateurs TCO : rôles, données en ajout seul, Jury Spécial, empreinte et vérification, routes, exports, paramètres, taux de change |
| [`docs/technical-guide/11-site-public-formulaires-technologies.md`](./docs/technical-guide/11-site-public-formulaires-technologies.md) | Site public (fiches B1 à B18), 12 guichets, formulaires publics et leur protection, agenda, Guichet international, verrou anonyme, consentement, bandeau cookies |
| [`docs/technical-guide/12-suivi-boursiers.md`](./docs/technical-guide/12-suivi-boursiers.md) | Suivi des boursiers : dossier, convention, livrables et tranches, avis, décision, versements, confidentialité des montants, règles à valider par la direction |
| [`docs/tco/moteur-tco.md`](./docs/tco/moteur-tco.md) | Moteur de calcul TCO : formules onglet par onglet, parité avec les prototypes, écarts relevés, points à valider juridiquement |
| [`docs/mou/rapport-ecarts.md`](./docs/mou/rapport-ecarts.md) | Rapport d'écarts : chaque exigence du MoU et chaque demande complémentaire du client, avec son statut et sa preuve |
| [`docs/api/mobile-integration-guide.md`](./docs/api/mobile-integration-guide.md) | Contrat de l'API pour un client mobile : authentification, erreurs, limites, collecte, doléances |
| [`docs/security/security-controls-mapping.md`](./docs/security/security-controls-mapping.md) | Matrice de conformité : catalogue de 64 contrôles, MoU tableaux 14 et 15 |
| [`mobile/README.md`](./mobile/README.md) | Application Flutter des brigades |
| [`infra/README.md`](./infra/README.md) | Infrastructure et procédure de déploiement |
| [`docs/user-guide/guide-utilisateur-gcl.pdf`](./docs/user-guide/guide-utilisateur-gcl.pdf) | Guide utilisateur illustré (`npx tsx scripts/generate-user-guide-pdf.ts`) |
| [`docs/presentation/moteur-arbitrage-explique.pdf`](./docs/presentation/moteur-arbitrage-explique.pdf) | Le moteur d'évaluation et d'arbitrage expliqué, support de présentation (`npm run docs:presentation`) |
| [`docs/SPRINT_PLAN.md`](./docs/SPRINT_PLAN.md) | Découpage historique en sprints |

Le répertoire `docker/` appartient à l'ancienne pile (Next.js / Prisma / MySQL)
et n'est plus la référence de déploiement.

## Sécurité

Jetons RS256 dont la clé privée ne quitte pas l'API, mots de passe argon2id,
MFA TOTP, RBAC à 18 rôles avec contrôle d'objet, preuve de travail ALTCHA, champ
piège et limites de débit sur les formulaires publics, consentement journalisé à
l'inscription, pièces analysées par ClamAV et chiffrées
AES-256-GCM, journal d'audit à empreintes chaînées vérifiable, CSP à nonce.
Détail, y compris les écarts ouverts :
[matrice de conformité](./docs/security/security-controls-mapping.md).

Pour signaler une vulnérabilité, contacter directement l'équipe technique du
programme plutôt que d'ouvrir un ticket public.
