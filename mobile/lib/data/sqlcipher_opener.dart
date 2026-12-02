/// Ouverture SQLCipher réelle (appareil uniquement).
library;

import 'package:path_provider/path_provider.dart';
import 'package:sqflite_common/sqlite_api.dart';
import 'package:sqflite_sqlcipher/sqflite.dart' as cipher;

import 'key_manager.dart';
import 'local_store.dart';
import 'secure_kv.dart';
import 'store_manager.dart';

Future<Database> openSqlCipher(String path, String password) => cipher.openDatabase(
      path,
      password: password,
      version: schemaVersion,
      onConfigure: configureDatabase,
      onCreate: createSchema,
      onUpgrade: upgradeSchema,
    );

StoreManager productionStoreManager(SecureKeyValue kv) => StoreManager(
      keys: DatabaseKeyManager(kv),
      opener: openSqlCipher,
      deleter: cipher.deleteDatabase,
      databaseDirectory: () async => (await getApplicationSupportDirectory()).path,
    );
