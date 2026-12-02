import 'package:flutter_test/flutter_test.dart';
import 'package:gcl_brigades/core/geo.dart';

/// Même polygone que backend/collecte/tests/test_api.py ([lon, lat]).
final polygon = <String, dynamic>{
  'type': 'Polygon',
  'coordinates': [
    [
      [25.40, -10.75],
      [25.50, -10.75],
      [25.50, -10.65],
      [25.40, -10.65],
      [25.40, -10.75],
    ],
  ],
};

void main() {
  group('Point dans le polygone (lancer de rayon, GeoJSON [lon, lat])', () {
    test('intérieur', () {
      expect(pointInGeoJson(const GeoPoint(-10.70, 25.45), polygon), isTrue);
    });

    test('extérieur (cas du test serveur : latitude -10.6)', () {
      expect(pointInGeoJson(const GeoPoint(-10.60, 25.45), polygon), isFalse);
      expect(pointInGeoJson(const GeoPoint(-10.70, 25.51), polygon), isFalse);
    });

    test('sur une arête et sur un sommet : accepté (Shapely `covers`)', () {
      expect(pointInGeoJson(const GeoPoint(-10.75, 25.45), polygon), isTrue); // arête sud
      expect(pointInGeoJson(const GeoPoint(-10.70, 25.50), polygon), isTrue); // arête est
      expect(pointInGeoJson(const GeoPoint(-10.65, 25.40), polygon), isTrue); // sommet
    });

    test('inversion lat/lon détectée (le point inversé est hors zone)', () {
      expect(pointInGeoJson(const GeoPoint(25.45, -10.70), polygon), isFalse);
    });

    test('polygone concave et trou', () {
      final concave = <String, dynamic>{
        'type': 'Polygon',
        'coordinates': [
          [
            [0, 0], [10, 0], [10, 10], [5, 5], [0, 10], [0, 0], //
          ],
          [
            [2, 1], [3, 1], [3, 2], [2, 2], [2, 1], //
          ],
        ],
      };
      expect(pointInGeoJson(const GeoPoint(8, 5), concave), isFalse); // creux du « V »
      expect(pointInGeoJson(const GeoPoint(3, 5), concave), isTrue);
      expect(pointInGeoJson(const GeoPoint(1.5, 2.5), concave), isFalse); // dans le trou (x=2.5, y=1.5)
      expect(pointInGeoJson(const GeoPoint(1, 2), concave), isTrue); // limite du trou
    });

    test('géométrie invalide : refus', () {
      expect(pointInGeoJson(const GeoPoint(0, 0), {'type': 'Point', 'coordinates': [0, 0]}), isFalse);
      expect(pointInGeoJson(const GeoPoint(0, 0), {'type': 'Polygon'}), isFalse);
    });
  });

  group('Porte de précision GPS', () {
    test('<= maximum accepté, au-delà refusé', () {
      expect(accuracyWithinLimit(6.0, '10'), isTrue);
      expect(accuracyWithinLimit(10.0, '10'), isTrue);
      expect(accuracyWithinLimit(10.004, '10'), isTrue); // envoyé "10.00"
      expect(accuracyWithinLimit(10.005, '10'), isFalse); // envoyé "10.01"
      expect(accuracyWithinLimit(12.3, '10'), isFalse);
      expect(accuracyWithinLimit(7.5, '7.5'), isTrue);
      expect(accuracyWithinLimit(7.51, '7.5'), isFalse);
    });

    test('valeurs aberrantes refusées', () {
      expect(accuracyWithinLimit(double.nan, '10'), isFalse);
      expect(accuracyWithinLimit(-1, '10'), isFalse);
    });

    test('contrôle complet : précision, périmètre, position simulée', () {
      GpsCheck check(double lat, double lon, double acc, {bool mocked = false}) => checkPosition(
            latitude: lat,
            longitude: lon,
            accuracyM: acc,
            maxGpsAccuracyM: '10',
            polygon: polygon,
            mocked: mocked,
          );
      expect(check(-10.70, 25.45, 6).accepted, isTrue);
      expect(check(-10.70, 25.45, 11).accepted, isFalse);
      expect(check(-10.70, 25.45, 11).reasons, contains('Précision GPS insuffisante.'));
      expect(check(-10.60, 25.45, 3).insidePerimeter, isFalse);
      expect(check(-10.70, 25.45, 3, mocked: true).accepted, isFalse);
      // Le contrôle porte sur la valeur arrondie envoyée : -10.7500004 -> "-10.750000" (sur la limite).
      expect(check(-10.7500004, 25.45, 3).insidePerimeter, isTrue);
    });
  });

  group('Doublon par position (rayon de la campagne, 3 m par défaut)', () {
    // Mêmes cas que test_same_position_in_the_same_chefferie_is_a_duplicate (serveur).
    const first = GeoPoint(-10.700000, 25.450000);
    test('1 m : doublon ; 10 m : distinct ; rayon 0 : désactivé', () {
      expect(distanceM(-10.7, 25.45, -10.700009, 25.45), closeTo(1.0, 0.01));
      expect(isPositionDuplicate(const GeoPoint(-10.700009, 25.45), [first], 3), isTrue);
      expect(isPositionDuplicate(const GeoPoint(-10.700090, 25.45), [first], 3), isFalse);
      expect(isPositionDuplicate(const GeoPoint(-10.700009, 25.45), [first], 0), isFalse);
      expect(isPositionDuplicate(first, const [], 3), isFalse);
    });
  });
}
