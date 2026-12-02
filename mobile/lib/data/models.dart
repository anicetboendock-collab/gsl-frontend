/// Modèles de données de l'application des brigades.
library;

import 'dart:convert';
import 'dart:typed_data';

import '../core/canonical.dart';

class Question {
  const Question({required this.ref, required this.pillar, required this.label, required this.scale});

  factory Question.fromJson(Map<String, dynamic> j) => Question(
        ref: j['ref'] as String,
        pillar: (j['pillar'] ?? '') as String,
        label: (j['label'] ?? '') as String,
        scale: (j['scale'] ?? '') as String,
      );

  final String ref;
  final String pillar;
  final String label;
  final String scale;

  Map<String, dynamic> toJson() => {'ref': ref, 'pillar': pillar, 'label': label, 'scale': scale};
}

/// Avancement d'une campagne (tel que renvoyé par le serveur au dernier
/// téléchargement : il n'est pas recalculé hors ligne).
class CampaignProgress {
  const CampaignProgress({
    required this.households,
    required this.chefferies,
    required this.quorumReached,
    required this.missing,
    required this.rejected,
  });

  factory CampaignProgress.fromJson(Map<String, dynamic>? j) => CampaignProgress(
        households: (j?['households'] ?? 0) as int,
        chefferies: (j?['chefferies'] ?? 0) as int,
        quorumReached: (j?['quorumReached'] ?? false) as bool,
        missing: [for (final m in (j?['missing'] as List? ?? const [])) m.toString()],
        rejected: (j?['rejected'] ?? 0) as int,
      );

  final int households;
  final int chefferies;
  final bool quorumReached;
  final List<String> missing;
  final int rejected;
}

class Campaign {
  Campaign(this.raw);

  /// JSON serveur complet (conservé tel quel dans le cache chiffré).
  final Map<String, dynamic> raw;

  String get id => raw['id'] as String;
  String get title => (raw['title'] ?? '') as String;
  String get entityName => (raw['entityName'] ?? '') as String;
  String get period => (raw['period'] ?? '') as String;
  String get territory => (raw['territory'] ?? '') as String;
  String get status => (raw['status'] ?? '') as String;
  String get entityId => (raw['entityId'] ?? '') as String;
  Map<String, dynamic> get polygon => Map<String, dynamic>.from(raw['polygon'] as Map? ?? const {});
  List<String> get chefferies => [for (final c in (raw['chefferies'] as List? ?? const [])) c.toString()];
  int get minPhotos => (raw['minPhotos'] ?? 2) as int;
  int get minHouseholds => (raw['minHouseholds'] ?? 100) as int;
  int get minChefferies => (raw['minChefferies'] ?? 3) as int;
  int get maxClockSkewMinutes => (raw['maxClockSkewMinutes'] ?? 1440) as int;

  /// Décimal sérialisé en chaîne par le serveur (ex. "10").
  String get maxGpsAccuracyM => (raw['maxGpsAccuracyM'] ?? '10').toString();

  /// Rayon de doublon par position (m), 0 = contrôle désactivé ; défaut serveur 3 m.
  double get duplicateRadiusM => double.tryParse((raw['duplicateRadiusM'] ?? '3').toString()) ?? 3;
  List<Question> get questions => [
        for (final q in (raw['questions'] as List? ?? const [])) Question.fromJson(Map<String, dynamic>.from(q as Map)),
      ];
  CampaignProgress get progress => CampaignProgress.fromJson(raw['progress'] as Map<String, dynamic>?);

  /// Vrai si le détail (polygone + questions) est en cache : condition pour
  /// saisir hors ligne.
  bool get isReadyOffline => raw['polygon'] != null && raw['questions'] is List;
}

enum FormStatus {
  /// En attente de synchronisation (éventuellement après une erreur réseau).
  pending,

  /// Erreur non réessayable automatiquement (ex. refus de validation 400) ;
  /// l'enquêteur doit relancer ou supprimer.
  blocked,
}

class LocalPhoto {
  LocalPhoto({required this.id, required this.position, required this.bytes, required this.sha256, this.serverId});

  final String id;
  final int position;
  final Uint8List bytes;

  /// SHA-256 des octets finaux (après incrustation), = `originalSha256` serveur.
  final String sha256;

  /// Identifiant serveur une fois téléversée (évite un second envoi).
  String? serverId;
}

/// Formulaire complet enregistré localement, prêt à être synchronisé.
class SurveyForm {
  SurveyForm({
    required this.clientSubmissionId,
    required this.campaignId,
    required this.campaignTitle,
    required this.householdId,
    required this.chefferie,
    required this.latitude,
    required this.longitude,
    required this.gpsAccuracyM,
    required this.deviceCapturedAt,
    required this.answers,
    required this.contentHash,
    required this.createdAt,
    required this.informedConsent,
    this.status = FormStatus.pending,
    this.lastError,
    this.attempts = 0,
  });

  final String clientSubmissionId;
  final String campaignId;
  final String campaignTitle;
  final String householdId;
  final String chefferie;
  final String latitude;
  final String longitude;
  final String gpsAccuracyM;
  final String deviceCapturedAt;
  final Map<String, int> answers;
  final String contentHash;
  final DateTime createdAt;

  /// Le ménage a été informé de l'objet de l'enquête et accepte de répondre
  /// (MoU ch. 26). Envoyé à part : ne fait pas partie de `contentHash`.
  final bool informedConsent;
  FormStatus status;
  String? lastError;
  int attempts;

  CanonicalInput canonical(List<String> photoHashes) => CanonicalInput(
        clientSubmissionId: clientSubmissionId,
        campaignId: campaignId,
        householdId: householdId,
        chefferie: chefferie,
        latitude: latitude,
        longitude: longitude,
        gpsAccuracyM: gpsAccuracyM,
        deviceCapturedAt: deviceCapturedAt,
        answers: answers,
        photoHashes: photoHashes,
      );

  /// Corps JSON attendu par `POST /collecte/synchronisation` (camelCase).
  Map<String, dynamic> toSyncJson(List<LocalPhoto> photos) => {
        'clientSubmissionId': clientSubmissionId,
        'campaignId': campaignId,
        'householdId': householdId,
        'chefferie': chefferie,
        'latitude': latitude,
        'longitude': longitude,
        'gpsAccuracyM': gpsAccuracyM,
        'deviceCapturedAt': deviceCapturedAt,
        'answers': answers,
        'photoIds': [for (final p in photos) p.serverId],
        'photoHashes': [for (final p in photos) p.sha256],
        'contentHash': contentHash,
        'informedConsent': informedConsent,
      };
}

/// Verdict serveur d'un formulaire.
class SyncVerdict {
  const SyncVerdict({
    required this.clientSubmissionId,
    required this.serverId,
    required this.accepted,
    required this.reasons,
    required this.alreadyReceived,
  });

  factory SyncVerdict.fromJson(Map<String, dynamic> j) => SyncVerdict(
        clientSubmissionId: j['clientSubmissionId'] as String,
        serverId: (j['id'] ?? '') as String,
        accepted: j['status'] == 'ACCEPTED',
        reasons: [for (final r in (j['reasons'] as List? ?? const [])) r.toString()],
        alreadyReceived: (j['alreadyReceived'] ?? false) as bool,
      );

  final String clientSubmissionId;
  final String serverId;
  final bool accepted;
  final List<String> reasons;
  final bool alreadyReceived;
}

/// Trace conservée après accusé de réception serveur : aucune donnée
/// personnelle (ni ménage, ni position, ni réponses, ni photo).
class HistoryEntry {
  const HistoryEntry({
    required this.clientSubmissionId,
    required this.campaignId,
    required this.campaignTitle,
    required this.accepted,
    required this.reasons,
    required this.serverId,
    required this.syncedAt,
  });

  factory HistoryEntry.fromRow(Map<String, Object?> r) => HistoryEntry(
        clientSubmissionId: r['client_submission_id'] as String,
        campaignId: r['campaign_id'] as String,
        campaignTitle: (r['campaign_title'] ?? '') as String,
        accepted: r['status'] == 'ACCEPTED',
        reasons: [for (final x in jsonDecode(r['reasons'] as String) as List) x.toString()],
        serverId: (r['server_id'] ?? '') as String,
        syncedAt: DateTime.parse(r['synced_at'] as String),
      );

  final String clientSubmissionId;
  final String campaignId;
  final String campaignTitle;
  final bool accepted;
  final List<String> reasons;
  final String serverId;
  final DateTime syncedAt;
}

/// Catégories de doléance (backend doleances.models.GrievanceCategory).
const Map<String, String> grievanceCategories = {
  'EAU': 'Eau et santé',
  'TERRES': 'Terres, indemnisation, relocalisation',
  'EMPLOI': 'Emploi et sous-traitance locale',
  'NUISANCES': 'Nuisances, pollution, tirs de mines',
  'INFRASTRUCTURES': 'Ouvrages RSE (écoles, forages, routes)',
  'SECURITE': 'Sécurité et relations avec la communauté',
  'AUTRE': 'Autre',
};

/// Doléance d'un villageois recueillie par la brigade, en file d'envoi.
/// Après envoi, la description et le contact sont effacés localement : seuls
/// le code de suivi, la catégorie et la campagne restent.
class Grievance {
  Grievance({
    required this.id,
    required this.campaignId,
    required this.campaignTitle,
    required this.entityId,
    required this.chefferie,
    required this.category,
    required this.description,
    required this.contact,
    required this.createdAt,
    this.status = FormStatus.pending,
    this.lastError,
    this.attempts = 0,
    this.trackingCode,
    this.serverStatus,
  });

  factory Grievance.fromRow(Map<String, Object?> r) => Grievance(
        id: r['id'] as String,
        campaignId: r['campaign_id'] as String,
        campaignTitle: r['campaign_title'] as String,
        entityId: r['entity_id'] as String,
        chefferie: r['chefferie'] as String,
        category: r['category'] as String,
        description: r['description'] as String,
        contact: r['contact'] as String?,
        createdAt: DateTime.parse(r['created_at'] as String),
        status: FormStatus.values.byName(r['status'] as String),
        lastError: r['last_error'] as String?,
        attempts: r['attempts'] as int,
        trackingCode: r['tracking_code'] as String?,
        serverStatus: r['server_status'] as String?,
      );

  final String id;
  final String campaignId;
  final String campaignTitle;
  final String entityId;
  final String chefferie;
  final String category;
  final String description;
  final String? contact;
  final DateTime createdAt;
  FormStatus status;
  String? lastError;
  int attempts;
  String? trackingCode;
  String? serverStatus;

  bool get sent => trackingCode != null;

  Map<String, Object?> toRow() => {
        'id': id,
        'campaign_id': campaignId,
        'campaign_title': campaignTitle,
        'entity_id': entityId,
        'chefferie': chefferie,
        'category': category,
        'description': description,
        'contact': contact,
        'created_at': createdAt.toUtc().toIso8601String(),
        'status': status.name,
        'last_error': lastError,
        'attempts': attempts,
        'tracking_code': trackingCode,
        'server_status': serverStatus,
      };

  /// Corps de `POST /doleances`.
  /// `clientGrievanceId` = identifiant local : un renvoi apres coupure ne cree pas de doublon.
  Map<String, dynamic> toApiJson() => {
        'clientGrievanceId': id,
        'entityId': entityId,
        'chefferie': chefferie,
        'category': category,
        'description': description,
        if (contact != null && contact!.trim().isNotEmpty) 'contact': contact!.trim(),
      };
}

String? validateGrievanceDescription(String raw) {
  final v = raw.trim();
  if (v.length < 20) return 'Décrivez la doléance (20 caractères au minimum).';
  if (v.length > 3000) return 'Description trop longue (3000 caractères au maximum).';
  return null;
}
