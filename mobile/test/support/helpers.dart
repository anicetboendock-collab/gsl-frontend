import 'dart:convert';
import 'dart:typed_data';

import 'package:gcl_brigades/core/canonical.dart';
import 'package:gcl_brigades/data/local_store.dart';
import 'package:gcl_brigades/data/models.dart';
import 'package:gcl_brigades/data/store_manager.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

bool _ffiReady = false;

/// Base SQLite en mémoire (même schéma que la base SQLCipher de l'appareil).
Future<Database> openMemoryDatabase() async {
  if (!_ffiReady) {
    sqfliteFfiInit();
    _ffiReady = true;
  }
  return databaseFactoryFfi.openDatabase(
    inMemoryDatabasePath,
    options: OpenDatabaseOptions(
      version: schemaVersion,
      singleInstance: false,
      onConfigure: configureDatabase,
      onCreate: createSchema,
      onUpgrade: upgradeSchema,
    ),
  );
}

Future<LocalStore> memoryStore() async => LocalStore(await openMemoryDatabase());

const campaignId = '9b2c6f1e-8d4a-4c1b-9f3e-2a7d5c8e1b40';
int _seq = 0;

/// Formulaire complet scellé, avec [photoCount] photos (octets factices).
(SurveyForm, List<LocalPhoto>) sampleForm({String? household, int photoCount = 2, bool consent = true}) {
  _seq++;
  final id = '3f2504e0-4f89-41d3-9a0c-${_seq.toString().padLeft(12, '0')}';
  final photos = [
    for (var i = 0; i < photoCount; i++)
      () {
        final bytes = Uint8List.fromList(utf8.encode('photo $_seq/$i'));
        return LocalPhoto(id: '$id-p$i', position: i, bytes: bytes, sha256: sha256Hex(bytes));
      }(),
  ];
  final base = SurveyForm(
    clientSubmissionId: id,
    campaignId: campaignId,
    campaignTitle: 'Barometre IAC Kolwezi 2026',
    householdId: household ?? 'MEN-$_seq',
    chefferie: 'Kawama',
    latitude: '-10.700000',
    longitude: '25.450000',
    gpsAccuracyM: '6.00',
    deviceCapturedAt: '2026-09-30T08:00:00Z',
    answers: const {'AC1.1': 3, 'AC2.1': 4},
    contentHash: '',
    informedConsent: consent,
    createdAt: DateTime.utc(2026, 9, 30, 8, 0, _seq % 60),
  );
  final form = SurveyForm(
    clientSubmissionId: base.clientSubmissionId,
    campaignId: base.campaignId,
    campaignTitle: base.campaignTitle,
    householdId: base.householdId,
    chefferie: base.chefferie,
    latitude: base.latitude,
    longitude: base.longitude,
    gpsAccuracyM: base.gpsAccuracyM,
    deviceCapturedAt: base.deviceCapturedAt,
    answers: base.answers,
    contentHash: contentHash(base.canonical([for (final p in photos) p.sha256])),
    createdAt: base.createdAt,
    informedConsent: base.informedConsent,
  );
  return (form, photos);
}
