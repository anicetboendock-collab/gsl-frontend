/// Assistant de saisie : ménage → GPS → réponses → photos → récapitulatif.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../app_state.dart';
import '../core/canonical.dart';
import '../core/consent.dart';
import '../core/form_rules.dart';
import '../core/formatting.dart';
import '../core/geo.dart';
import '../data/models.dart';
import '../photo/overlay.dart';
import 'camera_screen.dart';
import 'theme.dart';

/// Position retenue (valeurs exactes telles qu'envoyées et hachées).
class CapturedFix {
  const CapturedFix(this.latitude, this.longitude, this.accuracyM, this.capturedAt);

  final String latitude;
  final String longitude;
  final String accuracyM;
  final DateTime capturedAt;
}

class FormWizardScreen extends StatefulWidget {
  const FormWizardScreen({super.key, required this.campaign});

  final Campaign campaign;

  @override
  State<FormWizardScreen> createState() => _FormWizardScreenState();
}

class _FormWizardScreenState extends State<FormWizardScreen> {
  static const _titles = ['Consentement', 'Ménage', 'Position GPS', 'Réponses', 'Photos', 'Récapitulatif'];

  final _household = TextEditingController();
  bool _consent = false;
  final String _clientSubmissionId = const Uuid().v4();
  String? _chefferie;
  CapturedFix? _fix;
  final Map<String, int> _answers = {};
  final List<ProcessedPhoto> _photos = [];
  int _step = 0;
  bool _saving = false;
  String? _stepError;

  Campaign get c => widget.campaign;

  @override
  void dispose() {
    _household.dispose();
    super.dispose();
  }

  bool get _dirty => _household.text.isNotEmpty || _fix != null || _answers.isNotEmpty || _photos.isNotEmpty;

  Future<String?> _validateStep() async {
    switch (_step) {
      case 0:
        return _consent ? null : "Cochez la case une fois le ménage informé, ou arrêtez si le ménage refuse.";
      case 1:
        final err = validateHouseholdId(_household.text);
        if (err != null) return err;
        if (_chefferie == null) return 'Choisissez la chefferie.';
        final store = context.read<AppState>().store!;
        if (await store.householdPending(c.id, _household.text)) {
          return 'Un formulaire pour ce ménage attend déjà son envoi sur cet appareil.';
        }
        return null;
      case 2:
        final fix = _fix;
        if (fix == null) return 'Retenez une position valide avant de continuer.';
        // Même règle que le serveur, appliquée aux formulaires en attente sur
        // l'appareil (le serveur contrôle aussi les formulaires déjà acceptés).
        final pending = (await context.read<AppState>().store!.forms())
            .where((f) => f.campaignId == c.id && f.chefferie == _chefferie)
            .map((f) => GeoPoint(double.parse(f.latitude), double.parse(f.longitude)));
        final here = GeoPoint(double.parse(fix.latitude), double.parse(fix.longitude));
        if (isPositionDuplicate(here, pending, c.duplicateRadiusM)) {
          return 'Un formulaire de cette chefferie a déjà été saisi à moins de '
              '${c.duplicateRadiusM.toStringAsFixed(0)} m : doublon probable, il serait rejeté.';
        }
        return null;
      case 3:
        final missing = missingOrInvalidAnswers(_answers, c.questions.map((q) => q.ref));
        return missing.isEmpty ? null : 'Répondez à toutes les questions (${missing.length} restante(s)).';
      case 4:
        return photoCountError(_photos.length, c.minPhotos);
    }
    return null;
  }

  Future<void> _next() async {
    final err = await _validateStep();
    setState(() => _stepError = err);
    if (err == null && _step < _titles.length - 1) setState(() => _step++);
  }

  void _back() {
    if (_step > 0) {
      setState(() {
        _step--;
        _stepError = null;
      });
    }
  }

  /// Refus du ménage : fin de l'assistant, aucune donnée conservée.
  void _refuse() {
    _household.clear();
    _answers.clear();
    _photos.clear();
    _fix = null;
    Navigator.of(context).pop();
  }

  Future<void> _save() async {
    if (!_consent) return setState(() => _stepError = 'Consentement du ménage requis.');
    final fix = _fix!;
    setState(() => _saving = true);
    try {
      final photos = [
        for (var i = 0; i < _photos.length; i++)
          LocalPhoto(id: const Uuid().v4(), position: i, bytes: _photos[i].bytes, sha256: _photos[i].sha256),
      ];
      final draft = SurveyForm(
        clientSubmissionId: _clientSubmissionId,
        campaignId: c.id,
        campaignTitle: c.title,
        householdId: _household.text.trim(),
        chefferie: _chefferie!,
        latitude: fix.latitude,
        longitude: fix.longitude,
        gpsAccuracyM: fix.accuracyM,
        deviceCapturedAt: formatUtcSeconds(fix.capturedAt),
        answers: Map.of(_answers),
        contentHash: '',
        createdAt: DateTime.now().toUtc(),
        informedConsent: _consent,
      );
      final hash = contentHash(draft.canonical([for (final p in photos) p.sha256]));
      final form = SurveyForm(
        clientSubmissionId: draft.clientSubmissionId,
        campaignId: draft.campaignId,
        campaignTitle: draft.campaignTitle,
        householdId: draft.householdId,
        chefferie: draft.chefferie,
        latitude: draft.latitude,
        longitude: draft.longitude,
        gpsAccuracyM: draft.gpsAccuracyM,
        deviceCapturedAt: draft.deviceCapturedAt,
        answers: draft.answers,
        contentHash: hash,
        createdAt: draft.createdAt,
        informedConsent: draft.informedConsent,
      );
      await context.read<AppState>().saveForm(form, photos);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Formulaire enregistré (chiffré) ; envoi dès que le réseau le permet.')),
      );
      Navigator.pop(context);
    } catch (e) {
      setState(() => _stepError = 'Enregistrement impossible : ${errorText(e)}');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _takePhoto() async {
    final fix = _fix;
    if (fix == null) return;
    final result = await Navigator.push<ProcessedPhoto>(
      context,
      MaterialPageRoute(
        builder: (_) => CameraScreen(
          overlay: () => OverlayInfo(
            campaignTitle: c.title,
            concession: c.entityName,
            latitude: fix.latitude,
            longitude: fix.longitude,
            accuracyM: fix.accuracyM,
            takenAt: DateTime.now(),
          ),
        ),
      ),
    );
    if (result != null) setState(() => _photos.add(result));
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_dirty,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        final leave = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Abandonner la saisie ?'),
            content: const Text('Les informations et photos de ce formulaire seront perdues.'),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Continuer')),
              TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Abandonner')),
            ],
          ),
        );
        if (leave == true && context.mounted) Navigator.of(context).pop();
      },
      child: Scaffold(
        appBar: AppBar(title: Text('Étape ${_step + 1}/${_titles.length} · ${_titles[_step]}')),
        body: Column(children: [
          LinearProgressIndicator(value: (_step + 1) / _titles.length),
          Expanded(child: _body()),
          if (_stepError != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
              child: Text(_stepError!, style: const TextStyle(color: errorColor)),
            ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
              child: Row(children: [
                if (_step > 0)
                  Expanded(child: OutlinedButton(onPressed: _saving ? null : _back, child: const Text('Précédent'))),
                if (_step > 0) const SizedBox(width: 12),
                Expanded(
                  child: _step == _titles.length - 1
                      ? FilledButton.icon(
                          onPressed: _saving ? null : _save,
                          icon: const Icon(Icons.lock_outline),
                          label: const Text('Enregistrer'),
                        )
                      : FilledButton(onPressed: _next, child: const Text('Suivant')),
                ),
              ]),
            ),
          ),
        ]),
      ),
    );
  }

  Widget _body() {
    switch (_step) {
      case 0:
        final text = Theme.of(context).textTheme;
        return ListView(padding: const EdgeInsets.all(16), children: [
          Text(consentTitle, style: text.titleMedium),
          const SizedBox(height: 4),
          const Text('À lire au ménage avant toute question :'),
          const SizedBox(height: 12),
          for (final para in consentScript(concession: c.entityName))
            Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(para, style: text.bodyLarge)),
          const Divider(height: 24),
          CheckboxListTile(
            value: _consent,
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            title: const Text(consentCheckboxLabel),
            onChanged: (v) => setState(() {
              _consent = v ?? false;
              _stepError = null;
            }),
          ),
          const SizedBox(height: 8),
          OutlinedButton.icon(
            icon: const Icon(Icons.do_not_disturb_alt),
            label: const Text('Le ménage refuse : arrêter sans rien enregistrer'),
            onPressed: _refuse,
          ),
        ]);
      case 1:
        return ListView(padding: const EdgeInsets.all(16), children: [
          TextField(
            controller: _household,
            maxLength: 80,
            autocorrect: false,
            textCapitalization: TextCapitalization.characters,
            decoration: const InputDecoration(
              labelText: 'Identifiant du ménage',
              helperText: 'Identifiant attribué par la brigade (pas de nom de personne).',
            ),
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 16),
          DropdownButtonFormField<String>(
            initialValue: _chefferie,
            decoration: const InputDecoration(labelText: 'Chefferie'),
            items: [for (final ch in c.chefferies) DropdownMenuItem(value: ch, child: Text(ch))],
            onChanged: (v) => setState(() => _chefferie = v),
          ),
        ]);
      case 2:
        return GpsStep(
          campaign: c,
          captured: _fix,
          onCapture: (fix) => setState(() {
            _fix = fix;
            _stepError = null;
            // Les photos portent la position incrustée : nouvelle position,
            // nouvelles photos.
            _photos.clear();
          }),
        );
      case 3:
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: c.questions.length,
          separatorBuilder: (_, _) => const Divider(height: 28),
          itemBuilder: (_, i) {
            final q = c.questions[i];
            return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${q.ref} · ${q.label}', style: Theme.of(context).textTheme.titleSmall),
              if (q.scale.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(q.scale, style: Theme.of(context).textTheme.bodySmall),
                ),
              const SizedBox(height: 8),
              Wrap(spacing: 6, runSpacing: 6, children: [
                for (var v = likertMin; v <= likertMax; v++)
                  ChoiceChip(
                    label: Text('$v · ${likertLabels[v]}'),
                    selected: _answers[q.ref] == v,
                    onSelected: (_) => setState(() => _answers[q.ref] = v),
                  ),
              ]),
            ]);
          },
        );
      case 4:
        return ListView(padding: const EdgeInsets.all(16), children: [
          Text('${_photos.length} photo(s) · minimum ${c.minPhotos}. Prise de vue uniquement dans l\'application ; '
              'la position, la date et la campagne sont incrustées dans l\'image.'),
          const SizedBox(height: 12),
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            children: [
              for (var i = 0; i < _photos.length; i++)
                Stack(fit: StackFit.expand, children: [
                  Image.memory(_photos[i].bytes, fit: BoxFit.cover),
                  Positioned(
                    right: 0,
                    top: 0,
                    child: IconButton.filledTonal(
                      icon: const Icon(Icons.delete_outline),
                      onPressed: () => setState(() => _photos.removeAt(i)),
                    ),
                  ),
                ]),
            ],
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: _photos.length >= maxPhotos ? null : _takePhoto,
            icon: const Icon(Icons.photo_camera),
            label: const Text('Prendre une photo'),
          ),
        ]);
      default:
        final fix = _fix!;
        return ListView(padding: const EdgeInsets.all(16), children: [
          _row('Consentement', _consent ? 'Ménage informé, accepte de répondre' : 'NON'),
          _row('Campagne', c.title),
          _row('Ménage', _household.text.trim()),
          _row('Chefferie', _chefferie ?? ''),
          _row('Position', '${fix.latitude}, ${fix.longitude}'),
          _row('Précision', '${fix.accuracyM} m'),
          _row('Heure de saisie (appareil)', formatUtcSeconds(fix.capturedAt)),
          _row('Réponses', '${_answers.length} / ${c.questions.length}'),
          _row('Photos', '${_photos.length}'),
          const SizedBox(height: 12),
          const Text(
            "À l'enregistrement, le formulaire est scellé par une empreinte SHA-256 : "
            'toute modification ultérieure le ferait rejeter par le serveur.',
          ),
        ]);
    }
  }

  Widget _row(String k, String v) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(width: 150, child: Text(k, style: const TextStyle(fontWeight: FontWeight.w600))),
          Expanded(child: Text(v)),
        ]),
      );
}

/// Étape GPS : précision affichée en direct ; la position n'est retenue que
/// si elle respecte la précision maximale et le périmètre de la campagne.
class GpsStep extends StatefulWidget {
  const GpsStep({super.key, required this.campaign, required this.captured, required this.onCapture});

  final Campaign campaign;
  final CapturedFix? captured;
  final ValueChanged<CapturedFix> onCapture;

  @override
  State<GpsStep> createState() => _GpsStepState();
}

class _GpsStepState extends State<GpsStep> {
  StreamSubscription<Position>? _sub;
  Position? _position;
  String? _error;

  @override
  void initState() {
    super.initState();
    _start();
  }

  Future<void> _start() async {
    if (!await Geolocator.isLocationServiceEnabled()) {
      return setState(() => _error = 'Activez la localisation (GPS) de l\'appareil.');
    }
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
    if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
      return setState(() => _error = 'Autorisation de localisation refusée.');
    }
    _sub = Geolocator.getPositionStream(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.best, distanceFilter: 0),
    ).listen(
      (p) => setState(() {
        _position = p;
        _error = null;
      }),
      onError: (Object e) => setState(() => _error = 'Erreur GPS : ${errorText(e)}'),
    );
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final p = _position;
    final c = widget.campaign;
    final check = p == null
        ? null
        : checkPosition(
            latitude: p.latitude,
            longitude: p.longitude,
            accuracyM: p.accuracy,
            maxGpsAccuracyM: c.maxGpsAccuracyM,
            polygon: c.polygon,
            mocked: p.isMocked,
          );
    final text = Theme.of(context).textTheme;
    return ListView(padding: const EdgeInsets.all(16), children: [
      if (_error != null) InfoBanner(text: _error!, color: errorColor),
      if (p == null && _error == null)
        const Padding(
          padding: EdgeInsets.all(24),
          child: Column(children: [CircularProgressIndicator(), SizedBox(height: 12), Text('Recherche des satellites…')]),
        ),
      if (p != null && check != null) ...[
        Text('Précision actuelle', style: text.titleSmall),
        Text(
          '± ${formatAccuracy(p.accuracy)} m',
          style: text.displaySmall?.copyWith(color: check.accuracyOk ? okColor : errorColor),
        ),
        Text('Maximum autorisé : ${c.maxGpsAccuracyM} m'),
        const SizedBox(height: 12),
        Text('${formatCoordinate(p.latitude)}, ${formatCoordinate(p.longitude)}'),
        const SizedBox(height: 8),
        Row(children: [
          Icon(check.insidePerimeter ? Icons.check_circle : Icons.block,
              color: check.insidePerimeter ? okColor : errorColor),
          const SizedBox(width: 8),
          Expanded(child: Text(check.insidePerimeter ? 'Dans le périmètre de la concession' : 'Hors du périmètre de la concession')),
        ]),
        for (final r in check.reasons.where((r) => r.startsWith('Position simulée')))
          Padding(padding: const EdgeInsets.only(top: 8), child: Text(r, style: const TextStyle(color: errorColor))),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: check.accepted
              ? () => widget.onCapture(CapturedFix(
                    formatCoordinate(p.latitude),
                    formatCoordinate(p.longitude),
                    formatAccuracy(p.accuracy),
                    DateTime.now().toUtc(),
                  ))
              : null,
          icon: const Icon(Icons.my_location),
          label: const Text('Retenir cette position'),
        ),
        if (!check.accepted)
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Text('Patientez à découvert pour améliorer la précision, ou rapprochez-vous du périmètre.'),
          ),
      ],
      if (widget.captured != null) ...[
        const Divider(height: 32),
        Text('Position retenue', style: text.titleSmall),
        Text('${widget.captured!.latitude}, ${widget.captured!.longitude} (± ${widget.captured!.accuracyM} m) '
            'à ${formatUtcSeconds(widget.captured!.capturedAt)}'),
      ],
    ]);
  }
}
