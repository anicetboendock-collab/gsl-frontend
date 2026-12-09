"use client";

import Link from "next/link";
import { GclLogo } from "@/components/layout/gcl-logo";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogOut, Menu, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { DASHBOARD_THEME_CLASS, resolveDashboardTheme, type DashboardTheme } from "@/lib/dashboard-theme";
import { SkipLink, MAIN_ID } from "@/components/layout/skip-link";
import { pushModal } from "@/components/ui/modal-stack";
import { useInvalidateSession, useSession, type SessionRole } from "@/hooks/use-session";
import { dashboardPathForRole } from "@/lib/role-routes";
import { apiClient } from "@/lib/api-client";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { Spinner } from "@/components/ui/misc";
import { ReportButton } from "@/components/signalements/report-dialog";
import { PolicyGate } from "@/components/politiques/policy-gate";
import { TalkToSomeoneButton, TalkToSomeonePanel } from "@/components/ecoute/talk-to-someone";
import { isBeneficiarySpace } from "@/lib/ecoute";
import { SessionTimeoutWarning } from "@/components/auth/session-timeout-warning";

/** Pages ouvertes a un etudiant dont le dossier KYU n'est pas valide (KYU-INS-11). */
const isKyuApplicantPath = (pathname: string) => pathname === "/kyu" || pathname.startsWith("/kyu/");

export interface DashboardNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  /** Pastille a droite du libelle (nombre de messages non lus...). */
  badge?: ReactNode;
}

/**
- Coquille commune a tous les espaces prives (etudiant, professeur,
- entreprise, investisseur, partenaire, admin) : sidebar de navigation,
- barre superieure avec notifications et session, contenu de page.
- Chaque espace fournit sa propre liste de `navItems` et son `roleLabel`.
 */
export function DashboardShell({
  navItems,
  roleLabel,
  allowedRoles,
  theme,
  children,
}: {
  navItems: DashboardNavItem[];
  roleLabel: string;
  /**
- Roles admis dans l'espace (garde d'affichage, doublee par `src/middleware.ts` ; le RBAC reste
- applique par l'API). Un compte sans aucun de ces roles est renvoye vers son propre espace.
- Confort d'interface seulement (audit F2) : roles issus de /auth/me, reinscriptibles ; la garde
- qui compte est celle du middleware, sur le jeton signe (`SPACE_ACCESS`, lib/role-routes.ts).
   */
  allowedRoles?: SessionRole["role"][];
  /** Thème visuel forcé (sinon déduit automatiquement du chemin selon la matrice GCL). */
  theme?: DashboardTheme;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const resolvedTheme = theme ?? resolveDashboardTheme(pathname);
  const isElleFournit = resolvedTheme === "elle-fournit";
  const router = useRouter();
  const { user, kyuRequired, roles, primaryRole } = useSession();

  // Verrouille le scroll global (html + body) au profit de `<main>` uniquement dans les espaces tableau de bord.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlHeight = html.style.height;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyHeight = body.style.height;

    html.style.overflow = "hidden";
    html.style.height = "100dvh";
    body.style.overflow = "hidden";
    body.style.height = "100dvh";

    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.height = prevHtmlHeight;
      body.style.overflow = prevBodyOverflow;
      body.style.height = prevBodyHeight;
    };
  }, []);

  // KYU-INS-11 : un compte etudiant en attente de validation n'atteint que le parcours et le statut.
  const kyuBlocked = kyuRequired && !isKyuApplicantPath(pathname);
  useEffect(() => {
    if (kyuBlocked) router.replace("/kyu");
  }, [kyuBlocked, router]);
  // Tant que la session n'est pas chargee, rien n'est affiche ; ensuite, seul un role admis entre.
  const roleDenied = !!allowedRoles && !!user && !roles.some((role) => allowedRoles.includes(role));
  const roleBlocked = !!allowedRoles && (!user || roleDenied);
  useEffect(() => {
    if (roleDenied) router.replace(dashboardPathForRole(primaryRole));
  }, [roleDenied, primaryRole, router]);
  const invalidateSession = useInvalidateSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Menu latéral sur petit écran : focus dedans et piégé, Échap le ferme, retour au bouton « Ouvrir le menu ».
  const drawerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const panel = drawerRef.current;
    if (!mobileOpen || !panel) return;
    const release = pushModal({
      panel,
      trigger: document.activeElement as HTMLElement | null,
      onEscape: () => setMobileOpen(false),
    });
    panel.focus();
    // Passage en grand écran : le menu disparaît, le piège de focus ne doit pas lui survivre.
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => wide.matches && setMobileOpen(false);
    wide.addEventListener("change", onWide);
    return () => {
      wide.removeEventListener("change", onWide);
      release();
    };
  }, [mobileOpen]);
  // Note GCL-SITE-2026-11-SM : « Parler à quelqu'un » dans les espaces des bénéficiaires (état local seulement).
  const beneficiary = isBeneficiarySpace(pathname);
  const [talkOpen, setTalkOpen] = useState(false);

  async function handleLogout() {
    await apiClient.post("/auth/logout").catch(() => undefined);
    invalidateSession();
    window.location.href = "/";
  }

  const matches = (item: DashboardNavItem) => (item.exact ? pathname === item.href : pathname.startsWith(item.href));
  // Plusieurs entrees correspondent par prefixe (« Problématiques » et « Nouvelle problématique ») :
  // seule la plus precise (adresse la plus longue) est active.
  const activeHref = navItems.filter(matches).reduce<string | null>(
    (best, item) => (best === null || item.href.length > best.length ? item.href : best),
    null,
  );
  const isActive = (item: DashboardNavItem) => item.href === activeHref;

  const sidebarContent = (
    <>
      <Link href="/" className="flex shrink-0 items-center gap-2.5 px-2 font-display text-[0.95rem] font-bold leading-tight">
        <GclLogo height={64} adaptive />
      </Link>
      <div className="mt-2.5 min-w-0 shrink-0 px-2">
        <span
          className={cn(
            "inline-flex max-w-full items-start gap-1.5 border px-2.5 py-1 text-[0.6875rem] font-bold uppercase tracking-[0.09em]",
            isElleFournit ? "rounded-2xl" : "rounded-md",
            "border-[var(--dash-soft-border)] bg-[var(--dash-soft)] text-[var(--dash-soft-fg)]",
          )}
        >
          <span aria-hidden className="mt-[0.1rem] shrink-0 text-[0.7rem] leading-none">
            {isElleFournit ? "✿" : "◆"}
          </span>
          <span className="min-w-0 whitespace-normal leading-snug [overflow-wrap:anywhere]">{roleLabel}</span>
        </span>
      </div>

      <nav className="mt-5 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
        {navItems.map((item) => {
          const active = isActive(item);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "focus-ring group flex shrink-0 items-center gap-2.5 px-3 py-2 text-sm font-medium transition-all duration-150",
                isElleFournit ? "rounded-2xl" : "rounded-lg",
                active
                  ? "bg-[var(--dash-active-bg)] font-semibold text-[var(--dash-active-fg)] shadow-[inset_3px_0_0_var(--dash-active-bar)]"
                  : "text-muted-foreground hover:bg-[var(--dash-soft)]/55 hover:text-foreground",
              )}
            >
              <item.icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  active ? "text-[var(--dash-active-fg)]" : "text-muted-foreground group-hover:text-foreground",
                )}
              />
              <span className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">{item.label}</span>
              {item.badge}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto shrink-0 border-t border-border pt-4">
        <div className={cn("flex items-center gap-2.5 p-2", isElleFournit ? "rounded-2xl bg-[var(--dash-soft)]/60" : "rounded-lg bg-surface-muted/60")}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] font-display text-xs font-bold text-[var(--dash-soft-fg)]">
            {user?.fullName?.slice(0, 1).toUpperCase() ?? "?"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">{user?.fullName ?? "..."}</p>
            <p className="truncate text-xs text-muted-foreground">{user?.email ?? ""}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className={cn(
            "focus-ring mt-2.5 flex w-full items-center gap-2.5 px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-[var(--dash-soft)]/55 hover:text-foreground",
            isElleFournit ? "rounded-2xl" : "rounded-lg",
          )}
        >
          <LogOut className="h-4 w-4" />
          Déconnexion
        </button>
      </div>
    </>
  );

  return (
    <div className={cn("dashboard-type flex h-full overflow-hidden bg-[var(--dash-canvas)] text-foreground", DASHBOARD_THEME_CLASS[resolvedTheme])}>
      <SkipLink />
      <aside className="hidden h-full w-64 shrink-0 flex-col border-r border-border bg-[var(--dash-sidebar)] p-4 lg:flex">
        {sidebarContent}
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-foreground/30 lg:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              tabIndex={-1}
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col overflow-y-auto border-r border-border bg-[var(--dash-sidebar)] p-4 lg:hidden"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="dash-header-band relative flex h-16 shrink-0 items-center justify-between overflow-hidden px-4 shadow-sm lg:px-8">
          {/* Motif discret de marque en fond d'en-tête */}
          <div
            aria-hidden
            className="motif-lattice pointer-events-none absolute right-0 top-0 h-28 w-44 text-white/[0.07] [mask-image:radial-gradient(circle_at_top_right,#000_0%,transparent_72%)]"
          />
          <div className="relative flex min-w-0 items-center gap-3">
            <button
              className="focus-ring rounded-lg border border-white/25 bg-white/10 p-2 text-white hover:bg-white/20 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Ouvrir le menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden className="hidden h-5 w-1 rounded-full bg-[var(--dash-header-accent)] sm:block" />
              <span className="truncate font-display text-sm font-bold tracking-tight text-white sm:text-base">
                GCL — Plateforme
              </span>
              <span
                className={cn(
                  "hidden min-w-0 max-w-[24rem] items-center gap-1 border border-white/25 bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white md:inline-flex",
                  isElleFournit ? "rounded-full" : "rounded-md",
                )}
              >
                {isElleFournit && <span aria-hidden className="shrink-0">✿</span>}
                <span className="truncate">{roleLabel}</span>
              </span>
            </div>
          </div>
          <div className="dash-header-actions relative flex items-center gap-2">
            {beneficiary && <TalkToSomeoneButton open={talkOpen} onToggle={() => setTalkOpen((v) => !v)} />}
            {/* Dossier v7.5 : rubrique « Signaler » (RUP), en un clic depuis chaque tableau de bord. */}
            <ReportButton />
            <NotificationBell />
          </div>
          {/* Liseré bas : feston rose pour Elle Fournit, filet d'or/tricolore pour les espaces GCL */}
          {isElleFournit ? (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-[#f48fb1]/90 [mask-image:url('data:image/svg+xml,%3Csvg_xmlns=%27http://www.w3.org/2000/svg%27_width=%2724%27_height=%2714%27_viewBox=%270_0_24_14%27%3E%3Cpath_d=%27M0_11_6_3_12_11_18_3_24_11%27_fill=%27none%27_stroke=%27%23000%27_stroke-width=%272.2%27/%3E%3C/svg%3E')] [mask-repeat:repeat-x] [mask-size:18px_8px]"
            />
          ) : (
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--dash-header-accent)]/75" />
          )}
        </header>
        {beneficiary && <TalkToSomeonePanel open={talkOpen} onClose={() => setTalkOpen(false)} />}
        <main
          id={MAIN_ID}
          tabIndex={-1}
          className={cn(
            "relative min-h-0 min-w-0 flex-1 overflow-y-auto bg-[var(--dash-canvas)] p-4 outline-none lg:p-8",
            (resolvedTheme === "blue" || resolvedTheme === "emerald") && "blueprint-grid",
          )}
        >
          {isElleFournit && (
            <>
              <div aria-hidden className="pointer-events-none fixed right-0 top-16 h-80 w-80 rounded-full bg-[#f7a8c6]/20 blur-3xl" />
              <div aria-hidden className="pointer-events-none fixed bottom-0 left-64 h-72 w-72 rounded-full bg-[#d9c4f5]/25 blur-3xl" />
            </>
          )}
          <div className="relative z-10">
            {kyuBlocked || roleBlocked ? (
              <div className="flex justify-center py-16">
                <Spinner />
              </div>
            ) : (
              <PolicyGate>{children}</PolicyGate>
            )}
          </div>
        </main>
        <SessionTimeoutWarning />
      </div>
    </div>
  );
}