-- =====================================================================
-- Module « Foi et Prospérité » (Dimanche, Vendredi et Sabbat du Contenu Local) — Modèle de données
-- PostgreSQL 14+ — Pack développeur du site GCL — 2026-10-26 20h26
-- « eglise » = toute communauté de foi partenaire ; « dimanche » = tout jour de rendez-vous
-- Tables existantes supposées : utilisateur(id), attestation(id)
-- Adapter les noms aux tables réelles du pack.
-- =====================================================================

CREATE SCHEMA IF NOT EXISTS dcl;
SET search_path TO dcl, public;

-- ---------- Types énumérés ----------
CREATE TYPE tradition AS ENUM ('CHRETIEN_DIMANCHE','MUSULMAN_VENDREDI','ADVENTISTE_SABBAT');

-- Jour ISO du culte selon la tradition (7 = dimanche, 5 = vendredi, 6 = samedi)
CREATE FUNCTION jour_culte(t tradition) RETURNS int IMMUTABLE LANGUAGE sql AS $$
  SELECT CASE t WHEN 'CHRETIEN_DIMANCHE' THEN 7 WHEN 'MUSULMAN_VENDREDI' THEN 5 ELSE 6 END $$;

CREATE TYPE statut_eglise AS ENUM ('EN_ATTENTE','ACTIVE','SUSPENDUE','RETIREE');
CREATE TYPE role_eglise AS ENUM ('PASTEUR','AMBASSADEUR','REFERENT','TRESORIER','COMPTEUR_EXTERNE');
CREATE TYPE responsabilite_eglise AS ENUM ('MEMBRE_SIMPLE','RESPONSABLE_DEPARTEMENT','COMITE_CONSEIL','SERVITEUR_OUVRIER','RESPONSABLE_RELIGIEUX_ADJOINT','AUTRE');
CREATE TYPE statut_projet AS ENUM (
  'BROUILLON','ATTENTE_COMMUNAUTE','SOUMIS','EN_ETUDE','EN_STRUCTURATION','VALIDE','A_RETRAVAILLER',
  'ENVOYE_EGLISE','EN_COLLECTE','FINANCE','PARTIELLEMENT_FINANCE',
  'EN_ACCOMPAGNEMENT','MATURE','ABANDONNE');
CREATE TYPE type_dimanche AS ENUM ('MENSUEL','LEVEE_FONDS');
CREATE TYPE canal_don AS ENUM ('ESPECES','MOBILE_MONEY','VIREMENT');
CREATE TYPE devise AS ENUM ('USD','CDF');
CREATE TYPE code_jalon AS ENUM ('M3','M6','M12','M18','M24');
CREATE TYPE statut_tranche AS ENUM ('PREVUE','DEBLOCABLE','VERSEE','ANNULEE');
CREATE TYPE statut_demande AS ENUM ('EN_ATTENTE','RECOMMANDE','REFUSE','ESCALADE','CLOS');

-- ---------- Communautés de foi partenaires (compte « Foi et Prospérité ») ----------
CREATE TABLE eglise (
  id               BIGSERIAL PRIMARY KEY,
  tradition        tradition NOT NULL,     -- sous-entrée : Dimanche, Vendredi ou Sabbat du Contenu Local
  nom              TEXT NOT NULL,
  denomination     TEXT NOT NULL,
  activites_exclues TEXT[] NOT NULL DEFAULT '{}',
  ville            TEXT NOT NULL,
  commune          TEXT,
  adresse          TEXT,
  telephone        TEXT,
  courriel         TEXT,
  fuseau_horaire   TEXT NOT NULL DEFAULT 'Africa/Kinshasa',
  fonds_banque     TEXT,          -- intitulé du compte « Fonds des Bâtisseurs »
  fonds_mobile_ref TEXT,          -- référence marchand Mobile Money du Fonds
  code_eglise      TEXT UNIQUE,            -- ex. FP-DIM-KIN-0042, attribué à l'activation
  code_eglise_maj_le TIMESTAMPTZ,
  statut           statut_eglise NOT NULL DEFAULT 'EN_ATTENTE',
  active_le        TIMESTAMPTZ,
  active_par       BIGINT REFERENCES public.utilisateur(id),
  cree_le          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE eglise_membre_role (
  eglise_id      BIGINT NOT NULL REFERENCES eglise(id),
  utilisateur_id BIGINT NOT NULL REFERENCES public.utilisateur(id),
  role           role_eglise NOT NULL,
  depuis         DATE NOT NULL DEFAULT current_date,
  designe_par    BIGINT REFERENCES public.utilisateur(id),   -- pasteur, pour un AMBASSADEUR
  rang           TEXT CHECK (rang IN ('TITULAIRE','SUPPLEANT')), -- pour un AMBASSADEUR
  revoque_le     TIMESTAMPTZ,
  PRIMARY KEY (eglise_id, utilisateur_id, role)
);

-- Départements / ministères proposés, par tradition (paramétrable par GCL)
CREATE TABLE departement_ref (
  id         SERIAL PRIMARY KEY,
  tradition  tradition NOT NULL,
  libelle    TEXT NOT NULL,
  actif      BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (tradition, libelle)
);

-- Communauté déclarée à l'inscription (libre, sans code ni validation)
CREATE TABLE declaration_communaute (
  id                  BIGSERIAL PRIMARY KEY,
  utilisateur_id      BIGINT NOT NULL REFERENCES public.utilisateur(id),
  tradition           tradition NOT NULL,
  eglise_id           BIGINT REFERENCES eglise(id),   -- NULL = communauté pas encore partenaire
  eglise_non_partenaire TEXT,                         -- nom saisi si la communauté n'est pas partenaire
  telephone_confirme  BOOLEAN NOT NULL CHECK (telephone_confirme),
  membre_depuis_annee SMALLINT,
  responsabilite      responsabilite_eglise NOT NULL,
  responsabilite_autre TEXT,
  profession          TEXT,
  consentement_donnees BOOLEAN NOT NULL CHECK (consentement_donnees),
  declaree_le         TIMESTAMPTZ NOT NULL DEFAULT now(),
  jusqu_au            TIMESTAMPTZ,
  CHECK (eglise_id IS NOT NULL OR eglise_non_partenaire IS NOT NULL)
);
CREATE UNIQUE INDEX declaration_une_active ON declaration_communaute (utilisateur_id) WHERE jusqu_au IS NULL;
CREATE INDEX ON declaration_communaute (eglise_id) WHERE jusqu_au IS NULL;

CREATE TABLE declaration_departement (
  declaration_id BIGINT NOT NULL REFERENCES declaration_communaute(id),
  departement_id INT NOT NULL REFERENCES departement_ref(id),
  PRIMARY KEY (declaration_id, departement_id)
);

-- Demande de validation de la qualité de membre, créée au dépôt d'un projet avec le code de l'Église
CREATE TABLE demande_adhesion (
  id                  BIGSERIAL PRIMARY KEY,
  utilisateur_id      BIGINT NOT NULL REFERENCES public.utilisateur(id),
  eglise_id           BIGINT NOT NULL REFERENCES eglise(id),
  declaration_id      BIGINT NOT NULL REFERENCES declaration_communaute(id),
  projet_id           BIGINT NOT NULL,           -- projet déposé (clé étrangère ajoutée après la table projet)
  code_saisi          TEXT NOT NULL,
  statut              statut_demande NOT NULL DEFAULT 'EN_ATTENTE',
  soumise_le          TIMESTAMPTZ NOT NULL DEFAULT now(),
  echeance_le         TIMESTAMPTZ NOT NULL,      -- soumise_le + 5 jours
  decide_par          BIGINT REFERENCES public.utilisateur(id),
  decide_role         role_eglise CHECK (decide_role IN ('PASTEUR','AMBASSADEUR')),
  decide_le           TIMESTAMPTZ,
  motif_refus         TEXT,
  lettre_pdf_url      TEXT,                      -- lettre de recommandation signée (facultative)
  CHECK (decide_par IS NULL OR decide_par <> utilisateur_id)   -- on ne se valide pas soi-même
);
CREATE INDEX ON demande_adhesion (eglise_id, statut);
-- Une seule demande en attente par fidèle et par Église
CREATE UNIQUE INDEX demande_une_en_attente ON demande_adhesion (utilisateur_id, eglise_id) WHERE statut = 'EN_ATTENTE';

-- Membre validé : créé à la validation de la demande (statut RECOMMANDE)
CREATE TABLE fidele_eglise (
  id             BIGSERIAL PRIMARY KEY,
  utilisateur_id BIGINT NOT NULL REFERENCES public.utilisateur(id),
  eglise_id      BIGINT NOT NULL REFERENCES eglise(id),
  demande_id     BIGINT NOT NULL UNIQUE REFERENCES demande_adhesion(id),
  depuis         TIMESTAMPTZ NOT NULL DEFAULT now(),
  jusqu_au       TIMESTAMPTZ,                  -- clos en cas de changement d'Église ou de retrait
  motif_fin      TEXT
);
-- Un seul rattachement validé actif par fidèle
CREATE UNIQUE INDEX fidele_un_rattachement_actif ON fidele_eglise (utilisateur_id) WHERE jusqu_au IS NULL;

-- Journal des décisions (traçabilité des recommandations et des actions de l'Ambassadeur)
CREATE TABLE journal_eglise (
  id          BIGSERIAL PRIMARY KEY,
  eglise_id   BIGINT NOT NULL REFERENCES eglise(id),
  auteur_id   BIGINT NOT NULL REFERENCES public.utilisateur(id),
  auteur_role role_eglise NOT NULL,
  action      TEXT NOT NULL,       -- RECOMMANDATION, REFUS, CODE_RENOUVELE, AMBASSADEUR_DESIGNE, RETRAIT...
  objet_id    BIGINT,
  le          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tentatives de saisie de code (anti-abus)
CREATE TABLE code_tentative (
  id             BIGSERIAL PRIMARY KEY,
  utilisateur_id BIGINT REFERENCES public.utilisateur(id),
  ip             INET,
  appareil       TEXT,
  reussie        BOOLEAN NOT NULL,
  le             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Projets de fidèles ----------
CREATE TABLE projet (
  id                 BIGSERIAL PRIMARY KEY,
  porteur_id         BIGINT NOT NULL REFERENCES public.utilisateur(id),
  eglise_id          BIGINT NOT NULL REFERENCES eglise(id),
  titre              TEXT NOT NULL,
  secteur            TEXT,
  marche_vise        TEXT,
  description        TEXT,
  porteur_femme      BOOLEAN,
  porteur_jeune      BOOLEAN,            -- selon la définition retenue par le Programme
  besoin_estime_usd  NUMERIC(14,2),
  montant_cible_usd  NUMERIC(14,2),      -- fixé par GCL à la validation
  reference_collecte TEXT UNIQUE,        -- ex. DCL-KIN-CMP-2027T1-004
  trimestre_collecte TEXT,               -- ex. 2027T1
  statut             statut_projet NOT NULL DEFAULT 'BROUILLON',
  soumis_le          TIMESTAMPTZ,
  valide_le          TIMESTAMPTZ,
  envoye_eglise_le   TIMESTAMPTZ,
  finance_le         TIMESTAMPTZ,
  mature_le          TIMESTAMPTZ,
  cree_le            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON projet (eglise_id, statut);

-- Historique des statuts (traçabilité)
CREATE TABLE projet_statut_historique (
  id         BIGSERIAL PRIMARY KEY,
  projet_id  BIGINT NOT NULL REFERENCES projet(id),
  de         statut_projet,
  vers       statut_projet NOT NULL,
  par        BIGINT REFERENCES public.utilisateur(id),
  motif      TEXT,
  le         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Étude et avis GCL
CREATE TABLE projet_avis_gcl (
  id               BIGSERIAL PRIMARY KEY,
  projet_id        BIGINT NOT NULL REFERENCES projet(id),
  viabilite        TEXT,
  marche           TEXT,
  conformite_loi   TEXT,
  absence_prete_nom BOOLEAN NOT NULL,
  decision         TEXT NOT NULL CHECK (decision IN ('VALIDE','A_RETRAVAILLER')),
  commentaire      TEXT,
  redige_par       BIGINT NOT NULL REFERENCES public.utilisateur(id),
  le               TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Plan de financement : postes budgétaires
CREATE TABLE projet_poste_budget (
  id          BIGSERIAL PRIMARY KEY,
  projet_id   BIGINT NOT NULL REFERENCES projet(id),
  libelle     TEXT NOT NULL,
  montant_usd NUMERIC(14,2) NOT NULL CHECK (montant_usd >= 0)
);

-- ---------- Calendrier des Dimanches ----------
CREATE TABLE dimanche (
  id            BIGSERIAL PRIMARY KEY,
  date_dimanche DATE NOT NULL,           -- date du rendez-vous (dimanche, vendredi ou samedi)
  tradition     tradition NOT NULL,
  type          type_dimanche NOT NULL,
  eglise_hote_id BIGINT REFERENCES eglise(id),  -- NULL pour LEVEE_FONDS (toutes les Églises)
  theme         TEXT,
  mois_cycle    SMALLINT CHECK (mois_cycle BETWEEN 1 AND 12),
  trimestre     TEXT,                            -- ex. 2027T1 (LEVEE_FONDS)
  cloture_soumissions DATE,                      -- LEVEE_FONDS : date - 21 jours
  report_dimanche BOOLEAN NOT NULL DEFAULT false, -- ADVENTISTE_SABBAT reporté au lendemain
  CHECK (extract(isodow FROM date_dimanche) = jour_culte(tradition)
         OR (report_dimanche AND tradition = 'ADVENTISTE_SABBAT' AND extract(isodow FROM date_dimanche) = 7))
);
CREATE UNIQUE INDEX ON dimanche (date_dimanche, tradition, type);

-- Présence à la Session (QR code)
CREATE TABLE presence_session (
  dimanche_id    BIGINT NOT NULL REFERENCES dimanche(id),
  eglise_id      BIGINT NOT NULL REFERENCES eglise(id),
  utilisateur_id BIGINT NOT NULL REFERENCES public.utilisateur(id),
  scanne_le      TIMESTAMPTZ NOT NULL DEFAULT now(),
  inscrit_sur_place BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (dimanche_id, eglise_id, utilisateur_id)
);

-- ---------- Collecte et comptage ----------
CREATE TABLE pv_comptage (
  id            BIGSERIAL PRIMARY KEY,
  dimanche_id   BIGINT NOT NULL REFERENCES dimanche(id),
  eglise_id     BIGINT NOT NULL REFERENCES eglise(id),
  saisi_par     BIGINT NOT NULL REFERENCES public.utilisateur(id),
  saisi_le      TIMESTAMPTZ NOT NULL DEFAULT now(),
  verrouille_le TIMESTAMPTZ,        -- rempli quand 3 signatures dont 1 externe
  rectifie_pv_id BIGINT REFERENCES pv_comptage(id),
  motif_rectification TEXT
);

CREATE TABLE pv_comptage_ligne (
  pv_id      BIGINT NOT NULL REFERENCES pv_comptage(id),
  projet_id  BIGINT NOT NULL REFERENCES projet(id),
  devise     devise NOT NULL,
  montant    NUMERIC(14,2) NOT NULL CHECK (montant >= 0),
  PRIMARY KEY (pv_id, projet_id, devise)
);

CREATE TABLE pv_comptage_signature (
  pv_id          BIGINT NOT NULL REFERENCES pv_comptage(id),
  utilisateur_id BIGINT NOT NULL REFERENCES public.utilisateur(id),
  externe        BOOLEAN NOT NULL,
  signe_le       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (pv_id, utilisateur_id)
);

-- Dons hors espèces (Mobile Money, virement)
CREATE TABLE don (
  id              BIGSERIAL PRIMARY KEY,
  projet_id       BIGINT NOT NULL REFERENCES projet(id),
  canal           canal_don NOT NULL CHECK (canal <> 'ESPECES'),
  devise          devise NOT NULL,
  montant         NUMERIC(14,2) NOT NULL CHECK (montant > 0),
  reference_operateur TEXT,
  donateur_nom    TEXT,
  donateur_contact TEXT,
  affichage_nom_autorise BOOLEAN NOT NULL DEFAULT false,
  recu_demande    BOOLEAN NOT NULL DEFAULT false,
  recu_le         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Accompagnement : jalons et tranches ----------
CREATE TABLE jalon (
  id          BIGSERIAL PRIMARY KEY,
  projet_id   BIGINT NOT NULL REFERENCES projet(id),
  code        code_jalon NOT NULL,
  echeance    DATE NOT NULL,
  atteste_le  TIMESTAMPTZ,
  atteste_par BIGINT REFERENCES public.utilisateur(id),   -- équipe GCL
  piece_url   TEXT,
  attestation_gcl_id BIGINT REFERENCES public.attestation(id), -- pour M12
  commentaire TEXT,
  UNIQUE (projet_id, code)
);

CREATE TABLE tranche (
  id            BIGSERIAL PRIMARY KEY,
  projet_id     BIGINT NOT NULL REFERENCES projet(id),
  rang          SMALLINT NOT NULL,
  montant_usd   NUMERIC(14,2) NOT NULL CHECK (montant_usd > 0),
  jalon_requis_id BIGINT REFERENCES jalon(id),   -- NULL pour la 1re tranche
  beneficiaire_paiement TEXT NOT NULL,           -- porteur ou fournisseur
  statut        statut_tranche NOT NULL DEFAULT 'PREVUE',
  signe_pasteur_le   TIMESTAMPTZ,
  signe_tresorier_le TIMESTAMPTZ,
  versee_le     TIMESTAMPTZ,
  UNIQUE (projet_id, rang),
  CHECK (statut <> 'VERSEE' OR (signe_pasteur_le IS NOT NULL AND signe_tresorier_le IS NOT NULL))
);

-- Emplois déclarés (pour le Prix)
CREATE TABLE emploi_declare (
  projet_id  BIGINT NOT NULL REFERENCES projet(id),
  periode    DATE NOT NULL,          -- premier jour du trimestre
  emplois    INTEGER NOT NULL CHECK (emplois >= 0),
  PRIMARY KEY (projet_id, periode)
);

-- ---------- Rapports et Prix ----------
CREATE TABLE rapport_trimestriel (
  id          BIGSERIAL PRIMARY KEY,
  eglise_id   BIGINT NOT NULL REFERENCES eglise(id),
  trimestre   TEXT NOT NULL,
  genere_le   TIMESTAMPTZ NOT NULL DEFAULT now(),
  affiche_le  TIMESTAMPTZ,          -- confirmé par le pasteur
  fichier_url TEXT,
  UNIQUE (eglise_id, trimestre)
);

-- Règle du Prix du Bon Berger par édition (un classement par sous-entrée)
CREATE TABLE parametre_prix (
  edition       SMALLINT PRIMARY KEY,          -- 2027, 2028...
  critere       TEXT NOT NULL CHECK (critere IN ('FIDELES_INSCRITS','ENTREPRISES_CREEES')),
  date_arret    TIMESTAMPTZ NOT NULL,
  seuil_sondage NUMERIC(4,2) NOT NULL DEFAULT 0.10  -- part maximale de cas non confirmés
);
INSERT INTO parametre_prix VALUES
 (2027,'FIDELES_INSCRITS','2027-06-30 23:59:00+01',0.10),
 (2028,'ENTREPRISES_CREEES','2028-06-30 23:59:00+01',0.10);

CREATE TABLE parametre_module (
  cle    TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
);
INSERT INTO parametre_module VALUES
 ('delai_cloture_jours','21'),
 ('delai_publication_jours','7'),
 ('delai_signature_pv_heures','48'),
 ('option_participation_capital','false'),
 ('option_abondement','false'),
 ('sabbat_horaire','APRES_COUCHER_SOLEIL'),
 ('delai_recommandation_jours','5'),
 ('relance_recommandation_jours','3'),
 ('ambassadeurs_max','2'),
 ('code_essais_max','5'),   -- ou 'DIMANCHE' (à valider avec les responsables adventistes)
 ('nom_prix','Prix du Bon Berger du Contenu Local');

-- ---------- Vues utiles ----------
-- Montant réuni par projet (USD ; conversion CDF à brancher sur la table des taux du pack)
CREATE VIEW v_montant_reuni AS
SELECT p.id AS projet_id,
       COALESCE((SELECT sum(l.montant) FROM pv_comptage_ligne l
                 JOIN pv_comptage pv ON pv.id = l.pv_id
                 WHERE l.projet_id = p.id AND l.devise = 'USD' AND pv.verrouille_le IS NOT NULL),0)
     + COALESCE((SELECT sum(d.montant) FROM don d
                 WHERE d.projet_id = p.id AND d.devise = 'USD'),0) AS reuni_usd
FROM projet p;

-- Indicateurs bruts par Église (base du score Bon Berger)
CREATE VIEW v_indicateurs_eglise AS
SELECT e.id AS eglise_id,
  (SELECT count(*) FROM fidele_eglise f WHERE f.eglise_id = e.id AND f.jusqu_au IS NULL) AS membres_valides,
  (SELECT count(*) FROM projet p WHERE p.eglise_id = e.id
     AND p.statut NOT IN ('BROUILLON','ATTENTE_COMMUNAUTE','SOUMIS','EN_ETUDE','EN_STRUCTURATION','A_RETRAVAILLER','ABANDONNE')) AS projets_valides,
  (SELECT count(*) FROM projet p WHERE p.eglise_id = e.id
     AND p.statut IN ('FINANCE','EN_ACCOMPAGNEMENT','MATURE')) AS projets_finances,
  (SELECT count(*) FROM projet p WHERE p.eglise_id = e.id AND p.statut = 'MATURE') AS projets_matures
FROM eglise e WHERE e.statut = 'ACTIVE';

-- Classement 2027 : fidèles inscrits et validés par la communauté au dépôt d'un projet
CREATE VIEW v_prix_fideles_inscrits AS
SELECT e.tradition, e.id AS eglise_id, count(f.id) AS valeur
FROM eglise e
LEFT JOIN fidele_eglise f ON f.eglise_id = e.id AND f.jusqu_au IS NULL
LEFT JOIN demande_adhesion d ON d.id = f.demande_id AND d.statut = 'RECOMMANDE'
WHERE e.statut = 'ACTIVE' AND (f.id IS NULL OR d.id IS NOT NULL)
GROUP BY e.tradition, e.id;

-- Classement 2028 : entreprises créées (jalon M3 attesté, entreprise financée par la communauté, toujours active)
CREATE VIEW v_prix_entreprises_creees AS
SELECT e.tradition, e.id AS eglise_id, count(DISTINCT p.id) AS valeur
FROM eglise e
LEFT JOIN projet p ON p.eglise_id = e.id
  AND p.statut IN ('FINANCE','EN_ACCOMPAGNEMENT','MATURE')
  AND EXISTS (SELECT 1 FROM jalon j WHERE j.projet_id = p.id AND j.code = 'M3' AND j.atteste_le IS NOT NULL)
WHERE e.statut = 'ACTIVE'
GROUP BY e.tradition, e.id;

-- ---------- Kit Foi et Prospérité (bibliothèque de ressources) ----------
CREATE TYPE categorie_ressource AS ENUM ('KIT_COMMUN','MODELE','GUIDE_MENSUEL');
CREATE TYPE statut_ressource AS ENUM ('BROUILLON','A_VALIDER','VALIDE','ARCHIVE');

CREATE TABLE ressource_kit (
  id              BIGSERIAL PRIMARY KEY,
  code            TEXT NOT NULL,              -- ex. KC-04, MOD-PV, GM-VEN-07
  version         SMALLINT NOT NULL DEFAULT 1,
  categorie       categorie_ressource NOT NULL,
  tradition       tradition,                  -- NULL = commun aux trois traditions
  mois_cycle      SMALLINT CHECK (mois_cycle BETWEEN 1 AND 12),
  titre           TEXT NOT NULL,
  references_txt  TEXT,                       -- textes bibliques ou références coraniques / hadiths
  idee_centrale   TEXT,                       -- affichée au fidèle
  theme_session   TEXT,                       -- focus loi et Programme GCL
  contenu_md      TEXT NOT NULL,              -- contenu complet (Markdown)
  fichier_pdf_url TEXT,
  statut          statut_ressource NOT NULL DEFAULT 'BROUILLON',
  valide_par      BIGINT REFERENCES public.utilisateur(id),
  valide_le       TIMESTAMPTZ,
  validation_religieuse BOOLEAN NOT NULL DEFAULT false, -- exigée pour les guides du Vendredi
  cree_le         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (code, version),
  CHECK ((categorie = 'GUIDE_MENSUEL') = (mois_cycle IS NOT NULL AND tradition IS NOT NULL)),
  CHECK (statut <> 'VALIDE' OR (valide_par IS NOT NULL AND valide_le IS NOT NULL)),
  CHECK (statut <> 'VALIDE' OR tradition IS DISTINCT FROM 'MUSULMAN_VENDREDI'
         OR categorie <> 'GUIDE_MENSUEL' OR validation_religieuse)
);
-- Une seule version VALIDE par code
CREATE UNIQUE INDEX ressource_kit_un_valide ON ressource_kit (code) WHERE statut = 'VALIDE';

-- Correspondance mois civil -> mois du cycle, par tradition (planning annuel GCL)
CREATE TABLE cycle_calendrier (
  tradition   tradition NOT NULL,
  annee       SMALLINT NOT NULL,
  mois        SMALLINT NOT NULL CHECK (mois BETWEEN 1 AND 12),
  mois_cycle  SMALLINT NOT NULL CHECK (mois_cycle BETWEEN 1 AND 12),
  PRIMARY KEY (tradition, annee, mois)
);

-- Téléchargements et partages (indicateur d'usage du kit)
CREATE TABLE ressource_usage (
  id             BIGSERIAL PRIMARY KEY,
  ressource_id   BIGINT NOT NULL REFERENCES ressource_kit(id),
  eglise_id      BIGINT REFERENCES eglise(id),
  utilisateur_id BIGINT REFERENCES public.utilisateur(id),
  action         TEXT NOT NULL CHECK (action IN ('CONSULTATION','TELECHARGEMENT','PARTAGE_WHATSAPP')),
  le             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Guide du mois en vigueur, par tradition et par mois civil
CREATE VIEW v_guide_du_mois AS
SELECT c.tradition, c.annee, c.mois, c.mois_cycle, r.id AS ressource_id, r.titre,
       r.references_txt, r.idee_centrale, r.theme_session
FROM cycle_calendrier c
JOIN ressource_kit r ON r.categorie = 'GUIDE_MENSUEL' AND r.statut = 'VALIDE'
 AND r.tradition = c.tradition AND r.mois_cycle = c.mois_cycle;

-- Lien de la demande de validation vers le projet déposé
ALTER TABLE demande_adhesion ADD CONSTRAINT demande_projet_fk FOREIGN KEY (projet_id) REFERENCES projet(id);

-- Inscrits déclarés par communauté (mobilisation ; non comptés pour le Prix)
CREATE VIEW v_inscrits_declares AS
SELECT e.id AS eglise_id, count(dc.id) AS inscrits_declares
FROM eglise e
LEFT JOIN declaration_communaute dc ON dc.eglise_id = e.id AND dc.jusqu_au IS NULL
GROUP BY e.id;
