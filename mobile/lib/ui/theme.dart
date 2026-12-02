import 'package:flutter/material.dart';

const Color gclGreen = Color(0xFF0B6E4F);
const Color okColor = Color(0xFF1B7F3B);
const Color warnColor = Color(0xFFB26A00);
const Color errorColor = Color(0xFFB3261E);

ThemeData buildTheme() => ThemeData(
      colorScheme: ColorScheme.fromSeed(seedColor: gclGreen),
      useMaterial3: true,
      inputDecorationTheme: const InputDecorationTheme(border: OutlineInputBorder()),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
      ),
    );

/// Bandeau d'information coloré.
class InfoBanner extends StatelessWidget {
  const InfoBanner({super.key, required this.text, this.color = warnColor, this.icon = Icons.info_outline, this.action});

  final String text;
  final Color color;
  final IconData icon;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.1),
          border: Border.all(color: color.withValues(alpha: 0.5)),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Row(children: [
          Icon(icon, color: color),
          const SizedBox(width: 10),
          Expanded(child: Text(text)),
          ?action,
        ]),
      );
}

String errorText(Object e) {
  final s = e.toString();
  return s.length > 200 ? '${s.substring(0, 200)}…' : s;
}
