import 'dart:convert';

import 'package:crypto/crypto.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gcl_brigades/core/altcha.dart';
import 'package:gcl_brigades/photo/overlay.dart';
import 'package:image/image.dart' as img;

void main() {
  group('Bandeau incrusté dans la photo', () {
    final info = OverlayInfo(
      campaignTitle: 'Baromètre IAC Kolwezi 2026',
      concession: 'Kamoto Mining SA',
      latitude: '-10.700000',
      longitude: '25.450000',
      accuracyM: '6.40',
      takenAt: DateTime.utc(2026, 9, 30, 8, 15, 42),
    );

    test('pixels modifiés en bas de l\'image, JPEG, empreinte = SHA-256 des octets finaux', () {
      final source = img.Image(width: 800, height: 600);
      img.fill(source, color: img.ColorRgb8(200, 200, 200));
      final result = burnOverlay(img.encodeJpg(source), info);

      expect(result.bytes.sublist(0, 2), [0xFF, 0xD8], reason: 'JPEG accepté par le serveur');
      expect(result.sha256, sha256.convert(result.bytes).toString());
      final out = img.decodeJpg(result.bytes)!;
      expect(out.width, 800);
      final top = out.getPixel(400, 20);
      final bottom = out.getPixel(790, 590);
      expect(top.r, greaterThan(150), reason: 'haut de l\'image intact');
      expect(bottom.r, lessThan(120), reason: 'bandeau sombre incrusté');
      expect(out.exif.isEmpty, isTrue, reason: 'aucune métadonnée EXIF');
    });

    test('grande image réduite (8 Mo max côté serveur)', () {
      final source = img.Image(width: 4000, height: 3000);
      final out = img.decodeJpg(burnOverlay(img.encodeJpg(source), info).bytes)!;
      expect(out.width, maxPhotoSide);
      expect(out.height, 1200);
    });

    test('texte du bandeau : GPS, date UTC, campagne et concession (ASCII)', () {
      final text = info.lines.join('\n');
      expect(text, contains('-10.700000, 25.450000'));
      expect(text, contains('2026-09-30 08:15:42 UTC'));
      expect(text, contains('Barometre IAC Kolwezi 2026'));
      expect(text, contains('Kamoto Mining SA'));
      expect(text.codeUnits.every((c) => c < 128), isTrue);
    });
  });

  test('preuve de travail ALTCHA', () {
    const salt = 'abc?expires=1';
    final challenge = {
      'algorithm': 'SHA-256',
      'challenge': sha256.convert(utf8.encode('${salt}4321')).toString(),
      'maxnumber': 50000,
      'salt': salt,
      'signature': 'sig',
    };
    final payload = jsonDecode(utf8.decode(base64.decode(solveAltcha(challenge)!))) as Map;
    expect(payload['number'], 4321);
    expect(payload['signature'], 'sig');
    expect(solveAltcha({...challenge, 'maxnumber': 10}), isNull);
  });
}
