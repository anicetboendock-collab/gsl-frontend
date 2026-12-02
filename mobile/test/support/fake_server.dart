/// Faux serveur GCL branché sous Dio (HttpClientAdapter) : reproduit le
/// contrat de `/api/v1` utile à l'application (cookies de session, rotation
/// du refresh, téléversement de photo, synchronisation idempotente).
library;

import 'dart:convert';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';

class FakeGclServer implements HttpClientAdapter {
  // --- Session ---------------------------------------------------------------
  int _generation = 1;
  String get access => 'access-$_generation';
  String get refreshToken => 'refresh-$_generation';
  bool refreshAllowed = true;
  int refreshCalls = 0;
  int loginCalls = 0;
  String? lastAltcha;

  /// Invalide le jeton d'accès courant (expiration après 15 min).
  void expireAccess() => _expired = true;
  bool _expired = false;

  // --- Données ---------------------------------------------------------------
  final Map<String, String> photos = {}; // id -> sha256
  final Map<String, Map<String, dynamic>> submissions = {}; // clientSubmissionId -> verdict
  int photoUploads = 0;
  final List<Map<String, dynamic>> grievances = [];
  int syncCalls = 0;
  final List<int> batchSizes = [];

  /// Ménages refusés par les règles serveur (verdict REJECTED).
  final Set<String> rejectHouseholds = {};

  /// Ménage invalide au sens du sérialiseur : tout le lot reçoit un 400.
  final Set<String> invalidHouseholds = {};

  /// Le serveur traite le prochain lot mais la réponse se perd (coupure).
  bool dropNextSyncResponse = false;

  /// Le prochain téléversement renvoie une empreinte différente.
  bool corruptNextPhoto = false;

  /// Répond 429 à la prochaine requête authentifiée.
  bool rateLimitNext = false;

  bool offline = false;
  int _ids = 0;

  final List<String> log = [];

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    final body = <int>[];
    if (requestStream != null) {
      await for (final chunk in requestStream) {
        body.addAll(chunk);
      }
    }
    if (offline) {
      throw DioException.connectionError(requestOptions: options, reason: 'hors ligne');
    }
    final path = options.uri.path.replaceFirst('/api/v1/', '');
    log.add('${options.method} $path');
    final cookies = _cookies(options.headers['cookie']?.toString() ?? options.headers['Cookie']?.toString() ?? '');

    switch (path) {
      case 'anti-robot/defi':
        return _json(200, _altchaChallenge);
      case 'auth/login':
        loginCalls++;
        final data = jsonDecode(utf8.decode(body)) as Map<String, dynamic>;
        lastAltcha = data['altcha'] as String?;
        if (data['password'] != 'secret') return _error(401, 'UNAUTHORIZED', 'Identifiants invalides.');
        return _json(200, {'data': {'user': _user}}, setCookies: true);
      case 'auth/refresh':
        refreshCalls++;
        if (!refreshAllowed || cookies['gcl_refresh_token'] != refreshToken) {
          return _error(401, 'UNAUTHORIZED', 'Session invalide.');
        }
        _generation++;
        _expired = false;
        return _json(200, {'data': {'user': _user}}, setCookies: true);
    }

    if (path == 'doleances' && options.method == 'POST') {
      // Route ouverte aux anonymes : sans session valide, le serveur exige
      // ALTCHA et répond 400 (et non 401).
      if (_expired || cookies['gcl_access_token'] != access) {
        return _error(400, 'VALIDATION_ERROR', 'Verification anti-robot requise.');
      }
      final data = jsonDecode(utf8.decode(body)) as Map<String, dynamic>;
      grievances.add(data);
      if ((data['description'] as String).length < 20) return _error(400, 'VALIDATION_ERROR', 'Donnees invalides.');
      return _json(201, {'data': {'trackingCode': 'DOL-${grievances.length.toString().padLeft(6, '0')}', 'status': 'RECEIVED'}});
    }

    // Routes authentifiées.
    if (_expired || cookies['gcl_access_token'] != access) {
      return _error(401, 'UNAUTHORIZED', 'Authentification requise.');
    }
    if (rateLimitNext) {
      rateLimitNext = false;
      return _error(429, 'RATE_LIMITED', 'Trop de requetes, veuillez reessayer plus tard.');
    }
    switch (path) {
      case 'auth/me':
        return _json(200, {'data': {..._user, 'roles': [{'role': 'FIELD_SURVEYOR', 'guichetId': null}]}});
      case 'auth/logout':
        return _json(200, {'message': 'Deconnecte.'});
      case 'collecte/campagnes':
        return _json(200, {'data': []});
      case 'collecte/photos':
        photoUploads++;
        final file = _multipartFile(body, options.contentType ?? options.headers['content-type'].toString());
        var hash = sha256.convert(file).toString();
        if (corruptNextPhoto) {
          corruptNextPhoto = false;
          hash = '0' * 64;
        }
        final id = _uuid();
        photos[id] = hash;
        return _json(201, {'data': {'id': id, 'originalSha256': hash}});
      case 'collecte/synchronisation':
        syncCalls++;
        final items = ((jsonDecode(utf8.decode(body)) as Map)['submissions'] as List).cast<Map<String, dynamic>>();
        batchSizes.add(items.length);
        if (items.length > 50) return _error(400, 'VALIDATION_ERROR', 'Donnees invalides.');
        if (items.any((i) => invalidHouseholds.contains(i['householdId']))) {
          return _error(400, 'VALIDATION_ERROR', 'Donnees invalides.');
        }
        final results = [for (final item in items) _syncOne(item)];
        if (dropNextSyncResponse) {
          dropNextSyncResponse = false;
          throw DioException.connectionError(requestOptions: options, reason: 'coupure après traitement');
        }
        return _json(200, {'data': results});
    }
    return _error(404, 'NOT_FOUND', 'Ressource introuvable.');
  }

  Map<String, dynamic> _syncOne(Map<String, dynamic> item) {
    final id = item['clientSubmissionId'] as String;
    final existing = submissions[id];
    if (existing != null) return {...existing, 'alreadyReceived': true};
    final reasons = <String>[];
    final photoIds = (item['photoIds'] as List).cast<String>();
    if (photoIds.any((p) => !photos.containsKey(p))) reasons.add('Photo inconnue ou prise par un autre enqueteur.');
    final hashes = [for (final p in photoIds) photos[p]]..sort();
    final sent = (item['photoHashes'] as List).cast<String>()..sort();
    if (hashes.join() != sent.join()) reasons.add('Empreintes des photos incoherentes avec les fichiers recus.');
    if (item['informedConsent'] != true) reasons.add('Consentement eclaire du menage non recueilli.');
    if (rejectHouseholds.contains(item['householdId'])) reasons.add('Position hors du perimetre de la concession ciblee.');
    final verdict = {
      'clientSubmissionId': id,
      'id': _uuid(),
      'status': reasons.isEmpty ? 'ACCEPTED' : 'REJECTED',
      'reasons': reasons,
      'alreadyReceived': false,
    };
    submissions[id] = verdict;
    return verdict;
  }

  static const _user = {'id': '6f1c2b3a-1111-4222-8333-944455556666', 'email': 'brigade@example.cd', 'fullName': 'Brigade Test'};

  static final _altchaChallenge = () {
    const salt = 'sel-de-test?expires=9999999999';
    const number = 1234;
    return {
      'algorithm': 'SHA-256',
      'challenge': sha256.convert(utf8.encode('$salt$number')).toString(),
      'maxnumber': 50000,
      'salt': salt,
      'signature': 'signature-de-test',
    };
  }();

  String _uuid() {
    _ids++;
    return '00000000-0000-4000-8000-${_ids.toString().padLeft(12, '0')}';
  }

  Map<String, String> _cookies(String header) => {
        for (final part in header.split(';'))
          if (part.contains('=')) part.split('=')[0].trim(): part.substring(part.indexOf('=') + 1).trim(),
      };

  ResponseBody _json(int status, Object body, {bool setCookies = false}) => ResponseBody.fromString(
        jsonEncode(body),
        status,
        headers: {
          'content-type': ['application/json'],
          if (setCookies)
            'set-cookie': [
              'gcl_access_token=$access; HttpOnly; Path=/; SameSite=Strict; Max-Age=900',
              'gcl_refresh_token=$refreshToken; HttpOnly; Path=/; SameSite=Strict; Max-Age=604800',
            ],
        },
      );

  ResponseBody _error(int status, String code, String message) =>
      _json(status, {'error': {'code': code, 'message': message}, 'correlationId': 'test-correlation'});

  /// Extrait les octets du champ `file` d'un corps multipart.
  List<int> _multipartFile(List<int> body, String contentType) {
    final boundary = RegExp(r'boundary=([^;]+)').firstMatch(contentType)!.group(1)!;
    final marker = utf8.encode('name="file"');
    final start = _indexOf(body, marker, 0);
    final dataStart = _indexOf(body, utf8.encode('\r\n\r\n'), start) + 4;
    final end = _indexOf(body, utf8.encode('\r\n--$boundary'), dataStart);
    return body.sublist(dataStart, end);
  }

  int _indexOf(List<int> data, List<int> pattern, int from) {
    outer:
    for (var i = from; i <= data.length - pattern.length; i++) {
      for (var j = 0; j < pattern.length; j++) {
        if (data[i + j] != pattern[j]) continue outer;
      }
      return i;
    }
    throw StateError('motif introuvable');
  }

  @override
  void close({bool force = false}) {}
}
