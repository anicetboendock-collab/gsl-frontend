import 'package:cookie_jar/cookie_jar.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gcl_brigades/api/api_client.dart';
import 'package:gcl_brigades/data/local_store.dart';
import 'package:gcl_brigades/data/models.dart';
import 'package:gcl_brigades/sync/sync_service.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

import 'support/fake_server.dart';
import 'support/helpers.dart';

int _n = 0;

Grievance grievance({String description = "Le forage du village est a sec depuis trois semaines.", String? contact}) {
  _n++;
  return Grievance(
    id: '00000000-0000-4000-9000-${_n.toString().padLeft(12, '0')}',
    campaignId: campaignId,
    campaignTitle: 'Barometre IAC Kolwezi 2026',
    entityId: '11111111-2222-4333-8444-555566667777',
    chefferie: 'Kawama',
    category: 'EAU',
    description: description,
    contact: contact,
    createdAt: DateTime.utc(2026, 9, 30, 9, 0, _n),
  );
}

void main() {
  late FakeGclServer server;
  late ApiClient api;
  late LocalStore store;
  late SyncService sync;

  setUp(() async {
    server = FakeGclServer();
    api = ApiClient(baseUrl: 'http://gcl.test', cookieJar: CookieJar(), adapter: server);
    await api.login('brigade@example.cd', 'secret');
    store = await memoryStore();
    sync = SyncService(api: api, store: store, retryDelay: const Duration(hours: 1));
  });

  tearDown(() async {
    sync.dispose();
    await store.close();
  });

  test('doléance transmise : code de suivi gardé, description et contact effacés', () async {
    await store.saveGrievance(grievance(contact: '+243 990 000 001'));
    final report = await sync.syncNow();
    expect(report.grievanceCodes, ['DOL-000001']);
    expect(server.grievances.single, {
      'clientGrievanceId': '00000000-0000-4000-9000-000000000001',
        'entityId': '11111111-2222-4333-8444-555566667777',
      'chefferie': 'Kawama',
      'category': 'EAU',
      'description': 'Le forage du village est a sec depuis trois semaines.',
      'contact': '+243 990 000 001',
    });
    final g = (await store.grievances()).single;
    expect(g.trackingCode, 'DOL-000001');
    expect(g.description, isEmpty);
    expect(g.contact, isNull);
    expect(await store.grievances(sent: false), isEmpty);
    // Pas de second envoi.
    await sync.syncNow();
    expect(server.grievances, hasLength(1));
  });

  test("session expirée : vérification préalable (refresh) plutôt qu'un refus anti-robot", () async {
    await store.saveGrievance(grievance());
    server.expireAccess();
    final report = await sync.syncNow();
    expect(server.refreshCalls, 1);
    expect(report.grievanceCodes, hasLength(1));
  });

  test('refus de validation : doléance bloquée, les autres passent', () async {
    await store.saveGrievance(grievance(description: 'trop court'));
    await store.saveGrievance(grievance());
    final report = await sync.syncNow();
    expect(report.grievanceCodes, hasLength(1));
    expect(report.blocked, hasLength(1));
    expect((await store.grievances(status: FormStatus.blocked)).single.lastError, isNotNull);
  });

  test('hors ligne : doléance conservée', () async {
    await store.saveGrievance(grievance());
    server.offline = true;
    final report = await sync.syncNow();
    expect(report.outcome, SyncOutcome.offline);
    expect(report.remaining, 1);
  });

  test('validation locale de la description', () {
    expect(validateGrievanceDescription('court'), isNotNull);
    expect(validateGrievanceDescription('x' * 20), isNull);
    expect(validateGrievanceDescription('x' * 3001), isNotNull);
  });

  test('mise à niveau du schéma v1 → v2 : table des doléances ajoutée', () async {
    final db = await databaseFactoryFfi.openDatabase(inMemoryDatabasePath,
        options: OpenDatabaseOptions(version: 1, singleInstance: false, onCreate: (db, v) async {
          await db.execute('CREATE TABLE forms (client_submission_id TEXT PRIMARY KEY)');
        }));
    await upgradeSchema(db, 1, 2);
    final tables = await db.rawQuery("SELECT name FROM sqlite_master WHERE type='table' AND name='grievances'");
    expect(tables, hasLength(1));
    await db.close();
  });

  test('mise à niveau v2 → v3 : colonne de consentement, anciens formulaires non consentis', () async {
    final db = await databaseFactoryFfi.openDatabase(inMemoryDatabasePath,
        options: OpenDatabaseOptions(version: 1, singleInstance: false, onCreate: (db, v) async {
          await db.execute('CREATE TABLE forms (client_submission_id TEXT PRIMARY KEY)');
          await db.execute("INSERT INTO forms VALUES ('ancien')");
        }));
    await upgradeSchema(db, 2, 3);
    final row = (await db.query('forms')).single;
    expect(row['informed_consent'], 0);
    await db.close();
  });
}
