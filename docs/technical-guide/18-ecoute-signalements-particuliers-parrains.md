# 18. Écoute et soutien, « Signaler » (RUP), politiques, Particuliers, Parrains, institutions

Dossier complet développeur v7.5 (30 octobre 2026) : Partie C, section 4 « Équipe d'écoute et de soutien » (p. 212-214), règles communes p. 162, cartes RUP de « Vos outils », profils Particuliers (p. 139, 157, 207-209) et Parrains (p. 140, 151-152, 158, 162, 164), institutions autorités / acheteurs publics (p. 157-158, 164-166).

## 1. Rôles ajoutés (`core/enums.py`, `core/permissions.py`)

| Rôle | Espace | Création | Double authentification |
|---|---|---|---|
| `LISTENING_TEAM` : équipe d'écoute (psychologues, assistants sociaux) | `/espace-ecoute` (avant le 19 novembre 2026 : `/ecoute`, désormais page publique) | administration (attribution de rôle) | obligatoire (`core/internal_access.py`) |
| `ETHICS_CELL` : Cellule Éthique et Équité | `/cellule-ethique` | administration | obligatoire |
| `ANTICORRUPTION_CELL` : Cellule anticorruption | `/cellule-anticorruption` | administration | obligatoire |
| `PARTICULIER` | `/particulier` | inscription libre (`/inscription?profil=particulier`) | non |
| `PARRAIN` : Collège des Parrains institutionnels | `/parrain` | invitation de l'administration uniquement (`/admin/parrains`) | non |
| `PUBLIC_BUYER` : institution « acheteur public » validée | `/institution` (+ `/institution/tco`) | attribué par la validation du type d'institution | non |

**Cloisonnement des comptes** (`ecoute/access.py`, appelé par `accounts.admin_services.assign_role`) : `LISTENING_TEAM`, `ETHICS_CELL` et `ANTICORRUPTION_CELL` ne se cumulent avec aucun autre rôle, administrateur compris (409). Seules les deux cellules peuvent être tenues par une même personne. Un administrateur ne peut donc jamais s'attribuer l'accès au contenu.

Permissions : `ecoute:request` (STUDENT, RESEARCHER, PROFESSOR, EXPERT, RESEARCH_CENTER), `ecoute:team` (LISTENING_TEAM), `ecoute:stats` (LISTENING_TEAM, COORDINATOR), `rup:report` et `rup:bilan` (tout rôle, `UNIVERSAL_PERMISSIONS`), `rup:ethics`, `rup:anticorruption`, `rup:incubator` (ADMIN), `particulier:own` / `particulier:manage` (ADMIN), `parrain:own` / `parrain:manage` (ADMIN). ADMIN n'a **aucune** permission `ecoute:*`, ni `rup:ethics`, ni `rup:anticorruption`.

## 2. Dispositif d'écoute et de soutien (app `ecoute`)

- Rubrique « Écoute et soutien » des tableaux de bord Étudiants et chercheurs, Encadreurs et Laboratoires : entrée de menu et lien depuis l'accueil ; coordonnées de la cellule d'écoute (depuis le 13 novembre 2026, numéro dédié joignable 24 h/24 sur WhatsApp, lu dans `core/cellule_ecoute.py`, chapitre 22), `ecoute@generationcontenulocal.cd`, rappel « En cas de danger immédiat, contactez un service d'urgences. » ; bouton « Demander un soutien » (comment vous joindre, moment préféré, rappel téléphonique ou message, quelques mots facultatifs ; un encadreur ou un laboratoire peut demander un conseil pour un étudiant) ; ateliers et groupes de parole avec inscription ; ressources : chapitre 7 et annexe E « À paraître », guide complet téléchargeable.
- Tableau de bord interne `/espace-ecoute` : demandes (nouvelle, en cours, orientée, close ; attribution à un membre de l'équipe ; rappels ; alerte au-delà de 24 h sans prise en charge), dossier de suivi (notes d'entretien, plan d'accompagnement), annuaire d'orientation par province et traçabilité des orientations, ateliers (programmation, inscrits, présences), statistiques anonymes (aussi `/coordination/ecoute` pour le coordonnateur, cases de moins de 5 masquées).
- **Confidentialité** : identité du demandeur, coordonnées, message, notes, plan, notes de rappel et d'orientation et inscriptions aux ateliers chiffrés au repos (AES-256-GCM, `core.crypto`). Aucune clé étrangère vers `accounts.User` : l'identité est chiffrée et le demandeur retrouve ses demandes par une empreinte HMAC (`requester_lookup`). Le dépôt d'une demande et l'inscription à un atelier ne sont **pas** écrits au journal général (lisible par l'administration) ; chaque accès de l'équipe (liste, dossier, écriture) y est écrit avec l'auteur et la date, sans contenu. Aucun autre module n'importe `ecoute.models` ou `ecoute.services` (test `test_no_other_module_imports_ecoute_data`).

Depuis le 13 novembre 2026, le bouton « Parler à quelqu'un » affiche ces coordonnées dans tous les espaces des bénéficiaires, et la page publique « Santé mentale et bien-être » existe mais reste masquée en production (§22.4). La plateforme n'enregistre aucun recours à la cellule par ce bouton.

Routes : `GET /ecoute/espace`, `POST /ecoute/demandes`, `POST|DELETE /ecoute/ateliers/{id}/inscription`, `GET /ecoute/equipe/demandes`, `GET|PATCH /ecoute/equipe/demandes/{id}`, `POST …/rappels`, `POST …/notes`, `POST …/orientations`, `GET /ecoute/equipe/membres`, `GET|POST /ecoute/equipe/annuaire`, `PATCH /ecoute/equipe/annuaire/{id}`, `GET|POST /ecoute/equipe/ateliers`, `GET|PATCH /ecoute/equipe/ateliers/{id}`, `POST …/presences`, `GET /ecoute/statistiques`.

## 3. Rubrique « Signaler » : Registre unique des plaintes et signalements (RUP)

Extension de l'app `doleances` (modèles `Report`, `ReportNote`, table `rup_reports`) : le signalement citoyen public (Baromètre citoyen de l'acceptabilité depuis le 14 novembre 2026, anciennes doléances, chapitre 24) reste un circuit distinct et entre dans le bilan annuel (origine « Communautés »).

- Bouton « Signaler » dans la barre supérieure de **chaque** tableau de bord (`DashboardShell`) : catégories harcèlement, corruption / prête-nom / fraude, retard de paiement, nuisance, qualité, données ; nominatif, sous pseudonyme ou anonyme ; code de suivi `RUP-XXXX-XXXX` ; coordonnées de la ligne d'écoute.
- Routage : harcèlement → `ETHICS_CELL` ; corruption, prête-nom, fraude → `ANTICORRUPTION_CELL` (anticorruption@generationcontenulocal.cd) ; autres → Incubateur (`/admin/signalements`). L'administration reçoit 404 sur tout signalement des deux cellules.
- Aucun nom dans le registre : identité, pseudonyme, description, contact, réponse et notes chiffrés ; signalement anonyme sans empreinte du compte. Accusé de réception attendu sous 48 heures (`acknowledge_due_at`, alerte dans le registre). Consultation et traitement journalisés sans contenu ; dépôt non journalisé (anonymat : adresse IP et compte de la requête).
- Bilan annuel anonymisé `GET /signalements/bilan` (par catégorie, par origine, délais ; cases de moins de 5 masquées), affiché aux Parrains.

Routes : `POST /signalements`, `GET /signalements/mes-signalements`, `GET /signalements/suivi/{code}`, `GET /signalements/bilan`, `GET /signalements/registre`, `GET /signalements/registre/{id}`, `POST /signalements/registre/{id}/traiter`.

## 4. Acceptation des politiques (app `politiques`)

- Inscription : case non pré-cochée `acceptPolicies` (Politique anticorruption GCL-POL-COR-2026-05, Politique de tolérance zéro GCL-POL-ETH-2026-02, 18 ans révolus, acte d'engagement individuel) sur tous les formulaires (`/auth/register`, invitation, `/kyu/inscription`). PDF : `/telechargements/Politique_Anticorruption_GCL-POL-COR-2026-05.pdf`, `/telechargements/Politique_Tolerance_Zero_Harcelement_GCL-POL-ETH-2026-02.pdf`.
- Journal en ajout seul `policy_acceptances` (déclencheur PostgreSQL), une ligne par politique, horodatée, version, empreinte IP.
- Comptes existants : `GET /politiques/acceptation` renvoie `required: true` pour un compte créé avant `POLICIES_EFFECTIVE_AT` (défaut 2026-11-01) sans acceptation ; `PolicyGate` (dans `DashboardShell`) affiche alors l'écran d'acceptation obligatoire, `POST /politiques/acceptation`.

## 5. Particuliers (app `particuliers`)

Fiche FE-GCL-PARTICULIER-2026 (libellés de la version papier) remplie dans l'espace après la création du compte : identité, contact, usages (au moins un), rubrique 4 selon les usages (les données des usages non cochés ne sont pas conservées ; données de l'enfant chiffrées), consentements. Le tableau de bord n'affiche que les rubriques des usages : Mes dons (fiches Contributeur santé au même courriel, sans paiement), Transparence, Mon idée / Orientation (orientée par l'Incubateur), Mon mentorat (engagement de confidentialité, gratuité), Mon enfant (autorisation parentale du Guichet Adolescent, aucun compte pour le mineur), « Mon projet / Ma communauté » (Foi et Prospérité : liens vers `/foi-et-prosperite/espace` et `…/espace/profil`, `src/lib/particuliers.ts` ; le rôle PARTICULIER reçoit `dcl:fidele`, chapitre 20). Bouton « Être informé » de Cash-Flow Direct : enregistre seulement l'intérêt. Administration : `/admin/particuliers`.

## 6. Parrains (app `parrains`)

Invitation `PlatformInvitation` de type `PARRAIN` créée par `/admin/parrains` avec le mandat (titre, désignation par le CA, dates, fronts). Espace `/parrain` : indicateurs nationaux agrégés, bilan anonymisé du RUP, Collège (calendrier, ordres du jour, comptes rendus, avis et réponses du CA publiés par l'administration), engagement, déclarations d'intérêts (échéance annuelle), frais (justificatifs, statut de remboursement), acte d'acceptation. Toute réponse 403 à un compte PARRAIN est journalisée (`parrain.access_blocked`, `core/errors.py`). Fin de mandat : lecture seule automatique après `end_date` (écritures 403 journalisées), puis archivage par l'administration (compte désactivé).

## 7. Institutions : autorités et acheteurs publics

Type choisi à l'invitation (`institutionType` : `AUTORITE` par défaut, `ACHETEUR_PUBLIC`) et validé par l'Incubateur (`POST /admin/institutions/comptes/{id}/type`). Un acheteur public validé reçoit `PUBLIC_BUYER` (`tco:use-do`, `/institution/tco`) ; une autorité n'a pas accès aux classeurs ISF et IIAC. `GET /institution/type` alimente le panneau de l'accueil Institutions.

## 8. Démonstration (`core/demo/v75_seed.py`)

Mot de passe : celui des comptes de démonstration (`SEED_DEMO_PASSWORD`, défaut `Decouverte!2026#GCL`).

| Compte | Rôle | Secret TOTP |
|---|---|---|
| `ecoute.equipe@gcl.demo.cd` | LISTENING_TEAM | `GCLDEMOECOUTESOUTIENAAAAAAAAAAAA` |
| `cellule.ethique@gcl.demo.cd` | ETHICS_CELL | `GCLDEMOCELLULEETHIQUEAAAAAAAAAAA` |
| `cellule.anticorruption@gcl.demo.cd` | ANTICORRUPTION_CELL | `GCLDEMOCELLULEANTICORRUPTIONAAAA` |
| `particulier@gcl.demo.cd` | PARTICULIER | - |
| `parrain@gcl.demo.cd` | PARRAIN | - |
| `acheteur.public@gcl.demo.cd` | INSTITUTION + PUBLIC_BUYER | - |

Le seed crée aussi un annuaire d'orientation et deux ateliers fictifs, une demande de soutien et un signalement fictifs, une réunion du Collège, et enregistre l'acceptation des politiques pour tous les comptes de démonstration (sans quoi l'écran d'acceptation s'afficherait à chaque connexion). Ces secrets ne protègent que des comptes fictifs : jamais en production.
