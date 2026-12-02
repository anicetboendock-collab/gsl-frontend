import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:gcl_brigades/core/consent.dart';
import 'package:gcl_brigades/core/form_rules.dart';

void main() {
  group('Photos', () {
    test('minimum de la campagne exigé', () {
      expect(hasEnoughPhotos(0, 2), isFalse);
      expect(hasEnoughPhotos(1, 2), isFalse);
      expect(hasEnoughPhotos(2, 2), isTrue);
      expect(hasEnoughPhotos(3, 2), isTrue);
      expect(photoCountError(1, 2), contains('1 photo requise'));
      expect(photoCountError(0, 3), contains('3 photos requises'));
      expect(photoCountError(2, 2), isNull);
    });

    test('au plus 10 photos (limite serveur)', () {
      expect(hasEnoughPhotos(11, 2), isFalse);
      expect(photoCountError(11, 2), isNotNull);
    });

    test("aucun import depuis la galerie : pas de dépendance image_picker/file_picker", () {
      final pubspec = File('pubspec.yaml').readAsStringSync();
      for (final pkg in ['image_picker', 'file_picker', 'photo_manager', 'wechat_assets_picker']) {
        expect(pubspec.contains(pkg), isFalse, reason: '$pkg permettrait d\'importer une image');
      }
      // Et aucun code source ne fait référence à une galerie.
      final sources = Directory('lib').listSync(recursive: true).whereType<File>().where((f) => f.path.endsWith('.dart'));
      for (final f in sources) {
        final code = f.readAsStringSync();
        expect(code.contains('ImageSource.gallery'), isFalse, reason: f.path);
        expect(code.contains('pickImage'), isFalse, reason: f.path);
      }
    });
  });

  group('Réponses de Likert', () {
    test('toutes les questions répondues dans 0..4', () {
      expect(missingOrInvalidAnswers({'A': 0, 'B': 4}, ['A', 'B']), isEmpty);
      expect(missingOrInvalidAnswers({'A': 0}, ['A', 'B']), ['B']);
      expect(missingOrInvalidAnswers({'A': 5, 'B': -1}, ['A', 'B']), ['A', 'B']);
    });
  });

  test('identifiant de ménage', () {
    expect(validateHouseholdId('   '), isNotNull);
    expect(validateHouseholdId(' MEN-1 '), isNull);
    expect(validateHouseholdId('x' * 81), isNotNull);
  });

  test("script d'information : objet, anonymat, photos sans personnes, droit de refus", () {
    final text = consentScript(concession: 'Kamoto Mining SA').join(' ');
    expect(text, contains('baromètre citoyen IAC'));
    expect(text, contains('Kamoto Mining SA'));
    expect(text, contains('anonyme'));
    expect(text, contains('identifiant de ménage'));
    expect(text, contains('pas les personnes'));
    expect(text, contains('refuser'));
    expect(consentCheckboxLabel, 'Le ménage a été informé et accepte de répondre');
  });
}
