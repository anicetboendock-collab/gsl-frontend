import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../app_state.dart';
import '../data/models.dart';
import 'form_wizard_screen.dart';
import 'grievance_screen.dart';
import 'theme.dart';

class CampaignDetailScreen extends StatelessWidget {
  const CampaignDetailScreen({super.key, required this.campaignId});

  final String campaignId;

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final store = state.store;
    if (store == null) return const Scaffold(body: SizedBox());
    return FutureBuilder<(Campaign?, int)>(
      future: (() async => (await store.campaign(campaignId), await store.countForms(campaignId: campaignId)))(),
      builder: (context, snap) {
        final campaign = snap.data?.$1;
        final pending = snap.data?.$2 ?? 0;
        if (campaign == null) {
          return Scaffold(
            appBar: AppBar(),
            body: Center(child: snap.connectionState == ConnectionState.done ? const Text('Campagne absente du cache.') : const CircularProgressIndicator()),
          );
        }
        final p = campaign.progress;
        final text = Theme.of(context).textTheme;
        return Scaffold(
          appBar: AppBar(title: Text(campaign.title)),
          floatingActionButton: campaign.isReadyOffline
              ? FloatingActionButton.extended(
                  icon: const Icon(Icons.add),
                  label: const Text('Nouveau formulaire'),
                  onPressed: () => Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => FormWizardScreen(campaign: campaign)),
                  ),
                )
              : null,
          body: ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
            children: [
              Text(campaign.entityName, style: text.titleMedium),
              Text([campaign.period, if (campaign.territory.isNotEmpty) campaign.territory].join(' · ')),
              const SizedBox(height: 20),
              Text('Avancement (dernier téléchargement)', style: text.titleSmall),
              const SizedBox(height: 8),
              _Gauge(label: 'Ménages distincts acceptés', value: p.households, target: campaign.minHouseholds),
              _Gauge(label: 'Chefferies couvertes', value: p.chefferies, target: campaign.minChefferies),
              const SizedBox(height: 8),
              Row(children: [
                Icon(p.quorumReached ? Icons.check_circle : Icons.hourglass_bottom,
                    color: p.quorumReached ? okColor : warnColor),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(p.quorumReached
                      ? 'Quorum atteint : campagne recevable.'
                      : 'Quorum non atteint${p.missing.isEmpty ? '' : ' : ${p.missing.join(', ')}'}.'),
                ),
              ]),
              if (p.rejected > 0) Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text('${p.rejected} formulaire(s) rejeté(s) par le serveur.'),
              ),
              const SizedBox(height: 6),
              Text('$pending formulaire(s) sur cet appareil, en attente d\'envoi.'),
              const Divider(height: 32),
              Text('Règles de recevabilité', style: text.titleSmall),
              const SizedBox(height: 8),
              _Rule(Icons.gps_fixed, 'Précision GPS ≤ ${campaign.maxGpsAccuracyM} m, position dans le périmètre de la concession'),
              _Rule(Icons.photo_camera, 'Au moins ${campaign.minPhotos} photos prises dans l\'application'),
              _Rule(Icons.home_outlined, 'Un seul formulaire par ménage'),
              _Rule(Icons.schedule, 'Synchroniser dans les ${(campaign.maxClockSkewMinutes / 60).round()} h suivant la saisie'),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                icon: const Icon(Icons.campaign_outlined),
                label: const Text('Recueillir une doléance'),
                onPressed: campaign.entityId.isEmpty
                    ? null
                    : () => Navigator.push(context, MaterialPageRoute(builder: (_) => GrievanceScreen(campaign: campaign))),
              ),
              const Divider(height: 32),
              Text('Chefferies', style: text.titleSmall),
              const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 4, children: [for (final c in campaign.chefferies) Chip(label: Text(c))]),
              if (!campaign.isReadyOffline)
                const InfoBanner(text: 'Détail non téléchargé : actualisez la liste des campagnes avec le réseau.'),
            ],
          ),
        );
      },
    );
  }
}

class _Gauge extends StatelessWidget {
  const _Gauge({required this.label, required this.value, required this.target});

  final String label;
  final int value;
  final int target;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('$label : $value / $target'),
          const SizedBox(height: 4),
          LinearProgressIndicator(value: target == 0 ? 1 : (value / target).clamp(0, 1).toDouble(), minHeight: 8),
        ]),
      );
}

class _Rule extends StatelessWidget {
  const _Rule(this.icon, this.text);

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, size: 20),
          const SizedBox(width: 8),
          Expanded(child: Text(text)),
        ]),
      );
}
