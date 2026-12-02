import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:cookie_jar/cookie_jar.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import 'api/api_client.dart';
import 'app_state.dart';
import 'config.dart';
import 'core/altcha.dart';
import 'data/secure_cookie_storage.dart';
import 'data/secure_kv.dart';
import 'data/sqlcipher_opener.dart';
import 'ui/campaigns_screen.dart';
import 'ui/login_screen.dart';
import 'ui/theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);

  final kv = FlutterSecureKeyValue();
  final api = ApiClient(
    baseUrl: apiBaseUrl,
    cookieJar: PersistCookieJar(storage: SecureCookieStorage(kv)),
    // La preuve de travail anti-robot est calculée hors du fil d'interface.
    altchaSolver: (challenge) => compute(solveAltcha, challenge),
  );
  final online = Connectivity()
      .onConnectivityChanged
      .map((results) => results.any((r) => r != ConnectivityResult.none))
      .distinct()
      .asBroadcastStream();

  final state = AppState(kv: kv, api: api, stores: productionStoreManager(kv), onlineChanges: online);
  runApp(ChangeNotifierProvider.value(value: state, child: const BrigadesApp()));
  await state.init();
}

class BrigadesApp extends StatelessWidget {
  const BrigadesApp({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    return MaterialApp(
      title: 'GCL Brigades',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      locale: const Locale('fr'),
      home: !state.ready
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : state.session == null
              ? const LoginScreen()
              : const CampaignsScreen(),
    );
  }
}
