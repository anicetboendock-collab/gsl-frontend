"""
Barometre citoyen de l'acceptabilite (note GCL-SITE-2026-11-BAR du 14 novembre 2026).

- Dix categories de la section 2. Correspondance des anciennes categories :
  EAU (« Eau et sante ») -> ENVIRONNEMENT (« Environnement et sante ») ;
  NUISANCES (« Nuisances, pollution, tirs de mines ») -> ENVIRONNEMENT ;
  INFRASTRUCTURES (« Ouvrages RSE (ecoles, forages, routes) ») -> ENGAGEMENTS (« Engagements envers la communaute ») ;
  EMPLOI, TERRES, SECURITE et AUTRE gardent leur code (libelles elargis).
- Entreprise ou site hors de la liste des concessions (`other_entity`, `entity` facultatif).
- Lieu elargi a 200 caracteres ; photo facultative (piece securisee).
- Libelles de statut alignes sur les etapes publiques (reception, transmission, reponse de l'entreprise, cloture).
"""
import django.db.models.deletion
from django.db import migrations, models

FORWARD = {"EAU": "ENVIRONNEMENT", "NUISANCES": "ENVIRONNEMENT", "INFRASTRUCTURES": "ENGAGEMENTS"}
# Retour arriere : les nouvelles categories sans equivalent exact retombent sur la plus proche de l'ancienne liste
# (EAU et NUISANCES ayant ete fusionnees, ENVIRONNEMENT redevient NUISANCES).
BACKWARD = {
    "ENVIRONNEMENT": "NUISANCES",
    "ENGAGEMENTS": "INFRASTRUCTURES",
    "SALAIRES": "EMPLOI",
    "SOUS_TRAITANCE": "EMPLOI",
    "PRETE_NOM": "AUTRE",
    "BONNE_PRATIQUE": "AUTRE",
}


def _remap(apps, mapping):
    Grievance = apps.get_model("doleances", "Grievance")
    for old, new in mapping.items():
        Grievance.objects.filter(category=old).update(category=new)


def forward(apps, schema_editor):
    _remap(apps, FORWARD)


def backward(apps, schema_editor):
    _remap(apps, BACKWARD)
    Grievance = apps.get_model("doleances", "Grievance")
    if Grievance.objects.filter(entity__isnull=True).exists():
        raise RuntimeError(
            "Retour arriere impossible : des signalements visent une entreprise hors de la liste des concessions."
        )


class Migration(migrations.Migration):
    dependencies = [
        ("arbitrage", "0004_outcome_labels"),
        ("documents", "0008_libelles_mpme_attestation"),
        ("doleances", "0003_rup_reports"),
    ]

    operations = [
        migrations.AlterField(
            model_name="grievance",
            name="category",
            field=models.CharField(
                choices=[
                    ("EMPLOI", "Emploi local"),
                    ("SALAIRES", "Salaires et conditions de travail"),
                    ("SOUS_TRAITANCE", "Sous-traitance et achats locaux"),
                    ("PRETE_NOM", "Prête-nom"),
                    ("ENGAGEMENTS", "Engagements envers la communauté"),
                    ("ENVIRONNEMENT", "Environnement et santé"),
                    ("TERRES", "Terres et ressources"),
                    ("SECURITE", "Sécurité et respect des personnes"),
                    ("BONNE_PRATIQUE", "Bonne pratique à saluer"),
                    ("AUTRE", "Autre"),
                ],
                max_length=16,
            ),
        ),
        migrations.RunPython(forward, backward),
        migrations.AlterField(
            model_name="grievance",
            name="status",
            field=models.CharField(
                choices=[
                    ("RECEIVED", "Réception"),
                    ("ACKNOWLEDGED", "Pris en compte par l'entreprise"),
                    ("IN_PROGRESS", "En traitement"),
                    ("RESOLVED", "Clôture : résolu"),
                    ("REJECTED", "Clôture : non recevable"),
                ],
                default="RECEIVED",
                max_length=16,
            ),
        ),
        migrations.AlterField(
            model_name="grievance",
            name="entity",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="grievances",
                to="arbitrage.evaluatedentity",
            ),
        ),
        migrations.AddField(
            model_name="grievance",
            name="other_entity",
            field=models.CharField(blank=True, default="", max_length=200),
        ),
        migrations.AlterField(
            model_name="grievance",
            name="chefferie",
            field=models.CharField(max_length=200),
        ),
        migrations.AddField(
            model_name="grievance",
            name="photo",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="+",
                to="documents.document",
            ),
        ),
        migrations.AddConstraint(
            model_name="grievance",
            constraint=models.CheckConstraint(
                condition=models.Q(("entity__isnull", False), models.Q(("other_entity", ""), _negated=True), _connector="OR"),
                name="grievance_entity_or_other",
            ),
        ),
    ]
