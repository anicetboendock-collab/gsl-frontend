/// Résolution de la preuve de travail ALTCHA exigée par `POST /auth/login`
/// (backend/core/altcha.py). Le défi s'obtient par `GET /anti-robot/defi` ;
/// il faut trouver n <= maxnumber tel que sha256(salt + n) == challenge, puis
/// renvoyer en base64 le JSON {algorithm, challenge, number, salt, signature}.
library;

import 'dart:convert';

import 'package:crypto/crypto.dart';

/// Renvoie la charge utile base64, ou null si aucune solution n'est trouvée.
String? solveAltcha(Map<String, dynamic> challenge) {
  final salt = challenge['salt'] as String;
  final target = challenge['challenge'] as String;
  final max = (challenge['maxnumber'] ?? challenge['maxNumber'] ?? 1000000) as int;
  for (var n = 0; n <= max; n++) {
    if (sha256.convert(utf8.encode('$salt$n')).toString() == target) {
      final payload = {
        'algorithm': challenge['algorithm'] ?? 'SHA-256',
        'challenge': target,
        'number': n,
        'salt': salt,
        'signature': challenge['signature'],
      };
      return base64.encode(utf8.encode(jsonEncode(payload)));
    }
  }
  return null;
}
