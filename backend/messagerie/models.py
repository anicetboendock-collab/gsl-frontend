"""
Messagerie entre l'etudiant ou le chercheur et son professeur referent (plan d'integration du 6 novembre 2026,
§2.2 points 1 et 3).

- `Conversation` : UNE conversation par paire (candidat, professeur referent), ouverte automatiquement quand
  l'encadrement est accepte (`ApplicationEndorsement` SUPERVISOR ACCEPTED, ou encadreur d'un dossier de suivi),
  fermee en lecture seule quand le lien prend fin, rouverte s'il est retabli (messagerie.links).
  `kind` prepare la conversation etudiant / binome, qui n'est pas encore ouverte.
- `Message` : en AJOUT SEUL, impose par la base (declencheur PostgreSQL, migration 0002) : ni modification ni
  suppression, meme par l'application ou l'administration. L'historique fait foi en cas de differend ou de
  signalement ; une erreur se corrige par un nouveau message. Le texte est chiffre au repos (AES-256-GCM,
  core.crypto) : la base ne contient que du chiffre.
- `ParticipantState` : accuses de lecture (dernier message lu), compteur de non-lus, dernier recapitulatif e-mail.
- `MessageReport` : « Signaler ce message ». Le signalement est aussi depose au RUP (organe competent) ; il ouvre
  au responsable du suivi du Memoire-projet (FOLLOWUP_OFFICER) la lecture du seul message signale et des
  messages qui le precedent (`CONTEXT_MESSAGES`), chaque lecture etant journalisee.
"""

import uuid

from django.db import models

# Messages precedant le message signale, lisibles par le responsable du suivi pour comprendre le contexte.
CONTEXT_MESSAGES = 5


class ConversationKind(models.TextChoices):
    REFERENT = "REFERENT", "Étudiant ou chercheur et professeur référent"
    # Lot 2b (module Sujets, decision Q10) : jeune chercheur (`candidate`) et MPME (`professor`), ouverte a l'acceptation
    # d'une invitation de binome (`sujets.InvitationBinome`) ; memes regles d'acces (deux participants), chiffrement,
    # ajout seul et notifications. Jamais touchee par la synchronisation des liens d'encadrement (messagerie.links).
    BINOME = "BINOME", "Jeune chercheur et MPME (binôme sur un sujet)"


class ConversationStatus(models.TextChoices):
    OPEN = "OPEN", "Ouverte"
    CLOSED = "CLOSED", "Fermée (lecture seule)"


class Conversation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=16, choices=ConversationKind.choices, default=ConversationKind.REFERENT)
    # Etudiant (STUDENT) ou chercheur (RESEARCHER).
    candidate = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="candidate_conversations")
    professor = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="professor_conversations")
    status = models.CharField(max_length=8, choices=ConversationStatus.choices, default=ConversationStatus.OPEN)
    # Sujet de l'encadrement (problematique ou guichet), recalcule a chaque synchronisation du lien.
    subject = models.CharField(max_length=300, blank=True, default="")
    opened_at = models.DateTimeField(auto_now_add=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    closed_reason = models.CharField(max_length=300, blank=True, default="")
    last_message_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "chat_conversations"
        ordering = ["-last_message_at", "-created_at"]
        constraints = [models.UniqueConstraint(fields=["kind", "candidate", "professor"], name="uniq_chat_conversation_pair")]
        indexes = [models.Index(fields=["candidate", "status"]), models.Index(fields=["professor", "status"])]

    def participant_ids(self) -> tuple[str, str]:
        return str(self.candidate_id), str(self.professor_id)


class Message(models.Model):
    """Ajout seul (declencheur de la base) ; `body_encrypted` = texte chiffre AES-256-GCM (base64)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(Conversation, on_delete=models.PROTECT, related_name="messages")
    author = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    body_encrypted = models.TextField()
    attachment = models.ForeignKey("documents.Document", null=True, blank=True, on_delete=models.PROTECT, related_name="chat_messages")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "chat_messages"
        ordering = ["created_at"]
        indexes = [models.Index(fields=["conversation", "created_at"])]
        constraints = [
            # Une piece jointe n'est rattachee qu'a un seul message.
            models.UniqueConstraint(fields=["attachment"], condition=models.Q(attachment__isnull=False), name="uniq_chat_attachment")
        ]


class ParticipantState(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="states")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="+")
    # Accuse de lecture : tout message de l'autre participant cree jusqu'a cet instant est lu.
    last_read_at = models.DateTimeField(null=True, blank=True)
    # Recapitulatif e-mail des messages non lus : au plus un par heure et par conversation.
    last_digest_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "chat_participant_states"
        constraints = [models.UniqueConstraint(fields=["conversation", "user"], name="uniq_chat_participant_state")]


class ReportStatus(models.TextChoices):
    RECEIVED = "RECEIVED", "Reçu"
    REVIEWED = "REVIEWED", "Examiné par le responsable du suivi"


class MessageReport(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    message = models.ForeignKey(Message, on_delete=models.PROTECT, related_name="reports")
    reporter = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    # Categorie du RUP (doleances.models.ReportCategory) : determine l'organe competent.
    category = models.CharField(max_length=14)
    reason_encrypted = models.TextField(blank=True, default="")
    # Code de suivi du signalement depose au RUP (« Mes signalements »).
    rup_tracking_code = models.CharField(max_length=16, blank=True, default="")
    status = models.CharField(max_length=10, choices=ReportStatus.choices, default=ReportStatus.RECEIVED)
    review_note_encrypted = models.TextField(blank=True, default="")
    reviewed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "chat_message_reports"
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["message", "reporter"], name="uniq_chat_message_report")]
