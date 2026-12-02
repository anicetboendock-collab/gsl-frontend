/// État applicatif : session de l'enquêteur, base chiffrée, synchronisation.
library;

import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';

import 'api/api_client.dart';
import 'data/key_manager.dart';
import 'data/local_store.dart';
import 'data/models.dart';
import 'data/secure_kv.dart';
import 'data/store_manager.dart';
import 'sync/sync_service.dart';

const String surveyorRole = 'FIELD_SURVEYOR';

class Session {
  const Session({required this.userId, required this.fullName, required this.email});

  factory Session.fromJson(Map<String, dynamic> j) =>
      Session(userId: j['userId'] as String, fullName: j['fullName'] as String, email: j['email'] as String);

  final String userId;
  final String fullName;
  final String email;

  Map<String, dynamic> toJson() => {'userId': userId, 'fullName': fullName, 'email': email};
}

class NotSurveyorException implements Exception {
  const NotSurveyorException();
}

class AppState extends ChangeNotifier {
  AppState({required this.kv, required this.api, required this.stores, this.onlineChanges});

  static const _sessionKey = 'gcl.session';

  final SecureKeyValue kv;
  final ApiClient api;
  final StoreManager stores;
  final Stream<bool>? onlineChanges;

  Session? session;
  LocalStore? store;
  SyncService? sync;
  bool sessionExpired = false;
  bool ready = false;
  String? storeError;

  /// Reprise hors ligne : la dernière session et sa base sont rouvertes sans
  /// réseau (la saisie ne dépend pas d'une session serveur valide).
  Future<void> init() async {
    final raw = await kv.read(_sessionKey);
    if (raw != null) {
      try {
        session = Session.fromJson(jsonDecode(raw) as Map<String, dynamic>);
        await _openStore();
      } catch (_) {
        session = null;
      }
    }
    ready = true;
    notifyListeners();
  }

  Future<void> _openStore() async {
    try {
      store = await stores.open(session!.userId);
      storeError = null;
      sync?.dispose();
      sync = SyncService(api: api, store: store!, onlineChanges: onlineChanges)..addListener(_onSync);
    } catch (_) {
      storeError = 'Base locale illisible (clé absente ou fichier endommagé).';
      store = null;
    }
  }

  void _onSync() {
    if (sync?.lastReport?.outcome == SyncOutcome.sessionExpired) sessionExpired = true;
    notifyListeners();
  }

  Future<void> login(String email, String password, {String? mfaCode}) async {
    final result = await api.login(email, password, mfaCode: mfaCode);
    final user = Map<String, dynamic>.from(result['user'] as Map? ?? const {});
    final me = await api.me();
    final roles = [for (final r in (me['roles'] as List? ?? const [])) (r as Map)['role']];
    if (!roles.contains(surveyorRole)) {
      try {
        await api.logout();
      } catch (_) {}
      throw const NotSurveyorException();
    }
    final next = Session(
      userId: requireUserId((me['id'] ?? user['id']) as String),
      fullName: (me['fullName'] ?? user['fullName'] ?? '') as String,
      email: (me['email'] ?? email) as String,
    );
    if (session?.userId != next.userId) {
      // Autre enquêteur : la base précédente reste chiffrée sous sa propre clé.
      sync?.dispose();
      sync = null;
      await store?.close();
      store = null;
    }
    session = next;
    sessionExpired = false;
    await kv.write(_sessionKey, jsonEncode(next.toJson()));
    if (store == null) await _openStore();
    notifyListeners();
    unawaited(_refreshQuietly());
    unawaited(sync?.syncIfPending());
  }

  Future<void> _refreshQuietly() async {
    try {
      await refreshCampaigns();
    } catch (_) {}
  }

  /// Télécharge les campagnes affectées et leur détail (polygone, questions)
  /// pour la saisie hors ligne.
  Future<void> refreshCampaigns() async {
    final s = store;
    if (s == null) return;
    try {
      final list = await api.campaigns();
      final details = <Map<String, dynamic>>[];
      for (final c in list) {
        details.add(await api.campaign(c['id'] as String));
      }
      await s.replaceCampaigns(details);
    } on SessionExpiredException {
      sessionExpired = true;
      rethrow;
    } finally {
      notifyListeners();
    }
  }

  /// Redessine les écrans après une action locale (suppression, relance).
  void refreshUi() => notifyListeners();

  /// Formulaires et doléances non encore transmis.
  Future<int> pendingCount() async {
    final s = store;
    if (s == null) return 0;
    return await s.countForms() + (await s.grievances(sent: false)).length;
  }

  /// Déconnexion. Sans formulaire en attente, la base et sa clé sont
  /// détruites ; sinon elles sont conservées (chiffrées) jusqu'à la
  /// reconnexion du même enquêteur.
  Future<void> logout() async {
    final s = session;
    final pending = await pendingCount();
    try {
      await api.logout();
    } catch (_) {
      await api.cookieJar.deleteAll();
    }
    sync?.dispose();
    sync = null;
    await store?.close();
    store = null;
    if (s != null && pending == 0) await stores.destroy(s.userId);
    await kv.delete(_sessionKey);
    session = null;
    sessionExpired = false;
    notifyListeners();
  }

  /// Dernier recours si la base est illisible : on repart d'une base vide.
  Future<void> resetLocalStore() async {
    final s = session;
    if (s == null) return;
    await stores.destroy(s.userId);
    await _openStore();
    notifyListeners();
  }

  Future<void> saveGrievance(Grievance g) async {
    await store!.saveGrievance(g);
    notifyListeners();
    unawaited(sync?.syncNow());
  }

  Future<void> saveForm(SurveyForm form, List<LocalPhoto> photos) async {
    await store!.saveForm(form, photos);
    notifyListeners();
    unawaited(sync?.syncNow());
  }
}
