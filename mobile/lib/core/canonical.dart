/// Chaîne canonique et empreinte `contentHash` d'un formulaire.
///
/// Réplique exacte de `canonical_submission` (backend/collecte/services.py) :
///
/// ```text
/// clientSubmissionId|campaignId|householdId|chefferie|lat(6)|lon(6)|precision(2)|
/// deviceCapturedAt(UTC, seconde)|ref=valeur,... (refs triées)|empreintes photos triées
/// ```
///
/// Le serveur recalcule cette empreinte : si elle diffère, le formulaire est
/// rejeté (« contenu modifié après la saisie »). Les identifiants de
/// ménage/chefferie sont rognés (`trim`) comme le fait le sérialiseur DRF.
library;

import 'dart:convert';

import 'package:crypto/crypto.dart';


class CanonicalInput {
  const CanonicalInput({
    required this.clientSubmissionId,
    required this.campaignId,
    required this.householdId,
    required this.chefferie,
    required this.latitude,
    required this.longitude,
    required this.gpsAccuracyM,
    required this.deviceCapturedAt,
    required this.answers,
    required this.photoHashes,
  });

  final String clientSubmissionId;
  final String campaignId;
  final String householdId;
  final String chefferie;

  /// Chaînes décimales exactes telles qu'envoyées (6, 6 et 2 décimales).
  final String latitude;
  final String longitude;
  final String gpsAccuracyM;

  /// Format `YYYY-MM-DDTHH:MM:SSZ`.
  final String deviceCapturedAt;
  final Map<String, int> answers;
  final List<String> photoHashes;
}

String canonicalSubmission(CanonicalInput f) {
  final refs = f.answers.keys.toList()..sort();
  final answers = refs.map((k) => '$k=${f.answers[k]}').join(',');
  final hashes = [...f.photoHashes]..sort();
  return [
    f.clientSubmissionId.toLowerCase(),
    f.campaignId.toLowerCase(),
    f.householdId.trim(),
    f.chefferie.trim(),
    // Chaînes envoyées telles quelles au serveur : produites par
    // formatCoordinate / formatAccuracy, elles ont déjà 6 / 2 décimales,
    // ce qui correspond à `f"{Decimal(...):.6f}"` / `:.2f` côté Python.
    f.latitude,
    f.longitude,
    f.gpsAccuracyM,
    f.deviceCapturedAt,
    answers,
    hashes.join(','),
  ].join('|');
}

String sha256Hex(List<int> bytes) => sha256.convert(bytes).toString();

String contentHash(CanonicalInput f) => sha256Hex(utf8.encode(canonicalSubmission(f)));
