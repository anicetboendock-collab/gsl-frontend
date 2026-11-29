function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Visuels d'illustration du site : uniquement des motifs abstraits dessines pour
 * le Programme (SVG auto-heberges dans public/images/visuels), sans photographie,
 * sans personne ni logo identifiable (dossier des contenus v1.8, Partie A,
 * correction bloquante n° 6 : les images des dossiers « placeholders » sont
 * retirees). Aucun service d'images externe (WEB-01).
 *
 * Les SVG sont servis tels quels par next/image (pas d'optimisation des .svg),
 * donc sans URL `/_next/image?...&amp;...` dans le HTML.
 */
const VISUALS = [
  "/images/visuels/motif-chaine.svg",
  "/images/visuels/motif-reseau.svg",
  "/images/visuels/motif-guichets.svg",
];

export function placeholderImage(seed: string): string {
  // Panneau de connexion et visuels verticaux : le motif « chaine » (format portrait).
  if (seed.toLowerCase().includes("auth")) return VISUALS[0]!;
  return VISUALS[hashSeed(seed) % VISUALS.length]!;
}
