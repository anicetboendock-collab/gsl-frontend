# KYU Étudiant — tableau de conformité

Spécification : *GCL — Spécification fonctionnelle du KYU — Profil Étudiant* (6 octobre 2026).
Légende de la colonne **Où** : `S` = serveur (backend Django, `backend/kyu/` sauf mention), `F` = front (à réaliser),
`I` = infrastructure / exploitation, `O` = point ouvert ou décision à valider. Tests : `backend/kyu/tests/` (fichiers
`test_registration.py`, `test_uploads.py`, `test_review.py`, `test_webauthn.py`, `test_admin_and_tasks.py`) et
`backend/core/tests/test_seed_demo.py`.

## 2. Acteurs

| ID | Exigence | Où | Implémentation | Test |
|----|----------|----|----------------|------|
| KYU-ACT-01 | Pas d'instruction + contre-validation par le même agent | S | `review.counter_validate` (403 `KYU_SAME_AGENT`) ; un superviseur ne valide jamais seul ce qu'il instruit (`Proposal.VALIDATE_BY_SUPERVISOR`) ; recours tranché par un autre agent | `test_rejection_effective_only_after_counter_validation_by_other_supervisor`, `test_supervisor_cannot_validate_alone_what_he_instructed` |
| KYU-ACT-02 | Conflit d'intérêts : retour en file, dossier inaccessible | S | `KyuConflict`, `review.declare_conflict` (T4), exclusion de la file et de tout accès | `test_conflict_of_interest_returns_dossier_and_blocks_agent_forever` |
| KYU-ACT-03 | Comptes nominatifs | S + I | `POST /kyu/admin/agents` crée un compte par personne (e-mail nominatif, lien de mot de passe) ; l'unicité d'une personne par compte reste une règle d'exploitation | `test_admin_creates_agent_who_needs_supervisor_approval` |
| §2 « Vérificateur ne peut pas : traiter son propre dossier / attribuer un rôle / modifier les données » | | S | titulaire exclu de la file et du détail ; aucune route agent ne modifie les saisies ; rôles via `/admin/*` (ADMIN seul) | `test_take_next_locks_and_verifier_cannot_choose` |
| §2 « aucun agent ne cumule administrateur et vérificateur » | | S | `kyu.agents.assert_role_compatible` dans `accounts.admin_services.assign_role` (409) ; routes de revue refusées à tout porteur du rôle ADMIN | `test_admin_cannot_view_pieces_nor_decide` |
| **Ajout** : approbation des rôles agents | Rôle KYU attribué par un admin inactif tant qu'un autre superviseur ne l'a pas approuvé | S | `KyuRoleApproval`, `POST /kyu/supervision/agents/{id}/approbation`, `kyu_bootstrap_supervisor` (amorçage serveur, refuse s'il existe déjà un superviseur approuvé) ; réattribution = nouvelle approbation | `test_reviewer_role_requires_approval_by_another_supervisor`, `test_bootstrap_supervisor_command` |

## 3. Cycle de vie

| ID | Exigence | Où | Implémentation | Test |
|----|----------|----|----------------|------|
| T1 | Brouillon → Soumis | S | `services.submit` (étapes complètes, AUTO-01 à 03, déclaration, TOTP) | `test_submission_records_signed_declaration`, `test_submission_blocking_controls` |
| T2 | Brouillon → Clos (DUREE_BROUILLON) | S | `system.watch_drafts` (tâche horaire), purge des données | `test_draft_reminder_then_expiry_purges` |
| T3 | Soumis → En revue (prise) | S | `review.take_next` (verrou, file triée) ; réaffectation superviseur | `test_take_next_locks_and_verifier_cannot_choose`, `test_reassignment_by_supervisor` |
| T4 | En revue → Soumis (verrou expiré, conflit) | S | `review.expire_locks` (tâche chaque minute + à chaque prise), `declare_conflict`, `release_lock` | `test_lock_expires_without_action` |
| T5 | En revue → Complément demandé | S | `review._request_complement` (pièces listées, MAX_COMPLEMENTS) | `test_complement_pauses_sla_and_only_requested_pieces_are_editable`, `test_max_complements` |
| T6 | Complément → Soumis | S | `services.submit` depuis COMPLEMENT_REQUESTED, SLA repris, contrôles rejoués | idem |
| T7 | Complément → Clos | S | `system.watch_complements` | `test_complement_reminders_and_timeout` |
| T8 | En revue → Validé | S | `review._validate_or_propose` (grille conforme, aucune alerte, université vérifiée) | `test_validation_without_alert_activates_account` |
| T9 | En revue → À contre-valider | S | rejet proposé, ou validation avec alerte levée | `test_validation_with_raised_alert_needs_counter_validation` |
| T10 / T11 / T12 | Contre-validation | S | `review.counter_validate` (T11 : exclusion si fraude ; T12 : commentaire obligatoire, retour chez l'instructeur, nouveau tour de grille) | tests de rejet, `test_return_for_new_examination_t12` |
| T13 | Validé → Révoqué | S | `review.revoke` : exclusion, compte DISABLED, jetons révoqués, cache d'accès | `test_revocation_closes_all_sessions_immediately` |
| **T14 (ajout)** | Rejeté → En revue sur recours | S | `review.decide_appeal` (REOPEN, autre agent) | `test_appeal_reopens_with_a_different_reviewer` |
| KYU-ETA-01 | Seuls T8/T10 mènent à Validé | S | aucune tâche système ne valide ; seule exception : commande de test `kyu_create_validated_student`, désactivée hors `KYU_TEST_TOOLS_ENABLED` et tracée | `test_sla_escalation_at_48h_and_supervisor_at_72h_never_validated` |
| KYU-ETA-02 | Révocation ferme immédiatement les sessions | S | `kyu.gate` vérifié à chaque requête d'un étudiant (Redis, sinon une requête indexée), refresh refusé | `test_revocation_closes_all_sessions_immediately` |
| KYU-ETA-03 | Chaque transition auditée (acteur, horodatage, motif) | S | `services.set_status` → `kyu.transition` `{transition, reason, status}` | plusieurs (`after_json__transition`) |

## 4. Parcours d'inscription

| ID | Exigence | Où | Implémentation | Test |
|----|----------|----|----------------|------|
| KYU-INS-01 | E-mail, téléphone, mot de passe, politique de données | S + F | `POST /kyu/inscription` (acceptation obligatoire) ; `POST /auth/register` STUDENT puis `POST /kyu/demandeur/politique-donnees` | `test_registration_creates_pending_account_and_draft_dossier`, `test_legacy_register_for_student_creates_dossier_with_policy_to_accept` |
| KYU-INS-02 | E-mail confirmé avant tout ; la connexion n'active pas | S | `login_user` : 403 `EMAIL_NOT_VERIFIED` pour un étudiant KYU ou en attente ; lien valable VALIDITE_LIEN | `test_login_refused_before_email_confirmation_and_does_not_activate` |
| KYU-INS-03 | Domaines jetables refusés (liste locale) | S + F | `kyu/data/disposable_email_domains.txt` (source et date en en-tête) ; `GET /kyu/verification-email` pour la saisie | `test_disposable_email_is_refused_at_entry` |
| KYU-INS-04 | Téléphone vérifié par OTP SMS | S | `kyu.otp` (6 chiffres, HMAC, 10 min, 5 essais, renvoi 60 s, 5/h) ; adaptateur `ussd.sms` ; `SMS_DEMO_ECHO` (démo seulement) | `test_step_one_order_email_then_phone_then_totp_then_step_two`, `test_otp_attempts_are_limited` |
| KYU-INS-05 | TOTP avant l'étape 2 | S | `assert_account_step` sur toute écriture des étapes 2 à 6 ; MFA après téléphone | idem (critère « sans TOTP… ») |
| KYU-INS-06 | Anti-robot conservé | S | ALTCHA sur `/kyu/inscription` et `/kyu/inscription/renvoi-lien` | désactivé en test (comme l'existant) |
| KYU-INS-07 | Récapitulatif avant soumission | F + S | `GET /kyu/demandeur/dossier` + aperçu `GET /kyu/demandeur/pieces/{id}/contenu` | `test_piece_replacement_supersedes_and_delete_in_draft` |
| KYU-INS-08 | Déclaration sur l'honneur signée | S + F | texte versionné ; version, horodatage, IP, user-agent, SHA-256 (texte + instantané canonique du dossier et des empreintes) | `test_submission_records_signed_declaration` |
| KYU-INS-09 | Ré-authentification TOTP à la soumission | S | `services._verify_totp` (anti-rejeu 120 s) | `test_submission_blocking_controls` |
| KYU-INS-10 | Plus modifiable après soumission sauf complément | S | 409 `KYU_DOSSIER_LOCKED` | `test_uploads_locked_after_submission` |
| KYU-INS-11 | Avant validation : parcours et statut seulement | S + F | `ApiView.check_permissions` → 403 `KYU_PENDING` hors routes exemptées | `test_pending_account_only_reaches_kyu_routes` |
| KYU-INS-12 | Brouillon supprimé après DUREE_BROUILLON avec rappel | S | rappel 7 j avant (ou mi-durée si courte), clôture T2 + purge | `test_draft_reminder_then_expiry_purges` |

## 5. Dictionnaire des données

| ID | Exigence | Où | Implémentation | Test |
|----|----------|----|----------------|------|
| Champs et formats | Tableau section 5 | S | `api_applicant.KyuIdentityInput` / `KyuAcademicInput` + `controls.identity_issues` / `academic_issues` ; référentiels `AdminDivision`, ISO 3166 français (`kyu/data/nationalites_iso3166_fr.json`, généré par pycountry 24.6.1) ; types de pièce et formats paramétrables (`TYPES_PIECE`) | `test_identity_validation_rejects_bad_names_and_hierarchy`, `test_public_referentials` |
| Téléphone « unique parmi les comptes actifs » | | S (interprété) | signalé par AUTO-04 (alerte), pas bloqué à la saisie : un refus révélerait l'existence d'un compte | `test_duplicate_piece_number_alert_links_first_dossier` (même mécanisme) |
| Année académique « en cours » | | S + O | admise du 1er sept. AAAA au 31 déc. AAAA+1 (calendriers variables) — à valider | `test_submission_blocking_controls` |
| KYU-DON-01 | Noms tels que saisis + normalisés | S | colonnes `*_norm` (majuscules, sans accents) ; numéros et matricules normalisés | `test_step_one_order…` (`GRACE`) |
| KYU-DON-02 | Pièce + date + lieu de naissance uniques | S | contrainte unique partielle en base sur les dossiers VALIDATED non remplacés + contrôle avant T8/T10 (409) ; un 2e dossier reste soumissible pour lever l'alerte doublon (critère §13) | `test_validation_with_raised_alert_needs_counter_validation` |
| KYU-DON-03 | Identité non modifiable après validation | S | aucune route d'écriture hors brouillon ; modification = `POST /kyu/demandeur/nouveau-dossier` (l'ancien dossier validé est marqué remplacé à la validation du nouveau) | `test_uploads_locked_after_submission` |

## 6. Capture des pièces et de la vidéo

| ID | Exigence | Où | Implémentation | Test |
|----|----------|----|----------------|------|
| KYU-CAP-01 | Caméra seule, pas de galerie | F | `pieceKinds[].cameraOnly` ; non prouvable côté serveur (indice : présence d'EXIF d'appareil conservée en métadonnée) | — |
| KYU-CAP-02 | Cadre de positionnement | F | — | — |
| KYU-CAP-03 | Netteté, luminosité, reflets sur l'appareil | F | — | — |
| KYU-CAP-04 | Résolution ≥ RESOLUTION_MIN_PIECE ; JPEG 85 | S + F | refus serveur 400 `KYU_RESOLUTION_TOO_LOW` pour pièce d'identité et carte d'étudiant ; compression : front | `test_resolution_minimum_for_camera_pieces` |
| KYU-CAP-05 | Reprises illimitées | F + S | une nouvelle pièce remplace la précédente (historique conservé) | `test_piece_replacement_supersedes_and_delete_in_draft` |
| KYU-CAP-06 | Reprise après coupure | S | `kyu.uploads` : init / morceaux 512 Kio / état / finalisation, Redis 24 h | `test_resumable_upload_after_network_cut` |
| KYU-CAP-07 | Type réel vs annoncé ; taille max | S | `detect_mime` (signature binaire) comparé au type annoncé et aux types admis ; 413 au-delà de TAILLE_MAX_FICHIER | `test_extension_not_matching_real_content_is_rejected`, `test_type_not_allowed_for_kind_and_size_limit` |
| KYU-CAP-08 | Antivirus avant stockage | S + I | `core.antivirus.scan_bytes` avant tout dépôt ; infecté/erreur → quarantaine chiffrée `kyu-quarantine/`, 422 ; `ANTIVIRUS_BACKEND=disabled` → NOT_SCANNED ; clamd en production (I) | `test_antivirus_runs_before_storage_and_quarantines` |
| KYU-CAP-09 | Métadonnées techniques ; signalement des retouches | S | `kyu.media` : EXIF (Make, Model, Software, DateTime, DateTimeOriginal), segments Photoshop/XMP, PDF (Producer, Creator, dates, révisions incrémentales), vidéo (marque, durée, pistes) — extraites AVANT neutralisation | `test_retouch_metadata_is_flagged`, `test_pdf_metadata_and_incremental_update_flags` |
| KYU-CAP-10 | Stockage chiffré + SHA-256 à réception | S | `sha256_received` (fichier original, vérifié contre l'annonce) + `sha256_stored` ; AES-256-GCM via `core.storage.put_encrypted_object` | `test_resumable_upload_after_network_cut` |
| KYU-VID-01 | Geste aléatoire paramétrable affiché avant | S + F | `POST /kyu/demandeur/video/defi` (`GESTES_VIDEO`) ; affichage : front | `test_video_requires_fresh_server_challenge_and_stores_gesture` |
| KYU-VID-02 | 5 s, arrêt automatique | F + S (partiel) | arrêt : front ; serveur : durée lue (mvhd MP4, Duration ou horodatages des blocs WebM) hors 4–6,5 s → refus ; illisible → signalé au vérificateur | `test_video_with_audio_or_wrong_duration_is_rejected`, `test_webm_parser_reads_tracks_and_block_timestamps` |
| KYU-VID-03 | 720p, 30 i/s, 1,5 Mbit/s, sans audio | F + S (partiel) | réglages : front ; serveur : piste audio détectée → refus ; résolution/débit non vérifiés (pas de décodeur) | idem |
| KYU-VID-04 | Geste enregistré avec la vidéo | S | `KyuPiece.gesture`, `gesture_label`, défi lié | idem |
| KYU-VID-05 | Pas de vidéo préenregistrée | F + S (partiel) | défi frais (10 min) et à usage unique ; date de création MP4 antérieure au tirage signalée ; la capture caméra seule reste au front | idem |
| KYU-VID-06 | Nouveau geste à chaque tentative | S | défi consommé à la finalisation ; réutilisation refusée | idem |

## 7. Contrôles automatiques

| ID | Effet | Où | Implémentation | Test |
|----|-------|----|----------------|------|
| AUTO-01 | Bloquant | S | champs, formats, hiérarchie, étape 1, pièces et nombre de relevés | `test_submission_blocking_controls` |
| AUTO-02 | Bloquant | S | âge ≥ AGE_MIN à la date de soumission | idem |
| AUTO-03 | Bloquant | S | expiration ≥ soumission + MARGE_EXPIRATION | idem |
| AUTO-04 | Alerte doublon, dossier lié | S | numéro de pièce, e-mail, téléphone (dossiers et comptes), matricule par établissement | `test_duplicate_piece_number_alert_links_first_dossier` |
| AUTO-05 | Alerte exclusion → superviseur | S | empreintes HMAC (pièce, téléphone, e-mail, appareil, matricule) ; `supervisor_queue` | `test_excluded_phone_goes_straight_to_supervisor` |
| AUTO-06 | Alerte multi-comptes | S | même appareil (X-Device-Id) ou même IP > SEUIL_COMPTES_APPAREIL sur FENETRE_DETECTION | `test_multi_account_alert_on_shared_device` |
| AUTO-07 | Alerte document suspect | S | indices de retouche (CAP-09) | seed (`test_seed_demo_cycle`) |
| AUTO-08 | Alerte pièce réutilisée | S | dHash 64 bits (Pillow) distance ≤ SEUIL_SIMILARITE_IMAGE (4) + fichier identique (SHA-256) | `test_reused_piece_alert` |
| AUTO-09 | Alerte université à vérifier | S | fiche non VERIFIED, avec fiches proches (UNI-07) | `test_university_fiche_pending_invisible_then_verified` |
| AUTO-10 | Alerte parcours incohérent | S | années des relevés : doublons, non consécutives, dernière ≠ année précédant l'année en cours, antérieure au cycle | `test_inconsistent_path_alert` |
| KYU-AUT-01 | Alertes en tête avec explication | S + F | `alerts[]` en tête du détail (exclusion d'abord), `explanation`, `details` | `test_validation_with_raised_alert_needs_counter_validation` |
| KYU-AUT-02 | Demandeur jamais informé | S | aucune route demandeur n'expose d'alerte | `test_alerts_are_never_shown_to_applicant` |
| KYU-AUT-03 | Chaque contrôle audité | S | `kyu.control` × 10 par soumission (résultat, bloquant) | `test_duplicate_piece_number_alert_links_first_dossier` |

## 8. Revue humaine

| ID | Exigence | Où | Implémentation | Test |
|----|----------|----|----------------|------|
| KYU-REV-01 | File par échéance ; exclusion → superviseur | S | escalades d'abord puis `sla_deadline` ; file superviseur | `test_escalated_dossiers_come_first`, `test_excluded_phone_goes_straight_to_supervisor` |
| KYU-REV-02 | Verrou DUREE_VERROU, expiration | S | prolongé à chaque action du détenteur, expiré par tâche et à la prise | `test_lock_expires_without_action` |
| KYU-REV-03 | Pas de choix ; réaffectation superviseur | S | « prendre le suivant » seulement, compteurs sans liste ; `reaffectation` | `test_take_next_locks_and_verifier_cannot_choose`, `test_reassignment_by_supervisor` |
| KYU-REV-04 / 05 | Écran côte à côte, zoom ; vidéo + geste + photo | F | données servies par `GET /kyu/revue/dossiers/{id}` et le rendu des pièces | — |
| KYU-REV-06 | Grille G1–G8 complète ; NC commenté | S | `KyuGridEntry` par tour ; 409 `KYU_GRID_INCOMPLETE` ; G8 exige chaque alerte examinée | `test_decision_requires_complete_grid_and_comment_on_non_conform` |
| Décisions (tableau §8) | | S | voir T5, T8, T9 ; université vérifiée exigée pour valider | tests de la section 3 |
| KYU-REV-07 | Motif codé + commentaire | S | `RejectReason` (7 codes) + commentaire ≥ 10 car. | `test_rejection_effective_only_after_counter_validation_by_other_supervisor` |
| KYU-REV-08 | Pièces attendues, DELAI_COMPLEMENT, MAX_COMPLEMENTS | S | T5 / T7 | `test_complement_reminders_and_timeout`, `test_max_complements` |
| KYU-REV-09 | Seules les pièces demandées modifiables | S | `assert_piece_editable` | `test_complement_pauses_sla_and_only_requested_pieces_are_editable` |
| KYU-SLA-01 | Chronomètre, suspension, reprise | S | `sla_consumed_seconds` + `sla_running_since` ; arrêt à la décision définitive (T8/T10/T11 ; la contre-validation compte dans le délai) | idem |
| KYU-SLA-02 | 48 h : signalé, en tête | S | `system.watch_sla` (5 min) : `escalated_at`, notification cloche aux superviseurs | `test_sla_escalation_at_48h_and_supervisor_at_72h_never_validated` |
| KYU-SLA-03 | 72 h : affecté d'office, incident tracé, jamais validé | S | superviseur le moins chargé, `kyu.sla_breach` | idem |
| KYU-SLA-04 | Tableau de bord | S + F | `GET /kyu/tableau-de-bord` | `test_dashboard` |

## 9. Référentiel des universités

| ID | Exigence | Où | Implémentation | Test |
|----|----------|----|----------------|------|
| Fiche §9 | Champs de la fiche | S | `guichets.University` étendue (sigle, code officiel, année, commune, adresse, e-mail, site, téléphone, statut, vérification) ; fiches existantes → VERIFIED | `test_university_fiche_pending_invisible_then_verified` |
| KYU-UNI-01 | Recherche d'abord (nom, sigle, ville) | S + F | `GET /kyu/demandeur/universites` ; fiche nouvelle refusée sans recherche préalable | idem |
| KYU-UNI-02 | Fiche « À vérifier » invisible des autres | S | visibles : VERIFIED + sa propre fiche ; `/universites` et statistiques : VERIFIED seulement | idem |
| KYU-UNI-03 | Confirmation sur source indépendante notée | S + F | `POST /kyu/revue/dossiers/{id}/universite` (`source` obligatoire) ; avertissement « coordonnées fournies par le demandeur » dans le détail | idem |
| KYU-UNI-04 | Vérifiée → sélectionnable ; rejetée → rejet du dossier | S | REJECTED : G7 non conforme, validation impossible, rejet à proposer et contre-valider | idem |
| KYU-UNI-05 | Seul l'admin modifie une fiche vérifiée, tracé | S | `PATCH /universites/{id}` (`university:manage`), `university.update` avant/après | `test_university_admin_update_is_traced` |
| KYU-UNI-06 | Contacts de la scolarité | S | `registrar_contacts` (admin, ou vérificateur à la confirmation) ; jamais exposés publiquement | idem |
| KYU-UNI-07 | Fiches proches signalées | S | `universities.similar_fiches` (ratio ≥ 0,85, sigle, code officiel) | `test_similar_university_fiches_are_signaled` |

## 10. Notifications

| ID | Exigence | Où | Implémentation | Test |
|----|----------|----|----------------|------|
| Tableau §10 | Canaux et contenus | S | `kyu.notify` (e-mail, SMS, rappels mi-délai et veille, clôture) ; envoi audité `kyu.notification_sent` | `test_submission_records_signed_declaration`, `test_complement_reminders_and_timeout` |
| KYU-NOT-01 | Prénom et statut seulement | S | premier prénom ; aucune donnée d'identité ni de pièce | `test_submission_records_signed_declaration` |
| KYU-NOT-02 | Message de rejet générique | S | texte unique | `test_rejection_message_identical_whatever_reason` |
| KYU-NOT-03 | Resoumission après DELAI_RESOUMISSION, jamais si exclu | S | `new_dossier_availability` | `test_resubmission_after_delay_and_never_when_excluded` |
| KYU-NOT-04 | Statut identique aux notifications | S | vocabulaire `ApplicantStatus` | `test_alerts_are_never_shown_to_applicant` |
| **Ajout** : recours | Un recours écrit (≤ 2000 car.) dans `DELAI_RECOURS` ; superviseur ; maintenu ou rouvert (autre agent) ; motif jamais révélé | S | `KyuAppeal`, `POST /kyu/demandeur/recours`, `POST /kyu/supervision/dossiers/{id}/recours`, paramètre `DELAI_RECOURS` (30 j) | `test_appeal_reopens_with_a_different_reviewer`, `test_appeal_maintained` |

## 11. Sécurité, audit, conservation

| ID | Exigence | Où | Implémentation | Test |
|----|----------|----|----------------|------|
| KYU-SEC-01 | TOTP en second facteur ; SMS jamais | S | TOTP existant ; l'OTP SMS ne sert qu'à vérifier le numéro | `test_step_one_order…` |
| KYU-SEC-02 | 12 caractères, 4 classes, mots de passe compromis refusés | S | `core.validators.PasswordField` + `core/data/compromised_passwords.txt.gz` (NCSC 100k, insensible à la casse), pour toutes les inscriptions et changements de mot de passe | `test_compromised_password_is_refused_for_every_registration` |
| KYU-SEC-03 | Verrouillage 5 échecs / 30 min | S | existant inchangé | tests existants (`accounts`) |
| KYU-SEC-04 | Limite par IP, appareil, heure | S | `SEUIL_INSCRIPTIONS` par IP et par `X-Device-Id`, fenêtre d'une heure | `test_registration_rate_limited_per_ip_and_device` |
| KYU-SEC-05 | Clé de sécurité physique | S + F | py_webauthn 3.0.1, assertion liée à la session 12 h, `KYU_WEBAUTHN_CROSS_PLATFORM_ONLY` (défaut vrai : attachement « cross-platform » demandé, « platform » refusé — déclaratif, l'attestation « none » ne le prouve pas) | `test_webauthn.py` |
| KYU-SEC-06 | Pièces : détenteur du verrou et superviseur seulement ; jamais l'admin | S | `review.assert_can_view`, `agents.require_reviewer` | `test_admin_cannot_view_pieces_nor_decide`, `test_piece_view_is_watermarked_audited_and_restricted` |
| KYU-SEC-07 | Affichage sans téléchargement, filigrane | S + F | images et pages PDF re-rendues en JPEG filigrané (nom + horodatage), `no-store`, `inline` ; PDF via `pdftoppm` (poppler-utils, I) ; vidéo : filigrane superposé par le front ; empêcher le téléchargement : front (une capture d'écran reste possible) | idem |
| KYU-SEC-08 | Chaque consultation tracée | S | `kyu.piece_viewed` avec le nom de l'agent | idem |
| KYU-SEC-09 | Hébergement et sauvegardes en RDC ; pas de service tiers étranger | I | aucun appel externe (listes locales, pas d'OCR, WebAuthn sans service de métadonnées, antivirus local) ; le lieu d'hébergement relève de l'exploitation | — |
| KYU-AUD-01 | Événements tracés | S | compte (`user.register`, `kyu.dossier_created`), e-mail, téléphone, soumission, contrôles, ouverture/verrou, pièce consultée, grille, décision, contre-validation, escalade, notification, exclusion | `test_full_audit_trail_of_a_dossier` |
| KYU-AUD-02 | Horodatage, acteur nominatif, IP, action, dossier ; journal infalsifiable | S | `core.audit.write_audit_log` (chaîne HMAC) ; `resource_id` = dossier | idem, `verify_chain` dans `test_retention_purges` |
| KYU-EXC-01 | Fraude → liste d'exclusion | S | pièce, téléphone, e-mail, appareil (2 empreintes), matricule (par établissement), en HMAC + valeur masquée | `test_rejection_message_identical_whatever_reason`, `test_revocation_closes_all_sessions_immediately` |
| KYU-EXC-02 | Retrait par un superviseur, motif tracé | S | `POST /kyu/supervision/exclusions/{id}/retrait` | `test_only_supervisor_removes_exclusion_entry_with_traced_reason` |
| Conservation (tableau §11) | | S + O | `system.retention_purge` (toutes les 6 h) : vidéo après CONSERVATION_VIDEO (validé ou rejeté sans fraude) ; dossier rejeté sans fraude — et clos sans réponse (interprétation) — après CONSERVATION_REJET ; brouillons à DUREE_BROUILLON ; CONSERVATION_LEGALE et CONSERVATION_FRAUDE « à définir » = aucune purge | `test_retention_purges` |
| KYU-CON-01 | Suppressions automatiques, tracées, et sur les sauvegardes | S + I | purge tracée `kyu.purge` ; propagation aux sauvegardes au prochain cycle de rotation : exploitation (I) | idem |
| KYU-CON-02 | Durées validées juridiquement | O | valeurs paramétrables, marquées « à valider » | — |

## 12. Paramètres

Tous les paramètres du tableau §12 sont en base (`KyuParameter`, défauts de la spécification), modifiables par
`PATCH /kyu/admin/parametres/{clé}` sans redéploiement, avec ancienne et nouvelle valeur au journal
(`kyu.parameter_changed`) — `test_parameters_are_editable_without_redeploy_and_audited`.
Unités : heures (SLA_DECISION, SEUIL_ESCALADE, VALIDITE_LIEN), minutes (DUREE_VERROU), jours (délais, conservations ;
« 6 mois » = 183 j), octets (TAILLE_MAX_FICHIER = 3 Mio). « À définir » = `null`.

**Ajouts** (listes dites « paramétrables » dans le texte, ou besoins du recours) : `DELAI_RECOURS` (30 j),
`VALIDITE_DEFI_VIDEO` (10 min), `SEUIL_SIMILARITE_IMAGE` (4 bits), `GESTES_VIDEO`, `TYPES_PIECE` (formats de numéro
indicatifs, à confirmer), `NIVEAUX_TERMINAUX` (point ouvert §14).

## 13. Critères d'acceptation

| Critère | Où | Test |
|---------|----|------|
| Sans clic sur le lien : ni connexion ni étape 2 | S | `test_login_refused_before_email_confirmation_and_does_not_activate` |
| E-mail jetable refusé à la saisie | S + F | `test_disposable_email_is_refused_at_entry` |
| Sans TOTP, pas au-delà de l'étape 1 | S | `test_step_one_order_email_then_phone_then_totp_then_step_two` |
| Pas de galerie (pièce, carte, vidéo) | F | — |
| Photo floue / sombre refusée sur l'appareil | F | — |
| Vidéo : arrêt à 5 s, sans audio, geste changé à chaque tentative | F + S | `test_video_requires_fresh_server_challenge_and_stores_gesture`, `test_video_with_audio_or_wrong_duration_is_rejected` |
| Extension ≠ contenu réel rejetée | S | `test_extension_not_matching_real_content_is_rejected` |
| 2e dossier même numéro de pièce → alerte doublon liée | S | `test_duplicate_piece_number_alert_links_first_dossier` |
| Téléphone exclu → superviseur | S | `test_excluded_phone_goes_straight_to_supervisor` |
| Pas de décision sans grille complète | S | `test_decision_requires_complete_grid_and_comment_on_non_conform` |
| Rejet effectif après contre-validation par un autre superviseur | S | `test_rejection_effective_only_after_counter_validation_by_other_supervisor` |
| 48 h signalé ; 72 h en attente, jamais validé | S | `test_sla_escalation_at_48h_and_supervisor_at_72h_never_validated` |
| Complément : chrono suspendu, seules les pièces demandées | S | `test_complement_pauses_sla_and_only_requested_pieces_are_editable` |
| Message de rejet identique | S | `test_rejection_message_identical_whatever_reason` |
| Université saisie invisible tant que non vérifiée | S | `test_university_fiche_pending_invisible_then_verified` |
| Administrateur : ni pièce ni décision | S | `test_admin_cannot_view_pieces_nor_decide` |
| Consultation de pièce au journal avec le nom | S | `test_piece_view_is_watermarked_audited_and_restricted` |
| Avant validation : parcours et statut seulement | S + F | `test_pending_account_only_reaches_kyu_routes` |

## 14. Points ouverts et décisions à valider

| Point | Traitement provisoire |
|-------|-----------------------|
| Volume annuel, campagnes / continu | sans effet sur le code ; le tableau de bord SLA donne les mesures |
| Années terminales et nombre de relevés | `NIVEAUX_TERMINAUX` : L3 (2), G3 (2), L2 ancien système (1), M2 (1), « Autre » non sélectionnable tant que non configuré — **à valider** |
| Étudiants étrangers sur passeport | type `PASSPORT` et nationalités ISO disponibles ; aucune restriction de nationalité appliquée |
| Durées légales | CONSERVATION_LEGALE / FRAUDE vides (aucune purge) ; autres durées à valider (KYU-CON-02) |
| Source officielle des établissements agréés | champ `verification_source` libre, obligatoire |
| Découpage administratif | 26 provinces, 145 territoires, villes, 24 communes de Kinshasa et communes des principales villes, marqués `to_validate` ; secteurs et chefferies absents → saisie libre `communeText` ; complétable par l'administrateur |
| Formats des numéros de pièce | motifs permissifs, à confirmer (CENI, DGM, ONIP) |
| Notification à la révocation | non prévue au tableau §10 : aucune n'est envoyée |
| Délai SLA et contre-validation | le chronomètre court jusqu'à la décision définitive (T8/T10/T11) |

## Dépendances d'exploitation

- **Celery beat** obligatoire (`celery -A config beat`) : verrous, SLA, compléments, brouillons, purges
  (`config/celery.py`). Le service beat existe dans `infra/docker/compose.yml` mais **pas** dans `infra/vps-mono/release.sh`
  (worker seulement) : à ajouter côté infrastructure.
- `poppler-utils` (`pdftoppm`) sur les serveurs d'API pour l'affichage des PDF aux vérificateurs.
- clamd en production (`ANTIVIRUS_BACKEND=clamd`).
- Agrégateur SMS : `ussd/sms.py` reste un adaptateur console ; `SMS_DEMO_ECHO` uniquement en démonstration.
- Premier superviseur : `python manage.py kyu_bootstrap_supervisor --email … --full-name …` sur le serveur.
- Référentiel administratif : `python manage.py kyu_load_referentials` (également exécuté par `seed_demo`).
