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
        <p role="note" className="rounded-3xl border border-[#e0d0f7] bg-[#f6efff] px-5 py-3.5 text-sm text-[#3d1b32]">
          <span aria-hidden className="mr-1.5 text-[#8a3fb8]">✿</span>
          Écrans de démonstration : les données affichées sont des exemples et vos saisies ne sont ni enregistrées ni transmises.
          La candidature réelle se dépose avec le{" "}
          <Link href={ELLE_FOURNIT_FORM_PATH} className="font-semibold text-[#d6336c] underline underline-offset-4 hover:text-[#a61e55]">
            formulaire Elle Fournit 2027
          </Link>
          .
        </p>
        {children}

        {/* Chapitre 10 : Cellule d'ecoute permanente, gratuite et confidentielle (aucun tracking). */}
        <aside
          aria-label="Cellule d'écoute et soutien en santé mentale"
          className="relative overflow-hidden rounded-3xl border border-[#f3a6c2] bg-gradient-to-br from-[#fde4ee] via-[#fff4f8] to-[#f3e8fd] p-5 text-[#3d1b32] shadow-[0_6px_20px_rgba(214,51,108,0.10)]"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#d6336c] text-white shadow-[0_4px_12px_rgba(214,51,108,0.28)]">
                <HeartHandshake className="h-5 w-5" aria-hidden />
              </span>
              <div className="text-sm">
                <p className="font-display text-base font-bold text-[#a61e55]">
                  Besoin de parler ? · Cellule d&apos;écoute : 0999 900 057
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#7a4a64]">
                  Gratuit et confidentiel, 24 h/24 sur WhatsApp : psychologues, assistants sociaux et conseillers spirituels.
                  Aucune information n&apos;est transmise à l&apos;équipe Elle Fournit, aux acheteurs ou aux partenaires.
                </p>
              </div>
            </div>
            <a
              href="https://wa.me/243999900057"
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#d6336c] px-5 py-2.5 text-xs font-bold text-white shadow-[0_6px_18px_rgba(214,51,108,0.28)] transition hover:bg-[#a61e55]"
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
