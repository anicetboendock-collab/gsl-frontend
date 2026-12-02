/// Règles de complétude d'un formulaire, vérifiées avant enregistrement local
/// (mêmes règles que `engine.check_submission` côté serveur).
library;

const int likertMin = 0;
const int likertMax = 4;

/// Libellés affichés pour l'échelle de Likert 0..4.
const Map<int, String> likertLabels = {
  0: 'Très insatisfaisant',
  1: 'Insatisfaisant',
  2: 'Moyen',
  3: 'Satisfaisant',
  4: 'Très satisfaisant',
};

/// Identifiant de ménage : 1 à 80 caractères après rognage (limite serveur).
String? validateHouseholdId(String raw) {
  final v = raw.trim();
  if (v.isEmpty) return "Saisissez l'identifiant du ménage.";
  if (v.length > 80) return 'Identifiant trop long (80 caractères au maximum).';
  return null;
}

/// Nombre de photos : au moins [minPhotos], au plus 10 (limite serveur).
const int maxPhotos = 10;

bool hasEnoughPhotos(int count, int minPhotos) => count >= minPhotos && count <= maxPhotos;

String? photoCountError(int count, int minPhotos) {
  if (count < minPhotos) {
    final missing = minPhotos - count;
    return 'Encore $missing photo${missing > 1 ? 's' : ''} requise${missing > 1 ? 's' : ''} '
        '(minimum $minPhotos, prises dans l\'application).';
  }
  if (count > maxPhotos) return 'Au plus $maxPhotos photos par formulaire.';
  return null;
}

/// Toutes les questions ont une réponse entière dans 0..4.
List<String> missingOrInvalidAnswers(Map<String, int> answers, Iterable<String> expectedRefs) => [
      for (final ref in expectedRefs)
        if (!answers.containsKey(ref) || answers[ref]! < likertMin || answers[ref]! > likertMax) ref,
    ];
