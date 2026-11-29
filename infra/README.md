# Infrastructure de la plateforme GCL — phase 1 (VPS OVHcloud)

Ce répertoire décrit **toute** l'infrastructure de la plateforme
www.generationcontenulocal.cd sous forme de code : configuration des serveurs
(Ansible), images de l'application (Docker), secrets chiffrés (ansible-vault),
procédures d'exploitation (playbooks). Il met en œuvre la **phase 1** du dossier
« Infrastructure d'hébergement de la plateforme GCL » v2.1 (27 septembre 2026) :
hébergement sur VPS OVHcloud à coût fixe, avec les mécanismes de continuité de
la note d'architecture. Les mêmes rôles et les mêmes images serviront aux
phases 2 (Public Cloud) et 3 (Kinshasa) : seul l'inventaire change.

> Aucune commande de ce dépôt n'a été exécutée contre un serveur réel. Voir
> [Ce qui n'a pas pu être vérifié](#ce-qui-na-pas-pu-être-vérifié-depuis-le-poste-de-développement).

---

## Sommaire

1. [Architecture](#1-architecture)
2. [Environnements](#2-environnements)
3. [Choix techniques et écarts avec le dossier](#3-choix-techniques-et-écarts-avec-le-dossier)
4. [Prérequis à fournir par le Commanditaire](#4-prérequis-à-fournir-par-le-commanditaire)
5. [Poste de commande](#5-poste-de-commande)
6. [Premier déploiement pas à pas](#6-premier-déploiement-pas-à-pas)
7. [Déploiements courants](#7-déploiements-courants)
8. [Runbooks](#8-runbooks) — bascule, restauration, rotation des clés, reconstruction
9. [Synchronisation de fichiers : règle absolue](#9-synchronisation-de-fichiers--règle-absolue)
10. [Supervision et alertes](#10-supervision-et-alertes)
11. [Correspondance avec les exigences de sécurité](#11-correspondance-avec-les-exigences-de-sécurité)
12. [Ce qui n'a pas pu être vérifié](#ce-qui-na-pas-pu-être-vérifié-depuis-le-poste-de-développement)
13. [Points ouverts](#13-points-ouverts)
14. [Contenu du répertoire](#14-contenu-du-répertoire)

---

## 1. Architecture

### 1.1 Production (dossier, tableau 9 — VPS Essentiel)

```
                                  Usagers (web, USSD via agrégateur)
                                                 │ HTTPS
                                ┌────────────────▼────────────────┐
                                │  Load Balancer OVHcloud (VPS)   │  sonde HTTP :80 /lb-health
                                └───────┬─────────────────┬───────┘  bascule automatique
                                        │ 443 / 80        │
     Datacentre 1 (GRA)                 │                 │                 Datacentre 2 (SBG)
 ┌──────────────────────────────────────▼──┐           ┌──▼──────────────────────────────────────┐
 │ gcl-prod-a  (VPS-3)                      │           │ gcl-prod-b  (VPS-3)                      │
 │  Nginx : TLS, WAF OWASP CRS, débit       │           │  Nginx : TLS, WAF OWASP CRS, débit       │
 │   ├─ /api/*  → Django + Gunicorn :8000   │           │   ├─ /api/*  → Django + Gunicorn :8000   │
 │   └─ /*      → Next.js SSR       :3000   │           │   └─ /*      → Next.js SSR       :3000   │
 │  Celery worker (+ beat, un seul noeud)   │           │  Celery worker                           │
 │  PgBouncer :6432 ──────────────┐         │           │  PgBouncer :6432 ─────────┐              │
 │  HAProxy :6379/:6380 → maître Redis      │           │  HAProxy :6379/:6380 → maître Redis      │
 │  clamd :3310                   │         │           │  clamd :3310              │              │
 │  PostgreSQL 17 PRIMAIRE ◄──────┴─────────┼─ WAL ────►│  PostgreSQL 17 REPLICA ◄──┘ (via A)      │
 │  Redis cache + courtier (maîtres)        │  WireGuard│  Redis cache + courtier (replicas)       │
 │  Sentinel                                │  wg-prod  │  Sentinel                                │
 └──────────────┬───────────────────────────┘           └──────────────┬──────────────────────────┘
                │            maillage WireGuard chiffré (10.40.0.0/24)  │
                └───────────────────────┬───────────────────────────────┘
                              Datacentre 3 (DE)
                 ┌──────────────────────▼───────────────────────┐
                 │ gcl-prod-witness (VPS-1)                      │◄── postes d'administration
                 │  3e Sentinel (quorum 2/3)                     │    (tunnel wg-admin, puis SSH)
                 │  Bastion WireGuard                            │
                 │  Prometheus, Alertmanager, Grafana, Loki,     │
                 │  sondes externes (blackbox)                   │
                 │  Réplique nocturne des pièces (rclone copy)   │
                 └───────────────────────────────────────────────┘

   Object Storage OVHcloud (S3)                        gcl-signalement (VPS-1, ISOLÉ)
   ├─ région 1 : pièces justificatives                  GlobaLeaks, sa propre base et ses clés,
   └─ région 2 : sauvegardes pgBackRest chiffrées       hors maillage, aucun lien avec la base
      AES-256 + réplique des pièces                     principale (MoU 14.1)
```

### 1.2 Flux et ports

Tout service de données n'écoute que sur l'interface WireGuard ; le pare-feu
(nftables, politique « tout refuser ») n'ouvre chaque port qu'aux adresses qui
en ont besoin.

| Port | Service | Écoute | Autorisé depuis |
|---|---|---|---|
| 80, 443 | Nginx | public | Load Balancer (plages `ovh_lb_source_ranges`) ou tous |
| 51820/udp | WireGuard maillage | public | IP publiques des autres nœuds |
| 51830/udp | WireGuard administration | public (bastion) | tous (seules les clés déclarées s'authentifient) |
| 22 | SSH | tunnel | maillage et postes d'administration (jamais Internet hors bootstrap) |
| 5432 | PostgreSQL | tunnel | nœuds de base et applicatifs |
| 8432 | serveur TLS pgBackRest | tunnel | l'autre nœud de base (certificat client) |
| 6379 / 6380 | Redis cache / courtier | tunnel | nœuds Redis, applicatifs, Sentinel |
| 26379 | Sentinel | tunnel | Sentinel |
| 6432, 8000, 3000, 3310 | PgBouncer, API, front, clamd | 127.0.0.1 | local |
| 9100, 9121, 9187 | exporteurs | tunnel | nœud de supervision |
| 3100 | Loki | tunnel | nœuds du maillage (agents Alloy) |
| 3000 | Grafana | tunnel (bastion) | postes d'administration |

### 1.3 Continuité (dossier, tableau 11)

| Exigence | Cible | Mécanisme mis en œuvre |
|---|---|---|
| Bascule du point d'entrée | < 10 s | Load Balancer OVHcloud, sonde `GET /lb-health` (relayée à `/api/v1/health` : base + Redis) |
| Perte de données nominale | ≤ 30 s | Réplication en flux A → B par WireGuard, slot de réplication ; alerte au-delà de 30 s |
| Perte de données en sinistre | ≤ 15 min | Archivage continu du WAL (pgBackRest, asynchrone, `archive_timeout = 60`) vers la 2e région |
| Bascule de la base | 30 à 60 min | Promotion **encadrée** du replica (`failover-postgres.yml`), PgBouncer redirigé |
| Bascule Redis | < 30 s | Sentinel sur A, B et le témoin, quorum 2, `down-after` 5 s ; HAProxy suit le maître |
| Sauvegarde | quotidienne, chiffrée, externalisée | Complète hebdomadaire + différentielle quotidienne, prises sur le replica, PITR 30 jours |
| Restauration prouvée | mensuelle | `restore-postgres.yml -e restore_mode=drill` + procès-verbal |
| Reconstruction | < 4 h | `bootstrap.yml` puis `rebuild.yml` (base restaurée depuis l'Object Storage) |

---

## 2. Environnements

| Environnement | Inventaire | Hôtes (tableau 9) | Données | Déploiement |
|---|---|---|---|---|
| Développement | `inventories/dev` | machine virtuelle Debian 13 locale (optionnelle) | jeux d'essai | pile compose |
| Recette | `inventories/recette` | 1 × VPS-2 tout-en-un (`infra/docker/compose.yml`) | fictives | à chaque fusion sur `main` |
| Préproduction | `inventories/preprod` | 2 × VPS-2 dans deux datacentres + 3e Sentinel sur le VPS de recette | copie anonymisée | version candidate, décision du comité technique |
| Production | `inventories/production` | 2 × VPS-3, 1 × VPS-1 témoin, Load Balancer, 1 × VPS-1 signalement | réelles | fenêtre planifiée, après validation en préproduction |

La préproduction reproduit la topologie de la production (réplication, trois
Sentinel) ; son point d'entrée est une **IP additionnelle basculable**
(`failover-entrypoint.yml`) plutôt qu'un Load Balancer, comme le prévoit le
dossier (section 6). Version « Renforcée » (VPS-4 / VPS-2 témoin) : seuls
`gunicorn_workers` (13) et les tailles mémoire changent dans les `group_vars`.

La chaîne de promotion est : image construite une seule fois par la CI (empreinte
Git) → recette → préproduction → production. **La même image** (même empreinte)
passe d'un environnement à l'autre ; rien n'est reconstruit.

---

## 3. Choix techniques et écarts avec le dossier

Le dossier est suivi pour la topologie, le dimensionnement, le réseau, les
sauvegardes et la sécurité. Là où il est muet, ou lorsqu'un composant qu'il cite
n'est plus viable, le choix retenu est expliqué ici.

| Sujet | Dossier / plan | Retenu | Raison |
|---|---|---|---|
| Stockage objet | MinIO (étude initiale) | **Object Storage OVHcloud (S3)** en préproduction et production ; **SeaweedFS** (Apache 2.0) pour la recette et la CI | L'édition communautaire de MinIO est archivée (dossier, partie V) et ses images ne sont plus publiées sur Docker Hub. |
| Pare-feu applicatif | Coraza + règles OWASP | **ModSecurity v3 + OWASP CRS** (paquets Debian `libnginx-mod-http-modsecurity`, `modsecurity-crs`) | Le connecteur Nginx de Coraza est encore déclaré « expérimental » (septembre 2026) ; Coraza n'est industriel qu'avec Caddy ou HAProxy (coraza-spoa 0.9). Les **règles** (OWASP CRS) sont les mêmes. **À arbitrer** : passer à Coraza impliquerait de changer de proxy. Démarre en `DetectionOnly`. |
| Collecte des journaux | Loki + promtail | **Loki + Grafana Alloy** | Promtail est en fin de vie depuis le 2 mars 2026 ; Alloy est son remplaçant officiel. |
| Redis | « Redis cache et Redis courtier » | deux instances (`cache` :6379, `broker` :6380), mêmes Sentinel | Conforme au dossier (29, 7 octobre). |
| Accès de l'application à Redis | — | **HAProxy local** qui ne route que vers l'instance répondant `role:master` | `settings.py` n'accepte qu'une URL Redis simple (pas de client Sentinel) ; aucune modification du code. |
| PgBouncer | sur chaque nœud | mode **session** | Compatible avec les requêtes préparées de psycopg 3 et `CONN_MAX_AGE` ; l'intérêt ici est la redirection lors d'une bascule. |
| Bascule PostgreSQL | « promotion encadrée » | playbook manuel, **pas** de bascule automatique (Patroni) | Conforme au dossier (30 à 60 min) ; évite le « split brain » avec deux nœuds de base. |
| Système | — | Debian 13 (trixie) | Image OVHcloud standard ; Debian 12 est en fin de support régulier (juin 2026). |
| Paquets | — | PostgreSQL 17, pgBackRest, PgBouncer : dépôt PGDG ; le reste : Debian | Mises à jour de sécurité suivies par la distribution. |
| Registre d'images | « registre d'images » | GitHub Container Registry (compte du Commanditaire) | GitHub Team est déjà budgété (tableau 25) ; images **signées** par cosign (sans clé, identité OIDC du workflow), signature vérifiée au déploiement. |
| Déploiement | — | **par images Docker**, jamais par copie de fichiers | Voir [section 9](#9-synchronisation-de-fichiers--règle-absolue). |
| Pièces : réplique | « réplique des pièces avec empreintes » | `rclone copy` + `rclone check` nocturnes vers la 2e région, **jamais** `sync` | Une suppression en production ne se propage pas à la réplique. |
| Réseau de l'application | — | conteneurs en réseau de l'hôte, liés à 127.0.0.1 | Un port publié par Docker contournerait le pare-feu nftables. |

Régions par défaut (à confirmer) : pièces en **GRA**, sauvegardes et réplique en
**DE** (Francfort), nœuds A/B/témoin en GRA/SBG/DE. `collectstatic` n'est pas
exécuté : `django.contrib.staticfiles` n'est pas installé.

---

## 4. Prérequis à fournir par le Commanditaire

Reprend le tableau 31 du dossier, complété des éléments techniques nécessaires.

| Élément | Pour quoi faire | Échéance |
|---|---|---|
| **Compte OVHcloud** (site mondial, facturation en USD), comptes nominatifs avec double authentification | commander et administrer les services | 1er oct. |
| **Moyen de paiement** accepté par OVHcloud et budget de 12 mois de VPS (94,46 $/mois Essentiel, 136 $/mois Renforcé) | sans lui, aucun VPS : toute l'infrastructure est bloquée | 1er oct. |
| **Commande** : 2 × VPS-3 (deux datacentres), 1 × VPS-1 témoin (3e datacentre), 1 × VPS-2 recette, 2 × VPS-2 préproduction (deux datacentres), 1 × VPS-1 signalement, 1 Load Balancer VPS, 1 IP additionnelle (préproduction), sauvegarde Premium sur A, B et signalement, image **Debian 13** | topologie du tableau 9 ; éviter les « Local Zones » (ni LB ni IP additionnelle) | 1er oct. |
| **Object Storage** : un projet Public Cloud, 3 buckets (pièces région 1 ; sauvegardes et réplique région 2) et **deux utilisateurs S3** distincts (pièces ; sauvegardes) | stockage des pièces et sauvegardes externalisées | 1er oct. |
| **Autorisation d'héberger des données réelles hors du territoire** pendant les phases 1 et 2 (art. 26 du MoU) | sans elle, recette et préproduction limitées à des données fictives, production fermée | 1er oct. |
| **Accès à la zone DNS** du domaine `.cd` | enregistrements `www`, apex, `preprod`, `recette`, `signalement` ; certificats Let's Encrypt | 8 oct. |
| **Organisation GitHub** du Commanditaire (réversibilité, MoU ch. 22) et un jeton **lecture seule** des paquets | héberger le dépôt, la CI et le registre d'images | 1er oct. |
| **Relais SMTP** (Postmark, budgété) : identifiants et domaine d'envoi vérifié (SPF, DKIM, DMARC) | courriels transactionnels et alertes | 5 oct. |
| **Contrat avec l'agrégateur SMS/USSD** (code `*404#`) : URL de rappel à déclarer, secret partagé, plages IP sources | sondage USSD et SMS ; le secret va dans `vault_ussd_callback_secret` | dès signature |
| **Clé d'API OVHcloud** limitée à `/ip/*` et `/vps/*` | bascule de l'IP additionnelle de préproduction | 8 oct. |
| **Destinataires habilités** du portail de signalement | assistant de configuration GlobaLeaks (leurs clés sont générées par GlobaLeaks) | 9 oct. |
| **Postes d'administration** : une clé SSH et une clé publique WireGuard par ingénieur | comptes nominatifs, tunnel du bastion | 2 oct. |

---

## 5. Poste de commande

Toutes les commandes se lancent depuis `infra/ansible` (Linux ou macOS) :

```bash
python3 -m venv ~/.venvs/gcl-infra
~/.venvs/gcl-infra/bin/pip install ansible-core ansible-lint yamllint ovh
source ~/.venvs/gcl-infra/bin/activate
cd infra/ansible
ansible-galaxy collection install -r requirements.yml -p ./collections
```

**Mot de passe des coffres** : un par environnement, conservé dans le
gestionnaire de secrets de l'organisation et, hors ligne, sous pli scellé.
Pour les commandes : `--ask-vault-pass`, ou un fichier hors dépôt
(`export ANSIBLE_VAULT_PASSWORD_FILE=~/.gcl-vault-production`, mode 0600).

La **phrase de chiffrement pgBackRest** (`vault_pgbackrest_cipher_pass`) doit en
plus être conservée hors ligne : sans elle, aucune sauvegarde n'est restaurable,
même avec le coffre.

---

## 6. Premier déploiement pas à pas

### 6.1 Préparer l'inventaire et les secrets

1. Reporter les adresses IP publiques des VPS livrés dans
   `inventories/<env>/hosts.yml` (les valeurs `203.0.113.x` sont des adresses de
   documentation) et, en préproduction, les noms de service OVHcloud
   (`ovh_vps_service_name`) et l'IP additionnelle (`failover_ip`).
2. Déclarer les administrateurs dans `playbooks/group_vars/all/admins.yml` (clés
   **publiques** ; le rôle `common` refuse de s'appliquer tant qu'une clé factice
   subsiste) et leurs clés WireGuard dans `wg_admin_peers` (production).
3. Générer le coffre, le chiffrer immédiatement, puis compléter les valeurs
   fournies par des tiers :

   ```bash
   ../scripts/gen-secrets.py production > inventories/production/group_vars/all/vault.yml
   ansible-vault encrypt inventories/production/group_vars/all/vault.yml
   ansible-vault edit inventories/production/group_vars/all/vault.yml   # valeurs A_COMPLETER
   ```

   Le script produit la paire RS256 (3072 bits), les clés de chiffrement, les
   mots de passe, une paire WireGuard par nœud et l'autorité interne + les
   certificats TLS de pgBackRest. La CI refuse tout `vault.yml` non chiffré.
4. Régler les variables non sensibles (`group_vars/all/main.yml`) : domaine,
   buckets et régions, courriel des alertes, plages du Load Balancer.

### 6.2 Recette (5 octobre)

```bash
ansible-playbook -i inventories/recette/hosts.yml playbooks/bootstrap.yml \
  -e gcl_connect_via=public -e gcl_bootstrap=true -e ansible_user=debian
ansible-playbook -i inventories/recette/hosts.yml playbooks/site.yml -e gcl_version=<sha>
```

`<sha>` est l'empreinte Git d'un commit de `main` dont la CI a publié les images.
Le DNS `recette.` doit pointer vers le VPS pour que le certificat soit obtenu ;
sinon un certificat auto-signé reste en place et le rôle l'indique.

### 6.3 Production et préproduction (8 octobre)

1. **Bootstrap** (par les IP publiques, compte `debian` de l'image OVHcloud) :

   ```bash
   ansible-playbook -i inventories/production/hosts.yml playbooks/bootstrap.yml \
     -e gcl_connect_via=public -e gcl_bootstrap=true -e ansible_user=debian
   ```

   Comptes nominatifs, SSH par clés uniquement, pare-feu, fail2ban, mises à jour
   automatiques, maillage WireGuard et tunnel d'administration du bastion.
2. **Poste d'administration** : configurer le tunnel vers le bastion
   (`/etc/wireguard/gcl-admin.conf` ou application WireGuard) :

   ```ini
   [Interface]
   PrivateKey = <clé privée du poste>
   Address = 10.40.100.10/32          # ip déclarée dans wg_admin_peers

   [Peer]
   PublicKey = <vault_wireguard_keys.gcl-prod-witness.admin_public>
   Endpoint = <IP publique du témoin>:51830
   AllowedIPs = 10.40.0.0/24, 10.40.100.1/32
   PersistentKeepalive = 25
   ```

3. **État complet** par le tunnel (ferme SSH public). Sans image publiée, ajouter
   `--skip-tags app` :

   ```bash
   ansible-playbook -i inventories/production/hosts.yml playbooks/site.yml -e gcl_version=<sha>
   ```

   Le rôle `postgresql` initialise le primaire (sommes de contrôle des pages
   activées), crée le stanza pgBackRest, **vérifie l'archivage** (`pgbackrest
   check`) et prend une première sauvegarde complète, puis construit le replica.
   Il échoue volontairement si les identifiants S3 des sauvegardes ne sont pas
   renseignés : aucune mise en service sans sauvegarde fonctionnelle.
4. **Load Balancer OVHcloud** (espace client) : ferme de serveurs A et B, frontaux
   TCP 443 et 80 (ou HTTP 80), sonde **HTTP `GET /lb-health` sur le port 80**,
   intervalle court (à mesurer le 12 octobre pour tenir < 10 s). Relever ses
   plages sources dans `ovh_lb_source_ranges`. Le PROXY protocol
   (`edge_proxy_protocol`) conserve l'IP réelle des usagers : à activer **des deux
   côtés en même temps**.
5. **DNS** : `www` et l'apex vers le Load Balancer, TTL 300 s ; puis rejouer
   `site.yml --tags edge` pour obtenir les certificats (défi HTTP-01 : le nœud qui
   ne connaît pas le jeton le relaie à son pair par le tunnel).
6. **Signalement** : `site.yml --tags globaleaks`, puis l'assistant GlobaLeaks
   (depuis un poste d'administration) : destinataires, clés, Let's Encrypt intégré.
7. **Vérifications** (critères du jalon « Production installée ») :
   - `https://www.../api/v1/health` renvoie `{"status":"ok"}` ;
   - Grafana (`http://10.40.0.3:3000` par le tunnel) : toutes les cibles « up » ;
   - `playbooks/backup-check.yml` : une sauvegarde complète, archivage OK ;
   - arrêt de A → le site reste servi par B (Load Balancer) ;
   - `redis-cli -h 10.40.0.1 -p 26379 -a ... sentinel masters` : 3 sentinelles.

La préproduction se déploie de la même façon avec `inventories/preprod` ; son
3e Sentinel est posé sur le VPS de recette.

---

## 7. Déploiements courants

```bash
ansible-playbook -i inventories/<env>/hosts.yml playbooks/deploy.yml -e gcl_version=<sha>
```

- Signature des images vérifiée (cosign) en préproduction et production.
- Migrations exécutées **une fois**, sur le premier nœud, avant son redémarrage ;
  l'autre nœud sert encore l'ancienne version pendant ce temps : les migrations
  doivent rester compatibles avec la version précédente (ajouter avant de retirer).
- Nœuds mis à jour **un à la fois** ; chacun doit répondre sur `/api/v1/health`
  avant de passer au suivant. Le Load Balancer retire le nœud en cours.
- Les fichiers `/_next/static` de chaque version sont conservés
  (`/srv/gcl/web-static/<sha>`, trois versions).
- **Retour arrière** : redéployer l'empreinte précédente. Une migration déjà
  appliquée n'est pas annulée automatiquement.

---

## 8. Runbooks

Chaque procédure est **répétée en préproduction** avant d'être utilisée en
production, et fait l'objet d'un procès-verbal (heure de début, de fin, durée
d'interruption, écarts).

### 8.1 Bascule du point d'entrée

- **Production** : automatique. Le Load Balancer retire tout nœud dont
  `/lb-health` ne répond pas 200 (API, base ou Redis injoignables). Rien à faire,
  sinon constater et réparer le nœud.
- **Préproduction** (IP additionnelle) :

  ```bash
  ansible-playbook -i inventories/preprod/hosts.yml playbooks/failover-entrypoint.yml \
    -e entrypoint_target=gcl-preprod-b
  ```

### 8.2 Bascule Redis

Automatique (Sentinel, < 30 s). HAProxy suit le nouveau maître en 2 s. Vérifier :
`redis-cli -h <wg_ip> -p 26379 -a <mdp> sentinel get-master-addr-by-name gcl-cache`
(et `gcl-broker`). L'ancien maître revient comme replica tout seul.

### 8.3 Bascule PostgreSQL (promotion du replica)

À décider par le responsable d'astreinte ; 30 à 60 minutes.

```bash
ansible-playbook -i inventories/production/hosts.yml playbooks/failover-postgres.yml \
  -e failover_target=gcl-prod-b -e confirm=PROMOUVOIR-gcl-prod-b
```

Le playbook : vérifie que la cible est un replica en service et que le dépôt de
sauvegardes est sain → active la page de maintenance et arrête API et Celery →
arrête **et masque** l'ancien primaire (il ne redémarrera pas seul) → attend que
le replica ait rejoué tout le WAL → promeut → crée le slot de l'ancien primaire →
vérifie l'archivage et prend une sauvegarde incrémentale → redirige PgBouncer →
redéploie la même version (planificateur Celery déplacé si besoin) → lève la
maintenance.

**Ancien primaire injoignable** : l'arrêter d'abord depuis l'espace client
OVHcloud (ou couper son réseau), puis ajouter `-e old_primary_isolated=true`. Sans
cette attestation le playbook refuse : deux primaires produiraient des données
divergentes irréconciliables.

**Réintégration** de l'ancien primaire comme replica (pg_rewind ; son répertoire
de données est d'abord **copié** à côté pour conserver les transactions qui
n'avaient pas été répliquées) :

```bash
ansible-playbook -i inventories/production/hosts.yml playbooks/rejoin-postgres.yml \
  -e rejoin_node=gcl-prod-a -e confirm=REINTEGRER-gcl-prod-a
```

En cas d'échec de pg_rewind : `site.yml --tags postgresql -e pg_allow_replica_reinit=true`
reconstruit le replica depuis zéro (ancien répertoire **déplacé**, pas supprimé).

Le rôle `postgresql` ne choisit jamais seul un primaire : il lit le rôle réel de
chaque serveur, refuse de continuer s'il en trouve deux (ou aucun alors que le
cluster est initialisé), et refuse un `--limit` qui ne contiendrait pas les deux
nœuds de base.

### 8.4 Restauration

**Règle** : on ne présume jamais qu'une sauvegarde existe. Chaque procédure lit
l'inventaire du dépôt (`pgbackrest info`) et s'arrête, sans rien modifier, s'il
est en erreur, vide, ou s'il ne contient aucune sauvegarde antérieure à l'instant
visé. L'ancien répertoire de données est **déplacé** (`<data>.pre-restore-<date>`),
jamais supprimé, sauf attestation explicite (`-e pg_restore_discard_old_data=true`)
quand le disque ne peut pas le contenir.

- **Exercice mensuel** (tableau 7) sur un VPS jetable, sans toucher la production :
  ajouter l'hôte au groupe `restore_drill` de l'inventaire, puis

  ```bash
  ansible-playbook -i inventories/production/hosts.yml playbooks/restore-postgres.yml \
    -e restore_mode=drill [-e "pg_restore_target_time=2026-10-12 09:00:00+00"]
  ```

  Un procès-verbal est écrit dans `ansible/restore-reports/`. L'hôte d'exercice a
  `archive_mode = off` : il ne peut rien écrire dans le dépôt de production.
- **Restauration de la production à un instant donné** (erreur humaine,
  corruption, rançongiciel) — irréversible pour les écritures postérieures :

  ```bash
  ansible-playbook -i inventories/production/hosts.yml playbooks/restore-postgres.yml \
    -e restore_mode=in_place -e "pg_restore_target_time=2026-10-12 09:00:00+00" \
    -e confirm=RESTAURER-production
  ```

  Maintenance → arrêt de l'application → restauration sur le primaire → replica
  reconstruit → reprise. Contrôler ensuite `GET /api/v1/admin/audit/verify`
  (chaîne du journal d'audit) et rapprocher les pièces déposées après l'instant
  cible (elles restent dans l'Object Storage sans référence en base).
- **État des sauvegardes** à tout moment : `playbooks/backup-check.yml [-e verify=true]`.
- **Portail de signalement** : sauvegarde Premium OVHcloud (7 jours) et
  `gl-admin backup` quotidien dans `/var/backups/globaleaks` ; restauration par
  les outils GlobaLeaks.

### 8.5 Rotation des clés

| Secret | Procédure | Effet |
|---|---|---|
| **Paire JWT RS256** | `ANSIBLE_VAULT_PASSWORD_FILE=... ../scripts/rotate-jwt-keys.py production` puis `playbooks/rotate-jwt.yml -e confirm=ROTATION-JWT-production` | Les deux nœuds changent ensemble ; l'application ne connaît qu'une clé publique : **tous les usagers sont déconnectés**. Planifier, ou exécuter immédiatement en cas de compromission. |
| **FILE_ENCRYPTION_KEY** (AES-256-GCM des pièces et champs sensibles) | **Non supportée en l'état.** Changer la clé rend illisibles toutes les pièces existantes. | Voir le plan ci-dessous. |
| **AUDIT_LOG_SIGNING_KEY** (chaîne du journal d'audit) | **Non supportée en l'état.** | Une nouvelle clé casse la vérification de la chaîne existante. |
| Mots de passe PostgreSQL, Redis, S3, SMTP, Grafana, clé Django | `ansible-vault edit`, puis `site.yml` (tags concernés) | Coupure brève ; Redis : modifier aussi à chaud (`CONFIG SET requirepass`) car sa configuration est gérée par Sentinel. |
| Clés WireGuard | régénérer la paire du nœud dans le coffre, `site.yml --tags wireguard` | Coupure du tunnel le temps du redémarrage. |
| Certificats pgBackRest | régénérer (autorité interne) et `site.yml --tags postgresql` | Aucune. |
| `vault_pgbackrest_cipher_pass` | ne se change pas sur un dépôt existant : nouveau `pgbackrest_repo_path`, nouvelle sauvegarde complète, conserver l'ancienne phrase tant que l'ancien dépôt est gardé | — |
| Certificats TLS publics | automatiques (certbot) | — |

**Plan de rechiffrement pour `FILE_ENCRYPTION_KEY` (prérequis applicatif)** — à
réaliser avant toute rotation :
1. Versionner les clés dans l'application : préfixer chaque blob chiffré d'un
   identifiant de clé, accepter plusieurs clés en lecture (`FILE_ENCRYPTION_KEYS`),
   une seule en écriture.
2. Déployer la nouvelle clé en lecture seule, puis comme clé d'écriture.
3. Commande de gestion idempotente et reprenable qui relit et rechiffre chaque pièce
   de l'Object Storage et chaque champ chiffré, avec vérification SHA-256 du clair
   avant/après et journal d'avancement.
4. Retirer l'ancienne clé après une sauvegarde complète et un exercice de
   restauration réussi.
Le même principe (liste de clés versionnées, vérification par clé) vaut pour la
clé de signature du journal d'audit.

### 8.6 Reconstruction complète par le code (< 4 h)

Perte des deux nœuds, ou construction de la cible d'une migration :

```bash
# 0. commander les VPS, reporter les IP dans l'inventaire
ansible-playbook -i inventories/production/hosts.yml playbooks/bootstrap.yml \
  -e gcl_connect_via=public -e gcl_bootstrap=true -e ansible_user=debian
ansible-playbook -i inventories/production/hosts.yml playbooks/rebuild.yml -e gcl_version=<sha>
```

`rebuild.yml` joue `site.yml` avec `pg_bootstrap_from_backup=true` : le primaire
est **restauré depuis la dernière sauvegarde + WAL archivé** (après vérification
du dépôt) au lieu d'être créé vide, puis le replica est construit. Les pièces
sont déjà dans l'Object Storage. Chronométrer la répétition en préproduction.

### 8.7 Maintenance planifiée

- Page de maintenance : `playbooks/maintenance.yml -e maintenance=on|off`.
- Mises à jour de sécurité Debian : automatiques ; redémarrage automatique
  seulement pour le témoin et le signalement. Nœuds de base : redémarrage en
  fenêtre (replica d'abord ; le primaire après bascule, ou coupure courte).
- PostgreSQL, pgBackRest, PgBouncer et Redis sont exclus des mises à jour
  automatiques (une mise à jour redémarre le service) : `apt upgrade` en fenêtre.
- Un paramètre PostgreSQL qui exige un redémarrage est **signalé**, pas appliqué :
  relancer avec `-e pg_allow_restart=true` pendant la fenêtre.

---

## 9. Synchronisation de fichiers : règle absolue

**Aucun playbook ni script de ce dépôt n'utilise `rsync` ni le module
`synchronize`.** Le code n'arrive sur les serveurs que dans des images Docker ;
les seuls fichiers déposés (configuration, secrets) le sont par les modules
`template`/`copy`, fichier par fichier. Les données non versionnées — base
PostgreSQL, volumes Docker de la recette, `/var/backups/globaleaks`, données de
supervision — ne sont jamais la destination d'une copie.

La CI (`infra-lint`) **échoue** si `rsync` ou `synchronize` apparaît dans
`infra/ansible`, `infra/scripts` ou `infra/docker`. Quiconque doit en introduire un
doit d'abord implémenter, dans le script même, le garde-fou suivant :

1. Traiter tout répertoire de données applicatives non versionné (uploads,
   stockage, médias, sauvegardes) **comme une base de données**, jamais comme du
   code.
2. Exclure ces répertoires par des motifs **non ancrés**, valables à toute
   profondeur, doublés d'une protection côté destination :
   `--exclude 'storage/' --filter='protect storage/***'` (idem `media/`,
   `uploads/`, `backups/`). Rsync interprète les motifs **relativement à chaque
   source** : `apps/api/storage` ou `/storage` ne protègent rien selon la source
   passée.
3. Exécuter **d'abord** un essai à blanc et l'analyser :
   `rsync --dry-run --itemize-changes ... | grep -iE 'storage|media|uploads|backups'`
   doit ne **rien** afficher — ni suppression (`*deleting`), ni envoi
   (`<f+++++++`), qui écraserait les données distantes par la copie locale. Le
   script doit **s'arrêter** si la commande affiche quoi que ce soit.
4. Ne jamais présumer qu'une sauvegarde existe : la vérifier avant.
5. Adapter ensuite le contrôle de la CI et documenter l'exception ici.

---

## 10. Supervision et alertes

- **Accès** : Grafana sur `http://10.40.0.3:3000` par le tunnel d'administration
  (compte `admin`, mot de passe `vault_grafana_admin_password`). Sources de
  données Prometheus et Loki provisionnées ; importer les tableaux de bord
  communautaires « Node Exporter Full », « PostgreSQL », « Redis ».
- **Journaux** : Alloy (sur A, B et le témoin) envoie le journal systemd (dont
  les conteneurs), Nginx, PostgreSQL, pgBackRest et sudo vers Loki (30 jours).
- **Alertes** (courriel, `alert_email_to`) — `roles/monitoring/templates/rules/` :
  cible injoignable, sonde externe en échec, certificat < 14 jours, clamd arrêté,
  disque > 85 %, mémoire ; nombre de primaires ≠ 1, replica absent, retard de
  réplication > 30 s, erreur de somme de contrôle de page, WAL non archivé depuis
  5 min ou en échec ; aucune sauvegarde depuis 26 h, aucune complète depuis
  8 jours, dépôt en erreur, fenêtre de restauration < 25 jours ; réplique des
  pièces absente ou divergente ; nombre de maîtres Redis ≠ 1, quorum Sentinel
  dégradé.
- **Seuils de passage au Public Cloud** (tableau 13), en alertes « info »
  hebdomadaires : processeur > 60 % (90e centile sur 5 jours), temps de réponse
  de l'API > 400 ms (95e centile de la sonde externe sur 5 jours), disque de base
  > 70 %, retard de réplication > 30 s répété sur une semaine. Le nombre de
  comptes actifs sur 30 jours (> 15 000) relève d'une métrique applicative non
  encore exposée.
- La préproduction et la recette sont sondées de l'extérieur par la supervision de
  production ; le portail de signalement n'a **aucun agent** (isolement), il n'est
  sondé qu'en HTTPS.

---

## 11. Correspondance avec les exigences de sécurité

| Exigence (MoU tableau 14 / dossier tableau 8) | Mise en œuvre |
|---|---|
| Réseau : aucun service de données exposé, moindre privilège | WireGuard, nftables « tout refuser », une ouverture par service et par source |
| Administration par bastion, SSH par clés, comptes nominatifs | tunnel `wg-admin` vers le témoin, `AllowGroups gcl-admins`, mots de passe désactivés, `sudo` journalisé |
| Exposition : WAF OWASP, limitation de débit, anti-DDoS | ModSecurity + OWASP CRS, `limit_req` (20 r/s, 5 r/min sur l'authentification), fail2ban ; anti-DDoS inclus chez OVHcloud |
| Chaîne logicielle : images CI, Trivy, signées ; mises à jour auto | jobs `images` (Trivy bloquant sur CRITICAL), cosign, vérification au déploiement ; `unattended-upgrades` |
| Transport : TLS, HSTS, en-têtes | TLS 1.2/1.3, HSTS preload, en-têtes sur l'API ; Next.js pose les siens |
| Données au repos : clés séparées des données | pièces chiffrées par l'application (clé dans le coffre, pas dans l'Object Storage) ; sauvegardes AES-256 côté client ; secrets en fichiers 0440 montés en lecture seule |
| JWT RS256, clé privée confinée | clé privée montée seulement dans les conteneurs Django ; le front ne reçoit que la clé publique |
| Traçabilité, intégrité | sommes de contrôle des pages, `pgbackrest verify` hebdomadaire, empreintes de la réplique, journaux centralisés |
| Sauvegarde quotidienne chiffrée, externalisée, restauration testée | pgBackRest vers la 2e région, exercice mensuel avec procès-verbal |
| Signalement : canal indépendant, isolé | VPS dédié hors maillage, base et clés GlobaLeaks propres, aucun secret partagé, SSH seulement depuis le bastion |
| Analyse antivirale des pièces | clamd local sur chaque nœud (`ANTIVIRUS_BACKEND=clamd`), signatures à jour (freshclam), alerte si arrêté |

Les volumes des VPS ne sont pas chiffrés au niveau du disque (option non proposée
sur les VPS OVHcloud) ; la protection des données au repos repose sur le
chiffrement applicatif des pièces et sur le chiffrement des sauvegardes.

---

## Ce qui n'a pas pu être vérifié depuis le poste de développement

Vérifié ici :

| Contrôle | Résultat |
|---|---|
| `ansible-playbook --syntax-check`, 11 playbooks × 4 inventaires | 44 exécutions, 0 échec |
| `ansible-lint` (profil *production*) | 0 échec, 0 avertissement (règle `var-naming[no-role-prefix]` écartée et justifiée dans `.ansible-lint`) |
| `yamllint` | aucun avertissement |
| `hadolint` sur les deux Dockerfiles | aucun avertissement |
| Rendu de tous les gabarits Ansible (production, préproduction, recette) avec un coffre d'essai | aucun échec |
| `nginx -t` sur la configuration Nginx rendue (sans les directives ModSecurity) et sur `docker/nginx/recette.conf` | syntaxe correcte |
| `promtool check config` / `check rules` sur la configuration Prometheus et les 26 règles rendues | succès |
| `python -m py_compile` / `bash -n` sur les scripts rendus | succès |
| `actionlint` sur `.github/workflows/ci.yml` | aucun avertissement |

**Non vérifié** (aucun serveur, et Docker n'est pas installé sur ce poste) :

- aucune exécution réelle d'un playbook ; en particulier la bascule, la
  réintégration, la restauration et la reconstruction n'ont jamais tourné : elles
  doivent être **répétées en préproduction** (jalons des 12 et 13 octobre) ;
- la construction des images Docker (Dockerfiles seulement analysés) et le
  fonctionnement de `compose.yml` ;
- la syntaxe nftables (`nft -c`, fait par le handler sur le serveur avant tout
  rechargement), la configuration HAProxy (`haproxy -c`, validée par le module
  avant écriture), ModSecurity + CRS (chemins des paquets Debian
  `/etc/modsecurity/crs/crs-setup.conf` et `/usr/share/modsecurity-crs/rules/`),
  clamd en activation de socket, l'agent Alloy ;
- le comportement du Load Balancer OVHcloud (délai de sonde, PROXY protocol, plages
  sources) et le déplacement de l'IP additionnelle par l'API ;
- les commandes GlobaLeaks (`gl-admin backup`, nom des archives) ;
- l'accès aux buckets OVHcloud (style d'URL, régions) ;
- la vérification cosign au déploiement (dépend du dépôt GitHub réel) ;
- les tests E2E de la CI (dépendent de la commande `seed_demo`).

---

## 13. Points ouverts

1. **WAF** : ModSecurity + OWASP CRS au lieu de Coraza (voir section 3) — à
   valider par le comité ; passage en mode bloquant après analyse des faux
   positifs (`waf_mode: On`).
2. **Rotation de `FILE_ENCRYPTION_KEY` et `AUDIT_LOG_SIGNING_KEY`** : exige une
   évolution de l'application (clés versionnées), plan en 8.5.
3. **Rotation JWT sans déconnexion** : exige que l'application accepte plusieurs
   clés publiques (identifiant `kid`).
4. **Copie anonymisée hebdomadaire vers la préproduction** (tableau 5) : l'outil
   d'anonymisation relève de l'application (commande de gestion à écrire) ; aucun
   transfert de données réelles vers la préproduction n'est automatisé ici.
5. **Déploiement continu vers la recette** : la CI publie les images ; déclencher
   `deploy.yml` depuis la CI exige un accès réseau et une clé SSH de la CI vers la
   recette (à décider : exécuteur auto-hébergé ou clé dédiée restreinte).
6. **Régions OVHcloud** des buckets et datacentres des VPS : valeurs par défaut à
   confirmer à la commande.
7. **Image `web`** : `APP_URL` est lu à la construction pour les pages statiques ;
   l'image unique porte l'URL de production.
8. **Ancien déploiement** : `docker/` à la racine et
   `docs/technical-guide/05-deploiement.md` décrivent l'ancienne pile
   Next.js/MySQL/MinIO ; ils sont remplacés par ce répertoire et devraient être
   retirés ou mis à jour.
9. **Astreinte** (tableau 26) : le niveau P1 du MoU suppose une astreinte que le
   budget ne couvre pas ; les alertes partent par courriel uniquement.

---

## 14. Contenu du répertoire

```
infra/
├── README.md                     ce document
├── .yamllint, .gitignore
├── docker/
│   ├── api.Dockerfile            images api, worker, migrate (Python 3.13, non root)
│   ├── web.Dockerfile            image web (Next.js standalone, non root)
│   ├── *.Dockerfile.dockerignore contexte de construction de chaque image
│   ├── gunicorn.conf.py
│   ├── compose.yml               recette / développement tout-en-un
│   ├── recette.env.example
│   └── nginx/recette.conf
├── scripts/
│   ├── gen-secrets.py            génère le contenu d'un coffre (à chiffrer)
│   ├── rotate-jwt-keys.py        nouvelle paire RS256 dans un coffre chiffré
│   └── gen-compose-secrets.sh    secrets pour un lancement compose manuel
└── ansible/
    ├── ansible.cfg, requirements.yml, .ansible-lint
    ├── inventories/{dev,recette,preprod,production}/
    │   ├── hosts.yml
    │   └── group_vars/all/{main.yml, vault.yml.example}
    ├── playbooks/
    │   ├── bootstrap.yml  site.yml  deploy.yml  rebuild.yml
    │   ├── failover-postgres.yml  rejoin-postgres.yml  failover-entrypoint.yml
    │   ├── restore-postgres.yml  backup-check.yml  rotate-jwt.yml  maintenance.yml
    │   ├── tasks/maintenance-{on,off}.yml
    │   └── group_vars/all/admins.yml   administrateurs (tous environnements)
    ├── roles/
    │   ├── common          durcissement, nftables, fail2ban, mises à jour
    │   ├── wireguard       maillage et bastion
    │   ├── docker_engine
    │   ├── postgresql      PostgreSQL 17, réplication, pgBackRest, restauration
    │   ├── pgbouncer
    │   ├── redis           Redis (cache, courtier), Sentinel, HAProxy
    │   ├── clamav
    │   ├── edge_nginx      TLS, WAF, routage, maintenance
    │   ├── app             déploiement des images
    │   ├── exporters       node/postgres/redis exporters, Alloy
    │   ├── monitoring      Prometheus, Alertmanager, Grafana, Loki, blackbox
    │   ├── object_replica  réplique nocturne des pièces
    │   ├── globaleaks      portail de signalement isolé
    │   └── compose_stack   recette tout-en-un
    └── restore-reports/    procès-verbaux des exercices de restauration
```
