"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError, HelpText, Input, Label, Textarea } from "@/components/ui/form-fields";
import { cn } from "@/lib/cn";

export interface GeoPolygon {
  type: "Polygon";
  coordinates: number[][][];
}

interface Vertex {
  lat: string;
  lon: string;
}

/**
 * Saisie du perimetre d'une campagne sans fond de carte (la CSP interdit les
 * tuiles externes) : liste de sommets latitude / longitude ou collage d'un
 * GeoJSON. L'apercu est un simple trace SVG du contour. GeoJSON impose
 * l'ordre [longitude, latitude] ; l'anneau est ferme automatiquement.
 */
export function PolygonEditor({ onChange }: { onChange: (polygon: GeoPolygon | null) => void }) {
  const [mode, setMode] = useState<"vertices" | "geojson">("vertices");
  const [vertices, setVertices] = useState<Vertex[]>([
    { lat: "", lon: "" },
    { lat: "", lon: "" },
    { lat: "", lon: "" },
  ]);
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string>();
  const [polygon, setPolygon] = useState<GeoPolygon | null>(null);

  useEffect(() => {
    const result = mode === "vertices" ? fromVertices(vertices) : fromGeoJson(raw);
    setError(result.error);
    setPolygon(result.polygon);
    onChange(result.polygon);
    // onChange est stable cote appelant (setter d'etat) : pas de dependance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, vertices, raw]);

  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-lg border border-border p-0.5 text-sm" role="tablist">
        {(["vertices", "geojson"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={cn("focus-ring rounded-md px-3 py-1.5", mode === m ? "bg-primary-50 text-primary-700" : "text-muted-foreground")}
          >
            {m === "vertices" ? "Liste de sommets" : "Coller un GeoJSON"}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_220px]">
        {mode === "vertices" ? (
          <div className="space-y-2">
            {vertices.map((v, i) => (
              <div key={i} className="flex items-end gap-2">
                <span className="w-6 pb-2.5 text-xs text-muted-foreground">{i + 1}</span>
                <div className="flex-1">
                  {i === 0 && <Label htmlFor={`lat-${i}`}>Latitude</Label>}
                  <Input
                    id={`lat-${i}`}
                    aria-label={`Latitude du sommet ${i + 1}`}
                    inputMode="decimal"
                    placeholder="-10.7500"
                    value={v.lat}
                    onChange={(e) => setVertices((vs) => vs.map((x, j) => (j === i ? { ...x, lat: e.target.value } : x)))}
                  />
                </div>
                <div className="flex-1">
                  {i === 0 && <Label htmlFor={`lon-${i}`}>Longitude</Label>}
                  <Input
                    id={`lon-${i}`}
                    aria-label={`Longitude du sommet ${i + 1}`}
                    inputMode="decimal"
                    placeholder="25.4000"
                    value={v.lon}
                    onChange={(e) => setVertices((vs) => vs.map((x, j) => (j === i ? { ...x, lon: e.target.value } : x)))}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Supprimer le sommet ${i + 1}`}
                  disabled={vertices.length <= 3}
                  onClick={() => setVertices((vs) => vs.filter((_, j) => j !== i))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => setVertices((vs) => [...vs, { lat: "", lon: "" }])}>
              <Plus className="h-4 w-4" /> Ajouter un sommet
            </Button>
            <HelpText>Degrés décimaux (WGS 84), dans l&apos;ordre du contour. Le polygone est fermé automatiquement.</HelpText>
          </div>
        ) : (
          <div>
            <Label htmlFor="geojson">GeoJSON (Polygon ou Feature)</Label>
            <Textarea
              id="geojson"
              className="min-h-[180px] font-mono text-xs"
              placeholder='{"type":"Polygon","coordinates":[[[25.40,-10.75],[25.50,-10.75],[25.50,-10.65],[25.40,-10.65],[25.40,-10.75]]]}'
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
            />
            <HelpText>Coordonnées [longitude, latitude], comme l&apos;exporte QGIS ou geojson.io.</HelpText>
          </div>
        )}
        <PolygonPreview polygon={polygon} />
      </div>
      <FieldError message={error} />
    </div>
  );
}

export function PolygonPreview({ polygon, className }: { polygon: GeoPolygon | null; className?: string }) {
  const ring = polygon?.coordinates[0] ?? [];
  if (ring.length < 4) {
    return (
      <div className={cn("flex h-48 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground", className)}>
        Aperçu du périmètre
      </div>
    );
  }
  const lons = ring.map((p) => p[0]!);
  const lats = ring.map((p) => p[1]!);
  const [minX, maxX, minY, maxY] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const pts = ring.map(([lon, lat]) => `${(((lon! - minX) / span) * 90 + 5).toFixed(2)},${(((maxY - lat!) / span) * 90 + 5).toFixed(2)}`).join(" ");
  return (
    <div className={cn("rounded-xl border border-border bg-surface-muted/40 p-2", className)}>
      <svg viewBox="0 0 100 100" className="h-44 w-full" role="img" aria-label="Aperçu du contour de la campagne">
        <polygon points={pts} className="fill-primary-100 stroke-primary" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="text-center text-[11px] text-muted-foreground">
        {minY.toFixed(3)}…{maxY.toFixed(3)} lat · {minX.toFixed(3)}…{maxX.toFixed(3)} lon
      </p>
    </div>
  );
}

function fromVertices(vertices: Vertex[]): { polygon: GeoPolygon | null; error?: string } {
  const filled = vertices.filter((v) => v.lat.trim() !== "" || v.lon.trim() !== "");
  if (filled.length === 0) return { polygon: null };
  const points: number[][] = [];
  for (const [i, v] of filled.entries()) {
    const lat = Number(v.lat.replace(",", "."));
    const lon = Number(v.lon.replace(",", "."));
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) return { polygon: null, error: `Sommet ${i + 1} : latitude invalide.` };
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) return { polygon: null, error: `Sommet ${i + 1} : longitude invalide.` };
    points.push([lon, lat]);
  }
  return closeRing(points);
}

function fromGeoJson(raw: string): { polygon: GeoPolygon | null; error?: string } {
  if (!raw.trim()) return { polygon: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { polygon: null, error: "JSON invalide." };
  }
  let geom = parsed as { type?: string; coordinates?: unknown; geometry?: unknown; features?: { geometry?: unknown }[] };
  if (geom?.type === "FeatureCollection") geom = (geom.features?.[0]?.geometry ?? {}) as typeof geom;
  if (geom?.type === "Feature") geom = (geom.geometry ?? {}) as typeof geom;
  if (geom?.type !== "Polygon" || !Array.isArray(geom.coordinates) || !Array.isArray(geom.coordinates[0])) {
    return { polygon: null, error: "Un objet GeoJSON de type Polygon est attendu." };
  }
  const ring = (geom.coordinates[0] as unknown[]).map((p) => (Array.isArray(p) ? p.slice(0, 2).map(Number) : []));
  if (ring.some((p) => p.length !== 2 || p.some((n) => !Number.isFinite(n)) || Math.abs(p[0]!) > 180 || Math.abs(p[1]!) > 90)) {
    return { polygon: null, error: "Coordonnées invalides : [longitude, latitude] attendues." };
  }
  return closeRing(ring);
}

function closeRing(points: number[][]): { polygon: GeoPolygon | null; error?: string } {
  const ring = [...points];
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push([...first]);
  const distinct = new Set(ring.map((p) => p.join(","))).size;
  if (distinct < 3) return { polygon: null, error: "Au moins trois sommets distincts sont nécessaires." };
  return { polygon: { type: "Polygon", coordinates: [ring] } };
}
