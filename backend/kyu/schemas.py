"""Schemas de reponse OpenAPI des routes /kyu/* (documentation uniquement, jamais utilises pour rendre)."""

from rest_framework import serializers

from core.enums import UniversityStatus
from core.openapi import doc_serializer
from kyu.enums import (
    AlertCode,
    ApplicantStatus,
    DossierStatus,
    ExclusionKind,
    GridPoint,
    GridVerdict,
    PieceKind,
    Proposal,
    RejectReason,
)

TAG_KYU_PUBLIC = "KYU - Inscription"
TAG_KYU_APPLICANT = "KYU - Demandeur"
TAG_KYU_REVIEW = "KYU - Revue"
TAG_KYU_SUPERVISION = "KYU - Supervision"
TAG_KYU_WEBAUTHN = "KYU - Clé de sécurité"
TAG_KYU_ADMIN = "KYU - Administration"

PIECE_KINDS = PieceKind.values
DT = serializers.DateTimeField
UUID = serializers.UUIDField


def _null(field):
    field.allow_null = True
    return field


Issue = doc_serializer(
    "KyuIssue",
    {
        "field": serializers.CharField(help_text="Champ en cause (camelCase) ou `pieces.<KIND>`, `account.<ELEMENT>`."),
        "message": serializers.CharField(),
    },
    "Champ ou pièce à corriger (contrôles bloquants AUTO-01 à 03, propres saisies du demandeur).",
)

RegisterKyuResult = doc_serializer(
    "KyuRegisterResult", {"message": serializers.CharField(), "user_id": UUID()}, "Compte étudiant et dossier brouillon créés."
)
EmailCheck = doc_serializer(
    "KyuEmailCheck",
    {"valid": serializers.BooleanField(), "disposable": serializers.BooleanField(help_text="Domaine jetable (KYU-INS-03) : saisie refusée.")},
)

IdType = doc_serializer(
    "KyuIdType",
    {
        "code": serializers.CharField(),
        "label": serializers.CharField(),
        "number_pattern": serializers.CharField(help_text="Expression régulière du numéro normalisé (majuscules, sans espaces ni tirets)."),
        "expiry_required": serializers.BooleanField(),
    },
)
Level = doc_serializer(
    "KyuTerminalLevel",
    {
        "code": serializers.CharField(),
        "label": serializers.CharField(),
        "cycle": serializers.CharField(),
        "transcripts": serializers.IntegerField(help_text="Relevés de cotes exigés (années antérieures du cycle)."),
        "study_level": serializers.ChoiceField(choices=["LICENCE", "MASTER", "DOCTORAT"]),
    },
)
Gesture = doc_serializer("KyuGesture", {"code": serializers.CharField(), "label": serializers.CharField()})
PublicConfig = doc_serializer(
    "KyuPublicConfiguration",
    {
        "id_types": IdType(many=True),
        "terminal_levels": Level(many=True, help_text="Niveaux sélectionnables uniquement."),
        "piece_kinds": serializers.JSONField(help_text="Pour chaque nature de pièce : libellé, types MIME admis, emplacements, étape."),
        "max_file_size_bytes": serializers.IntegerField(),
        "min_piece_resolution_px": serializers.IntegerField(),
        "video_duration_seconds": serializers.IntegerField(),
        "age_min": serializers.IntegerField(),
        "expiry_margin_days": serializers.IntegerField(),
        "chunk_size_bytes": serializers.IntegerField(),
        "declaration_version": serializers.CharField(),
        "declaration_text": serializers.CharField(),
    },
    "Paramètres publics utiles au front (contrôles sur l'appareil, formulaires).",
)
Country = doc_serializer(
    "KyuCountry",
    {
        "code": serializers.CharField(help_text="ISO 3166-1 alpha-2."),
        "alpha3": serializers.CharField(),
        "numeric": serializers.CharField(),
        "nom": serializers.CharField(),
    },
)
Division = doc_serializer(
    "KyuDivision",
    {
        "id": UUID(),
        "level": serializers.ChoiceField(choices=["PROVINCE", "VILLE", "TERRITOIRE", "COMMUNE", "SECTEUR", "CHEFFERIE"]),
        "name": serializers.CharField(),
        "code": serializers.CharField(allow_null=True),
        "parent_id": UUID(allow_null=True),
        "is_active": serializers.BooleanField(),
        "to_validate": serializers.BooleanField(help_text="Référentiel à valider (point ouvert §14)."),
        "children_count": serializers.IntegerField(required=False, help_text="0 : saisir la commune en texte libre (`communeText`)."),
    },
)

# --- Demandeur -------------------------------------------------------------------------------------------

ComplementInfo = doc_serializer(
    "KyuApplicantComplement",
    {"pieces": serializers.JSONField(help_text="[{kind, label}] pièces attendues."), "deadline": DT()},
)
AppealInfo = doc_serializer(
    "KyuApplicantAppeal",
    {
        "possible": serializers.BooleanField(),
        "deadline": DT(allow_null=True),
        "filed_at": DT(allow_null=True),
        "state": serializers.ChoiceField(
            choices=["EN_COURS", "EXAMINE"], allow_null=True, help_text="Jamais le motif ni l'issue interne détaillée."
        ),
    },
)
ApplicantStatusSchema = doc_serializer(
    "KyuApplicantStatus",
    {
        "dossier_id": UUID(),
        "reference": serializers.CharField(),
        "status": serializers.ChoiceField(choices=ApplicantStatus.values, help_text="Même vocabulaire que les notifications (KYU-NOT-04)."),
        "label": serializers.CharField(),
        "updated_at": DT(),
        "complement": ComplementInfo(allow_null=True),
        "new_dossier_allowed": serializers.BooleanField(),
        "new_dossier_allowed_at": DT(allow_null=True),
        "appeal": AppealInfo(),
    },
    "Statut du dossier vu par le demandeur : aucune alerte, aucun motif.",
)
Step = doc_serializer(
    "KyuStep",
    {
        "step": serializers.IntegerField(),
        "code": serializers.ChoiceField(
            choices=["COMPTE", "IDENTITE", "PIECE_IDENTITE", "PRESENCE", "UNIVERSITE", "LEGITIMITE", "RECAPITULATIF"]
        ),
        "label": serializers.CharField(),
        "complete": serializers.BooleanField(),
        "locked": serializers.BooleanField(),
        "issues": Issue(many=True),
        "items": serializers.JSONField(allow_null=True, help_text="Étape 1 : emailVerified, phoneVerified, totpEnrolled, dataPolicyAccepted."),
    },
)
PieceBrief = doc_serializer(
    "KyuApplicantPiece",
    {
        "id": UUID(),
        "kind": serializers.ChoiceField(choices=PIECE_KINDS),
        "slot": serializers.IntegerField(),
        "academic_year": serializers.CharField(allow_null=True),
        "mime_type": serializers.CharField(),
        "size_bytes": serializers.IntegerField(),
        "sha256": serializers.CharField(),
        "uploaded_at": DT(),
        "page_count": serializers.IntegerField(allow_null=True),
        "gesture_label": serializers.CharField(allow_null=True),
    },
)
ApplicantDossier = doc_serializer(
    "KyuApplicantDossier",
    {
        "status": ApplicantStatusSchema(),
        "steps": Step(many=True),
        "editable": serializers.BooleanField(),
        "editable_pieces": serializers.ListField(child=serializers.ChoiceField(choices=PIECE_KINDS)),
        "can_submit": serializers.BooleanField(),
        "declaration": serializers.JSONField(help_text="{version, text, signedAt} : texte exact à afficher et à signer."),
        "account": serializers.JSONField(),
        "identity": serializers.JSONField(),
        "academic": serializers.JSONField(),
        "pieces": PieceBrief(many=True),
    },
    "Dossier du demandeur et machine à étapes (section 4).",
)
OtpSent = doc_serializer(
    "KyuOtpSent",
    {
        "phone": serializers.CharField(help_text="Numéro E.164 retenu."),
        "expires_in_seconds": serializers.IntegerField(),
        "resend_after_seconds": serializers.IntegerField(),
        "demo_code": serializers.CharField(required=False, help_text="Uniquement si SMS_DEMO_ECHO=true (démonstration, jamais en production)."),
    },
)
UniversityBrief = doc_serializer(
    "KyuUniversityBrief",
    {
        "id": UUID(),
        "name": serializers.CharField(),
        "acronym": serializers.CharField(allow_null=True),
        "city": serializers.CharField(),
        "province": serializers.CharField(),
        "commune": serializers.CharField(allow_null=True),
        "status": serializers.ChoiceField(choices=UniversityStatus.values),
        "official_code": serializers.CharField(allow_null=True),
        "founded_year": serializers.IntegerField(allow_null=True),
        "address": serializers.CharField(allow_null=True),
        "official_email": serializers.CharField(allow_null=True),
        "website": serializers.CharField(allow_null=True),
        "phone": serializers.CharField(allow_null=True),
    },
)
Challenge = doc_serializer(
    "KyuVideoChallenge",
    {
        "challenge_id": UUID(),
        "gesture": serializers.CharField(),
        "gesture_label": serializers.CharField(),
        "issued_at": DT(),
        "expires_at": DT(),
        "duration_seconds": serializers.IntegerField(),
    },
    "Geste à afficher AVANT de démarrer l'enregistrement (KYU-VID-01).",
)
UploadStatus = doc_serializer(
    "KyuUploadStatus",
    {
        "upload_id": UUID(),
        "kind": serializers.ChoiceField(choices=PIECE_KINDS),
        "slot": serializers.IntegerField(),
        "chunk_size": serializers.IntegerField(),
        "total_chunks": serializers.IntegerField(),
        "received_chunks": serializers.ListField(child=serializers.IntegerField()),
        "complete": serializers.BooleanField(),
        "expires_in_seconds": serializers.IntegerField(),
    },
)
Appeal = doc_serializer("KyuAppealFiled", {"filed_at": DT(), "state": serializers.CharField()})

# --- Revue ---------------------------------------------------------------------------------------------------

QueueOverview = doc_serializer(
    "KyuQueueOverview",
    {
        "waiting": serializers.IntegerField(),
        "escalated": serializers.IntegerField(),
        "supervisor_queue": serializers.IntegerField(allow_null=True),
        "current_dossier_id": UUID(allow_null=True),
        "current_locked_until": DT(allow_null=True),
    },
    "KYU-REV-03 : compteurs seulement, aucun choix de dossier.",
)
Person = doc_serializer("KyuPerson", {"id": UUID(), "full_name": serializers.CharField()})
AlertReview = doc_serializer(
    "KyuAlertReview",
    {
        "comment": serializers.CharField(),
        "dismissed": serializers.BooleanField(allow_null=True),
        "reviewer": Person(allow_null=True),
        "reviewed_at": DT(),
    },
)
AlertSchema = doc_serializer(
    "KyuAlert",
    {
        "id": UUID(),
        "code": serializers.ChoiceField(choices=AlertCode.values),
        "label": serializers.CharField(),
        "control": serializers.CharField(help_text="AUTO-04 à AUTO-10."),
        "explanation": serializers.CharField(),
        "details": serializers.JSONField(help_text="Dossiers liés (référence, statut), pièces, indices..."),
        "created_at": DT(),
        "review": AlertReview(allow_null=True),
    },
)
GridRow = doc_serializer(
    "KyuGridRow",
    {
        "point": serializers.ChoiceField(choices=GridPoint.values),
        "label": serializers.CharField(),
        "expected": serializers.CharField(),
        "verdict": serializers.ChoiceField(choices=GridVerdict.values, allow_null=True),
        "comment": serializers.CharField(),
        "reviewer": Person(allow_null=True),
        "updated_at": DT(allow_null=True),
    },
)
ReviewerPiece = doc_serializer(
    "KyuReviewerPiece",
    {
        "id": UUID(),
        "kind": serializers.ChoiceField(choices=PIECE_KINDS),
        "label": serializers.CharField(),
        "slot": serializers.IntegerField(),
        "academic_year": serializers.CharField(allow_null=True),
        "mime_type": serializers.CharField(),
        "size_bytes": serializers.IntegerField(),
        "sha256_received": serializers.CharField(),
        "sha256_stored": serializers.CharField(),
        "uploaded_at": DT(),
        "scan_status": serializers.ChoiceField(choices=["CLEAN", "NOT_SCANNED", "INFECTED", "SCAN_ERROR"]),
        "metadata": serializers.JSONField(help_text="Métadonnées techniques extraites avant neutralisation (KYU-CAP-09)."),
        "retouch_flags": serializers.JSONField(help_text="[{code, message}] indices de retouche ou points non vérifiables."),
        "width": serializers.IntegerField(allow_null=True),
        "height": serializers.IntegerField(allow_null=True),
        "page_count": serializers.IntegerField(allow_null=True),
        "phash": serializers.CharField(allow_null=True),
        "gesture": serializers.CharField(allow_null=True),
        "gesture_label": serializers.CharField(allow_null=True),
        "challenge_issued_at": DT(allow_null=True),
        "purged": serializers.BooleanField(),
    },
)
ReviewerDossier = doc_serializer(
    "KyuReviewerDossier",
    {
        "id": UUID(),
        "reference": serializers.CharField(),
        "status": serializers.ChoiceField(choices=DossierStatus.values),
        "review_round": serializers.IntegerField(),
        "you_hold_lock": serializers.BooleanField(),
        "lock": serializers.JSONField(),
        "instructor": Person(allow_null=True),
        "sla": serializers.JSONField(),
        "alerts": AlertSchema(many=True, help_text="En tête d'écran (KYU-AUT-01) ; jamais montrées au demandeur."),
        "identity": serializers.JSONField(help_text="Champs saisis et formes normalisées (KYU-DON-01)."),
        "location": serializers.JSONField(),
        "contact": serializers.JSONField(),
        "id_document": serializers.JSONField(),
        "academic": serializers.JSONField(help_text="Université : fiche, `applicantSupplied`, `warning`, `similar` (UNI-07)."),
        "pieces": ReviewerPiece(many=True),
        "grid": GridRow(many=True),
        "proposal": serializers.JSONField(allow_null=True),
        "returned_comment": serializers.CharField(allow_null=True),
        "complements": serializers.JSONField(),
        "complement_count": serializers.IntegerField(),
        "declaration": serializers.JSONField(),
        "decision": serializers.JSONField(),
        "appeal": serializers.JSONField(allow_null=True),
        "previous_dossier_id": UUID(allow_null=True),
        "history": serializers.JSONField(help_text="Transitions (journal d'audit)."),
    },
    "Dossier complet pour le vérificateur qui détient le verrou, ou un superviseur.",
)
GridEntry = doc_serializer(
    "KyuGridEntry",
    {
        "point": serializers.ChoiceField(choices=GridPoint.values),
        "verdict": serializers.ChoiceField(choices=GridVerdict.values),
        "comment": serializers.CharField(),
        "updated_at": DT(),
    },
)
DossierState = doc_serializer(
    "KyuDossierState",
    {
        "id": UUID(),
        "reference": serializers.CharField(),
        "status": serializers.ChoiceField(choices=DossierStatus.values),
        "locked_until": DT(allow_null=True),
        "proposal": serializers.ChoiceField(choices=Proposal.values, allow_null=True),
    },
    "État du dossier après l'action.",
)
DossierBrief = doc_serializer(
    "KyuDossierBrief",
    {
        "id": UUID(),
        "reference": serializers.CharField(),
        "status": serializers.ChoiceField(choices=DossierStatus.values),
        "submitted_at": DT(allow_null=True),
        "sla_deadline": DT(allow_null=True),
        "sla_elapsed_hours": serializers.FloatField(),
        "escalated": serializers.BooleanField(),
        "sla_breached": serializers.BooleanField(),
        "supervisor_queue": serializers.BooleanField(),
        "locked_by": Person(allow_null=True),
        "locked_until": DT(allow_null=True),
        "assigned_supervisor_id": UUID(allow_null=True),
        "alert_codes": serializers.ListField(child=serializers.ChoiceField(choices=AlertCode.values)),
        "proposal": serializers.ChoiceField(choices=Proposal.values, allow_null=True),
        "instructor_id": UUID(allow_null=True),
    },
)
AppealBrief = doc_serializer(
    "KyuAppealBrief", {"dossier_id": UUID(), "reference": serializers.CharField(), "filed_at": DT(), "can_decide": serializers.BooleanField()}
)
SupervisionOverview = doc_serializer(
    "KyuSupervisionOverview",
    {
        "counter_validation": DossierBrief(many=True),
        "supervisor_queue": DossierBrief(many=True),
        "escalated": DossierBrief(many=True),
        "in_review": DossierBrief(many=True),
        "appeals": AppealBrief(many=True),
    },
)
Dashboard = doc_serializer(
    "KyuDashboard",
    {
        "window_days": serializers.IntegerField(),
        "queue_size": serializers.IntegerField(),
        "by_status": serializers.JSONField(),
        "complement_pending": serializers.IntegerField(),
        "escalated": serializers.IntegerField(),
        "decided": serializers.IntegerField(),
        "median_delay_hours": serializers.FloatField(allow_null=True),
        "within_sla_ratio": serializers.FloatField(allow_null=True),
        "sla_hours": serializers.IntegerField(),
        "overdue": DossierBrief(many=True),
    },
    "KYU-SLA-04 : tableau de bord (aucune donnée personnelle).",
)
ExclusionEntry = doc_serializer(
    "KyuExclusionEntry",
    {
        "id": UUID(),
        "kind": serializers.ChoiceField(choices=ExclusionKind.values),
        "value_masked": serializers.CharField(),
        "source_dossier": serializers.JSONField(allow_null=True),
        "reason": serializers.CharField(),
        "added_by": serializers.CharField(),
        "added_at": DT(),
        "removed_at": DT(allow_null=True),
        "removed_by": serializers.CharField(allow_null=True),
        "removal_reason": serializers.CharField(),
    },
)
Agent = doc_serializer(
    "KyuAgent",
    {
        "assignment_id": UUID(),
        "user_id": UUID(),
        "email": serializers.EmailField(),
        "full_name": serializers.CharField(),
        "status": serializers.CharField(),
        "role": serializers.ChoiceField(choices=["KYU_VERIFIER", "KYU_SUPERVISOR"]),
        "assigned_at": DT(),
        "approved": serializers.BooleanField(),
        "approved_at": DT(allow_null=True),
        "approved_by": Person(allow_null=True),
        "bootstrap": serializers.BooleanField(),
        "security_keys": serializers.IntegerField(),
        "last_login_at": DT(allow_null=True),
    },
)
AgentCreated = doc_serializer(
    "KyuAgentCreated",
    {
        "user_id": UUID(),
        "assignment_id": UUID(),
        "email": serializers.EmailField(),
        "role": serializers.CharField(),
        "approved": serializers.BooleanField(),
    },
)
WebAuthnOptions = doc_serializer(
    "KyuWebAuthnOptions",
    {"public_key": serializers.JSONField(help_text="À passer tel quel (après décodage base64url) à navigator.credentials.create()/get().")},
)
WebAuthnVerified = doc_serializer(
    "KyuWebAuthnVerified", {"verified": serializers.BooleanField(), "expires_in_seconds": serializers.IntegerField()}
)
WebAuthnKey = doc_serializer(
    "KyuWebAuthnKey",
    {
        "id": UUID(),
        "name": serializers.CharField(),
        "attachment": serializers.CharField(),
        "created_at": DT(),
        "last_used_at": DT(allow_null=True),
    },
)
Parameter = doc_serializer(
    "KyuParameter",
    {
        "key": serializers.CharField(),
        "value": serializers.JSONField(allow_null=True),
        "default": serializers.JSONField(allow_null=True),
        "unit": serializers.CharField(),
        "label": serializers.CharField(),
        "used_by": serializers.CharField(),
        "kind": serializers.ChoiceField(choices=["int", "list"]),
        "nullable": serializers.BooleanField(),
        "minimum": serializers.IntegerField(allow_null=True),
        "maximum": serializers.IntegerField(allow_null=True),
        "addition": serializers.BooleanField(help_text="Paramètre ajouté au tableau de la section 12."),
        "notes": serializers.CharField(),
    },
)
AdminUniversity = doc_serializer(
    "KyuAdminUniversity",
    {
        "id": UUID(),
        "name": serializers.CharField(),
        "status": serializers.ChoiceField(choices=UniversityStatus.values),
        "acronym": serializers.CharField(allow_null=True),
        "official_code": serializers.CharField(allow_null=True),
        "verification_source": serializers.CharField(allow_null=True),
        "registrar_contacts": serializers.JSONField(allow_null=True),
        "proposed_by_id": UUID(allow_null=True),
        "verified_by_id": UUID(allow_null=True),
        "verified_at": DT(allow_null=True),
    },
    "Fiche université complète (champs principaux documentés ; toutes les colonnes sont renvoyées).",
)
RejectReasons = RejectReason.values
