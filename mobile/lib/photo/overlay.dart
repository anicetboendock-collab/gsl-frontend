/// Incrustation visible (dans les pixels) des preuves de prise de vue :
/// position GPS, précision, date/heure UTC, campagne et concession.
///
/// L'image finale est ré-encodée en JPEG sans métadonnées EXIF ; son SHA-256
/// est calculé sur les octets finaux : c'est exactement ce que le serveur
/// renverra comme `originalSha256`.
library;

import 'dart:typed_data';

import 'package:image/image.dart' as img;

import '../core/canonical.dart';
import '../core/formatting.dart';

class OverlayInfo {
  const OverlayInfo({
    required this.campaignTitle,
    required this.concession,
    required this.latitude,
    required this.longitude,
    required this.accuracyM,
    required this.takenAt,
  });

  final String campaignTitle;
  final String concession;
  final String latitude;
  final String longitude;
  final String accuracyM;
  final DateTime takenAt;

  List<String> get lines => [
        asciiFold('GCL Brigades - $campaignTitle'),
        asciiFold('Concession : $concession'),
        'GPS $latitude, $longitude  (+/- $accuracyM m)',
        '${formatUtcSeconds(takenAt).replaceFirst('T', ' ').replaceFirst('Z', '')} UTC',
      ];
}

class ProcessedPhoto {
  const ProcessedPhoto(this.bytes, this.sha256);

  final Uint8List bytes;
  final String sha256;
}

/// Côté le plus long de l'image finale (limite la taille : 8 Mo max serveur).
const int maxPhotoSide = 1600;

/// Traitement complet : orientation, redimensionnement, bandeau incrusté,
/// JPEG sans EXIF, empreinte. Fonction pure (exécutable dans un isolat).
ProcessedPhoto burnOverlay(Uint8List source, OverlayInfo info, {int quality = 85}) {
  final decoded = img.decodeImage(source);
  if (decoded == null) throw const FormatException('Image illisible');
  var image = img.bakeOrientation(decoded);
  if (image.width > maxPhotoSide || image.height > maxPhotoSide) {
    image = image.width >= image.height
        ? img.copyResize(image, width: maxPhotoSide, interpolation: img.Interpolation.average)
        : img.copyResize(image, height: maxPhotoSide, interpolation: img.Interpolation.average);
  }
  // Police bitmap adaptée à la largeur (ASCII uniquement).
  final font = image.width >= 1000 ? img.arial24 : img.arial14;
  final lineHeight = font.lineHeight + 4;
  final lines = info.lines;
  final band = lineHeight * lines.length + 12;
  img.fillRect(
    image,
    x1: 0,
    y1: image.height - band,
    x2: image.width - 1,
    y2: image.height - 1,
    color: img.ColorRgba8(0, 0, 0, 170),
    alphaBlend: true,
  );
  for (var i = 0; i < lines.length; i++) {
    img.drawString(
      image,
      lines[i],
      font: font,
      x: 8,
      y: image.height - band + 6 + i * lineHeight,
      color: img.ColorRgb8(255, 255, 255),
    );
  }
  image.exif = img.ExifData();
  final bytes = img.encodeJpg(image, quality: quality);
  return ProcessedPhoto(bytes, sha256Hex(bytes));
}
