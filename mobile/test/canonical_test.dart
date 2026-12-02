import 'package:flutter_test/flutter_test.dart';
import 'package:gcl_brigades/core/canonical.dart';
import 'package:gcl_brigades/core/formatting.dart';

/// Vecteurs produits par la VRAIE fonction Python
/// `collecte.services.canonical_submission` (après validation par le
/// sérialiseur DRF `SubmissionInput`, comme sur la route de synchronisation) :
///
/// ```sh
/// cd backend && DJANGO_SETTINGS_MODULE=config.settings .venv/bin/python -c "..."
/// ```
void main() {
  group('Vecteur 1 (serveur Python)', () {
    const input = CanonicalInput(
      clientSubmissionId: '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
      campaignId: '9b2c6f1e-8d4a-4c1b-9f3e-2a7d5c8e1b40',
      // Le sérialiseur DRF rogne les espaces : l'application aussi.
      householdId: '  MEN-0042 ',
      chefferie: 'Kawama',
      latitude: '-10.700123',
      longitude: '25.450001',
      gpsAccuracyM: '6.40',
      deviceCapturedAt: '2026-09-30T08:15:42Z',
      answers: {'AC2.1': 3, 'AC1.1': 4, 'AC10.2': 0, 'AC2.10': 2},
      photoHashes: [
        'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
        '0000000000000000000000000000000000000000000000000000000000000000',
      ],
    );

    test('chaîne canonique identique', () {
      expect(
        canonicalSubmission(input),
        '3f2504e0-4f89-11d3-9a0c-0305e82c3301|9b2c6f1e-8d4a-4c1b-9f3e-2a7d5c8e1b40|MEN-0042|Kawama|'
        '-10.700123|25.450001|6.40|2026-09-30T08:15:42Z|AC1.1=4,AC10.2=0,AC2.1=3,AC2.10=2|'
        '0000000000000000000000000000000000000000000000000000000000000000,'
        'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
      );
    });

    test('contentHash SHA-256 identique', () {
      expect(contentHash(input), '9e2afc52b679e44e982b02da0c532b8e0b1dd27ba5d362038ff90f5a41c65f7c');
    });
  });

  test('Vecteur 2 : UTF-8, coordonnées négatives proches de zéro, sans photo', () {
    const input = CanonicalInput(
      clientSubmissionId: 'A1B2C3D4-E5F6-4789-8ABC-DEF012345678', // majuscules -> minuscules (str(UUID))
      campaignId: '9b2c6f1e-8d4a-4c1b-9f3e-2a7d5c8e1b40',
      householdId: 'Ménage-É1',
      chefferie: 'Mutshatsha',
      latitude: '-0.000100',
      longitude: '-179.999999',
      gpsAccuracyM: '10.00',
      deviceCapturedAt: '2026-01-02T23:59:59Z',
      answers: {'Q1': 1},
      photoHashes: [],
    );
    expect(canonicalSubmission(input),
        'a1b2c3d4-e5f6-4789-8abc-def012345678|9b2c6f1e-8d4a-4c1b-9f3e-2a7d5c8e1b40|Ménage-É1|Mutshatsha|'
        '-0.000100|-179.999999|10.00|2026-01-02T23:59:59Z|Q1=1|');
    expect(contentHash(input), '105a48d74057723f9106f80928bc70d2d0cdd533a713065ccddef0c936c54231');
  });

  test('modifier une réponse change l\'empreinte', () {
    CanonicalInput make(int v) => CanonicalInput(
          clientSubmissionId: 'a1b2c3d4-e5f6-4789-8abc-def012345678',
          campaignId: 'c',
          householdId: 'H',
          chefferie: 'K',
          latitude: '1.000000',
          longitude: '2.000000',
          gpsAccuracyM: '3.00',
          deviceCapturedAt: '2026-01-01T00:00:00Z',
          answers: {'AC1.1': v},
          photoHashes: const [],
        );
    expect(contentHash(make(3)), isNot(contentHash(make(2))));
  });

  group('Formats envoyés au serveur', () {
    test('coordonnées à 6 décimales, précision à 2', () {
      expect(formatCoordinate(-10.7), '-10.700000');
      expect(formatCoordinate(25.4500004), '25.450000');
      expect(formatCoordinate(-0.0000001), '0.000000');
      expect(formatAccuracy(6.4), '6.40');
      expect(formatAccuracy(9.999), '10.00');
    });

    test('horodatage UTC à la seconde, format YYYY-MM-DDTHH:MM:SSZ', () {
      final local = DateTime.utc(2026, 9, 30, 8, 15, 42, 987).toLocal();
      expect(formatUtcSeconds(local), '2026-09-30T08:15:42Z');
      expect(RegExp(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$').hasMatch(formatUtcSeconds(DateTime.now())), isTrue);
    });

    test('repli ASCII pour le bandeau incrusté', () {
      expect(asciiFold('Précision ± 5 m — Kolwézi'), 'Precision +/- 5 m - Kolwezi');
    });
  });
}
