"""
Charge le referentiel administratif initial de la RDC (idempotent, sans ecriture
au journal d'audit : donnees de reference, pas une action d'un agent).

    python manage.py kyu_load_referentials

Les entrees existantes ne sont jamais modifiees (corrections de l'administrateur conservees).
"""

from django.core.management.base import BaseCommand
from django.db import transaction

from kyu.data.divisions_rdc import CITY_COMMUNES, KINSHASA_COMMUNES, PROVINCES
from kyu.models import AdminDivision


def _get(level: str, name: str, parent) -> tuple[AdminDivision, bool]:
    return AdminDivision.objects.get_or_create(level=level, name=name, parent=parent, defaults={"to_validate": True})


@transaction.atomic
def load_divisions() -> int:
    created = 0
    for province_name, (cities, territories) in PROVINCES.items():
        province, new = _get("PROVINCE", province_name, None)
        created += new
        for city_name in cities:
            city, new = _get("VILLE", city_name, province)
            created += new
            communes = KINSHASA_COMMUNES if province_name == "Kinshasa" else CITY_COMMUNES.get(city_name, [])
            for commune in communes:
                created += _get("COMMUNE", commune, city)[1]
        for territory in territories:
            created += _get("TERRITOIRE", territory, province)[1]
    return created


class Command(BaseCommand):
    help = "Charge le référentiel administratif initial (26 provinces, villes, territoires, communes), à valider."

    def handle(self, *args, **options):
        created = load_divisions()
        self.stdout.write(
            self.style.SUCCESS(f"Référentiel administratif : {created} entrée(s) créée(s), {AdminDivision.objects.count()} au total.")
        )
