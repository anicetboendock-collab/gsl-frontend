# Document d'intégration du Coordonnateur national — consignes de rédaction

## Destinataire et objectif
Ce document s'adresse au **Coordonnateur national** du Programme Génération Contenu Local (GCL). Il
doit pouvoir le lire en entier, comprendre tout le programme, puis en parler n'importe où (ministère,
université, entreprise minière, bailleur, église, presse) et répondre à n'importe quelle question
comme s'il en était le concepteur. La pratique de la plateforme relève du **guide d'utilisation** :
ce document est théorique. Il dit le *pourquoi*, le *quoi* et le *comment* du programme, et non les clics.

## Ton et forme
- Français soigné, phrases claires, vouvoiement (« vous présenterez… »). Le titre de fonction s'écrit
  « le Coordonnateur national ». Aucun pronom genré pour lui : tournures neutres.
- Prose explicative d'abord : chaque notion est définie, justifiée (« pourquoi ce choix ») et reliée aux
  autres. Pas de simple copie de listes : expliquez.
- Chaque chapitre commence par un court chapeau (2-3 phrases) et se termine par :
  - un encadré `> [!retenir]` (« Ce qu'il faut retenir », 3 à 6 puces) ;
  - un encadré `> [!questions]` (« Si l'on vous demande… ») : 4 à 8 questions réellement probables, de
    tout public, y compris des questions difficiles ou critiques, avec la réponse argumentée tirée des
    sources.
- Les autres encadrés possibles : `> [!attention]` pour une règle à ne jamais enfreindre ou une erreur
  fréquente, `> [!chiffre]` pour un chiffre clé.
- Markdown simple uniquement : `#` pour le titre du chapitre (un seul par fichier), `##` et `###`,
  paragraphes, listes, tableaux, gras. Pas de HTML, pas d'image, pas d'emoji.
- Longueur : un chapitre complet fait typiquement 1 500 à 4 000 mots. Soyez exhaustif sur le fond.

## Exactitude (règle absolue)
- **N'inventez rien.** Chiffres, dates, noms, références de documents, articles de loi, montants,
  seuils, délais : uniquement ce que disent les sources. Si une information manque, écrivez-le
  (« à préciser par la direction ») plutôt que de la deviner.
- Après chaque paragraphe ou tableau qui contient un fait précis, ajoutez un commentaire de source
  invisible : `<!-- src: dossier-v7.5 p.123 -->` ou `<!-- src: Synthese_Plan_Strategique p.2 -->`.
  Ces commentaires servent à la relecture et ne s'impriment pas.
- Ordre de priorité si deux sources se contredisent : 1) documents validés du 29 octobre 2026
  (`sources-texte/`), 2) dossier développeur v7.5 du 30 octobre 2026, 3) module Foi et Prospérité,
  4) documents plus anciens. Notez **chaque contradiction** trouvée dans
  `docs/onboarding-coordinateur/contradictions-<votre-lot>.md` (source A, source B, ce que vous avez retenu).
- Terminologie : « MPME » (micro, petites et moyennes entreprises), sauf dans les citations de lois
  qui disent « PME » et dans les noms officiels de documents. Jamais « Jury Souverain », jamais
  « sPME », jamais « 13 guichets » (il y a 12 guichets sectoriels et le Guichet international).
- YouthConnekt et le PNUD ne sont cités que dans le chapitre sur l'histoire du programme
  (« Notre histoire : les acquis de YouthConnekt RDC »).
- Les montants : ce document est interne. Vous pouvez donner les montants des sources (budget,
  plan stratégique). Précisez toutefois que, depuis la note GCL-SITE-2026-11-TRA (décisions de la
  Coordination Générale du 12 novembre 2026), aucun montant du budget n'est publié sur le site, pas même
  un graphique : le budget prévisionnel, sa répartition et les documents chiffrés sont dans l'espace
  partenaire, réservés aux donateurs, partenaires et autorités validés par la Coordination Générale.
  Présentez ces montants comme des besoins à financer, jamais comme des fonds disponibles.
- Organes : « Conseil d'Administration » (de l'Incubateur) et « Coordination Générale » (du Programme),
  jamais d'autre appellation. Le Programme « atteste » et fait « vérifier » ; il ne « certifie » rien (sauf
  à parler des normes ISO détenues par les entreprises). Jamais « régulateur » pour le Programme.
- Sources des mises à jour du 13 novembre 2026 : `docs/contenus/mises-a-jour-2026-11-13/txt/` (notes
  GCL-SITE-2026-11-COR, -TRA et -SM, spécifications LSO et classeurs, appels Elle Fournit et Conférence
  Foi et Prospérité, TDR du Prix du Bon Berger) et `docs/livrables/fonctions-plateforme-2026-11-25.md`
  (ce qui est réellement ouvert en production). Les textes « attendus » des notes COR et TRA priment sur
  les documents plus anciens.
- Sources des mises à jour du 19 novembre 2026 : `docs/contenus/mises-a-jour-2026-11-19/txt/` (note au développeur
  « Parcours Elle Fournit 2027 » GCL-SITE-2026-11-EF, contenus des pages Carrières GCL-SITE-2026-11-CAR et Santé mentale
  GCL-SITE-2026-11-SM, formulaire GCL-EF-FORM-2026-01, affiche trilingue) et le code du commit `e1f1b88`. Pour le
  parcours Elle Fournit, la note GCL-SITE-2026-11-EF prime sur l'appel GCL-EF-2027-AC et le modèle GCL-EF-2027-FC du
  13 novembre (écarts dans `contradictions-lot7.md`). Ne citez jamais l'adresse interne de l'animatrice Elle Fournit,
  que la note interdit d'afficher. Adresse de référence du site : www.generationcontenulocal.cd. Messagerie : le
  courrier entrant du domaine fonctionne, l'envoi des courriels automatiques depuis le serveur reste bloqué.
- Sources des mises à jour du 23 novembre 2026 : `docs/contenus/mises-a-jour-2026-11-23/txt/` (note au développeur
  « Réserve des ingénieurs et documents du Guichet Brevets » GCL-SITE-2026-11-RIT, note au développeur « Module
  Documents » GCL-SITE-2026-11-DOC, Pack Bienvenue GCL-GBC-2026-01 et ses versions, note « Le transfert de technologie
  expliqué » GCL-GBC-2026-04, lettres d'accompagnement GCL-GBC-2026-03, note de cadrage, appel et modèle de lettre de la
  Réserve GCL-RIT-2026-01 à -03, politiques GCL-ARC-2026-01 et GCL-PDS-2026-01 v2.0) et le code du commit `234faf2`.
  Écarts dans `contradictions-lot8.md`. La Note technique GCL-NT-2026-01 est de nouveau publique depuis le 23 novembre
  2026 (décision du propriétaire). Les inscriptions à la Réserve ouvrent le 30 novembre 2026 ; seule l'inscription est
  en place, le circuit de vérification est prévu pour le 15 janvier 2027.

## Sources disponibles (lisez ce qui concerne votre lot, en entier)
- `docs/contenus/dossier-v7.5.txt` : dossier développeur v7.5, 248 pages, repères « Page N / 248 ».
  Partie A : présentation, Partie B : site public (fiche par page, très riche sur le programme),
  Partie C : plateforme et tableaux de bord, Parties D/E : technique, Partie F : Registre de la
  propriété réelle. Le texte des pages publiques (Partie B) est la meilleure description du programme.
- `docs/onboarding-coordinateur/sources-texte/*.txt` : texte des 50 documents validés (plan
  stratégique, manuels, chartes, politiques, notes méthodologiques, TDR des 12 guichets, appels du
  Guichet international, formulaires) et de l'Assistant plan d'affaires.
- `docs/contenus/pack-v7.5/foi-rar/Module_Foi_et_Prosperite/*.md` : module Foi et Prospérité.
- `docs/contenus/pack-v7.5/lisez-moi.txt` : mises à jour du 22 au 30 octobre 2026.
- `docs/contenus/decisions-v3.1.md` et `docs/contenus/comparatif-v3.1-v7.5.md` : décisions de la direction.
- `docs/contenus/fiches-octobre-2026/*.txt` : fiches d'enregistrement et Guichet Co-Research.

## Plan du document (un fichier par chapitre dans `docs/onboarding-coordinateur/chapitres/`)
| Fichier | Chapitre | Lot |
|---|---|---|
| `01-essentiel.md` | Le programme en un coup d'œil : définition en une phrase, en une minute, en cinq minutes ; chiffres clés ; ce que GCL n'est pas | 1 |
| `02-contexte-cadre-legal.md` | Pourquoi ce programme : le problème du contenu local en RDC, Lois 26/017 et 26/018 (articles), PNSD 2024-2028, Plan directeur d'industrialisation, accords de coopération, Debout Jeunes Congolais, 8 ODD, Congo 2052 / Agenda 2035, notre histoire (YouthConnekt) | 1 |
| `03-vision-strategie.md` | Vision, mission, valeurs, théorie du changement, Plan stratégique 2027-2031 (axes, objectifs, cibles chiffrées), note « Combien d'emplois à l'horizon 2052 ? » | 1 |
| `04-gouvernance.md` | Structures : Incubateur GCL (IGCL-ASBL), GCL Group SAS, Conseil d'administration et président, Collège des Parrains (charte), Jury Spécial, cellules Éthique et Équité, anticorruption, écoute ; rôles et circuits de décision ; contacts officiels | 1 |
| `05-etudiants-chercheurs.md` | Étudiants et jeunes chercheurs : parcours de 24 mois, mémoire-projet d'entreprise, méthodologie, TRL et DTI, guides, règles de participation, bourses, Campus Tour, Bootcamps, soutien et écoute | 2 |
| `06-encadreurs-laboratoires.md` | Encadreurs, universités, laboratoires, centres de recherche : rôle, manuel du référent scientifique, charte d'intégrité académique, règlement de la propriété intellectuelle, conventions D1/D2, Academic Mentor of the Year | 2 |
| `07-mpme-startup.md` | MPME et start-up : Parcours MPME, diagnostic IVP-MPME (grille v4, classes A/B/C/D), audit, Attestation GCL, Label GCL, Registre de la propriété réelle (règlement RPR), Cash-Flow Direct côté MPME, outils (baromètre, fiche environnement-qualité) | 2 |
| `08-entreprises-donneurs-ordre.md` | Entreprises et donneurs d'ordre : obligations de contenu local, guide de conformité, commande ferme (formule IVP), Pack Maturité 2027 (5 piliers), ISF, IIAC, calculateurs TCO, budget RSE et convention tripartite, Cash-Flow Direct côté donneur d'ordre, tuteurs en entreprise, offre de services | 3 |
| `09-guichets.md` | Les 12 guichets sectoriels (sigle, secteur, objet de chaque TDR) et le Guichet international (appel aux détenteurs de technologies, dépôt de verrous, binôme Co-Research, NMVF, Hub ; depuis le 23 novembre 2026, Guichet Brevets Clé en Main et Réserve des ingénieurs du transfert technologique) | 3 |
| `10-investisseurs-financement.md` | Investisseurs, bailleurs, Cash-Flow Direct (mécanisme complet, ouverture le 31 décembre 2027), IS-Santé et contributeurs, partenaires et sponsors, Pack Sponsoring | 3 |
| `11-foi-prosperite.md` | Foi et Prospérité : Dimanche, Vendredi, Sabbat du Contenu Local ; communautés, Ambassadeurs ; parcours du fidèle ; levées de fonds ; règles (GCL ne détient jamais les fonds) ; 24 mois d'accompagnement ; Prix du Bon Berger ; kit ; Assistant plan d'affaires (8 étapes, 10 000 – 25 000 USD, 27 métiers) | 4 |
| `12-institutions-particuliers-parrains.md` | Institutions (autorités, acheteurs publics), Particuliers, Parrains, Détenteurs de technologie, Régulateur, Auditeurs, Brigades : qui ils sont, ce que le programme leur apporte, ce qu'il attend d'eux | 4 |
| `13-ethique-conformite.md` | Politiques : anticorruption et prête-noms, tolérance zéro harcèlement, environnement ; protection des données ; registre unique des plaintes et « Signaler » ; écoute et soutien psychologique ; protocole de transparence financière | 4 |
| `14-impact-transparence.md` | Budget et transparence (PTF), dispositif de mesure d'impact (DMI v1.2 : indicateurs, outils, circuit des données, 26 provinces, droits d'accès, décisions du 29 octobre), redevabilité, rapports | 4 |
| `15-plateforme.md` | La plateforme numérique vue par le Coordonnateur : site public (pages et rôle), 9+ profils et leurs tableaux de bord, documents officiels (QR, Code 128, vérification), sécurité (MFA, chiffrement, journaux), KYU, ce que fait l'administration ; renvoi au guide d'utilisation pour la pratique | 4 |
| `16-calendrier.md` | Calendrier et jalons : 2026, 2027 (dont 31 décembre 2027 Cash-Flow Direct), 2027-2031, 2035, 2052 ; événements récurrents (agenda, forums, Campus Tour, levées de fonds trimestrielles) | 1 |
| `17-questions-difficiles.md` | 40 questions difficiles (45 depuis la mise à jour du 13 novembre 2026, 47 depuis celle du 14 novembre, 51 depuis celle du 19 novembre, 55 depuis celle du 23 novembre) ou critiques et leurs réponses (financement, légitimité, conflits d'intérêts, argent des églises, données personnelles, différence avec l'ARSP, pourquoi pas une ONG classique, risques, etc.) | 1 (à rédiger en DERNIER, après lecture des autres chapitres disponibles) |
| `18-glossaire-references.md` | Glossaire de tous les sigles et termes ; liste des documents de référence (titre, référence, accès) ; contacts | 1 |
