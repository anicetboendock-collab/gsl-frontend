#!/usr/bin/env python3
"""
Carte de la RDC des illustrations du site public : contour exact du pays, grands cours d'eau,
lacs et repères des villes où le Programme agit selon ses contenus (Kinshasa, Kolwezi, Lubumbashi :
agenda du Programme, src/lib/agenda-programme.ts).

Source : Natural Earth (domaine public, https://www.naturalearthdata.com), dépôt
github.com/nvkelso/natural-earth-vector (fichiers GeoJSON) :
  - ne_10m_admin_0_countries : contour du pays (ADM0_A3 = COD) ;
  - ne_50m_rivers_lake_centerlines : Congo, Lualaba, Kasaï, Oubangui (découpés au contour) ;
  - ne_50m_lakes : lacs touchant le pays (Tanganyika, Kivu, Édouard, Albert, Moero, Mai-Ndombe...) ;
  - ne_10m_populated_places_simple : coordonnées des villes.
Les limites de provinces ne sont PAS tracées : Natural Earth (admin 1, version 5.x) n'a encore que
les 11 anciennes provinces de la RDC, pas les 26 provinces actuelles (découpage de 2015).

Projection équirectangulaire (échelle des longitudes corrigée par cos(latitude moyenne)),
géométrie simplifiée (Douglas-Peucker, shapely), coordonnées arrondies au dixième.

Usage (shapely est installé dans l'environnement du backend) :
  backend/.venv/bin/python -I scripts/generer-carte-rdc.py --cache /chemin/vers/un/dossier/vide
Les fichiers Natural Earth sont téléchargés dans --cache s'ils n'y sont pas déjà (≈ 60 Mo, non versionnés).
Écrit : src/components/public/visuels/carte-rdc-data.ts et public/images/visuels/carte-rdc.svg.
"""

from __future__ import annotations

import argparse
import json
import math
import urllib.request
from pathlib import Path

from shapely.geometry import LineString, MultiLineString, MultiPolygon, Polygon, shape
from shapely.ops import unary_union

BASE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
FILES = {
    "admin0": "ne_10m_admin_0_countries.geojson",
    "rivers": "ne_50m_rivers_lake_centerlines.geojson",
    "lakes": "ne_50m_lakes.geojson",
    "places": "ne_10m_populated_places_simple.geojson",
}
RIVERS = {"Congo", "Lualaba", "Kasai", "Ubangi"}
CITIES = ["Kinshasa", "Kolwezi", "Lubumbashi"]

ROOT = Path(__file__).resolve().parent.parent
OUT_TS = ROOT / "src/components/public/visuels/carte-rdc-data.ts"
OUT_SVG = ROOT / "public/images/visuels/carte-rdc.svg"

WIDTH = 600  # largeur du cadre SVG ; la hauteur suit les proportions du pays
PAD = 8
TOL_COUNTRY = 0.025  # degrés
TOL_WATER = 0.05


def load(cache: Path, key: str) -> dict:
    path = cache / FILES[key]
    if not path.exists():
        print(f"Téléchargement de {FILES[key]}…")
        urllib.request.urlretrieve(BASE + FILES[key], path)  # noqa: S310 (adresse fixe, https)
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", required=True, type=Path)
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)

    country = next(
        shape(f["geometry"]) for f in load(args.cache, "admin0")["features"] if f["properties"]["ADM0_A3"] == "COD"
    )
    # Le pays seul (les îlots minuscules disparaissent à cette échelle).
    polys = [p for p in getattr(country, "geoms", [country]) if p.area > 0.005]
    country = MultiPolygon(polys) if len(polys) > 1 else polys[0]
    minx, miny, maxx, maxy = country.bounds
    lat0 = math.radians((miny + maxy) / 2)
    kx = math.cos(lat0)
    scale = (WIDTH - 2 * PAD) / ((maxx - minx) * kx)
    height = round((maxy - miny) * scale + 2 * PAD)

    def pt(lon: float, lat: float) -> tuple[float, float]:
        return (round(PAD + (lon - minx) * kx * scale, 1), round(PAD + (maxy - lat) * scale, 1))

    def fmt(v: float) -> str:
        s = f"{v:.1f}".rstrip("0").rstrip(".")
        return s if s != "-0" else "0"

    def ring_path(coords, closed: bool) -> str:
        pts = [pt(x, y) for x, y in coords]
        dedup = [pts[0]]
        for p in pts[1:]:
            if p != dedup[-1]:
                dedup.append(p)
        if closed and len(dedup) > 1 and dedup[-1] == dedup[0]:
            dedup = dedup[:-1]
        d = "M" + " ".join(f"{fmt(x)} {fmt(y)}" for x, y in dedup)
        return d + ("Z" if closed else "")

    def poly_path(geom) -> str:
        parts = []
        for p in getattr(geom, "geoms", [geom]):
            if not isinstance(p, Polygon) or p.is_empty:
                continue
            parts.append(ring_path(p.exterior.coords, True))
            parts.extend(ring_path(i.coords, True) for i in p.interiors)
        return "".join(parts)

    def line_path(geom) -> str:
        parts = []
        for g in getattr(geom, "geoms", [geom]):
            if isinstance(g, LineString) and not g.is_empty and g.length > 0.2:
                parts.append(ring_path(g.coords, False))
        return "".join(parts)

    country_s = country.simplify(TOL_COUNTRY, preserve_topology=True)
    zone = country.buffer(0.02)

    rivers = [
        shape(f["geometry"]).intersection(zone)
        for f in load(args.cache, "rivers")["features"]
        if f["properties"].get("name") in RIVERS
    ]
    rivers_s = unary_union(rivers).simplify(TOL_WATER)
    if isinstance(rivers_s, LineString):
        rivers_s = MultiLineString([rivers_s])

    lakes = [
        shape(f["geometry"]).intersection(zone)
        for f in load(args.cache, "lakes")["features"]
        if shape(f["geometry"]).intersects(country) and shape(f["geometry"]).area > 0.02
    ]
    lakes_s = unary_union(lakes).simplify(TOL_WATER, preserve_topology=True)

    places = {
        f["properties"]["name"]: (f["properties"]["longitude"], f["properties"]["latitude"])
        for f in load(args.cache, "places")["features"]
        if f["properties"].get("adm0_a3") == "COD" and f["properties"]["name"] in CITIES
    }
    missing = [c for c in CITIES if c not in places]
    if missing:
        raise SystemExit(f"Villes introuvables dans Natural Earth : {missing}")
    cities = [{"name": c, "x": pt(*places[c])[0], "y": pt(*places[c])[1]} for c in CITIES]

    d_country = poly_path(country_s)
    d_rivers = line_path(rivers_s)
    d_lakes = poly_path(lakes_s)
    viewbox = f"0 0 {WIDTH} {height}"

    OUT_TS.parent.mkdir(parents=True, exist_ok=True)
    OUT_TS.write_text(
        "// Fichier généré par scripts/generer-carte-rdc.py — ne pas modifier à la main.\n"
        "// Source : Natural Earth (domaine public), naturalearthdata.com ; projection équirectangulaire.\n"
        "// Pas de limites de provinces : Natural Earth n'a que les 11 anciennes provinces, pas les 26 actuelles.\n\n"
        f'export const RDC_VIEWBOX = "{viewbox}";\n'
        f"export const RDC_WIDTH = {WIDTH};\n"
        f"export const RDC_HEIGHT = {height};\n\n"
        "/** Contour du pays (ADM0_A3 = COD). */\n"
        f'export const RDC_COUNTRY = "{d_country}";\n\n'
        "/** Congo, Lualaba, Kasaï, Oubangui (découpés au contour). */\n"
        f'export const RDC_RIVERS = "{d_rivers}";\n\n'
        "/** Lacs touchant le pays (partie située dans le pays). */\n"
        f'export const RDC_LAKES = "{d_lakes}";\n\n'
        "/** Villes où le Programme agit (agenda) : coordonnées Natural Earth projetées. */\n"
        f"export const RDC_CITIES = {json.dumps(cities, ensure_ascii=False)} as const;\n",
        encoding="utf-8",
    )

    circles = "".join(
        f'<circle cx="{fmt(c["x"])}" cy="{fmt(c["y"])}" r="5" fill="#E80000"/>' for c in cities
    )
    OUT_SVG.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{viewbox}" fill="none">'
        "<!-- Carte de la RDC, source Natural Earth (domaine public). Généré par scripts/generer-carte-rdc.py. -->"
        f'<path d="{d_country}" fill="#0050B8" fill-opacity="0.06" stroke="#0050B8" stroke-width="2" stroke-linejoin="round"/>'
        f'<path d="{d_lakes}" fill="#0050B8" fill-opacity="0.18"/>'
        f'<path d="{d_rivers}" stroke="#0050B8" stroke-opacity="0.45" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'
        f"{circles}</svg>\n",
        encoding="utf-8",
    )
    print(f"Carte écrite : {OUT_TS.relative_to(ROOT)} ({OUT_TS.stat().st_size} o), "
          f"{OUT_SVG.relative_to(ROOT)} ({OUT_SVG.stat().st_size} o), cadre {viewbox}")


if __name__ == "__main__":
    main()
