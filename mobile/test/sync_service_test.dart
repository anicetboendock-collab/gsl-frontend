import 'dart:async';

import 'package:cookie_jar/cookie_jar.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gcl_brigades/api/api_client.dart';
import 'package:gcl_brigades/data/local_store.dart';
import 'package:gcl_brigades/data/models.dart';
import 'package:gcl_brigades/sync/sync_service.dart';

import 'support/fake_server.dart';
import 'support/helpers.dart';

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

  Future<List<String>> save(List<(SurveyForm, List<LocalPhoto>)> forms) async {
    for (final (f, p) in forms) {
      await store.saveForm(f, p);
    }
    return [for (final (f, _) in forms) f.clientSubmissionId];
  }

  test('photos puis formulaire ; verdicts par formulaire ; effacement local', () async {
    final good = sampleForm();
    final bad = sampleForm();
    server.rejectHouseholds.add(bad.$1.householdId);
    await save([good, bad]);

    final report = await sync.syncNow();

    expect(report.outcome, SyncOutcome.completed);
    expect(server.photoUploads, 4);
    expect(server.log.indexOf('POST collecte/synchronisation'), greaterThan(server.log.lastIndexOf('POST collecte/photos')));
    expect(report.accepted, 1);
    expect(report.rejected, 1);
    final rejected = report.verdicts.firstWhere((v) => !v.accepted);
    expect(rejected.clientSubmissionId, bad.$1.clientSubmissionId);
    expect(rejected.reasons.single, contains('perimetre'));

    // Formulaires et photos effacés ; historique sans donnée personnelle.
    expect(await store.forms(), isEmpty);
    expect(await store.photos(good.$1.clientSubmissionId), isEmpty);
    expect((await store.db.query('photos')), isEmpty);
    final history = await store.history();
    expect(history, hasLength(2));
    final row = (await store.db.query('history')).first;
    expect(row.keys, isNot(contains('household_id')));
    expect(row.values.map((v) => v.toString()).join(), isNot(contains('MEN-')));
    expect(history.firstWhere((h) => !h.accepted).reasons.single, contains('perimetre'));
  });

  test('renvoi idempotent après coupure : pas de doublon, photos non renvoyées', () async {
    final ids = await save([sampleForm(), sampleForm()]);
    server.dropNextSyncResponse = true;

    final first = await sync.syncNow();
    expect(first.outcome, SyncOutcome.offline);
    expect(server.submissions, hasLength(2)); // traité côté serveur...
    expect(await store.forms(), hasLength(2)); // ...mais pas d'accusé reçu : conservé.
    final photos = await store.photos(ids.first);
    expect(photos.every((p) => p.serverId != null), isTrue);

    final second = await sync.syncNow();
    expect(second.outcome, SyncOutcome.completed);
    expect(server.photoUploads, 4, reason: 'les photos déjà reçues ne sont pas renvoyées');
    expect(second.verdicts.every((v) => v.alreadyReceived && v.accepted), isTrue);
    expect(server.submissions, hasLength(2));
    expect(await store.forms(), isEmpty);
  });

  test('401 : un seul rafraîchissement puis nouvelle tentative', () async {
    await save([sampleForm()]);
    server.expireAccess();

    final report = await sync.syncNow();

    expect(report.outcome, SyncOutcome.completed);
    expect(server.refreshCalls, 1);
    expect(report.accepted, 1);
  });

  test('401 concurrents : le refresh est mutualisé (pas de réutilisation du jeton)', () async {
    server.expireAccess();
    await Future.wait([api.campaigns(), api.me(), api.campaigns()]);
    expect(server.refreshCalls, 1);
  });

  test('refresh refusé : session expirée, formulaires conservés', () async {
    await save([sampleForm()]);
    server
      ..expireAccess()
      ..refreshAllowed = false;

    final report = await sync.syncNow();

    expect(report.outcome, SyncOutcome.sessionExpired);
    expect(server.refreshCalls, 1);
    expect(await store.forms(status: FormStatus.pending), hasLength(1));
  });

  test('hors ligne : rien n\'est perdu', () async {
    await save([sampleForm()]);
    server.offline = true;
    final report = await sync.syncNow();
    expect(report.outcome, SyncOutcome.offline);
    expect(report.remaining, 1);
  });

  test('empreinte de photo incohérente : formulaire bloqué, non envoyé', () async {
    final (f, _) = sampleForm();
    await save([sampleForm(), (f, sampleForm().$2)]); // seconde : photos d'un autre formulaire → empreinte locale fausse
    final report = await sync.syncNow();
    expect(report.blocked, [f.clientSubmissionId]);
    expect((await store.forms(status: FormStatus.blocked)).single.lastError, contains('empreinte'));
    expect(report.accepted, 1);

    server.corruptNextPhoto = true;
    final other = sampleForm();
    await save([other]);
    final r2 = await sync.syncNow();
    expect(r2.blocked, [other.$1.clientSubmissionId]);
    expect(server.syncCalls, 1, reason: 'aucun envoi du formulaire à la photo altérée');
  });

  test('refus global 400 d\'un lot : le formulaire fautif est isolé', () async {
    final a = sampleForm();
    final bad = sampleForm(household: 'INVALIDE');
    final c = sampleForm();
    server.invalidHouseholds.add('INVALIDE');
    await save([a, bad, c]);

    final report = await sync.syncNow();

    expect(report.accepted, 2);
    expect(report.blocked, [bad.$1.clientSubmissionId]);
    expect((await store.forms()).single.status, FormStatus.blocked);

    // Relance manuelle après correction côté serveur.
    server.invalidHouseholds.clear();
    await store.requeue(bad.$1.clientSubmissionId);
    expect((await sync.syncNow()).accepted, 1);
    expect(await store.forms(), isEmpty);
  });

  test('429 : arrêt de la tournée, formulaires conservés', () async {
    await save([sampleForm()]);
    server.rateLimitNext = true;
    final report = await sync.syncNow();
    expect(report.outcome, SyncOutcome.rateLimited);
    expect(await store.forms(status: FormStatus.pending), hasLength(1));
  });

  test('lots de 50 au plus', () async {
    await save([for (var i = 0; i < 51; i++) sampleForm(photoCount: 0)]);
    final report = await sync.syncNow();
    expect(server.batchSizes, [50, 1]);
    expect(report.accepted, 51);
  });

  test('appels simultanés : une seule tournée', () async {
    await save([sampleForm()]);
    final results = await Future.wait([sync.syncNow(), sync.syncNow()]);
    expect(identical(results[0], results[1]), isTrue);
    expect(server.syncCalls, 1);
  });

  test('retour du réseau : synchronisation automatique', () async {
    final online = StreamController<bool>();
    final auto = SyncService(api: api, store: store, onlineChanges: online.stream);
    await save([sampleForm()]);
    online.add(true);
    await pumpUntil(() async => (await store.forms()).isEmpty);
    expect(server.syncCalls, 1);
    auto.dispose();
    await online.close();
  });

  test('connexion : preuve anti-robot résolue et envoyée', () {
    expect(server.loginCalls, 1);
    expect(server.lastAltcha, isNotNull);
  });

  test('consentement éclairé : enregistré localement et envoyé (hors contentHash)', () async {
    final (f, p) = sampleForm();
    await save([(f, p)]);
    expect((await store.forms()).single.informedConsent, isTrue);
    expect(f.toSyncJson(p)['informedConsent'], isTrue);
    final report = await sync.syncNow();
    expect(report.accepted, 1);
  });

  test('formulaire sans consentement : bloqué localement, jamais envoyé', () async {
    final (f, p) = sampleForm(consent: false);
    await save([(f, p)]);
    final report = await sync.syncNow();
    expect(report.blocked, [f.clientSubmissionId]);
    expect(server.photoUploads, 0);
    expect(server.syncCalls, 0);
    expect((await store.forms()).single.lastError, contains('Consentement'));
  });
}

Future<void> pumpUntil(Future<bool> Function() condition) async {
  for (var i = 0; i < 100; i++) {
    if (await condition()) return;
    await Future<void>.delayed(const Duration(milliseconds: 10));
  }
  fail('condition non atteinte');
}
