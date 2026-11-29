# 25. Architecture de déploiement

État au 23 novembre 2026. La plateforme tourne sur **un serveur unique** qui porte toute la pile : entrée web, front,
API, tâches de fond, base de données, file de messages, stockage des pièces et secrets. Ce chapitre décrit ce
serveur, la façon d'y mettre une version en ligne, la reprise des données du serveur de test et les gestes
d'exploitation courants. L'architecture cible à plusieurs nœuds (OVHcloud) reste celle du §5.3.

Deux serveurs existent à cette date :

| Serveur | Rôle | Machine | Adresse du site |
|---|---|---|---|
| `192.162.71.153` | **Serveur de production** | conteneur LXC, Ubuntu 24.04, 8 vCPU, 16 Go, 246 Go | `https://www.generationcontenulocal.cd` (l'adresse sans `www` est redirigée) |
| `143.244.171.146` | Ancien serveur de test, gardé en secours | DigitalOcean, 1 vCPU, 1 Go, 24 Go | `https://143-244-171-146.sslip.io` |

Depuis le 18 novembre 2026, le domaine `generationcontenulocal.cd` est géré chez **Cloudflare** (serveurs de noms
`nadia` et `arturo.ns.cloudflare.com`) et passe par son mandataire : les visiteurs se connectent à Cloudflare, qui
joint le serveur en HTTPS (mode « Full »). L'adresse provisoire `192-162-71-153.sslip.io` n'est plus servie.

**Adresse de référence du site : `https://www.generationcontenulocal.cd`.** L'adresse sans `www`
(`https://generationcontenulocal.cd/…`) est redirigée en 301 vers elle, **chaîne de requête comprise** : les QR codes
déjà imprimés sans `www` (affiche Elle Fournit `…/elle-fournit?canal=AFF`, documents `…/ressources/<code>`) restent
valables et gardent leur paramètre.

## 25.1 Vue d'ensemble

![Figure : Architecture de déploiement : Internet, pare-feu et Nginx, application (Next.js, Django, Celery) et données (PostgreSQL, Redis, SeaweedFS, secrets) sur le serveur 192.162.71.153](images/deploiement-vue-ensemble.svg)

Tout le trafic public entre par **Nginx** sur le port 443. Nginx termine le TLS, applique les limites de débit par
adresse IP (audit F4), remplace `X-Forwarded-For` par l'adresse du client et répartit les requêtes : `/api/` vers
l'API Django, tout le reste vers le front Next.js. Les services de données n'écoutent que sur `127.0.0.1` : aucun
n'est joignable depuis Internet.

| Service (systemd) | Rôle | Écoute | Utilisateur | Plafond mémoire |
|---|---|---|---|---|
| `nginx` | Entrée HTTPS, TLS, limites par IP, en-têtes de sécurité | `:80`, `:443` | `www-data` | aucun |
| `gcl-web` | Front Next.js (`output: "standalone"`), rendu serveur | `127.0.0.1:3000` | `gcl` | 1,5 Go (tas Node 1 Go) |
| `gcl-api` | API Django sous Gunicorn, 6 workers × 2 threads | `127.0.0.1:8000` | `gcl` | 3 Go |
| `gcl-worker` | Tâches Celery : courriels, SMS, alertes, PDF, analyses | aucune | `gcl` | 1 Go |
| `gcl-beat` | Planificateur Celery : délais KYU, verrous, purges (**une seule instance**) | aucune | `gcl` | 150 Mo |
| `postgresql` | PostgreSQL 16, base `gcl_platform` (rôle `gcl`) | `127.0.0.1:5432` | `postgres` | aucun |
| `redis-server` | File des tâches Celery, cache, compteurs de limites | `127.0.0.1:6379` | `redis` | aucun |
| `gcl-storage` | SeaweedFS : stockage objet à API S3, pièces chiffrées AES-256-GCM | `127.0.0.1:9000` | `gcl` | aucun |

Le parcours d'une requête est le suivant :

1. Le navigateur résout `www.generationcontenulocal.cd` (serveurs de noms de Cloudflare) et ouvre une connexion HTTPS
   chez Cloudflare, qui en ouvre une seconde vers le serveur, sur le port 443.
2. Le pare-feu `ufw` laisse passer ; Nginx termine le TLS avec le certificat Let's Encrypt et rétablit l'adresse réelle
   du visiteur (§25.6).
3. Une page (`/…`) part vers `gcl-web`, qui la rend côté serveur en appelant lui-même l'API sur `127.0.0.1:8000`.
4. Un appel d'API (`/api/v1/…`) part directement vers `gcl-api`, qui lit et écrit dans PostgreSQL, Redis et le
   stockage objet, et confie les traitements longs à `gcl-worker` par Redis.

## 25.2 Mettre une version en ligne

![Figure : Mise en ligne d'une version (poste de travail, transfert, provision.sh, release.sh, bascule) et reprise des données du 18 novembre 2026](images/deploiement-mise-en-ligne.svg)

Le serveur de production n'accepte pas de connexion root : on s'y connecte avec le compte `jlucas` et sa clé SSH
ed25519, puis on passe par `sudo`. Le script `infra/vps-mono/deploy-sudo.sh` enchaîne tout depuis le poste de
travail :

```bash
ssh-add ~/.ssh/gcl_vps2_ed25519                 # la phrase de la clé est demandée une fois
GCL_SUDO_PASSWORD='…' infra/vps-mono/deploy-sudo.sh jlucas@192.162.71.153
```

Ce que fait le script, dans l'ordre :

1. **Archive de la version commitée** (`git archive HEAD`) : rien de non versionné, aucun `.env`, aucun `rsync`.
   Base, stockage et clés du serveur ne sont donc jamais touchés par un envoi.
2. **Envoi** de l'archive, de `provision.sh`, `release.sh` et du gabarit Nginx dans `/tmp` du serveur.
3. **`provision.sh`** (idempotent, relançable sans risque) : paquets système, PostgreSQL, Redis, Node.js 22,
   SeaweedFS, Nginx, certificat Let's Encrypt, pare-feu. Les secrets de `/etc/gcl/secrets.env` ne sont générés
   **qu'une seule fois** et jamais régénérés.
4. **`release.sh`** : extraction dans `/opt/gcl/releases/<date>`, dépendances Python, `migrate`, chargeurs de
   référentiels (arbitrage, KYU, sujets, bibliothèque, registre documentaire `charger_documents_gcl` depuis le
   23 novembre 2026, `load_appels_offres`), construction du front, écriture de
   `/etc/gcl/backend.env` et des unités systemd, puis **bascule** du lien `/opt/gcl/current` et redémarrage des
   services. Les trois dernières versions sont gardées ; revenir en arrière consiste à refaire pointer
   `/opt/gcl/current` vers la version précédente et à redémarrer les services `gcl-*`.

Les deux scripts tournent **détachés du terminal** (`nohup setsid`) : une coupure SSH n'interrompt pas la mise en
ligne. Le journal est `/root/gcl-deploiement-<version>.log`, et la mise en ligne est finie quand il se termine par
`DEPLOIEMENT TERMINE`.

L'option `--seed` charge les données de démonstration. **Elle ne doit plus être utilisée sur ce serveur**, qui porte
désormais les données reprises du serveur de test (§25.5).

### Mise en ligne du 23 novembre 2026

Version **`20261123-115454`** (commit `234faf2` : Guichet Brevets, Réserve des ingénieurs, module Documents, chapitre 27),
en ligne le 23 novembre 2026 sur `https://www.generationcontenulocal.cd`.

- Sauvegardes prises avant l'envoi, dans `/var/backups/gcl` : `gcl_platform-20261123-101448-avant-23nov.dump` (base) et
  `seaweedfs-20261123-101448-avant-23nov.tgz` (fichiers), selon la procédure du §25.7.
- Nouvelle étape de `release.sh` : « Registre documentaire » (`manage.py charger_documents_gcl`, idempotente ; un échec
  n'interrompt pas la mise en ligne). Les migrations ajoutent les tables `canal_visits`, `rit_*` et `gd_*` et les
  déclencheurs du module Documents (`gestion_documentaire/0002`).
- Une première tentative s'est arrêtée dans `provision.sh` : `unattended-upgrades` tenait le verrou `dpkg`. La
  mise en ligne a été relancée une fois les mises à jour automatiques terminées (§6.16).

### Dimensionnement

`release.sh` lit le nombre de processus et les plafonds mémoire dans des variables d'environnement. Sans elles, il
applique les valeurs prévues pour le serveur de démonstration d'1 Go. `deploy-sudo.sh` fixe par défaut les valeurs
du serveur de 16 Go :

| Variable | Serveur de 1 Go (défaut de `release.sh`) | Serveur de 16 Go (défaut de `deploy-sudo.sh`) |
|---|---|---|
| `GCL_API_WORKERS` / `GCL_API_MEM` | 2 / 450M | 6 / 3G |
| `GCL_WORKER_CONCURRENCY` / `GCL_WORKER_MEM` | 2 / 300M | 4 / 1G |
| `GCL_BEAT_MEM` | 150M | 150M |
| `GCL_WEB_HEAP` / `GCL_WEB_MEM` | 256 / 400M | 1024 / 1536M |

Sur l'ancien serveur, le tas de 256 Mo du front provoquait des arrêts pour manque de mémoire et des erreurs 502.
Le test de fumée du nouveau serveur (264 pages) n'en a relevé aucune.

## 25.3 Particularités d'un conteneur LXC

Le serveur de production est un **conteneur LXC** (`systemd-detect-virt` répond `lxc`), pas une machine virtuelle.
Trois corrections, faites le 18 novembre 2026, sont désormais dans les scripts :

| Symptôme | Cause | Correction |
|---|---|---|
| `swapon: Operation not permitted`, `provision.sh` s'arrête | Un conteneur n'a pas le droit d'activer une mémoire d'échange | `provision.sh` saute l'étape dans un conteneur ; la mémoire d'échange est gérée par l'hôte |
| `redis-server` échoue au démarrage (`status=217/USER`, « Failed to set up user namespacing ») | L'unité Redis d'Ubuntu demande `PrivateUsers=true`, refusé dans un conteneur non privilégié | Fichier `/etc/systemd/system/redis-server.service.d/90-gcl-conteneur.conf` avec `PrivateUsers=false` |
| Celery ne joint pas Redis : `ModuleNotFoundError: No module named 'packaging'` | `kombu` 5.7.0, installé faute d'épinglage, importe `packaging` sans le déclarer | `requirements.txt` épingle `kombu==5.6.2` et déclare `packaging==26.3` |

## 25.4 Disposition sur le serveur

![Figure : Disposition sur le serveur (répertoires /opt/gcl, /etc/gcl, /var/lib/gcl, /var/backups/gcl) et plafonds de mémoire des services](images/deploiement-disposition.svg)

| Répertoire | Contenu | Règle |
|---|---|---|
| `/opt/gcl/releases/<date>/` | Une version : code, front construit | Créé à chaque mise en ligne ; trois versions gardées |
| `/opt/gcl/current` | Lien vers la version en ligne | Basculé à la fin de `release.sh` |
| `/opt/gcl/venv/` | Environnement Python 3.12 | Mis à jour par `pip install -r requirements.txt` |
| `/etc/gcl/secrets.env` | Clés et mots de passe (voir ci-dessous) | Générés une seule fois ; `root:gcl`, 640 |
| `/etc/gcl/backend.env` | Configuration de l'API | Réécrit à chaque mise en ligne à partir de `secrets.env` |
| `/etc/gcl/keys/` | Paire JWT RS256 (`jwt_private.pem`, `jwt_public.pem`) | Jamais régénérée : la changer déconnecte tout le monde |
| `/etc/gcl/s3.json` | Comptes d'accès du stockage objet | Suit `STORAGE_ACCESS_KEY_ID` et `STORAGE_SECRET_ACCESS_KEY` |
| `/var/lib/gcl/seaweedfs/` | Pièces déposées, chiffrées | **Données** : jamais touchées par un envoi |
| `/var/lib/postgresql/` | Base PostgreSQL | **Données** |
| `/var/backups/gcl/` | Sauvegardes datées (base, fichiers, clés) | À copier régulièrement hors du serveur |

`/etc/gcl/secrets.env` contient `DJANGO_SECRET_KEY`, `FILE_ENCRYPTION_KEY`, `AUDIT_LOG_SIGNING_KEY`,
`ALTCHA_HMAC_KEY`, `USSD_MSISDN_HASH_KEY`, `USSD_CALLBACK_SECRET`, `DB_PASSWORD`, `STORAGE_ACCESS_KEY_ID`,
`STORAGE_SECRET_ACCESS_KEY` et `SEED_ADMIN_PASSWORD`, et, quand un compte d'envoi est disponible, `SMTP_HOST`,
`SMTP_PORT` (587 par défaut), `SMTP_USER`, `SMTP_PASSWORD` et `SMTP_FROM` : avec `SMTP_HOST`, `release.sh` écrit un envoi
SMTP en STARTTLS dans `backend.env` (commit `2b6b14e`) ; sans lui, les courriels sont seulement écrits dans le journal.
Ces valeurs ne sont jamais recopiées dans un document.

> [!ATTENTION]
> `FILE_ENCRYPTION_KEY`, `AUDIT_LOG_SIGNING_KEY` et la paire JWT suivent la base. Une sauvegarde de la base sans ces
> clés est inutilisable : les pièces deviennent illisibles et le journal d'audit ne se vérifie plus. Toute
> sauvegarde, et toute copie de la base vers un autre serveur, emporte donc aussi `/etc/gcl`.

## 25.5 Reprise des données du serveur de test (18 novembre 2026)

Le nouveau serveur a d'abord été installé avec les données de démonstration. Les données du serveur de test
(`143.244.171.146`) y ont ensuite été reprises, une seule fois, de la façon suivante :

1. **Copie cohérente sur l'ancien serveur** : arrêt de `gcl-api`, `gcl-worker` et `gcl-beat` pendant environ une
   minute, `pg_dump -Fc gcl_platform`, arrêt de `gcl-storage` et archive de `/var/lib/gcl/seaweedfs`, archive de
   `/etc/gcl` (`secrets.env`, `keys/`, `s3.json`), puis redémarrage. Le site de test est resté en ligne.
2. **Transfert vérifié** : dossiers réservés (droits 700) à chaque étape, empreintes SHA-256 identiques au départ et
   à l'arrivée pour les trois fichiers.
3. **Sauvegarde préalable de la cible** : base, fichiers et clés de démonstration du nouveau serveur archivés dans
   `/var/backups/gcl/*-demo-avant-reprise*`, et leur contenu vérifié (369 tables, 100 fichiers) avant tout
   écrasement.
4. **Restauration** : services `gcl-*` arrêtés ; base recréée vide puis `pg_restore --no-owner --role=gcl
   --exit-on-error` (arrêt à la première erreur) ; `/var/lib/gcl/seaweedfs` remplacé (l'ancien contenu est gardé à
   côté, suffixé `.demo-<date>`) ; clés de l'ancien serveur reprises, **sauf `DB_PASSWORD`**, propre au rôle
   PostgreSQL du nouveau serveur.
5. **Mise à niveau** : `release.sh` relancé **sans `--seed`**, qui applique les migrations postérieures à la version
   du serveur de test (Baromètre citoyen, Appels d'offres) et relance les chargeurs.

Résultat contrôlé : 367 tables et 109 comptes, comme sur le serveur de test ; 89 comptes de démonstration actifs
qui acceptent leur mot de passe ; test de fumée sur 264 pages et 16 espaces, sans aucun problème. Le mot de passe de
l'administrateur est donc celui du serveur de test.

> [!NOTE]
> Une première restauration avait été relancée par erreur sur une base déjà restaurée. La base a été vidée et
> restaurée une seule fois avec `--exit-on-error`, ce qui garantit l'absence de lignes en double. Pour toute reprise
> future, toujours restaurer dans une base **vide** et avec `--exit-on-error`.

## 25.6 Sécurité du réseau

| Port | Usage | Règle `ufw` |
|---|---|---|
| 22 | SSH : clé uniquement (`PasswordAuthentication no`), connexion root refusée (`PermitRootLogin no`) | `LIMIT` : connexions répétées freinées |
| 80 | Défi Let's Encrypt, redirection vers HTTPS | `ALLOW` |
| 443 | Site et API | `ALLOW` |
| 28731 | Règle présente à la livraison du serveur ; aucun service n'y écoute | `ALLOW` : à faire confirmer par l'hébergeur, puis fermer s'il n'est pas utile |

Tout le reste est refusé. `fail2ban` est installé mais **inactif** : l'activer (`sudo systemctl enable --now fail2ban`)
renforcerait la protection de SSH. PostgreSQL, Redis, le stockage objet, l'API et le front n'écoutent que sur `127.0.0.1`.
Le certificat Let's Encrypt est renouvelé automatiquement par le minuteur de `certbot`.

### Derrière Cloudflare

Trois réglages de `provision.sh`, activés par `GCL_BEHIND_CLOUDFLARE=1` et `GCL_EXTRA_DOMAINS`, rendent le site
correct derrière le mandataire :

| Réglage | Pourquoi |
|---|---|
| `/etc/nginx/conf.d/gcl-cloudflare.conf` : `set_real_ip_from` sur les plages publiées par Cloudflare, `real_ip_header CF-Connecting-IP` | Sans lui, toutes les requêtes semblent venir de Cloudflare : les limites de débit par adresse et le journal d'audit seraient faux. L'en-tête n'est cru que s'il vient d'une plage de Cloudflare, donc il n'est pas falsifiable |
| `Cache-Control: …, no-transform` ajouté à toutes les réponses | Cloudflare ne réécrit plus les pages. Son masquage des adresses électroniques injectait un script bloqué par la CSP et rendait la page différente du rendu React (erreur #418), d'où des rechargements, des refus 429 et des erreurs 500 |
| Noms de `GCL_EXTRA_DOMAINS` redirigés en 301 vers `GCL_DOMAIN` (`return 301 https://<domaine>$request_uri`), certificat commun à tous les noms | Une seule adresse officielle, `www.generationcontenulocal.cd` ; l'adresse sans `www` y mène avec son chemin et sa chaîne de requête ; `DJANGO_ALLOWED_HOSTS`, `APP_URL` et l'identifiant WebAuthn du KYU ne contiennent que le domaine principal |

Le certificat Let's Encrypt est obtenu à travers Cloudflare (défi HTTP-01 transmis au serveur sur le port 80). Une
mise en ligne pour ce domaine se lance avec :

```bash
GCL_DOMAIN=www.generationcontenulocal.cd GCL_EXTRA_DOMAINS=generationcontenulocal.cd GCL_BEHIND_CLOUDFLARE=1 \
GCL_SUDO_PASSWORD='…' infra/vps-mono/deploy-sudo.sh jlucas@192.162.71.153
```

Ne jamais inverser les deux variables : `GCL_DOMAIN` est l'adresse de référence (`www.`), `GCL_EXTRA_DOMAINS` le nom
redirigé. Contrôle après la bascule du 18 novembre 2026 : test de fumée sur 265 pages et 16 espaces, aucun problème.
Contrôle de la redirection : `curl -sI 'https://generationcontenulocal.cd/elle-fournit?canal=AFF'` doit répondre `301`
avec `location: https://www.generationcontenulocal.cd/elle-fournit?canal=AFF`.

## 25.7 Exploitation courante

Toutes les commandes se lancent sur le serveur, après `ssh jlucas@192.162.71.153`.

| Besoin | Commande |
|---|---|
| État des services | `sudo systemctl status gcl-api gcl-web gcl-worker gcl-beat gcl-storage --no-pager` |
| Journaux d'un service | `sudo journalctl -u gcl-api -n 200 --no-pager` (ou `gcl-web`, `gcl-worker`…) |
| Redémarrer l'application | `sudo systemctl restart gcl-api gcl-web gcl-worker gcl-beat` |
| Version en ligne | `readlink /opt/gcl/current` |
| Commande Django | `cd /opt/gcl/current/backend && sudo -u gcl /opt/gcl/venv/bin/python manage.py <commande>` |
| Mémoire par service | `systemctl status gcl-api` (ligne « Memory ») ; `free -h` |

Sauvegarde manuelle complète, à faire avant toute opération sur les données (et à vérifier, pas seulement à
lancer) :

```bash
T=$(date +%Y%m%d-%H%M%S); B=/var/backups/gcl
sudo -u postgres pg_dump -Fc gcl_platform | sudo tee $B/gcl_platform-$T.dump > /dev/null
sudo tar czf $B/seaweedfs-$T.tgz -C /var/lib/gcl seaweedfs
sudo tar czf $B/etc-gcl-$T.tgz -C /etc/gcl secrets.env keys s3.json
sudo pg_restore -l $B/gcl_platform-$T.dump | grep -c "TABLE DATA"   # nombre de tables sauvegardées
sudo tar tzf $B/seaweedfs-$T.tgz | wc -l                             # nombre de fichiers
```

## 25.8 Écarts avec une production complète

Le nouveau serveur reprend la configuration du serveur de test. Avant d'ouvrir la plateforme au public, ces
réglages de `release.sh` doivent changer :

| Réglage actuel | Effet | Cible |
|---|---|---|
| Aucun envoi de courriel effectif | Pas de vérification d'adresse, pas de « mot de passe oublié », pas d'accusés (Elle Fournit, Carrières, demandes partenaires), pas d'alerte des appels d'offres | Compte d'envoi qui accepte le serveur (`SMTP_HOST` et suivants, §25.4) ; voir §25.9 |
| `SMS_DEMO_ECHO=true` | Les codes SMS s'affichent à l'écran (mode démonstration) | Agrégateur SMS, puis `false` |
| `DEMO_FEATURES_ENABLED=true` | Exemples fictifs des calculateurs TCO | `false` |
| `ANTIVIRUS_BACKEND=disabled` | Pièces `NOT_SCANNED` | ClamAV (`clamd`) : il demande environ 1 Go, ce que le nouveau serveur permet |
| `USSD_SIMULATOR_ENABLED=true` | Simulateur USSD ouvert | Agrégateur USSD, puis `false` |
| `KYU_WEBAUTHN_CROSS_PLATFORM_ONLY=false` | Capteur d'empreinte du téléphone accepté | Clés physiques seules (spécification KYU) |
| Sauvegardes manuelles, sur le serveur | Une panne du disque emporte les données et leurs sauvegardes | Sauvegarde quotidienne automatique, copiée hors du serveur |

## 25.9 Bascule du domaine et messagerie

Faite le 18 novembre 2026 : le domaine pointe vers Cloudflare, qui joint `192.162.71.153` ; l'adresse de référence est
`https://www.generationcontenulocal.cd`.

**Messagerie, état au 20 novembre 2026.**

- **Courrier entrant : rétabli.** L'enregistrement de messagerie (MX) du domaine a été ajouté dans la zone DNS chez
  Cloudflare : les messages adressés à `@generationcontenulocal.cd` arrivent de nouveau chez LWS, qui héberge les boîtes.
- **Envoi depuis le serveur : bloqué.** La plateforme sait envoyer par SMTP (§25.4), mais la messagerie LWS refuse
  l'authentification SMTP lorsqu'elle vient de l'adresse du serveur `192.162.71.153`. Tant que ce blocage n'est pas
  levé par LWS, ou qu'un autre service d'envoi n'est pas branché, **aucun courriel automatique ne part** : les
  messages restent dans le journal ou en échec dans les tâches Celery. Les notifications dans l'application (la cloche)
  fonctionnent.

Restent à faire :

1. Obtenir de LWS l'autorisation d'envoyer depuis `192.162.71.153` (ou choisir un service d'envoi), renseigner
   `SMTP_HOST` et suivants dans `/etc/gcl/secrets.env`, relancer une mise en ligne, puis vérifier l'arrivée d'un
   courriel de test. Faire confirmer par la direction l'existence des boîtes `carriere@`, `appels.offres@` et
   `protection.donnees@` citées par les pages (chapitres 24 et 26).
2. Arrêter l'ancien site WordPress de l'hébergement LWS : il appelle encore `https://generationcontenulocal.cd/wp-cron.php`,
   qui aboutit désormais sur ce serveur (réponse 404, sans effet).
3. Les clés de sécurité KYU enregistrées sur l'adresse provisoire ou sur l'adresse sans `www` ne valent plus (une clé
   WebAuthn est liée au domaine, `KYU_WEBAUTHN_RP_ID` suit `GCL_DOMAIN`) : les réenregistrer sur
   `www.generationcontenulocal.cd`.
4. Garder l'ancien serveur de test quelques semaines comme secours, puis l'éteindre après une dernière sauvegarde.
