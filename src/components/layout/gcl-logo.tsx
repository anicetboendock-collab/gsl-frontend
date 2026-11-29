import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * Logo officiel de Génération Contenu Local (pack du dossier des contenus v3.1, dossier Logos).
 * `couleur` sur fond clair, `blanc` sur les bandeaux bleu logo. Fichiers redimensionnés sans recadrage
 * (proportions 520 × 425 conservées, transparence gardée) : 160 px de haut pour la navigation,
 * 320 px pour les grands formats.
 */
const LOGO_RATIO = 520 / 425;

export function GclLogo({
  variant = "couleur",
  height,
  large = false,
  className,
  priority = false,
  alt = "Génération Contenu Local",
  adaptive = false,
}: {
  variant?: "couleur" | "blanc";
  /** Hauteur affichée en pixels CSS. */
  height: number;
  /** Utilise le fichier de 320 px de haut (affichage au-delà de 80 px). */
  large?: boolean;
  className?: string;
  priority?: boolean;
  alt?: string;
  /** Version couleur en mode clair, version blanche en mode sombre (fond sombre neutre). */
  adaptive?: boolean;
}) {
  if (adaptive) {
    const common = { height, large, priority, alt };
    return (
      <>
        <GclLogo {...common} className={cn("dark:hidden", className)} />
        <GclLogo {...common} variant="blanc" className={cn("hidden dark:block", className)} />
      </>
    );
  }
  const fileHeight = large ? 320 : 160;
  return (
    <Image
      src={`/images/logo/gcl-logo-${variant}-h${fileHeight}.png`}
      alt={alt}
      width={Math.round(height * LOGO_RATIO)}
      height={height}
      priority={priority}
      className={cn("shrink-0 select-none", className)}
      style={{ height, width: "auto" }}
    />
  );
}
