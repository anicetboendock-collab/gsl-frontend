import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../app_state.dart';
import '../config.dart';
import 'theme.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, this.reauth = false});

  /// Reconnexion après expiration de session (les données locales restent).
  final bool reauth;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _mfa = TextEditingController();
  bool _needMfa = false;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final s = context.read<AppState>().session;
    if (s != null) _email.text = s.email;
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _mfa.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final problem = baseUrlProblem();
    if (problem != null) return setState(() => _error = problem);
    if (!_email.text.contains('@') || _password.text.isEmpty) {
      return setState(() => _error = 'Saisissez votre adresse e-mail et votre mot de passe.');
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AppState>().login(_email.text, _password.text, mfaCode: _needMfa ? _mfa.text.trim() : null);
      _password.clear();
      if (mounted && widget.reauth) Navigator.of(context).pop();
    } on ApiException catch (e) {
      setState(() {
        if (e.code == 'MFA_REQUIRED') {
          _needMfa = true;
          _error = 'Saisissez le code à 6 chiffres de votre application d\'authentification.';
        } else if (e.code == 'ACCOUNT_LOCKED') {
          _error = 'Compte verrouillé temporairement après plusieurs échecs.';
        } else if (e.status == 401) {
          _error = 'Identifiants incorrects.';
        } else {
          _error = e.message;
        }
      });
    } on NotSurveyorException {
      setState(() => _error = "Ce compte n'a pas le rôle d'enquêteur de brigade.");
    } on NetworkException {
      setState(() => _error = 'Serveur injoignable. La première connexion exige le réseau.');
    } catch (e) {
      setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: widget.reauth ? AppBar(title: const Text('Reconnexion')) : null,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: AutofillGroup(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Icon(Icons.fact_check_outlined, size: 56, color: gclGreen),
                    const SizedBox(height: 12),
                    Text('GCL Brigades',
                        textAlign: TextAlign.center, style: Theme.of(context).textTheme.headlineSmall),
                    const SizedBox(height: 4),
                    const Text('Collecte citoyenne du baromètre IAC', textAlign: TextAlign.center),
                    const SizedBox(height: 24),
                    TextField(
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      autofillHints: const [AutofillHints.email],
                      autocorrect: false,
                      decoration: const InputDecoration(labelText: 'Adresse e-mail'),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _password,
                      obscureText: true,
                      autofillHints: const [AutofillHints.password],
                      decoration: const InputDecoration(labelText: 'Mot de passe'),
                      onSubmitted: (_) => _submit(),
                    ),
                    if (_needMfa) ...[
                      const SizedBox(height: 12),
                      TextField(
                        controller: _mfa,
                        keyboardType: TextInputType.number,
                        maxLength: 6,
                        decoration: const InputDecoration(labelText: 'Code de vérification (6 chiffres)'),
                      ),
                    ],
                    const SizedBox(height: 16),
                    if (_error != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Text(_error!, style: const TextStyle(color: errorColor)),
                      ),
                    FilledButton(
                      onPressed: _busy ? null : _submit,
                      child: _busy
                          ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2))
                          : const Text('Se connecter'),
                    ),
                    const SizedBox(height: 24),
                    Text('Serveur : $apiBaseUrl',
                        textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
