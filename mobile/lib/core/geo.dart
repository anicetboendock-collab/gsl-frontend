/// Règles géographiques appliquées AVANT l'enregistrement d'un formulaire.
///
/// Elles reproduisent celles du serveur (`backend/collecte/engine.py`) :
/// - précision GPS <= `maxGpsAccuracyM` de la campagne ;
/// - point dans le polygone GeoJSON de la concession (coordonnées
///   `[longitude, latitude]`), un point situé exactement sur la limite est
///   accepté (le serveur utilise `covers` de Shapely).
///
/// Les contrôles portent sur les valeurs ARRONDIES qui seront envoyées
/// (6 décimales pour les coordonnées, 2 pour la précision), pour que le
/// verdict local soit identique à celui du serveur.
library;

import 'dart:math' as math;

import 'formatting.dart';

/// Point géographique (degrés décimaux).
class GeoPoint {
  const GeoPoint(this.latitude, this.longitude);
  final double latitude;
  final double longitude;
}

/// Tolérance numérique pour le test « sur la limite » (en degrés, ~1 µm).
const double _edgeEpsilon = 1e-11;

/// Vrai si [p] est sur le segment [a]-[b] (coordonnées [x=lon, y=lat]).
bool _onSegment(double px, double py, double ax, double ay, double bx, double by) {
  final cross = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  if (cross.abs() > _edgeEpsilon) return false;
  final withinX = px >= (ax < bx ? ax : bx) - _edgeEpsilon && px <= (ax > bx ? ax : bx) + _edgeEpsilon;
  final withinY = py >= (ay < by ? ay : by) - _edgeEpsilon && py <= (ay > by ? ay : by) + _edgeEpsilon;
  return withinX && withinY;
}

/// Résultat du test d'un point contre un anneau.
enum RingPosition { inside, outside, onEdge }

/// Lancer de rayon (ray casting) sur un anneau GeoJSON `[[lon, lat], ...]`.
RingPosition pointInRing(GeoPoint point, List<List<double>> ring) {
  final x = point.longitude;
  final y = point.latitude;
  var inside = false;
  final n = ring.length;
  if (n < 3) return RingPosition.outside;
  for (var i = 0, j = n - 1; i < n; j = i++) {
    final xi = ring[i][0], yi = ring[i][1];
    final xj = ring[j][0], yj = ring[j][1];
    if (_onSegment(x, y, xj, yj, xi, yi)) return RingPosition.onEdge;
    final crosses = (yi > y) != (yj > y);
    if (crosses) {
      final xIntersect = (xj - xi) * (y - yi) / (yj - yi) + xi;
      if (x < xIntersect) inside = !inside;
    }
  }
  return inside ? RingPosition.inside : RingPosition.outside;
}

/// Convertit les coordonnées JSON (nombres int/double) d'un anneau.
List<List<double>> _ring(dynamic raw) => [
      for (final pt in raw as List) [(pt as List)[0].toDouble() as double, pt[1].toDouble() as double],
    ];

bool _inPolygonRings(GeoPoint point, List rings) {
  if (rings.isEmpty) return false;
  final outer = pointInRing(point, _ring(rings.first));
  if (outer == RingPosition.outside) return false;
  if (outer == RingPosition.onEdge) return true;
  // Trous : un point strictement à l'intérieur d'un trou est hors du polygone,
  // un point sur la limite d'un trou reste couvert.
  for (final hole in rings.skip(1)) {
    if (pointInRing(point, _ring(hole)) == RingPosition.inside) return false;
  }
  return true;
}

/// Vrai si [point] est couvert par la géométrie GeoJSON (Polygon ou
/// MultiPolygon). Toute géométrie invalide renvoie faux (refus prudent).
bool pointInGeoJson(GeoPoint point, Map<String, dynamic> geometry) {
  try {
    final type = geometry['type'];
    final coords = geometry['coordinates'] as List;
    if (type == 'Polygon') return _inPolygonRings(point, coords);
    if (type == 'MultiPolygon') {
      return coords.any((poly) => _inPolygonRings(point, poly as List));
    }
  } catch (_) {
    return false;
  }
  return false;
}

/// Verdict du contrôle GPS avant enregistrement.
class GpsCheck {
  const GpsCheck({required this.accuracyOk, required this.insidePerimeter, required this.mocked});
  final bool accuracyOk;
  final bool insidePerimeter;
  final bool mocked;

  bool get accepted => accuracyOk && insidePerimeter && !mocked;

  List<String> get reasons => [
        if (mocked) 'Position simulée détectée : désactivez toute application de fausse localisation.',
        if (!accuracyOk) 'Précision GPS insuffisante.',
        if (!insidePerimeter) 'Position hors du périmètre de la concession ciblée.',
      ];
}

/// Porte de précision : la valeur envoyée (arrondie au centième) doit être
/// <= au maximum de la campagne (chaîne décimale, ex. "10" ou "7.5").
bool accuracyWithinLimit(double accuracyM, String maxGpsAccuracyM) {
  if (accuracyM.isNaN || accuracyM < 0) return false;
  final sent = decimalToCents(formatAccuracy(accuracyM));
  final max = decimalToCents(maxGpsAccuracyM);
  return sent <= max;
}

/// Contrôle complet d'une position, sur les valeurs telles qu'envoyées.
GpsCheck checkPosition({
  required double latitude,
  required double longitude,
  required double accuracyM,
  required String maxGpsAccuracyM,
  required Map<String, dynamic> polygon,
  bool mocked = false,
}) {
  final sentPoint = GeoPoint(double.parse(formatCoordinate(latitude)), double.parse(formatCoordinate(longitude)));
  return GpsCheck(
    accuracyOk: accuracyWithinLimit(accuracyM, maxGpsAccuracyM),
    insidePerimeter: pointInGeoJson(sentPoint, polygon),
    mocked: mocked,
  );
}

const double _earthRadiusM = 6371000;

/// Distance haversine en mètres (même formule que `engine.distance_m`).
double distanceM(double lat1, double lon1, double lat2, double lon2) {
  double rad(double d) => d * math.pi / 180;
  final p1 = rad(lat1), p2 = rad(lat2);
  final dp = p2 - p1, dl = rad(lon2 - lon1);
  final h = math.pow(math.sin(dp / 2), 2) + math.cos(p1) * math.cos(p2) * math.pow(math.sin(dl / 2), 2);
  return 2 * _earthRadiusM * math.asin(math.sqrt(h));
}

/// Doublon par position (règle serveur `duplicate_radius_m`) : un point à
/// moins de [radiusM] d'un autre formulaire de la même chefferie est écarté.
/// Un rayon <= 0 désactive le contrôle.
bool isPositionDuplicate(GeoPoint point, Iterable<GeoPoint> others, double radiusM) =>
    radiusM > 0 && others.any((o) => distanceM(point.latitude, point.longitude, o.latitude, o.longitude) < radiusM);
