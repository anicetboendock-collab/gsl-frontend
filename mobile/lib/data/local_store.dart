/// Base locale chiffrée : cache des campagnes, formulaires en attente, photos
/// (stockées en BLOB dans la base chiffrée, jamais en fichier clair) et
/// historique des verdicts sans donnée personnelle.
///
/// Le code SQL est écrit contre l'interface `Database` de `sqflite_common` :
/// en production la base est ouverte par SQLCipher (`sqflite_sqlcipher`), dans
/// les tests par `sqflite_common_ffi` en mémoire.
library;

import 'dart:convert';
import 'dart:typed_data';

import 'package:sqflite_common/sqlite_api.dart';

import 'models.dart';

const int schemaVersion = 3;

/// Version 2 : file des doléances.
Future<void> _createGrievances(Database db) async {
  await db.execute('''
    CREATE TABLE grievances (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      campaign_title TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      chefferie TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      contact TEXT,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL,
      last_error TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      tracking_code TEXT,
      server_status TEXT,
      synced_at TEXT
    )''');
}

Future<void> upgradeSchema(Database db, int oldVersion, int newVersion) async {
  if (oldVersion < 2) await _createGrievances(db);
  // v3 : consentement éclairé du ménage. Les formulaires antérieurs n'en
  // portent pas trace : 0, ils seront bloqués localement (non envoyables).
  if (oldVersion < 3) await db.execute('ALTER TABLE forms ADD COLUMN informed_consent INTEGER NOT NULL DEFAULT 0');
}

Future<void> createSchema(Database db, int version) async {
  await _createGrievances(db);
  await db.execute('''
    CREATE TABLE campaigns (
      id TEXT PRIMARY KEY,
      json TEXT NOT NULL,
      fetched_at TEXT NOT NULL
    )''');
  await db.execute('''
    CREATE TABLE forms (
      client_submission_id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      campaign_title TEXT NOT NULL,
      household_id TEXT NOT NULL,
      chefferie TEXT NOT NULL,
      latitude TEXT NOT NULL,
      longitude TEXT NOT NULL,
      gps_accuracy_m TEXT NOT NULL,
      device_captured_at TEXT NOT NULL,
      answers TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      status TEXT NOT NULL,
      last_error TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      informed_consent INTEGER NOT NULL DEFAULT 0
    )''');
  await db.execute('''
    CREATE TABLE photos (
      id TEXT PRIMARY KEY,
      client_submission_id TEXT NOT NULL REFERENCES forms(client_submission_id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      bytes BLOB NOT NULL,
      sha256 TEXT NOT NULL,
      server_id TEXT
    )''');
  await db.execute('''
    CREATE TABLE history (
      client_submission_id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      campaign_title TEXT NOT NULL,
      status TEXT NOT NULL,
      reasons TEXT NOT NULL,
      server_id TEXT,
      synced_at TEXT NOT NULL
    )''');
}

class LocalStore {
  LocalStore(this.db);

  final Database db;

  // --- Campagnes ------------------------------------------------------------

  Future<void> saveCampaign(Map<String, dynamic> json) async {
    await db.insert(
      'campaigns',
      {'id': json['id'], 'json': jsonEncode(json), 'fetched_at': DateTime.now().toUtc().toIso8601String()},
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  /// Remplace la liste des campagnes affectées ; le détail déjà en cache
  /// (polygone, questions) est conservé si la liste n'en porte pas.
  Future<void> replaceCampaigns(List<Map<String, dynamic>> list) async {
    await db.transaction((txn) async {
      final existing = {
        for (final r in await txn.query('campaigns')) r['id'] as String: jsonDecode(r['json'] as String) as Map<String, dynamic>,
      };
      await txn.delete('campaigns');
      for (final c in list) {
        final merged = {...?existing[c['id']], ...c};
        await txn.insert('campaigns', {
          'id': c['id'],
          'json': jsonEncode(merged),
          'fetched_at': DateTime.now().toUtc().toIso8601String(),
        });
      }
    });
  }

  Future<List<Campaign>> campaigns() async => [
        for (final r in await db.query('campaigns', orderBy: 'fetched_at DESC'))
          Campaign(jsonDecode(r['json'] as String) as Map<String, dynamic>),
      ];

  Future<Campaign?> campaign(String id) async {
    final rows = await db.query('campaigns', where: 'id = ?', whereArgs: [id]);
    return rows.isEmpty ? null : Campaign(jsonDecode(rows.first['json'] as String) as Map<String, dynamic>);
  }

  // --- Formulaires ----------------------------------------------------------

  /// Enregistre un formulaire complet et ses photos en une transaction.
  Future<void> saveForm(SurveyForm f, List<LocalPhoto> photos) async {
    await db.transaction((txn) async {
      await txn.insert('forms', {
        'client_submission_id': f.clientSubmissionId,
        'campaign_id': f.campaignId,
        'campaign_title': f.campaignTitle,
        'household_id': f.householdId,
        'chefferie': f.chefferie,
        'latitude': f.latitude,
        'longitude': f.longitude,
        'gps_accuracy_m': f.gpsAccuracyM,
        'device_captured_at': f.deviceCapturedAt,
        'answers': jsonEncode(f.answers),
        'content_hash': f.contentHash,
        'status': f.status.name,
        'last_error': f.lastError,
        'attempts': f.attempts,
        'created_at': f.createdAt.toUtc().toIso8601String(),
        'informed_consent': f.informedConsent ? 1 : 0,
      });
      for (final p in photos) {
        await txn.insert('photos', {
          'id': p.id,
          'client_submission_id': f.clientSubmissionId,
          'position': p.position,
          'bytes': p.bytes,
          'sha256': p.sha256,
          'server_id': p.serverId,
        });
      }
    });
  }

  SurveyForm _form(Map<String, Object?> r) => SurveyForm(
        clientSubmissionId: r['client_submission_id'] as String,
        campaignId: r['campaign_id'] as String,
        campaignTitle: r['campaign_title'] as String,
        householdId: r['household_id'] as String,
        chefferie: r['chefferie'] as String,
        latitude: r['latitude'] as String,
        longitude: r['longitude'] as String,
        gpsAccuracyM: r['gps_accuracy_m'] as String,
        deviceCapturedAt: r['device_captured_at'] as String,
        answers: (jsonDecode(r['answers'] as String) as Map).map((k, v) => MapEntry(k as String, v as int)),
        contentHash: r['content_hash'] as String,
        createdAt: DateTime.parse(r['created_at'] as String),
        status: FormStatus.values.byName(r['status'] as String),
        lastError: r['last_error'] as String?,
        attempts: r['attempts'] as int,
        informedConsent: r['informed_consent'] == 1,
      );

  Future<List<SurveyForm>> forms({FormStatus? status}) async => [
        for (final r in await db.query(
          'forms',
          where: status == null ? null : 'status = ?',
          whereArgs: status == null ? null : [status.name],
          orderBy: 'created_at ASC',
        ))
          _form(r),
      ];

  Future<int> countForms({String? campaignId}) async {
    final rows = await db.rawQuery(
      'SELECT COUNT(*) AS n FROM forms${campaignId == null ? '' : ' WHERE campaign_id = ?'}',
      campaignId == null ? null : [campaignId],
    );
    return rows.first['n'] as int;
  }

  /// Vrai si un formulaire en attente porte déjà ce ménage dans la campagne
  /// (contrôle de doublon local ; le serveur contrôle aussi).
  Future<bool> householdPending(String campaignId, String householdId) async {
    final rows = await db.query('forms',
        columns: ['client_submission_id'], where: 'campaign_id = ? AND household_id = ?', whereArgs: [campaignId, householdId.trim()]);
    return rows.isNotEmpty;
  }

  Future<List<LocalPhoto>> photos(String clientSubmissionId) async => [
        for (final r in await db.query('photos',
            where: 'client_submission_id = ?', whereArgs: [clientSubmissionId], orderBy: 'position ASC'))
          LocalPhoto(
            id: r['id'] as String,
            position: r['position'] as int,
            bytes: r['bytes'] is Uint8List ? r['bytes'] as Uint8List : Uint8List.fromList((r['bytes'] as List).cast<int>()),
            sha256: r['sha256'] as String,
            serverId: r['server_id'] as String?,
          ),
      ];

  Future<void> setPhotoServerId(String photoId, String serverId) async {
    await db.update('photos', {'server_id': serverId}, where: 'id = ?', whereArgs: [photoId]);
  }

  Future<void> markAttempt(String clientSubmissionId, {required FormStatus status, String? error}) async {
    await db.rawUpdate(
      'UPDATE forms SET status = ?, last_error = ?, attempts = attempts + 1 WHERE client_submission_id = ?',
      [status.name, error, clientSubmissionId],
    );
  }

  Future<void> requeue(String clientSubmissionId) async {
    await db.update('forms', {'status': FormStatus.pending.name, 'last_error': null},
        where: 'client_submission_id = ?', whereArgs: [clientSubmissionId]);
  }

  /// Suppression volontaire par l'enquêteur (formulaire bloqué).
  Future<void> deleteForm(String clientSubmissionId) async {
    await db.transaction((txn) async {
      await txn.delete('photos', where: 'client_submission_id = ?', whereArgs: [clientSubmissionId]);
      await txn.delete('forms', where: 'client_submission_id = ?', whereArgs: [clientSubmissionId]);
    });
  }

  /// Accusé de réception serveur : le formulaire et ses photos sont effacés,
  /// seule une trace sans donnée personnelle est conservée.
  Future<void> recordVerdict(SyncVerdict v) async {
    await db.transaction((txn) async {
      final rows = await txn.query('forms',
          columns: ['campaign_id', 'campaign_title'], where: 'client_submission_id = ?', whereArgs: [v.clientSubmissionId]);
      if (rows.isEmpty) return;
      await txn.insert(
        'history',
        {
          'client_submission_id': v.clientSubmissionId,
          'campaign_id': rows.first['campaign_id'],
          'campaign_title': rows.first['campaign_title'],
          'status': v.accepted ? 'ACCEPTED' : 'REJECTED',
          'reasons': jsonEncode(v.reasons),
          'server_id': v.serverId,
          'synced_at': DateTime.now().toUtc().toIso8601String(),
        },
        conflictAlgorithm: ConflictAlgorithm.replace,
      );
      await txn.delete('photos', where: 'client_submission_id = ?', whereArgs: [v.clientSubmissionId]);
      await txn.delete('forms', where: 'client_submission_id = ?', whereArgs: [v.clientSubmissionId]);
    });
  }

  Future<List<HistoryEntry>> history({int limit = 200}) async =>
      [for (final r in await db.query('history', orderBy: 'synced_at DESC', limit: limit)) HistoryEntry.fromRow(r)];

  Future<void> clearHistory() => db.delete('history');

  // --- Doléances --------------------------------------------------------------

  Future<void> saveGrievance(Grievance g) => db.insert('grievances', g.toRow());

  Future<List<Grievance>> grievances({bool? sent, FormStatus? status}) async {
    final where = [
      if (sent == true) 'tracking_code IS NOT NULL',
      if (sent == false) 'tracking_code IS NULL',
      if (status != null) 'status = ?',
    ];
    final rows = await db.query(
      'grievances',
      where: where.isEmpty ? null : where.join(' AND '),
      whereArgs: status == null ? null : [status.name],
      orderBy: 'created_at DESC',
    );
    return [for (final r in rows) Grievance.fromRow(r)];
  }

  Future<void> markGrievanceAttempt(String id, {required FormStatus status, String? error}) async {
    await db.rawUpdate(
      'UPDATE grievances SET status = ?, last_error = ?, attempts = attempts + 1 WHERE id = ?',
      [status.name, error, id],
    );
  }

  /// Accusé de réception : description et contact (données personnelles)
  /// effacés, seul le code de suivi est gardé.
  Future<void> recordGrievanceReceipt(String id, String trackingCode, String serverStatus) async {
    await db.update(
      'grievances',
      {
        'tracking_code': trackingCode,
        'server_status': serverStatus,
        'description': '',
        'contact': null,
        'last_error': null,
        'synced_at': DateTime.now().toUtc().toIso8601String(),
      },
      where: 'id = ?',
      whereArgs: [id],
    );
  }

  Future<void> requeueGrievance(String id) =>
      db.update('grievances', {'status': FormStatus.pending.name, 'last_error': null}, where: 'id = ?', whereArgs: [id]);

  Future<void> deleteGrievance(String id) => db.delete('grievances', where: 'id = ?', whereArgs: [id]);

  Future<void> close() => db.close();
}
