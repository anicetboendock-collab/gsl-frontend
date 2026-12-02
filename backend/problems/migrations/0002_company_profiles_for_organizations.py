"""
Un donneur d'ordre (PRINCIPAL) est avant tout une entreprise : il soumet des
problematiques, rattachees a son profil entreprise (accounts.CompanyProfile).

L'inscription cree ce profil pour les roles PRINCIPAL et SME, mais les comptes
crees hors inscription publique (jeu de demonstration, administration) n'en ont
pas. Cette migration de donnees cree le profil manquant, au nom de l'entite
evaluee du compte (arbitrage.EvaluatedEntity) s'il en a declare une, sinon au
nom du compte. Un profil qui porte encore le nom par defaut de l'inscription
(nom du compte) est aligne sur l'entite evaluee. Idempotente ; sans effet au
retour arriere.
"""
from django.db import migrations

ORGANIZATION_ROLES = ("PRINCIPAL", "SME")
FIELDS = (("name", 200), ("rccm", 60), ("nif", 60), ("sector", 120))


def create_company_profiles(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    UserRoleAssignment = apps.get_model("accounts", "UserRoleAssignment")
    CompanyProfile = apps.get_model("accounts", "CompanyProfile")
    EvaluatedEntity = apps.get_model("arbitrage", "EvaluatedEntity")

    user_ids = set(UserRoleAssignment.objects.filter(role__in=ORGANIZATION_ROLES).values_list("user_id", flat=True))
    for user in User.objects.filter(id__in=user_ids):
        entity = EvaluatedEntity.objects.filter(owner_id=user.id).order_by("created_at").first()
        from_entity = {f: getattr(entity, f)[:size] for f, size in FIELDS if getattr(entity, f)} if entity else {}
        profile = CompanyProfile.objects.filter(user_id=user.id).first()
        if profile is None:
            CompanyProfile.objects.create(user_id=user.id, **{"name": user.full_name[:200], **from_entity})
        elif from_entity and profile.name == user.full_name:
            changed = [f for f, value in from_entity.items() if getattr(profile, f) != value]
            for f in changed:
                setattr(profile, f, from_entity[f])
            if changed:
                profile.save(update_fields=changed)


class Migration(migrations.Migration):
    dependencies = [
        ("problems", "0001_initial"),
        ("accounts", "0004_alter_userroleassignment_role"),
        ("arbitrage", "0005_remove_tenders_and_icv"),
    ]

    operations = [migrations.RunPython(create_company_profiles, migrations.RunPython.noop)]
