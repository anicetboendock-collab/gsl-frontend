"""
Charge les grilles v1 (extraites des 4 classeurs de la Coordination), le jeu de
seuils v1, puis les revisions de grilles issues de classeurs de reference plus
recents (`REVISIONS`).

Idempotent :
- une grille v1 deja presente dans sa version n'est pas reecrite ;
- une revision est reconnue a son classeur source (`source_url`) : si une version
  de la grille porte deja ce classeur (chargee ici, ou copiee depuis elle par une
  revision publiee ensuite par l'administration), rien n'est fait. Sinon elle est
  publiee en version N+1 et la version publiee precedente passe RETIRED ; elle est
  conservee, et les evaluations et decisions qui la referencent ne changent pas.
"""
import json
from decimal import Decimal
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from arbitrage.models import Criterion, GridStatus, GridTemplate, Pillar, ThresholdSet
from core.audit import write_audit_log

FIXTURES = Path(__file__).resolve().parents[2] / "fixtures"
FIXTURE = FIXTURES / "grids_v1.json"
# Revisions, dans l'ordre de publication. Fichiers generes par arbitrage/tests/excel_parity/generate.py.
REVISIONS = [FIXTURES / "grids_v2_pack_v31.json"]


def _create_grid(g: dict, version: int, change_note: str) -> tuple[GridTemplate, int]:
    grid = GridTemplate.objects.create(
        code=g["code"],
        version=version,
        title=g["title"],
        status=GridStatus.PUBLISHED,
        max_total=Decimal(str(g["max_total"])),
        pillar_minimums=g.get("pillar_minimums") or {},
        source_url=g.get("source_url", ""),
        source_date=g.get("source_date"),
        change_note=change_note,
        published_at=timezone.now(),
    )
    order = 0
    for p_index, p in enumerate(g["pillars"]):
        pillar = Pillar.objects.create(
            grid=grid, code=p["code"], kind=p.get("kind", "PILIER"), title=p["title"],
            max_points=Decimal(str(p["max_points"])), order=p_index,
        )
        for c in p["criteria"]:
            order += 1
            Criterion.objects.create(
                grid=grid, pillar=pillar, ref=c["ref"], label=c["label"], scale=c["scale"],
                max_points=Decimal(str(c["max_points"])), proof=c.get("proof", ""),
                control_body=c.get("control_body", ""), sheet_row=c["sheet_row"],
                is_lock=c.get("is_lock", False), order=order,
            )
    return grid, order


def _load_revision(path: Path, stdout=None) -> None:
    for g in json.loads(path.read_text(encoding="utf-8"))["grids"]:
        if GridTemplate.objects.filter(code=g["code"], source_url=g["source_url"]).exists():
            continue
        previous = GridTemplate.objects.select_for_update().filter(code=g["code"]).order_by("-version").first()
        grid, count = _create_grid(g, (previous.version + 1) if previous else 1, g["change_note"])
        retired = list(
            GridTemplate.objects.filter(code=g["code"], status=GridStatus.PUBLISHED).exclude(id=grid.id).values_list("version", flat=True)
        )
        GridTemplate.objects.filter(code=g["code"], status=GridStatus.PUBLISHED).exclude(id=grid.id).update(status=GridStatus.RETIRED)
        write_audit_log(
            action="arbitrage.grid_versioned",
            resource_type="GridTemplate",
            resource_id=grid.id,
            before={"retiredVersions": retired},
            after={"version": grid.version, "source": g["source_url"], "sha256": g.get("source_sha256", ""), "note": g["change_note"]},
        )
        if stdout:
            stdout.write(f"Grille {grid.code} v{grid.version} publiee ({count} criteres) ; versions retirees : {retired or 'aucune'}.")


def load_referentials(stdout=None) -> None:
    data = json.loads(FIXTURE.read_text(encoding="utf-8"))
    with transaction.atomic():
        for g in data["grids"]:
            if GridTemplate.objects.filter(code=g["code"], version=g["version"]).exists():
                continue
            grid, count = _create_grid(g, g["version"], "Version initiale importee des classeurs de la Coordination.")
            if stdout:
                stdout.write(f"Grille {grid.code} v{grid.version} chargee ({count} criteres).")
        if not ThresholdSet.objects.exists():
            ThresholdSet.objects.create(version=1, is_active=True, note="Seuils unifies 35/60/85 (MoU, classeurs).")
            if stdout:
                stdout.write("Seuils v1 actives.")
        for path in REVISIONS:
            _load_revision(path, stdout)


class Command(BaseCommand):
    help = "Charge les grilles d'evaluation (v1 puis revisions des classeurs de reference) et les seuils du moteur d'arbitrage."

    def handle(self, *args, **options):
        load_referentials(self.stdout)
