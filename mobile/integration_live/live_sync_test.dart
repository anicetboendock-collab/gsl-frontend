/// Synchronisation réelle contre un backend Django local (hors `flutter test`
/// par défaut : ce fichier n'est pas dans `test/`).
///
/// ```sh
/// E2E_BASE_URL=http://127.0.0.1:8001 E2E_EMAIL=... E2E_PASSWORD=... E2E_CAMPAIGN=<uuid> \
///   flutter test integration_live/live_sync_test.dart
/// ```
/// Le compte doit avoir le rôle FIELD_SURVEYOR et être affecté à la campagne
/// OPEN (polygone de backend/collecte/tests/test_api.py).
library;

import 'dart:io';

import 'package:cookie_jar/cookie_jar.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gcl_brigades/api/api_client.dart';
import 'package:gcl_brigades/core/canonical.dart';
import 'package:gcl_brigades/core/formatting.dart';
import 'package:gcl_brigades/core/geo.dart';
import 'package:gcl_brigades/data/models.dart';
import 'package:gcl_brigades/photo/overlay.dart';
import 'package:gcl_brigades/sync/sync_service.dart';
import 'package:image/image.dart' as img;
import 'package:uuid/uuid.dart';

import '../test/support/helpers.dart';

void main() {
  final env = Platform.environment;
  final base = env['E2E_BASE_URL'];
  final skip = base == null ? 'E2E_BASE_URL absent' : null;

  test('connexion, campagne, photos, synchronisation, idempotence, refresh', () async {
    final jar = CookieJar();
    final api = ApiClient(baseUrl: base!, cookieJar: jar);
    await api.login(env['E2E_EMAIL']!, env['E2E_PASSWORD']!);
    final me = await api.me();
    expect((me['roles'] as List).map((r) => r['role']), contains('FIELD_SURVEYOR'));

    final list = await api.campaigns();
    expect(list.map((c) => c['id']), contains(env['E2E_CAMPAIGN']));
    final campaign = Campaign(await api.campaign(env['E2E_CAMPAIGN']!));
    expect(campaign.questions, isNotEmpty);
    expect(campaign.minPhotos, 2);
    expect(campaign.maxGpsAccuracyM, '10');

    final store = await memoryStore();
    await store.replaceCampaigns([campaign.raw]);

    Future<SurveyForm> makeForm(String lat, String lon) async {
      final photos = <LocalPhoto>[];
      for (var i = 0; i < 2; i++) {
        final src = img.Image(width: 640, height: 480);
        img.fill(src, color: img.ColorRgb8(40 * i + 60, 120, 90));
        final p = burnOverlay(
          img.encodeJpg(src),
          OverlayInfo(
            campaignTitle: campaign.title,
            concession: campaign.entityName,
            latitude: lat,
            longitude: lon,
            accuracyM: '6.00',
            takenAt: DateTime.now(),
          ),
        );
        photos.add(LocalPhoto(id: const Uuid().v4(), position: i, bytes: p.bytes, sha256: p.sha256));
      }
      final draft = SurveyForm(
        clientSubmissionId: const Uuid().v4(),
        campaignId: campaign.id,
        campaignTitle: campaign.title,
        householdId: 'E2E-${DateTime.now().microsecondsSinceEpoch}',
        chefferie: campaign.chefferies.first,
        latitude: lat,
        longitude: lon,
        gpsAccuracyM: '6.00',
        deviceCapturedAt: formatUtcSeconds(DateTime.now().subtract(const Duration(minutes: 2))),
        answers: {for (final q in campaign.questions) q.ref: 3},
        contentHash: '',
        createdAt: DateTime.now().toUtc(),
        informedConsent: true,
      );
      final form = SurveyForm(
        clientSubmissionId: draft.clientSubmissionId,
        campaignId: draft.campaignId,
        campaignTitle: draft.campaignTitle,
        householdId: draft.householdId,
        chefferie: draft.chefferie,
        latitude: lat,
        longitude: lon,
        gpsAccuracyM: draft.gpsAccuracyM,
        deviceCapturedAt: draft.deviceCapturedAt,
        answers: draft.answers,
        contentHash: contentHash(draft.canonical([for (final p in photos) p.sha256])),
        createdAt: draft.createdAt,
        informedConsent: draft.informedConsent,
      );
      await store.saveForm(form, photos);
      return form;
    }

    // Contrôle local : le point intérieur passe, l'extérieur serait refusé à la saisie.
    final inside = checkPosition(latitude: -10.7, longitude: 25.45, accuracyM: 6, maxGpsAccuracyM: '10', polygon: campaign.polygon);
    final outside = checkPosition(latitude: -10.6, longitude: 25.45, accuracyM: 6, maxGpsAccuracyM: '10', polygon: campaign.polygon);
    expect(inside.accepted, isTrue);
    expect(outside.accepted, isFalse);

    final good = await makeForm('-10.700000', '25.450000');
    // Forcé en file malgré le refus local, pour vérifier que le serveur rejette aussi.
    final bad = await makeForm('-10.600000', '25.450000');
    final goodPhotos = await store.photos(good.clientSubmissionId);
    final goodPayload = good.toSyncJson(goodPhotos);

    final sync = SyncService(api: api, store: store);
    final report = await sync.syncNow();
    expect(report.outcome, SyncOutcome.completed, reason: report.summary);
    final byId = {for (final v in report.verdicts) v.clientSubmissionId: v};
    expect(byId[good.clientSubmissionId]!.accepted, isTrue, reason: byId[good.clientSubmissionId]!.reasons.join(' / '));
    expect(byId[bad.clientSubmissionId]!.accepted, isFalse);
    expect(byId[bad.clientSubmissionId]!.reasons.join(' '), contains('perimetre'));
    expect(await store.forms(), isEmpty);

    // Idempotence : renvoi du même clientSubmissionId (réponse perdue côté
    // appareil) → verdict déjà enregistré, aucun doublon.
    expect(await store.history(), hasLength(2));
    final again = await api.sync([
      {...goodPayload, 'photoIds': <String>[]},
    ]);
    expect(again.single.alreadyReceived, isTrue);
    expect(again.single.serverId, byId[good.clientSubmissionId]!.serverId);

    // Jeton d'accès invalide : un refresh, puis la requête aboutit.
    await jar.saveFromResponse(Uri.parse(base), [Cookie('gcl_access_token', 'invalide')..path = '/']);
    expect(await api.campaigns(), isNotEmpty);

    // ignore: avoid_print
    print('E2E OK : ${report.summary} ; horloge serveur - appareil = ${api.serverClockOffset}');
    await api.logout();
    sync.dispose();
    await store.close();
  }, skip: skip, timeout: const Timeout(Duration(minutes: 2)));
}
