/// File de synchronisation des formulaires.
///
/// Pour chaque formulaire en attente :
/// 1. contrôle d'intégrité local (empreinte recalculée = empreinte enregistrée) ;
/// 2. téléversement des photos non encore envoyées (`POST /collecte/photos`),
///    l'identifiant serveur est enregistré aussitôt : une reprise ne renvoie
///    jamais une photo déjà reçue ; l'empreinte renvoyée par le serveur doit
///    être identique à l'empreinte locale ;
/// 3. envoi par lots de 50 (`POST /collecte/synchronisation`). Le serveur est
///    idempotent sur `clientSubmissionId` : renvoyer un lot après une coupure
///    rend le verdict déjà enregistré, sans doublon ;
/// 4. verdict ACCEPTED ou REJECTED : le formulaire et ses photos sont effacés,
///    une trace sans donnée personnelle est conservée.
///
/// États d'un formulaire local : `pending` → (verdict serveur) → effacé + historique,
/// ou `blocked` (refus de validation, empreinte incohérente) jusqu'à action de
/// l'enquêteur. Les erreurs réseau / serveur (5xx) laissent le formulaire en
/// `pending` pour une reprise automatique.
library;

import 'dart:async';

import 'package:flutter/foundation.dart';

import '../api/api_client.dart';
import '../core/canonical.dart';
import '../data/local_store.dart';
import '../data/models.dart';

const int maxSyncBatch = 50;

enum SyncOutcome { completed, offline, sessionExpired, rateLimited, serverError }

class SyncReport {
  SyncReport(this.outcome, {this.message});

  SyncOutcome outcome;
  String? message;
  final List<SyncVerdict> verdicts = [];
  final List<String> blocked = [];
  final List<String> grievanceCodes = [];
  int remaining = 0;

  int get accepted => verdicts.where((v) => v.accepted).length;
  int get rejected => verdicts.where((v) => !v.accepted).length;

  String get summary {
    final parts = <String>[
      if (accepted > 0) '$accepted accepté${accepted > 1 ? 's' : ''}',
      if (rejected > 0) '$rejected rejeté${rejected > 1 ? 's' : ''}',
      if (grievanceCodes.isNotEmpty) '${grievanceCodes.length} doléance${grievanceCodes.length > 1 ? 's' : ''} transmise${grievanceCodes.length > 1 ? 's' : ''}',
      if (blocked.isNotEmpty) '${blocked.length} bloqué${blocked.length > 1 ? 's' : ''}',
      if (remaining > 0) '$remaining en attente',
    ];
    final head = switch (outcome) {
      SyncOutcome.completed => 'Synchronisation terminée',
      SyncOutcome.offline => 'Serveur injoignable, nouvel essai automatique au retour du réseau',
      SyncOutcome.sessionExpired => 'Session expirée : reconnectez-vous (les formulaires sont conservés)',
      SyncOutcome.rateLimited => 'Trop de requêtes : nouvel essai dans une minute',
      SyncOutcome.serverError => 'Erreur du serveur, nouvel essai plus tard',
    };
    return parts.isEmpty ? head : '$head — ${parts.join(', ')}';
  }
}

/// Arrêt global de la tournée (réseau, session, limite de débit).
class _Abort implements Exception {
  _Abort(this.outcome, [this.message]);

  final SyncOutcome outcome;
  final String? message;
}

class SyncService extends ChangeNotifier {
  SyncService({
    required this.api,
    required this.store,
    Stream<bool>? onlineChanges,
    this.retryDelay = const Duration(minutes: 1),
  }) {
    _onlineSub = onlineChanges?.listen((online) {
      if (online) unawaited(syncIfPending());
    });
  }

  final ApiClient api;
  final LocalStore store;
  final Duration retryDelay;
  StreamSubscription<bool>? _onlineSub;
  Future<SyncReport>? _inFlight;
  Timer? _retryTimer;
  SyncReport? lastReport;

  bool get running => _inFlight != null;

  /// Lance une synchronisation ; un appel pendant une tournée en cours
  /// renvoie la même tournée (jamais deux envois parallèles).
  Future<SyncReport> syncNow() {
    final existing = _inFlight;
    if (existing != null) return existing;
    final future = _run().whenComplete(() {
      _inFlight = null;
      notifyListeners();
    });
    _inFlight = future;
    notifyListeners();
    return future;
  }

  Future<SyncReport?> syncIfPending() async {
    final forms = await store.forms(status: FormStatus.pending);
    final grievances = await store.grievances(sent: false, status: FormStatus.pending);
    if (forms.isEmpty && grievances.isEmpty) return null;
    return syncNow();
  }

  Future<SyncReport> _run() async {
    _retryTimer?.cancel();
    final report = SyncReport(SyncOutcome.completed);
    try {
      final ready = <(SurveyForm, List<LocalPhoto>)>[];
      for (final form in await store.forms(status: FormStatus.pending)) {
        final photos = await store.photos(form.clientSubmissionId);
        if (!await _checkIntegrity(form, photos, report)) continue;
        if (await _uploadPhotos(form, photos, report)) ready.add((form, photos));
      }
      for (var i = 0; i < ready.length; i += maxSyncBatch) {
        await _sendBatch(ready.sublist(i, (i + maxSyncBatch).clamp(0, ready.length)), report);
      }
      await _sendGrievances(report);
    } on _Abort catch (a) {
      report
        ..outcome = a.outcome
        ..message = a.message;
    }
    report.remaining = (await store.forms(status: FormStatus.pending)).length +
        (await store.grievances(sent: false, status: FormStatus.pending)).length;
    // Réseau présent mais serveur injoignable, limite de débit, erreur 5xx :
    // nouvel essai différé (le retour du réseau déclenche aussi un essai).
    if (report.remaining > 0 && report.outcome != SyncOutcome.completed && report.outcome != SyncOutcome.sessionExpired) {
      _retryTimer = Timer(retryDelay, () => unawaited(syncIfPending()));
    }
    lastReport = report;
    return report;
  }

  /// Doléances : `POST /doleances` une par une. Cette route accepte aussi les
  /// visiteurs anonymes (avec ALTCHA) : un jeton expiré n'y produit pas de 401
  /// mais un refus « anti-robot ». On vérifie donc la session d'abord
  /// (`GET /auth/me`, qui déclenche le refresh si nécessaire).
  Future<void> _sendGrievances(SyncReport report) async {
    final pending = await store.grievances(sent: false, status: FormStatus.pending);
    if (pending.isEmpty) return;
    await _guard(api.me);
    for (final g in pending) {
      try {
        final (code, status) = await _guard(() => api.submitGrievance(g.toApiJson()));
        await store.recordGrievanceReceipt(g.id, code, status);
        report.grievanceCodes.add(code);
      } on ApiException catch (e) {
        if (!e.isClientError) {
          await store.markGrievanceAttempt(g.id, status: FormStatus.pending, error: e.message);
          throw _Abort(SyncOutcome.serverError, e.message);
        }
        await store.markGrievanceAttempt(g.id, status: FormStatus.blocked, error: e.message);
        report.blocked.add(g.id);
      }
    }
  }

  Future<bool> _checkIntegrity(SurveyForm form, List<LocalPhoto> photos, SyncReport report) async {
    if (!form.informedConsent) {
      // Formulaire antérieur à l'étape de consentement : le serveur le
      // rejetterait ; il reste bloqué pour décision de l'enquêteur.
      await _block(form, 'Consentement du ménage non enregistré : formulaire non envoyé.', report);
      return false;
    }
    final expected = contentHash(form.canonical([for (final p in photos) p.sha256]));
    final photosIntact = photos.every((p) => sha256Hex(p.bytes) == p.sha256);
    if (expected == form.contentHash && photosIntact) return true;
    await _block(form, 'Données locales incohérentes avec leur empreinte : formulaire non envoyé.', report);
    return false;
  }

  Future<void> _block(SurveyForm form, String message, SyncReport report) async {
    await store.markAttempt(form.clientSubmissionId, status: FormStatus.blocked, error: message);
    report.blocked.add(form.clientSubmissionId);
  }

  /// Traduit les erreurs globales en arrêt de tournée ; renvoie l'erreur API
  /// propre à l'élément sinon.
  Future<T> _guard<T>(Future<T> Function() call) async {
    try {
      return await call();
    } on NetworkException {
      throw _Abort(SyncOutcome.offline);
    } on SessionExpiredException {
      throw _Abort(SyncOutcome.sessionExpired);
    } on ApiException catch (e) {
      if (e.status == 429) throw _Abort(SyncOutcome.rateLimited, e.message);
      rethrow;
    }
  }

  Future<bool> _uploadPhotos(SurveyForm form, List<LocalPhoto> photos, SyncReport report) async {
    for (final photo in photos.where((p) => p.serverId == null)) {
      try {
        final receipt = await _guard(() => api.uploadPhoto(photo.bytes, 'photo-${photo.id}.jpg'));
        if (receipt.originalSha256 != photo.sha256) {
          await _block(form, 'Empreinte de photo différente après envoi : transfert altéré.', report);
          return false;
        }
        await store.setPhotoServerId(photo.id, receipt.id);
        photo.serverId = receipt.id;
      } on ApiException catch (e) {
        if (e.isClientError) {
          await _block(form, e.message, report);
        } else {
          await store.markAttempt(form.clientSubmissionId, status: FormStatus.pending, error: e.message);
          throw _Abort(SyncOutcome.serverError, e.message);
        }
        return false;
      }
    }
    return true;
  }

  Future<void> _sendBatch(List<(SurveyForm, List<LocalPhoto>)> items, SyncReport report) async {
    List<SyncVerdict> verdicts;
    try {
      verdicts = await _guard(() => api.sync([for (final (f, p) in items) f.toSyncJson(p)]));
    } on ApiException catch (e) {
      if (!e.isClientError) {
        for (final (f, _) in items) {
          await store.markAttempt(f.clientSubmissionId, status: FormStatus.pending, error: e.message);
        }
        throw _Abort(SyncOutcome.serverError, e.message);
      }
      // Un refus global (400/403/404/409) : on isole le formulaire fautif en
      // renvoyant un par un, les autres passent normalement.
      if (items.length > 1) {
        for (final item in items) {
          await _sendBatch([item], report);
        }
      } else {
        await _block(items.single.$1, e.message, report);
      }
      return;
    }
    final sent = {for (final (f, _) in items) f.clientSubmissionId};
    for (final v in verdicts) {
      if (!sent.contains(v.clientSubmissionId)) continue;
      await store.recordVerdict(v);
      report.verdicts.add(v);
    }
  }

  @override
  void dispose() {
    _retryTimer?.cancel();
    _onlineSub?.cancel();
    super.dispose();
  }
}
