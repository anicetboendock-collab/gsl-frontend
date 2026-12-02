/// Information du ménage avant l'enquête (MoU chapitre 26) : texte lu par
/// l'enquêteur, puis consentement explicite. Sans consentement, rien n'est
/// enregistré et le serveur rejette tout formulaire sans `informedConsent`.
library;

const String consentTitle = 'Information et consentement';

/// Texte à lire au ménage, paragraphe par paragraphe.
List<String> consentScript({required String concession}) => [
      "Bonjour. Je fais partie d'une brigade de collecte du baromètre citoyen IAC "
          "(Indice d'Acceptabilité Communautaire) de la concession « $concession ». "
          "Cette enquête recueille l'avis des ménages riverains sur les relations "
          "avec l'entreprise : consultation, emploi, eau, terres, nuisances, ouvrages.",
      "L'enquête est anonyme : nous ne notons ni votre nom ni votre numéro de téléphone. "
          "Seul un identifiant de ménage attribué par la brigade est enregistré.",
      "Les photos prises montrent les lieux et les ouvrages, pas les personnes. "
          "Personne ne sera photographié.",
      "Vous êtes libre de refuser de répondre ou de vous arrêter à tout moment, "
          "sans aucune conséquence pour vous.",
      'Acceptez-vous de répondre ?',
    ];

const String consentCheckboxLabel = 'Le ménage a été informé et accepte de répondre';
