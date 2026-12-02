"""
Signalement d'une fiche obsolete ou erronee (analyse du 9 novembre 2026, §7 « Gouvernance et crédibilité »).

Un visiteur signale une page (guichet, sujet, problematique ou autre) : le signalement est route vers le responsable
de suivi du guichet concerne (`sujets.ResponsableGuichet`), sinon vers l'Incubateur. Aucune donnee de contact n'est
exigee ; si un courriel est laisse, il ne sert qu'a repondre au signalement.
"""

import uuid

from django.db import models

from fiches.catalog import PageKind, ReportReason, ReportStatus


class FicheReport(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=24, unique=True)
    # Chemin de la page signalee (« /guichets/gcl-mvcs », « /sujets/MPE-BOI-02 »...), toujours relatif au site.
    page_path = models.CharField(max_length=300)
    page_kind = models.CharField(max_length=10, choices=PageKind.choices, default=PageKind.AUTRE)
    # Identifiant de l'objet deduit du chemin (slug du guichet, code du sujet, identifiant de la problematique).
    object_ref = models.CharField(max_length=120, blank=True, default="")
    guichet = models.ForeignKey("guichets.Guichet", null=True, blank=True, on_delete=models.SET_NULL, related_name="fiche_reports")
    reason = models.CharField(max_length=12, choices=ReportReason.choices)
    description = models.TextField()
    contact_name = models.CharField(max_length=120, blank=True, default="")
    contact_email = models.CharField(max_length=255, blank=True, default="")
    # Destinataire : responsable de suivi du guichet, sinon l'Incubateur (`routed_to_user` nul).
    routed_to_user = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    routed_to_label = models.CharField(max_length=200)
    status = models.CharField(max_length=12, choices=ReportStatus.choices, default=ReportStatus.NEW, db_index=True)
    admin_notes = models.TextField(blank=True, default="")
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    closed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "fiche_reports"
        ordering = ["-created_at"]
