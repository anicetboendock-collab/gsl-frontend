import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../sync/sync_service.dart';
import 'theme.dart';

class OutboxScreen extends StatelessWidget {
  const OutboxScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final store = state.store;
    final sync = state.sync;
    if (store == null || sync == null) return const Scaffold(body: SizedBox());
    return ListenableBuilder(
      listenable: sync,
      builder: (context, _) => Scaffold(
        appBar: AppBar(title: const Text("File d'envoi")),
        body: FutureBuilder<(List<SurveyForm>, List<HistoryEntry>, List<Grievance>)>(
          future: (() async => (await store.forms(), await store.history(), await store.grievances()))(),
          builder: (context, snap) {
            final forms = snap.data?.$1 ?? const <SurveyForm>[];
            final history = snap.data?.$2 ?? const <HistoryEntry>[];
            final grievances = snap.data?.$3 ?? const <Grievance>[];
            final report = sync.lastReport;
            final text = Theme.of(context).textTheme;
            return ListView(padding: const EdgeInsets.only(bottom: 32), children: [
              Padding(
                padding: const EdgeInsets.all(16),
                child: FilledButton.icon(
                  onPressed: sync.running ? null : () => sync.syncNow(),
                  icon: sync.running
                      ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Icon(Icons.sync),
                  label: Text(sync.running ? 'Synchronisation…' : 'Synchroniser'),
                ),
              ),
              if (report != null)
                InfoBanner(
                  text: report.summary,
                  color: report.outcome == SyncOutcome.completed ? okColor : warnColor,
                  icon: report.outcome == SyncOutcome.completed ? Icons.check_circle_outline : Icons.cloud_off,
                ),
              if (state.sessionExpired)
                const InfoBanner(text: 'Session expirée : reconnectez-vous depuis la liste des campagnes.', color: errorColor),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
                child: Text('Sur cet appareil (${forms.length})', style: text.titleMedium),
              ),
              if (forms.isEmpty)
                const Padding(padding: EdgeInsets.symmetric(horizontal: 16), child: Text('Aucun formulaire en attente.')),
              for (final f in forms) _FormTile(form: f),
              if (grievances.isNotEmpty) ...[
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 24, 16, 4),
                  child: Text('Doléances (${grievances.length})', style: text.titleMedium),
                ),
                for (final g in grievances) _GrievanceTile(grievance: g),
              ],
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 24, 16, 4),
                child: Text('Verdicts du serveur', style: text.titleMedium),
              ),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 16),
                child: Text(
                  'Après accusé de réception, le formulaire et ses photos sont effacés de l\'appareil ; '
                  'seul le verdict est conservé.',
                ),
              ),
              if (history.isEmpty)
                const Padding(padding: EdgeInsets.all(16), child: Text('Aucun verdict pour le moment.')),
              for (final h in history)
                ListTile(
                  leading: Icon(h.accepted ? Icons.check_circle : Icons.cancel, color: h.accepted ? okColor : errorColor),
                  title: Text('${h.accepted ? 'Accepté' : 'Rejeté'} · ${h.campaignTitle}'),
                  subtitle: Text([
                    'Réf. ${h.clientSubmissionId.substring(0, 8)} · ${h.syncedAt.toLocal().toString().substring(0, 16)}',
                    ...h.reasons.map((r) => '• $r'),
                  ].join('\n')),
                ),
            ]);
          },
        ),
      ),
    );
  }
}

class _FormTile extends StatelessWidget {
  const _FormTile({required this.form});

  final SurveyForm form;

  @override
  Widget build(BuildContext context) {
    final state = context.read<AppState>();
    final blocked = form.status == FormStatus.blocked;
    return ListTile(
      leading: Icon(blocked ? Icons.error_outline : Icons.schedule, color: blocked ? errorColor : warnColor),
      title: Text('Ménage ${form.householdId} · ${form.chefferie}'),
      subtitle: Text([
        form.campaignTitle,
        'Saisi le ${form.deviceCapturedAt.replaceFirst('T', ' ').replaceFirst('Z', ' UTC')}',
        if (form.attempts > 0) '${form.attempts} tentative(s)',
        if (form.lastError != null) form.lastError!,
      ].join('\n')),
      isThreeLine: true,
      trailing: blocked
          ? PopupMenuButton<String>(
              onSelected: (v) async {
                if (v == 'retry') {
                  await state.store!.requeue(form.clientSubmissionId);
                  await state.sync!.syncNow();
                } else if (v == 'delete') {
                  final ok = await showDialog<bool>(
                    context: context,
                    builder: (ctx) => AlertDialog(
                      title: const Text('Supprimer ce formulaire ?'),
                      content: const Text('Il sera définitivement effacé de l\'appareil sans être envoyé.'),
                      actions: [
                        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Annuler')),
                        TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Supprimer')),
                      ],
                    ),
                  );
                  if (ok == true) await state.store!.deleteForm(form.clientSubmissionId);
                }
                state.refreshUi();
              },
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'retry', child: Text('Réessayer')),
                PopupMenuItem(value: 'delete', child: Text('Supprimer')),
              ],
            )
          : null,
    );
  }
}

class _GrievanceTile extends StatelessWidget {
  const _GrievanceTile({required this.grievance});

  final Grievance grievance;

  @override
  Widget build(BuildContext context) {
    final g = grievance;
    final state = context.read<AppState>();
    final blocked = g.status == FormStatus.blocked && !g.sent;
    return ListTile(
      leading: Icon(
        g.sent ? Icons.mark_email_read_outlined : (blocked ? Icons.error_outline : Icons.schedule),
        color: g.sent ? okColor : (blocked ? errorColor : warnColor),
      ),
      title: Text(g.sent ? 'Code de suivi : ${g.trackingCode}' : 'En attente · ${g.chefferie}'),
      subtitle: Text([
        '${grievanceCategories[g.category] ?? g.category} · ${g.campaignTitle}',
        if (g.sent) 'Transmise${g.serverStatus == null ? '' : ' (${g.serverStatus})'} : communiquez ce code au plaignant.',
        if (g.lastError != null && !g.sent) g.lastError!,
      ].join('\n')),
      isThreeLine: true,
      trailing: blocked
          ? PopupMenuButton<String>(
              onSelected: (v) async {
                if (v == 'retry') {
                  await state.store!.requeueGrievance(g.id);
                  await state.sync!.syncNow();
                } else {
                  await state.store!.deleteGrievance(g.id);
                }
                state.refreshUi();
              },
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'retry', child: Text('Réessayer')),
                PopupMenuItem(value: 'delete', child: Text('Supprimer')),
              ],
            )
          : null,
    );
  }
}
