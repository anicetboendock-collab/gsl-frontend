/// Configuration de compilation.
///
/// `flutter run --dart-define=API_BASE_URL=https://gcl.example.cd`
/// Défaut : backend Django local vu depuis l'émulateur Android.
library;

import 'package:flutter/foundation.dart';

const String apiBaseUrl = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:8000');

/// En version de production, seul HTTPS est accepté (cookies `__Host-`
/// sécurisés, pas de session en clair sur le réseau).
String? baseUrlProblem({String url = apiBaseUrl, bool release = kReleaseMode}) {
  final uri = Uri.tryParse(url);
  if (uri == null || !uri.hasScheme || uri.host.isEmpty) return 'API_BASE_URL invalide.';
  if (release && uri.scheme != 'https') return 'La version de production exige une adresse HTTPS.';
  return null;
}
