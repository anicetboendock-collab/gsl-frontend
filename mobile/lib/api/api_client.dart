/// Client HTTP de l'API GCL (`/api/v1`).
///
/// - Session par cookies httpOnly rejoués par un cookie jar (persistant et
///   adossé au stockage sécurisé en production).
/// - Enveloppes `{data: ...}` / `{error: {code, message}, correlationId}`.
/// - Sur 401 : un seul `POST /auth/refresh` à la fois (la réutilisation d'un
///   refresh déjà consommé révoque toute la session côté serveur), puis une
///   seule nouvelle tentative de la requête.
/// - Aucune donnée personnelle n'est journalisée (pas d'intercepteur de log).
library;

import 'dart:async';
import 'dart:io' show HttpDate;
import 'dart:typed_data';

import 'package:cookie_jar/cookie_jar.dart';
import 'package:dio/dio.dart';
import 'package:dio_cookie_manager/dio_cookie_manager.dart';

import '../core/altcha.dart';
import '../data/models.dart';

class ApiException implements Exception {
  ApiException(this.status, this.code, this.message, [this.correlationId]);

  final int status;
  final String code;
  final String message;
  final String? correlationId;

  bool get isClientError => status >= 400 && status < 500;

  @override
  String toString() => 'ApiException($status, $code)';
}

/// Serveur injoignable (hors ligne, délai dépassé...) : réessayable.
class NetworkException implements Exception {
  const NetworkException();

  @override
  String toString() => 'NetworkException';
}

/// Le rafraîchissement a échoué : l'enquêteur doit se reconnecter.
class SessionExpiredException implements Exception {
  const SessionExpiredException();

  @override
  String toString() => 'SessionExpiredException';
}

class PhotoReceipt {
  const PhotoReceipt(this.id, this.originalSha256);

  final String id;
  final String originalSha256;
}

typedef AltchaSolver = Future<String?> Function(Map<String, dynamic> challenge);

Future<String?> _solveInline(Map<String, dynamic> c) async => solveAltcha(c);

class ApiClient {
  ApiClient({
    required String baseUrl,
    required this.cookieJar,
    HttpClientAdapter? adapter,
    AltchaSolver? altchaSolver,
  })  : _solveAltcha = altchaSolver ?? _solveInline,
        dio = Dio(
          BaseOptions(
            baseUrl: '${baseUrl.replaceAll(RegExp(r'/+$'), '')}/api/v1/',
            connectTimeout: const Duration(seconds: 15),
            sendTimeout: const Duration(seconds: 120),
            receiveTimeout: const Duration(seconds: 60),
            // Les statuts HTTP sont interprétés ici, pas par des exceptions Dio.
            validateStatus: (_) => true,
            responseType: ResponseType.json,
            headers: {'Accept': 'application/json'},
          ),
        ) {
    if (adapter != null) dio.httpClientAdapter = adapter;
    dio.interceptors.add(CookieManager(cookieJar));
  }

  final Dio dio;
  final CookieJar cookieJar;
  final AltchaSolver _solveAltcha;
  Future<bool>? _refreshing;

  /// Écart (serveur − terminal) mesuré sur l'en-tête `Date` de la dernière
  /// réponse. Sert à avertir l'enquêteur d'une horloge déréglée.
  Duration? serverClockOffset;

  static const _authPaths = {'auth/login', 'auth/refresh'};

  Future<dynamic> _request(
    String method,
    String path, {
    Object? Function()? body,
    bool retried = false,
  }) async {
    Response<dynamic> response;
    try {
      response = await dio.request<dynamic>(path, data: body?.call(), options: Options(method: method));
    } on DioException catch (e) {
      if (e.type == DioExceptionType.cancel) rethrow;
      throw const NetworkException();
    }
    _captureClock(response);
    final status = response.statusCode ?? 0;
    final json = response.data is Map ? Map<String, dynamic>.from(response.data as Map) : <String, dynamic>{};
    final error = json['error'] is Map ? Map<String, dynamic>.from(json['error'] as Map) : null;

    if (status == 401 && !_authPaths.contains(path) && error?['code'] != 'MFA_REQUIRED') {
      if (retried) throw const SessionExpiredException();
      if (await refresh()) return _request(method, path, body: body, retried: true);
      throw const SessionExpiredException();
    }
    if (status >= 400 || status == 0) {
      throw ApiException(
        status,
        (error?['code'] ?? 'HTTP_$status').toString(),
        (error?['message'] ?? 'Erreur du serveur ($status).').toString(),
        json['correlationId']?.toString(),
      );
    }
    return json.containsKey('data') ? json['data'] : json;
  }

  void _captureClock(Response<dynamic> r) {
    final header = r.headers.value('date');
    if (header == null) return;
    try {
      serverClockOffset = HttpDate.parse(header).difference(DateTime.now().toUtc());
    } catch (_) {}
  }

  /// Rafraîchissement mutualisé : les appels concurrents attendent le même.
  Future<bool> refresh() {
    return _refreshing ??= _doRefresh().whenComplete(() => _refreshing = null);
  }

  Future<bool> _doRefresh() async {
    try {
      await _request('POST', 'auth/refresh');
      return true;
    } on ApiException {
      return false;
    }
  }

  // --- Authentification ---------------------------------------------------

  /// Connexion ; lève `ApiException` avec `code == 'MFA_REQUIRED'` si un code
  /// TOTP est requis. Renvoie `{user: {...}}`.
  Future<Map<String, dynamic>> login(String email, String password, {String? mfaCode}) async {
    final challenge = await _request('GET', 'anti-robot/defi');
    final altcha = challenge is Map ? await _solveAltcha(Map<String, dynamic>.from(challenge)) : null;
    final data = await _request('POST', 'auth/login', body: () => {
          'email': email.trim().toLowerCase(),
          'password': password,
          if (mfaCode != null && mfaCode.isNotEmpty) 'mfaCode': mfaCode,
          'altcha': ?altcha,
        });
    return Map<String, dynamic>.from(data as Map);
  }

  Future<Map<String, dynamic>> me() async => Map<String, dynamic>.from(await _request('GET', 'auth/me') as Map);

  Future<void> logout() async {
    try {
      await _request('POST', 'auth/logout');
    } finally {
      await cookieJar.deleteAll();
    }
  }

  // --- Collecte --------------------------------------------------------------

  Future<List<Map<String, dynamic>>> campaigns() async =>
      [for (final c in await _request('GET', 'collecte/campagnes') as List) Map<String, dynamic>.from(c as Map)];

  Future<Map<String, dynamic>> campaign(String id) async =>
      Map<String, dynamic>.from(await _request('GET', 'collecte/campagnes/${Uri.encodeComponent(id)}') as Map);

  Future<PhotoReceipt> uploadPhoto(Uint8List bytes, String filename) async {
    final data = await _request(
      'POST',
      'collecte/photos',
      // FormData ne peut être envoyé qu'une fois : reconstruit à chaque essai.
      body: () => FormData.fromMap({'file': MultipartFile.fromBytes(bytes, filename: filename)}),
    ) as Map;
    return PhotoReceipt(data['id'] as String, data['originalSha256'] as String);
  }

  /// Doléance recueillie par la brigade → `{trackingCode, status}`.
  Future<(String, String)> submitGrievance(Map<String, dynamic> body) async {
    final data = await _request('POST', 'doleances', body: () => body) as Map;
    return (data['trackingCode'] as String, (data['status'] ?? '').toString());
  }

  Future<List<SyncVerdict>> sync(List<Map<String, dynamic>> submissions) async {
    final data = await _request('POST', 'collecte/synchronisation', body: () => {'submissions': submissions}) as List;
    return [for (final r in data) SyncVerdict.fromJson(Map<String, dynamic>.from(r as Map))];
  }
}
