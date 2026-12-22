"use client";

import { cn } from "@/lib/cn";
import { motion, MotionConfig, type Variants } from "framer-motion";
import type { ReactNode } from "react";

const variants: Variants = {
  // Course courte (12 px) et duree breve : un mouvement perceptible mais discret.
  hidden: { opacity: 0, y: 12 },
  visible: (delay: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] },
  }),
};

/**
 * Animation d'apparition, reutilisable dans toute la plateforme pour donner
 * une sensation "vivante" a l'interface sans surcharger chaque page de
 * logique d'animation dupliquee.
 *
 * mode="mount" (par defaut) declenche l'animation immediatement au montage :
 * a utiliser pour tout contenu au-dessus de la ligne de flottaison (hero,
 * formulaires, CTA principaux) afin qu'il ne dependance JAMAIS d'un
 * IntersectionObserver pour devenir visible - important pour la resilience
 * en contexte de connectivite variable (10. Principes directeurs).
 * mode="scroll" declenche au defilement (whileInView) : reserve au contenu
 * secondaire situe sous la ligne de flottaison.
 */
export function Reveal({
  children,
  delay = 0,
  className,
  mode = "mount",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  mode?: "mount" | "scroll";
}) {
  const scrollProps =
    mode === "scroll"
      ? { whileInView: "visible" as const, viewport: { once: true, margin: "0px 0px -60px 0px" } }
      : { animate: "visible" as const };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div initial="hidden" custom={delay} variants={variants} className={cn("min-w-0", className)} {...scrollProps}>
        {children}
      </motion.div>
    </MotionConfig>
  );
}

export function RevealGroup({
  children,
  className,
  mode = "mount",
}: {
  children: ReactNode;
  className?: string;
  mode?: "mount" | "scroll";
}) {
  const scrollProps =
    mode === "scroll"
      ? { whileInView: "visible" as const, viewport: { once: true, margin: "0px 0px -60px 0px" } }
      : { animate: "visible" as const };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial="hidden"
        variants={{ visible: { transition: { staggerChildren: 0.06 } } }}
        className={className}
        {...scrollProps}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}

export function RevealItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    // min-w-0 : un element de grille ou de flex peut retrecir sous la largeur de son contenu
    // (texte tronque), sinon il elargit la page sur mobile.
    <motion.div variants={variants} className={cn("h-full min-w-0", className)}>
      {children}
    </motion.div>
  );
}
