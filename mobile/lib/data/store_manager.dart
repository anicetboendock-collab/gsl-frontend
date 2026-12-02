/// Ouverture / destruction de la base chiffrée d'un enquêteur.
library;

import 'package:path/path.dart' as p;
import 'package:sqflite_common/sqlite_api.dart';

import 'key_manager.dart';
import 'local_store.dart';

/// Ouvre (ou crée) une base chiffrée avec [password]. En production :
/// `sqflite_sqlcipher` ; en test : un faux qui vérifie la clé transmise.
typedef EncryptedOpener = Future<Database> Function(String path, String password);
typedef DatabaseDeleter = Future<void> Function(String path);

/// Configuration commune à l'ouverture (clés étrangères, effacement sûr).
Future<void> configureDatabase(Database db) async {
  await db.execute('PRAGMA foreign_keys = ON');
  // Les pages libérées sont écrasées : un formulaire effacé ne reste pas
  // lisible dans les pages libres du fichier.
  await db.execute('PRAGMA secure_delete = ON');
}

class StoreManager {
  StoreManager({
    required this.keys,
    required this.opener,
    required this.deleter,
    required this.databaseDirectory,
  });

  final DatabaseKeyManager keys;
  final EncryptedOpener opener;
  final DatabaseDeleter deleter;
  final Future<String> Function() databaseDirectory;

  Future<String> pathFor(String userId) async => p.join(await databaseDirectory(), 'gcl_${requireUserId(userId)}.db');

  /// La base n'est jamais ouverte sans la clé propre à [userId].
  Future<LocalStore> open(String userId) async {
    final path = await pathFor(userId);
    final key = await keys.keyFor(userId);
    return LocalStore(await opener(path, key));
  }

  /// Efface la base ET la clé de l'enquêteur (déconnexion sans attente).
  Future<void> destroy(String userId) async {
    await deleter(await pathFor(userId));
    await keys.destroyKey(userId);
  }
}
