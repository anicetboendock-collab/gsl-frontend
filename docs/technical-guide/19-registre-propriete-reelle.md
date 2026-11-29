# 19. Registre GCL de la propriété réelle des MPME

Dossier v7.5, Partie F (p. 237-248) et règlement **GCL-RPR-2026-01 v1.1** (octobre 2026, 25 pages,
`docs/contenus/documents-valides/03_PME/`). Le règlement fait foi sur le cahier des charges là où ils
diffèrent. Le Registre est un **outil privé du Programme** : aucun écran, courriel ou page publique ne le
présente comme un « registre officiel », un « registre national » ou un service de l'État.

> **Ne pas ouvrir en production** avant l'adoption du règlement par le Conseil d'Administration et l'avis
> juridique écrit sur la protection des données. `OWNERSHIP_REGISTRY_ENABLED` vaut `false` par défaut en
> production (vrai seulement si `DJANGO_DEBUG` ou `DEMO_FEATURES_ENABLED`). Module fermé : toute route
> répond 404 `REGISTRY_DISABLED`, les tâches planifiées ne font rien, le seed est ignoré, le blocage de
> l'Attestation GCL est inactif (`OWNERSHIP_REGISTRY_ATTESTATION_GATE`, par défaut égal au drapeau).

## 1. Application `backend/ownership_registry`

| Fichier | Rôle |
| --- | --- |
| `models.py` | Modèle de données de la §13 (tables `rpr_*`). |
| `defaults.py` | Annexe 5 (30 rubriques + secteur minier), Annexe 3 (14 signaux + 1 signal calculé), Annexe 2 (pièces), textes de la section I, paramètres. |
| `engine.py` | Calcul pur : graphe, boucles, participations par chemins, trois indicateurs, personnes à déclarer. |
| `controls.py` | Contrôles automatiques par étape, pièces requises, consentements, signaux calculés. |
| `services.py` | Cycle de vie, instruction, décisions, mesures, recours, consultations, transmissions, paramétrage. |
| `access.py` | Drapeau, rôles, MFA, périmètre par dossier, confirmation d'absence de lien. |
| `journal.py` | Journal chaîné en ajout seul (même principe que `finance.journal`). |
| `pieces.py` | Pièces : type réel, neutralisation, antivirus avant stockage, chiffrement ; pièces d'identité à part. |
| `otp.py`, `notify.py` | Code de signature (SMS ou courriel) ; modèles de la §12 envoyés depuis `registre@generationcontenulocal.cd`. |
| `pdf.py`, `bods.py`, `stats.py` | PDF en filigrane, document ARSP, export scellé ; export BODS 0.4 ; statistiques agrégées. |
| `tasks.py` | Celery beat : intégrité du journal (nuit), rappels (6 h), conservation (jour). |

### Modèle de données (§13)

`RegistryCompany` (entreprise, n° de dossier `RPR-AAAA-NNNNN`, lien avec l'entité SME du Parcours MPME, échéances,
suspension, fin de relation) ; `Declaration` (version, nature, statut, issue, section A, réponses Oui/Non,
secteur, indicateurs 1-2-3 figés au dépôt et à la décision, empreinte, signataire) ; `StatusChange` (historique,
base du délai) ; `SectorThreshold` (seuils_art22 historisé : `valid_from` / `valid_to`) ; `ChainEntity`,
`Person`, `Holding` (graphe) ; `OtherControl`, `RelatedFlow`, `EmployeeShareholder`, `Dividend` ; `Piece` ;
`Signature`, `ConsentLink`, `AnnualConfirmation` ; `Instruction`, `ConflictConfirmation`, `SignalCheck`,
`InfoRequest`, `Decision`, `Measure`, `Appeal` ; `ConfidentialityEngagement`, `Consultation` ;
`AuthorityTransmission` ; `DataRightsRequest`, `HabilitationReview`, `ReminderLog`, `RetentionReport` ;
`AgentProfile` (liens déclarés, « sans lien avec les investissements ») ; `TextVersion`, `Parameter`,
`AlertSignal` ; `JournalEntry`, `JournalVerification`.

Migration `0002` : déclencheur `rpr_append_only` sur `rpr_journal` et `rpr_journal_verifications` (UPDATE et
DELETE refusés par la base), chargement des référentiels.

## 2. Rôles et accès (§2, §5.3, §11)

| Rôle | Permissions | Espace |
| --- | --- | --- |
| `SME`, `COMPANY` (représentant légal) | `registry:declare` | `/tableau-de-bord/pme/propriete-reelle`, `/entreprise/propriete-reelle` |
| `PRINCIPAL`, `COMPANY` (donneur d'ordres) | `registry:consult` (MFA) | `/tableau-de-bord/donneur-ordre/propriete-reelle`, `/entreprise/propriete-reelle/consultations` |
| `REGISTRY_AGENT` | `registry:instruct` (MFA) | `/registre` : dossiers affectés seulement |
| `REGISTRY_MANAGER` | `registry:instruct`, `registry:manage` (MFA) | `/registre` : tous les dossiers |
| `APPEALS_COMMITTEE` | `registry:appeal` (MFA) | `/registre/recours` : dossiers en recours seulement |
| Bénéficiaire effectif | aucun compte | `/consentement/<jeton>` (lien à usage unique) |
| Public | - | `/verifier/<code>` : fiche publique (Art. 20) |

- Comptes internes créés par l'administration (attribution de rôle habituelle) ; MFA vérifiée en base à chaque appel.
- Donneurs d'ordres (`PRINCIPAL`, `COMPANY`) : la consultation répond `403 MFA_REQUIRED` tant que la MFA du compte
  n'est pas active. Les pages de consultation affichent alors l'écran d'activation commun de la plateforme
  (`MfaSetupRequired`, `src/components/internal/mfa-gate.tsx` : QR et clé de saisie manuelle), qui appelle
  `POST /auth/mfa/setup` puis `/auth/mfa/verify` ; ces routes n'ont pas de restriction de rôle (test
  `test_consulting_roles_can_activate_mfa_from_the_platform_setup_screen`). L'activation relit la liste et ouvre
  la consultation sans reconnexion.
- **L'ADMIN n'a aucun droit `registry:*`** : pas de super-administrateur métier ; les pièces ne sont pas des
  `documents.Document` (aucun accès transverse). Toute ouverture de dossier, lecture de pièce, export et
  connexion d'un rôle interne est journalisée.
- Comptes de GCL Group SAS : `OWNERSHIP_REGISTRY_GCL_GROUP_DOMAINS` (domaines de messagerie), avec refus de tout rôle interne.
- Avant d'ouvrir un dossier : confirmation d'absence de lien (`POST /registre/dossiers/<id>/absence-de-lien`),
  refusée si un lien déclaré correspond (nom, RCCM, n° de pièce). Affectation bloquée de même ; participation de
  GCL Group SAS → seul un agent « sans lien avec les investissements ».
- Séparation : le Responsable ne valide pas sa propre proposition ; un membre du Comité ne siège pas sur un dossier
  qu'il a instruit ou décidé.

## 3. Déclaration (§3)

Assistant en neuf étapes (7, 7 bis, 7 ter comprises) avec **sauvegarde automatique** (PATCH par section, 1,5 s
après la dernière saisie). Contrôles (`GET …/controles`) : RCCM au format `CD/XXX/RCCM/AA-L-NNNN`, totaux 100 %
± 0,01 (capital et votes) pour l'entreprise et chaque société de la chaîne, branches terminées par des personnes
physiques (Art. 8), boucles refusées avec message explicite, fiche complète de chaque personne à déclarer (Art. 7),
pièce obligatoire si section D « Oui », cohérence des travailleurs actionnaires, dividendes (preuve ou PV), pièces de
l'Annexe 2 adaptées aux réponses.

Signature électronique simple : texte exact affiché, case d'acceptation, code à usage unique (SMS ou courriel ;
`SMS_DEMO_ECHO` le renvoie en démonstration), horodatage, IP, empreinte SHA-256 et version du texte enregistrées.

Destination du code du déclarant (déclaration et confirmation annuelle) : le déclarant est « le représentant
légal de l'entreprise qui signe la déclaration » (règlement, Art. 3) ; l'Annexe 1 exige en section A son « nom,
fonction, téléphone, courriel » et la section I est signée par le « représentant légal de l'entreprise
identifiée en section A ». Aucune disposition ne prévoit un autre numéro : **par SMS, le code part au
`legal_rep_phone` de la déclaration** (normalisé E.164, `kyu.validation.normalize_phone`), sans repli sur le
téléphone du compte ; pour la confirmation annuelle, celui de la déclaration vérifiée. Numéro absent ou invalide :
`409 SIGNATORY_PHONE_MISSING` (« choisissez le courriel ou complétez la section A »). Par courriel, le code part à
l'adresse du compte. L'assistant affiche le numéro masqué (trois derniers chiffres) avant l'envoi.

Envoi du code (`otp.send`) : le délai de renvoi (60 s) et le quota (5 codes par heure) ne sont consommés
qu'après un envoi réussi. Un échec du relais SMTP ou de l'agrégateur SMS répond `503 OTP_SEND_FAILED` (message
en français invitant à réessayer ou à changer de canal) ; le code précédent éventuel reste valable.
L'empreinte du déclarant porte sur toute la déclaration : une modification ultérieure invalide sa signature.
L'empreinte du consentement porte sur le texte et les données de la personne. Le dépôt exige toutes les signatures.

## 4. Calcul (§4 ; règlement Art. 6 et 16, Annexe 4)

Participation = somme sur les chemins du produit des pourcentages, capital et votes séparés ; seuil de
déclaration (5 %, paramètre) appliqué au plus élevé des deux. Indicateur 1 : parts directes des Congolais
personnes physiques et des sociétés immatriculées en RDC détenues à 51 % au moins (par transparence, hors
prête-noms) par des Congolais personnes physiques ; PCR par transparence ; travailleurs (F bis). Jamais
additionnés ; double nationalité dont congolaise comptée et signalée ; prête-noms exclus des trois indicateurs.
Affichage : deux décimales, seuil, écart, mention « Calcul du Programme GCL, sans valeur d'appréciation
administrative ». Secteur minier : « seuil fixé par la législation sectorielle ». Activités multiples : seuil le
plus élevé, sauf choix motivé de la Cellule.

Cas de recette : la structure **réelle** de l'Annexe 4 (Mme A 40 %, Société Y SARL 35 % détenue à 60 % par M. B et
40 % par M. C, M. D 25 %) donne 75,00 % / 61,00 % / 0,00 %, puis 35,00 % / 21,00 % (tests
`test_engine.py` et `test_workflow.py`).

## 5. Instruction, décisions, mesures (§5)

Statuts : Brouillon → Déposé → (Incomplet ↺) → En instruction ⇄ En attente → Proposition → Décision notifiée →
En recours. Issues (Art. 17) : Vérifiée, Vérifiée avec réserves (point et délai obligatoires), En attente,
Non vérifiée, Rejetée. Délai indicatif : **30 jours ouvrés à compter de la recevabilité** (Art. 14), périodes
« En attente » exclues. Grille : 14 signaux de l'Annexe 3 + « travailleurs < 5 % » ; 8 signaux calculés cochés et
proposés (les décocher exige une appréciation) ; « Vérifiée » refusée tant qu'un signal coché est sans appréciation.

Mesures de l'Art. 24 : rappel et changement de statut prononcés directement (motivés, journalisés) ;
**suspension, retrait, exclusion (3 ans au plus) : notification des faits → 15 jours d'observations → décision
motivée** (refus 409 `CONTRADICTORY_PROCEDURE` avant). Le retrait révoque l'Attestation GCL et passe la
déclaration à « Rejetée » ; suspension et retrait informent les donneurs d'ordres ayant consulté le dossier dans
les 12 mois. Recours dans les 15 jours (Art. 25), contre la décision de vérification ou contre une mesure.

## 6. Liens avec la plateforme (§7)

- `pme_followup.services.prepare_dossier` et `decide_dossier` (accordée) appellent
  `ownership_registry.services.assert_attestation_allowed` : 409 `OWNERSHIP_REGISTRY_REQUIRED` sans dossier
  « Vérifiée » ou « Vérifiée avec réserves », ou en cas de suspension / exclusion.
- Décision vérifiée : les bénéficiaires effectifs du moteur d'arbitrage (`arbitrage.BeneficialOwner`, IIAC AC1.1)
  sont remplacés par la liste vérifiée du Registre (participation effective, date de vérification).
- Carte « Propriété réelle » sur le tableau de bord MPME ; fiche publique sur `/verifier/<code>` pour une
  Attestation GCL ; document de préparation ARSP (mention « Préparé à partir du Registre GCL : ne vaut pas
  attestation de l'ARSP »), rien n'est envoyé à l'ARSP.

## 7. Consultation, transmissions, journal, données (§8-11)

Donneur d'ordres : recherche, demande liée à un marché, engagement de confidentialité à chaque nouvelle version
(403 `ENGAGEMENT_REQUIRED` sinon), MPME notifiée à la première lecture, lecture seule, PDF en filigrane d'une seule
MPME, pièces d'identité jamais affichées (type et « vérifiée par la Cellule »), mention « vérification renforcée
effectuée » pour une PPE (Art. 9). Autorités : demande enregistrée avec la pièce reçue, export PDF chiffré, empreinte
SHA-256 et sceau HMAC au journal ; option de discrétion (masquée dans le journal de la MPME).

Pièces : PDF/JPG/PNG, 10 Mo ; antivirus avant stockage ; pièces d'identité sous `registre-identite/` dans
`OWNERSHIP_REGISTRY_IDENTITY_BUCKET` (défaut : compartiment commun) et chiffrées avec
`OWNERSHIP_REGISTRY_IDENTITY_KEY` (défaut : clé dérivée par HKDF, distincte). **À configurer en production : un
compartiment et une clé propres.**

Conservation (Art. 22) : fin de relation enregistrée par le Responsable ; 5 ans après, anonymisation des personnes,
destruction des pièces, rapport au Responsable (`retention_purge`).

## 8. Démonstration

`seed_demo` (si le module est ouvert) crée, avant le Parcours MPME, un dossier fictif marqué EXEMPLE à chaque
statut (Tshikala « Vérifiée », Kayembe « En instruction », Mbuyu « En attente », Kanyama « Brouillon »,
Pêcheries du Lac Tumba = Annexe 4 « Proposition », Lisanga « Déposé », Kasaï « Incomplet », Agro-Mayombe avec
GCL Group SAS « En recours »). Chaque déclaration du seed porte un téléphone fictif du représentant légal en
section A (`+243990000000`) : la signature du seed passe par `services.request_declarant_code` (code SMS en
démonstration) et le brouillon Kanyama peut être signé par SMS dans l'interface. Le donneur d'ordres
`dg@mwinda-metals.demo.cd` n'a pas de MFA : il l'active depuis la page de consultation. Comptes (mot de passe de démonstration, MFA avec secret TOTP connu, comptes fictifs
seulement) :

| Compte | Rôle | Secret TOTP |
| --- | --- | --- |
| registre.agent@gcl.demo.cd | REGISTRY_AGENT (sans lien avec les investissements) | `GCLDEMOREGISTREAGENTAAAAAAAAAAAA` |
| registre.agent2@gcl.demo.cd | REGISTRY_AGENT | `GCLDEMOREGISTREAGENTDEUXAAAAAAAA` |
| registre.responsable@gcl.demo.cd | REGISTRY_MANAGER | `GCLDEMOREGISTRERESPONSABLEAAAAAA` |
| registre.responsable2@gcl.demo.cd | REGISTRY_MANAGER | `GCLDEMOREGISTRERESPONSABLEDEUXAA` |
| registre.comite@gcl.demo.cd | APPEALS_COMMITTEE | `GCLDEMOREGISTRECOMITEAAAAAAAAAAA` |

## 9. Points en attente de la direction (§17)

- Adoption du règlement et avis juridique (cadre de protection des données, formalité préalable éventuelle).
- Texte définitif de l'engagement de confidentialité (texte **provisoire** chargé, version `0.1-provisoire`) et
  validation du libellé de la confirmation annuelle (rédigé d'après l'Art. 12).
- Validation de la table de l'Annexe 5 : le règlement reçu comporte **30** rubriques (le cahier des charges en
  annonce 31) ; « Petits commerces » sans part des travailleurs.
- Écart Annexe 3 : **14** signaux dans le règlement (11 annoncés par le cahier des charges).
- Liste des agents, du Responsable et des trois membres du Comité de recours (dont un extérieur).
- Boîte `registre@generationcontenulocal.cd` à créer ; domaines de messagerie de GCL Group SAS.
- Signature électronique « simple » : le PDF des transmissions est scellé (empreinte + HMAC), pas signé par un
  certificat qualifié.
