/// Doléance d'un villageois recueillie hors ligne par la brigade.
library;

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../app_state.dart';
import '../data/models.dart';
import 'theme.dart';

class GrievanceScreen extends StatefulWidget {
  const GrievanceScreen({super.key, required this.campaign});

  final Campaign campaign;

  @override
  State<GrievanceScreen> createState() => _GrievanceScreenState();
}

class _GrievanceScreenState extends State<GrievanceScreen> {
  final _description = TextEditingController();
  final _contact = TextEditingController();
  String? _chefferie;
  String? _category;
  String? _error;
  bool _saving = false;

  @override
  void dispose() {
    _description.dispose();
    _contact.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final err = _chefferie == null
        ? 'Choisissez la chefferie.'
        : _category == null
            ? 'Choisissez la catégorie.'
            : validateGrievanceDescription(_description.text);
    if (err != null) return setState(() => _error = err);
    setState(() => _saving = true);
    try {
      final c = widget.campaign;
      await context.read<AppState>().saveGrievance(Grievance(
            id: const Uuid().v4(),
            campaignId: c.id,
            campaignTitle: c.title,
            entityId: c.entityId,
            chefferie: _chefferie!,
            category: _category!,
            description: _description.text.trim(),
            contact: _contact.text.trim().isEmpty ? null : _contact.text.trim(),
            createdAt: DateTime.now().toUtc(),
          ));
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
        content: Text("Doléance enregistrée (chiffrée). Le code de suivi s'affichera dans la file d'envoi après transmission."),
      ));
      Navigator.pop(context);
    } catch (e) {
      setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.campaign;
    return Scaffold(
      appBar: AppBar(title: const Text('Doléance')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Text('Concession : ${c.entityName}', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 16),
        DropdownButtonFormField<String>(
          initialValue: _chefferie,
          decoration: const InputDecoration(labelText: 'Chefferie'),
          items: [for (final ch in c.chefferies) DropdownMenuItem(value: ch, child: Text(ch))],
          onChanged: (v) => setState(() => _chefferie = v),
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          initialValue: _category,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Catégorie'),
          items: [
            for (final e in grievanceCategories.entries) DropdownMenuItem(value: e.key, child: Text(e.value)),
          ],
          onChanged: (v) => setState(() => _category = v),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _description,
          minLines: 5,
          maxLines: 12,
          maxLength: 3000,
          decoration: const InputDecoration(labelText: 'Description (20 caractères minimum)', alignLabelWithHint: true),
        ),
        TextField(
          controller: _contact,
          maxLength: 120,
          decoration: const InputDecoration(
            labelText: 'Contact (facultatif)',
            helperText: "Uniquement avec l'accord de la personne. Effacé de l'appareil après transmission.",
          ),
        ),
        const SizedBox(height: 12),
        if (_error != null) Text(_error!, style: const TextStyle(color: errorColor)),
        const SizedBox(height: 12),
        FilledButton.icon(
          onPressed: _saving ? null : _save,
          icon: const Icon(Icons.lock_outline),
          label: const Text('Enregistrer'),
        ),
      ]),
    );
  }
}
