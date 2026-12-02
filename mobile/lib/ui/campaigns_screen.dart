import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../app_state.dart';
import '../data/models.dart';
import 'campaign_detail_screen.dart';
import 'login_screen.dart';
import 'outbox_screen.dart';
import 'theme.dart';

class CampaignsScreen extends StatefulWidget {
  const CampaignsScreen({super.key});

  @override
  State<CampaignsScreen> createState() => _CampaignsScreenState();
}

class _CampaignsScreenState extends State<CampaignsScreen> {
  String? _refreshError;

  Future<void> _refresh() async {
    try {
      await context.read<AppState>().refreshCampaigns();
      setState(() => _refreshError = null);
    } on NetworkException {
      setState(() => _refreshError = 'Hors ligne : campagnes affichées depuis le cache local.');
    } on SessionExpiredException {
      setState(() => _refreshError = null);
    } on ApiException catch (e) {
      setState(() => _refreshError = e.message);
    }
  }

  Future<void> _logout() async {
    final state = context.read<AppState>();
    final pending = await state.pendingCount();
    if (!mounted) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Se déconnecter ?'),
        content: Text(pending == 0
            ? 'Les données locales (campagnes en cache, historique) seront effacées de cet appareil.'
            : '$pending formulaire(s) non synchronisé(s) resteront chiffrés sur cet appareil et '
                'seront envoyés à votre prochaine connexion. Synchronisez avant si possible.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Annuler')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Se déconnecter')),
        ],
      ),
    );
    if (ok == true) await state.logout();
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final store = state.store;
    final skew = state.api.serverClockOffset;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Mes campagnes'),
        actions: [
          IconButton(
            tooltip: "File d'envoi",
            icon: FutureBuilder<int>(
              future: state.pendingCount(),
              builder: (_, snap) => Badge(
                isLabelVisible: (snap.data ?? 0) > 0,
                label: Text('${snap.data ?? 0}'),
                child: const Icon(Icons.outbox_outlined),
              ),
            ),
            onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const OutboxScreen())),
          ),
          PopupMenuButton<String>(
            onSelected: (v) => v == 'logout' ? _logout() : null,
            itemBuilder: (_) => [const PopupMenuItem(value: 'logout', child: Text('Se déconnecter'))],
          ),
        ],
      ),
      body: Column(children: [
        if (state.session != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: Align(alignment: Alignment.centerLeft, child: Text('Enquêteur : ${state.session!.fullName}')),
          ),
        if (state.sessionExpired)
          InfoBanner(
            text: 'Session expirée. La saisie hors ligne reste possible ; reconnectez-vous pour synchroniser.',
            action: TextButton(
              onPressed: () =>
                  Navigator.push(context, MaterialPageRoute(builder: (_) => const LoginScreen(reauth: true))),
              child: const Text('Se reconnecter'),
            ),
          ),
        if (skew != null && skew.abs() > const Duration(minutes: 5))
          InfoBanner(
            text: "L'horloge de l'appareil diffère de celle du serveur de ${skew.inMinutes.abs()} min. "
                "Réglez la date et l'heure automatiques : un formulaire horodaté dans le futur est rejeté.",
            color: errorColor,
            icon: Icons.schedule,
          ),
        if (state.storeError != null)
          InfoBanner(
            text: state.storeError!,
            color: errorColor,
            action: TextButton(onPressed: state.resetLocalStore, child: const Text('Réinitialiser')),
          ),
        if (_refreshError != null) InfoBanner(text: _refreshError!, icon: Icons.cloud_off),
        Expanded(
          child: RefreshIndicator(
            onRefresh: _refresh,
            child: store == null
                ? ListView()
                : FutureBuilder<List<Campaign>>(
                    future: store.campaigns(),
                    builder: (_, snap) {
                      final list = snap.data ?? const <Campaign>[];
                      if (snap.connectionState == ConnectionState.done && list.isEmpty) {
                        return ListView(children: const [
                          Padding(
                            padding: EdgeInsets.all(32),
                            child: Text(
                              'Aucune campagne en cache.\nTirez vers le bas pour télécharger les campagnes '
                              'ouvertes qui vous sont affectées (réseau requis).',
                              textAlign: TextAlign.center,
                            ),
                          ),
                        ]);
                      }
                      return ListView.separated(
                        itemCount: list.length,
                        separatorBuilder: (_, _) => const Divider(height: 1),
                        itemBuilder: (_, i) => _CampaignTile(campaign: list[i]),
                      );
                    },
                  ),
          ),
        ),
      ]),
    );
  }
}

class _CampaignTile extends StatelessWidget {
  const _CampaignTile({required this.campaign});

  final Campaign campaign;

  @override
  Widget build(BuildContext context) {
    final p = campaign.progress;
    return ListTile(
      title: Text(campaign.title),
      subtitle: Text('${campaign.entityName} · ${campaign.period}\n'
          '${p.households}/${campaign.minHouseholds} ménages · ${p.chefferies}/${campaign.minChefferies} chefferies'),
      isThreeLine: true,
      trailing: Icon(
        campaign.isReadyOffline ? Icons.offline_pin : Icons.cloud_download_outlined,
        color: campaign.isReadyOffline ? okColor : warnColor,
      ),
      onTap: () => Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => CampaignDetailScreen(campaignId: campaign.id)),
      ),
    );
  }
}
