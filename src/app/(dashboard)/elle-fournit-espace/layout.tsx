"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  Award,
  Briefcase,
  Calculator,
  ClipboardCheck,
  FileCheck2,
  HeartHandshake,
  LayoutDashboard,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { ELLE_FOURNIT_FORM_PATH } from "@/lib/elle-fournit";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/elle-fournit-espace", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/elle-fournit-espace/candidature", label: "Candidature & Propriété", icon: FileCheck2 },
  { href: "/elle-fournit-espace/diagnostic", label: "Diagnostic & Plan d'action", icon: ClipboardCheck },
  { href: "/elle-fournit-espace/conformite", label: "Ma conformité", icon: ShieldCheck },
  { href: "/elle-fournit-espace/academie", label: "Académie & Mentorat", icon: Award },
  { href: "/elle-fournit-espace/marche", label: "Groupements & Marché", icon: Briefcase },
  { href: "/elle-fournit-espace/calculateur-tco", label: "Calculateur TCO & Indice", icon: Calculator },
];

/**
 * Espace participante « Elle Fournit 2027 » (note GCL-SITE-2026-11-EF, chapitres 4, 8.1 et 10).
 * Bouton permanent « Besoin de parler ? » sans aucun suivi analytique ni enregistrement (chapitre 10.2).
 */
export default function ElleFournitEspaceLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Espace Participante · Elle Fournit 2027" navItems={NAV_ITEMS}>
      <div className="space-y-6">
        <p role="note" className="rounded-lg bg-warning/10 p-3 text-sm text-foreground">
          Écrans de démonstration : les données affichées sont des exemples et vos saisies ne sont ni enregistrées ni transmises.
          La candidature réelle se dépose avec le{" "}
          <Link href={ELLE_FOURNIT_FORM_PATH} className="font-semibold text-primary underline">
            formulaire Elle Fournit 2027
          </Link>
          .
        </p>
        {children}

        {/* Chapitre 10 : Cellule d'ecoute permanente, gratuite et confidentielle (aucun tracking). */}
        <aside
          aria-label="Cellule d'écoute et soutien en santé mentale"
          className="rounded-xl border border-[#F0C000]/50 bg-[#0C1B33] p-4 text-white shadow-sm"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F0C000]/15 text-[#F0C000]">
                <HeartHandshake className="h-5 w-5" aria-hidden />
              </span>
              <div className="text-sm">
                <p className="font-semibold text-[#F0C000]">
                  Besoin de parler ? · Cellule d&apos;écoute : 0999 900 057
                </p>
                <p className="mt-0.5 text-xs text-slate-200">
                  Gratuit et confidentiel, 24 h/24 sur WhatsApp : psychologues, assistants sociaux et conseillers spirituels.
                  Aucune information n&apos;est transmise à l&apos;équipe Elle Fournit, aux acheteurs ou aux partenaires.
                </p>
              </div>
            </div>
            <a
              href="https://wa.me/243999900057"
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#F0C000] px-4 py-2 text-xs font-bold text-[#0C1B33] transition hover:bg-[#ffd43b]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden />
              Contacter sur WhatsApp
            </a>
          </div>
        </aside>
      </div>
    </DashboardShell>
  );
}
