# Note d'intégration commune — Plateforme GCL × logiciel comptable d'Achile

> **PROJET — à valider avec Achile et le coordonnateur de l'Incubateur avant tout développement du connecteur API.**
> Version de travail du 23 octobre 2026. Rédigée sans la documentation du logiciel, qui reste à recevoir : chaque
> proposition ci-dessous est une **hypothèse à confirmer ou corriger** par Achile.

Références : Dossier complet développeur v3.1, Partie E §5 (« Intégration avec la comptabilité ») ; Protocole de
transparence financière PTF-GCL-2026 (articles 5, 6 et 8).

## 1. Objet et principes

La comptabilité de l'Incubateur Génération Contenu Local est tenue dans le logiciel d'Achile ; **la plateforme ne
recrée pas de comptabilité**. Elle s'y connecte pour afficher, contrôler et restituer les données aux tableaux de bord
internes et à l'espace partenaire « Réseau de transparence ».

Principes proposés :

1. **Saisie une seule fois (source unique)** — voir § 4.
2. **Synchronisation au minimum quotidienne**, immédiate pour les opérations validées si le logiciel le permet ; la
   date et l'heure de la dernière synchronisation sont affichées sur tous les tableaux de bord.
3. **Concordance quotidienne** : chaque jour, la plateforme compare ses totaux et ceux du logiciel, convention par
   convention ; tout écart, même d'un centime, est signalé.
4. **Données fictives en test** : aucun échange de données réelles avant la mise en production ; jeux d'essai marqués
   « EXEMPLE ».

## 2. Côté plateforme : ce qui existe déjà

La plateforme est prête à recevoir un connecteur : une interface unique (`AccountingConnector`, dans
`backend/finance/accounting/`) avec quatre opérations — lire les écritures depuis un curseur, transmettre une
opération validée, lire les totaux du logiciel, vérifier la liaison. Deux implémentations fonctionnent déjà :
un **échange de fichiers** CSV / Excel (mode de repli prévu par le dossier) et un connecteur de démonstration.
Le connecteur API d'Achile sera une troisième implémentation, sans impact sur le reste.

## 3. Données échangées

### 3.1 Codification analytique à quatre axes (protocole, article 5)

| Axe | Code côté plateforme | Exemple |
|---|---|---|
| Source du financement | `source` = code analytique de la convention (`Convention.analytic_code`) | `SRC-2026-02` |
| Dispositif et projet | `dispositif_projet` = code projet (`FinanceProject.code`) ; dispositif `MEMOIRE_PROJET`, `PARCOURS_PME`, `TRANSVERSAL` | `EX-PRJ-01` |
| Ligne budgétaire | `ligne_budgetaire` = code de la ligne dans la convention | `L01` |
| Nature de la dépense | `nature` | `BOURSE`, `ANALYSES`, `ENCADREMENT`, `LABORATOIRE`, `JURY_BOOTCAMP`, `DIAGNOSTIC_PME`, `FORMATION`, `ATTESTATION`, `DEPLACEMENT`, `PERSONNEL`, `FRAIS_GESTION` |

**Question** : le logiciel gère-t-il quatre axes analytiques ? Sinon, quelle correspondance (sections, sous-comptes,
champs libres) ?

### 3.2 Du logiciel vers la plateforme

| Donnée | Champs proposés | Fréquence |
|---|---|---|
| Écritures comptables (référentiel SYSCOHADA) | `id_ecriture` (stable, unique), `date`, `journal`, `compte`, `compte_contrepartie`, `libelle`, `sens` (E encaissement / D décaissement / A autre), `montant`, `devise` (USD, CDF), `taux_bcc`, les quatre axes, `piece` (référence de la pièce), `statut` (brouillon / validée), `ref_plateforme` (référence DEP-/REC- quand l'écriture est l'écho d'une opération de la plateforme) | quotidienne + à la validation |
| Budgets par convention et par ligne | `source`, `ligne_budgetaire`, `montant`, `devise`, version | à chaque changement |
| Comptes de trésorerie | code, intitulé, type (banque, Mobile Money, caisse), devise, compte SYSCOHADA | à chaque changement |
| Totaux de contrôle | par `source` : total encaissé, total décaissé (devise de la convention), à une date | quotidienne |
| Relevés et rapprochements (lot 2, E5) | relevé, ligne, statut de rapprochement | hebdomadaire |

### 3.3 De la plateforme vers le logiciel

| Donnée | Contenu | Moment |
|---|---|---|
| Engagement validé | référence `DEP-AAAA-NNNN`, date, libellé, montant, devise, taux BCC, contre-valeur, quatre axes, signataires (fonction), empreintes SHA-256 des pièces | dès la validation (et la seconde signature) |
| Paiement exécuté / contre-passation | référence, date, moyen, compte, montant (négatif pour une contre-passation) | dès l'exécution |
| Recette enregistrée / contre-passation | référence `REC-AAAA-NNNN`, convention, compte, montant, devise, taux | dès l'enregistrement |
| Pièces justificatives | empreinte SHA-256 et métadonnées ; fichier sur demande (à convenir) | avec l'opération |

## 4. Règle de source unique (« saisie une seule fois ») — proposition

| Nature d'opération | Saisie et validation | L'autre système |
|---|---|---|
| Dépenses des projets (engagement → validation → paiement), bourses issues du suivi | **Plateforme** (circuit de la dépense, séparation des tâches) | Le logiciel reçoit l'opération validée et la comptabilise ; il renvoie l'écriture avec `ref_plateforme` (jamais comptée deux fois) |
| Recettes des partenaires | **Plateforme** (preuve jointe, affectation à la convention) | idem |
| Écritures propres à la comptabilité (frais bancaires, paie, amortissements, produits financiers, régularisations, clôture) | **Logiciel d'Achile** | La plateforme les lit et les affiche, sans ressaisie |

**Questions** : cette répartition convient-elle ? Le logiciel peut-il refuser une écriture déjà reçue (même
`ref_plateforme`) pour garantir l'idempotence ?

## 5. Mode d'échange

### 5.1 API (préférée) — proposition à discuter

- `GET /api/v1/ecritures?depuis=<curseur>&limite=500` → `{ ecritures: [...], curseur_suivant }` (curseur opaque,
  ordonné, rejouable) ;
- `GET /api/v1/budgets?depuis=<curseur>` ; `GET /api/v1/comptes` ;
- `GET /api/v1/totaux?date=AAAA-MM-JJ` → par `source` : `encaisse`, `decaisse`, `devise` ;
- `POST /api/v1/operations` (corps : § 3.3 ; en-tête `Idempotency-Key` = référence plateforme + type) →
  `{ id_ecriture, statut }` ; `409` si déjà reçue ;
- `GET /api/v1/sante` → état, version.

Format JSON UTF-8, montants en chaîne décimale au centime (`"1250.00"`), dates ISO 8601, devises ISO 4217.

### 5.2 Échange de fichiers (repli, déjà opérationnel côté plateforme)

CSV séparateur `;`, UTF-8 (BOM accepté), une ligne par écriture, colonnes :

```
id_ecriture;date;journal;compte;compte_contrepartie;libelle;sens;montant;devise;taux_bcc;source;dispositif_projet;ligne_budgetaire;nature;piece;statut;ref_plateforme
```

Excel (`.xlsx`) accepté avec les mêmes en-têtes. Dépôt quotidien dans un dossier SFTP convenu ; un fichier n'est
jamais importé deux fois (empreinte). Sens inverse : fichier des opérations de la plateforme, même format, déposé
chaque jour ou téléchargeable.

## 6. Fréquence

- Lecture : au moins une fois par jour (tâche planifiée), et à la demande du gestionnaire financier.
- Transmission : immédiate à chaque validation si l'API le permet ; sinon reprise quotidienne de toute opération non
  transmise (file de reprise, aucune perte).
- Concordance : rapport quotidien après la synchronisation.

## 7. Sécurité

- **Transport** : HTTPS TLS 1.2 minimum (1.3 de préférence), certificats valides ; pas d'échange en clair.
- **Authentification** : compte de service dédié, jeton ou client OAuth2 *client credentials* à durée limitée ; secrets
  hors code, rotation tous les 90 jours ; option : TLS mutuel.
- **Liste blanche d'adresses IP** dans les deux sens (serveur de la plateforme ↔ serveur du logiciel).
- **Charges signées** : en-tête `X-Signature` = HMAC-SHA256 du corps avec une clé partagée, et horodatage
  (`X-Timestamp`, fenêtre de 5 minutes) contre le rejeu.
- **Moindre privilège** : le compte de la plateforme ne lit que les écritures de l'Incubateur GCL et n'écrit que les
  opérations du circuit ; aucune suppression.
- **Journalisation** : chaque échange est tracé des deux côtés (la plateforme l'inscrit dans son journal chaîné).
- **Données personnelles** (Code du numérique, ordonnance-loi 23/010) : bénéficiaires individuels transmis par
  identifiant interne, jamais affichés aux partenaires.

## 8. Responsabilités en cas d'incident

| Situation | Détection | Responsable | Délai proposé |
|---|---|---|---|
| Logiciel injoignable | synchronisation en échec, alerte sur les tableaux de bord | Achile (rétablissement) ; plateforme (reprise automatique) | rétablissement sous 1 jour ouvré |
| Écart de concordance | rapport quotidien « écart » | gestionnaire financier (analyse) avec Achile | explication sous 2 jours ouvrés |
| Écriture refusée par le logiciel | statut d'échec de la transmission | gestionnaire financier | correction sous 2 jours ouvrés |
| Fichier illisible | import refusé, erreurs ligne par ligne | émetteur du fichier | nouveau fichier sous 1 jour ouvré |
| Incident de sécurité (fuite de clé, accès anormal) | journal, alerte | les deux parties, information du coordonnateur | révocation immédiate des clés |

Contacts techniques et d'astreinte à compléter des deux côtés.

## 9. Questions ouvertes pour Achile

1. Documentation du logiciel : API existante ? formats d'export ? version et hébergement (local, serveur, cloud) ?
2. Quatre axes analytiques : pris en charge nativement ? comment ?
3. Identifiant d'écriture stable et unique ? Les écritures sont-elles modifiables après validation (la plateforme
   suppose que non : correction par contre-passation) ?
4. Taux de change : le logiciel enregistre-t-il le taux BCC du jour par opération ? Source ?
5. Devise de tenue (USD, CDF, les deux) et méthode de conversion.
6. Le logiciel peut-il calculer des totaux par convention (source) à une date donnée ?
7. Pièces justificatives : le logiciel les stocke-t-il ? Faut-il transmettre les fichiers ou seulement leur empreinte ?
8. Budgets : le logiciel les tient-il, avec des versions ?
9. Rapprochement bancaire et Mobile Money (lot 2) : déjà géré dans le logiciel ?
10. Environnement de test disponible avec des données fictives ?
11. Contraintes réseau (adresse fixe, VPN, horaires de maintenance).

## 10. Validation

| Partie | Nom, fonction | Date | Visa |
|---|---|---|---|
| Achile (éditeur du logiciel comptable) | | | |
| Développeur de la plateforme | | | |
| Coordonnateur de l'Incubateur (validation) | | | |
