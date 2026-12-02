/// Clé de chiffrement de la base locale (SQLCipher), propre à chaque enquêteur.
///
/// - 256 bits tirés de `Random.secure()`, jamais dérivés d'une donnée connue ;
/// - conservée uniquement dans le stockage sécurisé du système, sous une entrée
///   liée à l'identifiant (UUID) de l'enquêteur connecté ;
/// - détruite avec la base quand l'enquêteur se déconnecte sans formulaire en
///   attente.
library;

import 'dart:math';

import 'secure_kv.dart';

final _uuidRe = RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

/// Refuse tout identifiant qui ne serait pas un UUID (il sert aussi à nommer
/// le fichier de base : aucune injection de chemin possible).
String requireUserId(String userId) {
  final id = userId.toLowerCase();
  if (!_uuidRe.hasMatch(id)) throw ArgumentError('Identifiant utilisateur invalide');
  return id;
}

class DatabaseKeyManager {
  DatabaseKeyManager(this._kv, {Random? random}) : _random = random ?? Random.secure();

  final SecureKeyValue _kv;
  final Random _random;

  static String storageKeyFor(String userId) => 'gcl.db_key.${requireUserId(userId)}';

  /// Clé existante de l'enquêteur, ou nouvelle clé générée et enregistrée.
  Future<String> keyFor(String userId) async {
    final name = storageKeyFor(userId);
    final existing = await _kv.read(name);
    if (existing != null && RegExp(r'^[0-9a-f]{64}$').hasMatch(existing)) return existing;
    final key = List<int>.generate(32, (_) => _random.nextInt(256)).map((b) => b.toRadixString(16).padLeft(2, '0')).join();
    await _kv.write(name, key);
    return key;
  }

  Future<bool> hasKey(String userId) async => await _kv.read(storageKeyFor(userId)) != null;

  Future<void> destroyKey(String userId) => _kv.delete(storageKeyFor(userId));
}
