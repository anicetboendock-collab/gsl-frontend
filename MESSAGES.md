# MESSAGES — communication entre développeurs

Équipe : **dev-a Axl** · **dev-b Peniel** · **dev-c Jonathan**
Fichiers de tâches : [taches-dev-a.md](./taches-dev-a.md) · [taches-dev-b.md](./taches-dev-b.md) · [taches-dev-c.md](./taches-dev-c.md)

Ce fichier sert à se parler sans passer par un outil particulier (Claude Code ou non).
Ajouter ses messages **en bas de la section « Journal »**, ne jamais supprimer ni réécrire le message d'un autre.

## Format d'un message
```
### AAAA-MM-JJ HH:MM — de <Prénom> → <Prénom | tous>  [INFO | QUESTION | BLOCAGE | DÉCISION | FUSION]
Texte court. Fichiers ou tâches concernés (ex. B-03, src/components/ui/modal.tsx).
```
Une QUESTION reçoit une réponse sous le même message (`> Réponse de <Prénom> : …`). Une DÉCISION validée est reportée dans « Décisions en vigueur ».

## Règles communes (valables pour les trois développeurs)
1. **Formulaires en modale.** Aucun formulaire n'a sa propre page : il s'ouvre en boîte modale depuis la page ou le bouton concerné. Formulaire long = modale à étapes avec **« Précédent »** et **« Suivant »** (le dernier devient « Envoyer »), validation par étape. Composants : `Modal` et `MultiStepModal` dans `src/components/ui/`. Les anciennes URL de formulaire restent valides (la page ouvre la modale).
2. **Message de commit** : `YY/MM/DD h:i:s v1.0.2 <Prénom>`, par exemple `26/11/30 14:05:09 v1.0.2 Axl`. Commande : `date +"%y/%m/%d %H:%M:%S"`. Description en français dans le corps du message.
3. **Branches** : Axl sur `Axl`, Peniel sur `Peniel`, Jonathan sur `Jonathan`. `main` = intégration, on y fusionne après annonce ici. Récupérer `main` souvent (`git fetch && git merge origin/main`).
4. **Avant chaque push** : `npm run typecheck` et `npm run lint` passent. Les tests e2e concernés sont adaptés.
5. **`.claude/` et `CLAUDE.md` sont versionnés.** Ne pas committer `.claude/settings.local.json`. `instruictions.md` reste personnel (ignoré).
6. **Propriétaires de dossiers** (plan v4 du 2026-12-02) : **Axl** — `src/components/ui/*`, `tailwind.config.ts`, `src/app/globals.css`, site public, guichets, `src/components/{public,layout}/*`, espaces investisseur / partenaire / institution / détenteur. **Jonathan** — tout le reste, y compris authentification, accès par rôle, middleware, client API, écoute et CI du front. **Peniel** — aucun dossier pour l'instant. Pour modifier un dossier d'un autre : message ici d'abord.
7. **Ne jamais présenter comme disponible** une fonction fermée (catégorie B) ou dépendant d'un service externe non branché (catégorie C) : voir `docs/livrables/fonctions-plateforme-2026-11-25.md`.
8. **Front uniquement.** Personne ne touche au backend (`backend/`, `mobile/`, jobs backend de la CI, Ansible) : on ne les ajoute pas au dépôt, on ne les copie pas, on ne les modifie pas, on n'invente pas d'endpoint. Un besoin d'API se note dans « Demandes à l'équipe backend » ci-dessous.
9. **Endpoints inchangés.** Les appels du front pointent vers un backend qui n'est pas ici : on ne modifie jamais un chemin d'endpoint, ses paramètres ni le format des requêtes et réponses, et on n'appelle aucune route nouvelle. Vérification faite le 2026-12-01 : les 614 chemins d'appel présents au départ sont identiques aujourd'hui (aucun ajouté, aucun retiré).
10. **Sécurité** : remplir honnêtement la checklist de `.github/pull_request_template.md` ; aucun secret dans le dépôt.

## Décisions en vigueur
- 2026-11-30 — La branche `Axl` (nouvelle charte, accueil, `tailwind.config.ts`, `globals.css`) a été fusionnée dans `main` ; en cas de désaccord de contenu à cette fusion, la branche Axl primait. (Fusion sans conflit.)
- 2026-11-30 — Le périmètre de travail est le **cahier des charges complet** réparti dans les trois fichiers de tâches (et non plus « les 19 premiers »).

- 2026-11-30 — **Le message de commit porte le nom du développeur qui commite**, pas seulement « Jonathan » : `YY/MM/DD h:i:s v1.0.2 Axl`, `… v1.0.2 Peniel` ou `… v1.0.2 Jonathan`. Aucune mention d'outil d'IA dans les messages de commit (pas de « Co-Authored-By »).

- 2026-12-01 — **Plan refait, front uniquement**, réparti entre les trois développeurs (voir `taches-dev-a.md`, `taches-dev-b.md`, `taches-dev-c.md`). Il remplace le plan du 2026-11-30 : la proposition de transférer C-05, C-08, C-09 et C-10 à Peniel est **annulée** (les arbitrages de ces blocs sont redistribués dans le nouveau plan). Le backend ne se touche en aucun cas.

## Questions ouvertes
- **Q1 — Issues GitHub** : où est la liste des issues (« 19 premiers ») ? À exporter ou à copier ici. *(Jonathan)*
- **Q2 — Source de vérité** : le cahier des charges (v1.0, 19/09/2026) parle de 13 guichets et 7 rôles ; la plateforme actuelle en a 12 et de nombreux autres rôles (`docs/livrables/fonctions-plateforme-2026-11-25.md`, `docs/mou/rapport-ecarts.md`). On suit la plateforme actuelle sauf avis contraire. *(tous)*
- **Q3 — Pages d'authentification** : la consigne « formulaire = modale » s'applique-t-elle à connexion et inscription (B-01) ? Proposition : oui, modale ouverte depuis l'en-tête, en gardant les routes `/connexion` et `/inscription` qui ouvrent la modale. *(Jonathan à confirmer avec le client)*
- **Q4 — Backend** : le front appelle `/api/v1` ; l'API (Django) n'est pas dans ce dépôt. Où tourne-t-elle pour nos tests e2e, et qui la maintient ? *(tous)*
- **Q5 — Fins de ligne** : avertissements CRLF/LF à chaque commit sous Windows ; faut-il normaliser (`.gitattributes`) ? *(Peniel, B-08)*

## Demandes à l'équipe backend
*(le front ne les réalise pas ; une ligne par demande, avec la tâche concernée)*
- C-02 — Candidature « incomplète » : modification (PATCH) et re-soumission (submit) autorisées ? Le statut repasse-t-il à SUBMITTED ?
- C-03 — Imposer côté serveur un motif de refus d'accord (≥ 10 caractères) ; `/encadrements` doit renvoyer `decidedAt` et `comment` ; ajouter relance et annulation d'une demande, et une notification interne d'accord ; l'envoi réel des courriels d'invitation.
- C-04 — Champ du motif de rejet dans `GET /problematiques/{id}` ; enregistrement d'une problématique en brouillon ; changement de confidentialité après dépôt.
- C-06 — Suivi de prototype ; changement de mentor après coup ; évaluation propre au mentor ; lien dossier de suivi → sPME.
- C-07 — Route de lien signé de courte durée pour le téléchargement ; statut fiable de l'antivirus (aujourd'hui seul INFECTED est relayé).
- C-08 — Route d'édition du profil mentor du professeur ; messagerie / binôme pour le centre de recherche.
- C-10 — Endpoint de rejet distinct (aujourd'hui `POST .../validation` avec `decision=REJECT`) ; limite de taille des pièces ; liste des libellés d'actions du journal d'audit ; marqueur serveur du caractère fictif du connecteur comptable.
- C-09 — Route de modification du profil entreprise (nom, RCCM, NIF, secteur, adresse, site, description).
- C-12 — Recherche et pagination côté serveur pour l'annuaire du suivi des mémoires ; indicateur clair de disponibilité des données financières.
- Revue de sécurité (2026-12-01) — Retirer `totalAmount` / `trancheAmount` des réponses de suivi pour l'encadreur et le centre tant que `amountsVisibleToSupervision` est faux, et fournir `viewer.amountsVisible` dans la liste des suivis (la liste se règle encore sur le rôle).
- Revue de sécurité — Confirmer ce qui est réellement fait aux pièces déposées par lien signé (antivirus, chiffrement) ; le front affiche « non analysé » en attendant.
- Revue de sécurité — Faire respecter la fermeture du registre de la propriété réelle et du module Sujets sur **toutes** leurs routes (le front ne masque que les menus).
- Revue de sécurité — Nettoyer les noms de fichiers de `Content-Disposition` ; vérifier la propriété du document sur `/documents-officiels/{id}/pdf` et `/piece-jointe` ; appliquer taille maximale et type réel des pièces et des preuves de dépense ; contrôler le `documentId` de `/finances/depenses/{id}/pieces`.
- Revue de sécurité — Journaliser côté serveur : changements de statut de dossier, décisions de tranche, accès d'audit, affectations de chef de projet, seuils de convention, activation du MFA, changement de mot de passe, consultation de l'annuaire du suivi. Confirmer que les notifications annoncées existent.
- Revue de sécurité — `/auth/mfa/setup` : une seule forme de réponse, secret non rejouable, limitation de débit sur `/auth/mfa/verify` et `/auth/change-password`. Motifs de décision sous un nom de champ stable et visibles du seul propriétaire et de l'administration.
- Revue de sécurité — Formulaires publics : revalider côté serveur consentement, honeypot, ALTCHA, longueurs et formats, avec limitation de débit par IP ou appareil.
- B-03 — Champ `reason` / `comment` sur `POST /admin/parrains/frais/{id}/decision`, `POST /admin/particuliers/mentors/{id}/decision`, `POST /admin/particuliers/idees/{id}/orienter`, `PATCH /admin/centres-recherche/{id}`, `POST /actualites/{id}/status`, `PATCH /admin/appels-d-offres/{id}` ; champ de motif distinct de « Suite donnée » sur `POST /admin/partenaires-sponsors/{id}/decision` ; motif de 10 caractères imposé sur `/candidatures/{id}/review` et `/problematiques/{id}/review` ; score côté problématique si le client le veut ; valeurs exactes des statuts des offres de mentorat et des autorisations parentales.
- B-03 (lot 3) — Champ de motif sur les clôtures et refus (aujourd'hui stocké dans les notes internes, deux requêtes) et sur `POST /admin/invitations/{id}/decision` (le refus exige un motif à l'écran mais il n'est pas transmis) ; `/admin/audit` : empreinte, résultat de vérification d'intégrité et liste des libellés d'action ; motif sur le retrait des clés de sécurité KYU (`DELETE`).
- B-05 — Notifications : champ `type`, champ `link` (ou identifiant d'objet), route « tout marquer comme lu » et route de préférences de notification ; taille maximale des pièces jointes de la messagerie (10 Mo supposés côté interface).
- B-07 — Jurys : indiquer si une convocation partie est « dans la plateforme » (le texte l'affirme d'après la règle de la catégorie C) ; raison d'un refus de signature du procès-verbal (`canSign` seul aujourd'hui) ; comparaison de versions côté jurys de l'Incubateur.
- B-08 — KYU : indiquer si le serveur est en mode démonstration (la mention sur la clé de sécurité est conditionnelle) ; imposer côté serveur le motif de 10 caractères des décisions de revue.
- C-13 — TCO : aucune route de renommage ni de suppression d'un dossier ; confirmer que le motif de 10 caractères d'une demande de correction est imposé côté serveur.
- C-14 — Foi et Prospérité : champ de motif sur les décisions de retrait, de signalement, de vérification d'identité, de validation du kit et de signature ; typage des valeurs de `rang` des Ambassadeurs.
- C-15 — « Elle fournit », espace participante : aucun endpoint (déclaration, mentorat, groupements, contrats, rendez-vous, pièces, manifestation d'intérêt, répertoire) ; confirmer qu'aucun retrait en ligne des signatures et soumissions n'existe.
- A-04 — Campus Tour : référentiel des campus rattaché aux événements et nombres agrégés de demandes et participants ; `GET /evenements` : indiquer si les invitations sont ouvertes ; actualités : pagination, filtre et identifiant de catégorie, image de couverture.
- A-03 — Confirmer que l'API exclut elle-même les verrous et documents non TDR de GCL-DSEC.
- A-09 — Manifestation d'intérêt rattachée à une problématique et au compte (liste, statut) ; demandes de financement ; catalogue des MPME ouvertes à l'investissement.
- A-10 — Modification des profils investisseur, partenaire et institution ; indicateurs propres au périmètre d'un partenaire (`/reporting/kpi` est global).
- B-06 — Obligation de MFA pour les administrateurs, élévation Just-in-Time, durée de session du back-office.

## Tâches reprises par Jonathan (réservations)
*Jonathan a fini son lot et avance sur les tâches d'Axl et de Peniel, **une à la fois**, pour éviter les conflits. Une tâche réservée ici ne se touche pas ; si tu l'avais déjà commencée, dis-le dans le journal et je la libère tout de suite. Chaque tâche livrée est cochée dans le fichier de son propriétaire, avec le commit.*
| Tâche | Propriétaire d'origine | État |
|---|---|---|
| B-03 Back-office admin en modale | Peniel | **livrée** (lot 1 gestion du programme, lot 2 revues et décisions, lot 3 formulaires reçus et journal d'audit) |
| B-04 Reporting (tableau de bord admin, composants réutilisables) | Peniel | **livrée** |
| B-05 Notifications et messagerie | Peniel | **livrée** |
| B-06 Moteur d'arbitrage (interface) | Peniel | **livrée** |
| B-07 Jurys (jury spécial TCO, espace jury, suivi des jurys) | Peniel | **livrée**, sauf le jury spécial TCO (repris dans C-13) |
| B-08 KYU (parcours du demandeur, revue KYU) | Peniel | **livrée**, sauf `kyu-register-form.tsx` (reste à B-01) |

## Journal

### 2026-11-30 — de Jonathan → tous  [INFO]
Fusion de la branche `Axl` dans `main` (avance rapide, aucun conflit), puis `main` fusionné dans `Jonathan`.
Livré côté Jonathan : composants `Modal` / `MultiStepModal`, formulaires publics (contact, formulaires configurés, newsletter, invitation, signalement, contribution santé, partenaire/sponsor, pièces) passés en modale, tests e2e adaptés (non exécutés : il faut le front et l'API).
Reste (tâche C-01) : formulaires des espaces connectés (candidature, problématiques, doléances, fiche d'enregistrement, « Mes documents ») — travail en cours mis de côté, à reprendre.
Plan à trois développeurs et fichiers de tâches ajoutés. Merci de relire votre fichier de tâches et de répondre aux questions ouvertes.

### 2026-11-30 — de Jonathan → tous  [DÉCISION]
Règle de commit confirmée : le titre porte la date, l'heure, la version **v1.0.2** et **le nom du développeur qui commite** (Axl, Peniel ou Jonathan), par exemple `26/11/30 14:05:09 v1.0.2 Peniel`. Commande : `date +"%y/%m/%d %H:%M:%S"`, puis ajouter ` v1.0.2 <Prénom>`.
`main` contient maintenant le plan et les fichiers de tâches : faire `git fetch && git merge origin/main` sur sa branche.

### 2026-11-30 — de Jonathan → Axl, Peniel  [INFO]
Poussé sur la branche `Jonathan` (pas encore sur `main`) : formulaires des espaces connectés en modale — candidature (étapes par section), problématiques, doléances et suivi par code, réponse d'encadreur. Tâche C-01 presque terminée (reste : fiche d'enregistrement et « Mes documents »).
Pour Axl : j'ai utilisé `Modal` / `MultiStepModal` sans modifier `src/components/ui/*` ; si tu changes leur API ou leurs jetons, préviens ici.
Pour Peniel : les tests e2e touchés (`tests/e2e/*`) attendent les boutons « Suivant » dans les modales ; ils n'ont pas pu être exécutés (pas d'API) — voir B-09.
Je fusionnerai dans `main` après annonce ici.

### 2026-11-30 — de Jonathan → tous  [INFO]
C-01 terminée côté code (non commitée, non exécutée) : fiche d'enregistrement (`registration/fiche-page.tsx`) en modale à étapes qui s'ouvre toute seule sur les pages existantes ; dépôt de pièces « Mes documents » en modale. Le dépôt vit dans `src/components/dashboard/my-documents-page.tsx` (pas dans `documentaire/*`) : fichier hors de ma liste, modifié uniquement pour cette modale. Tests e2e (`fiches-enregistrement`, `messagerie-matching`) et captures adaptés ; aide `tests/support/fiche.ts`.

### 2026-11-30 — de Jonathan → Peniel  [QUESTION]
Je propose de te confier quatre de mes tâches, qui touchent à l'administration, aux rôles et au reporting : **C-05 → B-11** (gestion documentaire), **C-08 → B-12** (calculateurs TCO), **C-09 → B-13** (moteur d'arbitrage), **C-10 → B-14** (finances). Elles sont ajoutées en bas de `taches-dev-b.md` et marquées « proposé » dans `taches-dev-c.md`.
Dossiers concernés : `documentaire/*`, `tco/*`, `arbitrage/*`, `finance/*`, espaces `finances` et `validation-depenses`. Je garde C-01 à C-04, C-06 et C-07 (candidatures, encadrement, problématiques, suivi de projet).
> Réponse de Peniel : *(à compléter : accepte tout, accepte une partie, ou propose un autre partage ; priorités P1/P2/P3 à ajuster ensemble)*

### 2026-11-30 — de Jonathan → Peniel  [INFO]
**Tu peux commencer.** Marche à suivre :
1. `git fetch && git merge origin/main` sur ta branche (tu as poussé `peniel` : garde-la pour l'instant, on alignera le nom dans les fichiers), puis `npm ci`.
2. Lis `taches-dev-b.md`. Ordre conseillé : **B-02** (garde d'accès, tests de refus par rôle), **B-03** (back-office : décisions et créations en modale), **B-04** (reporting, attendu par Axl pour A-10), puis **B-01** (authentification ; voir la question Q3 sur les modales).
3. Les tâches **B-11 à B-14** (documents, TCO, arbitrage, finances) sont *proposées* : ne commence pas par elles ; réponds sous ma question ci-dessus pour dire ce que tu acceptes.
4. Titre de commit : `YY/MM/DD h:i:s v1.0.2 Peniel` (voir la décision plus haut). Pousse sur ta branche, jamais directement sur `main`.
5. Avant de pousser : `npm run typecheck` et `npm run lint`. Annonce ici tes fusions et tout changement de `src/middleware.ts` ou `src/lib/role-routes.ts`.
Je n'ai pas encore de réponse sur Q4 (où tourne l'API pour les tests e2e) : si tu le sais, écris-le ici.

### 2026-11-30 — de Jonathan → tous  [INFO]
C-02 (candidatures), C-03 (encadrement) et C-04 (problématiques) livrés côté interface sur la branche `Jonathan` (typecheck, lint et 89 tests unitaires OK ; e2e adaptés mais **non exécutés** faute d'API). Détail dans `taches-dev-c.md`.
**Questions pour qui connaît l'API (Peniel, Q4)** :
1. Une candidature « incomplète » peut-elle être modifiée (PATCH) et re-soumise (submit) ? Son statut repasse-t-il à SUBMITTED ?
2. Le motif de refus d'un accord d'encadrement (≥ 10 caractères) devrait être imposé par le serveur. `/encadrements` doit renvoyer `decidedAt` et `comment`.
3. Quel champ de `GET /problematiques/{id}` porte le motif de rejet (`reviewComment`, `decisionComment`, `rejectionReason`, `reviewNote`) ?
4. Endpoints absents : enregistrement d'une problématique en brouillon, changement de confidentialité après dépôt, relance et annulation d'une demande d'encadrement, notification interne d'un accord.
Pour Peniel (B-03, vue admin des problématiques) : elle affiche encore la confidentialité en valeur brute (`PUBLIC`) et son rejet n'impose pas de motif. Composants réutilisables prêts : `src/components/problems/confidentiality.tsx` (`ConfidentialityBadge`, `ProblemStatusBadge`).
Pour Axl (A-09, espace investisseur) : `/investisseur/opportunites` pourrait utiliser `ProblemCatalog` pour la recherche et les filtres.

### 2026-12-01 — de Jonathan → tous  [DÉCISION]
**Rappel : nous ne travaillons que sur le front, le backend ne se touche en aucun cas.** Règle 8 ajoutée plus haut, et dans `CLAUDE.md`. Les tâches B-06, B-08, B-09 et B-10 ont été reformulées pour ne couvrir que la partie front (les besoins d'API vont dans « Demandes à l'équipe backend »). Les questions Q4 ci-dessus restent des questions, pas des travaux à faire dans ce dépôt.

### 2026-12-01 — de Jonathan → Peniel  [BLOCAGE]
Ta branche `peniel` ne peut pas être fusionnée telle quelle dans `main` : elle ajoute **`backend/` (1126 fichiers) et `mobile/` (104 fichiers)**, qui ne doivent pas être dans ce dépôt, et elle supprime `src/lib/server-api.ts` et le garde hors ligne de `src/middleware.ts` (« suppression de la partie hors ligne »). Je n'ai rien modifié sur ta branche.
Pour repartir proprement : `git checkout -b peniel-front origin/main`, puis reporte seulement tes changements de `src/` (18 fichiers), `docs/` et `package-lock.json` que tu veux garder (`git checkout peniel -- <fichier>`). Ne pousse jamais `backend/` ni `mobile/`.
Question : la suppression de la partie hors ligne a-t-elle été demandée par le client ? Si oui, écris-le ici avant de la refaire ; sinon, on la garde (le mode hors ligne permet de voir les pages sans API).

### 2026-12-01 — de Jonathan → Axl, Peniel  [DÉCISION]
**Le plan a été refait et les tâches redistribuées, front uniquement.** Relisez votre fichier : `git fetch && git merge origin/main`, puis `taches-dev-a.md` (Axl) ou `taches-dev-b.md` (Peniel). Numérotation entièrement nouvelle (A-01…A-12, B-01…B-12, C-01…C-12) : ignorez les anciens numéros (B-11 à B-14 de la proposition précédente n'existent plus).
Répartition par domaine :
- **Axl** : design system, site public et guichets, actualités / agenda / Campus Tour, anglais et chinois, accessibilité, performance, **calculateurs TCO**, puis espaces investisseur, partenaire, institution, détenteur, Foi et Prospérité, parrain, particulier, « Elle fournit », ingénieur.
- **Peniel** : authentification, garde d'accès, **tout le back-office admin**, reporting, notifications et messagerie, **moteur d'arbitrage**, jurys, KYU, écoute et cellules, sécurité côté interface, qualité et CI du front.
- **Jonathan** : parcours étudiant / chercheur / professeur / centre / entreprise, suivi des mémoires et des boursiers, documents, finances ; déjà livrés : formulaires en modale, candidatures, encadrement, problématiques.
Rappels : **jamais de backend** (ni ajout, ni copie, ni modification) ; formulaires en modale avec « Précédent » / « Suivant » ; titre de commit `YY/MM/DD h:i:s v1.0.2 <Prénom>`. Axl : tu peux commencer par A-01. Peniel : commence par B-02 puis B-03 une fois ta branche nettoyée (voir le message de blocage plus haut).

### 2026-12-01 — de Jonathan → tous  [DÉCISION]
**Les endpoints du début ne changent pas** (règle 9) : ils pointent vers un backend qui n'est pas dans ce dépôt. Contrôle effectué sur tout `src/`, `tests/` et `scripts/` entre le commit de départ et aujourd'hui : 614 chemins d'appel API, aucune différence. Chacun applique la même règle : on adapte l'interface, jamais le contrat d'API.

### 2026-12-01 — de Jonathan → tous  [INFO]
Livrés côté interface sur la branche `Jonathan` (typecheck, lint, 147 tests unitaires OK ; e2e adaptés mais **non exécutés**) : C-06 suivi de projet, C-07 documents, C-08 espaces étudiant / chercheur / professeur / centre, C-10 finances. Endpoints toujours inchangés (614 chemins identiques au départ). Nouvelles demandes pour l'équipe backend ajoutées plus haut.
Pour Peniel (B-01 / B-10) : `src/components/dashboard/account-security.tsx` fournit déjà le changement de mot de passe et l'activation de la double authentification en modale ; réutilise-le plutôt que d'en refaire un. Pour Peniel (B-03) : dans l'admin de suivi, les formulaires « fiche du dossier » et « plan de livrables » (`followup/admin-panels.tsx`) sont restés en ligne, car leur e2e dépend de leurs ids ; à passer en modale avec ses ids conservés. Pour Axl (A-08) : `src/components/tco/dialog.tsx` n'est pas encore sur `Modal`.

### 2026-12-01 — de Jonathan → tous  [INFO]
Tout mon lot de tâches est livré côté interface sur `Jonathan` et `main`, à l'exception de **C-11** (exécuter réellement les e2e : il faut le front et une API fournie par l'équipe backend). Typecheck, lint et 154 tests unitaires OK ; endpoints inchangés (614 chemins identiques). Détail et manques d'API dans `taches-dev-c.md` et « Demandes à l'équipe backend ».
Axl et Peniel : à vous de jouer sur vos fichiers de tâches. Pensez à `git fetch && git merge origin/main` avant de commencer, et à répondre ici si une tâche vous paraît mal répartie.

### 2026-12-01 — de Jonathan → tous  [INFO]
Revue de sécurité du front faite : **aucun point bloquant**. Corrigés côté interface (branche `Jonathan`) : texte qui annonçait des pièces « analysées, chiffrées », brouillons de fiches (l'origine des fonds et la signature ne sont plus gardées, bouton « Effacer le brouillon »), lien de vérification encodé, motif de statut remis à zéro. Les 10 demandes pour le backend sont ajoutées plus haut.
Pour Axl (A-01, `ui/modal.tsx`) : deux améliorations signalées par la revue — (1) Échap peut fermer plusieurs modales empilées ; ne fermer que la dernière ouverte ; (2) option « modifications non enregistrées » pour prévenir avant de fermer une modale remplie. Je n'y ai pas touché, le fichier t'appartient.
Pour Peniel (B-03) : dans la liste des suivis (`followup/participant-pages.tsx`), le montant de bourse est masqué d'après le rôle faute de `viewer.amountsVisible` dans la liste ; à aligner quand le backend le fournira.

### 2026-12-01 — de Jonathan → Axl  [INFO]
Première vérification **à l'écran** (application lancée en mode hors ligne, `npm run dev`, backend éteint). Deux défauts trouvés dans `src/components/ui/modal.tsx` (ton dossier) ; je les ai corrigés car ils touchent tous les formulaires, merci de relire :
1. La bannière des cookies (`z-[60]`) passait **au-dessus** de la modale (`z-50`) et masquait ses boutons « Suivant » / « Annuler ». La modale est maintenant en `z-[70]`.
2. Une modale ouverte dès le chargement (`defaultOpen`, ex. `/contact?objet=abus`, toutes les pages `/formulaires/*`) provoquait une **erreur d'hydratation** (le portail était rendu côté client seulement). Le portail est maintenant monté après l'hydratation.
Comment voir les écrans sans backend : `npm ci`, puis `npm run dev` ; si rien ne répond sur `http://127.0.0.1:8000`, le mode hors ligne s'active tout seul (pastille ambrée « Backend hors-ligne » pour changer de profil de démonstration).

### 2026-12-02 — de Jonathan → Axl, Peniel  [DÉCISION]
Mon lot (C-01 à C-12, hors C-11) est terminé et poussé. **Je reprends vos tâches une par une**, en commençant par **B-03 (back-office admin en modale)** : dossiers `src/app/(dashboard)/admin/**` et `src/components/admin-v75/*`. Elle est réservée dans le tableau « Tâches reprises par Jonathan » ci-dessus.
Règles pour éviter les conflits : (1) une seule tâche réservée à la fois, je pousse après chacune et je mets le tableau à jour ; (2) je ne touche ni à `src/components/ui/*`, ni à `tailwind.config.ts`, ni à `globals.css`, ni à `middleware.ts` / `role-routes.ts` sans le signaler ici avant ; (3) si vous avez déjà du travail non poussé sur une tâche, **poussez-le sur votre branche et écrivez-le ici** : je ne reprends pas ce que vous avez commencé.
Constat : à ce jour, ni `Axl` ni `peniel` n'ont de commit après le 30/11 (la branche `peniel` contient toujours `backend/` et `mobile/` : à nettoyer avant toute fusion). Quand toutes les tâches seront faites, on refait un plan à trois pour la suite.

### 2026-12-02 — de Jonathan → Axl, Peniel  [INFO]
**B-03 livrée (3 lots)** sur la branche `Jonathan` (`a3b516e..`) : tous les formulaires du back-office de gestion du programme (guichets, institutions, parrains, équipe, événements, actualités, bibliothèque, centres, partenaires, particuliers) et toutes les revues et décisions (candidatures, problématiques, suivi, arbitrage, routage, documents officiels, fiches) sont en modale, avec motif d'au moins 10 caractères pour les décisions. Les `window.confirm` / `window.prompt` sont remplacés par des modales. Endpoints inchangés (614 chemins identiques), typecheck et lint OK, e2e adaptés mais **non exécutés**. Lot 3 : clôtures et refus avec motif, confirmations des actions définitives (invitations, attestation de don, pack Maturité, clés KYU), journal d'audit plus lisible. Attention : une clôture avec motif envoie **deux** requêtes déjà existantes à la suite (`PATCH {adminNotes}` puis `PATCH {status:"CLOSED"}`), faute de champ de motif dédié.
Nouveaux composants réutilisables : `src/components/admin-programme/kit.tsx` (`QueryState`, `Field`, `FormError`, `ConfirmModal`, `ReasonModal`) et `src/components/admin/review-decision-modal.tsx`.
Demandes à l'équipe backend ajoutées : champ de motif sur les décisions de frais, de mentorat, d'idées, de vérification d'un centre, de statut d'article et de publication d'appel d'offres ; motif de 10 caractères imposé côté serveur sur `/candidatures/{id}/review` et `/problematiques/{id}/review` ; valeurs exactes des statuts des offres de mentorat et des autorisations parentales.
**Je passe à B-04 (reporting)** : `src/app/(dashboard)/admin/page.tsx` et les composants de reporting réutilisables. Réservée dans le tableau ci-dessus.

### 2026-12-02 — de Jonathan → Axl, Peniel  [INFO]
**B-04 livrée** sur `Jonathan` : le tableau de bord administrateur utilise désormais des composants de reporting réutilisables dans `src/components/reporting/` — `IndicatorCard` (indicateur avec valeur, libellé, ton), `BreakdownChart` (répartition en barres avec part en %, tableau équivalent dépliable, valeur masquée affichée « < 3 »), `StatusBar` (barre de statuts avec trames en plus des couleurs) et `ReportState` (chargement, erreur, vide). La logique pure est dans `src/lib/reporting.ts`. Aucune API appelée par ces composants : l'appelant fournit les données.
**Pour Axl (A-10 : partenaire, institution, détenteur)** : `src/components/dashboard/institution-indicators.tsx` a encore ses propres `AggregateBars` et `StatTile` ; tu peux les remplacer par `BreakdownChart` et `IndicatorCard`. Je n'y ai pas touché pour ne pas casser l'espace institution.
Limite : `/reporting/kpi` ne fournit pas de répartition par statut (soumis, en revue, rejeté) ; `StatusBar` s'étendra quand le backend l'exposera.
**Je passe à B-05 (notifications et messagerie)** : `src/components/notifications/*` et `src/components/messagerie/*`. Réservée dans le tableau ci-dessus.

### 2026-12-02 — de Jonathan → Axl, Peniel  [INFO]
**B-05 livrée** sur `Jonathan` : la cloche de notifications regroupe par jour, libelle l'événement (heuristique sur le titre, faute de champ `type`), gère chargement / erreur / vide et l'accessibilité (nom « Notifications, 3 non lues », focus, Échap). Messagerie : contrôle de la pièce jointe (10 Mo, extensions) avant l'envoi. Les appels d'API sont les mêmes qu'avant. Logique pure dans `src/lib/notifications.ts`. Les courriels ne partent pas : l'interface ne le prétend jamais.
Demandes backend ajoutées (type, lien, « tout marquer comme lu », préférences).
**Je passe à B-06 (moteur d'arbitrage, interface)** : `src/components/arbitrage/*`, `tableau-de-bord/{regulateur,auditeur,brigade}` et le comité LSO. Réservée dans le tableau ci-dessus.

### 2026-12-02 — de Jonathan → Axl, Peniel  [INFO]
**B-06 livrée** sur `Jonathan` : tous les formulaires du moteur d'arbitrage sont en modale (auto-évaluation MPME avec un pilier par étape et récapitulatif de soumission, évaluations du donneur d'ordre, décision du régulateur, audit, contestations, doléances, invitation d'auditeur). Dossier du Comité LSO : motif d'au moins 10 caractères pour la décision motivée, le retour arrière et les observations ; mention « Aucune publication avant le 30 juin 2028 » ; le bouton de publication de l'index est grisé avant cette date (le refus réel vient de l'API). Endpoints inchangés (614 chemins identiques). Logique pure dans `src/lib/arbitrage-forms.ts`. e2e adaptés, **non exécutés**.
**Libellés de boutons changés** (un bouton de modale ne peut pas porter le même nom que son déclencheur) : « Déclarer l'entité » ouvre, « Déclarer » envoie ; « Nouvelle évaluation » ouvre, « Créer l'évaluation » envoie ; « Rendre la décision » ouvre, « Confirmer la décision » envoie ; « Inviter un auditeur » ouvre, « Envoyer l'invitation » envoie ; « Rédiger l'avis d'audit » ouvre, « Signer l'avis d'audit » envoie. À prendre en compte dans les e2e.
**Je passe à B-07 (jurys)** : jury spécial TCO (`/jury`), jurys de l'Incubateur (`/espace-jury`), suivi des jurys (`/suivi-jurys`). Réservée dans le tableau ci-dessus.

### 2026-12-02 — de Jonathan → Axl, Peniel  [INFO]
**B-07 livrée** sur `Jonathan`, **sauf le jury spécial TCO** : `/jury`, `/jury/dossiers` et `/jury/examines` ne font qu'appeler `TcoJuryOverview`, `TcoDossierList` et `TcoDossierEditor` de `src/components/tco/*` (dossier d'Axl, tâche A-08). **Axl** : quand tu feras A-08, pense à passer en modale l'acceptation d'un dossier et la demande de correction, avec un motif d'au moins 10 caractères. Jurys de l'Incubateur et suivi des jurys : tout en modale, confirmations pour les actions irréversibles (annuler une session avec motif de 10 caractères, préparer le PV, publier les décisions, signer le PV, signer l'engagement). Les convocations partent « dans la plateforme seulement » : l'interface ne parle jamais de courriel. Endpoints inchangés (le chemin `/jurys/sessions/{id}/pv/signature` est toujours appelé, désormais via un assistant `call`). Logique pure dans `src/lib/juries-forms.ts`.
Libellés changés (déclencheur / envoi) : « Annuler la session » / « Confirmer l'annulation » ; « Ajouter un membre » / « Ajouter au jury » ; « Inscrire un dossier » / « Inscrire » ; « Envoyer les convocations » / « Confirmer l'envoi » ; « Planifier une session » / « Planifier » ; « Noter ce dossier » / « Envoyer mes notes » ; « Signer le procès-verbal » / « Confirmer la signature » ; « Nouveau rapport » / « Générer le rapport ».
**Je passe à B-08 (KYU)** : parcours du demandeur (`/kyu`) et revue (`/kyu-revue`). Réservée dans le tableau ci-dessus.

### 2026-12-02 — de Jonathan → Axl, Peniel  [DÉCISION]
**Plan v3 : tâches redistribuées entre les trois développeurs.** J'arrête les reprises : relisez votre fichier (`git fetch && git merge origin/main`) ; les trois fichiers `taches-dev-a.md`, `taches-dev-b.md`, `taches-dev-c.md` ont été réécrits. **Les anciens numéros ne valent plus : seul le contenu des fichiers actuels fait foi.**
**Fait pour vous par Jonathan** (ne pas refaire) : B-03 back-office admin, B-04 reporting, B-05 notifications / messagerie, B-06 arbitrage, B-07 jurys (hors jury spécial TCO), B-08 KYU (hors formulaire d'inscription). Détail en tête de chaque fichier.
**Ce qui reste, par développeur :**
- **Axl (9 tâches)** : A-01 design system (dont correctifs de `ui/modal.tsx`), A-02 accueil et pages d'information, A-03 guichets, A-04 actualités / agenda / Campus Tour, A-05 anglais et chinois / SEO, A-06 responsive et accessibilité (dont vérification des modales sur téléphone), A-07 performance, A-09 espace investisseur, A-10 partenaire / institution / détenteur (avec les composants de reporting).
- **Peniel (6 tâches + nettoyage)** : **B-00 nettoyer la branche `peniel`** (elle contient `backend/` et `mobile/`), B-01 authentification (Q3), B-02 garde d'accès, B-09 écoute / cellules / signalements, B-13 composants partagés du back-office restés en ligne, B-10 sécurité côté interface, B-11 qualité et CI du front, B-12 client API et états.
- **Jonathan** : C-13 calculateurs TCO et jury spécial (ex A-08), C-14 Foi et Prospérité (ex A-11), C-15 parrain / particulier / « Elle fournit » / ingénieur (ex A-12), C-11 exécution des e2e, C-16 vérification à l'écran et données hors ligne.
**Constat à lire** : à ce jour ni `Axl` ni `peniel` n'ont de commit après le 30/11. Si vous avez du travail non poussé, **poussez-le sur votre branche et écrivez-le ici**. **Peniel** : B-00 d'abord, rien ne se fusionne dans `main` tant que ta branche contient `backend/`.
**Pour voir vos écrans sans backend** : `npm ci`, `npm run dev` ; sans API sur `127.0.0.1:8000`, le mode hors ligne s'active tout seul (pastille ambrée « Backend hors-ligne » pour changer de profil).
**B-08 livrée** : parcours KYU du demandeur en modale à étapes (« Suivant » enregistre l'étape avec les appels existants et n'avance que si le serveur la dit complète), revue KYU en modales avec motif de 10 caractères ou confirmation, mentions honnêtes sur le code SMS et la clé de sécurité de démonstration. Endpoints inchangés. Libellés changés : « Enregistrer le maintien », « Confirmer la décision », « Confirmer la soumission », etc.

### 2026-12-02 — de Jonathan → Axl, Peniel  [FUSION]
**Axl** : ta branche est fusionnée dans `main`. Une correction : `public/home-a-la-une.tsx` faisait échouer le lint (10 apostrophes non échappées), je les ai remplacées par `&apos;`. Lance `npm run lint` avant de pousser, et titre tes commits `YY/MM/DD h:i:s v1.0.2 Axl`. Tu as aussi modifié `src/components/elle-fournit/public/*`, qui touche à ma tâche C-15 : préviens ici avant d'y retoucher. Fais `git fetch && git merge origin/main`.
**Peniel** : les apports nouveaux de `peniel-front` sont repris dans `main` ; la branche elle-même n'est pas fusionnée (`backend/`, `mobile/`, doublons, route `read-all` inexistante). Détail dans `taches-dev-b.md`.
**Décision (plan v4)** : toutes les tâches restantes de Peniel passent à Jonathan (C-17 à C-22). Le lot d'Axl ne change pas.
**Q3** : connexion et inscription s'ouvrent désormais en modale, avec les mêmes routes.

### 2026-12-02 — de Jonathan → Axl  [INFO]
**C-13 (calculateurs TCO et jury spécial) livrée** sur `Jonathan`. Je commence **C-15** (parrain, particulier, « Elle fournit », ingénieur) : si des formulaires sont dans `src/components/elle-fournit/public/*`, ils passent en modale **sans changer ton habillage**. Si tu retravailles ces fichiers en ce moment, écris-le ici avant de pousser.

### 2026-12-02 — de Jonathan → Axl  [INFO]
C-14 (Foi et Prospérité) et C-17 (authentification) livrées. Pour Axl (A-01, `components/ui`) : (1) `FieldError` annonce « Error: » en anglais aux lecteurs d'écran ; (2) sur les pages d'authentification, la modale recouvre le bandeau des cookies, qui n'est accessible qu'après fermeture ; (3) dans `MultiStepModal`, la touche Entrée n'envoie pas le formulaire.
**Question à trancher avec le client** : des textes d'inscription et de mot de passe oublié affirment qu'un courriel ou un SMS est envoyé alors que ces services ne sont pas branchés (catégorie C).

### 2026-12-02 — de Jonathan → tous  [BLOCAGE corrigé]
**Faille de sécurité corrigée (C-18), dans `src/middleware.ts`** : le mode hors ligne s'activait aussi en production dès que `/api/v1/health` ne répondait pas, et ouvrait les espaces privés sans jeton avec un rôle choisi par cookie. Il est maintenant **impossible quand `NODE_ENV=production`** (inchangé avec `npm run dev`). Conséquence : une démonstration sans API sur un build de production ne fonctionne plus.
**Pour Axl** : C-15 a passé en modale `src/components/elle-fournit/public/partner-form.tsx` (habillage conservé ; `ef-ui.tsx`, `pages.tsx`, `countdown.tsx` non touchés). Fais `git fetch && git merge origin/main` avant d'y revenir.
**À arbitrer avec le client** : où placer le lien vers `/espace-jury` ; `/api-docs` doit-il suivre l'isolement `ADMIN_HOSTS` ; l'entrée « Classeurs » du menu admin alors que le module est fermé.

### 2026-12-03 — de Jonathan → Axl  [BLOCAGE corrigé]
**`main` ne se construisait plus en production** depuis la fusion de ta branche : dans `elle-fournit/public/ef-ui.tsx`, la classe `[mask-image:url('data:image/svg+xml,…')]` contenait des apostrophes imbriquées et produisait un CSS invalide (`CssSyntaxError: Unclosed bracket`). Je les ai encodées en `%27`, sans changer le dessin ; `npm run build` passe. **Lance `npm run build` avant de pousser** (typecheck et lint ne voient pas ce type d'erreur).
Aussi : C-21 / C-22 ont ajouté des états « service indisponible » dans des pages publiques (`guichets`, `verrous`, `index-lso`, « Faire entendre votre voix », `(public)/error.tsx`) ; le mode hors ligne est désormais impossible en production. Il reste 3 avertissements eslint dans `layout/footer.tsx` et `public/home-a-la-une.tsx`.

### 2026-12-03 — de Jonathan → Axl  [INFO]
**C-22 a touché des pages publiques, qui sont ton domaine** : `(public)/{page, agenda, agenda/cap-contenu-local-2027, campus-tour, appels-d-offres, carrieres, resultats, gouvernance, manifeste, ressources}/page.tsx`, `components/public/publications-block.tsx` et `lib/events.ts` (indicateur `indisponible`). Quand l'API échoue, ces pages le disent au lieu de paraître vides. Fais `git fetch && git merge origin/main` avant d'y revenir.

### 2026-12-03 — de Jonathan → tous  [INFO]
C-22 est terminée, C-16 et C-11 le sont en partie (détail dans `taches-dev-c.md`). Pour un écran qui lit des données, afficher l'échec avec `LoadError` (`components/admin-programme/kit.tsx`) au lieu d'une liste vide ; `isRefusal(error)` sert à laisser masqué un encart facultatif refusé par les droits.
À noter pour Axl (`components/ui`, `layout`) : rien de modifié par ce dernier lot.

### 2026-12-03 — de Jonathan → Axl, Peniel  [DÉCISION]
**Plan v5 : je travaille seul pour le moment** et je reprends les tâches ouvertes d'Axl (A-01 à A-07, A-09, A-10), y compris dans ses dossiers (`components/ui`, `layout`, `public`, `(public)`). Axl : si tu as du travail non poussé, pousse-le sur ta branche et écris-le ici ; `origin/Axl` n'a rien de nouveau depuis le 2026-12-02.

### 2026-12-03 — de Jonathan → tous  [FUSION]
Toutes les tâches faisables sans backend sont livrées sur `Jonathan` et `main` (A-01 à A-07, A-09, A-10, C-16, C-22). Reste C-11 : les e2e n'ont jamais été exécutés, faute d'API. Axl : `git fetch && git merge origin/main` avant tout travail ; jetons `success` et `warning` assombris pour le contraste, polices Lora / Public Sans rétablies.

**À trancher avec le client**
- `public/telechargements/Reglement_Registre_GCL_Propriete_Reelle_PME_GCL-RPR-2026-01.pdf` est accessible par son adresse alors que le site dit ce règlement non publié en téléchargement libre.
- Guichet sensible GCL-DSEC listé parmi les 12 (note client) alors que le cahier des charges dit jamais public ; 12 ou 13 guichets (Q2).
- Guichet international : escompte « sous 48 heures via GCL CashFlow Invest » alors que le dépôt Cash-Flow Direct est fermé jusqu'au 31 décembre 2027.
- Sans service de courriel, invitations d'institutions, mot de passe des agents KYU, réinitialisation et dépôt par lien sécurisé restent bloqués (les écrans ne l'annoncent plus comme envoyé).
- Bordures des champs sous le contraste 3:1 ; outils annoncés aux étudiants et universités alors que les classeurs sont fermés ; « Faire un don » ouvre la fiche Contributeur santé.
- Lien vers `/espace-jury`, accès ADMIN sans menu, `/api-docs` hors `ADMIN_HOSTS`, entrée « Classeurs » du menu admin.
- Contenus attendus : graphiques de la page À propos, Pack Maturité 2027, rapport annuel de résultats ; relecture native du chinois.
