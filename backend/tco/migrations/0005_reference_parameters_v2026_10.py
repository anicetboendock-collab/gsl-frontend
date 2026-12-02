import copy

from django.db import migrations

# Pack developpeur v3.1 (calculateurs de reference version 2026.10, note methodologique v2026.10) :
# nouveau jeu de parametres de reference, sans jamais modifier les versions enregistrees (declencheur
# `tco_parameter_sets_immutable`). Le nouveau jeu part du jeu actif et ne change que les valeurs encore
# egales a celles des premiers prototypes : une valeur deja republiee par l'administration est conservee.
# Copie figee des deltas : une migration ne doit pas dependre du code courant.
MARK = "Calculateurs de référence v2026.10 (pack développeur v3.1)"
CHANGE_TEXTS = {
    "lr": "taux d'apprentissage par défaut d'une saisie vierge porté de 85 à 90 %",
    "f7": "repère f7 sourcé (passage moyen à Kasumbalesa supérieur à 100 heures, TradeMark Africa, 2026)",
}
OLD_LEARNING_RATE, NEW_LEARNING_RATE = 85, 90
F7_OLD_NOTE = "casse, vol, surestaries, attente à Kasumbalesa"
F7_NEW_NOTE = "casse, vol, surestaries ; passage moyen à Kasumbalesa supérieur à 100 heures (TradeMark Africa, 2026)"


def apply_deltas(values: dict) -> list[str]:
    changed = []
    if values.get("default_learning_rate", OLD_LEARNING_RATE) == OLD_LEARNING_RATE:
        values["default_learning_rate"] = NEW_LEARNING_RATE
        changed.append("lr")
    for item in values.get("factors") or []:
        if isinstance(item, dict) and item.get("key") == "f7" and item.get("note", F7_OLD_NOTE) == F7_OLD_NOTE:
            item["note"] = F7_NEW_NOTE
            changed.append("f7")
    return changed


def publish_v2026_10(apps, schema_editor):
    ReferenceParameterSet = apps.get_model("tco", "ReferenceParameterSet")
    if ReferenceParameterSet.objects.filter(note__startswith=MARK).exists():
        return
    current = ReferenceParameterSet.objects.filter(is_active=True).first() or ReferenceParameterSet.objects.order_by("-version").first()
    if current is None:  # base sans jeu : services.active_parameter_set() amorcera les valeurs courantes
        return
    values = copy.deepcopy(current.values)
    changed = apply_deltas(values)
    if not changed:
        return
    note = f"{MARK} : " + " ; ".join(CHANGE_TEXTS[k] for k in changed) + "."
    last = ReferenceParameterSet.objects.order_by("-version").values_list("version", flat=True).first() or 0
    if current.is_active:
        current.is_active = False
        current.save(update_fields=["is_active"])
    ReferenceParameterSet.objects.create(version=last + 1, values=values, note=note, is_active=True)


class Migration(migrations.Migration):
    dependencies = [("tco", "0004_jury_special_tco_shares")]
    # Pas de retour arriere : les jeux de parametres ne se suppriment jamais (declencheur en base).
    operations = [migrations.RunPython(publish_v2026_10, migrations.RunPython.noop)]
