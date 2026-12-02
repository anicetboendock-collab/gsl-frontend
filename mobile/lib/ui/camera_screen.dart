/// Prise de vue dans l'application uniquement (paquet `camera`).
///
/// Aucun import depuis la galerie n'existe dans l'application : la seule
/// source d'image est le flux de la caméra. Le fichier temporaire produit par
/// le plugin est lu puis supprimé aussitôt ; l'image finale (bandeau incrusté)
/// n'existe qu'en mémoire puis dans la base chiffrée.
library;

import 'dart:io';

import 'package:camera/camera.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../photo/overlay.dart';
import 'theme.dart';

class _OverlayJob {
  const _OverlayJob(this.bytes, this.info);

  final Uint8List bytes;
  final OverlayInfo info;
}

ProcessedPhoto _process(_OverlayJob job) => burnOverlay(job.bytes, job.info);

class CameraScreen extends StatefulWidget {
  const CameraScreen({super.key, required this.overlay});

  final OverlayInfo Function() overlay;

  @override
  State<CameraScreen> createState() => _CameraScreenState();
}

class _CameraScreenState extends State<CameraScreen> with WidgetsBindingObserver {
  CameraController? _controller;
  String? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _init();
  }

  Future<void> _init() async {
    try {
      final cameras = await availableCameras();
      if (cameras.isEmpty) return setState(() => _error = 'Aucune caméra disponible.');
      final back = cameras.firstWhere((c) => c.lensDirection == CameraLensDirection.back, orElse: () => cameras.first);
      final controller = CameraController(back, ResolutionPreset.high, enableAudio: false, imageFormatGroup: ImageFormatGroup.jpeg);
      await controller.initialize();
      if (!mounted) {
        await controller.dispose();
        return;
      }
      setState(() => _controller = controller);
    } on CameraException catch (e) {
      setState(() => _error = e.code == 'CameraAccessDenied'
          ? "Accès à la caméra refusé : autorisez-le dans les réglages de l'appareil."
          : 'Caméra indisponible (${e.code}).');
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final c = _controller;
    if (c == null || !c.value.isInitialized) return;
    if (state == AppLifecycleState.inactive) {
      c.dispose();
      _controller = null;
    } else if (state == AppLifecycleState.resumed) {
      _init();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _controller?.dispose();
    super.dispose();
  }

  Future<void> _shoot() async {
    final c = _controller;
    if (c == null || _busy) return;
    setState(() => _busy = true);
    try {
      final file = await c.takePicture();
      final raw = await file.readAsBytes();
      try {
        await File(file.path).delete();
      } catch (_) {}
      final processed = await compute(_process, _OverlayJob(raw, widget.overlay()));
      if (mounted) Navigator.pop(context, processed);
    } catch (e) {
      setState(() => _error = 'Échec de la prise de vue : ${errorText(e)}');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = _controller;
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(title: const Text('Photo du ménage'), backgroundColor: Colors.black, foregroundColor: Colors.white),
      body: _error != null
          ? Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(_error!, style: const TextStyle(color: Colors.white))))
          : c == null
              ? const Center(child: CircularProgressIndicator())
              : Column(children: [
                  Expanded(child: Center(child: CameraPreview(c))),
                  Padding(
                    padding: const EdgeInsets.all(20),
                    child: _busy
                        ? const Column(mainAxisSize: MainAxisSize.min, children: [
                            CircularProgressIndicator(),
                            SizedBox(height: 8),
                            Text('Incrustation du bandeau…', style: TextStyle(color: Colors.white)),
                          ])
                        : FloatingActionButton.large(
                            onPressed: _shoot,
                            backgroundColor: Colors.white,
                            child: const Icon(Icons.camera_alt, color: Colors.black),
                          ),
                  ),
                ]),
    );
  }
}
