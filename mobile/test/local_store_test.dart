import 'package:cookie_jar/cookie_jar.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gcl_brigades/data/key_manager.dart';
import 'package:gcl_brigades/data/models.dart';
import 'package:gcl_brigades/data/secure_cookie_storage.dart';
import 'package:gcl_brigades/data/secure_kv.dart';
import 'package:gcl_brigades/data/store_manager.dart';
import 'package:sqflite_common/sqlite_api.dart';

import 'support/helpers.dart';

const alice = '6f1c2b3a-1111-4222-8333-944455556666';
const bob = '7a2d3c4b-2222-4333-9444-a55566667777';

void main() {
  group('Clé de chiffrement de la base', () {
    test('256 bits aléatoires, stockés dans le stockage sécurisé, stables', () async {
      final kv = MemorySecureKeyValue();
      final keys = DatabaseKeyManager(kv);
      final k1 = await keys.keyFor(alice);
      expect(k1, matches(RegExp(r'^[0-9a-f]{64}$')));
      expect(kv.values[DatabaseKeyManager.storageKeyFor(alice)], k1);
      expect(await keys.keyFor(alice), k1, reason: 'même clé à la réouverture');
    });

    test('une clé distincte par enquêteur, jamais dérivée de son identifiant', () async {
      final keys = DatabaseKeyManager(MemorySecureKeyValue());
      final a = await keys.keyFor(alice);
      final b = await keys.keyFor(bob);
      expect(a, isNot(b));
      expect(a.contains(alice.replaceAll('-', '')), isFalse);
      // Deux installations : deux clés différentes pour le même enquêteur.
      expect(await DatabaseKeyManager(MemorySecureKeyValue()).keyFor(alice), isNot(a));
    });

    test('identifiant non UUID refusé (pas d\'injection de chemin)', () {
      final keys = DatabaseKeyManager(MemorySecureKeyValue());
      expect(() => keys.keyFor('../../etc'), throwsArgumentError);
      expect(() => requireUserId('abc'), throwsArgumentError);
    });

    test('valeur corrompue dans le stockage : nouvelle clé', () async {
      final kv = MemorySecureKeyValue()..values[DatabaseKeyManager.storageKeyFor(alice)] = 'pas-une-cle';
      final key = await DatabaseKeyManager(kv).keyFor(alice);
      expect(key, matches(RegExp(r'^[0-9a-f]{64}$')));
    });
  });

  group('StoreManager', () {
    late MemorySecureKeyValue kv;
    late List<(String, String)> opened;
    late List<String> deleted;
    late StoreManager manager;

    setUp(() {
      kv = MemorySecureKeyValue();
      opened = [];
      deleted = [];
      manager = StoreManager(
        keys: DatabaseKeyManager(kv),
        opener: (path, password) async {
          opened.add((path, password));
          return openMemoryDatabase();
        },
        deleter: (path) async => deleted.add(path),
        databaseDirectory: () async => '/data/app',
      );
    });

    test('la base est ouverte avec la clé propre à l\'enquêteur', () async {
      final s1 = await manager.open(alice);
      final s2 = await manager.open(bob);
      expect(opened[0].$1, '/data/app/gcl_$alice.db');
      expect(opened[0].$2, kv.values[DatabaseKeyManager.storageKeyFor(alice)]);
      expect(opened[1].$1, '/data/app/gcl_$bob.db');
      expect(opened[1].$2, isNot(opened[0].$2));
      await s1.close();
      await s2.close();
    });

    test('destruction : fichier ET clé effacés', () async {
      await (await manager.open(alice)).close();
      await manager.destroy(alice);
      expect(deleted, ['/data/app/gcl_$alice.db']);
      expect(kv.values.containsKey(DatabaseKeyManager.storageKeyFor(alice)), isFalse);
    });
  });

  group('LocalStore', () {
    test('cache des campagnes : le détail est conservé lors d\'un rafraîchissement de liste', () async {
      final store = await memoryStore();
      await store.replaceCampaigns([
        {'id': 'c1', 'title': 'Campagne', 'polygon': {'type': 'Polygon'}, 'questions': [{'ref': 'AC1.1'}]},
      ]);
      await store.replaceCampaigns([
        {'id': 'c1', 'title': 'Campagne renommée'},
      ]);
      final c = (await store.campaigns()).single;
      expect(c.title, 'Campagne renommée');
      expect(c.isReadyOffline, isTrue);
      await store.close();
    });

    test('formulaire + photos enregistrés ; effacement sûr activé', () async {
      final store = await memoryStore();
      final (f, p) = sampleForm();
      await store.saveForm(f, p);
      expect((await store.forms()).single.contentHash, f.contentHash);
      expect((await store.photos(f.clientSubmissionId)).map((x) => x.sha256), p.map((x) => x.sha256));
      expect(await store.householdPending(f.campaignId, ' ${f.householdId} '), isTrue);
      final pragma = await store.db.rawQuery('PRAGMA secure_delete');
      expect(pragma.first.values.first, 1);
      await store.recordVerdict(SyncVerdict(
          clientSubmissionId: f.clientSubmissionId, serverId: 's', accepted: true, reasons: const [], alreadyReceived: false));
      expect(await store.forms(), isEmpty);
      expect(await store.db.query('photos'), isEmpty);
      await store.close();
    });

    test('un formulaire ne peut pas être enregistré deux fois (clé primaire)', () async {
      final store = await memoryStore();
      final (f, p) = sampleForm();
      await store.saveForm(f, p);
      expect(() => store.saveForm(f, const []), throwsA(isA<DatabaseException>()));
      await store.close();
    });
  });

  test('cookies de session conservés dans le stockage sécurisé', () async {
    final kv = MemorySecureKeyValue();
    final jar = PersistCookieJar(storage: SecureCookieStorage(kv));
    await jar.saveFromResponse(Uri.parse('http://10.0.2.2:8000/api/v1/auth/login'), [Cookie('gcl_access_token', 'jeton')]);
    expect(kv.values.keys.every((k) => k.startsWith('gcl.cookies.')), isTrue);
    expect(kv.values.values.join(), contains('jeton'));
    final again = PersistCookieJar(storage: SecureCookieStorage(kv));
    final loaded = await again.loadForRequest(Uri.parse('http://10.0.2.2:8000/api/v1/auth/me'));
    expect(loaded.single.value, 'jeton');
  });
}
