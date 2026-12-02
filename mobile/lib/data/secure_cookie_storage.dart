/// Magasin du `PersistCookieJar` adossé au stockage sécurisé du système :
/// les cookies de session (httpOnly côté serveur) ne sont jamais écrits en
/// clair sur le disque.
library;

import 'package:cookie_jar/cookie_jar.dart';

import 'secure_kv.dart';

class SecureCookieStorage implements Storage {
  SecureCookieStorage(this._kv);

  final SecureKeyValue _kv;
  static const _prefix = 'gcl.cookies.';

  @override
  Future<void> init(bool persistSession, bool ignoreExpires) async {}

  @override
  Future<String?> read(String key) => _kv.read('$_prefix$key');

  @override
  Future<void> write(String key, String value) => _kv.write('$_prefix$key', value);

  @override
  Future<void> delete(String key) => _kv.delete('$_prefix$key');

  @override
  Future<void> deleteAll(List<String> keys) async {
    for (final k in keys) {
      await delete(k);
    }
  }
}
