/// Formats d'échange avec le serveur. Les valeurs sont envoyées sous forme de
/// chaînes décimales exactes : la même chaîne sert au calcul de l'empreinte
/// locale et à la validation serveur (DRF `DecimalField`), ce qui évite tout
/// écart d'arrondi entre Dart et Python.
library;

String _noNegativeZero(String s) {
  // "-0.000000" et "0.000000" désignent la même valeur ; on normalise.
  final digits = s.replaceAll(RegExp(r'[-0.]'), '');
  return digits.isEmpty ? s.replaceFirst('-', '') : s;
}

/// Latitude / longitude : 6 décimales (champ serveur decimal_places=6).
String formatCoordinate(double value) => _noNegativeZero(value.toStringAsFixed(6));

/// Précision GPS en mètres : 2 décimales (champ serveur decimal_places=2).
String formatAccuracy(double value) => _noNegativeZero(value.toStringAsFixed(2));

/// Horodatage UTC à la seconde : `YYYY-MM-DDTHH:MM:SSZ`.
String formatUtcSeconds(DateTime value) {
  final u = value.toUtc();
  String two(int n) => n.toString().padLeft(2, '0');
  return '${u.year.toString().padLeft(4, '0')}-${two(u.month)}-${two(u.day)}'
      'T${two(u.hour)}:${two(u.minute)}:${two(u.second)}Z';
}

/// Chaîne décimale positive ("10", "7.5", "6.40") en centièmes entiers.
/// Au-delà de deux décimales, la valeur est tronquée : un maximum n'est donc
/// jamais élargi (le serveur stocke de toute façon 2 décimales).
int decimalToCents(String value) {
  final v = value.trim();
  final match = RegExp(r'^(\d+)(?:\.(\d+))?$').firstMatch(v);
  if (match == null) throw FormatException('Décimal invalide', value);
  final whole = int.parse(match.group(1)!);
  final frac = (match.group(2) ?? '');
  final two = int.parse('${frac}00'.substring(0, 2));
  return whole * 100 + two;
}

/// Replie les caractères accentués en ASCII (les polices bitmap du paquet
/// `image` ne couvrent que l'ASCII) ; les autres caractères deviennent `?`.
String asciiFold(String input) {
  const map = {
    'à': 'a', 'â': 'a', 'ä': 'a', 'á': 'a', 'ã': 'a', 'å': 'a',
    'À': 'A', 'Â': 'A', 'Ä': 'A', 'Á': 'A', 'Ã': 'A', 'Å': 'A',
    'ç': 'c', 'Ç': 'C',
    'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e', 'É': 'E', 'È': 'E', 'Ê': 'E', 'Ë': 'E',
    'î': 'i', 'ï': 'i', 'í': 'i', 'ì': 'i', 'Î': 'I', 'Ï': 'I', 'Í': 'I',
    'ô': 'o', 'ö': 'o', 'ó': 'o', 'ò': 'o', 'õ': 'o', 'Ô': 'O', 'Ö': 'O', 'Ó': 'O',
    'ù': 'u', 'û': 'u', 'ü': 'u', 'ú': 'u', 'Ù': 'U', 'Û': 'U', 'Ü': 'U', 'Ú': 'U',
    'ñ': 'n', 'Ñ': 'N', 'ÿ': 'y', 'œ': 'oe', 'Œ': 'OE', 'æ': 'ae', 'Æ': 'AE',
    '’': "'", '«': '"', '»': '"', '–': '-', '—': '-', '±': '+/-',
  };
  final out = StringBuffer();
  for (final rune in input.runes) {
    final ch = String.fromCharCode(rune);
    if (rune >= 32 && rune < 127) {
      out.write(ch);
    } else {
      out.write(map[ch] ?? '?');
    }
  }
  return out.toString();
}
